# CHƯƠNG 5: KẾT LUẬN

## 5.1. Kết quả đạt được

Đề tài “Xây dựng hệ thống thi trực tuyến thông minh SOES (Smart Online Examination System)” tập trung giải quyết nhu cầu số hóa quy trình học vụ và khảo thí trong cơ sở giáo dục. Hệ thống hỗ trợ các vai trò quản trị viên, cán bộ đào tạo, giảng viên, trưởng bộ môn và sinh viên; kết nối các nghiệp vụ quản lý học phần, xây dựng đề, tổ chức thi, giám sát, chấm điểm và công bố kết quả.

Về kiến trúc, SOES sử dụng **modular monolith** cho backend Express/TypeScript, giao diện React/Vite được tổ chức theo tính năng và vai trò. PostgreSQL/Prisma lưu dữ liệu nghiệp vụ; Redis hỗ trợ phiên đăng nhập và trạng thái realtime; Socket.IO/WebRTC phục vụ giám sát trực tiếp. AI Agent chạy thành dịch vụ Python riêng để xử lý các luồng AI. Cách tổ chức này tách biệt các module nghiệp vụ trong cùng backend và cho phép các dịch vụ chuyên biệt như AI Agent, Judge0 và lưu trữ được tích hợp qua giao tiếp riêng.

Các kết quả nổi bật của đồ án gồm:

1. **Nghiệp vụ học vụ và khảo thí:** Quản lý người dùng, vai trò, khoa, học kỳ, môn học, lớp học phần và ghi danh; hỗ trợ giảng viên quản lý tài liệu, bài đăng, ngân hàng câu hỏi, đề thi và lịch thi; cung cấp cho sinh viên cổng học tập, lịch thi và kết quả.
2. **Tạo đề và làm bài:** Hỗ trợ câu hỏi một lựa chọn, nhiều lựa chọn, đúng/sai và lập trình; đề được chia section, lưu snapshot và có nhiều chế độ phân phối câu hỏi. Sinh viên có thể làm bài, autosave, chạy thử mã nguồn, gửi heartbeat và nộp bài; hệ thống xử lý thời hạn và trạng thái attempt theo quy tắc nghiệp vụ.
3. **Blockchain bảo chứng tính toàn vẹn đề:** Khi đề được công bố hoặc duyệt theo quy trình, backend tính hash SHA-256 từ phiên bản đề đã chuẩn hóa và ghi lên smart contract trên Ethereum Sepolia. Hệ thống lưu hash, mã giao dịch và thời điểm anchor; khi xác minh, backend tính lại hash và đối chiếu với dữ liệu đọc trực tiếp từ chain. Chỉ trạng thái khớp mới được xác nhận `VALID`. Đề chưa anchor, nội dung bị thay đổi và blockchain không truy cập được được báo thành các trạng thái riêng. Nội dung đề, đáp án và khóa mã hóa không được ghi lên chuỗi.
4. **AI hỗ trợ giảng dạy và học tập:** Gemini và AI Agent hỗ trợ sinh câu hỏi từ tài liệu/đề nguồn, trích xuất nội dung, tạo bài luyện tập, truy xuất tài liệu theo RAG và giải thích kết quả trong phạm vi được phép. Backend kiểm tra quyền, cấu trúc, nguồn và các quy tắc chất lượng; giảng viên quyết định câu hỏi nào được sử dụng chính thức. Đánh giá thử nghiệm hiện có mới ở quy mô hạn chế, chưa chứng minh chất lượng đồng đều trên mọi môn học.
5. **Chấm điểm:** Câu hỏi khách quan được chấm tự động; bài lập trình được chạy qua Judge0 CE và đánh giá bằng test case công khai/ẩn. Giảng viên có thể chấm thủ công, hoàn tất điểm, công bố theo chính sách và xử lý phúc khảo.
6. **Giám sát thi:** Ghi nhận sự kiện trình duyệt, webcam và chia sẻ màn hình; hỗ trợ giám sát realtime, lưu evidence và review vi phạm. Các tín hiệu giám sát phục vụ người coi thi xem xét, không tự động kết luận sinh viên gian lận.
7. **Quản trị và truy vết:** Phân quyền theo vai trò, quy trình duyệt câu hỏi/đề, audit log, thông báo, chính sách xem lại bài và phúc khảo giúp các thao tác quan trọng có thể được kiểm soát và tra cứu.

| Nhóm kết quả | Nội dung đã đạt được | Ý nghĩa đối với hệ thống |
|---|---|---|
| Nghiệp vụ học vụ | Quản lý khoa, học kỳ, môn, lớp học phần, người dùng, ghi danh và nội dung học tập. | Tập trung dữ liệu học vụ và tạo nền tảng cho các hoạt động khảo thí theo lớp học phần. |
| Tổ chức thi | Ngân hàng câu hỏi, tạo đề, snapshot, lập lịch, làm bài, autosave, submit và quản lý trạng thái attempt. | Hỗ trợ vòng đời kỳ thi trực tuyến từ chuẩn bị đề đến hoàn tất bài làm. |
| Blockchain | Neo hash phiên bản đề lên Ethereum Sepolia và đối chiếu hash khi xác minh tính toàn vẹn. | Tạo bằng chứng độc lập để phát hiện thay đổi đối với đề đã được ghi nhận; không lưu dữ liệu nhạy cảm trên chain. |
| AI và RAG | Sinh câu hỏi, luyện tập và truy xuất tài liệu học tập có kiểm tra nguồn và quyền truy cập. | Hỗ trợ giảng viên chuẩn bị học liệu và sinh viên ôn tập; nội dung đánh giá vẫn cần giảng viên duyệt. |
| Chấm bài | Chấm tự động câu hỏi khách quan và chấm bài lập trình qua Judge0; hỗ trợ giảng viên chấm thủ công. | Giảm thao tác chấm lặp lại và hỗ trợ nhiều dạng câu hỏi trong cùng nền tảng. |
| Giám sát và audit | Sự kiện browser/webcam/screen, evidence, giám sát realtime, audit log và xử lý phúc khảo. | Tăng khả năng theo dõi, xem xét sự cố và truy vết quyết định trong kỳ thi. |

**Bảng 5.1. Tổng hợp các kết quả chính của đề tài**

## 5.2. Hạn chế của đồ án

Bên cạnh các kết quả đạt được, hệ thống vẫn còn những giới hạn cần tiếp tục hoàn thiện:

- **Blockchain hiện phục vụ một phạm vi cụ thể:** Chức năng blockchain hiện neo và xác minh hash đề thi trên Ethereum Sepolia; hệ thống không dùng blockchain để chấm điểm, quản lý danh tính hay lưu bài làm. Sepolia là mạng thử nghiệm, vì vậy việc vận hành chính thức cần cấu hình mạng, smart contract, RPC, khóa ví, theo dõi giao dịch và chính sách chuyển mạng phù hợp. Khi không kết nối được blockchain, hệ thống phải thể hiện trạng thái chưa xác minh và không được khẳng định đề đã được xác thực on-chain.
- **Phụ thuộc dịch vụ bên thứ ba:** Một số chức năng phụ thuộc Gemini/AI Agent, Judge0, dịch vụ lưu trữ và hạ tầng Redis/PostgreSQL. Sự cố, giới hạn quota hoặc thay đổi từ các nhà cung cấp có thể ảnh hưởng đến sinh câu hỏi, trợ lý học tập, chấm code hoặc lưu trữ evidence.
- **Chất lượng AI cần tiếp tục đánh giá:** Kết quả sinh câu hỏi và tư vấn phụ thuộc tài liệu nguồn, mô hình và cách người dùng đặt yêu cầu. Đánh giá hiện có trên dữ liệu môn học còn quy mô nhỏ, chưa đủ để khẳng định chất lượng đồng đều cho nhiều môn và tình huống thực tế; nội dung AI vẫn cần giảng viên kiểm duyệt.
- **Giám sát trực tuyến có giới hạn của thiết bị và môi trường:** Webcam, trình duyệt, quyền chia sẻ màn hình, ánh sáng, thiết bị và kết nối mạng ảnh hưởng đến khả năng quan sát. Các tín hiệu như rời mắt hoặc phát hiện điện thoại có thể có cảnh báo nhầm và cần được người coi thi xem xét.
- **Chưa thay thế toàn bộ hệ thống của cơ sở giáo dục:** SOES tập trung vào học vụ và khảo thí trong phạm vi ứng dụng; tích hợp sâu với hệ thống quản lý đào tạo, đăng nhập tập trung, quy trình cấp chứng chỉ và vận hành đa đơn vị còn cần được phát triển theo yêu cầu từng tổ chức.
- **Khả năng chịu tải và vận hành quy mô lớn cần kiểm chứng thêm:** Môi trường phát triển và dữ liệu thử nghiệm chưa đại diện đầy đủ cho tải của kỳ thi quy mô toàn trường. Cần tiếp tục kiểm thử tải, khôi phục dữ liệu, giám sát production và đánh giá chi phí theo lượng người dùng thực tế.

## 5.3. Hướng phát triển

Để hoàn thiện sản phẩm và tiến tới triển khai rộng hơn, nhóm đề xuất các hướng phát triển sau:

- **Hoàn thiện vận hành Blockchain:** Bổ sung dashboard theo dõi trạng thái anchor, giao dịch chờ xác nhận và lỗi RPC; tăng cường đối soát và retry an toàn; quản lý khóa triển khai bằng secret manager; kiểm toán smart contract và quy trình vận hành. Sau khi có yêu cầu triển khai thực tế, đánh giá Ethereum Layer 2 hoặc mạng phù hợp để giảm phí và thời gian xác nhận. Việc chuyển mạng cần giữ khả năng kiểm chứng và không làm mất lịch sử bằng chứng.
- **Mở rộng quy trình bảo chứng dữ liệu khảo thí:** Nghiên cứu neo hash theo phiên bản cho các quyết định duyệt đề, biên bản bàn giao hoặc kết quả đã khóa, nếu có yêu cầu kiểm toán và quyền truy cập rõ ràng. Chỉ đưa metadata tối thiểu lên chuỗi; dữ liệu cá nhân, đáp án và nội dung nhạy cảm tiếp tục được bảo vệ ngoài chuỗi.
- **Nâng cao năng lực AI có kiểm chứng:** Mở rộng bộ đánh giá với câu hỏi và tài liệu được giảng viên xác nhận ở nhiều môn; đo tỷ lệ chấp nhận, tỷ lệ phải sửa, mức độ bám nguồn và lỗi theo từng loại câu hỏi. Bổ sung công cụ để giảng viên chỉnh sửa, so sánh và duyệt bản nháp thuận tiện hơn; duy trì kiểm soát quyền truy cập và trích dẫn nguồn.
- **Phát triển phân tích học tập:** Hoàn thiện báo cáo chất lượng câu hỏi, mức độ khó, mức độ thành thạo theo chủ đề và xu hướng kết quả lớp học. Các kết luận cần kèm quy mô mẫu và chỉ dùng dữ liệu người dùng được phép truy cập.
- **Tăng độ tin cậy của thi trực tuyến:** Cải thiện khả năng tiếp tục làm bài khi mạng chập chờn, kiểm thử autosave và submit đồng thời, giảm cảnh báo sai, hỗ trợ thêm cấu hình thiết bị và xây dựng quy trình xử lý sự cố trước/trong/sau kỳ thi.
- **Mở rộng tích hợp và triển khai:** Bổ sung SSO và tích hợp LMS/SIS theo nhu cầu, chuẩn hóa triển khai nhiều môi trường, sao lưu/khôi phục, giám sát và phân tách dữ liệu giữa các đơn vị. Khảo sát mô hình dịch vụ thuê bao theo số người dùng, học phần hoặc kỳ thi như một phương án thương mại hóa trong tương lai; đây chưa phải chức năng thu phí hiện có.

Nhìn chung, SOES đã hình thành nền tảng có các luồng cốt lõi cho quản lý học vụ, tạo và tổ chức thi, chấm điểm, giám sát, AI hỗ trợ và bảo chứng tính toàn vẹn đề thi bằng blockchain. Đồ án tạo cơ sở để tiếp tục kiểm thử trong môi trường giáo dục thực tế, hoàn thiện vận hành và mở rộng theo nhu cầu của từng cơ sở đào tạo.
