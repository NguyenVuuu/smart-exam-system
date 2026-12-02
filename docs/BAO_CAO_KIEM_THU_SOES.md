# Báo cáo kiểm thử nghiệp vụ SOES qua giao diện — 28/11/2026

## Giới thiệu

Kiểm thử nhằm đánh giá hệ thống **Smart Online Examination System (SOES)** có đáp ứng các yêu cầu nghiệp vụ đã xác định hay không. Đặc thù của hệ thống là một kỳ thi đi qua nhiều bước liên tiếp: giảng viên xây dựng và công bố đề, giáo vụ lập ca thi, sinh viên làm và nộp bài, hệ thống chấm điểm, giám thị xử lý tín hiệu giám sát và sinh viên xem kết quả theo chính sách công bố. Sai sót tại một bước có thể ảnh hưởng đến quyền dự thi, tính chính xác của điểm hoặc khả năng giải trình khi xảy ra tranh chấp.

Hệ thống phục vụ quản trị viên, giáo vụ, trưởng bộ môn, giảng viên/giám thị và sinh viên với quyền truy cập khác nhau. Vì vậy, các kịch bản kiểm thử tập trung vào cả hành vi hợp lệ và tình huống bị từ chối: sinh viên ngoài lớp không được vào ca, đề chưa xác minh blockchain không được lập lịch, bài đã nộp không được sửa, đáp án ẩn không lộ trước khi cho phép và tín hiệu nghi vấn từ webcam phải có bằng chứng để giám thị xem xét. Các luồng AI tạo câu hỏi và Judge0 chấm code cũng được kiểm tra theo kết quả người dùng nhìn thấy trên giao diện.

Mục tiêu kiểm thử là đánh giá tính đúng đắn của các quy tắc nghiệp vụ, khả năng ngăn chặn thao tác không hợp lệ và mức độ rõ ràng của phản hồi khi có sự cố. Kết quả kiểm thử cung cấp cơ sở để nhận diện vấn đề, hoàn thiện hệ thống và kiểm tra lại sau khi điều chỉnh.

## Phạm vi kiểm thử

Phạm vi kiểm thử tập trung vào các quy trình chính của SOES. Ở phía quản lý kỳ thi, nhóm xem xét việc xác thực và phân quyền, tạo câu hỏi và đề thi, sử dụng AI hỗ trợ soạn câu hỏi, công bố đề, bảo chứng tính toàn vẹn đề bằng blockchain và lập lịch thi. Ở phía sinh viên, kiểm thử bao gồm điều kiện vào thi, trả lời câu hỏi trắc nghiệm và lập trình, chạy thử mã nguồn, nộp bài đúng hạn hoặc khi hết giờ, cũng như xem điểm và lời giải theo chính sách công bố.

Đối với giám sát thi, nhóm kiểm tra việc cập nhật trạng thái thí sinh, camera và chia sẻ màn hình, phát hiện hành vi bất thường, ghi nhận sự kiện kèm bằng chứng và thao tác xử lý của giám thị. Các tình huống gián đoạn hoặc dữ liệu không hợp lệ cũng được đưa vào phạm vi để đánh giá khả năng phản hồi của hệ thống. Việc kiểm thử được thực hiện trên giao diện web theo vai trò người dùng; các phép đo tải và hiệu năng ở môi trường triển khai thực tế thuộc phạm vi đánh giá riêng.

## Phương pháp kiểm thử

Nhóm áp dụng **kiểm thử hộp đen (Black-box Testing)**: thực hiện thao tác theo vai trò người dùng, cung cấp dữ liệu đầu vào và đối chiếu phản hồi quan sát được với kết quả kỳ vọng, không dựa vào cấu trúc mã nguồn để xác định kết quả chức năng. Cách tiếp cận này phù hợp với những quy trình có nhiều thành phần phối hợp như giao diện web, xử lý nghiệp vụ, lưu trữ dữ liệu, dịch vụ AI, Judge0 và mạng blockchain.

Khi thiết kế dữ liệu, bộ ca sử dụng **phân vùng tương đương (Equivalence Partitioning – EP)** và **phân tích giá trị biên (Boundary Value Analysis – BVA)**. EP chọn tình huống đại diện cho các nhóm đầu vào hoặc trạng thái được xử lý giống nhau, như tài khoản hợp lệ/sai mật khẩu, đề đủ/chưa đủ điều kiện công bố, code hợp lệ/sai cú pháp và sinh viên thuộc/không thuộc lớp. BVA tập trung vào điểm chuyển quy tắc: giờ kết thúc bằng giờ bắt đầu, tên đề 4 so với 5 ký tự, số lượt thi còn 1 so với 0, số câu đã trả lời 0 so với 1 và thời điểm attempt chạm hạn nộp.

Các tình huống được phân thành ba nhóm: **Normal** cho luồng hợp lệ, **Abnormal** cho thao tác sai hoặc điều kiện không đáp ứng, và **Boundary** cho giá trị tại hoặc gần giới hạn nghiệp vụ. Việc kết hợp kiểm thử hộp đen, phân vùng tương đương và phân tích giá trị biên giúp lựa chọn dữ liệu kiểm thử có hệ thống, đồng thời bao quát các rủi ro đặc thù của nền tảng thi trực tuyến.

## Cấu trúc tài liệu kiểm thử

Các tình huống và kết quả được quản lý thống nhất trong [bảng kiểm thử SOES](TEST_CASE_SOES.csv). Mỗi test case thể hiện rõ chức năng cần đánh giá, điều kiện thực hiện và kết quả quan sát:

| Trường | Nội dung |
|---|---|
| `TC No.`, `Test Case Name`, `Use Case` | Mã duy nhất, tên hành vi cần kiểm tra và use case tương ứng. |
| `Test Type`, `Module`, `Priority` | Nhóm Normal/Abnormal/Boundary, tên module xử lý và mức ưu tiên High/Medium/Low. |
| `Input Data` | Dữ liệu hoặc thao tác cụ thể của người dùng, ví dụ chọn đáp án, chạy code, đưa điện thoại trước webcam. |
| `Preconditions` | Trạng thái nghiệp vụ cần có trước khi chạy, ví dụ đã đăng nhập, được ghi danh hoặc ca thi đang mở. |
| `Expected Result` | Kết quả sản phẩm phải thể hiện nếu đáp ứng yêu cầu. |
| `Actual Result` | Kết quả thực tế quan sát trên giao diện; không ghi lại thao tác thay cho kết quả. |
| `Status` | Pass khi quan sát phù hợp kỳ vọng; Fail khi có sai khác; Inconclusive khi chưa tạo được điều kiện cần để kết luận. |
| `Notes`, `Test Time` | Tệp bằng chứng UI và ngày thực hiện ca kiểm thử. |

Việc ghi nhận tách biệt kết quả kỳ vọng và kết quả thực tế giúp xác định rõ hệ thống đáp ứng hay chưa đáp ứng yêu cầu. Mã test case, use case, phân hệ và thông tin bằng chứng hỗ trợ truy vết vấn đề, theo dõi kết quả xử lý và thực hiện kiểm thử hồi quy.

## Mức ưu tiên kiểm thử (rà soát ngày 29/11/2026)

`Priority` cho biết nên kiểm thử ca nào trước nếu thời gian có hạn. Mức này dựa trên tác động nghiệp vụ khi chức năng sai, **không phụ thuộc** kết quả Pass/Fail hay loại Normal/Abnormal/Boundary.

| Priority | Số ca | Tiêu chí và ví dụ |
|---|---:|---|
| High | 36 | Có thể ảnh hưởng quyền dự thi, tính toàn vẹn đề, câu trả lời, nộp/chấm bài, bảo mật đáp án hoặc bằng chứng giám sát. Ví dụ: TC18 (test case chấm code sai), TC28 (chuyển tab), TC44 (ảnh bằng chứng điện thoại), TC56 (tự nộp hết giờ). |
| Medium | 27 | Ảnh hưởng vận hành hoặc khả năng xử lý lỗi, nhưng không trực tiếp làm sai kết quả thi trong tình huống đã kiểm tra. Ví dụ: TC07 (đổi giờ ca), TC15 (thử lại AI), TC40 (chặn chuột phải), TC48 (giải thích code quá thời gian). |
| Low | 7 | Quy tắc nhập liệu hoặc tiện ích có tác động hẹp. Ví dụ: TC14 (tài liệu AI rỗng), TC21 (độ dài tên đề), TC39 (đánh dấu xem lại), TC62 (trạng thái bài chưa chấm). |

### Danh sách Medium (27 ca)

| TC | Nội dung kiểm thử |
|---|---|
| TC03 | Đăng nhập sinh viên sau khi phiên cũ hết hiệu lực |
| TC04 | Từ chối ca thi khi giờ kết thúc bằng giờ bắt đầu |
| TC05 | Từ chối ca có giờ kết thúc trước giờ mở |
| TC07 | Cập nhật giờ ca thi QA đã lên lịch |
| TC10 | Sinh câu hỏi từ tài liệu React |
| TC11 | Chấp nhận câu nháp AI |
| TC12 | Từ chối câu nháp AI |
| TC13 | Lưu câu AI đã duyệt vào ngân hàng |
| TC15 | Tạo lại câu hỏi khi AI tạm gián đoạn |
| TC16 | Chọn câu hỏi từ ngân hàng để tạo đề QA |
| TC17 | Lưu đề thi nháp |
| TC23 | Sao chép đề đã công bố |
| TC24 | Theo dõi sinh viên chuyển Online khi vào ca thi |
| TC25 | Theo dõi tiến độ làm bài của sinh viên |
| TC37 | Chặn sao chép nội dung trong lúc thi và ghi nhận sự kiện |
| TC40 | Chặn menu chuột phải trong bài thi và ghi nhận sự kiện |
| TC43 | Cảnh báo khi mất kết nối lúc lưu đáp án |
| TC45 | Duy trì trạng thái bài trong lúc giám sát |
| TC47 | Hiển thị lỗi biên dịch với code sai |
| TC48 | Thông báo code chạy quá thời gian |
| TC52 | Nộp bài có 0 câu trả lời sau khi xác nhận |
| TC54 | Nộp bài khi còn câu chưa trả lời |
| TC55 | Hủy xác nhận nộp để tiếp tục làm |
| TC60 | Xem lời giải khi chính sách cho phép |
| TC63 | Không công bố điểm khi bài còn đang chấm |
| TC65 | Từ chối xác minh đề chưa anchor |
| TC69 | Xác minh lại sau khi khôi phục nội dung đề |

### Danh sách Low (7 ca)

| TC | Nội dung kiểm thử |
|---|---|
| TC09 | Chặn sinh câu hỏi khi chưa chọn tài liệu |
| TC14 | Sinh câu hỏi khi tài liệu rỗng |
| TC21 | Lưu đề với tên đúng giới hạn tối thiểu 5 ký tự |
| TC30 | Đánh dấu đã xem một sự kiện vi phạm |
| TC39 | Đánh dấu câu cần xem lại |
| TC49 | Chạy thử code không có nội dung |
| TC62 | Xem trạng thái bài vừa nộp nhưng chưa chấm |

## Kết quả tổng hợp

| Trạng thái | Số ca | Ý nghĩa |
|---|---:|---|
| Pass | 65 | UI cho kết quả phù hợp kỳ vọng. |
| Fail | 4 | UI cho kết quả khác kỳ vọng hoặc bộc lộ lỗ hổng nghiệp vụ. |
| Inconclusive | 1 | Chưa tạo được điều kiện quan sát để kết luận. |
| Not Run | 0 | Tất cả 70 ca đã có lượt thao tác UI. |
| **Tổng** | **70** | **10 use case.** |

## Kết quả nghiệp vụ đáng chú ý

- **Biên và lập ca thi:** Với giờ mở và giờ kết thúc cùng 14:00, UI không lưu ca và báo giờ kết thúc phải sau giờ mở. Đề đã công bố nhưng chưa xác minh nguyên vẹn trên blockchain bị từ chối khi lập ca. Biên hợp lệ đúng bằng thời lượng đề 90 phút chưa xác nhận được vì đề được chọn vướng kiểm tra blockchain.
- **Tạo đề:** Tên đề 4 ký tự bị từ chối; tên 5 ký tự được lưu thành đề nháp một câu. Đề không có câu hỏi bị chặn công bố. Đề đã công bố bị khóa sửa trực tiếp; bản sao tạo đề nháp mới.
- **AI:** Giáo viên tạo câu hỏi từ tài liệu React, duyệt và loại câu nháp, rồi lưu câu được duyệt. Tệp rỗng bị từ chối. Khi AI bị gián đoạn, UI báo lỗi và cho phép thử lại.
- **Làm bài:** Sinh viên vào ca thi và làm bài; đáp án vừa chọn vẫn giữ nguyên khi chuyển từ câu 1 sang câu 2 rồi quay lại. Ở ca một lượt, sau khi nộp không thể bắt đầu attempt thứ hai. Khi nộp bài chưa trả lời câu nào, hộp thoại cảnh báo còn 1 câu; sau khi xác nhận, kết quả ghi 0/1 câu đã làm. Ca hết hạn QA ghi “Tự động nộp” và “Kết thúc bởi: Hết giờ”.
- **Chạy code:** Code C tính tổng đúng đạt 4/4 test. Code chỉ `printf("8")` đạt 1/4 test, nên các đầu vào còn lại phát hiện việc in sẵn kết quả. Code tính đúng `a+b` chỉ đạt 1/2 test trong một đề QA có expected output cố ý sai: `2+3` được đặt là `999`. Hệ thống hiện chấm theo đáp án test case của giảng viên và chưa nêu được rằng đáp án kỳ vọng này sai. Đây là rủi ro chất lượng dữ liệu đề, không chứng minh bộ chấm thực thi code sai. Code sai cú pháp cho lỗi biên dịch; code lặp vô hạn bị ghi 0/4 mà không giải thích rõ quá thời gian.
- **Giám sát:** Giám thị thấy sinh viên chuyển Online và tiến độ làm bài; xem webcam và ảnh bằng chứng của một ca chụp thủ công trước đó. Trong ca QA mới, Ctrl+C và chuột phải đều bị chặn trên trang sinh viên, đồng thời sinh ra hai sự kiện tương ứng trong nhật ký. Khi người hỗ trợ đưa điện thoại thật trước webcam, nhật ký xuất hiện tín hiệu AI “Phát hiện điện thoại/máy tính bảng” với độ tin cậy 38% và trạng thái “Chưa xem”; giám thị chuyển được trạng thái sang “Đã xem”. Ảnh của chính sự kiện điện thoại này không tải được, nên chưa thể đối chiếu vật thể trong ảnh trước khi đánh giá tín hiệu. Tắt camera trong ca bắt buộc tạo cảnh báo, và giám thị có thể buộc nộp bài. Ca chuyển tab chưa kết luận vì trình duyệt kiểm thử không đưa trang sinh viên sang trạng thái ẩn.
- **Blockchain:** Đề QA được anchor trên Sepolia; chức năng kiểm tra báo hash khớp. Khi nội dung đề QA bị thay đổi sau anchor, UI phát hiện không khớp và chặn lập ca; sau khôi phục thì xác minh lại thành công. Bảng kiểm thử tập trung vào tác động này lên việc sử dụng đề.

## Ca cần xử lý và giới hạn kết luận

- **TC18 Fail:** Code tính tổng đúng chỉ đạt 1/2 do một test case của đề có đáp án sai. Cần quy trình rà soát test case/đáp án kỳ vọng trước khi dùng để chấm, hoặc cơ chế báo nghi vấn cho giảng viên. Hệ thống không thể tự biết mọi đáp án kỳ vọng sai nếu không có lời giải tham chiếu đáng tin cậy.
- **TC44 Fail:** Giám thị mở “Xem ảnh” của sự kiện điện thoại. Hộp ảnh hiện ra nhưng hình không tải (naturalWidth=0), kể cả sau khi mở lại và chờ 15 giây. Vì vậy TC41 chỉ kết luận tín hiệu AI đã xuất hiện trong nhật ký, chưa kết luận ảnh chứng minh chắc chắn vật thể là điện thoại.
- **TC33 Fail:** US000023 không thuộc lớp REACT101-HK1 và đã được chuẩn bị điều kiện khuôn mặt QA. Khi mở trực tiếp liên kết ca thi, UI không cho vào bài nhưng chỉ báo “Không thể tải thông tin bài thi”, không nêu rõ sinh viên không đủ quyền. Kết luận Fail áp dụng cho **thông báo nghiệp vụ**; không khẳng định đã tạo attempt trái phép.
- **TC48 Fail:** Code chạy quá thời gian chỉ thấy 0/4 test, thiếu thông báo nguyên nhân hết thời gian.
- **TC28 Inconclusive:** Đã thử bằng hai tab trong Chrome có giao diện. Sau khi chuyển sang tab thứ hai, tab bài thi vẫn báo `document.hidden=false`, `visibilityState=visible`; nhật ký giám thị không có cảnh báo. Điều kiện tab bài thi bị ẩn chưa xảy ra, nên chưa có căn cứ kết luận chức năng cảnh báo.

Việc rút ngắn deadline ở ca tự nộp chỉ dùng để chuẩn bị dữ liệu QA và tránh chờ hết 45 phút. Kết quả được xác nhận trên trang kết quả của đúng attempt. Bản ghi đề và lịch QA có thể còn trong môi trường phát triển.

## Bằng chứng

Mỗi dòng CSV ghi tệp bằng chứng tương ứng ở cột `Notes`. Bảng cùng cấu trúc ở [JSON kết quả](KIEM_THU_UI_SOES_FINAL.json). Các lượt kiểm thử mới: [biên ca thi và số lượt](KIEM_THU_UI_BOUNDARY_RETEST.json), [biên tên đề](KIEM_THU_UI_EXAM_TITLE_BOUNDARY.json), [nộp 0 câu](KIEM_THU_UI_ZERO_ANSWER_SUBMIT.json), [code in sẵn và test case sai](KIEM_THU_UI_CODE_BUSINESS_RETEST.json), [xử lý vi phạm](KIEM_THU_UI_VIOLATION_REVIEW_BUSINESS.json), [chặn sao chép, chuột phải và phát hiện điện thoại](KIEM_THU_UI_INTEGRITY_RETEST.json), [mở lại ảnh điện thoại](KIEM_THU_UI_INTEGRITY_TEACHER_REVIEW.json), [giữ đáp án khi đổi câu](KIEM_THU_UI_FUNCTIONAL_STUDENT_RETEST.json) và [quyền dự thi ngoài lớp](KIEM_THU_UI_FUNCTIONAL_OUTSIDER.json).
