# Learning Quizz · Học tập và kiểm tra Tin học THPT

Website học tập và kiểm tra Tin học lớp 10–12 cho ba vai trò Admin, giáo viên và học sinh. Danh mục bám theo 34 bài Tin học 10, 31 bài Tin học 11 và 28 bài Tin học 12 của bộ Kết nối tri thức với cuộc sống. Lớp 11 và 12 theo định hướng Tin học ứng dụng. Bản bàn giao xây từ nhánh nguồn `release/ict12-local-sync` trong ZIP và hướng dẫn phân công v2.0. Người 1 phụ trách nền tảng chung, quản trị và học tập. Phần Người 2 tích hợp quy trình kiểm tra chính thức trong cùng ứng dụng.

## Chạy bản demo trên Windows

1. Nếu máy đã có Node.js, bạn có thể mở ngay demo. Demo đã được thử với Node 22, 24 và 26. Nhóm dùng Node 24.x khi phát triển và chạy bộ kiểm thử.
2. Giải nén toàn bộ ZIP vào một thư mục. Mở thư mục có `package.json` trong VS Code.
3. Chạy `npm ci` nếu muốn chạy toàn bộ kiểm thử, sau đó nhấp đúp `mo-local.cmd` hoặc mở Terminal tại thư mục này và chạy `npm run demo`. Nếu PowerShell chặn npm.ps1, dùng `npm.cmd run demo`.
4. Khi nhấp đúp, demo mở trình duyệt sau khi máy chủ khởi động. Bạn cũng có thể tự mở <http://127.0.0.1:38422>. Giữ cửa sổ Terminal mở trong lúc sử dụng. Nhấn Ctrl+C để dừng.

Demo khởi động trực tiếp bằng Node. Dữ liệu mẫu và các thay đổi trong demo lưu ở `.local-demo/state-38422.json` trên máy. Khi khởi động lại cùng thư mục và cổng, tài khoản và bài làm đã tạo vẫn còn. Muốn thử lại từ đầu có thể giải nén ZIP sang thư mục mới. Để mở một demo riêng trên cổng khác, chạy `mo-local.cmd 38423`.

| Vai trò | Tên đăng nhập | Mật khẩu demo | Nơi nên mở đầu tiên |
|---|---|---|---|
| Admin | `qtv-demo` | `ICT12-Local-2026` | Phân công → xem giáo viên của từng lớp |
| Giáo viên | `gv-demo` | `ICT12-Local-2026` | Học liệu → chọn lớp 12A1 → Đăng học liệu |
| Học sinh | `hs01` | `ICT12-Local-2026` | Học tập → Bài 1 → xem học liệu vừa đăng |

Các tài khoản `hs10` và `hs11` cho phép thử nội dung khối 10 và 11. Giáo viên `gv-hai` phụ trách 11A1. Các tài khoản này dùng cùng mật khẩu demo.

## Thử trọn phần Người 1

1. Vào Admin → **Lớp học**, tạo `12B1`. Vào **Phân công**, chọn `gv-demo` cho lớp mới và bấm **Lưu phân công**.
2. Vào **Tài khoản → Học sinh**, chọn lớp 12B1. Dán danh sách dưới đây, bấm **Xem trước danh sách** rồi **Nhập 1 học sinh**. Ghi lại mật khẩu tạm hiện trong hộp thoại.
3. Đăng nhập `gv-demo`, vào **Lớp phụ trách** để xem sĩ số. Trong **Học liệu**, chọn 12B1, đăng một học liệu cho Bài 1.
4. Đăng nhập học sinh vừa tạo, vào **Học tập → Bài 1**. Mở học liệu, đánh dấu đã học, chọn **Luyện tập bài này**. Chọn đáp án, chờ báo **Đã lưu**, thử tải lại trang rồi nộp bài.
5. Mở **Kết quả → Luyện tập** để xem điểm, lời giải và lịch sử. Làm lại cùng một bài để kiểm tra điểm tổng hợp từ lượt mới nhất.

```csv
Họ tên,Tài khoản
Nguyễn Minh An,minhan12b1
```

## Thử phần kiểm tra chính thức

1. Đăng nhập `gv-demo`. Vào **Ngân hàng đề**, tải mẫu Word hoặc chọn tệp mẫu ở thư mục `public/assessment/templates`. Nhập tệp, chọn khối 10, 11 hoặc 12 theo nội dung đề, xem lỗi, chỉnh các câu rồi lưu và **Phát hành**.
2. Vào **Phòng kiểm tra**, chọn đề và lớp cùng khối, ví dụ 12A1, đặt giờ Việt Nam, tạo phòng và ghi mã. Mở phòng chờ từ giờ đã đặt. Đăng nhập `hs01` và `hs02` trên hai hồ sơ trình duyệt, vào **Kiểm tra**, nhập mã và gửi yêu cầu.
3. Tại **Theo dõi phòng**, duyệt học sinh và mở đề. Học sinh chọn đáp án, chờ xác nhận đã lưu, tải lại để tiếp tục. Giáo viên có thể bù giờ hoặc cho đổi máy có lý do.
4. Giáo viên kết thúc phòng và mở **Báo cáo kiểm tra** để xem ma trận, tải XLSX, công bố điểm và chọn quyền xem đáp án. Học sinh vào **Kết quả → Kiểm tra chính thức** để xem điểm và năng lực.

[Hướng dẫn triển khai](docs/IMPLEMENTATION_GUIDE.md) mô tả chỗ ghép mã nguồn. [Hợp đồng API](docs/API_CONTRACT.md) ghi dữ liệu truyền giữa các màn hình.

## Chạy kiểm thử

```sh
npm ci
npm test
npm run test:assessment
npm run test:browser
```

- `npm test` kiểm tra 165 cấu hình đề gốc, sau đó chạy test tích hợp hai phần trong `tests/final`. Bài test migration dùng PostgreSQL nhúng PGlite trong bộ nhớ, với các quyền DB của môi trường kiểm thử.
- `npm run test:assessment` chạy bộ hồi quy thống kê có sẵn từ ZIP.
- `npm run test:browser` tự mở một máy chủ tạm và trình duyệt cục bộ. Trên Windows, test tìm Chrome hoặc Edge. Có thể đặt biến `LQ_BROWSER` bằng đường dẫn đến file chạy trình duyệt. Bộ kiểm tra trình duyệt đi cả luồng nhập Word, phòng thi và công bố.
- [Thiết kế và yêu cầu Người 1](DESIGN.md) mô tả nghiệp vụ. [Release notes](RELEASE_NOTES.md) ghi kết quả đã kiểm tra và phần cần nghiệm thu khi ghép hai người.

## Kết nối Supabase

Xem [hướng dẫn cài và nghiệm thu Supabase](docs/SUPABASE.md) để chọn đúng migration cho DB mới, ICT12 v5 hoặc Learning Quizz Người 1 v6. Tài liệu có bước tạo Admin test, cấu hình máy chủ, triển khai HTTPS và kiểm tra ghi đọc theo từng vai trò.
