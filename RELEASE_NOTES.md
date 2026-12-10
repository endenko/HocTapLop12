# Release notes · 1.0.0-p1.1

**Phạm vi bàn giao** — phần Người 1 của Learning Quizz theo tài liệu v2.0, ngày 10/12/2026. Gói có mã chạy được, yêu cầu và thiết kế, hợp đồng API, hướng dẫn tích hợp, bộ test và dữ liệu demo. Người phụ trách các chức năng trong gói là Người 1. Nhóm ghi tỷ lệ đóng góp theo commit thực tế tại lần nộp chung.

## Chức năng

- Khung giao diện tiếng Việt, đăng nhập, đổi mật khẩu và phân quyền cho ba vai trò.
- Quản trị giáo viên, học sinh, nhập CSV/XLSX có xem trước và kiểm tra trùng, khóa/reset, lớp học và phân công.
- Học liệu theo lớp, 93 bài Tin học gồm 34 bài khối 10, 31 bài khối 11 và 28 bài khối 12. Học sinh có thể đánh dấu đã học.
- Luyện theo bài/chủ đề, tự lưu, tiếp tục sau khi tải lại, nộp, xem lời giải, làm lại, lịch sử điểm và gợi ý ôn.
- Dashboard và tab kết quả có điểm nối với các module của Người 2. Thư viện nhập đề được khóa trong `package-lock.json`. Bản chạy Người 1 hoạt động trước khi nhận parser và bộ chấm dùng chung.

## Kết quả kiểm tra

| Phép kiểm | Kết quả |
|---|---|
| `npm test` | Kiểm tra 165 cấu hình đề gốc. 14/14 ca Người 1 đạt, gồm cả test PostgreSQL nhúng. |
| `npm run test:assessment` | 18/18 ca hồi quy thống kê từ ZIP gốc đạt. |
| `npm run test:browser` | Chạy Chromium thật với khung 1280×840 và 390×844. Admin tạo lớp, phân công và nhập học sinh. GV đăng học liệu. HS đọc bài, lưu lựa chọn, tải lại, nộp bài và xem kết quả. |
| Kiểm thử migration | Khởi tạo DB thử trống, áp dụng v3, v4, v5, v6. Kiểm tra RPC với vai trò anon, phiên bản ghi, phạm vi lớp và dữ liệu phòng/đề làm mẫu cho Người 2. |

## Phần cần nghiệm thu sau khi ghép

Đề Word, phòng kiểm tra, giám sát bài thi, xuất báo cáo và công bố điểm thuộc Người 2. Các trang tương ứng hiện thông báo chờ ghép trên bản Người 1. Kiểm thử phòng thi hai học sinh và báo cáo kết thúc học kỳ cần mã từ cả hai người.

Bản này đã kiểm thử trên DB PostgreSQL nhúng và trình duyệt Chromium trong một môi trường. Việc chạy trên dự án Supabase của nhóm, kiểm thử trên hai máy và tạo tag nộp chung là các mốc tiếp theo. Không có dữ liệu truy cập Supabase hoặc tài khoản thật trong gói.
