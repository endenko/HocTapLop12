# Bàn giao mã nguồn · Người 1

## Đọc và sửa ở đâu

Hai nhóm mã công việc dưới đây theo các mục 04–05 của tài liệu phân công v2.

| Công việc | File triển khai | Nguồn tái sử dụng |
|---|---|---|
| P1-01 đến P1-10, xác thực và phân quyền | `api/index.js`, `lib/core/auth.js`, `permissions.js`, `http.js`, `repository.js`, `lib/db.js` | RPC, password hash, cookie và dữ liệu tài khoản của ICT12 |
| Quản lý người dùng và lớp | `lib/management/users.js`, `classes.js`, `actions.js` | `lib/roster.js` đọc CSV/XLSX. `lib/portal.js` là nguồn đối chiếu nghiệp vụ. |
| Giao diện Admin | `public/management/admin-overview.js`, `admin-users.js`, `admin-classes.js`, `admin-assignments.js`, `account.js`, `management.css` | Một router, menu theo vai trò, tài khoản cá nhân |
| Khung, CSS và entrypoint | `public/index.html`, `public/common/api.js`, `router.js`, `ui.js`, `shell.js`, `app.js`, `tokens.css`, `layout.css`, `components.css` | Font Be Vietnam Pro, logo và tranh minh họa từ ZIP |
| P1-11 đến P1-19, nội dung và học liệu | `lib/learning/catalog.js`, `materials.js`, `actions.js` | `lib/grade-course.js`, `lib/sanitize.js`, JSON bài học, câu hỏi và `public/theory.json` |
| Luyện tập, chấm và lịch sử cá nhân | `lib/learning/practice.js` | Ngân hàng luyện gốc, bộ trộn từ engine, adapter hợp đồng shared |
| Giáo viên | `public/management/teacher-overview.js`, `teacher-classes.js`, `public/learning/teacher-materials.js` | Lịch thi qua `getExamSummary` khi có |
| Học sinh | `public/learning/student-home.js`, `student-lessons.js`, `student-practice.js`, `student-results.js`, `practice-results.js`, `learning.css` | Tab kết quả kiểm tra ghép từ Người 2 |
| Dữ liệu và demo | `migrations/v6-final.sql`, `tests/demo-fixtures.cjs`, `tests/studio-demo.cjs` | `users.className` liên kết với `classes.name` như ZIP |
| Kiểm thử và phát hành | `tests/final/`, `README.md`, `DESIGN.md`, `docs/API_CONTRACT.md`, `RELEASE_NOTES.md` | Giữ kiểm thử ngân hàng và thống kê gốc |

Tên file rút gọn trong cùng một ô bảng dùng cùng thư mục với đường dẫn ngay trước nó.

## Ghép phần Người 2

1. Dùng gói này làm cùng một mốc xuất phát. Người 1 đưa nguồn lên nhánh tích hợp của nhóm. Người 2 tách nhánh từ cùng commit và thêm file của mình trong `lib/shared`, `lib/assessment`, `public/assessment` và test riêng.
2. Backend đọc `lib/assessment/actions.js` khi file tồn tại. Export `{actions:{getExamSummary: handler, ...}}`. Mỗi `handler(ctx)` nhận `{user,data,db,now,session}`. `user` do server xác thực. Chỉ trả các trường giao diện được phép xem. Tên action trùng sẽ báo lỗi khi khởi động.
3. Với dữ liệu dùng chung, gọi `repository(ctx.db)` từ `lib/core/repository.js`. `scopedPut(ctx.user,collection,doc,version)` kiểm quyền chủ sở hữu và phiên bản trong DB. Ghi mới dùng `null`, cập nhật dùng phiên bản đã đọc. RPC nhận `mode: "official"` cho lượt thi và `mode: "practice"` cho lượt luyện. Bộ đọc chuyển `assignmentId` sang `roomId`, `customExam` sang `examSnapshot` và thời gian ISO sang mili giây trên bản đọc.
4. Frontend kiểm danh sách file của Người 2 khi lấy `me` và tự nạp các file đã có. Danh sách nhận diện gồm `charts.js`, `official-results.js`, `teacher-exams.js`, `teacher-rooms.js`, `teacher-monitor.js`, `teacher-reports.js`, `student-exams.js`, `student-attempt.js` và `assessment.css`. Mẫu Word phục vụ tại `/assessment/templates/exam-template.docx` sau khi Người 2 thêm file.
5. Trang chức năng gọi `window.LQ.registerPage(role,key,mount)`. `mount({root,user,api,ui,navigate,params})` trả hàm dọn timer/listener nếu có. Tab kết quả chính thức export `window.LQ.mountOfficialResults(ctx)`. Khi có thư viện biểu đồ, `window.LQ.charts.renderRadar(root,assessment)` và `renderMatrix(root,assessment)` nhận toàn bộ đối tượng thống kê.
6. Sau khi ghép, chạy lại test Người 1, test Người 2 và luồng hai lớp/giáo viên, hai học sinh, một sự cố, công bố kết quả trên DB test. Ghi commit và kết quả trên hai máy vào tài liệu nhóm trước khi tạo tag chính thức.

## Các hàm dùng chung

- `lib/shared/question-schema.js` export `normalizeQuestion(raw)`. ID câu và giá trị phương án gốc được giữ để mở lại cùng lượt.
- `lib/shared/grading.js` export `grade({questions,answers})` trả `{score,raw,max,units}`. Luyện tập hiển thị `raw / max × 10`. Mỗi unit có `questionId`, `lesson`, `topic`, `level`, `competency`, `correct`, `selected`, `answer` và `label` khi là đúng/sai.
- `lib/shared/analytics.js` export `latestPractice(attempts)` trả mảng lượt theo bài, `aggregate(units)` trả `{levels,competencies,matrix,...}` và `suggestReview(units)` trả mảng `{lessonId,title,wrong}`. Các ô thống kê có `correct`, `total`. Ma trận truy cập theo `matrix[competency][level]`.
- Trước khi có ba module trên, phần Người 1 sử dụng bộ quy đổi/chấm/thống kê cho luyện tập trong `catalog.js` và `practice.js`. Mã đề thi, trình nhập Word và chấm bài thi chính thức thuộc Người 2.

## Kiểm thử và thay đổi hợp đồng

`tests/final/management.test.js` và `learning.test.js` kiểm tra các API từ cổng HTTP. `integration.test.js` chạy luồng Admin → giáo viên → học sinh và kiểm điểm ghép bằng handler thử. `postgres.test.js` chạy migration và RPC trên PostgreSQL nhúng. `browser-smoke.cjs` đi qua ba tài khoản trên giao diện bằng trình duyệt thực. Bộ test tạo dữ liệu riêng trong từng lần chạy.
