# Khởi chạy database BKonnect

Môi trường đã dùng gồm PostgreSQL 18, Node.js 22 và npm. Khởi động PostgreSQL trước khi chạy migration.

## 1. Tạo database trên máy mới

Mở `psql` bằng tài khoản có quyền tạo role và database.

```sh
psql -U postgres -d postgres
```

Chạy lần lượt các lệnh sau trong `psql`. Khi được hỏi, nhập mật khẩu cho tài khoản `bkonnect`.

```sql
CREATE ROLE bkonnect LOGIN;
\password bkonnect
CREATE DATABASE bkonnect OWNER bkonnect;
\q
```

Nếu đã có database và tài khoản sở hữu database, chuyển sang bước 2.

## 2. Cấu hình kết nối

Từ thư mục gốc của dự án, chạy các lệnh sau trong terminal.

```sh
cd backend
npm ci
```

Nếu chưa có `backend/.env`, sao chép `.env.example` thành `.env` trong thư mục `backend/`. Cập nhật `DATABASE_URL` theo tài khoản, mật khẩu, cổng và tên database trên máy.

```dotenv
DATABASE_URL=postgresql://bkonnect:change_me@127.0.0.1:5432/bkonnect
```

Thay `change_me` bằng mật khẩu đã đặt. Mã hóa các ký tự đặc biệt trong mật khẩu theo định dạng URL, ví dụ `@` thành `%40`.

## 3. Khởi tạo bảng và dữ liệu danh mục

Chạy trong thư mục `backend/`.

```sh
npm run db:migrate
```

Lần đầu, lệnh này tạo bảng, nạp danh mục và cài đặt hàm bàn giao. Các lần sau, lệnh chỉ chạy những file SQL chưa có trong `schema_migrations`. Dòng `Applied migrations: none` cho biết database đã cập nhật đủ các migration.

Để khởi động máy chủ Express sau khi hoàn tất, chạy `npm start` trong cùng thư mục.
