# BKonnect · Tìm và trả đồ ở Bách Khoa

Ứng dụng Expo SDK 57 và API Node.js 24.11+ / Express / PostgreSQL trong cùng bản clone. Trước khi chạy API, [tạo database và đặt `DATABASE_URL`](backend/db/README.md). Mọi dữ liệu tài khoản, bài đăng và yêu cầu nhận đồ đi qua API. Không dùng tài khoản mẫu cũ, CAS hoặc mật khẩu của trường.

## Chạy ngay trên Windows

Tắt hai tiến trình cũ bằng Ctrl+C nếu chúng vẫn chạy. Mở **hai cửa sổ PowerShell** tại thư mục gốc `bkonnect-backend`. Các lệnh sau không cần chạy trong `bkonnect-app`.

**Lần đầu trên máy mới** dùng Node 24.11 trở lên và chạy một lần.

```powershell
Set-Location 'D:\HCMUT 261\Mobile\BKonnect\bkonnect-backend'
npm ci
npm ci --prefix backend
```

**Cửa sổ 1** chạy API trên máy tính.

```powershell
Set-Location 'D:\HCMUT 261\Mobile\BKonnect\bkonnect-backend'
npm run api
```

Kiểm tra [trạng thái API](http://127.0.0.1:3000/health). Nếu thử trên điện thoại cùng Wi-Fi riêng, dùng **`npm run api:lan` thay cho `npm run api`**. Chế độ này cho phép thiết bị cùng mạng truy cập API qua HTTP, chỉ dùng tài khoản và dữ liệu thử. Cả hai lệnh đều chạy source mới nhất. Đừng chạy hai API trên cùng cổng.

**Cửa sổ 2** khởi động app.

```powershell
Set-Location 'D:\HCMUT 261\Mobile\BKonnect\bkonnect-backend'
npm start
```

- **Trình duyệt** · Nhấn **w**. Cổng Expo có thể là 8081 hoặc 8082. Ứng dụng tự gọi API ở cổng 3000. Mỗi tab giữ phiên độc lập trong bộ nhớ, tải lại trang sẽ cần đăng nhập lại.
- **Điện thoại** · Chạy API ở chế độ LAN, mở Expo Go tương thích SDK 57 và quét QR. Kiểm tra [hướng dẫn Expo](https://docs.expo.dev/get-started/start-developing/) nếu thiết bị yêu cầu đăng nhập Expo. Mở đường dẫn `/health` in ở cửa sổ 1 trên điện thoại trước khi đăng ký. Trong bản phát triển, dòng API bên dưới màn hình đăng nhập phải đúng địa chỉ máy chạy server.
- **Nhiều card mạng hoặc VPN** · Ví dụ, IP Wi-Fi thực tế của máy là 192.168.1.5. Tại cửa sổ 1 đặt `$env:LAN_IP='192.168.1.5'` rồi chạy `npm run api:lan`. Tại cửa sổ 2 đặt `$env:EXPO_PUBLIC_API_URL='http://192.168.1.5:3000/api/v1'` rồi chạy lại `npm start -- --clear`. Có thể đặt biến này trong `.env.local` ở thư mục gốc. Không đặt bí mật vào biến EXPO_PUBLIC. Mọi cấu hình bí mật thuộc `backend/.env`.
- Địa chỉ `127.0.0.1` trên điện thoại chỉ đến chính điện thoại. Khi dùng mạng công cộng hoặc cần truy cập ngoài Wi-Fi, dùng API triển khai có HTTPS. Tunnel của Expo không tự đưa API lên mạng.

## Đăng ký và thử hai tài khoản

1. Bấm **Tạo tài khoản**. Dùng họ tên, MSSV 6–12 chữ số, email thử đuôi `@hcmut.edu.vn` và mật khẩu BKonnect riêng 8–128 ký tự. Với cấu hình local, ví dụ `test-an01@hcmut.edu.vn` và `2400101`. Không dùng email ví dụ với nhà cung cấp gửi thư thật.
2. Xem dòng **[local mail]** trong cửa sổ 1. Dán mã sau chữ `verify` vào app. Mã mới nhất có hiệu lực 15 phút và dùng một lần. Nếu tài khoản chưa xác minh, đăng nhập lại và bấm **Gửi lại mã**. Mặc định không có email gửi ra ngoài. Muốn nhận email thật, xem [cách gửi bằng Gmail](backend/README.md#4-cấu-hình-dữ-liệu-và-điện-thoại).
3. Đăng xuất ở **Cá nhân**, sau đó đăng nhập bằng email hoặc MSSV. **Quên mật khẩu?** gửi mã có nhãn `reset`. Đặt lại mật khẩu sẽ thu hồi các phiên cũ. Chỉ tùy chọn ghi nhớ trên thiết bị di động mới lưu phiên vào SecureStore.
4. Dùng hai tab hoặc hai thiết bị. A báo mất ví ở H1, B đăng bài nhặt ví cùng danh mục và địa điểm. Ở tab A chọn **Hoạt động → Khớp → Làm mới hoạt động**, mở gợi ý, kiểm tra bài mất liên kết và gửi đặc điểm riêng. Có thể tìm bằng từ khóa trên trang chủ.
5. B mở **Hoạt động → Yêu cầu**, làm mới, kiểm tra bằng chứng và chấp nhận. Kiểm tra liên hệ sau khi chấp nhận. B xác nhận đã giao, A làm mới và xác nhận đã nhận. Sau cùng, bài nhặt đã trả và bài mất đã tìm lại. Nếu giao thất bại, chọn **Giao không thành công** khi đang bàn giao.
6. Thử chỉnh sửa, đóng hoặc xóa một bài khác ở **Hoạt động**. Bài đang được giữ chỗ sẽ khóa thao tác sửa. Ảnh minh họa có URL truy cập công khai. Chỉ dùng ảnh đã che dữ liệu nhạy cảm. Bằng chứng gửi riêng gồm mô tả và ảnh tùy chọn, chỉ người gửi và người nhặt mở được.

## Đọc và kiểm tra mã

| Khu vực | Điểm bắt đầu |
|---|---|
| Màn hình đăng nhập | [login.tsx](src/app/login.tsx) và [điều hướng theo phiên](src/app/_layout.tsx) |
| HTTP và token | [Cấu hình từng nền tảng](src/services/apiService.ts), [làm mới phiên](src/services/client.ts) |
| Dữ liệu dùng chung | [Nhận diện người dùng, cập nhật hoạt động](src/features/app-state/app-state-context.tsx) |
| Nghiệp vụ backend | [Cấu hình và tài liệu API](backend/README.md), [tài khoản](backend/src/auth.js), [nhận và trả đồ](backend/src/workflow.js) |
| Kiểm chứng | [Kiểm thử kết nối ứng dụng và API](backend/test/client.test.js), [quyền riêng tư và bàn giao](backend/test/workflow.test.js) |

```powershell
npm run typecheck
npm run lint
npm test
npm --prefix backend run build
```

`npm test` chạy trên dữ liệu tạm. Các kiểm thử tự động bao gồm phiên hết hạn, làm mới đồng thời, mã xác minh, reset, quyền truy cập, trao trả giữa hai người, phục hồi sau khi khởi động lại, upload và cấu hình giám sát. `npm --prefix backend start` dùng bản đã build. Nếu sửa source hãy build lại, hoặc dùng `npm run api` trong quá trình phát triển.

## Trước khi phát hành

- **Backend** · Đưa API lên máy chủ có HTTPS và đĩa lưu bền. Cấu hình `NODE_ENV=production`, `PUBLIC_BASE_URL`, `HOST`, `PORT`, `DATA_DIR` và dịch vụ gửi mã thật như [hướng dẫn backend](backend/README.md). Dùng Gmail, Resend hoặc webhook riêng. Đặt `WEB_ORIGINS` nếu phục vụ web. Không gửi mật khẩu BKonnect đến hệ thống trường.
- **Android** · [eas.json](eas.json) có profile preview tạo APK. Kiểm tra mã ứng dụng `app.bkonnect.mobile` trong app.json trước khi ký. Chọn đúng tài khoản và dự án EAS của nhóm. Đặt `EXPO_PUBLIC_API_URL` trỏ đến API HTTPS thật trong môi trường EAS preview. Chạy `npx eas-cli@latest build --platform android --profile preview` khi sẵn sàng gửi source lên EAS. Cần thử APK trên Android 13 và kiểm tra đăng ký, phiên, mất mạng, chọn ảnh, quay lại app và bàn giao trước khi chia sẻ.
- **Theo dõi** · Endpoint `/metrics` mặc định tắt. Để bật, cấp biến bí mật `METRICS_TOKEN` dài ít nhất 32 ký tự cho server. Dùng [cấu hình Prometheus mẫu](backend/prometheus.example.yml) và tệp chứa cùng giá trị token. Chỉ cho phép máy giám sát truy cập. Dùng HTTPS nếu thu thập từ xa. Số yêu cầu ở từng trạng thái nằm trong `bkonnect_claims`. Đánh giá tỷ lệ trả thành công bằng số COMPLETED trên tổng yêu cầu trong cùng tập dữ liệu. So sánh số phản hồi 5xx với tổng phản hồi từ `bkonnect_api_requests_total`. Bộ đếm HTTP bắt đầu lại khi server khởi động lại. Đây là số liệu phía server, chưa phản ánh lỗi mạng trước khi tới server hay crash trên thiết bị.
- **Bằng chứng** · [Cấu hình kiểm tra tự động](.github/workflows/checks.yml) cần được đưa lên repository của nhóm cùng cả `src/`, `backend/` và [AI_ASSISTANCE.md](AI_ASSISTANCE.md). Bản clone này có đóng góp AI mức L3. Cần tự triển khai, kiểm chứng và ghi nhận đóng góp của thành viên theo đề. Không dùng dữ liệu thử làm bằng chứng người dùng thật.
