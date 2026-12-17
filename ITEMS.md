# Tài liệu Hệ thống Item (Power-Up) — BlastForge Arena

Tài liệu này mô tả chi tiết **10 loại item (power-up)** xuất hiện trong đấu trường, hình dáng nhận diện 3D, cơ chế rơi và công dụng chính xác theo logic trong [gameEngine.ts](backend/src/game/gameEngine.ts) và [proceduralProps.ts](frontend/src/three/proceduralProps.ts).

---

## 1. Cơ chế rơi Item

* **Nguồn rơi:** Xuất hiện ngẫu nhiên khi người chơi phá hủy **thùng (crate)** trên bản đồ.
* **Tỉ lệ rơi mặc định:** `35%` (`powerupDropChance ?? 0.35`).
* **Điều kiện đặc biệt:** Item `extra_life` chỉ có thể rơi ra khi phòng đấu bật tùy chọn `extraLifeEnabled`.

---

## 2. Danh sách chi tiết các Item & Công dụng

| Mã Item | Tên gợi nhớ | Hình dáng 3D nhận diện | Công dụng & Thông số chi tiết | Trọng số rơi (`DEFAULT_WEIGHTS`) |
| :--- | :--- | :--- | :--- | :---: |
| `bomb_up` | **Thêm Bom** | Quả bom xanh cobalt bóng kèm dấu **`+`** vàng nổi | Tăng số lượng bom đặt cùng lúc thêm **+1** (tối đa **6** quả). | `20` |
| `fire_up` | **Tăng Lửa** | Ngọn lửa 3D nhiều lớp (đỏ hồng – lõi vàng) + tia lửa | Tăng phạm vi vụ nổ của bom thêm **+1 ô** mỗi hướng (tối đa **8** ô). | `20` |
| `speed_up` | **Tăng Tốc** | Tia sét 3D xanh lá kèm vệt cánh tốc độ | Tăng tốc độ di chuyển thêm **+0.6** (tối đa **7.2**). | `18` |
| `shield` | **Khiên Bảo Vệ** | Chiếc khiên viền kim loại, mặt năng lượng xanh cyan | Tạo khiên bảo vệ trong **10 giây**. Nếu trúng vụ nổ, khiên vỡ để chặn sát thương và cho **1.2 giây** bất tử. | `10` |
| `bomb_kick` | **Đá Bom** | Chiếc giày thể thao cam đang sút quả bom mini | Mở khóa kỹ năng **đá bom** (`hasKick = true`), giúp đẩy quả bom trượt đi trên bản đồ. | `10` |
| `remote_bomb` | **Kích Nổ Từ Xa** | Bộ điều khiển tím có ăng-ten sóng & nút bấm đỏ | Mở khóa kỹ năng **kích nổ bom từ xa** (`hasRemote = true`) theo ý muốn. | `8` |
| `bomb_pass` | **Đi Xuyên Bom** | Quả bom hologram hồng mờ có mũi tên xuyên tâm | Mở khóa kỹ năng **đi xuyên qua bom** (`hasBombPass = true`), không bị kẹt bởi bom đã đặt. | `6` |
| `fire_suit` | **Giáp Chống Lửa** | Áo giáp ngực vàng kim có lõi ngọc đỏ cách nhiệt | Miễn nhiễm hoàn toàn với sát thương từ vụ nổ trong **8 giây**. | `4` |
| `slow` | **Làm Chậm Đối Thủ** | Quả tạ sắt nặng (đế tối) + mũi tên tím hướng xuống | Gây hiệu ứng làm chậm lên **tất cả đối thủ còn sống khác** trong **6 giây** (tốc độ giảm còn **60%** — `0.6x`). | `2` |
| `extra_life` | **Thêm Mạng** | Trái tim 3D đỏ hồng + vòng hào quang xanh ngọc | Cộng thêm **+1 mạng sống** (tối đa **3** mạng). Khi mất 1 mạng sẽ nhận **2.0 giây** bất tử. | `2` |

---

## 3. Phân nhóm chiến thuật nhanh

* **Nâng cấp chỉ số vĩnh viễn (trong trận):** `bomb_up`, `fire_up`, `speed_up`.
* **Kỹ năng đặc biệt (vĩnh viễn trong trận):** `remote_bomb`, `bomb_kick`, `bomb_pass`.
* **Phòng thủ / Sinh tồn:** `shield` (10s, chặn 1 lần nổ), `fire_suit` (8s, miễn nhiễm lửa liên tục), `extra_life` (tối đa 3 mạng).
* **Khống chế đối thủ:** `slow` (làm chậm toàn bộ đối thủ còn sống khác trong 6s).
