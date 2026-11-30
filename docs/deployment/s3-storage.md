# SOES — AWS S3 storage

## Cấu hình runtime

Backend dùng AWS SDK credential provider chain hiện có; không đưa khóa AWS vào web/mobile. `.env` local đã được điền các giá trị bên dưới và không được commit.

```dotenv
AWS_S3_REGION=ap-northeast-1
AWS_S3_FILES_BUCKET=soes-learning-assets
AWS_S3_EVIDENCE_BUCKET=soes-proctoring-evidence
PUBLIC_API_URL=http://localhost:3000
```

Khi deploy, đổi `PUBLIC_API_URL` thành origin HTTPS của backend. Web/mobile vẫn cấu hình API base URL riêng cho môi trường đó. Không thay `AWS_FACE_REGION` hoặc cấu hình Rekognition.

Hai bucket giữ Block Public Access, ACL disabled, SSE-S3 và versioning. IAM policy tại [soes-s3-policy.json](soes-s3-policy.json) bao gồm quyền liệt kê/xóa phiên bản cần thiết. Policy này là policy storage riêng; không thay các policy Rekognition khác.

## Phân loại và quyền truy cập

| Bucket | Prefix | Nội dung |
| --- | --- | --- |
| soes-learning-assets | course-materials/ | Tài liệu lớp học |
| soes-learning-assets | post-attachments/ | Tệp đính kèm bài đăng |
| soes-learning-assets | ai-source-files/ | Tài liệu nguồn sinh câu hỏi |
| soes-learning-assets | question-images/ | Ảnh câu hỏi |
| soes-learning-assets | system-assets/ | Logo hệ thống |
| soes-proctoring-evidence | exam-schedules/… | Bằng chứng mới theo ca thi/lượt thi/vi phạm |

File evidence cũ giữ object key khi chuyển kho. Tên object mới có UUID để tránh trùng; tên hiển thị và tên tải xuống giữ tên file gốc, kể cả tiếng Việt. Object có Content-Type, Content-Disposition và checksum SHA-256.

Upload tài liệu lớp và attachment mới dùng `course-offerings/<mã lớp học phần>/...` (mã được encode thành một path segment). Folder/file cũ theo ID được giữ nguyên; đọc/xóa dùng storagePath đã lưu, không suy ngược từ mã lớp hiện tại. Đổi mã lớp sau này chỉ ảnh hưởng vị trí upload mới.

Tài liệu, attachments và evidence tiếp tục qua API kiểm tra quyền hiện có. URL S3 ký sẵn có hạn 300 giây; URL object ẩn danh bị chặn. Trong AWS Console, dùng thao tác **Open** với tài khoản đủ quyền; đường Object URL thông thường không cấp quyền truy cập.

Chỉ ảnh PNG/JPEG/WebP/GIF thuộc question-images và system-assets được phục vụ qua `/api/storage/assets/...` để giữ hành vi hiển thị ảnh công khai trước đây. Endpoint này không phục vụ tài liệu, SVG hoặc evidence. Web/mobile đổi URL ảnh Supabase cũ sang `/api/storage/legacy-assets/...`, nhưng backend chỉ đọc S3; không sửa snapshot đề thi đã ký/mã hóa/neo blockchain.

## Upload và xóa

Client S3 dùng chung, kết nối keep-alive, tối đa 16 socket và 3 lần thử SDK. Evidence dùng conditional PUT; retry cùng nội dung được chấp nhận, nội dung khác không ghi đè bằng chứng. Lỗi upload trả về lỗi để hàng đợi evidence hiện có có thể thử lại; không âm thầm ghi LOCAL.

Xóa file sẽ liệt kê và xóa **mọi version và delete marker của đúng key**, tối đa 4 key đồng thời, mỗi batch tối đa 1.000 phiên bản. Không xóa key khác cùng prefix. Đây là xóa vĩnh viễn trong bucket có versioning; không thể khôi phục bằng việc gỡ delete marker. Lỗi quyền hoặc lỗi từng object không được báo thành công.

Xóa tài liệu/attachment/logo phải hoàn tất bước S3 trước khi xóa metadata tương ứng. S3 và PostgreSQL không có transaction chung: nếu DB lỗi sau khi S3 đã xóa, metadata có thể còn tồn tại trong khi file đã mất. Không thêm bảng/outbox hoặc tuyên bố tính nguyên tử xuyên hai hệ thống.

## Kết quả chuyển dữ liệu ngày 2026-11-30

- Đã áp dụng migration `20261130080000_add_s3_storage_provider`: chỉ thêm enum `S3`, không thêm bảng.
- Copy và kiểm chứng SHA-256 cho **833 file**: 33 từ Supabase, 800 từ MinIO.
- Cập nhật có điều kiện **7 Material** và **800 ViolationEvidence** sang S3. Tổng số record không đổi: 19 Material, 25 PostAttachment, 800 ViolationEvidence.
- **12 Material LOCAL không tìm thấy file trên máy và 24 attachment không có file nguồn tương ứng**. Giữ metadata để đối soát, không tạo file thay thế. Cần khôi phục bản gốc trước khi các tham chiếu này đọc được.
- Backup database trước chuyển: `%LOCALAPPDATA%\SOES\MigrationBackups\soes_db_refactor-before-s3-20261130.dump` (1.916.332 byte).
- Manifest riêng trong `outputs/s3-migration/`: inventory, verified JSONL, metadata trước/sau và danh sách nguồn thiếu. Không commit vì có định danh/đường dẫn dữ liệu nội bộ.
- Không xóa dữ liệu Supabase/MinIO hoặc Docker volume cũ. MinIO nằm trong Compose profile `storage-migration`; runtime không cần container này.

### Chạy công cụ chuyển đổi khi cần

Chạy từ `be/soes-be`, với dev dependencies, cấu hình nguồn cũ và database đúng môi trường. Dừng ghi file trong thời gian đối soát; backup trước khi apply.

```powershell
npx ts-node scripts/migrate-storage-to-s3.ts
npx ts-node scripts/migrate-storage-to-s3.ts --apply
```

Lệnh đầu chỉ inventory, không cập nhật DB. `--apply` copy theo 2 file đồng thời, xác minh bytes/checksum rồi mới cập nhật metadata. Checkpoint cho phép tiếp tục sau gián đoạn; đích khác checksum bị từ chối ghi đè. Exit code 2 nghĩa là còn tham chiếu thiếu file nguồn; exit code 1 là lỗi thực thi. Không chạy apply lại chỉ để xem trạng thái vì nó vẫn cần truy cập nguồn cũ.

## Kiểm chứng

- Backend build và typecheck riêng công cụ migration: đạt. Bổ sung lib `ES2022.Error` cho kiểu `Error.cause` đang dùng với Node hiện tại, không đổi mã xác minh khuôn mặt.
- 12 kiểm thử backend tập trung: tên file/namespace, pagination, private assets, upload evidence idempotent, xóa đúng phiên bản, lỗi quyền/lỗi từng object và thứ tự S3–metadata khi xóa attachment.
- Frontend build, lint các file sửa: đạt. 6 browser regression tests cho URL ảnh storage và ảnh evidence: đạt.
- Mobile typecheck và lint các file sửa: đạt. Chưa kiểm thử trên điện thoại thật.
- Smoke S3 thực: upload/download khớp bytes và SHA-256, giữ tên tiếng Việt, signed URL HTTP 200, URL ẩn danh HTTP 403. Trên mỗi bucket, tạo file kiểm thử 2 phiên bản rồi xóa: còn 0 phiên bản/delete marker, HEAD không tìm thấy.

Không có benchmark tải hoặc số liệu chứng minh giảm latency toàn hệ thống trong lần chuyển kho này. Không thay prompt, model, thuật toán RAG, nhận diện camera hoặc điều kiện xác định vi phạm. Chưa chạy toàn bộ luồng thi với người dùng thật; không coi kiểm thử storage là kiểm chứng toàn hệ thống AI.

## Rollback

Giữ backup và manifest ngoài Git. Có thể dùng metadata-before để hoàn tác từng record có điều kiện sau khi đối chiếu provider/key hiện tại; không restore toàn DB lên dữ liệu đang thay đổi. Giữ enum S3 khi rollback code để tránh ảnh hưởng record đã ghi mới. Trước khi dùng reader cũ, phải copy ngược/đối soát file phát sinh sau chuyển; checkout code cũ đơn thuần không đủ.

Chưa đặt lifecycle tự động xóa evidence vì chưa có chính sách retention/phúc khảo. Sau khi khôi phục 12 tài liệu và 24 attachment còn thiếu, đối soát lại trước khi quyết định ngừng giữ nguồn/backup cũ.

## Hạn lưu file upload riêng cho AI

File dưới `ai-source-files/teachers/<teacher>/subjects/<subject>/ai-source-files/<file>` được lưu 30 ngày, tính theo LastModified của object trên S3. Dùng lại file để sinh câu hỏi không gia hạn tuổi file. Với file chuyển kho, mốc này là ngày copy vào S3.

Backend dọn khi khởi động và mỗi giờ; file hết hạn được xóa vĩnh viễn mọi version/delete marker bằng lớp xóa S3 chung. Danh sách gần đây cũng kiểm tra tuổi object để không hiển thị lại file cũ chỉ vì có lịch sử sinh câu hỏi mới. Không thêm thông báo trên giao diện.

Các lượt sinh dùng nguồn upload giữ lease theo file trên Redis trong toàn bộ quá trình xử lý; cho phép nhiều lượt đọc đồng thời. Tác vụ dọn chỉ nhận lease xóa nếu không còn lượt đọc còn hạn. File đang dùng được bỏ qua đến lượt dọn tiếp theo. Lease có TTL và được gia hạn mỗi phút, tránh giữ file vĩnh viễn khi process chết. Redis lỗi thì không xóa; lỗi S3 được ghi log và thử lại ở lượt sau.

Không xóa AIGenerationHistory, tên nguồn lịch sử, câu hỏi đã chấp nhận, tài liệu lớp học, ảnh câu hỏi hoặc evidence. File tạm đã upload nhưng chưa từng sinh câu hỏi vẫn nằm trong phạm vi dọn. Không thêm bảng hoặc migration. Backend cần khởi động lại để bật job mới.

Kiểm chứng: backend build đạt; 10 test retention/storage đạt. Kiểm tra Lua với Redis thật và S3 giả lập xác nhận hai lượt đọc đồng thời đều được bảo vệ, chỉ xóa sau khi cả hai kết thúc. Chạy dọn với S3 thật ngày 2026-11-30 trả về `deleted=0, skipped=0` vì chưa có file nguồn quá hạn. Muốn rollback chính sách, gỡ lời gọi start/stop job và wrapper retention rồi build/deploy; file đã xóa vĩnh viễn không thể khôi phục từ versioning.

### Xóa thủ công

Nút thùng rác ở mỗi file trong “File đã tải lên gần đây” có hộp xác nhận xóa vĩnh viễn. Có ở trang sinh câu hỏi và modal sinh câu hỏi trong đề thi. Chỉ bỏ file/lựa chọn khỏi state sau khi API xóa thành công; lỗi giữ nguyên file để người dùng thử lại.

`DELETE /api/teacher/ai-question-generation/uploaded-files` nhận `{ subjectId, storagePath }`, yêu cầu xác thực giảng viên, quyền với môn học và prefix chính xác của giảng viên/môn đó. Dùng cùng lease xóa và cơ chế xóa mọi version S3 của job retention. File đang dùng trả 409, không xóa lịch sử/câu hỏi. Xóa file đã mất có tính idempotent.

Kiểm chứng bổ sung: build backend/frontend đạt; 5 test retention/version deletion và browser test xác nhận Hủy, lỗi 409, xóa thành công và dọn lựa chọn đạt. Lỗi lint `react-hooks/set-state-in-effect` trong `AIPdfGeneratorModal.tsx` được xử lý ngày 2026-12-01 bằng cách đặt key theo môn học/loại đề và khởi tạo state đúng lúc mount; không reset state đồng bộ trong effect. Lệnh `npx eslint . --max-warnings 0` đạt. Browser regression xác nhận chuyển môn không giữ file/lựa chọn cũ và không gọi API khi chưa có môn học.
