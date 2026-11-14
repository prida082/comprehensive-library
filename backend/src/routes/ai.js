import { Router } from 'express';
import { db, audit, getSetting } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const router = Router();
router.use(authenticate);

function aiConfig() {
  const enabled = getSetting('ai_enabled', '0') === '1';
  return {
    enabled,
    baseUrl: (getSetting('ai_base_url', 'https://api.openai.com/v1') || '').replace(/\/+$/, ''),
    apiKey: getSetting('ai_api_key', '') || '',
    model: getSetting('ai_model', 'gpt-4o-mini') || 'gpt-4o-mini',
  };
}

async function chat(cfg, messages, maxTokens = 400) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({ model: cfg.model, messages, max_tokens: maxTokens, temperature: 0.3 }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`AI API ${res.status}`);
    const data = await res.json();
    return data.choices?.[0]?.message?.content || '';
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonLoose(text) {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return null;
  }
}

// ---------- natural-language catalog search ----------
router.post('/search', async (req, res) => {
  const query = String(req.body?.query || '').trim();
  if (!query) return res.status(400).json({ error: 'กรุณาพิมพ์คำถาม' });

  const cfg = aiConfig();
  const categories = db
    .prepare("SELECT DISTINCT category FROM books WHERE category IS NOT NULL AND category != ''")
    .all()
    .map((r) => r.category);

  let parsed = null;
  let aiUsed = false;
  if (cfg.enabled && cfg.apiKey) {
    try {
      const system = [
        'You translate a Thai/English natural-language request into catalog search parameters.',
        `Available categories: ${JSON.stringify(categories)}.`,
        'Reply ONLY with compact JSON: {"keywords": string[] (2-5 short words for LIKE matching, keep original language), "category": string|null, "format": "pdf"|"epub"|"audio"|null}',
      ].join(' ');
      const content = await chat(cfg, [
        { role: 'system', content: system },
        { role: 'user', content: query },
      ], 200);
      parsed = parseJsonLoose(content);
      aiUsed = !!parsed;
    } catch (e) {
      console.error('[ai/search]', e.message);
    }
  }

  // heuristic fallback (also the executor for AI results)
  const stop = new Set(['หนังสือ', 'ที่', 'เกี่ยวกับ', 'กับ', 'และ', 'หา', 'ค้น', 'ให้', 'หน่อย', 'หน่อยๆ', 'book', 'books', 'about', 'find', 'search', 'for', 'the', 'a', 'an']);
  let keywords = parsed?.keywords?.map((k) => String(k).trim()).filter(Boolean) || [];
  if (!aiUsed) {
    keywords = query
      .split(/[\s,，、;；]+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 2 && !stop.has(w.toLowerCase()))
      .slice(0, 5);
    // Thai has no spaces — strip leading/trailing stop words glued to a token
    // ("หนังสือประวัติศาสตร์" → "ประวัติศาสตร์")
    keywords = keywords.map((w) => {
      let out = w;
      for (const s of stop) {
        if (out.toLowerCase().startsWith(s) && out.length > s.length + 1) out = out.slice(s.length);
        if (out.toLowerCase().endsWith(s) && out.length > s.length + 1) out = out.slice(0, -s.length);
      }
      return out.trim();
    }).filter(Boolean);
  }
  let category = parsed?.category && categories.includes(parsed.category) ? parsed.category : null;
  if (!aiUsed && !category) {
    category =
      categories.find((c) => query.toLowerCase().includes(String(c).toLowerCase())) ||
      categories.find((c) => keywords.some((k) => String(c).toLowerCase().includes(k.toLowerCase()) || k.toLowerCase().includes(String(c).toLowerCase()))) ||
      null;
  }
  const format = ['pdf', 'epub', 'audio'].includes(parsed?.format) ? parsed.format : null;

  const where = [];
  const params = [];
  const likeClause = keywords.map(() => '(b.title LIKE ? OR b.author LIKE ? OR b.description LIKE ? OR b.category LIKE ?)').join(' OR ');
  if (keywords.length) {
    where.push('(' + likeClause + ')');
    for (const k of keywords) {
      const s = `%${k}%`;
      params.push(s, s, s, s);
    }
  }
  if (category) {
    where.push('b.category = ?');
    params.push(category);
  }
  if (format) {
    where.push('EXISTS (SELECT 1 FROM ebook_files f WHERE f.book_id = b.id AND f.format = ?)');
    params.push(format);
  }

  const listSelect = `
    SELECT b.*,
      (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id AND i.status = 'available') AS copies_available,
      (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id) AS copies_total,
      (SELECT COUNT(*) FROM ebook_files f WHERE f.book_id = b.id) AS digital_count,
      (SELECT COALESCE(AVG(rating), 0) FROM book_reviews r WHERE r.book_id = b.id) AS avg_rating,
      (SELECT COUNT(*) FROM book_reviews r WHERE r.book_id = b.id) AS review_count
    FROM books b`;

  let items = [];
  if (where.length) {
    items = db
      .prepare(`${listSelect} WHERE ${where.join(' AND ')} ORDER BY b.created_at DESC LIMIT 12`)
      .all(...params);
  }
  // fallback so the AI box is never empty
  if (items.length === 0) {
    items = db
      .prepare(
        `${listSelect}
         ORDER BY (SELECT COUNT(*) FROM loans l JOIN book_items i ON i.id = l.item_id WHERE i.book_id = b.id) DESC
         LIMIT 8`
      )
      .all();
  }

  res.json({ items, ai_used: aiUsed, parsed: parsed || null });
});

// ---------- generate a description for a book (librarian+) ----------
router.post('/describe', requireRole('librarian', 'admin'), async (req, res) => {
  const cfg = aiConfig();
  if (!cfg.enabled || !cfg.apiKey) {
    return res.status(400).json({ error: 'ยังไม่ได้เปิดใช้งาน AI — เปิดได้ที่หน้าตั้งค่า (AI Settings)' });
  }

  let title = String(req.body?.title || '').trim();
  let author = String(req.body?.author || '').trim();
  let category = String(req.body?.category || '').trim();
  if (req.body?.bookId) {
    const book = db.prepare('SELECT title, author, category FROM books WHERE id = ?').get(req.body.bookId);
    if (!book) return res.status(404).json({ error: 'ไม่พบหนังสือเล่มนี้' });
    title = book.title;
    author = book.author;
    category = book.category || '';
  }
  if (!title) return res.status(400).json({ error: 'กรุณาระบุชื่อเรื่อง' });

  try {
    const content = await chat(cfg, [
      { role: 'system', content: 'You write concise book catalog descriptions in Thai (ภาษาไทย) for a library system. 2-3 sentences, no spoilers, no markdown, no quotes around the text.' },
      { role: 'user', content: `เขียนคำอธิบายหนังสือสำหรับแคตตาล็อก\nชื่อเรื่อง: ${title}\nผู้แต่ง: ${author || 'ไม่ทราบ'}\nหมวดหมู่: ${category || 'ไม่ระบุ'}` },
    ], 300);
    const description = content.trim();
    if (!description) throw new Error('empty response');
    if (req.body?.bookId && req.body?.apply) {
      db.prepare('UPDATE books SET description = ? WHERE id = ?').run(description, req.body.bookId);
      audit(req.user, 'ai.describe', 'book', req.body.bookId, title);
    }
    res.json({ description });
  } catch (e) {
    console.error('[ai/describe]', e.message);
    res.status(502).json({ error: 'เรียก AI ไม่สำเร็จ (' + e.message + ')' });
  }
});

export default router;
