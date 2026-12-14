# SOES — Smart Online Examination & Assessment System

> **Khóa luận tốt nghiệp — Khoa Công nghệ Thông tin, Trường Đại học Công nghiệp TP. Hồ Chí Minh (IUH)**  
> **Đề tài:** Xây dựng Hệ thống Thi và Đánh giá Trực tuyến tích hợp Trí tuệ nhân tạo và Giám sát Thời gian thực  
> **Sinh viên thực hiện:** Phan Nguyên Vũ (`22002885`) · Bùi Tấn Phát (`22698401`)  
> **Giảng viên hướng dẫn:** ThS. Bùi Đình Tiến  
> **Công bố khoa học:** *Building an AI Practice Assistant for a Smart Online Examination System* — Hội thảo SSRC lần 2 (FIT.IUH, 09/12/2026)

---

## 1. Giới thiệu dự án

**SOES (Smart Online Examination System)** là nền tảng thi, luyện tập và đánh giá trực tuyến toàn diện (Web + Mobile) dành cho môi trường đại học, giải quyết 4 bài toán trọng tâm:

1. **Vòng đời học vụ & khảo thí khép kín (5 vai trò RBAC):** Sinh viên, Giảng viên, Trưởng bộ môn, Giáo vụ / Đào tạo, Quản trị hệ thống — quản lý từ học phần, ngân hàng câu hỏi, duyệt đề đa cấp, lập lịch thi, làm bài, chấm điểm đến phúc khảo và nhật ký kiểm toán.
2. **AI Agent & RAG bám sát giáo trình:**
   - **Giảng viên:** Sinh câu hỏi tự động (Một/Nhiều đáp án, Đúng/Sai, Lập trình, Hỗn hợp) hoặc bóc tách đề từ tài liệu `PDF / DOCX / TXT`, kiểm duyệt **Human-in-the-Loop** trước khi lưu ngân hàng câu hỏi, và tự động chuẩn hóa `expectedOutput` câu lập trình bằng Judge0.
   - **Sinh viên:** Trợ lý học tập RAG (LangGraph + Google Gemini) hỏi đáp theo tài liệu lớp học và sinh bài luyện trắc nghiệm / lập trình tách biệt với kỳ thi chính thức *(tự động khóa trong thời gian thi thật)*.
3. **Giám sát thi thời gian thực Edge-AI trên trình duyệt (Zero-Install):**
   - **Xác thực danh tính trước khi thi:** AWS Rekognition Face Liveness + Amazon Cognito (chống giả mạo ảnh/video) kèm cơ chế giám thị duyệt thủ công dự phòng.
   - **Phát hiện vi phạm cục bộ trong Web Worker:** MediaPipe Face Landmarker (`NO_FACE`, `MULTIPLE_FACES`, `LOOKING_AWAY`) + mô hình **YOLO11n (ONNX)** tự huấn luyện phát hiện thiết bị cầm tay (`PHONE_DETECTED`), kết hợp **WebRTC P2P** theo yêu cầu và lưu ảnh bằng chứng lên **AWS S3**.
4. **Chấm mã nguồn tự động & Bảo toàn đề thi:**
   - Tích hợp **Monaco Editor** + sandbox **Judge0 CE** chấm tự động `C / C++ / Java / Python`.
   - Mã hóa nội dung câu hỏi trong DB bằng **AES-256-GCM** và neo mã băm **SHA-256** đề thi lên **Blockchain Ethereum Sepolia** (`ExamHashRegistry`) để phát hiện mọi hành vi chỉnh sửa trái phép.

---

## 2. Kiến trúc & Công nghệ sử dụng

| Tầng | Công nghệ chính |
| :--- | :--- |
| **Web SPA** (`fe/soes-fe`) | React 19, TypeScript, Vite 8, Tailwind CSS v4, TanStack Query, Zustand, React Hook Form + Zod, Monaco Editor, TinyMCE, Recharts, Socket.IO Client, WebRTC |
| **Edge-AI trên trình duyệt** | Web Worker, MediaPipe Tasks Vision (`@mediapipe/tasks-vision`), ONNX Runtime Web (`onnxruntime-web`), YOLO11n |
| **Ứng dụng Di động** (`mobile/soes-mobile`) | React Native 0.88, Expo SDK 58, Expo Router, NativeWind, Zustand, Socket.IO Client, WebRTC, Expo Notifications, AWS Face Liveness |
| **Backend Modular Monolith** (`be/soes-be`) | Node.js 20+, Express 5, TypeScript, Prisma ORM 5, Zod 4, JWT (HttpOnly Cookie + Refresh Rotation), Socket.IO + Redis Adapter, Ethers.js v6, AWS SDK v3 |
| **AI Agent Service** (`ai-agent`) | Python 3.12–3.13, FastAPI, Uvicorn, LangChain, LangGraph, Google Gemini (`gemini-3.5-flash-lite`, `gemini-embedding-001`), PyPDF, python-docx |
| **Chấm code & Thực thi cô lập** | Judge0 CE (`cgv2` sandbox) — hỗ trợ C, C++, Java, Python |
| **Cơ sở dữ liệu & Bộ nhớ đệm** | PostgreSQL 16 (ACID), Redis 7 (Session, TTL, Socket.IO Adapter, Judge0 Queue) |
| **Đám mây, Bảo mật & Blockchain** | AWS S3 (2 bucket riêng biệt cho tài liệu & bằng chứng), AWS Rekognition, Amazon Cognito, AES-256-GCM, Ethereum Sepolia (Infura RPC) |
| **Triển khai & CI/CD** | Docker Compose, AWS EC2 (Ubuntu + Caddy HTTPS + Coturn STUN/TURN), Vercel (Frontend), GitHub Actions |

---

## 3. Cấu trúc thư mục dự án

```text
smart-exam-system/
├── be/soes-be/               # Backend Express 5 + Prisma + Socket.IO + Judge0 + Blockchain
├── fe/soes-fe/               # Web Frontend React 19 + Vite + Edge-AI Web Worker (MediaPipe + YOLO11n)
├── ai-agent/                 # Dịch vụ AI Agent Python (FastAPI + LangChain + LangGraph + RAG)
├── mobile/soes-mobile/       # Ứng dụng di động React Native (Expo) cho Sinh viên & Giảng viên
├── deploy/                   # Cấu hình deploy production trên AWS EC2 (Docker Compose, Caddy, Coturn)
├── docs/                     # Tài liệu kỹ thuật, hướng dẫn cài đặt & cấu hình Blockchain/AWS
├── docker-compose.yml        # Hạ tầng chạy local (PostgreSQL, Redis, Judge0 CE)
├── judge0.conf               # Cấu hình Judge0 CE cho môi trường local
└── README.md
```

---

## 4. Yêu cầu môi trường (Local)

- **Node.js** `>= 20.x` và **npm** `>= 10.x`
- **Python** `3.12` hoặc `3.13` (khuyến nghị tạo virtual environment `.venv`)
- **Docker Desktop** (để chạy PostgreSQL 16, Redis 7 và Judge0 CE)
- **Git**

---

## 5. Hướng dẫn cài đặt & chạy dự án Local

### Bước 1: Clone mã nguồn
```bash
git clone https://github.com/NguyenVuuu/smart-exam-system.git
cd smart-exam-system
```

### Bước 2: Khởi chạy hạ tầng bằng Docker (PostgreSQL, Redis, Judge0 CE)
File [docker-compose.yml](docker-compose.yml) ở thư mục gốc sẽ khởi động:
- **PostgreSQL 16:** `localhost:5433` (`user: postgres`, `password: sapassword`, `db: soes_db`)
- **Redis 7:** `localhost:6379`
- **Judge0 CE Server & Workers:** `http://localhost:2358`

```bash
docker compose up -d
```

Kiểm tra các container đã lên đầy đủ:
```bash
docker compose ps
```

---

### Bước 3: Cấu hình & khởi chạy AI Agent (`ai-agent`, cổng `8001`)

1. Tạo file môi trường từ mẫu:
   ```bash
   cd ai-agent
   cp .env.example .env
   ```
2. Điền `GEMINI_API_KEY` và một chuỗi bí mật dùng chung `AI_AGENT_SHARED_SECRET` trong `ai-agent/.env`:
   ```env
   GEMINI_API_KEY=your_gemini_api_key
   AI_AGENT_MODEL=gemini-3.5-flash-lite
   AI_AGENT_EMBEDDING_MODEL=gemini-embedding-001
   AI_AGENT_SHARED_SECRET=soes-local-shared-secret
   AI_AGENT_MAX_CONCURRENT_REQUESTS=4
   ```
3. Tạo virtualenv, cài đặt package và chạy server:
   - **Windows (PowerShell):**
     ```powershell
     python -m venv .venv
     .\.venv\Scripts\Activate.ps1
     pip install -e ".[test]"
     uvicorn soes_agent.main:app --host 127.0.0.1 --port 8001 --reload
     ```
   - **macOS / Linux:**
     ```bash
     python3 -m venv .venv
     source .venv/bin/activate
     pip install -e ".[test]"
     uvicorn soes_agent.main:app --host 127.0.0.1 --port 8001 --reload
     ```

Kiểm tra nhanh: mở `http://127.0.0.1:8001/health` trả về `{"status":"ok"}`.

---

### Bước 4: Cấu hình, Migrate DB & khởi chạy Backend (`be/soes-be`, cổng `3000`)

1. Cài dependencies và tạo file `.env`:
   ```bash
   cd be/soes-be
   npm install
   cp .env.example .env
   ```
2. Cập nhật các biến bắt buộc trong `be/soes-be/.env` cho môi trường local:
   ```env
   NODE_ENV=development
   PORT=3000
   PUBLIC_API_URL=http://localhost:3000
   ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:8081

   # Kết nối Docker PostgreSQL (port 5433) & Redis (port 6379)
   DATABASE_URL=postgresql://postgres:sapassword@localhost:5433/soes_db
   REDIS_URL=redis://localhost:6379

   # JWT Secrets (tự đặt chuỗi ngẫu nhiên dài >= 32 ký tự)
   JWT_ACCESS_SECRET=replace_with_random_access_secret_32_chars
   JWT_REFRESH_SECRET=replace_with_random_refresh_secret_32_chars

   # Mã hóa câu hỏi AES-256-GCM (64 ký tự hex)
   # Tạo nhanh: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   EXAM_ENCRYPTION_KEY=your_64_hex_chars_key_here

   # Kết nối Judge0 local
   JUDGE0_BASE_URL=http://localhost:2358

   # Gemini & AI Agent (AI_AGENT_SHARED_SECRET phải khớp với ai-agent/.env)
   GEMINI_API_KEY=your_gemini_api_key
   GEMINI_MODEL=gemini-3.5-flash-lite
   AI_AGENT_ENABLED=true
   AI_AGENT_URL=http://127.0.0.1:8001
   AI_AGENT_SHARED_SECRET=soes-local-shared-secret

   # Tắt xác thực khuôn mặt AWS nếu chưa cấu hình AWS Rekognition
   FACE_VERIFICATION_ENABLED=false
   ```
   > **Ghi chú:** Các tích hợp nâng cao (**AWS S3**, **AWS Rekognition / Cognito**, **Ethereum Sepolia Blockchain**) là tùy chọn ở local — xem hướng dẫn chi tiết trong thư mục `docs/` nếu bạn cần bật đầy đủ.

3. Sinh Prisma Client, chạy migration và seed dữ liệu mẫu:
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   npx prisma db seed
   ```
4. Chạy Backend ở chế độ phát triển:
   ```bash
   npm run dev
   ```
   Backend chạy tại `http://localhost:3000` (API prefix: `http://localhost:3000/api`).

---

### Bước 5: Cấu hình & khởi chạy Web Frontend (`fe/soes-fe`, cổng `5173`)

1. Cài dependencies và tạo file `.env`:
   ```bash
   cd fe/soes-fe
   npm install
   cp .env.example .env
   ```
2. Đảm bảo `fe/soes-fe/.env` trỏ đúng Backend local:
   ```env
   VITE_API_URL=http://localhost:3000/api
   VITE_FACE_VERIFICATION_BASE_URL=http://localhost:5173
   ```
3. Khởi chạy Vite dev server *(lệnh `predev` tự động đồng bộ tài nguyên MediaPipe & ONNX cho Edge-AI Web Worker)*:
   ```bash
   npm run dev
   ```
   Truy cập ứng dụng Web tại: **http://localhost:5173**

---

### Bước 6: Chạy ứng dụng Di động (Tùy chọn — `mobile/soes-mobile`)

1. Cài dependencies và tạo file `.env`:
   ```bash
   cd mobile/soes-mobile
   npm install
   cp .env.example .env
   ```
2. Chỉnh `EXPO_PUBLIC_API_BASE_URL` trong `mobile/soes-mobile/.env`:
   - Dùng điện thoại thật chung Wi-Fi LAN: `http://<IP_LAN_MAY_TINH>:3000/api`
   - Dùng Android Emulator: `http://10.0.2.2:3000/api`
   - Dùng Web preview: `http://localhost:3000/api`
3. Chạy Expo:
   ```bash
   npm start
   ```

---

## 6. Kiểm thử (Testing)

| Phân hệ | Lệnh chạy test |
| :--- | :--- |
| **Backend Unit Tests** (`be/soes-be`) | `npm test` |
| **Backend Typecheck** (`be/soes-be`) | `npx tsc --noEmit` |
| **AI Agent Tests** (`ai-agent`) | `pytest` |
| **Frontend Edge-AI Vision Tests** (`fe/soes-fe`) | `npm run test:vision` |
| **Frontend Build & Lint** (`fe/soes-fe`) | `npm run build && npm run lint` |

---

## 7. Triển khai Production (AWS EC2 + Vercel)

- **Frontend:** Triển khai trực tiếp từ thư mục `fe/soes-fe` lên **Vercel** (tự động build mỗi khi push lên `master`).
- **Backend, AI Agent, Judge0, PostgreSQL, Redis, Caddy HTTPS & Coturn TURN:** Đóng gói và triển khai qua [deploy/compose.yml](deploy/compose.yml) trên AWS EC2.
  ```bash
  cd ~/smart-exam-system
  git pull
  sudo docker compose --env-file deploy/.env -f deploy/compose.yml up -d --build
  ```

---

## 8. Tài liệu tham khảo bổ sung

- Hướng dẫn cài đặt & sử dụng chi tiết: [docs/HUONG_DAN_CAI_DAT_VA_SU_DUNG_SOES.md](docs/HUONG_DAN_CAI_DAT_VA_SU_DUNG_SOES.md)
- Kho mã nguồn chính thức: https://github.com/NguyenVuuu/smart-exam-system
