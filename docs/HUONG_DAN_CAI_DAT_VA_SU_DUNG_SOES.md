# HƯỚNG DẪN CÀI ĐẶT VÀ SỬ DỤNG SOES

Mã nguồn: [https://github.com/NguyenVuuu/smart-exam-system](https://github.com/NguyenVuuu/smart-exam-system)

Tài liệu dành cho khách trải nghiệm hệ thống thi trực tuyến SOES. Nội dung gồm hai phần: trải nghiệm trên lớp có sẵn và tự tạo tài khoản, lớp học phần riêng.

## PHẦN 1. CÀI ĐẶT VÀ TRẢI NGHIỆM VỚI TÀI KHOẢN, LỚP HỌC PHẦN CÓ SẴN

### 1.1. Chuẩn bị và cài đặt

#### A. Truy cập hệ thống đã triển khai

1. Mở đường dẫn website SOES do người bàn giao cung cấp. Địa chỉ được ghi trong tài liệu triển khai của dự án là <https://smart-exam-system-seven.vercel.app>; nếu nhận được địa chỉ mới, sử dụng địa chỉ mới.
2. Dùng máy tính có camera và trình duyệt Chrome hoặc Edge để thực hiện trọn vẹn luồng thi, đặc biệt là bài lập trình và chia sẻ màn hình.
3. Kiểm tra kết nối Internet, ngày giờ thiết bị và camera. Cho phép website sử dụng camera khi được hỏi.
4. Chuẩn bị hai phiên trình duyệt độc lập: một phiên cho giảng viên, một phiên cho sinh viên. Có thể dùng Chrome và Edge hoặc hai hồ sơ trình duyệt khác nhau. Các tab trong cùng hồ sơ có thể dùng chung phiên đăng nhập.
5. Khi thi có giám sát, sinh viên cần giữ camera hoạt động, làm theo yêu cầu toàn màn hình và chia sẻ màn hình của ca thi.

Website không cần cài phần mềm riêng. Nếu sử dụng ứng dụng Android, nhận file APK từ người bàn giao, mở file, cho phép nguồn cài đặt tương ứng khi Android yêu cầu, rồi hoàn tất cài đặt. Mở **soes-mobile**, đăng nhập và cấp quyền camera khi thực hiện đăng ký khuôn mặt. File APK phải được cấu hình kết nối tới cùng hệ thống với website. Nếu chưa có APK, có thể đăng ký khuôn mặt trực tiếp trên web.

**Bài thi chính thức và trình soạn thảo lập trình trong hướng dẫn này được thực hiện trên web.** Ứng dụng di động hỗ trợ các nghiệp vụ như đăng ký khuôn mặt, xem thông tin học tập và chức năng theo vai trò được cung cấp trong ứng dụng.

#### B. Cài đặt từ mã nguồn nếu cần chạy tại máy cá nhân

Khách dùng website đã triển khai có thể bỏ qua mục này. Người cài đặt từ mã nguồn cần Node.js 22, npm, Docker có Compose và cấu hình dịch vụ do người bàn giao cung cấp. Judge0 cần môi trường Linux/cgroup phù hợp; khi dùng Windows, cần môi trường Docker/WSL2 tương thích và kiểm tra chạy mã thật trước buổi demo.

1. Tại thư mục gốc dự án, khởi động PostgreSQL, Redis và Judge0:

   ```powershell
   docker compose up -d
   docker compose ps
   ```

2. Mở terminal tại `be/soes-be`, cài thư viện và tạo cấu hình nếu chưa có `.env`:

   ```powershell
   npm install
   Copy-Item .env.example .env
   ```

   Nếu đã có `.env` được bàn giao, giữ lại file đó. Với cơ sở dữ liệu mới dùng Compose mặc định, sửa `DATABASE_URL` thành `postgresql://postgres:sapassword@localhost:5433/soes_db` và `REDIS_URL` thành `redis://localhost:6379`. Hoàn thiện JWT, khóa mã hóa đề thi, Judge0 và các cấu hình dịch vụ theo môi trường thực tế. Không thay khóa mã hóa khi dùng lại cơ sở dữ liệu có nội dung đã mã hóa.

3. Chuẩn bị schema rồi chạy backend:

   ```powershell
   npm run prisma:generate
   npx prisma migrate deploy
   npm run dev
   ```

   Chỉ với **cơ sở dữ liệu demo mới**, chạy `npx prisma db seed` sau migration để tạo dữ liệu mẫu. Seed có thể cập nhật tài khoản mẫu; không chạy seed trên dữ liệu demo được bàn giao đang sử dụng. Dữ liệu seed mới không bảo đảm có đủ tài khoản và lớp nêu trong mục 1.2; muốn trải nghiệm đúng bộ dữ liệu đó, cần nhận cơ sở dữ liệu demo cùng cấu hình tương ứng.

4. Mở terminal khác tại `fe/soes-fe`:

   ```powershell
   npm install
   Copy-Item .env.example .env
   npm run dev
   ```

   Giữ `.env` hiện có nếu đã được bàn giao. Kiểm tra `VITE_API_URL=http://localhost:3000/api`, sau đó mở địa chỉ Vite thông báo, thông thường là `http://localhost:5173`.

5. Để trải nghiệm đầy đủ, người vận hành cần cấu hình AWS S3, Rekognition Face Liveness/Cognito và bật xác minh khuôn mặt trong backend; file mẫu mặc định chưa bật chức năng này. Cấu hình Gemini nếu dùng sinh câu hỏi AI; nếu bật AI Agent, cài và chạy thêm dịch vụ Python theo [hướng dẫn AI Agent](../ai-agent/README.md).
6. Trước khi bàn giao, thử đăng nhập, đăng ký khuôn mặt, chạy thử một bài lập trình và kết nối giám sát giữa hai phiên trình duyệt. Việc các tiến trình khởi động thành công chưa xác nhận các tích hợp đã hoạt động.

Tham khảo cấu hình chi tiết tại [triển khai demo](demo-deployment.md), [xác minh khuôn mặt](face-verification-deployment.md) và [lưu trữ S3](deployment/s3-storage.md).

### 1.2. Tài khoản được cấp để trải nghiệm

Các thông tin dưới đây là tài khoản demo theo danh sách bàn giao:

| Tài khoản | Mật khẩu | Vai trò sử dụng |
|---|---|---|
| `US000004` | `123456` | Admin theo bộ dữ liệu demo; kiểm tra các vai trò được cấp sau khi đăng nhập |
| `US000003` | `123456` | Admin |
| `US000034` | `123456` | Trưởng bộ môn, dùng luồng duyệt chuyên môn khi cần |

**Lưu ý về bộ dữ liệu:** mã seed hiện tại gán `US000004` cho giảng viên **Tran Thi Bich**, vai trò Trưởng bộ môn. Vì vậy, sau khi đăng nhập cần kiểm tra màn hình chọn vai trò. Nếu `US000004` không có Admin, dùng `US000003` để quản trị. Trong danh sách người dùng của Admin, tìm **Tran Thi Bich** và ghi lại mã đăng nhập thực tế để thực hiện các bước giảng viên; không mặc định mọi cơ sở dữ liệu đều có cùng cách phân quyền. Các tài khoản trên chưa được xác thực trực tiếp trong phiên soạn tài liệu này.

Nếu một tài khoản có nhiều vai trò, chọn **Quản trị viên** khi tạo người dùng, quản lý lớp; chọn **Giảng viên/Trưởng bộ môn** khi tạo đề, coi thi và xử lý điểm. Nếu tài khoản Tran Thi Bich không dùng được mật khẩu demo, nhờ người bàn giao cung cấp mật khẩu; tránh đặt lại mật khẩu tài khoản dùng chung trong lúc người khác đang trải nghiệm.

### 1.3. Admin tạo tài khoản sinh viên mới

1. Đăng nhập bằng tài khoản Admin và chọn cổng **Quản trị viên** nếu có màn hình chọn vai trò.
2. Vào **Người dùng** (`/admin/users`), nhấn **Thêm người dùng**.
3. Giữ mã tài khoản hệ thống gợi ý hoặc nhập mã chưa được sử dụng. Ghi lại chính xác mã sau khi lưu; đây là tên đăng nhập của sinh viên.
4. Chọn vai trò **Sinh viên** (`STUDENT`).
5. Nhập họ tên dễ nhận biết, ví dụ `Sinh viên trải nghiệm NHOM01`, cùng email riêng chưa trùng và các thông tin biểu mẫu yêu cầu.
6. Chọn trạng thái **Hoạt động**, lưu tài khoản.
7. Tìm lại sinh viên trong danh sách để kiểm tra mã, họ tên và vai trò. Giao diện tạo người dùng hiện gửi mật khẩu mặc định `123456`; dùng mật khẩu này cho lần đăng nhập đầu tiên nếu người vận hành chưa thay đổi.

**Kết quả cần đạt:** sinh viên có tài khoản riêng, đang hoạt động. Tạo tài khoản chưa đồng nghĩa sinh viên đã được ghi danh vào lớp.

### 1.4. Admin thêm sinh viên vào lớp của Tran Thi Bich

1. Vẫn dùng Admin, mở **Lớp học phần** (`/admin/class-sections`).
2. Tìm một trong hai mã lớp: **`JAVA101-HK1`** hoặc **`CPP_01_HK1_2526`**.
3. Kiểm tra giảng viên phụ trách là **Tran Thi Bich**, môn học, học kỳ và tình trạng lớp. Chọn lớp đang mở, còn sức chứa. Nếu mã lớp không có trong bộ dữ liệu đang chạy, nhờ người bàn giao xác nhận hoặc thực hiện luồng tạo lớp riêng ở phần 2.
4. Mở danh sách sinh viên của lớp, chọn tab **Thêm sinh viên**.
5. Tìm theo mã sinh viên vừa tạo, đánh dấu chọn đúng người, nhấn **Thêm … sinh viên**.
6. Quay lại **Danh sách sinh viên**, xác nhận đã có sinh viên mới và sĩ số được cập nhật.
7. Ghi lại mã lớp đã chọn để dùng nhất quán khi tạo ca thi và đăng nhập sinh viên.

### 1.5. Giảng viên chuẩn bị câu hỏi và tạo đề

#### A. Đăng nhập đúng giảng viên

1. Mở phiên trình duyệt dành cho giảng viên, đăng nhập tài khoản của **Tran Thi Bich** đã xác định ở mục 1.2.
2. Chọn cổng **Giảng viên/Trưởng bộ môn** nếu được hỏi.
3. Vào **Lớp học phần** (`/teacher/courses`), mở lớp đã thêm sinh viên và kiểm tra danh sách thành viên.

#### B. Chuẩn bị câu hỏi

1. Vào **Ngân hàng câu hỏi** (`/teacher/question-bank`), chọn đúng môn của lớp.
2. Có thể sử dụng câu hỏi sẵn có mà tài khoản được phép dùng hoặc tạo câu hỏi mới.
3. Với trắc nghiệm, nhập nội dung, các lựa chọn và đánh dấu đáp án đúng; bổ sung độ khó, chủ đề và thông tin bắt buộc.
4. Với lập trình, nhập đề bài, định dạng đầu vào/đầu ra, ngôn ngữ theo cấu hình câu hỏi, giới hạn chạy và yêu cầu cách giải nếu có.
5. Thêm test case gồm **Input**, **Expected output**, trọng số và trạng thái công khai/ẩn. Nên có ít nhất một test công khai để sinh viên hiểu kết quả chạy thử.
6. Kiểm tra đáp án và test case trước khi lưu. Nếu dùng AI tạo câu hỏi, đọc và duyệt nội dung trước khi đưa vào đề.

Ví dụ câu lập trình để tự tạo trong môi trường trải nghiệm: **Tính tổng hai số nguyên**. Input gồm hai số `a b`, output là `a + b`, không in lời nhắc nhập dữ liệu.

| Test | Input | Expected output | Hiển thị |
|---|---|---|---|
| 1 | `2 3` | `5` | Công khai |
| 2 | `-1 1` | `0` | Công khai |
| 3 | `0 0` | `0` | Ẩn |

Ví dụ này chỉ áp dụng nếu giảng viên tạo đúng câu hỏi trên; bài thi có sẵn có thể sử dụng nội dung và test khác. Xem thêm [hướng dẫn dữ liệu test câu lập trình](programming-question-test-data.md).

#### C. Tạo đề thi

1. Vào **Đề thi** (`/teacher/exams`), chọn tạo đề mới.
2. Chọn loại **Lập trình** hoặc **Hỗn hợp** để trải nghiệm viết mã; loại hỗn hợp có thể kết hợp trắc nghiệm và lập trình.
3. Đặt tên riêng, ví dụ `DEMO_NHOM01_JAVA_01`; chọn môn học đúng với lớp. Kiểm tra học kỳ hệ thống hiển thị phù hợp với lớp.
4. Chọn **Quiz / kiểm tra thường kỳ** cho luồng trải nghiệm trực tiếp do giảng viên tổ chức.
5. Thiết lập thông tin, cấu trúc phần thi nếu có, thêm câu hỏi từ ngân hàng hoặc soạn câu mới theo các bước của trình tạo đề.
6. Gán điểm từng câu, kiểm tra tổng điểm và các cấu hình của đề. Có thể dùng tổng 10 điểm cho ví dụ demo.
7. Xem trước để rà soát nội dung, đáp án và câu lập trình; lưu đề.

**Nếu muốn trải nghiệm đề cuối kỳ:** chọn **Cuối kỳ**, hoàn thiện đề và gửi duyệt. Dùng tài khoản Trưởng bộ môn `US000034/123456` vào **Duyệt chuyên môn** (`/teacher/department-approvals`) để xem và phê duyệt hoặc yêu cầu sửa. Tài khoản phải thuộc nhóm duyệt đang hoạt động của đúng bộ môn. Sau khi được duyệt, dùng Admin có quyền lịch thi vào **Lịch thi và Phân công** (`/admin/exam-schedules`) để xếp ca, chọn lớp và phân công giảng viên coi thi. Đề cuối kỳ cần hoàn thành quy trình này trước khi sinh viên thi.

### 1.6. Giảng viên tạo ca thi và chốt lịch thi

Áp dụng các bước dưới đây cho đề Quiz/kiểm tra thường kỳ vừa tạo:

1. Mở chi tiết đề, chọn **Tạo ca thi / Phân lớp**.
2. Chọn đúng lớp `JAVA101-HK1` hoặc `CPP_01_HK1_2526` đã có sinh viên mới.
3. Chọn ngày thi và giờ mở bài **sau thời điểm hiện tại**. Có thể đặt sau khoảng 10–15 phút để đủ thời gian đăng ký khuôn mặt.
4. Đặt giờ đóng ca sau giờ mở bài, thời lượng ví dụ 15–20 phút và khoảng mở ca đủ cho thời lượng dự kiến. Số lần làm ví dụ `1`.
5. Đặt mật khẩu ca thi nếu cần và ghi lại để nhập ở phía sinh viên.
6. Chọn **Ẩn điểm, giảng viên công bố sau** để trải nghiệm đủ bước rà soát, chốt và công bố. Bật cho phép xem lại nếu muốn sinh viên kiểm tra bài sau khi kết thúc ca và công bố điểm.
7. Bật webcam; bật giám sát màn hình nếu muốn xem màn hình sinh viên. Chọn các quy định toàn màn hình, chuyển tab, sao chép/dán phù hợp buổi demo.
8. Khi khách làm từ mạng cá nhân, chọn chế độ mạng tại nhà (`HOME`). Nếu chọn thi tại trường (`CAMPUS`), cần khai báo dải IP hợp lệ phù hợp mạng thực tế.
9. Kiểm tra cách phân phối câu hỏi. Với demo ít câu, chọn phương án để sinh viên nhận đủ các câu cần trải nghiệm.
10. Nhấn **Thêm ca**, kiểm tra ca xuất hiện trong danh sách, rồi nhấn **Công bố … ca thi**. Chỉ nhập biểu mẫu mà chưa thêm và công bố ca thì sinh viên chưa có lịch thi.
11. Sau khi đã xếp đủ ca, có thể chọn **Chốt lịch thi** tại chi tiết đề. Thao tác này khóa việc tạo/gán thêm ca cho đề; các ca đã tạo tiếp tục hoạt động theo lịch.

**Phân biệt:** chốt lịch thi là kết thúc việc phân lịch; chốt điểm là bước giảng viên thực hiện sau khi ca thi kết thúc. Sinh viên phải có ca thi hợp lệ, đúng lớp và đến giờ mở bài mới vào thi được.

### 1.7. Sinh viên đăng ký khuôn mặt

Thực hiện mục này trước giờ mở bài, trong khi giữ phiên giảng viên để theo dõi ca thi.

1. Mở phiên trình duyệt dành cho sinh viên, đăng nhập bằng mã vừa tạo và mật khẩu `123456`.
2. Chọn vai trò **Sinh viên** nếu có màn hình chọn vai trò.
3. Nếu hệ thống yêu cầu đăng ký khuôn mặt lần đầu, thực hiện ngay tại trang **Đăng ký khuôn mặt** (`/student/face-enrollment`).
4. Ngồi ở nơi đủ sáng, để toàn bộ khuôn mặt trong khung hình, bỏ vật che mặt và nhấn **Bắt đầu quét khuôn mặt**.
5. Cho phép camera và làm theo hướng dẫn trực tiếp của phiên quét; chờ thông báo đăng ký thành công.
6. Vào **Lớp học phần** (`/student/subjects`), kiểm tra lớp đã được Admin thêm.

Có thể đăng ký bằng ứng dụng Android đã được bàn giao: đăng nhập **cùng tài khoản sinh viên**, mở luồng đăng ký khuôn mặt và làm theo hướng dẫn. Sau khi hoàn tất, quay lại web và tải lại trang để cập nhật trạng thái nếu cần. Không đăng ký khuôn mặt của người khác vào tài khoản của mình.

### 1.8. Sinh viên vào thi, làm bài lập trình và chạy test

1. Vào **Bài thi** (`/student/exams`) hoặc mở danh sách bài thi trong lớp học phần.
2. Chọn đúng tên đề và ca thi; kiểm tra lớp, giờ mở/đóng, thời lượng và số lượt làm còn lại.
3. Khi đến giờ, mở chi tiết và thực hiện thao tác vào thi. Nhập mật khẩu nếu ca thi có yêu cầu.
4. Nếu được yêu cầu, quét lại khuôn mặt để xác minh trước khi thi. Đăng ký lần đầu và xác minh trước khi thi là hai bước riêng.
5. Cho phép webcam. Nếu có giám sát màn hình, chọn chia sẻ đúng nguồn theo yêu cầu của ca thi, thường là toàn bộ màn hình; giữ chia sẻ trong suốt bài thi. Vào chế độ toàn màn hình nếu được yêu cầu.
6. Khi vào phòng thi, kiểm tra đồng hồ đếm ngược và danh sách câu hỏi. Đọc nội dung từng câu và chọn đáp án cho câu trắc nghiệm.
7. Với câu lập trình, đọc kỹ định dạng input/output, ngôn ngữ được cấu hình và **Yêu cầu cách giải**. Viết mã trong vùng **Mã nguồn trả lời**. Câu hỏi xác định ngôn ngữ sử dụng; không mặc định có thể đổi ngôn ngữ tùy ý.
8. Nhập chương trình hoàn chỉnh theo ngôn ngữ. Với Java, giữ cấu trúc lớp vào chương trình theo mã khởi tạo; với C/C++, giữ hàm `main` phù hợp. Chương trình đọc dữ liệu đầu vào và chỉ in kết quả yêu cầu.
9. Nhấn **Chạy thử**, chờ kết quả. Quan sát số test đạt và trạng thái của từng test công khai; đối chiếu **Input**, **Kỳ vọng**, **Kết quả**.
10. Nếu có lỗi, đọc thông báo, sửa mã và chạy lại:

    | Kết quả | Cách kiểm tra |
    |---|---|
    | Lỗi biên dịch | Kiểm tra cú pháp, thư viện, tên lớp/hàm và cấu trúc chương trình |
    | Sai kết quả | So sánh đầu ra thực tế với kỳ vọng; bỏ lời nhắc nhập, sửa định dạng hoặc thuật toán |
    | Lỗi runtime | Kiểm tra truy cập mảng, chia cho 0 và dữ liệu đầu vào |
    | Vượt thời gian/bộ nhớ | Kiểm tra vòng lặp và cách sử dụng tài nguyên |
    | Lỗi hệ thống | Báo giảng viên để kiểm tra dịch vụ chạy mã |

11. Test ẩn chỉ hiển thị thông tin được hệ thống cho phép; input, kỳ vọng và kết quả chi tiết được giữ kín. Không dựa riêng vào test công khai để kết luận bài chắc chắn đạt toàn bộ điểm.
12. Chuyển qua lại các câu bằng bộ điều hướng, kiểm tra trạng thái lưu bài. Khi mạng gián đoạn, làm theo thông báo kết nối/lưu; nếu bài chưa lưu thành công, báo giảng viên ngay.
13. Rà soát tất cả câu rồi nhấn **Nộp bài**, đọc hộp xác nhận và xác nhận nộp. Chờ thông báo hoàn tất. **Chạy thử không thay thế thao tác nộp bài.**
14. Nếu chọn chế độ ẩn điểm, sinh viên chờ giảng viên rà soát và công bố; chưa thấy điểm ngay sau nộp là đúng cấu hình.

### 1.9. Giảng viên giám sát trong khi sinh viên làm bài

Mục này diễn ra đồng thời với mục 1.8, trên phiên trình duyệt giảng viên.

1. Vào **Lịch coi thi** (`/teacher/invigilation-schedule`) hoặc **Giám sát ca thi Live** (`/teacher/proctoring`).
2. Chọn đúng ca thi mà tài khoản có quyền giám sát; kiểm tra mã lớp và giờ thi.
3. Khi sinh viên vào thi, theo dõi trạng thái tham gia, camera và màn hình nếu ca có bật các chức năng tương ứng.
4. Mở cảnh báo để xem sinh viên, loại sự kiện, thời gian và bằng chứng có sẵn. Phân biệt sự cố camera/kết nối với dấu hiệu cần xem xét.
5. Nếu sinh viên xác minh khuôn mặt nhiều lần chưa thành công và được chuyển sang kiểm tra thủ công, mở yêu cầu, đối chiếu thông tin rồi xử lý theo quyền giám thị và bằng chứng thực tế.
6. Có thể trải nghiệm gia hạn hoặc buộc nộp bài nếu ca và quyền tài khoản cho phép. Chỉ áp dụng cho sinh viên demo của mình; đọc xác nhận trước khi thực hiện vì thao tác có thể kết thúc lượt thi.
7. Sau khi sinh viên nộp, kiểm tra trạng thái đã nộp. Chờ ca kết thúc để chuyển sang rà soát, xử lý điểm.

### 1.10. Giảng viên rà soát, xử lý và chốt điểm

1. Sau giờ đóng ca, vào **Lớp học phần** → chọn lớp → danh sách bài thi → **Bài nộp / Phúc khảo**. Chọn đúng ca nếu có nhiều ca.
2. Mở **Bài nộp & Kết quả**, kiểm tra bài đã chấm xong và điểm hệ thống. Nút xem bài nộp chỉ được mở khi ca đã kết thúc theo điều kiện của hệ thống.
3. Mở từng bài để xem đáp án, mã nguồn, kết quả test và dữ liệu chấm có sẵn.
4. Với bài có vi phạm, mở xem vi phạm và bằng chứng trước khi chốt. Với câu có cảnh báo AI cần rà soát, mở từng cảnh báo được yêu cầu rồi đánh giá nội dung.
5. Nếu đồng ý điểm hệ thống, giữ nguyên điểm chốt và chốt bài. Nếu cần điều chỉnh, nhập điểm hợp lệ theo thang điểm, chọn loại điều chỉnh, ghi rõ lý do và bổ sung nhận xét/bằng chứng theo biểu mẫu.
6. Có thể chọn **Chốt cả ca** sau khi đã rà soát toàn bộ. Khi điểm thay đổi, hoàn tất lý do cho từng trường hợp mà hệ thống yêu cầu rồi xác nhận.
7. Nếu có sinh viên gặp sự cố và đủ điều kiện thi ca dự phòng, dùng chức năng **Tạo ca dự phòng**, chọn đúng sinh viên và lịch. Chờ ca dự phòng kết thúc trước khi chốt điểm nếu hệ thống đang khóa thao tác vì ca này còn mở.
8. Kiểm tra trạng thái đã chốt và điểm cuối cùng. Với cấu hình ẩn điểm, kiểm tra thiết lập công bố kết quả của ca và thực hiện công bố theo điều khiển hiển thị trên giao diện. Xác nhận lại bằng tài khoản sinh viên.
9. Vào **Kết quả / Xuất bảng điểm** (`/teacher/grading-reports`), chọn lớp để kiểm tra và xuất bảng điểm khi cần.

**Điểm cần nhớ:** trang quản lý đề có thể chỉ hiển thị bài nộp ở chế độ xem. Hãy đi từ **lớp học phần → Bài nộp / Phúc khảo** để thực hiện rà soát và chốt điểm.

### 1.11. Sinh viên xem kết quả và gửi phúc khảo

1. Sau khi giảng viên công bố, đăng nhập sinh viên, vào **Điểm số** (`/student/scores`) hoặc trang kết quả của ca thi.
2. Kiểm tra điểm được công bố. Nếu ca cho phép xem lại và đã kết thúc, mở chi tiết để xem phần bài làm được phép hiển thị.
3. Nếu cần phúc khảo, mở chức năng gửi yêu cầu tại trang kết quả, trình bày câu cần kiểm tra và lý do, rồi gửi.
4. Giảng viên vào mục phúc khảo để xem yêu cầu, kiểm tra bài, ghi kết luận và xử lý điểm theo chức năng được cấp.
5. Sinh viên mở lại yêu cầu để xem phản hồi và kết quả sau xử lý.

## PHẦN 2. TẠO TÀI KHOẢN VÀ LỚP HỌC PHẦN RIÊNG ĐỂ TRẢI NGHIỆM ĐỒNG THỜI

### 2.1. Mục đích và cách đặt tên

Khi nhiều người cùng thử hệ thống, mỗi người hoặc mỗi nhóm tạo bộ dữ liệu riêng bằng Admin. Sau bước chuẩn bị, dùng tài khoản giảng viên và sinh viên của mình để tạo đề, thi, giám sát và xử lý điểm.

Ví dụ nhóm `NHOM01` có một giảng viên tên `Giảng viên demo NHOM01`, một sinh viên tên `Sinh viên demo NHOM01`, lớp `JAVA_DEMO_NHOM01` và đề `DEMO_NHOM01_01`. Dùng mã tài khoản do hệ thống gợi ý hoặc mã riêng chưa trùng, email riêng chưa trùng. Ghi lại mã tài khoản thực tế sau khi tạo.

### 2.2. Admin tạo giảng viên và sinh viên riêng

1. Đăng nhập Admin bằng `US000003/123456` hoặc `US000004/123456` nếu tài khoản đó có vai trò Admin trong bộ dữ liệu đang chạy.
2. Vào **Người dùng** → **Thêm người dùng**.
3. Chọn vai trò **Giảng viên** (`TEACHER`), nhập họ tên, email riêng và các thông tin bắt buộc; chọn đúng bộ môn có môn sẽ tổ chức thi, đặt trạng thái **Hoạt động**, lưu lại.
4. Ghi mã đăng nhập giảng viên và mật khẩu ban đầu `123456` theo giao diện hiện tại.
5. Tạo tài khoản thứ hai với vai trò **Sinh viên** (`STUDENT`), dùng họ tên và email riêng, trạng thái **Hoạt động**. Ghi mã và mật khẩu.
6. Nếu muốn nhiều người cùng thi trong lớp riêng, tạo thêm sinh viên, mỗi người một tài khoản. Mỗi sinh viên đăng ký khuôn mặt của chính mình.

Nên tạo tài khoản giảng viên và sinh viên tách biệt để dễ mở đồng thời hai phiên trình duyệt và kiểm tra đúng vai trò.

### 2.3. Admin tạo lớp riêng, gán giảng viên và thêm sinh viên

1. Vào **Lớp học phần** (`/admin/class-sections`), chọn tạo lớp học phần mới.
2. Chọn **Bộ môn**, **Môn học** và **Học kỳ** phù hợp. Có thể dùng môn và học kỳ sẵn có để trải nghiệm.
3. Đặt **Mã lớp học phần** riêng, ví dụ `JAVA_DEMO_NHOM01`, và sức chứa đủ số sinh viên sẽ thêm.
4. Ở **Giảng viên phụ trách**, chọn đúng giảng viên vừa tạo. Danh sách giảng viên phụ thuộc bộ môn và trạng thái hoạt động; nếu chưa thấy, kiểm tra lại hồ sơ giảng viên.
5. Chọn trạng thái **Đang mở** và lưu. Việc chọn giảng viên phụ trách tại đây là bước gán giảng viên vào lớp.
6. Mở danh sách sinh viên của lớp → **Thêm sinh viên** → tìm theo mã → chọn sinh viên của nhóm → **Thêm … sinh viên**.
7. Kiểm tra lại giảng viên, sĩ số và danh sách sinh viên. Sau đó chuyển sang các tài khoản riêng để tiếp tục.

### 2.4. Giảng viên riêng tự tạo đề và ca thi

1. Đăng nhập tài khoản giảng viên vừa tạo, vào **Lớp học phần**, kiểm tra thấy lớp riêng và đúng sinh viên.
2. Mở **Ngân hàng câu hỏi**, tạo câu hỏi thuộc môn của lớp. Tài khoản mới có thể chưa có câu hỏi cá nhân; xem cách tạo câu và ví dụ test ở mục 1.5.
3. Vào **Đề thi**, tạo đề **Lập trình** hoặc **Hỗn hợp**, chọn **Quiz / kiểm tra thường kỳ**, đặt tên có mã nhóm.
4. Thêm câu hỏi, cấu hình điểm, xem trước và lưu đề.
5. Mở **Tạo ca thi / Phân lớp**, chọn **lớp riêng**, đặt giờ mở sau hiện tại, giờ đóng, thời lượng, số lượt làm và mật khẩu nếu cần.
6. Bật webcam, giám sát màn hình theo nhu cầu; chọn chế độ mạng phù hợp. Chọn ẩn điểm để trải nghiệm bước công bố sau.
7. Nhấn **Thêm ca** rồi **Công bố … ca thi**, kiểm tra lịch đã xuất hiện. Có thể chốt lịch sau khi xếp đủ ca.
8. Nếu chọn đề **Cuối kỳ**, thực hiện thêm luồng duyệt của bộ môn và xếp lịch bằng Admin như mục 1.5; tài khoản giảng viên mới không tự có quyền duyệt chuyên môn.

### 2.5. Sinh viên riêng đăng ký khuôn mặt và thi

1. Mở phiên trình duyệt khác, đăng nhập sinh viên của nhóm.
2. Hoàn tất đăng ký khuôn mặt lần đầu theo mục 1.7, kiểm tra thấy đúng lớp riêng.
3. Vào **Bài thi**, chọn đề và ca của nhóm, đợi giờ mở bài.
4. Nhập mật khẩu nếu có; xác minh khuôn mặt và cấp các quyền giám sát được yêu cầu.
5. Làm các câu trắc nghiệm, viết mã cho câu lập trình, nhấn **Chạy thử**, đọc kết quả test và sửa bài như mục 1.8.
6. Kiểm tra trạng thái lưu rồi **Nộp bài** và xác nhận. Chờ thông báo nộp thành công.

### 2.6. Giảng viên riêng giám sát, chốt và công bố điểm

1. Trong lúc sinh viên làm bài, mở **Giám sát ca thi Live**, chọn ca của lớp riêng và theo dõi theo mục 1.9.
2. Sau khi ca kết thúc, vào **Lớp học phần → lớp riêng → Bài nộp / Phúc khảo**.
3. Xem bài làm, kết quả test, vi phạm và các cảnh báo AI cần rà soát.
4. Giữ điểm hệ thống hoặc điều chỉnh có lý do; chốt từng bài hoặc **Chốt cả ca** theo mục 1.10.
5. Kiểm tra thiết lập công bố của ca, công bố kết quả theo giao diện và xác nhận sinh viên đã xem được điểm.
6. Thử xuất bảng điểm và xử lý phúc khảo nếu muốn trải nghiệm đầy đủ.

### 2.7. Kiểm tra hoàn tất và xử lý vướng mắc

| Tình huống | Cách kiểm tra |
|---|---|
| Không có vai trò Admin sau đăng nhập | Kiểm tra tài khoản và vai trò được cấp; thử tài khoản Admin còn lại trong bộ dữ liệu bàn giao |
| Giảng viên không thấy lớp | Admin kiểm tra giảng viên phụ trách, bộ môn, trạng thái lớp và tài khoản đang đăng nhập |
| Sinh viên không thấy lớp | Kiểm tra đã thêm đúng mã sinh viên vào danh sách lớp và tải lại trang |
| Không thấy bài thi hoặc chưa vào thi được | Kiểm tra đã công bố ca, đúng lớp, giờ mở/đóng, mật khẩu và số lượt làm |
| Không tạo được ca thi | Giờ mở phải sau hiện tại, giờ đóng sau giờ mở; kiểm tra đề cuối kỳ đã duyệt và đề có đang chốt lịch hay không |
| Không quét được khuôn mặt | Kiểm tra quyền camera, ánh sáng, kết nối; chờ thời gian thử lại nếu có. Nếu nhiều lần thất bại, báo giảng viên/người vận hành |
| Không chạy được chương trình | Kiểm tra ngôn ngữ, mã nguồn, thông báo biên dịch; nếu lỗi hệ thống, người vận hành kiểm tra Judge0 server/worker |
| Không thấy camera/màn hình phía giảng viên | Kiểm tra ca đã bật giám sát, sinh viên đã cấp quyền và duy trì chia sẻ, kết nối realtime; khác mạng có thể cần cấu hình TURN |
| Chưa mở được bài nộp hoặc chưa chốt được điểm | Chờ ca kết thúc, vào từ lớp học phần, xem đủ vi phạm/cảnh báo AI; kiểm tra ca dự phòng còn hoạt động |
| Sinh viên chưa thấy điểm | Kiểm tra bài đã chấm/chốt và điều kiện công bố kết quả của ca |

Một lượt trải nghiệm hoàn tất khi: tài khoản riêng đăng nhập được; lớp có đúng giảng viên và sinh viên; đề có ca thi; sinh viên đăng ký/xác minh khuôn mặt, chạy thử mã và nộp bài; giảng viên theo dõi được ca, rà soát và chốt điểm; sinh viên xem được kết quả công bố.
