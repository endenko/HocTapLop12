# Kết nối Learning Quizz với Supabase

Ứng dụng Node gọi hai RPC của Supabase qua HTTPS. Trình duyệt gọi `POST /api` trên cùng website và giữ phiên đăng nhập bằng cookie. Supabase lưu tài khoản, quyền lớp, học liệu, đề, phòng và bài làm trong `ict12_private.documents`. Kho này bật RLS và thu hồi quyền truy cập bảng của các vai trò API. Hai RPC kiểm tra bí mật do máy chủ giữ. RPC ghi có phạm vi còn kiểm tra vai trò, lớp, quyền dùng đề và phiên bản bản ghi.

## Chọn cách cài

| Hiện trạng DB | SQL cần chạy trong SQL Editor |
|---|---|
| Dự án Supabase test trống | `bootstrap-empty-test.sql` → `v3-teacher.sql` → `v3-teacher-2.sql` → `v4-learning.sql` → `v5-class-access.sql` → `v6-final.sql` → `v7-assessment.sql` |
| ICT12 đã chạy v5 | `v6-final.sql` → `v7-assessment.sql` |
| Learning Quizz Người 1 đã chạy v6 | `v7-assessment.sql` |

Mở thư mục [migrations](../migrations). Chạy mỗi file một lần theo thứ tự. Sau khi chuyển từ ICT12, giữ DB_SECRET và các biến kết nối do máy chủ hiện tại đang dùng. Migration v7 thêm chỉ mục lượt thi chính thức theo phòng và kiểm tra nhất quán khi bắt đầu, lưu, kết thúc hoặc công bố. Migration giữ dữ liệu lịch sử và số phiên bản bản ghi.

Với DB đang có dữ liệu, ghi nhận backup theo quy trình của dự án và thử migration trên DB staging trước khi áp dụng tại môi trường dùng thật.

## Tạo quản trị viên cho DB test trống

1. Tại thư mục có `package.json`, chạy `npm ci` rồi `npm run setup:test-db` bằng Node 24.
2. Mở `.local-setup/seed.sql` và chạy trong SQL Editor của DB test vừa cài migration. File tạo hash của DB_SECRET và tài khoản `qtv-test`.
3. Sao chép `.local-setup/server.env` thành `.env` tại thư mục gốc. Điền các giá trị dưới đây. Giữ file trên máy chủ hoặc máy phát triển.
4. Chạy `npm run dev` rồi mở [website local](http://127.0.0.1:3000). Đăng nhập bằng thông tin trong `.local-setup/admin.txt` và đổi mật khẩu ở trang tài khoản.

| Biến | Giá trị |
|---|---|
| `SUPABASE_URL` | Project URL dạng `https://<project-ref>.supabase.co`, bỏ dấu gạch chéo cuối |
| `SUPABASE_KEY` | Khóa publishable hoặc khóa anon của **cùng** dự án. RPC được cấp quyền cho vai trò anon, nên dùng đúng khóa đó |
| `DB_SECRET` | Chuỗi riêng của backend được tạo trong `server.env`. DB chỉ lưu SHA-256 của chuỗi này |
| `PORT` | Cổng cục bộ, ví dụ `3000`. Trên máy chủ dùng cổng của nền tảng |

Xem vị trí Project URL và API key trong [tài liệu Supabase](https://supabase.com/docs/guides/getting-started/api-keys).

## Triển khai web qua HTTPS

Đặt ba biến kết nối trong phần Environment Variables của nơi chạy web. Dùng `npm ci` khi dựng và `npm start` trên máy chủ Node. Với Vercel, cấu hình sẵn trong `vercel.json` định tuyến `/api` và phục vụ `public/`. Để website ghi cookie bảo mật, truy cập qua URL HTTPS của ứng dụng và giữ `LOCAL_DEV` dành riêng cho thử nghiệm cục bộ.

`/healthz` trên máy chủ Node chỉ báo tiến trình HTTP hoạt động. Thử đăng nhập và ghi bài để xác nhận kết nối DB. Nếu API trả 503, kiểm tra tên dự án, key, migration và việc cập nhật schema cache của Supabase. Nếu API báo từ chối truy cập khi đăng nhập, đối chiếu DB_SECRET với cấu hình do công cụ đã tạo và Supabase project đang được trỏ đến. HTTP 409 khi lưu có nghĩa là bản ghi vừa thay đổi. Tải lại bản được máy chủ xác nhận trước khi tiếp tục.

## Kiểm tra ghi đọc sau cài đặt

1. Admin tạo giáo viên, lớp khối 12 và hai học sinh. Phân công lớp cho giáo viên tổ chức thi.
2. Giáo viên tạo đề từ mẫu Word, phát hành và chia sẻ cho giáo viên tổ chức. Giáo viên tổ chức tạo phòng cho lớp phụ trách, mở chờ và gửi mã. Dùng hai hồ sơ trình duyệt cho hai học sinh.
3. Học sinh nhập mã. Giáo viên duyệt. Đến giờ, giáo viên mở đề. Học sinh chọn đáp án, đợi báo Đã lưu, tải lại rồi kiểm tra lựa chọn đã được phục hồi.
4. Giáo viên bù giờ với lý do hoặc cho đổi máy. Sau khi cho đổi máy, đăng nhập trong một phiên mới. Phiên mới phải thấy phần bài đã lưu.
5. Học sinh nộp. Giáo viên xác nhận bằng bảng điểm, kết thúc phòng khi cần, rồi công bố. Thử ẩn/mở đáp án. Tải XLSX và kiểm tra ô của học sinh vắng để trống, điểm 0 được giữ là số.
6. Thử bằng tài khoản khác lớp, tài khoản chưa duyệt và giáo viên chưa được chia sẻ. Xác nhận các tài khoản chỉ thấy dữ liệu đúng phạm vi.

Các test tự động chạy cùng luồng Node trực tiếp qua PostgreSQL nhúng và các RPC cài từ migration thật. Supabase Cloud còn có tầng HTTPS và PostgREST. Quy trình trên xác nhận tầng đó với dự án triển khai thực tế.

Để chạy cùng kịch bản kiểm thử tự động qua Supabase Cloud, cấu hình ba biến máy chủ trong `.env` rồi chạy `npm run test:supabase`. Kịch bản dùng tài khoản Admin thử nghiệm từ `.local-setup/admin.txt`. Nếu đã đổi mật khẩu Admin, đặt `LQ_CLOUD_ADMIN` và `LQ_CLOUD_ADMIN_PASSWORD` trong tệp cấu hình cục bộ. Lần chạy tạo hai giáo viên và ba lớp thử cho khối 10, 11, 12, mỗi lớp hai học sinh. Cả ba lớp đi qua đề Word đúng chủ đề, lưu bài, xử lý sự cố và công bố. Tài khoản thử được lưu trong `.local-setup/cloud-smoke-*.json` để mở trên trình duyệt. Hãy chạy kịch bản trên dự án test vì dữ liệu thực hành được giữ lại để đối chiếu.

## Trạng thái và dữ liệu kiểm tra

- `exams` giữ câu hỏi và đáp án của bản hiện tại, `examVersion` tăng khi sửa nội dung. Bản phát hành có tổng 10 điểm. Phòng giữ bản chụp đề đã chọn và chỉ cập nhật nó theo xác nhận của giáo viên trước khi mở đề.
- `assignments` giữ lịch, danh sách chờ/đã duyệt, hash mã phòng và nhật ký giám sát. Giáo viên chủ động mở phòng chờ từ giờ đã đặt, sau đó mở đề khi đến giờ thi. Mã hết hiệu lực khi mở đề hoặc hết thời gian phòng, tùy mốc nào đến trước. Mã có thể đổi trước khi thi.
- `attempts` giữ một lượt mỗi học sinh/phòng, thứ tự đảo cố định, đáp án đã được server xác nhận, hạn cá nhân và lịch sử sự cố. Mỗi thao tác lưu cần revision mới nhất. Màn hình học sinh đồng bộ đồng hồ với máy chủ và kiểm tra nộp khi hết giờ. Các API mở lại bài, giám sát và báo cáo cũng khóa những lượt đã hết hạn. Lượt có bù giờ vẫn được làm đến hạn cá nhân khi phòng đang mở. Nút Kết thúc ngay sẽ đóng sớm cả các lượt này.
- Báo cáo chính thức lấy lượt từ từng phòng. Học sinh chỉ đọc kết quả đã công bố của mình và có thể chọn khoảng ngày của học kỳ. Khi có đủ dữ liệu ở cả năm trục, giao diện vẽ radar. Trường hợp còn thiếu trục hiển thị thanh và bảng. Luyện tập dùng cùng bộ chấm và ma trận, lấy lượt gần nhất theo từng bài.
- Bản nâng cấp giữ các đề và bài làm ICT12 đời cũ trong DB. Màn hình phòng mới dùng các bản ghi theo quy trình schema 2, có phiên bản đề, trạng thái công bố và bản chụp. Dữ liệu đời cũ không có đủ các trường đó để đưa trực tiếp lên màn hình công bố mới.
