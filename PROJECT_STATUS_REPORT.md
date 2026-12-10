# BÁO CÁO ĐỐI CHIẾU DỰ ÁN THEO KỊCH BẢN (MASTER PROJECT SPECIFICATION)

**Tên chính thức của dự án:** **BLASTFORGE ARENA**  
*(Thể loại: Browser-based 3D Multiplayer Bomb-Arena Survival Game)*

Xem chi tiết đối chiếu các hạng mục đã hoàn thành và chưa hoàn thành so với kịch bản gốc trong tài liệu này.

## 1. Tóm tắt định danh
- **Tên dự án:** **BLASTFORGE ARENA**
- **Frontend:** React + TypeScript + Vite + Three.js (100% Procedural 3D)
- **Main Backend:** Node.js + TypeScript + Express + WebSocket (`ws`)
- **AI Service:** Python + FastAPI (A\* Pathfinding, Danger Map, Easy/Normal/Hard)
- **Database & Infra:** PostgreSQL Schema (Modules A–K + Audit Logs), Redis, Docker Compose

## 2. Đã hoàn thành & Kiểm chứng
- **Gameplay & 3D World:** Luật 4–8 người chơi, Solo vs AI & Online Multiplayer, 8 nhân vật 3D procedural, 3 bản đồ (`Green Forest`, `Desert Temple`, `Frozen Castle`), lưới 15×15, bom, phản ứng dây chuyền, 10 Power-Up, Spectator & luật hòa.
- **AI & Backend:** Python AI Service (3/3 `pytest` pass), Node.js Authoritative 25 TPS Engine + 15 Hz WebSocket broadcast (3/3 `vitest` pass), Auth JWT + Refresh Token rotation + RBAC.
- **Economy, Progression & Social:** Tiền tệ kép (`COINS`, `GEMS`), giao dịch nguyên tử + `idempotencyKey`, Shop với 3D preview xoay, Kho đồ & Trang bị, Nhiệm vụ ngày/tuần, Thành tựu, Điểm danh UTC, Battle Pass (Free/Premium), Bạn bè, Bảng xếp hạng, Admin Dashboard + `admin_audit_logs`.
- **PostgreSQL Schema:** Đầy đủ Modules A–K và dữ liệu seed.

## 3. Chưa làm / Làm một phần
- **SQL/Redis Repository Wiring:** Schema & kết nối `pg`/`ioredis` đã có, nhưng các service nghiệp vụ hiện chạy qua `InMemoryStore` (`USE_IN_MEMORY_DB=true`); cần viết lớp truy vấn SQL/Redis cho chế độ `USE_IN_MEMORY_DB=false`.
- **Thanh toán tiền thật:** Schema đã có (`payment_orders`, `payment_webhook_events`), chưa tích hợp cổng thanh toán thật.
- **Client-side Prediction & Rollback:** Hiện đang dùng input-send + nội suy mượt từ snapshot server.
- **UI & Tiện ích phụ:** Chưa có Web Audio API procedural SFX/BGM, chưa có `InstancedMesh`, chưa có UI tạo Bundle/Season trên Admin (mới có API), chưa có nút Invite URL bạn bè vào phòng trực tiếp, phân trang Shop và multi-loadout UI.
