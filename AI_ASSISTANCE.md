# Ghi nhận hỗ trợ của AI cho bản tham khảo backend

Phạm vi ghi nhận là các thay đổi backend và mobile bổ sung trong bản clone trên nhánh `codex/backend-a3` từ mốc `936ea81`. Bảng chỉ mô tả thay đổi trong bản clone. Nhóm cần ghi nhận riêng công việc của mình.

| Phần việc | Công cụ và mức | Nội dung do AI thực hiện | Kiểm tra do AI chạy |
|---|---|---|---|
| Máy chủ và lưu trữ | OpenAI Codex · L3 | Tạo ứng dụng Express, cấu hình khởi động, SQLite và giao dịch trong `backend/src/{server.js,app.js,db.js,schema.sql,validation.js}`. | Build, khởi động bản build, kiểm tra `/health`, mở lại dữ liệu. |
| Tài khoản | OpenAI Codex · L3 | Viết `backend/src/auth.js` xử lý mật khẩu, phiên, xác minh và đặt lại mật khẩu. | `backend/test/auth.test.js`. Chưa thử dịch vụ gửi email thật. |
| Đăng tin, tìm kiếm và gợi ý | OpenAI Codex · L3 | Viết `backend/src/{items.js,uploads.js,activities.js}`, dựa trên các trường của app và bản mô tả API sẵn có. | `backend/test/items.test.js` và `backend/test/integration.test.js`. |
| Bài mất, nhận đồ và bàn giao | OpenAI Codex · L3 | Phát triển lại luồng từ bản thử nghiệm trong bộ nhớ, lưu bằng SQLite, kiểm tra quyền và trạng thái ở `backend/src/workflow.js` và `backend/src/modules/`. | `backend/test/workflow.test.js`, kiểm thử tích hợp và demo hai tài khoản. |
| Kiểm thử, build và tài liệu | OpenAI Codex · L3 | Viết các kiểm thử, kịch bản demo và build, cấu hình npm, README backend và chỉ dẫn từ README chính. | Chạy build, ESLint backend, 17 kiểm thử tự động, demo và kiểm tra phản hồi server. |
| Tích hợp, trạng thái và giao diện | OpenAI Codex · L3 | Viết lại xác thực, phiên, giao tiếp HTTP, màn hình và biểu mẫu trong `src/app`, `src/services`, `src/features`, `src/components`, `src/types/domain.ts`. | Typecheck, lint, bundle cho hai nền tảng, hai phiên trình duyệt độc lập với Express và SQLite tạm. |
| Vận hành | OpenAI Codex · L3 | Bổ sung gửi thư, CORS, endpoint Prometheus, cấu hình APK và CI. | Kiểm thử cấu hình mail giả lập, dữ liệu tổng hợp và preflight. Chưa phát hành hoặc dùng dịch vụ mail thật. |
| Chuyển sang PostgreSQL | Claude Code · L3 | Viết `backend/db/migrations/004_backend_features.sql` và chuyển các truy vấn trong `backend/src`, kiểm thử, demo từ SQLite sang PostgreSQL. `backend/src/db.js`, `backend/db/migrate.js` và migration 001 đến 003 là của Nguyen Hoang Anh (PR #10), giữ nguyên. | Build, ESLint backend, 24 kiểm thử tự động và demo trên PostgreSQL 16. |

**Đóng góp độc lập và người phụ trách.** Đầu vào gồm mã nguồn mobile, tài liệu API và bản backend thử nghiệm đã có. Chưa có thông tin xác nhận thành viên nào tự triển khai, sửa đổi hoặc kiểm chứng các thay đổi backend ở trên. Các lần kiểm tra tự động do Codex chạy không được ghi nhận là kiểm chứng của sinh viên.

**Dùng cho Assignment 3.** Đây là bản tham khảo L3. Mục 5 của đề không cho phép nộp sản phẩm được tạo hoàn toàn hoặc chủ yếu bởi AI. Khi nhóm tự triển khai và tích hợp, cần ghi lại đúng tên thành viên phụ trách từng phần, thay đổi thực tế, cách kiểm tra và bằng chứng như commit hoặc kết quả thử trên thiết bị. Cập nhật hồ sơ này và phần khai báo trong báo cáo theo công việc thực tế.
