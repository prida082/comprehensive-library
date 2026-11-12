// Shared seed dataset used by make-assets.mjs (covers/demo media) and seed.mjs (database).
export const RULES = [
  { member_type: 'student', max_loans: 5, loan_days: 14, renew_days: 7, max_renews: 2, fine_per_day: 2 },
  { member_type: 'teacher', max_loans: 10, loan_days: 30, renew_days: 14, max_renews: 3, fine_per_day: 1 },
  { member_type: 'general', max_loans: 3, loan_days: 7, renew_days: 7, max_renews: 1, fine_per_day: 5 },
];

export const USERS = [
  { username: 'admin',     password: 'admin123',     email: 'admin@library.local',      full_name: 'ผู้ดูแลระบบหลัก',        role: 'admin',     member_type: 'general' },
  { username: 'librarian', password: 'librarian123', email: 'librarian@library.local',  full_name: 'สมศรี บรรณารักษ์ใจดี',   role: 'librarian', member_type: 'general' },
  { username: 'student1',  password: 'student123',   email: 'student1@university.local', full_name: 'สุขุมาล ใจดี',           role: 'member',    member_type: 'student' },
  { username: 'teacher1',  password: 'teacher123',   email: 'teacher1@university.local', full_name: 'ผศ.ดร. วิชัย ปัญญาดี',   role: 'member',    member_type: 'teacher' },
  { username: 'member1',   password: 'member123',    email: 'member1@mail.local',       full_name: 'สมชาย รักอ่าน',          role: 'member',    member_type: 'general' },
  { username: 'member2',   password: 'member123',    email: 'member2@mail.local',       full_name: 'มาลี ชอบเรียน',          role: 'member',    member_type: 'general' },
  { username: 'member3',   password: 'member123',    email: 'member3@mail.local',       full_name: 'ประเสริฐ เก่งกล้า',       role: 'member',    member_type: 'general' },
];

export const BOOKS = [
  {
    title: 'Foundations of Modern Library Science', author: 'ดร. สมชาย ประเสริฐกุล',
    isbn: '978-616-000-001-1', publisher: 'สำนักพิมพ์ปัญญาธิปไตย', pub_year: 2022, ddc: '020',
    category: 'Library Science', language: 'อังกฤษ', copies: 2, location: 'A1-01',
    description: 'ตำราพื้นฐานว่าด้วยหลักการจัดการห้องสมุดสมัยใหม่ ครอบคลุมการจัดหา การจัดหมวดหมู่ และการให้บริการ (ไฟล์ตัวอย่างเนื้อหาเพื่อการสาธิต)',
    digital: { asset: 'sample-library-science.pdf', format: 'pdf', pages: 6 },
  },
  {
    title: 'Data Structures in Practice', author: 'Annika Wongsrisuk',
    isbn: '978-616-000-002-8', publisher: 'CodePath Publishing', pub_year: 2023, ddc: '005.7',
    category: 'Computer Science', language: 'อังกฤษ', copies: 2, location: 'B2-04',
    description: 'โครงสร้างข้อมูลเพื่อการใช้งานจริง ทั้ง Array, Tree, Graph และเทคนิคเลือกโครงสร้างที่เหมาะสม (ไฟล์ตัวอย่างเนื้อหาเพื่อการสาธิต)',
    digital: { asset: 'sample-data-structures.pdf', format: 'pdf', pages: 8 },
  },
  {
    title: 'The Digital Preservation Handbook', author: 'Elena Martinez',
    isbn: '978-616-000-003-5', publisher: 'Archive House', pub_year: 2021, ddc: '025.84',
    category: 'Library Science', language: 'อังกฤษ', copies: 2, location: 'A1-06',
    description: 'คู่มือการอนุรักษ์ทรัพยากรดิจิทัลระยะยาว ตั้งแต่การจัดเก็บ metadata จนถึงแผนฟื้นฟูข้อมูล (ไฟล์ตัวอย่างเนื้อหาเพื่อการสาธิต)',
    digital: { asset: 'sample-digital-preservation.epub', format: 'epub' },
  },
  {
    title: 'Machine Learning Fundamentals', author: 'Prof. David Chen',
    isbn: '978-616-000-004-2', publisher: 'Neural Press', pub_year: 2024, ddc: '006.31',
    category: 'Computer Science', language: 'อังกฤษ', copies: 1, location: 'B2-11',
    description: 'พื้นฐานการเรียนรู้ของเครื่อง ตั้งแต่ regression จนถึง neural network (สื่อเสียงตัวอย่างเพื่อการสาธิต)',
    digital: { asset: 'sample-audiobook-1.wav', format: 'audio' },
  },
  {
    title: 'World History Atlas', author: 'Hiroyuki Tanaka',
    isbn: '978-616-000-005-9', publisher: 'Cartographia', pub_year: 2020, ddc: '911',
    category: 'History', language: 'อังกฤษ', copies: 2, location: 'D3-02',
    description: 'สมุดภาพแผนที่ประวัติศาสตร์โลกจากยุคโบราณถึงปัจจุบัน',
  },
  {
    title: 'Astronomy for Curious Minds', author: 'Stella Novak',
    isbn: '978-616-000-006-6', publisher: 'Starlight Books', pub_year: 2023, ddc: '520',
    category: 'Science', language: 'อังกฤษ', copies: 1, location: 'E1-08',
    description: 'ดาราศาสตร์เบื้องต้นสำหรับผู้สนใจทั่วไป (ไฟล์ตัวอย่างเนื้อหาเพื่อการสาธิต)',
    digital: { asset: 'sample-astronomy.epub', format: 'epub' },
  },
  {
    title: 'Introduction to Philosophy', author: 'อรุณี กิตติกร',
    isbn: '978-616-000-007-3', publisher: 'สำนักพิมพ์ธรรมดา', pub_year: 2019, ddc: '100',
    category: 'Philosophy', language: 'ไทย', copies: 1, location: 'F2-01',
    description: 'แนะนำปรัชญาตะวันตกและตะวันออกอย่างเข้าใจง่าย ตั้งแต่ยุคโบราณถึงปรัชญาสมัยใหม่',
  },
  {
    title: 'Creative Writing Guidebook', author: 'มนตรี ทรงศักดิ์',
    isbn: '978-616-000-008-0', publisher: 'ปากกาเพชร', pub_year: 2021, ddc: '808',
    category: 'Language', language: 'ไทย', copies: 1, location: 'G1-03',
    description: 'คู่มือการเขียนสร้างสรรค์ ทั้งเรื่องสั้น บทความ และบทกวี พร้อมแบบฝึกหัดท้ายบท',
  },
  {
    title: "Children's Story Treasury", author: 'กัญยา รื่นเริง',
    isbn: '978-616-000-009-7', publisher: 'นิทานดีดี', pub_year: 2022, ddc: '398.2',
    category: 'Children', language: 'ไทย', copies: 2, location: 'H1-01',
    description: 'รวมนิทานพื้นบ้านและเรื่องเล่าสำหรับเด็ก 40 เรื่อง พร้อมภาพประกอบสีสันสดใส',
  },
  {
    title: 'Research Methods Handbook', author: "Dr. James O'Brien",
    isbn: '978-616-000-010-3', publisher: 'Academic Vertex', pub_year: 2024, ddc: '001.42',
    category: 'Library Science', language: 'อังกฤษ', copies: 1, location: 'A2-05',
    description: 'ระเบียบวิธีวิจัยฉบับปฏิบัติจริง ทั้งเชิงปริมาณและเชิงคุณภาพ',
  },
  {
    title: 'Digital Media and Society', author: 'พิมพ์ชนก สุวรรณภาพ',
    isbn: '978-616-000-011-0', publisher: 'MediaScope', pub_year: 2023, ddc: '302.23',
    category: 'Computer Science', language: 'ไทย', copies: 1, location: 'B3-07',
    description: 'ผลกระทบของสื่อดิจิทัลต่อสังคม วัฒนธรรม และการสื่อสารในยุคแพลตฟอร์ม (สื่อเสียงตัวอย่างเพื่อการสาธิต)',
    digital: { asset: 'sample-audiobook-2.wav', format: 'audio' },
  },
  {
    title: 'The Art of Reading', author: 'Charles Emerson',
    isbn: '978-616-000-012-7', publisher: 'Page & Ink', pub_year: 2018, ddc: '028.9',
    category: 'Fiction', language: 'อังกฤษ', copies: 2, location: 'J1-02',
    description: 'นวนิยายอบอุ่นเกี่ยวกับร้านหนังสือเล่มเก่าและผู้คนที่มาพบกันที่นั่น',
  },
];
