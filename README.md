# Learning Quizz · Phần Người 1

Website học tập Tin học THPT cho ba vai trò Admin, giáo viên và học sinh. Bản bàn giao xây từ nhánh nguồn `release/ict12-local-sync` trong ZIP và hướng dẫn phân công v2.0. Người 1 phụ trách nền tảng chung, quản trị và học tập. Người 2 ghép phần kiểm tra chính thức vào cùng ứng dụng.

## Chạy bản demo trên Windows

1. Nếu máy đã có Node.js, bạn có thể mở ngay demo. Demo đã được thử với Node 22, 24 và 26. Nhóm dùng Node 24.x khi phát triển và chạy bộ kiểm thử.
2. Giải nén toàn bộ ZIP vào một thư mục. Mở thư mục có `package.json` trong VS Code.
3. Nhấp đúp `mo-local.cmd` hoặc mở Terminal tại thư mục này và chạy `npm run demo`. Nếu PowerShell chặn npm.ps1, dùng `npm.cmd run demo`.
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

**Bàn giao cho Người 2.** Chi tiết những file hai người ghép, dữ liệu truyền giữa các phần và các khoản mục cần chạy lại có ở [hướng dẫn triển khai](docs/IMPLEMENTATION_GUIDE.md) và [hợp đồng API](docs/API_CONTRACT.md). Các menu đề, phòng, báo cáo và tab kết quả kiểm tra sẽ nhận mô-đun của Người 2 khi được ghép. Người dùng có thể sử dụng đầy đủ phần học tập trong lúc đó.

## Chạy kiểm thử

```sh
npm ci
npm test
npm run test:assessment
npm run test:browser
```

- `npm test` kiểm tra 165 cấu hình đề gốc, sau đó chạy test Người 1 trong `tests/final`. Bài test migration dùng PostgreSQL nhúng PGlite trong bộ nhớ, với các quyền DB của môi trường kiểm thử.
- `npm run test:assessment` chạy bộ hồi quy thống kê có sẵn từ ZIP.
- `npm run test:browser` tự mở một máy chủ tạm và trình duyệt cục bộ. Trên Windows, test tìm Chrome hoặc Edge. Có thể đặt biến `LQ_BROWSER` bằng đường dẫn đến file chạy trình duyệt. Demo thường ngày chỉ cần `npm run demo`.
- [Thiết kế và yêu cầu Người 1](DESIGN.md) mô tả nghiệp vụ. [Release notes](RELEASE_NOTES.md) ghi kết quả đã kiểm tra và phần cần nghiệm thu khi ghép hai người.

## Kết nối Supabase kiểm thử

**Nếu đã có bản ICT12 v5 trên cơ sở dữ liệu thử nghiệm**, chạy `migrations/v6-final.sql` trong SQL Editor. Giữ `SUPABASE_URL`, `SUPABASE_KEY` và `DB_SECRET` hiện dùng cho môi trường đó. V6 bổ sung RPC ghi có kiểm tra phạm vi và giữ các phiên bản bản ghi hiện tại.

**Nếu khởi tạo một Supabase test trống**, chạy từng file trong SQL Editor theo đúng thứ tự.

1. `migrations/bootstrap-empty-test.sql`
2. `migrations/v3-teacher.sql`
3. `migrations/v3-teacher-2.sql`
4. `migrations/v4-learning.sql`
5. `migrations/v5-class-access.sql`
6. `migrations/v6-final.sql`

Sau đó chạy `npm run setup:test-db` trên máy cá nhân. Công cụ tạo thư mục `.local-setup`. Chạy nội dung `seed.sql` vừa tạo trong SQL Editor của dự án test. Sao chép `server.env` thành `.env` ở thư mục chứa `package.json`, điền `SUPABASE_URL` và khóa `anon` của dự án test vào `SUPABASE_KEY`. Mật khẩu ban đầu của `qtv-test` nằm trong `.local-setup/admin.txt`. Các file chứa thông tin đăng nhập được loại khỏi Git.

Chạy `npm run dev` và mở <http://127.0.0.1:3000>. Đăng nhập bằng tài khoản quản trị của DB test. Chế độ demo có kho dữ liệu riêng. Đối với triển khai HTTPS có biến môi trường ở máy chủ, entrypoint là `npm start`.
