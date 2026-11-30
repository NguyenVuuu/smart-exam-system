# Unified AWS S3 Storage Implementation Plan

**Goal:** Chuyển toàn bộ file thuộc phạm vi SOES từ Supabase Storage, MinIO và local evidence sang AWS S3, bảo toàn dữ liệu, quyền truy cập và khả năng đọc lại file cũ.

**Architecture:** Một lớp lưu trữ S3 dùng chung cho các module trong modular monolith. Dùng bucket riêng tư cho tài liệu/tệp đính kèm và bằng chứng; giữ API phân quyền hiện có. Bộ đọc nguồn cũ chỉ tồn tại trong thời gian chuyển đổi, không dùng làm đích ghi lâu dài.

**Tech Stack:** Node.js/TypeScript, AWS SDK for JavaScript v3, PostgreSQL/Prisma hiện có, React. Không thêm bảng, không đổi AI model/prompt/RAG hoặc thuật toán camera.

**Branch:** `feature/unify-s3-storage`, tạo từ develop tại thời điểm lập kế hoạch.

**Status:** Implemented with data limitations (2026-11-30). Runtime đã chuyển sang S3, migration enum đã áp dụng và 833 file nguồn hiện có đã copy/xác minh SHA-256. Còn 12 tài liệu LOCAL và 24 tham chiếu attachment không tìm thấy file nguồn; không đánh dấu các tham chiếu này đã khôi phục. Chi tiết vận hành và kiểm chứng tại [S3 storage](../deployment/s3-storage.md).

## Thông tin đầu vào

- AWS region của S3 và tên hai bucket, hoặc xác nhận bucket chưa được tạo.
- Backend hiện chạy local/Docker hay trên dịch vụ nào khi deploy. Từ đó chọn AWS profile cho local hoặc IAM role cho runtime.
- Profile dành riêng cho S3 đã cấu hình trên máy, hoặc role dành cho S3. Không gửi secret access key, session token hay file .env qua chat/Git.
- Chuyển toàn bộ dữ liệu cũ hay chỉ một phạm vi đã xác định. Mặc định kế hoạch giữ và chuyển toàn bộ; không xóa nguồn cũ tự động.
- Thời hạn lưu bằng chứng, ngày kết thúc phúc khảo và chính sách lưu tài liệu. Chưa cấu hình auto-delete khi chưa có quyết định.
- Origin của web/mobile nếu dùng browser upload hoặc download trực tiếp bằng presigned URL. Luồng qua backend không cần mở CORS bucket cho mọi origin.
- Ước lượng số file/dung lượng để chọn kích thước đợt chuyển, kiểm soát chi phí và khoảng bảo trì.

## 1. Xác minh phạm vi và chuẩn bị AWS

1. Kiểm kê có mục tiêu các callsite của `src/services/storage.service.ts`, `src/lib/minio.ts`, `src/lib/supabase.ts` và các trường storagePath/objectName/publicUrl/provider. Không đọc/in secrets.
2. Bao gồm tài liệu lớp học, tài liệu nguồn AI, tệp đính kèm bài đăng, hình ảnh câu hỏi, logo/tài nguyên hệ thống, ảnh bằng chứng tự động/thủ công và file local liên quan. Nếu có file khuôn mặt thuộc các kho này, kiểm kê riêng; không thay đổi thuật toán hoặc quy trình Rekognition/liveness.
3. Kiểm kê URL Supabase/MinIO nhúng trong nội dung rich text, mobile và snapshot bất biến. Không sửa hàng loạt snapshot đề thi đã ký, mã hóa hoặc neo blockchain chỉ để đổi URL; phải thiết kế đường đọc tương thích và kiểm chứng tính toàn vẹn trước cutover.
4. Cấu hình hai bucket private; bật Block Public Access, Bucket owner enforced, mã hóa mặc định. Versioning/lifecycle theo chính sách được chọn; không đặt expiration tùy tiện cho bằng chứng còn phúc khảo.
5. IAM chỉ cần ListBucket trên bucket cần dùng, GetObject/PutObject/DeleteObject trên prefix cần dùng. Quyền quản trị bucket không cấp cho ứng dụng. Chỉ thêm quyền multipart/version khi implementation thực sự sử dụng.
6. Cấu hình S3 riêng: `AWS_S3_REGION`, `AWS_S3_FILES_BUCKET`, `AWS_S3_EVIDENCE_BUCKET`, `AWS_S3_PROFILE` nếu dùng local profile riêng. Không đổi AWS region hoặc credential của Rekognition một cách ngầm định. Không đưa credentials vào frontend/mobile.

**Gate:** HeadBucket, upload/download một file kiểm thử có checksum khớp; truy cập ẩn danh bị chặn. Chỉ chạy thao tác AWS sau khi bucket và quyền đã được chuẩn bị/cho phép.

## 2. Lớp lưu trữ và metadata

**Files:** `be/soes-be/src/config/index.ts`, `src/services/storage.service.ts`, `src/lib/s3.ts` (mới nếu cần), `package.json`/lockfile, `.env.example`, `prisma/schema.prisma` và migration thêm enum.

1. Thêm S3 client duy nhất, tái sử dụng kết nối; credential provider lấy từ profile/role đã chọn. Không tạo framework nhiều provider không cần thiết.
2. Giữ chữ ký các hàm upload/download/list/delete khi có thể. Map logical bucket hiện có sang prefix rõ ràng trong S3; không giả định tên bucket Supabase cũng là bucket S3.
3. ListObjectsV2 phải duyệt đủ continuation token; xóa nhiều file theo batch có giới hạn, kiểm tra lỗi từng object. Upload giữ Content-Type, filename, SHA-256 và giới hạn kích thước hiện tại.
4. Tài liệu đi qua API có quyền; bằng chứng dùng stream qua API hiện tại hoặc URL có hạn sau khi xác minh quyền. Database lưu bucket/key/provider/checksum khi các trường hiện có hỗ trợ, không lưu URL ký sẵn làm định danh lâu dài.
5. Thêm giá trị `S3` vào `FileStorageProvider`; không giả danh MINIO để né migration. Không thêm bảng. Giữ các giá trị cũ trong giai đoạn chuyển đổi. Trình bày migration cụ thể và chờ phê duyệt trước khi áp dụng database.
6. Viết test trước cho phân trang danh sách, mapping key, lỗi storage, tính riêng tư và lỗi cấu hình. Dùng mock cho unit test; smoke AWS chỉ dùng prefix kiểm thử.

## 3. Chuyển tài liệu, file câu hỏi và tài nguyên hệ thống

**Files:** Các callsite `storage.service.ts` trong modules teacher-courses, student-course-detail, teacher-questions, ai-question-generation, ai-agents, admin-system-settings; `ai-agents/repositories/student-material.repository.ts` và `ai-question-generation/repositories/ai-question-generation.repository.ts`.

1. Thay provider/filter ghi cứng SUPABASE bằng metadata đúng và truy xuất qua lớp chung; không làm tài liệu cũ biến mất khỏi danh sách.
2. Kiểm tra upload, tải, xóa, danh sách tài liệu AI từng upload và attachments trên web/mobile. Giữ checksum/cache identity để không vô hiệu hóa toàn bộ cache AI không cần thiết.
3. Các assets hiện dùng publicUrl phải có giải pháp URL ổn định: API riêng chỉ phục vụ loại asset được phép công khai hoặc đường đọc có xác thực. Không biến tài liệu/bằng chứng thành public vì logo cần hiển thị.
4. Kiểm thử đường dẫn ảnh nhúng rich text và tương thích file cũ trước khi bỏ Supabase SDK khỏi dependency tree.

## 4. Chuyển bằng chứng giám sát

**Files:** `student-take-exam/services/violation-report.service.ts`, `violation-events.ts`, `student-take-exam.service.ts`, `repositories/attempt-violation.repository.ts`; `teacher-exams/services/teacher-exam-grading.service.ts`, repository/controller liên quan; `admin-monitoring/admin-monitoring.service.ts`; `src/lib/minio.ts`; frontend `src/api/evidence.ts`, `EvidenceImageModal.tsx` nếu contract thực tế đòi hỏi.

1. Ghi mới vào S3 với object key giữ định danh attempt/violation; chỉ gắn evidence thành công sau khi object được ghi thành công. Có retry/idempotency để không tạo minh chứng trùng khi mất mạng.
2. Giữ nguyên thời điểm phát hiện/chụp, confidence, vùng quét, tần suất MediaPipe/YOLO và xác minh khuôn mặt.
3. Tái sử dụng hàng đợi bằng chứng trên client khi offline; lỗi S3 không được đánh dấu upload thành công hoặc âm thầm lưu LOCAL như đích chính.
4. Giữ kiểm tra quyền giáo viên/ca thi và student release policy. Không truyền AWS credentials tới browser; không bỏ auth ảnh để sửa lỗi hiển thị.
5. Test ảnh qua API/blob và URL ký sẵn, token hết hạn, người khác ca thi bị từ chối, reconnect/retry, ảnh cũ LOCAL/MINIO và cleanup bộ nhớ.

## 5. Chuyển dữ liệu cũ có thể tiếp tục sau gián đoạn

**Files:** `be/soes-be/scripts/migrate-storage-to-s3.ts` (mới), manifest ngoài Git trong outputs; không thêm bảng migration dữ liệu.

1. Backup metadata database và lập manifest file nguồn: record ID, provider, bucket/key, kích thước, checksum và trạng thái. Manifest có thể chứa thông tin nội bộ, không commit.
2. Dry-run trước: chỉ thống kê, phát hiện object thiếu, URL nhúng và xung đột key. Không sửa DB hoặc xóa nguồn.
3. Copy theo batch nhỏ có giới hạn concurrency, retry/backoff và checkpoint. Tạo checksum thực nếu nguồn chưa có; không coi S3 ETag luôn là SHA-256/MD5.
4. Xác minh size và SHA-256 file đích rồi mới cập nhật metadata tương ứng có điều kiện; chạy lại không tạo trùng hoặc trỏ tới file copy dở.
5. Chọn khoảng bảo trì hoặc cơ chế đồng bộ phần phát sinh trong lúc copy. Không cutover khi dữ liệu đang thay đổi mà chưa có bước đối soát cuối.
6. So sánh số record/object, file thiếu và checksum; kiểm tra luồng đọc thật với mẫu tài liệu/bằng chứng. Dữ liệu nguồn không có file phải ghi rõ, không tự tạo ảnh thay thế.
7. Chỉ loại bỏ bộ đọc nguồn cũ khi mọi tham chiếu cần thiết đã dùng được S3; không xóa bucket/data nguồn nếu chưa có phê duyệt riêng.

## 6. Kiểm chứng, cutover và dọn dẹp

1. Backend: `npm run build`; unit test storage/migration/authorization/evidence. Frontend: `npm run build`, lint các file sửa và Playwright regression liên quan. AI Agent chỉ regression luồng đọc tài liệu, không đổi prompt/model.
2. Functional smoke trên S3 kiểm thử: upload/download/delete, MIME, checksum, presigned expiry và quyền. Không dùng ca thi đang hoạt động để load test.
3. Kiểm tra đầy đủ giảng viên tải tài liệu/sinh câu hỏi, sinh viên đọc/hỏi trợ lý/luyện tập, ảnh câu hỏi/logo và giám sát-xem ảnh. Đo upload/download latency và network requests; không hứa S3 làm Judge/LLM nhanh hơn.
4. Cutover chỉ khi không còn file thiếu chưa xử lý, test qua và migration metadata đã được cho phép. Không có URL storage credentials trong log, source, build artifacts hay DB.
5. Bỏ MinIO container/config và Supabase Storage code/dependencies chỉ sau kiểm chứng mọi consumer; kiểm tra Supabase có được dùng cho việc khác trước khi gỡ client. Không xóa dữ liệu hoặc volume cũ tự động.
6. Commit theo mốc: lớp S3 + metadata; tài liệu/assets; evidence; công cụ migration + regression + hướng dẫn vận hành. Không commit .env, manifests, outputs, research hoặc docs/erd chưa được yêu cầu.

## Rollback và tiêu chí hoàn tất

- Trước cutover: nguồn cũ còn nguyên, có thể quay về reader cũ. Sau khi có file ghi mới trên S3, rollback phải giữ đường đọc S3 hoặc copy ngược/đối soát phần ghi mới; không chỉ checkout code cũ rồi mất truy cập file mới.
- Manifest lưu mapping metadata trước/sau để hoàn tác có điều kiện; không reset toàn bộ database hoặc ghi đè thay đổi người dùng.
- Hoàn tất khi mọi file trong phạm vi chỉ ghi/đọc S3 ở trạng thái cuối; toàn bộ dữ liệu cũ cần giữ đã xác minh; quyền truy cập và luồng AI/camera không hồi quy; có cấu hình deploy, số đo thực, hướng rollback và chính sách retention rõ ràng.
- Nếu ảnh nhúng trong snapshot bất biến buộc phải thay API contract/định danh hoặc dữ liệu ký, trình bày phương án trước khi thực hiện. Không đánh dấu xong nếu vẫn phụ thuộc storage cũ mà chưa nêu giới hạn.

## Tài liệu tham chiếu

- AWS credential providers: https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/setting-credentials-node.html
- S3 Block Public Access: https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html
- Presigned URLs: https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html
- S3 pricing: https://aws.amazon.com/s3/pricing/
