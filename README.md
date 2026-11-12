# 📚 Comprehensive Library & Digital Media Management System (LMS)

ระบบจัดการห้องสมุดและคลังสื่อดิจิทัลแบบครบวงจร รองรับทั้งการบริหารหนังสือเล่ม (Physical Books) การอ่าน E-Book ออนไลน์ (PDF / EPUB) หนังสือเสียง (Audiobook) และระบบยืม–คืนอัตโนมัติพร้อมคำนวณค่าปรับ

> **สถานะโปรเจค:** MVP ที่รันได้จริงทั้งระบบ (Full-stack) — ติดตั้งและใช้งานได้ทันทีโดยไม่ต้องติดตั้งฐานข้อมูลหรือบริการภายนอกใด ๆ

---

## 🌟 คุณสมบัติเด่น (Key Features)

### 1. 📖 ระบบคลังหนังสือเล่ม (Physical Library Management) ✅
* **Metadata & Cataloging:** บันทึกข้อมูลหนังสือตามมาตรฐาน ISBN, DDC (Dewey Decimal Classification), หมวดหมู่, สำนักพิมพ์ และปีที่พิมพ์
* **Multi-Item Tracking:** จัดการหนังสือหลายเล่มต่อ 1 ชื่อเรื่อง พร้อม **Barcode อัตโนมัติ** และตำแหน่งชั้นวาง (Location Rack) ต่อเล่ม
* **Circulation System:** ยืม–คืน–ต่ออายุ (Renew) พร้อม **คิวการจอง (Reservation Queue)** อัตโนมัติ — เมื่อคืนหนังสือ ระบบจะจองเล่มนั้นให้ผู้จองลำดับแรกทันที (มีกำหนดเวลารับ 48 ชม.)
* **Fine & Penalty Calculation:** คำนวณค่าปรับรายวันอัตโนมัติตามประเภทสมาชิก พร้อมระบบบันทึกการชำระเงิน (Payment Records)
* **Borrowing Rules Engine:** กำหนดโควตายืม / จำนวนวันยืม / จำนวนครั้งต่ออายุ / อัตราค่าปรับ แยกตามประเภทสมาชิก (นักศึกษา / อาจารย์ / สมาชิกทั่วไป) — แก้ไขได้จากฐานข้อมูล

### 2. 📱 ระบบสื่อดิจิทัล & E-Reader (Digital Assets & E-Media) ✅
* **In-App E-Book Reader:** อ่านไฟล์ `PDF` (PDF.js — Canvas Rendering) และ `EPUB` (EPUB.js) ในเบราว์เซอร์ พร้อม:
  * บันทึกหน้าล่าสุดอัตโนมัติ (Auto Bookmark / Reading Progress)
  * ไฮไลต์ข้อความและจดโน้ต (Highlights & Annotations)
  * โหมดถนอมสายตา (Light / Sepia / Dark Mode)
  * นาทีลายน้ำ (Watermark) แสดงอีเมลผู้ใช้แบบ Dynamic ทับเนื้อหา
* **Audiobook Player:** เครื่องเล่นเสียงหนังสือพูดพร้อมบันทึกตำแหน่งฟังล่าสุด
* **DRM Baseline:** ไฟล์สื่อทั้งหมดเข้าถึงผ่าน **Streaming Endpoint ที่ตรวจสอบสิทธิ์ทุกครั้ง** (ไม่เปิดไฟล์ตรง) + จำกัดจำนวนการยืมดิจิทัลพร้อมกันต่อบัญชี (Concurrent Digital Loan Limit)
* **Reading Analytics:** นับเวลาอ่านจริง (Reading Time) เพื่อใช้ในรายงาน

### 3. 👥 ระบบสมาชิกและสิทธิ์การใช้งาน (Member & Access Control) ✅
* **Role-Based Access Control (RBAC):**
  | บทบาท | สิทธิ์ |
  |---|---|
  | `admin` (Super Admin) | จัดการทุกอย่าง + จัดการบทบาทสมาชิก + Audit Logs |
  | `librarian` | จัดการคลังหนังสือ, ยืม–คืน, เก็บค่าปรับ, อัปโหลดสื่อ |
  | `member` | ค้นหาหนังสือ, ยืม, จอง, อ่าน/ฟังสื่อดิจิทัล, ดูประวัติตนเอง |
* **สถานะสมาชิก:** ระงับ (Block) / เปิดใช้งาน ได้ทันที พร้อมประเภทสมาชิก (student / teacher / general)

### 4. 📊 ระบบรายงานและวิเคราะห์ (Analytics & Dashboard) ✅
* **Circulation Analytics:** สถิติการยืมรายวัน (14 วันล่าสุด), หนังสือยอดนิยม, รายการค้างส่ง (Overdue), ยอดค่าปรับค้างชำระ
* **E-Book Engagement:** เวลาอ่านรวม, สื่อดิจิทัลยอดนิยม
* **Inventory Overview:** จำนวนชื่อหนังสือ / เล่มจริง / สมาชิก / กำลังยืม
* **Audit Logs:** บันทึกการทำงานสำคัญของเจ้าหน้าที่และระบบ (ใคร ทำอะไร เมื่อไร)

---

## 🏗️ Architecture & Tech Stack

```
[ Browser: React SPA (Vite + Tailwind) ]
              │  REST API (JSON) + JWT
              ▼
[ API Server: Node.js + Express ]
      │                    │
      ▼                    ▼
[ SQLite Database ]   [ Media Streamer ]
  (node:sqlite)         (Range Streaming,
                         Token-Gated)
                            │
                            ▼
                   [ Local File Storage /uploads ]
                   (PDF · EPUB · Audio · Covers)
```

| ชั้น | เทคโนโลยีที่ใช้ (ติดตั้งแล้วรันได้เลย) | เป้าหมาย Production (ทางเลือก) |
|---|---|---|
| Frontend | React 18 + Vite + Tailwind CSS 3 + PDF.js + EPUB.js | PWA / Mobile App |
| Backend | Node.js ≥ 22 (ใช้ `node:sqlite` ในตัว) + Express | NestJS / FastAPI |
| Database | **SQLite** (ไฟล์เดียว ไม่ต้องติดตั้งเซิร์ฟเวอร์) | PostgreSQL / MySQL |
| Cache / Queue | In-process (คิวจองทำใน Transaction) | Redis |
| File Storage | โฟลเดอร์ `uploads/` + Range Streaming | AWS S3 / MinIO |
| Auth | JWT (Bearer Token) + bcrypt password hashing | OAuth2 / SSO |

> 💡 **ทำไมใช้ SQLite?** ทีมพัฒนาและผู้ใช้ทดลองรันได้ทันทีโดยไม่ต้องติดตั้ง PostgreSQL/Redis โครงสร้างโค้ดแยกชั้น Data Access ไว้ชัดเจน จึงย้ายไป PostgreSQL ในอนาคตได้ง่าย (ดู [Roadmap](#-roadmap))

---

## 📁 โครงสร้างโปรเจค (Project Structure)

```
comprehensive-library/
├── README.md
├── LICENSE
├── package.json               # scripts รวม (รัน backend + frontend พร้อมกัน)
├── backend/
│   ├── package.json
│   ├── .env.example
│   ├── data/                  # library.db (SQLite) — สร้างอัตโนมัติ
│   ├── uploads/               # ไฟล์สื่อทั้งหมด (covers/ ebooks/ audio/)
│   ├── scripts/
│   │   ├── make-assets.mjs    # สร้างไฟล์ตัวอย่าง (PDF/EPUB/WAV/ปก)
│   │   └── seed.mjs           # สร้างฐานข้อมูล + ข้อมูลตัวอย่าง
│   └── src/
│       ├── index.js           # จุดเริ่มเซิร์ฟเวอร์
│       ├── db.js              # เชื่อมต่อ SQLite + Schema + Migrations
│       ├── auth.js            # JWT middleware + RBAC guard
│       └── routes/
│           ├── auth.js        # สมัคร/เข้าสู่ระบบ/ข้อมูลฉัน
│           ├── books.js       # แคตตาล็อก + CRUD + สำเนาเล่ม
│           ├── loans.js       # ยืม/คืน/ต่ออายุ/ค่าปรับ/ชำระเงิน
│           ├── reservations.js# คิวจอง
│           ├── digital.js     # ยืมดิจิทัล/ความก้าวหน้า/ไฮไลต์
│           ├── files.js       # Streaming สื่อ (Token-Gated + Range)
│           ├── reports.js     # Dashboard/รายงาน/Audit Logs
│           └── users.js       # จัดการสมาชิก (Librarian/Admin)
└── frontend/
    ├── package.json
    ├── vite.config.js         # proxy /api → backend
    ├── index.html
    └── src/
        ├── main.jsx, App.jsx
        ├── api.js             # fetch wrapper + JWT
        ├── context/AuthContext.jsx
        ├── components/        # Layout, BookCard, Modal, ...
        └── pages/
            ├── LoginPage / RegisterPage
            ├── CatalogPage          # ค้นหา/กรองแคตตาล็อก
            ├── BookDetailPage       # รายละเอียด + ยืม/จอง/ยืมดิจิทัล
            ├── MyShelfPage          # รายการยืม/จอง/ดิจิทัลของฉัน
            ├── ReaderPage           # PDF Reader (Canvas + Watermark + Highlights)
            ├── EpubReaderPage       # EPUB Reader
            ├── AudioPlayerPage      # Audiobook Player
            ├── AdminDashboard       # สถิติ + กราฟ
            ├── ManageBooksPage      # CRUD + อัปโหลดสื่อ + เพิ่มเล่ม
            ├── LoansDeskPage        # เคาน์เตอร์ยืม-คืน + เก็บค่าปรับ
            └── MembersPage          # จัดการสมาชิก
```

---

## 🗄️ โครงสร้างฐานข้อมูล (Database Schema)

| ตาราง | หน้าที่ |
|---|---|
| `users` | บัญชีผู้ใช้ (username, email, password_hash, role, member_type, status) |
| `borrow_rules` | กติกาการยืมตามประเภทสมาชิก (max_loans, loan_days, renew_days, max_renews, fine_per_day) |
| `books` | ข้อมูลหลักชื่อเรื่อง (Title, ISBN, Author, DDC, Category, Description, Cover) |
| `book_items` | เล่มจริงแต่ละเล่ม (Barcode, Location, Status: available/checked_out/reserved/maintenance/lost) |
| `ebook_files` | ไฟล์สื่อดิจิทัล (Format: pdf/epub/audio, Size, Duration) ผูกกับ book |
| `loans` | รายการยืมเล่มจริง (Due Date, Returned At, Renew Count, Fine Amount, Fine Paid) |
| `payments` | บันทึกการชำระค่าปรับ (Amount, Method, Recorded By) |
| `reservations` | คิวจองหนังสือ (Status: waiting/ready/fulfilled/cancelled, Ready At, Expires At) |
| `digital_loans` | สิทธิ์ยืมสื่อดิจิทัล (Active, Expires At) — ใช้บังคับ Concurrent Limit |
| `reading_progress` | ตำแหน่งอ่าน/ฟังล่าสุดต่อผู้ใช้ต่อไฟล์ (Position, Percent) |
| `reading_sessions` | เวลาอ่านสะสมรายครั้ง (ใช้ทำ Analytics) |
| `highlights` | ไฮไลต์/โน้ตต่อหน้า (Text, Note, Color, Page) |
| `audit_logs` | Log การทำงานของเจ้าหน้าที่และระบบ |

---

## 🔌 API Overview (สรุป)

| กลุ่ม | Endpoint หลัก | สิทธิ์ |
|---|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | Public / JWT |
| Books | `GET /api/books?search=&category=`, `GET /api/books/:id`, `POST/PUT/DELETE /api/books...` | JWT / Librarian+ |
| Book Items | `POST /api/books/:id/items`, `PUT /api/items/:id`, `DELETE /api/items/:id` | Librarian+ |
| Loans | `POST /api/loans`, `POST /api/loans/:id/return`, `POST /api/loans/:id/renew`, `GET /api/loans` | JWT |
| Payments | `POST /api/loans/:id/pay` | Librarian+ |
| Reservations | `POST /api/reservations`, `DELETE /api/reservations/:id`, `GET /api/reservations` | JWT |
| Digital | `POST /api/digital/loans`, `POST /api/digital/loans/:id/release`, `GET/POST /api/digital/progress/:fileId`, `GET/POST/DELETE /api/digital/highlights` | JWT |
| Media | `GET /api/files/:fileId/stream?token=...` (Range Streaming, Token-Gated) | Active Digital Loan |
| Reports | `GET /api/reports/dashboard`, `GET /api/reports/overdue`, `GET /api/reports/members`, `GET /api/audit` | Librarian+ / Admin |
| Users | `GET /api/users`, `PUT /api/users/:id` | Librarian+ / Admin |
| Upload | `POST /api/upload/cover`, `POST /api/upload/media?bookId=&format=` | Librarian+ |

> รายละเอียด request/response อยู่ในโค้ดแต่ละไฟล์ใน `backend/src/routes/`

---

## 🚀 Quick Start Guide (Local Development)

### 1. Prerequisites
* **Node.js ≥ 22** (ใช้ `node:sqlite` ที่มีในตัว — ไม่ต้องติดตั้งฐานข้อมูล)
* npm (มาพร้อม Node.js)

### 2. Installation
```bash
# (ถ้าได้ repo มา) clone แล้วเข้าโฟลเดอร์
cd comprehensive-library

# ติดตั้ง dependencies ทั้งหมด (root + backend + frontend)
npm install
npm run install:all

# สร้างไฟล์สื่อตัวอย่าง (PDF / EPUB / เสียง / ปกหนังสือ)
npm run seed
```

### 3. Environment Setup (ไม่บังคับ)
ค่าเริ่มต้นทำงานได้ทันที หากต้องการปรับ ให้คัดลอก `backend/.env.example` → `backend/.env`
```env
PORT=5000
JWT_SECRET=change_me_in_production
JWT_EXPIRES=12h
DB_PATH=./data/library.db
UPLOAD_DIR=./uploads
DIGITAL_CONCURRENT_LIMIT=3
RESERVATION_HOLD_HOURS=48
```

### 4. Run Application
```bash
# รัน Backend + Frontend พร้อมกัน (แนะนำ)
npm run dev

# หรือรันแยก
cd backend  && npm run dev     # API → http://localhost:5000
cd frontend && npm run dev     # Web → http://localhost:5173
```

เปิดเบราว์เซอร์ไปที่ **http://localhost:5173**

### 5. บัญชีทดสอบ (สร้างโดย seed)

| บทบาท | Username | Password |
|---|---|---|
| Super Admin | `admin` | `admin123` |
| Librarian | `librarian` | `librarian123` |
| Member (นักศึกษา) | `student1` | `student123` |
| Member (อาจารย์) | `teacher1` | `teacher123` |
| Member (ทั่วไป) | `member1` | `member123` |

> ⚠️ รหัสผ่านเหล่านี้ใช้เพื่อการพัฒนา/สาธิตเท่านั้น เปลี่ยนใหม่ก่อนใช้งานจริง

### 6. ลองใช้งานเร็ว ๆ (5 นาที)
1. เข้าสู่ระบบเป็น `student1` → ค้นหาหนังสือ → เปิดหน้ารายละเอียด → **ยืมเล่ม** หรือ **ยืม E-Book** → อ่าน PDF ในเครื่องอ่าน (ลองไฮไลต์ข้อความ/เปลี่ยนโหมดสี) → ปิดเบราว์เซอร์แล้วกลับมา ระบบจำหน้าล่าสุดให้
2. เข้าสู่ระบบเป็น `librarian` → **Loans Desk** → คืนหนังสือที่เกินกำหนด (ระบบคิดค่าปรับให้) → เก็บชำระค่าปรับ
3. เข้าสู่ระบบเป็น `admin` → **Dashboard** → ดูสถิติการยืม/ยอดนิยม/Audit Logs

---

## 🔒 Security & Protection (ความปลอดภัยที่ใช้งานจริงในโค้ด)
1. **Password Hashing:** bcrypt (salt ต่อผู้ใช้) — ไม่เก็บรหัสผ่านเป็นข้อความล้วน
2. **JWT Session:** ทุก API ตรวจสอบ Bearer Token + บทบาท (RBAC Guard ทุกเส้น)
3. **Token-Gated Media Streaming:** ไฟล์ PDF/EPUB/เสียงเข้าถึงได้เฉพาะผู้มี **สิทธิ์ยืมดิจิทัลที่ยังไม่หมดอายุ** (ตรวจทุกคำขอ stream รวมถึง Range Request)
4. **Watermarking:** Reader วาดลายน้ำ (อีเมลผู้ใช้ + เวลา) ทับเนื้อหาแบบ Dynamic เพื่อจับคู่ผู้รั่วไหลเมื่อแคปหน้าจอ
5. **Concurrent Digital Limit:** จำกัดจำนวนสื่อที่ยืมพร้อมกันต่อบัญชี (ค่าเริ่มต้น 3) พร้อมหมดอายุสิทธิ์อัตโนมัติ
6. **Upload Guard:** จำกัดประเภทไฟล์และขนาดอัปโหลด, ชื่อไฟล์สุ่มใหม่เสมอ

## 🗺️ Roadmap
* [ ] Offline Reading (PWA) พร้อม Encrypted Cache บนอุปกรณ์
* [ ] Video Media + ประมวลผลไฟล์ด้วย FFmpeg (transcode/hls)
* [ ] DRM เข้ารหัสไฟล์บน Storage (AES-256) และถอดรหัสใน Memory
* [ ] Barcode/QR สแกนผ่านกล้อง + RFID Integration
* [ ] แจ้งเตือนอีเมล (ครบกำหนดคืน / หนังสือที่จองพร้อมรับ)
* [ ] ย้ายไป PostgreSQL + Redis + S3/MinIO เมื่อขึ้น Production
* [ ] รายงานส่งออก CSV/PDF

---

## 📄 License
This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
