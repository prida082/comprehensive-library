// Seeds the SQLite database with demo data (users, books, copies, digital media,
// loan history, reservations, reading progress). Run AFTER make-assets.mjs.
// Safe to re-run: wipes all tables first.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

import { db, now, daysFromToday, addDays, hoursFromNow, localDate, MEDIA_DIR } from '../src/db.js';
import { RULES, USERS, BOOKS } from './seed-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const t = (daysAgo) => new Date(Date.now() - daysAgo * 86400000).toISOString(); // ISO timestamp N days ago
const d = (daysAgo) => localDate(new Date(Date.now() - daysAgo * 86400000)); // local date string N days ago

// ---------- wipe ----------
db.exec(`
DELETE FROM audit_logs; DELETE FROM payments; DELETE FROM loans; DELETE FROM reservations;
DELETE FROM digital_loans; DELETE FROM reading_sessions; DELETE FROM reading_progress;
DELETE FROM highlights; DELETE FROM ebook_files; DELETE FROM book_items; DELETE FROM books;
DELETE FROM users; DELETE FROM borrow_rules; DELETE FROM settings;
DELETE FROM book_reviews; DELETE FROM favorites; DELETE FROM notifications; DELETE FROM user_challenges;
DELETE FROM room_bookings; DELETE FROM rooms; DELETE FROM item_transfers; DELETE FROM branches;
DELETE FROM sqlite_sequence;
`);

// ---------- rules & users ----------
const insertRule = db.prepare('INSERT INTO borrow_rules (member_type, max_loans, loan_days, renew_days, max_renews, fine_per_day) VALUES (?, ?, ?, ?, ?, ?)');
for (const r of RULES) insertRule.run(r.member_type, r.max_loans, r.loan_days, r.renew_days, r.max_renews, r.fine_per_day);

const insertUser = db.prepare('INSERT INTO users (username, email, password_hash, full_name, role, member_type, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
const userByName = {};
for (const u of USERS) {
  const info = insertUser.run(u.username, u.email, bcrypt.hashSync(u.password, 10), u.full_name, u.role, u.member_type, 'active', t(60));
  userByName[u.username] = info.lastInsertRowid;
}
console.log(`✓ ${USERS.length} users`);

// ---------- books & copies & media ----------
const insertBook = db.prepare('INSERT INTO books (title, author, isbn, publisher, pub_year, ddc, category, language, description, cover_path, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
const insertItem = db.prepare('INSERT INTO book_items (book_id, barcode, location, status, condition, created_at) VALUES (?, ?, ?, ?, ?, ?)');
const insertFile = db.prepare('INSERT INTO ebook_files (book_id, file_path, original_name, format, size_bytes, pages, duration_seconds, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');

const books = [];   // { id, itemIds: [], fileIds: [] }
for (let i = 0; i < BOOKS.length; i++) {
  const b = BOOKS[i];
  const info = insertBook.run(b.title, b.author, b.isbn, b.publisher, b.pub_year, b.ddc, b.category, b.language, b.description, `covers/book-${i + 1}.svg`, t(45 - i));
  const bookId = info.lastInsertRowid;

  const itemIds = [];
  for (let c = 1; c <= b.copies; c++) {
    const barcode = `LIB-${String(bookId).padStart(3, '0')}-${String(c).padStart(3, '0')}`;
    const itemInfo = insertItem.run(bookId, barcode, `${b.location}-${String(c).padStart(2, '0')}`, 'available', 'good', t(45 - i));
    itemIds.push(itemInfo.lastInsertRowid);
  }

  let fileId = null;
  if (b.digital) {
    const assetPath = path.join(MEDIA_DIR, b.digital.asset);
    const size = fs.existsSync(assetPath) ? fs.statSync(assetPath).size : 0;
    const duration = b.digital.format === 'audio' ? Math.round(size / (22050 * 2)) : null; // WAV 16-bit mono approx.
    const fileInfo = insertFile.run(bookId, `media/${b.digital.asset}`, b.digital.asset, b.digital.format, size, b.digital.pages ?? null, duration, t(40 - i));
    fileId = fileInfo.lastInsertRowid;
  }

  books.push({ id: bookId, itemIds, fileId, ...b });
}
console.log(`✓ ${books.length} books, ${books.reduce((s, b) => s + b.itemIds.length, 0)} physical copies, ${books.filter((b) => b.fileId).length} digital files`);

// ---------- loan history ----------
const insertLoan = db.prepare('INSERT INTO loans (item_id, user_id, borrowed_at, due_date, returned_at, renew_count, status, fine_amount, fine_paid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
const setItemStatus = db.prepare('UPDATE book_items SET status = ? WHERE id = ?');

function returnedLoan(bookIdx, itemIdx, username, borrowedDaysAgo, loanDays, returnedDaysAgo, fine = 0, finePaid = 1) {
  const b = books[bookIdx];
  const itemId = b.itemIds[itemIdx];
  const borrowedAt = d(borrowedDaysAgo);
  const due = addDays(borrowedAt, loanDays);
  const returnedAt = t(returnedDaysAgo);
  const info = insertLoan.run(itemId, userByName[username], t(borrowedDaysAgo), due, returnedAt, 0, 'returned', fine, finePaid ? 1 : 0);
  return info.lastInsertRowid;
}

function activeLoan(bookIdx, itemIdx, username, borrowedDaysAgo, loanDays) {
  const b = books[bookIdx];
  const itemId = b.itemIds[itemIdx];
  const due = addDays(d(borrowedDaysAgo), loanDays); // due counted from the borrow date
  const info = insertLoan.run(itemId, userByName[username], t(borrowedDaysAgo), due, null, 0, 'active', 0, 0);
  setItemStatus.run('checked_out', itemId);
  return info.lastInsertRowid;
}

// returned history
const paidLoanId = returnedLoan(0, 0, 'student1', 18, 14, 2, 4, 1);   // late 2 days, fine paid
returnedLoan(1, 0, 'student1', 12, 14, 5, 0, 0);
returnedLoan(6, 0, 'teacher1', 20, 30, 10, 0, 0);
const paidLoanId2 = returnedLoan(7, 0, 'member1', 10, 7, 1, 15, 1); // late 3 days × 5 = 15, PAID
returnedLoan(8, 0, 'member2', 9, 7, 1, 5, 0);      // late 1 day × 5 = 5, UNPAID
returnedLoan(9, 0, 'student1', 6, 14, 2, 0, 0);
returnedLoan(10, 0, 'teacher1', 15, 30, 8, 0, 0);
returnedLoan(4, 0, 'member3', 25, 7, 17, 5, 1);    // late 1 day, paid
returnedLoan(3, 0, 'member1', 5, 7, 3, 0, 0);

// active loans
activeLoan(4, 1, 'student1', 3, 14);   // book5 (World History Atlas) copy 2
activeLoan(5, 0, 'teacher1', 5, 30);   // book6 (Astronomy)
activeLoan(0, 1, 'member1', 11, 7);    // book1 copy 2 — overdue (due 4 days ago)
activeLoan(11, 0, 'member2', 2, 7);    // book12 copy 1
activeLoan(11, 1, 'member3', 1, 7);    // book12 copy 2
activeLoan(2, 0, 'member2', 4, 7);     // book3 copy 1

console.log('✓ loan history (9 returned, 6 active — 1 overdue)');

// ---------- reservations ----------
const insertReservation = db.prepare('INSERT INTO reservations (book_id, user_id, item_id, status, queued_at, ready_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)');

// book12 (2 copies, both checked out) → two waiting members
insertReservation.run(books[11].id, userByName['student1'], null, 'waiting', t(2), null, null);
insertReservation.run(books[11].id, userByName['member1'], null, 'waiting', t(1), null, null);

// book3 copy 2 held for teacher1 (ready, expires in 30h)
const book3Item2 = books[2].itemIds[1];
setItemStatus.run('reserved', book3Item2);
insertReservation.run(books[2].id, userByName['teacher1'], book3Item2, 'ready', t(3), t(0.1), hoursFromNow(30));

console.log('✓ reservations (2 waiting, 1 ready)');

// ---------- digital loans ----------
const insertDigital = db.prepare('INSERT INTO digital_loans (ebook_file_id, user_id, borrowed_at, expires_at, active, returned_at) VALUES (?, ?, ?, ?, ?, ?)');
const book1 = books[0], book3 = books[2], book4 = books[3];
insertDigital.run(book1.fileId, userByName['student1'], t(2), hoursFromNow(12 * 24), 1, null);       // active PDF
insertDigital.run(book3.fileId, userByName['member1'], t(6), hoursFromNow(8 * 24), 1, null);         // active EPUB
insertDigital.run(book4.fileId, userByName['student1'], t(10), hoursFromNow(4 * 24), 0, t(4));       // returned audio
console.log('✓ digital loans (2 active, 1 returned)');

// ---------- reading progress / sessions / highlights ----------
const insertProgress = db.prepare('INSERT INTO reading_progress (user_id, ebook_file_id, position, percent, total, updated_at) VALUES (?, ?, ?, ?, ?, ?)');
const insertSession = db.prepare('INSERT INTO reading_sessions (user_id, ebook_file_id, seconds, occurred_at) VALUES (?, ?, ?, ?)');
const insertHighlight = db.prepare('INSERT INTO highlights (user_id, ebook_file_id, page, cfi, text, note, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');

insertProgress.run(userByName['student1'], book1.fileId, 3, 50, 6, t(0.1));
insertProgress.run(userByName['member1'], book3.fileId, 2, 40, 5, t(0.3));
insertProgress.run(userByName['student1'], book4.fileId, 9, 50, 18, t(4));

insertSession.run(userByName['student1'], book1.fileId, 420, t(1));
insertSession.run(userByName['student1'], book1.fileId, 300, t(2));
insertSession.run(userByName['student1'], book1.fileId, 180, t(3));
insertSession.run(userByName['member1'], book3.fileId, 600, t(2));
insertSession.run(userByName['member1'], book3.fileId, 240, t(5));
insertSession.run(userByName['student1'], book4.fileId, 90, t(4));

insertHighlight.run(
  userByName['student1'], book1.fileId, 2, null,
  'Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium.',
  'หัวข้อสำคัญสำหรับสอบ', 'yellow', t(1)
);
insertHighlight.run(
  userByName['student1'], book1.fileId, 4, null,
  'Nemo enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit.',
  null, 'green', t(1)
);
insertHighlight.run(
  userByName['member1'], book3.fileId, 3, 'epubcfi(/6/6[ch2.xhtml]!/4/2,/2,/2)',
  'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.',
  'อ้างอิงในรายงาน', 'blue', t(2)
);
console.log('✓ reading progress, sessions (≈31 min total), 3 highlights');

// ---------- payments ----------
db.prepare('INSERT INTO payments (user_id, loan_id, amount, method, paid_at, recorded_by) VALUES (?, ?, ?, ?, ?, ?)')
  .run(userByName['member1'], paidLoanId2, 15, 'cash', t(1), userByName['librarian']); // member1 pays the 15 THB fine

// ---------- audit sample ----------
const insertAudit = db.prepare('INSERT INTO audit_logs (user_id, actor_name, action, entity, entity_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
const adminId = userByName['admin'], libId = userByName['librarian'];
insertAudit.run(adminId, 'ผู้ดูแลระบบหลัก', 'book.create', 'book', books[0].id, books[0].title, t(45));
insertAudit.run(adminId, 'ผู้ดูแลระบบหลัก', 'book.create', 'book', books[1].id, books[1].title, t(44));
insertAudit.run(libId, 'สมศรี บรรณารักษ์ใจดี', 'loan.borrow', 'loan', 1, 'student1 ← LIB-001-001', t(18));
insertAudit.run(libId, 'สมศรี บรรณารักษ์ใจดี', 'loan.return', 'loan', 4, 'on time', t(1));
insertAudit.run(libId, 'สมศรี บรรณารักษ์ใจดี', 'loan.pay_fine', 'loan', 4, 'amount=15 method=cash', t(1));
insertAudit.run(adminId, 'ผู้ดูแลระบบหลัก', 'settings.update', 'settings', 0, 'digital_concurrent_limit=3', t(30));
console.log('✓ audit logs, payments');

// ---------- settings ----------
db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('digital_concurrent_limit', '3');
db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('digital_loan_days', '14');
db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('reservation_hold_hours', '48');
db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('promptpay_id', '0812345678');
db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('promptpay_name', 'หอสมุดกลาง — Demo College');
db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('ai_enabled', '0');
db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('ai_base_url', 'https://api.openai.com/v1');
db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('ai_model', 'gpt-4o-mini');

// ---------- branches ----------
const insertBranch = db.prepare('INSERT INTO branches (name, address, created_at) VALUES (?, ?, ?)');
const branchSci = insertBranch.run('หอสมุดวิทยาศาสตร์', 'อาคารวิทยาศาสตร์ ชั้น 2', t(40)).lastInsertRowid;
const branchHum = insertBranch.run('หอสมุดมนุษยศาสตร์', 'อาคารศิลปศาสตร์ ชั้น 1', t(40)).lastInsertRowid;
const setItemBranch = db.prepare('UPDATE book_items SET branch_id = ? WHERE id = ?');
for (let i = 0; i < books.length; i++) {
  const target = i % 3 === 2 ? null : i < 6 ? branchSci : branchHum; // every 3rd book stays in the main warehouse
  for (const itemId of books[i].itemIds) setItemBranch.run(target, itemId);
}
db.prepare('INSERT INTO item_transfers (item_id, from_branch_id, to_branch_id, transferred_by, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(books[11].itemIds[1], branchSci, branchHum, libId, t(5));
console.log(`✓ branches (2) + 1 transfer record`);

// ---------- reviews ----------
const insertReview = db.prepare('INSERT INTO book_reviews (book_id, user_id, rating, comment, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)');
const REVIEWS = [
  [0, 'student1', 5, 'อ่านสนุกมาก ภาษาเข้าใจง่าย เหมาะกับผู้เริ่มต้น'],
  [0, 'member1', 4, 'เนื้อหาดี แต่บางบทอธิบายสั้นไปหน่อย'],
  [0, 'teacher1', 5, 'ใช้ประกอบการสอนได้ดีมาก แนะนำให้นักศึกษา'],
  [2, 'member1', 4, 'ตัวอย่างชัดเจน ฝึกตามได้จริง'],
  [2, 'member2', 5, 'หนังสือที่ดีที่สุดในหมวดนี้แล้ว'],
  [5, 'student1', 4, 'ภาพประกอบสวยมาก อ่านเพลิน'],
  [7, 'member2', 3, 'เนื้อหาโอเค แต่การจัดเรียงบทค่อนข้างสับสน'],
  [9, 'teacher1', 4, 'ข้อมูลอัปเดต อ้างอิงครบถ้วน'],
  [4, 'member3', 4, 'แผนที่ละเอียด เหมาะกับการทำรายงาน'],
];
for (const [bookIdx, username, rating, comment] of REVIEWS) {
  insertReview.run(books[bookIdx].id, userByName[username], rating, comment, t(6), t(6));
}
console.log(`✓ ${REVIEWS.length} reviews`);

// ---------- favorites (wishlist) ----------
const insertFav = db.prepare('INSERT INTO favorites (user_id, book_id, created_at) VALUES (?, ?, ?)');
const FAVS = [
  ['student1', 5], ['student1', 7], ['student1', 9],
  ['member1', 0], ['member1', 3], ['member1', 9], ['member1', 2], ['member1', 6],
  ['teacher1', 2], ['teacher1', 8],
  ['member2', 0],
];
for (const [username, bookIdx] of FAVS) insertFav.run(userByName[username], books[bookIdx].id, t(4));
console.log(`✓ ${FAVS.length} favorites`);

// ---------- reading challenge ----------
const insertChallenge = db.prepare('INSERT INTO user_challenges (user_id, year, target, updated_at) VALUES (?, ?, ?, ?)');
const year = new Date().getFullYear();
insertChallenge.run(userByName['student1'], year, 12, t(3));
insertChallenge.run(userByName['member1'], year, 8, t(3));
insertChallenge.run(userByName['teacher1'], year, 24, t(3));
console.log('✓ reading challenges (3 members joined)');

// ---------- rooms & bookings ----------
const insertRoom = db.prepare('INSERT INTO rooms (name, capacity, description, active, created_at) VALUES (?, ?, ?, 1, ?)');
const roomGroup = insertRoom.run('ห้องอ่านหนังสือกลุ่ม 1', 6, 'พร้อมจอมอนิเตอร์และกระดานไวท์บอร์ด', t(20)).lastInsertRowid;
const roomMeet = insertRoom.run('ห้องประชุมเล็ก', 8, 'สำหรับประชุมชมรม / กิจกรรมกลุ่ม', t(20)).lastInsertRowid;
const tomorrow = d(-1); // local date string of tomorrow
db.prepare("INSERT INTO room_bookings (room_id, user_id, date, start_time, end_time, purpose, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'booked', ?)")
  .run(roomGroup, userByName['student1'], tomorrow, '10:00', '12:00', 'ติวสอบกลุ่ม', t(0.5));
db.prepare("INSERT INTO room_bookings (room_id, user_id, date, start_time, end_time, purpose, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'booked', ?)")
  .run(roomMeet, userByName['teacher1'], tomorrow, '14:00', '16:00', 'ประชุมชมรมอ่านหนังสือ', t(0.4));
console.log('✓ rooms (2) + 2 bookings (tomorrow)');

console.log('\n🎉 Seed complete!');
console.log('   บัญชีทดสอบ: admin/admin123 · librarian/librarian123 · student1/student123 · teacher1/teacher123 · member1/member123');
