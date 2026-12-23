# BKonnect Backend

Đây là API cho luồng tìm và trả đồ tại HCMUT. Bạn có thể build, chạy thử và đọc mã ở đây mà không cần mở Expo, cài Android Studio hay tạo tài khoản dịch vụ ngoài. Máy cần có PostgreSQL. Ứng dụng trong bản clone đã dùng API này. Xem [cách khởi động cả hai phần](../README.md).

## 1. Build và chạy lần đầu trên Windows

Dùng **Node.js 24.11 trở lên** kèm npm. Bản này đã chạy với Node 24.11.1. Mở **PowerShell**. Nếu đang ở dấu nhắc `>` của Node, gõ `.exit` trước. Mọi lệnh bên dưới chạy từ thư mục **backend** có [package.json của API](package.json).

Làm trước bước 1 và 2 của [hướng dẫn database](db/README.md) để tạo database PostgreSQL và đặt `DATABASE_URL` trong `.env`. `npm run demo`, `npm test`, `npm start` và `npm run dev` đều cần kết nối này.

```powershell
Set-Location 'D:\HCMUT 261\Mobile\BKonnect\bkonnect-backend\backend'
node --version
npm ci
npm run build
npm run demo
npm test
npm start
```

Nếu di chuyển bản clone, thay đường dẫn đầu tiên bằng đường dẫn mới. Nếu đã đứng ở thư mục gốc của bản clone, dùng `Set-Location .\backend`. Lần đầu `npm ci` cần tải các gói có trong `package-lock.json`. Không cần cài các gói của app mobile ở thư mục cha để chạy backend.

| Lệnh | Điều xảy ra |
|---|---|
| `npm ci` | Cài đúng phiên bản thư viện đã khóa trong dự án. |
| `npm run build` | Kiểm tra cú pháp JavaScript, chép mã chạy sang `dist/`, rồi thử nạp các đường dẫn API. Không cần PostgreSQL. |
| `npm run demo` | Dùng bản build, khởi động một server tạm với hai tài khoản, gọi HTTP rồi tự tắt. Dữ liệu nằm trong một schema PostgreSQL tạm, bị xóa khi xong. |
| `npm test` | Chạy kiểm thử trên `src/`, mỗi kịch bản dùng một schema PostgreSQL tạm riêng. |
| `npm run db:migrate` | Chạy các file trong `db/migrations` chưa được áp dụng. Server cũng tự làm việc này khi khởi động. |
| `npm start` | Chạy `dist/server.js` với database trong `DATABASE_URL`. Giữ cửa sổ này mở. |
| `npm run dev` | Chạy `src/server.js` và tự khởi động lại khi sửa mã. Dừng `npm start` trước nếu dùng chung cổng. |
| `npm run check` | Kiểm tra cú pháp các tệp JavaScript trong `src/`. |

Mở **PowerShell thứ hai** để kiểm tra server đang chạy.

```powershell
Invoke-RestMethod 'http://127.0.0.1:3000/health' | ConvertTo-Json
```

Bạn cần thấy `{"success":true,"data":{"status":"ok"}}`. Endpoint này cũng đọc thử bảng người dùng. Dừng server bằng **Ctrl+C**. Lần sau chỉ cần `npm start` nếu chưa đổi mã. Sau khi sửa `src/`, chạy lại `npm run build` trước khi dùng `npm start` hoặc `npm run demo`.

## 2. Hiểu luồng trả đồ bằng demo

Chạy riêng `npm run demo` khi đã build. Có thể giữ server chính đang chạy vì demo tự chọn cổng khác. Đọc [scripts/demo.js](scripts/demo.js) song song với kết quả để thấy từng yêu cầu gửi lên API.

1. An báo mất ví ở H1. Bài của An có trạng thái `SEARCHING`.
2. Bình đăng tin nhặt ví. Bài của Bình có trạng thái `OPEN`.
3. An thấy gợi ý đạt 9/10 điểm. An gửi `note` mô tả dấu hiệu riêng và liên kết bài mất với bài nhặt. Yêu cầu nhận đồ (claim) đang `PENDING`.
4. Bình chấp nhận. Claim chuyển sang `ACCEPTED`. Món đồ tạm ẩn khỏi bảng tin. Hai bên có thể xem thông tin liên hệ trong claim.
5. Bình xác nhận đã giao. Nếu chỉ Bình bấm thêm lần nữa thì claim vẫn chờ An.
6. An xác nhận đã nhận. Dòng cuối phải có **`COMPLETED / RETURNED / RECOVERED`**, lần lượt là trạng thái của claim, bài nhặt và bài mất.

**Thử tự giải thích** vì sao máy chủ phải biết ai gửi yêu cầu xác nhận. Mở [handover.service.js](src/modules/handover/handover.service.js), tìm `handedOver` và `received`. Đối chiếu với [bài kiểm thử về hai người cùng xin nhận một món](test/workflow.test.js). Ba thay đổi cuối nằm trong hàm `complete_handover` của [migration 004](db/migrations/004_backend_features.sql), trong cùng một giao dịch PostgreSQL. Nếu một thay đổi thất bại, các thay đổi trong giao dịch đó được hoàn tác.

Nếu không thể giao đồ khi claim đã được duyệt, một trong hai bên có thể gọi `reopen`. Claim này chuyển thành `FAILED`, thông tin liên hệ được ẩn đi và món đồ xuất hiện trở lại. Nếu Bình từ chối ngay từ đầu thì claim là `REJECTED`.

## 3. Tự gọi API trên server chính

Giữ `npm start` chạy. Trong cửa sổ PowerShell thứ hai, thử đăng ký rồi dùng mã phiên (`accessToken`) để đọc hồ sơ của chính mình. Ví dụ này **có lưu** một tài khoản thử vào PostgreSQL, chỉ dùng trên máy cá nhân với cấu hình mặc định. Đây là tài khoản riêng của BKonnect. **Không sử dụng mật khẩu thật của trường**.

```powershell
$api = 'http://127.0.0.1:3000/api/v1'
$id = Get-Random -Minimum 10000000 -Maximum 99999999
$body = @{
  fullName = 'An Demo'
  studentId = "$id"
  email = "demo$id@hcmut.edu.vn"
  password = 'Only-for-local-demo!'
} | ConvertTo-Json
$session = Invoke-RestMethod -Method Post -Uri "$api/auth/register" -ContentType 'application/json' -Body $body
$headers = @{ Authorization = "Bearer $($session.data.accessToken)" }
Invoke-RestMethod -Uri "$api/auth/me" -Headers $headers | ConvertTo-Json -Depth 4
```

Để đọc bảng tin với cấu hình mặc định, xác minh tài khoản thử trước. Chép mã ở dòng `[local mail]` của cửa sổ server, rồi chạy các lệnh sau trong PowerShell thứ hai.

```powershell
$code = Read-Host "Ma xac minh"
$verify = @{email = "demo$id@hcmut.edu.vn"; code = $code} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$api/auth/verify-email" -ContentType "application/json" -Body $verify
Invoke-RestMethod -Uri "$api/items/feed" -Headers $headers | ConvertTo-Json -Depth 5
```

Nếu chưa có ai đăng bài, `items` sẽ là danh sách rỗng. Dữ liệu demo ở mục 2 luôn tách riêng. Thử tắt rồi bật lại server, sau đó gọi lại `/auth/me` khi mã phiên vẫn còn hạn để kiểm tra việc lưu phiên.

## 4. Cấu hình, dữ liệu và điện thoại

Ở chế độ mặc định server chỉ lắng nghe trên máy đang chạy. Tệp `.env` cần có `DATABASE_URL`. Từ thư mục `backend` tạo tệp một lần rồi mở bằng trình soạn thảo.

```powershell
if (-not (Test-Path -LiteralPath '.env')) { Copy-Item -LiteralPath '.env.example' -Destination '.env' }
```

| Thiết lập | Ý nghĩa |
|---|---|
| `HOST=127.0.0.1` và `PORT=3000` | Địa chỉ lắng nghe và cổng. |
| `PUBLIC_BASE_URL=http://127.0.0.1:3000` | Địa chỉ gốc để tạo liên kết ảnh. Không thêm `/api/v1`. Khi đổi cổng, nhớ đổi cả địa chỉ này. |
| `DATABASE_URL` | Địa chỉ PostgreSQL. Xem [hướng dẫn database](db/README.md). Server tự tạo bảng khi chạy lần đầu. |
| `DATA_DIR=./data` | Thư mục chứa `uploads/` (ảnh bài đăng) và `claim-photos/` (ảnh minh chứng riêng), tính từ nơi khởi động tiến trình. Server tự tạo thư mục. |
| `REQUIRE_VERIFIED_EMAIL=true` | Mặc định yêu cầu xác minh. Chỉ dùng `false` cho thử nghiệm cục bộ. Bản production luôn yêu cầu xác minh. |
| `MAIL_WEBHOOK_URL` và `MAIL_WEBHOOK_TOKEN` | Khi không đặt dịch vụ gửi thư ở local, mã xác minh và đặt lại mật khẩu hiện tại cửa sổ server khi có yêu cầu tương ứng. Không gửi email thật. |
| `GMAIL_USER` và `GMAIL_APP_PASSWORD` | Gửi mã thật từ một tài khoản Gmail. Xem các bước bên dưới. |

**Gửi email thật bằng Gmail.** Nên tạo một tài khoản Gmail riêng cho dự án. Bật [xác minh 2 bước](https://myaccount.google.com/signinoptions/twosv), rồi tạo [mật khẩu ứng dụng](https://myaccount.google.com/apppasswords). Tài khoản do trường hoặc tổ chức quản lý có thể không có mục này. Thêm hai dòng vào `.env` rồi khởi động lại server.

```dotenv
GMAIL_USER=ten-tai-khoan@gmail.com
GMAIL_APP_PASSWORD=mật khẩu ứng dụng 16 ký tự
```

Chỉ bật một dịch vụ gửi thư. Khi Gmail được bật, dòng `[local mail]` không còn xuất hiện. Gmail cá nhân gửi tối đa khoảng 500 người nhận mỗi 24 giờ. Đổi mật khẩu Google sẽ thu hồi mật khẩu ứng dụng. Để quay lại chế độ in mã, xóa hai dòng trên và khởi động lại.

**Thử kết nối từ điện thoại** trên cùng Wi-Fi riêng. Dùng `ipconfig` để xem IPv4 của máy. Ví dụ nếu máy có IP `192.168.1.5`, đặt ba dòng trong `.env` như sau rồi khởi động lại server.

```dotenv
HOST=0.0.0.0
PORT=3000
PUBLIC_BASE_URL=http://192.168.1.5:3000
```

Mở `http://192.168.1.5:3000/health` trên điện thoại. Nếu không kết nối được, kiểm tra IP, cổng và quyền truy cập mạng riêng của server trong tường lửa. `127.0.0.1` trên điện thoại trỏ về chính điện thoại. Chỉ dùng dữ liệu giả khi thử HTTP trong mạng riêng.

**Kết nối app.** Ở thư mục gốc chạy `npm run api:lan` để tự chọn IPv4 thay vì sửa cấu hình bằng tay. Nếu dùng cách này, hãy dừng server cũ trước. [apiService.ts](../src/services/apiService.ts) dùng địa chỉ máy Expo trong môi trường phát triển hoặc biến `EXPO_PUBLIC_API_URL`. Phiên đăng nhập dựa vào `/auth/me`. Trình duyệt dùng bộ nhớ của tab. Khi phát hành, đặt `WEB_ORIGINS` là danh sách địa chỉ trang web chính xác, phân cách bằng dấu phẩy nếu cần phục vụ web.

## 5. Tra cứu API nhanh

Tiền tố chung là `/api/v1`. Gửi JSON với `Content-Type: application/json`, ngoại trừ upload ảnh. Ngoài các API đăng ký, đăng nhập, làm mới phiên và nhận hoặc dùng mã email, hãy gửi `Authorization: Bearer <accessToken>`. Hai đường dẫn `/health` và `/uploads/...` nằm ngoài tiền tố này.

Thành công trả `{ success: true, data }`. Xóa thành công trả `204` với nội dung rỗng. Khi lỗi, đọc `{ success: false, errorCode, message }` kèm mã HTTP. Server tự lấy chủ bài từ phiên đăng nhập.

| Phương thức và đường dẫn | Dữ liệu hoặc hành vi |
|---|---|
| `POST /auth/register` | `fullName`, `email` đuôi `@hcmut.edu.vn`, `studentId` là chuỗi 6–12 chữ số, `password` dài 8–128 ký tự. |
| `POST /auth/login` | `identifier` là email, tên trước @ hoặc MSSV, kèm `password` và tùy chọn `remember`. |
| `GET /auth/me`, `POST /auth/logout` | Đọc hồ sơ hoặc thu hồi phiên hiện tại. |
| `POST /auth/refresh-token` | Gửi `refreshToken` và lưu lại cả hai token mới. Token cũ của phiên bị thu hồi. |
| `POST /auth/resend-verification`, `POST /auth/forgot-password` | Gửi `email` để nhận mã đúng mục đích. |
| `POST /auth/verify-email`, `POST /auth/reset-password` | Gửi `email` và `code`. Khi đặt lại mật khẩu, thêm `password` mới. |
| `GET /master-data` | Danh mục, cơ sở, tòa nhà và hình thức giữ đồ. |
| `POST /upload` | Gửi `multipart/form-data` với một trường `file` PNG hoặc JPEG tối đa 10 MiB. Lấy `data.imageUrl` để đăng tin. |
| `GET /items/feed?q=vi&campus=DA&building=H1&category=WALLET_BAG&page=1&limit=10` | Tìm kiếm không dấu, lọc rồi phân trang. Mỗi tham số đều tùy chọn. |
| `POST /items` | Tạo bài nhặt với `title`, `categoryCode`, `campusCode`, `buildingId`, `room`, `holdingStatus`. Có thể thêm `foundAt`, `color`, `description`, `imageUrl`, `secretDescription` và `secretFields`. |
| `GET`, `PATCH`, `DELETE /items/:id` và `POST /items/:id/close` | Xem, sửa, xóa hoặc đóng bài nhặt. Chỉ người đăng có quyền thay đổi. |
| `GET /lost-posts`, `POST /lost-posts` | Xem bài của mình hoặc tạo với `itemName`, `category`, `lostAt` dạng ISO 8601 và `possibleLocations` dạng mảng, hoặc địa điểm gồm `campus` và `building`. Tùy chọn `lostUntil` là cuối khoảng thời gian, gửi chuỗi rỗng khi sửa để bỏ. |
| `GET`, `PATCH`, `DELETE /lost-posts/:id` và `POST /lost-posts/:id/close` | Thao tác với bài mất của chính mình. `privateDescription` chỉ dành cho chủ bài. |
| `POST /items/:id/claim` | Gửi `note` để người nhặt đối chiếu và `answers` có một câu trả lời cho mỗi mục trong `questions` của bài. Tùy chọn `contactPhone`, `lostPostId` và `proofPhoto`. Cần liên kết đúng bài mất để tự chuyển sang `RECOVERED` sau bàn giao. |
| `POST /claim-photos` | Tải ảnh minh chứng riêng, cùng định dạng với `/upload`. Gửi `data.proofPhoto` kèm claim. Chỉ người tải ảnh dùng được tên này. |
| `GET /claims`, `GET /claims/:id` | Xem các yêu cầu mình tham gia. `hasPhoto` cho biết có ảnh minh chứng. |
| `GET /claims/:id/photo` | Người gửi hoặc người nhặt nhận `url` để mở ảnh minh chứng trong 5 phút. |
| `POST /claims/:id/accept`, `POST /claims/:id/reject` | Người nhặt duyệt hoặc từ chối. |
| `POST /claims/:id/confirm`, `POST /claims/:id/reopen` | Mỗi bên xác nhận phần của mình hoặc báo giao thất bại. |
| `GET /user/activities` | Trả `lostReports`, `foundPosts`, `matchedFoundPosts`, `matches` và `claims`. |
| `POST /matches/:id/read`, `POST /matches/:id/dismiss` | Đánh dấu đã đọc hoặc bỏ qua một gợi ý. |

**Thông tin bí mật của bài nhặt.** `secretFields` là mảng chọn từ `category`, `color`, `campus`, `building`, `room`, `foundAt`, `holdingStatus`, `image`. Giấu `campus` thì `building` cũng bị giấu. Người khác chỉ thấy tên các mục này, còn giá trị là chuỗi rỗng. Tìm kiếm, bộ lọc và gợi ý cũng bỏ qua chúng. Người nhặt và người có claim `ACCEPTED` hoặc `COMPLETED` xem được đầy đủ. Người nhặt tự so sánh các câu trả lời, server không chấm điểm.

Token truy cập có hạn tối đa 15 phút. Phiên có hạn 30 ngày hoặc một ngày nếu đăng nhập với `remember: false`. Mã qua email gồm 6 chữ số, dùng một lần trong 15 phút. Mỗi tài khoản được nhập mã tối đa 5 lần trong 15 phút cho mỗi mục đích. So với [api.md ban đầu](../api.md), phiên dùng token ngẫu nhiên, tạo bài nhặt trả trạng thái `OPEN` cùng `id` và `itemId`, tạo claim và tải ảnh đều trả HTTP `201`.

## 6. Đọc mã theo thứ tự nào?

- [server.js](src/server.js) đọc cấu hình, mở cơ sở dữ liệu và lắng nghe cổng. [app.js](src/app.js) gắn các nhóm đường dẫn vào Express. Dùng JavaScript trên Node.js giúp bạn tận dụng kiến thức hiện có và lần theo một request từ đầu đến cuối.
- [auth.js](src/auth.js) xác định người gửi. Sau đó [workflow.js](src/workflow.js) chuyển yêu cầu tới [nghiệp vụ nhận đồ](src/modules/claims/claim.service.js). So sánh quyền đọc với quyền duyệt một yêu cầu.
- [db/migrations](db/migrations) mô tả dữ liệu, [db.js](src/db.js) mở kết nối và [transaction.js](src/transaction.js) chạy giao dịch. Hai chỉ mục `claims_accepted` và `claims_accepted_report` ngăn hai lần giữ chỗ cùng lúc.
- [items.js](src/items.js) xử lý bài nhặt. [activities.js](src/activities.js) ghép bài bằng điểm danh mục (3), màu (2), khu vực (2), thời gian (2) và tên (1). Từ 6/10 điểm sẽ có gợi ý. Điểm chỉ giúp chọn bài để xem, người nhặt vẫn phải kiểm tra bằng chứng.
- [integration.test.js](test/integration.test.js) cho thấy cách hai tài khoản dùng chung API và dữ liệu nào vẫn còn sau khi khởi động lại server.

## 7. Khi gặp lỗi và trước khi phát hành

| Dấu hiệu | Cách xử lý |
|---|---|
| `Cannot find module ...dist...` hoặc `express` | Kiểm tra thư mục đang đứng, chạy lại `npm ci` và `npm run build` trong `backend/`. |
| `A PostgreSQL connection URL is required` | Tạo `.env` và đặt `DATABASE_URL` theo [hướng dẫn database](db/README.md). |
| `Không mở được PostgreSQL` | Kiểm tra PostgreSQL đang chạy, rồi kiểm tra tài khoản, mật khẩu và tên database trong `DATABASE_URL`. |
| `EADDRINUSE` | Đóng server cũ bằng Ctrl+C hoặc thay cả `PORT` và `PUBLIC_BASE_URL`. |
| `401`, `403`, `409` | Kiểm tra lần lượt phiên đăng nhập, quyền hoặc xác minh email, và trạng thái hiện tại của bài hay claim. |
| `413`, `415` | Kiểm tra dung lượng, định dạng và tên trường tải ảnh. |

Đây là bản thử nghiệm một máy chủ. Ảnh trong `/uploads` **công khai với ai có URL**. Chỉ tải ảnh minh họa đã che thông tin nhạy cảm. Không đưa ảnh giấy tờ hay bằng chứng riêng lên đó. Ảnh minh chứng của yêu cầu nhận đồ nằm riêng trong `claim-photos/` và cần đường dẫn có chữ ký, hết hạn sau 5 phút. Trong 5 phút đó, ai có đường dẫn đều mở được ảnh. Bộ lọc kiểm tra định dạng khai báo và một số byte nhận dạng, chưa xử lý lại ảnh hay xóa thông tin EXIF.

Khi đặt `NODE_ENV=production`, server yêu cầu `PUBLIC_BASE_URL` dùng HTTPS, xác minh email và một dịch vụ gửi thư. Có thể dùng Gmail như [mục 4](#4-cấu-hình-dữ-liệu-và-điện-thoại) hoặc [Resend](https://resend.com/docs/send-with-nodejs) với `RESEND_API_KEY` và `MAIL_FROM` thuộc tên miền đã xác minh. Cách khác là đặt `MAIL_WEBHOOK_URL` và `MAIL_WEBHOOK_TOKEN`. Webhook phải nhận `POST` qua HTTPS với `Authorization: Bearer <MAIL_WEBHOOK_TOKEN>` và nội dung JSON gồm `email`, `purpose` (`verify` hoặc `reset`) và `code`. Cần cấu hình HTTPS phía trước server, ổ đĩa lưu bền và sao lưu cả PostgreSQL lẫn ảnh. Không đưa `.env`, dữ liệu hoặc token vào Git. Bản này chưa triển khai công khai, chưa kết nối CAS của trường và chưa thử dịch vụ gửi thư thật.

**Assignment 3.** Xem [ghi nhận hỗ trợ của AI](../AI_ASSISTANCE.md). Dùng bản này để học, đối chiếu và tự phát triển phần của mình. Mục 5 của đề yêu cầu ghi nhận đóng góp và không cho phép nộp sản phẩm do AI tạo toàn bộ hoặc phần lớn.
