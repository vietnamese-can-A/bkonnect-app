# BKonnect · Bản đồ thiết kế và luồng FE

Trích từ BKonnect.fig. Các liên kết mở node trong file gốc. Phân tích tĩnh, chưa chạy thử prototype.

## Các trang

### [01 - BKonnect · Trước cải tiến](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=38-2)

- [HCMUT CAS Mobile Login](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=38-3) · 390 × 896 px
- [BKonnect Home Feed](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=38-106) · 390 × 990 px
- [Report Found Item - BKonnect](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=38-295) · 390 × 1767 px
- [Register Lost Item - Auto Match](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=38-470) · 390 × 1624 px
- [Item Details & Ownership Claim Modal](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=38-693) · 390 × 958 px
- [Kết nối & Bàn giao đồ](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=38-845) · 390 × 1527 px

### [02 - BKonnect · Sau kiểm thử và cải tiến](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=0-1)

- [HCMUT CAS Mobile Login](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-7867) · 390 × 1075 px
- [BKonnect Home Feed](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-7924) · 390 × 1078 px
- [Report Found Item - BKonnect](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-7993) · 390 × 1557 px
- [Register Lost Item - Auto Match](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-8098) · 390 × 1624 px
- [Item Details & Ownership Claim Modal](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-8307) · 390 × 958 px
- [Kết nối & Bàn giao đồ](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-8455) · 390 × 1527 px

### [03 - Báo cáo & Bằng chứng](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=38-1682)

- [BKonnect — Báo cáo cải tiến UI/UX](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-9158) · 850 × 40857 px

### [04 - BKonnect Prototype](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-9796)

58 frame, xem bảng bên dưới.

### [05 - Design System](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-12198)

- [Design System — Chuẩn bản nộp · Theo Page 01](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-12199) · 1460 × 2758 px

## Chọn thiết kế cho FE

Tên page ghi 01 là trước và 02 là sau cải tiến. Chú thích Page 05 lại gọi 01 là sau cải tiến. Nên dùng ID của frame khi giao việc.

Page 03 có đánh giá UI/UX, so sánh trước và sau, quy chuẩn hiển thị và bằng chứng. Page 05 có 36 định nghĩa component kể cả biến thể. Khung 390 px, lề 16 px, nội dung 358 px, nút chính 48 px, vùng chạm tối thiểu 44 px, bo góc 10 px. Báo cáo đề xuất Be Vietnam Pro cỡ 12–20 px.

## Đối chiếu prototype V2 với FE

| Nhóm | Phạm vi | Khoảng trống |
|---|---|---|
| A · 12 | Tài khoản | login.tsx dùng CAS. V2 dùng email trường, đăng ký, xác thực và khôi phục. |
| M · 14 | Người mất | Bổ sung tìm kiếm, gửi bằng chứng, theo dõi duyệt và xác nhận nhận đồ. |
| N · 11 | Người nhặt | Thiếu duyệt bằng chứng, chấp nhận, từ chối, khóa yêu cầu khác và xác nhận giao. |
| P · 9 | Đăng bài | lost.tsx trống. create.tsx có form báo nhặt, cần thêm bước xem lại. |
| Q · 11 | Quản lý bài | Cần sửa, đóng và mở lại bài sau bàn giao thất bại. Không có frame Q09. |

M09 và N06 hướng dẫn liên hệ bên ngoài ứng dụng. Chat và đặt lịch xuất hiện ở các bản sáu màn hình. V2 tách xác nhận của từng bên. Trong FE, found/[id].tsx gọi completeMatch trực tiếp và MatchStatus mới có POSSIBLE, DISMISSED, COMPLETED.

## Bản đồ prototype

Có 240 tương tác. Từ START có đường tới 58/58 frame tính cả điểm vào khi xét mọi nhánh điều kiện. Bảng gộp các đích trùng nhau. Các đích có điều kiện phụ thuộc vào giá trị biến khi chạy.

| Mã | Frame | Đích và thao tác |
|---|---|---|
| START | [BKonnect · Chọn vai và hướng dẫn](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10931) | Gán biến, M01, N01 |
| A01 | [A01 · Đăng nhập email](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-9912) | M01, A08, A03, A02 |
| A02 | [A02 · Đăng nhập lỗi](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10056) | M01, A08, A03, A01 |
| A03 | [A03 · Đăng ký](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10077) | A01, A05, A04 |
| A04 | [A04 · Đăng ký lỗi](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10098) | A01, A03 |
| A05 | [A05 · Xác thực email](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10120) | A03, A07, A06 |
| A06 | [A06 · Mã không hợp lệ](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10137) | A03, A05 |
| A07 | [A07 · Đã xác thực](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10155) | A01 |
| A08 | [A08 · Quên mật khẩu](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10167) | A01, A09 |
| A09 | [A09 · Đặt lại mật khẩu](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10181) | A08, A10, A11, A12 |
| A10 | [A10 · Đổi mật khẩu thành công](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10203) | A01 |
| A11 | [A11 · Mã khôi phục không hợp lệ](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10939) | A08, A09 |
| A12 | [A12 · Mật khẩu chưa hợp lệ](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10959) | A08, A09 |
| M01 | [M01 · Người mất · Trang chủ](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-9932) | A01, M02, M03, M04, P05, P06, P01 |
| M02 | [M02 · Kết quả tìm kiếm](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10215) | A01, M03, M01, M04, P05, P06, P01 |
| M03 | [M03 · Không có kết quả](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10241) | A01, M02, M01, P01 |
| M04 | [M04 · Chi tiết bài nhặt](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10015) | Quay lại, M05 |
| M05 | [M05 · Yêu cầu nhận đồ](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10264) | M04, M07, M06 |
| M06 | [M06 · Yêu cầu · Lỗi bắt buộc](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10283) | M04, M07 |
| M07 | [M07 · Yêu cầu · Đã nhập](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10304) | M04, Gán biến, M08 |
| M08 | [M08 · Đang chờ duyệt](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10324) | M04, Có điều kiện, M09, M10, M13, M11, M12, Q11, Q04, M01, N04 |
| M09 | [M09 · Được chấp nhận · Liên hệ](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10033) | M14, Email, Gán biến, M10, M13, Q10 |
| M10 | [M10 · Đã nhận · Chờ bên còn lại](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10338) | M14, Email, Gán biến, M11, Q10, N10 |
| M11 | [M11 · Đã trao trả · Người mất](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10361) | M14, Gán biến, M01 |
| M12 | [M12 · Yêu cầu bị từ chối](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10378) | M01, M04 |
| M13 | [M13 · Đối phương đã xác nhận giao](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10576) | M14, Email, Gán biến, M11, Q10 |
| M14 | [M14 · Yêu cầu nhận đồ của tôi](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10918) | Có điều kiện, M08, M09, M10, M13, M11, M12, Q11, Q04, Gán biến, M01 |
| N01 | [N01 · Người nhặt · Bài đăng của tôi](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10391) | A01, N02, P06, M01 |
| N02 | [N02 · Bài nhặt của tôi](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10408) | N01, N03, Q01, Q07 |
| N03 | [N03 · Yêu cầu đang chờ](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10425) | N02, N04 |
| N04 | [N04 · Duyệt bằng chứng riêng](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10440) | N03, Gán biến, N06, N05 |
| N05 | [N05 · Đã từ chối yêu cầu](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10462) | N11, Gán biến, M12 |
| N06 | [N06 · Đã chấp nhận · Liên hệ](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10475) | N11, Email, Gán biến, N07, N10, Q05, N09, M09 |
| N07 | [N07 · Đã giao · Chờ bên còn lại](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10499) | N11, Email, Gán biến, N08, Q05, M13 |
| N08 | [N08 · Đã trao trả · Người nhặt](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10522) | N11, Gán biến, N01 |
| N09 | [N09 · Khóa yêu cầu khác](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10539) | N11, N06, Q05 |
| N10 | [N10 · Đối phương đã xác nhận nhận](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10553) | N11, Email, Gán biến, N08, Q05 |
| N11 | [N11 · Theo dõi bài nhặt của tôi](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10905) | Có điều kiện, N03, N06, N10, N07, N08, N05, Q06, Q08, Gán biến, N01 |
| P01 | [P01 · Báo mất đồ](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-9987) | M01, P03, P02 |
| P02 | [P02 · Báo mất · Lỗi bắt buộc](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10599) | M01, P01 |
| P03 | [P03 · Xem lại bài báo mất](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10627) | P01, P04 |
| P04 | [P04 · Đăng tin tìm đồ thành công](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10644) | M01, P05 |
| P05 | [P05 · Bài mất của tôi · Gợi ý](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10657) | M01, P03, M04, M14, Q12, Q03, P06 |
| P06 | [P06 · Báo nhặt được đồ](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-9958) | M01, P08, P07 |
| P07 | [P07 · Báo nhặt · Lỗi bắt buộc](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10678) | M01, P06 |
| P08 | [P08 · Xem lại bài nhặt](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10707) | P06, P09 |
| P09 | [P09 · Đăng bài nhặt thành công](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10724) | N01, N02, M01 |
| Q01 | [Q01 · Sửa bài đăng](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10737) | N02, P06, Q02 |
| Q02 | [Q02 · Đã lưu chỉnh sửa](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10765) | N02 |
| Q03 | [Q03 · Xác nhận đóng bài](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10777) | P05, Gán biến, Q04 |
| Q04 | [Q04 · Bài đã đóng](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10790) | M01, P05 |
| Q05 | [Q05 · Bàn giao thất bại](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10803) | Có điều kiện, N03, N06, N10, N07, N08, N05, Q06, Q08, N02, Gán biến |
| Q06 | [Q06 · Đã mở lại bài](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10817) | N01, N02 |
| Q07 | [Q07 · Đóng bài nhặt?](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10830) | N02, Gán biến, Q08 |
| Q08 | [Q08 · Bài nhặt đã đóng](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10842) | N01, Gán biến, Q06 |
| Q10 | [Q10 · Bàn giao không thành công](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10854) | Có điều kiện, M08, M09, M10, M13, M11, M12, Q11, Q04, M04, Gán biến |
| Q11 | [Q11 · Đã mở lại bài báo mất](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10866) | P05, M01 |
| Q12 | [Q12 · Sửa bài báo mất](https://www.figma.com/design/FRXeyyjrLHzBwgK9oZdiw2/BKonnect?node-id=74-10878) | P05, P01 |
