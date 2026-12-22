# Pixel Tycoon – Phố Pixel (prototype)

Game tycoon/trading pixel-art chạy trên web (HTML5 canvas, 0 dependency). Người chơi **săn hàng giá rẻ → định giá & bán → nhượng quyền shop → đi nhiều thành phố**.

| Việc | Lệnh |
|---|---|
| Chạy dev (không cần build) | `python3 -m http.server 8000` rồi mở `http://localhost:8000/index.html` |
| Build 1 file duy nhất | `python3 build.py` → `dist/pixel-tycoon.html` (đã nhúng css/js/ảnh, mở trực tiếp được) |
| Test nhanh không cần trình duyệt | `node tests/smoke.js` |
| Tạo lại toàn bộ ảnh từ ảnh gốc | `pip install pillow numpy scipy && python3 tools/build_assets.py` |

**AI/dev tiếp theo: đọc `docs/HANDOFF.md` trước** (kiến trúc, công thức kinh tế, toạ độ, lỗi đã biết, roadmap bám theo `docs/Pixel_Tycoon_Game_Concept.xlsx`).

```
index.html            trang dev (nạp src/ + assets/)
src/game.js           toàn bộ logic + render (có banner các phần "// 1." … "// 4.")
src/style.css         giao diện trang
assets/*.png|jpg      ảnh đã xử lý (game dùng; npc_walk + veh_* là bộ nhân vật/phương tiện mới)
assets/source/        ảnh gốc người dùng cung cấp (để tạo lại / thêm map mới)
tools/build_assets.py pipeline tạo assets từ assets/source (đã kiểm chứng tái tạo giống 100%)
tests/smoke.js        smoke test headless (stub canvas)
build.py              gộp thành dist/pixel-tycoon.html
docs/HANDOFF.md       tài liệu bàn giao
docs/Pixel_Tycoon_Game_Concept.xlsx   GDD gốc
```
