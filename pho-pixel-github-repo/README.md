# 🚌 Phố Pixel – Chợ Dè Nẵng

Game pixel-art tycoon: nhặt hàng ngoài phố, vào chợ tìm món rẻ, bán ở thành phố giá cao (Đà Nẵng, Đà Lạt, TP.HCM, Hà Nội, Huế).
Chạy thẳng trên trình duyệt (điện thoại hoặc máy tính), không cần cài đặt.

## ▶ Chơi ngay
Sau khi bật GitHub Pages (xem bên dưới), game có tại:

`https://<tên-github-của-bạn>.github.io/<tên-repo>/`

## Bật GitHub Pages
1. Vào **Settings → Pages**
2. **Source:** `Deploy from a branch` → Branch `main` / thư mục `/ (root)` → **Save**
3. Chờ ~1 phút, link game hiện ở đầu trang Pages.

## Cấu trúc
| Đường dẫn | Nội dung |
|---|---|
| `index.html` | Bản game đã build (1 file duy nhất, đã nhúng ảnh) – đây là file GitHub Pages phục vụ |
| `game/src/` | Mã nguồn (`game.js`, `style.css`) |
| `game/assets/` | Ảnh sprite, nền, ảnh nguồn (`assets/source/`) |
| `game/tools/` | Script dựng asset (`build_assets.py`, `build_world.py`) |
| `game/build.py` | Gộp mã + ảnh thành 1 file HTML |

## Build lại sau khi sửa code
```bash
cd game
pip install pillow numpy scipy opencv-python   # chỉ cần khi dựng lại asset
python3 build.py                               # tạo game/dist/pixel-tycoon.html
cp dist/pixel-tycoon.html ../index.html
```

## Điều khiển
Bấm/chạm để di chuyển (hoặc phím mũi tên / WASD) · bấm vào cổng chợ để vào · `B` bán · `M` bản đồ · bấm ảnh nhân vật góc trái để mở túi đồ · mũi tên ◀ ▶ hai mép để sang khu bên cạnh.
