# Yêu cầu và thiết kế · Phần Người 1

## Mục tiêu và quyền

| Vai trò | Nghiệp vụ | Điều kiện nghiệm thu |
|---|---|---|
| Admin | Quản lý tài khoản, xem trước và nhập Excel/CSV, khóa, reset mật khẩu, tạo/lưu trữ lớp, phân công giáo viên, chuyển học sinh | Tài khoản trùng được báo theo dòng. Mật khẩu tạm chỉ hiển thị khi cấp. Việc khóa, reset, đổi mật khẩu và chuyển lớp làm mất hiệu lực phiên cũ. |
| Giáo viên | Xem sĩ số, danh sách lớp phụ trách và quản lý học liệu | Chọn đúng lớp và bài đúng khối. Học liệu mới mang người đăng và phạm vi lớp. Khi đổi phân công, quyền được tính lại ở server. |
| Học sinh | Xem bài và học liệu đúng lớp, ghi nhận bài đã học, luyện theo bài/chủ đề, lưu, nộp, làm lại, xem điểm và gợi ý | Đáp án và lời giải hiển thị sau khi nộp. Tải lại có thể làm tiếp. Lần làm lại có ID riêng và lịch sử được giữ. |
| Người 2 | Câu hỏi chuẩn, chấm điểm và thống kê dùng chung, đề, phòng thi, bài thi và công bố | Người 1 cung cấp phiên, phạm vi lớp, API, điều hướng và vị trí gắn kết quả chính thức. |

## Thành phần và luồng dữ liệu

Trình duyệt gọi `POST /api` với tên action và dữ liệu. Bộ điều phối lấy người dùng từ cookie, gọi đúng handler trong `lib/management` hoặc `lib/learning` và trả JSON. Backend Node.js dùng `lib/db.js` để gọi RPC PostgreSQL qua Supabase. Demo dùng cùng handler và một adapter dữ liệu cục bộ. Trang chức năng được nạp vào một khung giao diện duy nhất.

| Dữ liệu | Khóa và liên kết | Quy tắc ghi |
|---|---|---|
| `users` / `classes` | ID tài khoản và ID lớp là chuỗi. `users.className` khớp `classes.name`. `ownerId` trỏ tới GV. | Tên lớp duy nhất và ổn định cho lịch sử. Chuyển học sinh cập nhật tài khoản, lưu trữ đánh dấu `disabled`. |
| `sessions` / `rate` | ID phiên là bản băm token, phiên tham chiếu người dùng và `sessionVersion` | Cookie HttpOnly, SameSite Strict, Secure trên HTTPS. Hạn phiên 12 giờ. |
| `materials` / `progress` | Học liệu gắn lớp, giáo viên, bài. Tiến độ gắn một học sinh và bài. | Server kiểm tra lớp và người đăng. Dữ liệu văn bản mới được hiển thị dưới dạng text, HTML cũ được lọc. |
| `attempts` | `userId`, lớp, khối, `mode`, `lessonId` hoặc `topic` và trạng thái | Lượt luyện giữ bản câu hỏi, thứ tự phương án và đáp án đã lưu. Khi nộp, server chấm một lần. Ghi cạnh tranh dùng `_version`. |
| `exams` / `assignments` | Đề, phiên bản đề và ID phòng do Người 2 quản lý | RPC dùng chung kiểm tra chủ sở hữu, lớp và quyền chia sẻ. Người 2 kiểm tra lịch, chuyển trạng thái và điều kiện công bố. |

## Cách tính kết quả học sinh

Một lượt lấy tối đa tám câu nhiều lựa chọn và hai nhóm đúng/sai từ ngân hàng luyện của bài hoặc chủ đề. Số câu thực tế phụ thuộc dữ liệu gốc. Mỗi câu nhiều lựa chọn đúng nhận số điểm của câu. Nhóm đúng/sai có 0, 1, 2, 3 hoặc 4 ý đúng lần lượt nhận 0%, 10%, 25%, 50% hoặc 100% điểm nhóm. Kết quả luyện quy về thang 10. Hệ thống phân biệt giá trị `false` với câu bỏ trống.

Lịch sử hiển thị mọi lượt cá nhân. Điểm trung bình và thống kê năng lực lấy lượt đã nộp gần nhất của mỗi bài. Lượt theo chủ đề có bảng riêng. Mỗi câu nhiều lựa chọn hoặc mỗi ý đúng/sai là một đơn vị thống kê. Giao diện hiển thị tỷ lệ đúng, tổng đơn vị và ghi chú khi ít dữ liệu. Khi đủ cả năm năng lực có biểu đồ radar. Nhãn năng lực trống trong ngân hàng cũ được giữ nguyên.

## Phạm vi tích hợp

Người 1 đăng ký 4 menu Admin, 3 menu giáo viên về quản lý/học liệu và 4 menu học sinh về học tập. Khung cũng có 4 menu thi của Người 2, trang tài khoản và đăng xuất. Phòng kiểm tra, báo cáo và kết quả đã dùng cùng điều hướng, kiểu chữ, trạng thái và thành phần với khu vực học tập. Trang tổng quan đưa việc học tiếp, lịch kiểm tra và kết quả đã công bố đến cùng một chỗ.
