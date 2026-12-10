# Learning Quizz 1.0.0

Bản tích hợp Người 1 và Người 2 theo hướng dẫn v2. Giữ ba vai trò và nội dung 93 bài Tin học THPT. Giao diện kiểm tra dùng các thành phần, điều hướng và phiên đăng nhập chung với giao diện học tập.

- Giáo viên nhập đề DOCX theo mẫu, xem lỗi theo câu và đoạn, soạn/sửa, phát hành, chia sẻ hoặc lưu trữ. Phiên bản đề của phòng được giữ riêng.
- Phòng kiểm tra có lịch, mã vào, duyệt và giám sát, đảo câu/phương án, bù giờ, đổi máy, nhật ký và cảnh báo.
- Bài làm lưu theo revision, mở lại được, chấm khi nộp hoặc đến hạn. Báo cáo có bảng điểm, phân bố, radar/ma trận, xuất XLSX, công bố và quyền xem đáp án.
- Màn hình học sinh lọc kết quả chính thức theo phòng hoặc khoảng ngày của học kỳ. Kiểm tra và luyện tập dùng chung quy tắc chấm và thống kê.

| Kiểm tra | Kết quả |
|---|---|
| `npm test` | 18 ca tích hợp đạt, gồm luồng hai học sinh trên PostgreSQL nhúng. Đã kiểm tra thêm 165 cấu hình đề gốc. |
| `npm run test:assessment` | 18 ca hồi quy thống kê đạt. |
| `npm run test:browser` | Chromium thật, kích thước 1280×840 và 390×844, qua đăng nhập ba vai trò, học liệu, luyện tập và luồng thi đến khi công bố. |
| `npm audit` | 0 lỗ hổng được báo trong gói thư viện đã khóa. |

Xem [hướng dẫn Supabase](docs/SUPABASE.md) để áp dụng migration v7. Môi trường nghiệm thu tự động dùng demo và PostgreSQL nhúng. Kết nối Supabase Cloud và kiểm tra trên máy thứ hai cần chạy tại môi trường của nhóm. Tỷ lệ đóng góp do các thành viên xác nhận khi nộp chung.
