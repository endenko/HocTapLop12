# API và điểm ghép · Learning Quizz

Gọi `POST /api` với `Content-Type: application/json`, cùng nguồn với website. Body có dạng `{"action":"getLessons","data":{"grade":12}}`. Trình duyệt giữ phiên bằng cookie `ict12`. Backend lấy danh tính từ phiên. `data` có thể bỏ qua với tác vụ không cần tham số.

## Xác thực và quản lý

| Action | Dữ liệu gửi | Phản hồi chính | Người gọi |
|---|---|---|---|
| `login` | `username, password` | `{user}` và cookie | Khách |
| `me` / `logout` | `{}` | `{user,modules}` / `{ok:true}` | Đã đăng nhập |
| `changePassword` | `oldPassword, password` | `{ok:true,relogin:true}` | Chủ tài khoản |
| `adminOverview` | `{}` | Số lượng `teachers, students, classes` | Admin |
| `listUsers` | `role` là teacher/student, `classId?` | `{users:UserDTO[]}` | Admin |
| `teacherCreate` | `username, name, password` | `{user}` | Admin |
| `userUpdate` | `userId, name?, locked?` | `{user}` | Admin |
| `studentsPreview` | `classId, text` hoặc `classId, filename, base64` | `{rows,errors}` | Admin |
| `studentsImport` | `classId, rows:[{name,username?}]` | `{created:[{id,username,name,temporaryPassword}],errors}` | Admin |
| `studentReset` / `studentLock` | `userId` / `userId, locked` | `{temporaryPassword}` / `{ok:true}` | Admin |
| `listClasses` | `{}` | `{classes:ClassDTO[]}` lọc theo phạm vi | Cả ba vai trò |
| `listTeachers` | `{}` | `{teachers:[{id,name}]}` | Admin, GV |
| `listClassStudents` | `classId` | `{students:[{id,name,className}]}` | Admin, GV phụ trách |
| `classSave` / `classArchive` | `name, classId?, version?` / `classId, version?` | `{class}` / `{ok:true}` | Admin |
| `classOwner` | `classId, ownerId, version?` | `{class}`, `ownerId:null` để gỡ phân công | Admin |
| `studentMove` | `userId, classId` | `{ok:true}` | Admin |

`UserDTO` có `id,username,name,role,className,locked`. `ClassDTO` có `id,name,ownerId,disabled,version`. Dữ liệu nhập tối đa 200 dòng học sinh. Server đọc XLSX hoặc CSV và kiểm trùng lại khi ghi. Một lần nhập có thể trả cả `created` và `errors`. Giao diện hiển thị ngay mật khẩu của các tài khoản thực sự đã tạo.

## Học tập và luyện tập

| Action | Dữ liệu gửi | Phản hồi chính |
|---|---|---|
| `getLessons` | `grade` | `{grade,topics,lessons:[{id,number,title,topic,read}]}` |
| `getLesson` | `grade, lessonId` | `{lesson,theory,materials}` |
| `markLessonRead` | `grade, lessonId` | `{ok:true}` |
| `listMaterials` | `classId?` | `{materials}` đã lọc theo lớp |
| `materialSave` | `id?, classId, lessonId, title, body, url?, version?` | `{material}`, chỉ GV phụ trách |
| `materialDelete` | `id, version?` | `{ok:true}`, chủ học liệu trong phạm vi lớp |
| `startPractice` | `grade` và một trong `lessonId` hoặc `topic`, `requestId?` | `{attemptId,title,questions,answers,revision,serverNow,lessonId,topic}` |
| `getPracticeAttempt` | `attemptId` | Lượt đang làm có câu hỏi, lựa chọn đã lưu và phiên bản. Lượt đã nộp có `result,review`. |
| `savePracticeAnswer` | `attemptId, questionId, value, revision?` | `{saved:true,revision}` |
| `submitPractice` | `attemptId, revision?` | `{result,review}`, gửi lại trả cùng kết quả |
| `getPracticeResults` | `grade, lessonId?` | `{attempts,summary,assessment,topicResults,reviewSuggestions}` |

ID bài giữ theo `grade-course.js`. Ví dụ Bài 1 của khối 10, 11 và 12 lần lượt có ID `1001`, `1101` và `1`. API xác nhận khối từ lớp của học sinh. Câu nhiều lựa chọn gửi giá trị phương án gốc từ `questions[].options[].value`. Đúng/sai gửi một hoặc nhiều nhãn, ví dụ `{"a":false,"b":null}`. Mỗi lần lưu thành công trả phiên bản cho lần kế tiếp. Mở lại lượt luyện khi server trả `409`.

## Phần Người 2 kết nối

- `me.modules.assessmentActions` liệt kê action đã đăng ký. Dashboard gọi `getExamSummary({})` để đọc `{rooms:[{id,title,startsAt,endsAt,status}],recentResults:[]}`.
- `me.modules.assessmentAssets` liệt kê các script/CSS đã có trong `public/assessment`. Router nhận các trang GV `exams, rooms, reports, monitor` và HS `exams, attempt`. Hai route `monitor`, `attempt` mở từ route cha.
- API thi dùng cùng `POST /api`, cùng cookie và đối tượng `ctx`. Server giới hạn JSON thông thường ở 200.000 byte. Riêng `importExamWord` có giới hạn request 1,5 MiB và file Word gốc 1 MiB. Người 2 kiểm tra cấu trúc DOCX và nội dung đề trong handler.
- RPC `ict12_p1_write` nhận `actor,sessionVersion,doc` qua adapter server. Với đề, phòng và lượt thi, RPC kiểm tra chủ sở hữu, chia sẻ hoặc lớp/duyệt theo loại bản ghi. Handler Người 2 xác nhận mã vào phòng, thời gian, trạng thái, phiên làm bài, khóa ghi sau khi nộp và quyền công bố. `pendingUserIds` chứa các yêu cầu vào phòng, `approvedUserIds` do GV duyệt.
- Dữ liệu lỗi có dạng `{error,code}`. Các mã HTTP chính gồm 400 dữ liệu sai, 401 hết phiên, 403 sai quyền, 404 không tìm thấy, 409 xung đột, 413 quá dung lượng, 415 sai kiểu yêu cầu và 429 vượt ngưỡng. Thời gian mới dùng Unix mili giây, hiển thị theo Asia/Ho_Chi_Minh.

## Kiểm tra chính thức

### Kho đề

| Action | Dữ liệu | Phản hồi |
|---|---|---|
| `importExamWord` | `fileName,fileBase64` | `{valid,questions,errors,totalScore}` |
| `listExams` / `getExam` | `{}` / `examId` | `{exams}` / `{exam}` |
| `saveExam` | `examId?,version?,title,grade,kind,questions` | `{exam}` |
| `publishExam` / `archiveExam` | `examId,version` | `{exam}` / `{ok}` |
| `shareExam` | `examId,teacherIds,version?` | `{exam}`, danh sách thay thế toàn bộ quyền chia sẻ |

Các action kho đề dành cho GV. `version` dùng khi ghi đồng thời. `examVersion` là phiên bản nội dung đề. Chỉ chủ sở hữu đề được sửa, phát hành, chia sẻ hoặc lưu trữ. Đề phát hành cần hai phần và tổng 10 điểm. Xem định dạng thực tế trong [mẫu Word](../public/assessment/templates/exam-template.docx).

### Phòng và bài làm

| Action | Dữ liệu | Phản hồi |
|---|---|---|
| `createExamRoom` | `examId,classId,waitingAt,startsAt,durationMinutes,shuffleQuestions,shuffleOptions` | `{room,joinCode}` |
| `updateExamRoom` | `roomId,version?,waitingAt?,startsAt?,durationMinutes?,shuffleQuestions?,shuffleOptions?,examVersion?,rotateCode?` | `{room,joinCode?}` |
| `listExamRooms` | `{}` | `{rooms}`, lọc theo giáo viên phụ trách hoặc lớp học sinh |
| `openWaiting` / `startRoom` | `roomId` | `{room}` |
| `joinExamRoom` | `code` | `{room,approvalStatus}` |
| `approveStudent` | `roomId,userId` | `{ok}` |
| `getRoomMonitor` / `reconcileRoom` | `roomId` | `{room,students,events}` / `{room,active}` |
| `finishRoom` / `cancelRoom` | `roomId,reason` | `{room}` |
| `startExam` / `resumeExam` | `roomId` / `attemptId` | `{attemptId,questions,answers,deadlineAt,serverNow,revision}` hoặc trạng thái đã khóa |
| `saveAnswer` | `attemptId,questionId,value,revision` | `{saved,revision,serverNow,deadlineAt}` |
| `transferSession` | `roomId,userId,reason` | `{ok}` |
| `extendAttempt` | `roomId,userId,minutes,reason` | `{deadlineAt}` |
| `reportViolation` | `attemptId,type` | `{ok,revision}` |
| `submitExam` | `attemptId` | `{submitted:true}` khi đã chấm |

Khi phòng bắt đầu, học sinh được duyệt mới mở được bài. MCQ gửi chỉ số gốc của phương án, TF gửi một hoặc nhiều ý theo nhãn. `null` là bỏ trống, `false` là chọn Sai. Các hành động của giáo viên kiểm tra quyền lớp và quyền sở hữu phòng. Dữ liệu thời gian dùng Unix mili giây.

### Báo cáo

| Action | Dữ liệu | Phản hồi |
|---|---|---|
| `getExamSummary` | `{}` | `{rooms,recentResults}` |
| `getExamReport` | `roomId` | `{report}` gồm danh sách, điểm, ma trận, phân bố |
| `getAttemptDetail` | `attemptId` | `{attempt}` theo phạm vi quyền xem |
| `exportExamReport` | `roomId` | `{filename,base64}` của tệp XLSX |
| `publishResults` | `roomId` | `{ok}` |
| `setAnswerVisibility` | `roomId,visible` | `{ok}` |
| `getMyOfficialResults` | `roomId?,from?,to?` | `{results,assessment}`. Khoảng lọc lấy ngày bắt đầu phòng, `from` tính gộp, `to` loại trừ |

DTO phòng không trả bản chụp đề hoặc hash mã phòng. DTO bài đang làm không có đáp án đúng và điểm. Kết quả chính thức của học sinh hiển thị khi phòng đã công bố. Trường chi tiết `units` chỉ được trả khi quyền xem đáp án đã mở.
