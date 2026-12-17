# Báo cáo Tiến độ & Kế hoạch Chỉnh sửa Lần tới — BlastForge Arena

Tài liệu này tổng hợp những phần **đã hoàn thành** (tách kiến trúc TypeScript + Python FastAPI để tối ưu hiệu năng) và những phần **chưa làm / cần nâng cấp** ở các lần tiếp theo.

---

## 1. Những gì ĐÃ làm được

### A. Tối ưu kiến trúc TypeScript (Node.js) ↔ Python (FastAPI)
* **Giữ nguyên ở TypeScript (Real-time I/O & Physics nhẹ):**
  * Vòng lặp game 20Hz (`AuthoritativeGameEngine` trong [gameEngine.ts](backend/src/game/gameEngine.ts)), xử lý va chạm, đặt bom, lan tia nổ.
  * Quản lý phòng chơi & phát snapshot 15Hz qua WebSocket ([roomManager.ts](backend/src/game/roomManager.ts)).
  * Auth, Shop, Economy, Progression CRUD.
* **Chuyển / Tách sang Python FastAPI (CPU-bound & Batch Intelligence):**
  * **Pool bản đồ kiểm định đồ thị:** Backend sử dụng `takeValidatedGrid()` & `warmValidatedMapPool()` trong [intelligenceClient.ts](backend/src/services/intelligenceClient.ts) để lấy sẵn bản đồ đối xứng đã qua kiểm tra BFS từ `POST /maps/generate` với độ trễ `O(1)` khi vào trận (có fallback về `generateArenaGrid()` nếu AI service offline).
  * **Anti-Cheat & Heatmap hậu trận (Non-blocking):** `gameEngine.ts` ghi nhận telemetry nhẹ mỗi 0.5s và sự kiện đặt bom/nhặt item; khi kết thúc trận (`finishMatch`), `roomManager.ts` gửi bất đồng bộ sang `POST /analytics/anti-cheat` và `POST /analytics/heatmap` mà không làm giật WebSocket.
  * **Admin Intelligence Proxy ([adminRoutes.ts](backend/src/routes/adminRoutes.ts)):** Đã mở các endpoint `/api/admin/intelligence/:matchId`, `/api/admin/simulate`, `/api/admin/matchmaking/balance`, `/api/admin/matchmaking/recommend` gọi thẳng sang FastAPI.

### B. Mở rộng `ai-service` (Python FastAPI v2.0.0)
* **ML / RL Bot (`/ai/ml/decide`, `/ai/ml/model-info`):** Hỗ trợ `onnxruntime`, `torch`, và `builtin_mlp` 2 lớp kết hợp safety mask.
* **Analytics & Anti-Cheat (`/analytics/anti-cheat`, `/analytics/heatmap`):** Phát hiện `speed_hack`, `teleport`, `illegal_bomb_count`, `wall_clip` và tạo ma trận heatmap chuẩn hóa.
* **Headless Simulation (`/simulation/run`):** Mô phỏng hàng loạt trận AI vs AI không UI và đề xuất cân bằng thông số.
* **Matchmaking MMR/Elo & Gợi ý (`/matchmaking/rate`, `/matchmaking/balance`, `/matchmaking/recommend`).**
* **Procedural Map & Graph Validation (`/maps/generate`, `/maps/validate`).**

### C. Đồ họa 3D Item & Tài liệu
* Thiết kế lại toàn bộ **10 mô hình 3D riêng biệt** gợi chức năng trực tiếp trong [proceduralProps.ts](frontend/src/three/proceduralProps.ts) + hiệu ứng hào quang trong [ArenaCanvas3D.tsx](frontend/src/three/ArenaCanvas3D.tsx).
* Xuất tài liệu chi tiết công dụng 10 item tại [ITEMS.md](ITEMS.md).
* Xử lý sạch lỗi Pyrefly (`__init__.py`, `pyrefly.toml`, absolute imports, `importlib`).

### D. Kiểm thử hiện tại
* `ai-service`: `pytest -v` — **9/9 tests passed**.
* `backend`: `npm run build` (`tsc`) & `npm test` (`vitest`) — **3/3 tests passed**.
* `frontend`: `npm run build` (`tsc && vite build`) — **build thành công**.

---

## 2. Những gì CHƯA làm được (Cần chỉnh sửa ở lần tới)

1. **Huấn luyện & nạp model RL thực tế (`.onnx` / `.pt`):**
   * Hiện tại `ml_policy.py` đang chạy `builtin_mlp` với trọng số khởi tạo thủ công. Cần viết script training (PPO/DQN) tận dụng `simulation_service.py` để train và xuất file `.onnx` gán vào `BLASTFORGE_RL_MODEL_PATH`.
2. **Tích hợp AI trong trận sang `/ai/ml/decide`:**
   * Hiện `gameEngine.ts` vẫn gọi `/decide-batch` (heuristic). Lần tới có thể thêm tùy chọn để bot `hard` dùng `/ai/ml/decide` hoặc mở rộng `/decide-batch` hỗ trợ chọn policy.
3. **Lưu trữ bền vững (DB) cho MMR & Báo cáo Anti-Cheat:**
   * `matchIntelligenceStore` hiện lưu trên RAM (giới hạn 100 trận gần nhất). Cần lưu xuống PostgreSQL/Redis và tự động đẩy vi phạm mức `high` vào `memStore.reports` để moderator xử lý.
   * Cần nối `POST /matchmaking/rate` vào `finishMatch` để cập nhật cột MMR thực tế của người chơi khi chơi chế độ ranked.
4. **Giao diện Frontend cho các tính năng mới:**
   * `AdminPage.tsx` chưa có UI trực quan hóa Heatmap trận đấu, bảng cảnh báo Anti-Cheat và nút chạy Simulation cân bằng game.
   * `ArenaView.tsx` / `ProgressionPage.tsx` chưa hiển thị hạng MMR và gợi ý trang bị/lối chơi từ `/matchmaking/recommend`.
5. **Bổ sung Integration Test cho `intelligenceClient.ts`:**
   * Cần viết thêm test mock/integration kiểm tra luồng `takeValidatedGrid`, `submitMatchIntelligence` và các route mới trong `adminRoutes.ts`.
