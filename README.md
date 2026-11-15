# 📚 Comprehensive Library & Digital Media Management System (LMS)

ระบบจัดการห้องสมุดและคลังสื่อดิจิทัลแบบครบวงจร รองรับทั้งการบริหารหนังสือเล่ม (Physical Books) การอ่าน E-Book ออนไลน์ (PDF / EPUB) หนังสือเสียง (Audiobook) และระบบยืม–คืนอัตโนมัติพร้อมคำนวณค่าปรับ

> **สถานะโปรเจค:**
>
>  MVP ที่รันได้จริงทั้งระบบ (Full-stack) — ติดตั้งและใช้งานได้ทันทีโดยไม่ต้องติดตั้งฐานข้อมูลหรือบริการภายนอกใด ๆ พร้อม **Windows Installer (.exe)** และ **Android APK** (ดู [Windows Installer](#-สร้าง-windows-installer-exe) และ [Android APK](#-android-apk-แอปมือถือ--ไคลเอนต์เชื่อมต่อเซิร์ฟเวอร์)) + ฟีเจอร์เสริมครบ: รีวิว, Wishlist, แจ้งเตือน, Reading Challenge, คำแนะนำ, AI Assistant, ISBN Import, ยืมหลายเล่ม, PromptPay QR, หลายสาขา, จองห้อง, Export CSV/PDF



***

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



| บทบาท                 | สิทธิ์                                                      |
| --------------------- | ----------------------------------------------------------- |
| `admin` (Super Admin) | จัดการทุกอย่าง + จัดการบทบาทสมาชิก + Audit Logs             |
| `librarian`           | จัดการคลังหนังสือ, ยืม–คืน, เก็บค่าปรับ, อัปโหลดสื่อ        |
| `member`              | ค้นหาหนังสือ, ยืม, จอง, อ่าน/ฟังสื่อดิจิทัล, ดูประวัติตนเอง |



* **สถานะสมาชิก:** ระงับ (Block) / เปิดใช้งาน ได้ทันที พร้อมประเภทสมาชิก (student / teacher / general)

* **ภาพโปรไฟล์:** อัปโหลด / เปลี่ยน / ลบภาพโปรไฟล์ของตัวเอง (จำกัด .png .jpg .webp .gif ไม่เกิน 2MB, ชื่อไฟล์สุ่มใหม่) แสดงในหน้าโปรไฟล์และแถบด้านบนของทุกหน้า

### 4. 📊 ระบบรายงานและวิเคราะห์ (Analytics & Dashboard) ✅



* **Circulation Analytics:** สถิติการยืมรายวัน (14 วันล่าสุด), หนังสือยอดนิยม, รายการค้างส่ง (Overdue), ยอดค่าปรับค้างชำระ

* **E-Book Engagement:** เวลาอ่านรวม, สื่อดิจิทัลยอดนิยม

* **Inventory Overview:** จำนวนชื่อหนังสือ / เล่มจริง / สมาชิก / กำลังยืม

* **Audit Logs:** บันทึกการทำงานสำคัญของเจ้าหน้าที่และระบบ (ใคร ทำอะไร เมื่อไร)

* **Export:** ดาวน์โหลดรายงานเป็น **CSV** (เปิดใน Excel ภาษาไทยได้ทันที) หรือเปิดหน้า **Print/PDF** ที่จัดรูปแล้ว (หนังสือ / สมาชิก / เกินกำหนด / ฉลากบาร์โค้ด Code 128)

### 5. ✨ ชุมชนและฟีเจอร์เสริม (Social, Engagement & AI) ✅

* **รีวิวและคะแนน (Reviews & Ratings):** สมาชิกที่ยืมเล่มนั้น (เล่มจริงหรือดิจิทัล) ให้ดาว 1–5 + คอมเมนต์ แก้ไขซ้ำได้ — คะแนนเฉลี่ยแสดงบนการ์ดหนังสือทุกที่

* **รายการโปรด (Wishlist):** กด ❤️ เก็บหนังสือที่สนใจ ดูรวมได้ใน tab ใหม่ของ "ชั้นหนังสือของฉัน"

* **การแจ้งเตือน (In-app Notifications):** กระดิ่งพร้อม badge จำนวนที่ยังไม่อ่าน — แจ้งอัตโนมัติเมื่อ หนังสือที่จองพร้อมรับ / ใกล้ครบกำหนดคืน (3 วัน, วันสุดท้าย) / เกินกำหนด (รายวัน) / สื่อดิจิทัลใกล้หมดอายุ / ค่าปรับ

* **Reading Challenge & Badges:** ตั้งเป้าอ่านปีนี้ N เล่ม ดู progress bar + ปลดล็อกตราประทับ 9 แบบ (ยืมครั้งแรก, นักอ่านตัวยง, นักเขียนรีวิว ฯลฯ) ในหน้าโปรไฟล์

* **หนังสือแนะนำ (Recommendations):** แนะนำจากหมวดหมู่/ผู้แต่งที่เคยยืม (fallback: ยอดนิยม) + "หนังสือที่เกี่ยวข้อง" ในหน้ารายละเอียด

* **AI Assistant (เปิด/ปิดได้):** ช่องค้นหาด้วยภาษาธรรมชาติ (เช่น "หนังสือจิตวิทยาสำหรับมือใหม่") และปุ่มสร้างคำอธิบายหนังสืออัตโนมัติสำหรับบรรณารักษ์ — รองรับทุกบริการแบบ OpenAI-compatible (ตั้งค่า API Key/Model ที่หน้าตั้งค่า) เมื่อไม่เปิดใช้ ระบบค้นหาแบบ heuristic ภาษาไทยให้อัตโนมัติ

* **Import จาก ISBN:** พิมพ์ ISBN แล้วกด "ดึงข้อมูล" — เติมชื่อเรื่อง/ผู้แต่ง/สำนักพิมพ์/คำอธิบายจาก Open Library + Google Books พร้อม **ดาวน์โหลดปกหนังสืออัตโนมัติ**

* **ยืมหลายเล่มติด (Batch Checkout):** ที่เคาน์เตอร์ สแกนหนังสือหลายเล่มก่อน แล้วเลือกสมาชิกทีเดียว — ระบบยืมทีละเล่มพร้อมสรุปผลรายเล่ม (เล่มไหนเกินโควตาแจ้งทันทีโดยเล่มอื่นยังยืมได้)

* **PromptPay QR:** ตั้งค่าเลขพร้อมเพย์ได้ในระบบ — ตอนเก็บค่าปรับเลือกวิธี "PromptPay QR" ระบบสร้าง QR พร้อมยอดเงินให้สแกนชำระทันที

* **ห้องสมุดหลายสาขา (Branches):** สร้างสาขา, กำหนดสาขาให้เล่มหนังสือ, โอนย้ายเล่มระหว่างสาขาพร้อมประวัติ — แสดงสาขาในหน้ารายละเอียดหนังสือและหน้าจัดการ

* **จองห้องอ่านหนังสือ / ห้องประชุม (Room Booking):** ตารางสล็อตเวลารายห้อง (08:00–21:00, สล็อต 2 ชม.) เลือกวันที่, ตรวจเวลาทับซ้อน, จำกัดจองล่วงหน้า 2 รายการ/คน, ยกเลิกได้ — บรรณารักษ์เพิ่ม/ปิดห้องได้



***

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



| ชั้น          | เทคโนโลยีที่ใช้ (ติดตั้งแล้วรันได้เลย)              | เป้าหมาย Production (ทางเลือก) |
| ------------- | --------------------------------------------------- | ------------------------------ |
| Frontend      | React 18 + Vite + Tailwind CSS 3 + PDF.js + EPUB.js | PWA / Mobile App               |
| Backend       | Node.js ≥ 22 (ใช้ `node:sqlite` ในตัว) + Express    | NestJS / FastAPI               |
| Database      | **SQLite** (ไฟล์เดียว ไม่ต้องติดตั้งเซิร์ฟเวอร์)    | PostgreSQL / MySQL             |
| Cache / Queue | In-process (คิวจองทำใน Transaction)                 | Redis                          |
| File Storage  | โฟลเดอร์ `uploads/` + Range Streaming               | AWS S3 / MinIO                 |
| Auth          | JWT (Bearer Token) + bcrypt password hashing        | OAuth2 / SSO                   |

> 💡 
>
> **ทำไมใช้ SQLite?**
>
>  ทีมพัฒนาและผู้ใช้ทดลองรันได้ทันทีโดยไม่ต้องติดตั้ง PostgreSQL/Redis โครงสร้างโค้ดแยกชั้น Data Access ไว้ชัดเจน จึงย้ายไป PostgreSQL ในอนาคตได้ง่าย (ดู 
>
> [Roadmap](#-roadmap)
>
> )



***

## 📁 โครงสร้างโปรเจค (Project Structure)



```
comprehensive-library/
├── README.md
├── LICENSE
├── package.json               # scripts รวม (dev / installer / apk)
├── backend/
│   ├── package.json
│   ├── .env.example
│   ├── data/                  # library.db (SQLite) — สร้างอัตโนมัติ (gitignored)
│   ├── uploads/               # ไฟล์สื่อทั้งหมด (covers/ media/ avatars/) (gitignored)
│   ├── scripts/
│   │   ├── make-assets.mjs    # สร้างไฟล์ตัวอย่าง (PDF/EPUB/WAV/ปก)
│   │   ├── seed-data.mjs      # ข้อมูลดิบสำหรับ seed
│   │   ├── seed.mjs           # สร้างฐานข้อมูล + ข้อมูลตัวอย่าง
│   │   ├── backup.mjs         # สำรองฐานข้อมูล (VACUUM INTO snapshot + prune)
│   │   └── test-api.mjs       # integration tests (node:test, สร้าง server ชั่วคราว)
│   └── src/
│       ├── index.js           # จุดเริ่มเซิร์ฟเวอร์ (+ production static/SPA fallback)
│       ├── db.js              # เชื่อมต่อ SQLite + Schema + Migrations
│       ├── auth.js            # JWT middleware + RBAC guard
│       └── routes/
│           ├── auth.js        # สมัคร/เข้าสู่ระบบ/ข้อมูลฉัน
│           ├── books.js       # แคตตาล็อก + CRUD + สำเนาเล่ม + ISBN import
│           ├── loans.js       # ยืม/คืน/ต่ออายุ/ค่าปรับ/ชำระเงิน + batch
│           ├── reservations.js# คิวจอง
│           ├── digital.js     # ยืมดิจิทัล/ความก้าวหน้า/ไฮไลต์
│           ├── files.js       # Streaming สื่อ (Token-Gated + Range)
│           ├── reports.js     # Dashboard/รายงาน/Audit Logs
│           ├── users.js       # จัดการสมาชิก (Librarian/Admin)
│           ├── upload.js      # อัปโหลดปก/สื่อ/ภาพโปรไฟล์
│           ├── settings.js    # กติกายืม/ค่าปรับ/พร้อมเพย์/AI
│           ├── reviews.js     # รีวิวและคะแนนหนังสือ
│           ├── favorites.js   # รายการโปรด (wishlist)
│           ├── notifications.js # การแจ้งเตือน + reminder sweep
│           ├── challenges.js  # Reading Challenge + badges
│           ├── recommendations.js # หนังสือแนะนำตามประวัติ
│           ├── branches.js    # สาขา + โอนย้ายเล่ม
│           ├── rooms.js       # จองห้องอ่านหนังสือ/ประชุม
│           ├── ai.js          # AI ค้นหา/คำอธิบาย (OpenAI-compatible)
│           └── export.js      # รายงาน CSV (books/members/loans/overdue)
├── frontend/
│   ├── package.json
│   ├── vite.config.js         # proxy /api, /covers, /avatars → backend
│   ├── index.html
│   └── src/
│       ├── main.jsx, App.jsx
│       ├── api.js             # fetch wrapper + JWT + serverBase + CSV download (สำหรับแอปมือถือ)
│       ├── i18n.js            # พจนานุกรมไทย/อังกฤษ (สลับภาษาได้ทุกหน้า)
│       ├── lib/
│       │   ├── promptpay.js   # สร้าง PromptPay QR payload (EMVCo + CRC16)
│       │   └── barcode.js     # สร้างบาร์โค้ด Code 128 เป็น SVG (สำหรับฉลาก)
│       ├── context/
│       │   ├── AuthContext.jsx
│       │   └── AppSettings.jsx # ธีมสว่าง/มืด + ภาษา TH/EN
│       ├── components/        # Layout (แสดงภาพโปรไฟล์ + 🔔 แจ้งเตือน), BookCard (❤️/คะแนน), RatingStars, NotificationBell, Modal, ...
│       └── pages/
│           ├── LoginPage / RegisterPage
│           ├── CatalogPage          # ค้นหา/กรอง + 🔍 AI search + ✨ แนะนำสำหรับคุณ
│           ├── BookDetailPage       # รายละเอียด + ยืม/จอง/ยืมดิจิทัล + ⭐ รีวิว + ❤️ + หนังสือที่เกี่ยวข้อง
│           ├── MyShelfPage          # ยืม/จอง/ดิจิทัล/❤️ รายการโปรด ของฉัน
│           ├── RoomsPage            # 🗺️ จองห้องอ่านหนังสือ/ประชุม (ตารางสล็อตเวลา)
│           ├── ReaderPage           # PDF Reader (Canvas + Watermark + Highlights)
│           ├── EpubReaderPage       # EPUB Reader
│           ├── AudioPlayerPage      # Audiobook Player
│           ├── AdminDashboardPage   # สถิติ + กราฟ + export CSV/PDF
│           ├── ManageBooksPage      # CRUD + ISBN import + AI คำอธิบาย + ฉลากบาร์โค้ด + สาขา
│           ├── LoansDeskPage        # เคาน์เตอร์ยืม-คืน (สแกนหลายเล่ม) + PromptPay QR
│           ├── MembersPage          # จัดการสมาชิก + export
│           ├── BranchesPage         # 🏛️ สาขาห้องสมุด + โอนย้ายเล่ม (staff)
│           ├── PrintPage            # หน้าพิมพ์ PDF / ฉลากบาร์โค้ด (staff)
│           ├── SettingsPage         # ตั้งค่าระบบ/กติกา/พร้อมเพย์/AI
│           └── ProfilePage          # โปรไฟล์ + 🎯 Reading Challenge + ตราประทับ
├── desktop/                   # แอป Windows (Electron) — npm run installer
│   ├── package.json
│   ├── electron-builder.yml   # ตั้งค่า NSIS installer
│   ├── build/                 # icon.ico / icon.png
│   ├── scripts/               # prepare.mjs (copy build) + make-icon.mjs
│   └── src/main.js            # Electron main (เริ่ม server + first-run seed)
└── mobile/                    # แอป Android (Capacitor) — npm run apk
    ├── package.json
    ├── capacitor.config.json
    ├── assets/icon.png        # ไอคอนต้นฉบับ 1024×1024
    └── android/               # โปรเจกต์ Gradle (build ได้ app-release.apk)
```



***

## 🗄️ โครงสร้างฐานข้อมูล (Database Schema)



| ตาราง              | หน้าที่                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| `users`            | บัญชีผู้ใช้ (username, email, password\_hash, role, member\_type, status)                       |
| `borrow_rules`     | กติกาการยืมตามประเภทสมาชิก (max\_loans, loan\_days, renew\_days, max\_renews, fine\_per\_day)   |
| `books`            | ข้อมูลหลักชื่อเรื่อง (Title, ISBN, Author, DDC, Category, Description, Cover)                   |
| `book_items`       | เล่มจริงแต่ละเล่ม (Barcode, Location, Status: available/checked\_out/reserved/maintenance/lost) |
| `ebook_files`      | ไฟล์สื่อดิจิทัล (Format: pdf/epub/audio, Size, Duration) ผูกกับ book                            |
| `loans`            | รายการยืมเล่มจริง (Due Date, Returned At, Renew Count, Fine Amount, Fine Paid)                  |
| `payments`         | บันทึกการชำระค่าปรับ (Amount, Method, Recorded By)                                              |
| `reservations`     | คิวจองหนังสือ (Status: waiting/ready/fulfilled/cancelled, Ready At, Expires At)                 |
| `digital_loans`    | สิทธิ์ยืมสื่อดิจิทัล (Active, Expires At) — ใช้บังคับ Concurrent Limit                          |
| `reading_progress` | ตำแหน่งอ่าน/ฟังล่าสุดต่อผู้ใช้ต่อไฟล์ (Position, Percent)                                       |
| `reading_sessions` | เวลาอ่านสะสมรายครั้ง (ใช้ทำ Analytics)                                                          |
| `highlights`       | ไฮไลต์/โน้ตต่อหน้า (Text, Note, Color, Page)                                                    |
| `audit_logs`       | Log การทำงานของเจ้าหน้าที่และระบบ                                                               |
| `book_reviews`     | รีวิว/คะแนน 1-5 ต่อผู้ใช้ต่อหนังสือ (1 review/user)                                              |
| `favorites`        | รายการโปรด (wishlist) ต่อผู้ใช้                                                                  |
| `notifications`    | การแจ้งเตือน (type, title dedup key, data JSON, อ่านแล้วเมื่อไร)                                  |
| `user_challenges`  | เป้าหมาย Reading Challenge ต่อผู้ใช้ต่อปี                                                        |
| `branches`         | สาขาห้องสมุด                                                                                    |
| `item_transfers`   | ประวัติโอนย้ายเล่มระหว่างสาขา                                                                    |
| `rooms`            | ห้องอ่านหนังสือ/ประชุม (ชื่อ, ความจุ, เปิดใช้งาน)                                                 |
| `room_bookings`    | การจองห้อง (วันที่, เวลาเริ่ม-จบ, วัตถุประสงค์, สถานะ)                                            |



***

## 🔌 API Overview (สรุป)



| กลุ่ม        | Endpoint หลัก                                                                                                                                         | สิทธิ์              |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Auth         | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`                                                                                 | Public / JWT        |
| Books        | `GET /api/books?search=&category=`, `GET /api/books/:id`, `POST/PUT/DELETE /api/books...`                                                             | JWT / Librarian+    |
| Book Items   | `POST /api/books/:id/items`, `PUT /api/items/:id`, `DELETE /api/items/:id`                                                                            | Librarian+          |
| Loans        | `POST /api/loans`, `POST /api/loans/:id/return`, `POST /api/loans/:id/renew`, `GET /api/loans`                                                        | JWT                 |
| Payments     | `POST /api/loans/:id/pay`                                                                                                                             | Librarian+          |
| Reservations | `POST /api/reservations`, `DELETE /api/reservations/:id`, `GET /api/reservations`                                                                     | JWT                 |
| Digital      | `POST /api/digital/loans`, `GET /api/digital/loans/mine`, `POST /api/digital/loans/:id/release`, `GET/POST /api/digital/progress/:fileId`, `GET /api/digital/highlights?ebookFileId=`, `POST/DELETE /api/digital/highlights` | JWT |
| Media        | `GET /api/files/:fileId/stream?token=...` (Range Streaming, Token-Gated — รับ Bearer header หรือ ?token=)                                 | Active Digital Loan |
| Reports      | `GET /api/reports/dashboard`, `GET /api/reports/overdue`, `GET /api/reports/members`, `GET /api/audit`                                                | Librarian+ / Admin  |
| Users        | `GET /api/users`, `PUT /api/users/:id`                                                                                                                | Librarian+ / Admin  |
| Upload       | `POST /api/upload/cover`, `POST /api/upload/media?bookId=&format=`                                                                                    | Librarian+          |
| Avatar       | `POST /api/upload/avatar`, `DELETE /api/upload/avatar` (ภาพโปรไฟล์ส่วนตัว, บริการที่ `/avatars/`)                                                     | JWT (ตัวเอง)        |
| Settings     | `GET /api/settings` (อ่านได้ทุกคนที่ล็อกอิน — ใช้ในหน้าสมัครสมาชิก), `PUT /api/settings` (แก้ไขกติกายืม/ค่าปรับ/พร้อมเพย์/AI ระบบ) | Librarian+ |
| Reviews      | `GET/POST /api/books/:id/reviews`, `DELETE /api/books/:id/reviews/:reviewId` (ต้องยืมก่อนรีวิว) | JWT |
| Favorites    | `GET /api/favorites`, `POST/DELETE /api/favorites/:bookId`                                       | JWT |
| Notifications| `GET /api/notifications`, `GET /api/notifications/unread-count`, `POST /api/notifications/read-all`, `POST /api/notifications/:id/read` | JWT |
| Challenges   | `GET /api/challenges/me`, `PUT /api/challenges/me` (ตั้งเป้า)                                     | JWT |
| Recommendations | `GET /api/recommendations`, `GET /api/books/:id/related`                                      | JWT |
| AI           | `POST /api/ai/search` (ค้นภาษาธรรมชาติ + fallback), `POST /api/ai/describe` (บรรณารักษ์)          | JWT / Librarian+ |
| ISBN Import  | `GET /api/books/lookup-isbn/:isbn`, `POST /api/books/import-cover`                               | Librarian+ |
| Loans (batch)| `POST /api/loans/batch` — ยืมหลายเล่มในคำขอเดียว                                                 | JWT |
| Export       | `GET /api/export/:what` — books / members / loans / overdue (CSV, UTF-8 BOM)                     | Librarian+ |
| Branches     | `GET /api/branches`, `POST/PUT/DELETE /api/branches/:id`, `GET/POST /api/branches/transfers`     | JWT / Librarian+ |
| Rooms        | `GET /api/rooms`, `POST/PUT/DELETE /api/rooms/:id`, `GET/POST /api/rooms/:id/bookings`, `DELETE /api/rooms/bookings/:id`, `GET /api/rooms/mine/all` | JWT / Librarian+ |

> รายละเอียด request/response อยู่ในโค้ดแต่ละไฟล์ใน 
>
> `backend/src/routes/`



***

## 🚀 Quick Start Guide (Local Development)

### 1. Prerequisites



* **Node.js ≥ 22** (ใช้ `node:sqlite` ที่มีในตัว — ไม่ต้องติดตั้งฐานข้อมูล)

* npm (มาพร้อม Node.js)

### 2. Installation



```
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



```
PORT=5000
JWT_SECRET=change_me_in_production
JWT_EXPIRES=12h
DB_PATH=./data/library.db
UPLOAD_DIR=./uploads
# SERVE_DIST=../frontend/dist   # production: เสิร์ฟ frontend จากไฟล์ build (แอป desktop ตั้งให้เอง)
```

> 💡 กติกาการยืม / โควตาสื่อดิจิทัล / ชั่วโมงถือจอง / เลขพร้อมเพย์ / AI (เปิดใช้, Base URL, Model, API Key) ไม่ใช่ env vars — อยู่ในตาราง `settings` แก้ได้จากหน้า **ตั้งค่า** (Librarian+) หรือ `PUT /api/settings`

### 4. Run Application



```
# รัน Backend + Frontend พร้อมกัน (แนะนำ)
npm run dev

# หรือรันแยก
cd backend  && npm run dev     # API → http://localhost:5000
cd frontend && npm run dev     # Web → http://localhost:5173
```

เปิดเบราว์เซอร์ไปที่ [http://localhost:5173](http://localhost:5173)

### 5. บัญชีทดสอบ (สร้างโดย seed)



| บทบาท             | Username    | Password       |
| ----------------- | ----------- | -------------- |
| Super Admin       | `admin`     | `admin123`     |
| Librarian         | `librarian` | `librarian123` |
| Member (นักศึกษา) | `student1`  | `student123`   |
| Member (อาจารย์)  | `teacher1`  | `teacher123`   |
| Member (ทั่วไป)   | `member1`   | `member123`    |

> ⚠️ รหัสผ่านเหล่านี้ใช้เพื่อการพัฒนา/สาธิตเท่านั้น เปลี่ยนใหม่ก่อนใช้งานจริง

### 6. ลองใช้งานเร็ว ๆ (5 นาที)



1. เข้าสู่ระบบเป็น `student1` → ค้นหาหนังสือ → เปิดหน้ารายละเอียด → **ยืมเล่ม** หรือ **ยืม E-Book** → อ่าน PDF ในเครื่องอ่าน (ลองไฮไลต์ข้อความ/เปลี่ยนโหมดสี) → ปิดเบราว์เซอร์แล้วกลับมา ระบบจำหน้าล่าสุดให้

2. เข้าสู่ระบบเป็น `librarian` → **Loans Desk** → คืนหนังสือที่เกินกำหนด (ระบบคิดค่าปรับให้) → เก็บชำระค่าปรับ

3. เข้าสู่ระบบเป็น `admin` → **Dashboard** → ดูสถิติการยืม/ยอดนิยม/Audit Logs



***

## 📦 สร้าง Windows Installer (.exe)

ระบบสามารถ package เป็นแอปเดสก์ท็อป Windows ด้วย Electron + electron-builder (NSIS installer)

### สร้างไฟล์ installer

```
# ครั้งแรก: ติดตั้ง dependencies ของ desktop (โหลด Electron ~100MB)
npm install --prefix desktop

# build frontend + package → ได้ไฟล์ .exe
npm run installer
```

ไฟล์ที่ได้: **`desktop/release/Comprehensive Library Setup 1.1.0.exe`** (ชื่อไฟล์ตามเวอร์ชันใน `desktop/package.json`)

> ต้อง build บน Windows เท่านั้น (electron-builder สร้าง NSIS target ของ Windows จากเครื่อง Windows)

### ติดตั้งและใช้งาน

* ติดตั้งแบบ per-user (ไม่ต้องมีสิทธิ์ Administrator), เลือกโฟลเดอร์ติดตั้งได้ + สร้าง shortcut บน Desktop / Start Menu
* เปิดครั้งแรก ระบบจะ **สร้างฐานข้อมูลใหม่พร้อมข้อมูลตัวอย่าง** (หนังสือ 12 รายการ + สื่อดิจิทัล + บัญชีทดลองเหมือนตารางด้านบน) ใน `%APPDATA%\comprehensive-library-desktop`
* ข้อมูลจริง (DB + ไฟล์สื่อ + ภาพโปรไฟล์) อยู่ที่โฟลเดอร์ดังกล่าวทั้งหมด — ถอนติดตั้งแล้วติดตั้งใหม่/อัปเดตเวอร์ชัน ข้อมูลไม่หาย (ลบเองได้จากโฟลเดอร์นี้)
* แอปเลือก port อัตโนมัติ (ใช้ 5000 ก่อน ถ้าว่าง) — ดู port จริงได้ที่ `%APPDATA%\comprehensive-library-desktop\server.log`

### เข้าถึงจากเครื่องอื่นใน LAN

Server ที่อยู่ในแอปเปิดรับการเชื่อมต่อทุก interface — เครื่องอื่นในเครือข่ายเดียวกันเข้า `http://<IP-ของเครื่องที่ติดตั้ง>:5000` ผ่านเบราว์เซอร์ได้เลย (ครั้งแรก Windows Firewall จะถามอนุญาต — กด Allow)

### ข้อควรรู้

* ไฟล์ .exe ยังไม่ได้ทำ code signing → Windows SmartScreen จะแสดงคำเตือนตอนติดตั้งครั้งแรก (กด "More info" → "Run anyway") — ปกติของโปรเจกต์ที่ไม่ได้ซื้อ certificate
* ต้องการ .msi? เพิ่มได้โดยรัน `npx electron-builder --win msi` ในโฟลเดอร์ desktop (target ยังเป็น experimental)
* ไอคอนแอปสร้างจาก `desktop/scripts/make-icon.mjs` — แก้ลายได้แล้วรัน `npm run icon --prefix desktop` (หรือวาง `desktop/build/icon.ico` ของจริงแทนได้เลย)

***

## 📱 Android APK (แอปมือถือ — ไคลเอนต์เชื่อมต่อเซิร์ฟเวอร์)

แอป Android สร้างด้วย Capacitor — เป็น**ไคลเอนต์**ที่เชื่อมต่อไปยังเซิร์ฟเวอร์ห้องสมุด (เครื่อง PC ที่ติดตั้งโปรแกรม / Windows Installer ด้านบน) เพราะ backend (Node.js + SQLite) รันบน Android ไม่ได้

### สร้างไฟล์ APK

ต้องมี JDK 17+ และ Android SDK ในเครื่อง (แนะนำติดตั้ง Android Studio)

```
# ครั้งแรก: ติดตั้ง dependencies ของ mobile
npm install --prefix mobile

# build frontend + sync + build APK → ได้ไฟล์ .apk
npm run apk
```

ไฟล์ที่ได้: **`mobile/android/app/build/outputs/apk/release/app-release.apk`** (ลงชื่อด้วย keystore ของโปรเจกต์ ติดตั้งได้ทันที)

### ติดตั้งและใช้งานบนมือถือ

1. คัดลอก `app-release.apk` ไปที่มือถือแล้วเปิดติดตั้ง (Android จะถามอนุญาต "ติดตั้งจากแหล่งที่ไม่รู้จัก" — อนุญาต)
2. เปิดแอปครั้งแรก → ขยายกล่อง **"⚙️ ที่อยู่เซิร์ฟเวอร์"** → กรอก URL ของเครื่อง server เช่น `http://192.168.1.10:5000` → กด **บันทึก** (แอปจะทดสอบการเชื่อมต่อให้)
3. ล็อกอินได้เลย — ใช้งานได้ทุกฟีเจอร์เหมือนเว็บ (ค้นหา/ยืม/จอง/อ่าน PDF·EPUB/ฟังเสียง/โปรไฟล์)

### ข้อควรรู้

* มือถือต้องอยู่ **WiFi เดียวกัน** กับเครื่อง server (หรือเข้าถึง server ผ่านเน็ต/VPN) — ดู IP ของเครื่อง server ได้จากไฟล์ `%APPDATA%\comprehensive-library-desktop\server.log`
* แอปอนุญาต HTTP แบบ cleartext (`usesCleartextTraffic`) และใช้ origin `http://localhost` (`server.androidScheme`) เพื่อให้เรียก server แบบ HTTP ใน LAN ได้ครบทั้ง API และรูปภาพ
* **JDK 21:** Capacitor 8 ต้องการ Java 21 — ถ้าเครื่องไม่มี ให้ชี้ `org.gradle.java.home` ใน `mobile/android/gradle.properties` ไปที่ JDK 21+ ที่ติดตั้งไว้ (ค่าปัจจุบันในไฟล์เป็น path ของเครื่องที่ build — แก้ตามเครื่องตัวเอง หรือตั้ง `JAVA_HOME` แทน)
* แก้ไขไอคอนแอป: แก้ `desktop/scripts/make-icon.mjs` แล้วรัน `npm run icon --prefix mobile`
* keystore ลงชื่อ APK: `mobile/android/keystore.jks` (รหัสผ่าน `library123` — dev keystore, ห้ามใช้กับ Play Store จริง) — เก็บไฟล์นี้ไว้เพื่อให้เวอร์ชันถัดไปติดตั้งทับได้



***

## 🔒 Security & Protection (ความปลอดภัยที่ใช้งานจริงในโค้ด)



1. **Password Hashing:** bcrypt (salt ต่อผู้ใช้) — ไม่เก็บรหัสผ่านเป็นข้อความล้วน

2. **JWT Session:** ทุก API ตรวจสอบ Bearer Token + บทบาท (RBAC Guard ทุกเส้น) — ถ้ายังไม่ตั้ง `JWT_SECRET` เซิร์ฟเวอร์จะเตือนดัง ๆ ตอนบูต

3. **Rate Limiting:** จำกัดยิง login 10 ครั้ง/15 นาที, สมัคร 5 ครั้ง/ชม., อัปโหลด 60 ครั้ง/15 นาที ต่อ IP (ปิดได้ด้วย `RATE_LIMIT_OFF=1` สำหรับ test)

4. **Token-Gated Media Streaming:** ไฟล์ PDF/EPUB/เสียงเข้าถึงได้เฉพาะผู้มี **สิทธิ์ยืมดิจิทัลที่ยังไม่หมดอายุ** (ตรวจทุกคำขอ stream รวมถึง Range Request)

5. **Watermarking:** Reader วาดลายน้ำ (อีเมลผู้ใช้ + เวลา) ทับเนื้อหาแบบ Dynamic เพื่อจับคู่ผู้รั่วไหลเมื่อแคปหน้าจอ

6. **Concurrent Digital Limit:** จำกัดจำนวนสื่อที่ยืมพร้อมกันต่อบัญชี (ค่าเริ่มต้น 3) พร้อมหมดอายุสิทธิ์อัตโนมัติ (มี sweep ตรวจทุก 15 นาที)

7. **Upload Guard:** จำกัดประเภท/ขนาดไฟล์, ชื่อไฟล์สุ่มใหม่เสมอ, และ **ตรวจ magic bytes** ของเนื้อหาไฟล์จริง (ไฟล์แฝงปลอมชื่อ .png/.pdf ถูกปฏิเสธ)

8. **DB-level guards:** unique index ป้องกันการจองห้องซ้อนเวลา + performance indexes บน query ยอดฮิต

## 🧰 Maintenance (สำรองข้อมูลและทดสอบ)

```
npm run backup        # snapshot ฐานข้อมูล → backend/backups/ (เก็บ 14 รุ่นล่าสุด, ใช้ได้แม้ server กำลังรัน)
npm run backup -- --with-uploads   # สำรองรวมโฟลเดอร์สื่อ uploads/ ด้วย
npm test              # integration test 15 ชุด — boot server ชั่วคราว + seed ใหม่ + ยิง API จริง
```

> สำรองขั้นต่ำที่ควรทำ: `npm run backup` เป็นงวด ๆ (หรือตั้ง Task Scheduler) + สำรองโฟลเดอร์ `backend/uploads/`

## 🗺️ Roadmap



* [ ] Offline Reading (PWA) พร้อม Encrypted Cache บนอุปกรณ์

* [ ] Video Media + ประมวลผลไฟล์ด้วย FFmpeg (transcode/hls)

* [ ] DRM เข้ารหัสไฟล์บน Storage (AES-256) และถอดรหัสใน Memory

* [ ] Barcode/QR สแกนผ่านกล้อง + RFID Integration

* [ ] แจ้งเตือนอีเมล (ครบกำหนดคืน / หนังสือที่จองพร้อมรับ)

* [ ] ย้ายไป PostgreSQL + Redis + S3/MinIO เมื่อขึ้น Production

* [ ] Bulk import หนังสือจากไฟล์ CSV



***

## 📄 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.