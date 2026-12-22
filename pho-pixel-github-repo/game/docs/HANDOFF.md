# HANDOFF – Pixel Tycoon: Phố Pixel

Tài liệu cho AI/dev tiếp quản. Ngôn ngữ UI của game: **tiếng Việt**. Mọi định danh code: tiếng Anh/không dấu.

## 0. Tóm tắt trạng thái
Prototype chơi được (single-player, không lưu game). Đã làm theo GDD (`docs/Pixel_Tycoon_Game_Concept.xlsx`, sheet *Concept*):
`Săn hàng giá rẻ → Định giá & bán → Tích lũy vốn → Mở shop(nhượng quyền) → … `

| Phần Core Loop | Trạng thái |
|---|---|
| Săn hàng giá rẻ (nhặt đồ phố, quầy chợ có deal 🔥, hàng hiếm ⭐, mặc cả, năng lượng) | ✅ xong |
| Định giá & bán (xác suất khách mua theo % giá, cầu theo thành phố) | ✅ xong |
| Tích lũy vốn + mục tiêu khởi nghiệp (3 quest) | ✅ sơ khai |
| Mở shop: **nhượng quyền** 3 quầy + 3 kế hoạch kinh doanh, thu nhập mỗi ngày | ✅ sơ khai |
| Nhiều thành phố (HCM, HN, Huế, Đà Nẵng, Đà Lạt), bản đồ, du lịch | ✅ xong (art dùng chung, chỉ đổi biển + màu) |
| Thuê nhân viên, kho, nâng cấp shop, danh tiếng, ngành mới, sự kiện, offline reward, lưu game | ❌ chưa (xem §9) |

## 1. Chạy / build / test
Xem `README.md`. Game là **một script duy nhất** `src/game.js` (~1900 dòng, global state, không module). `index.html` nạp `assets/` bằng đường dẫn tương đối; `build.py` thay chuỗi `'assets/xxx'` trong JS bằng data-URI để ra 1 file (≈2MB, < giới hạn 16MB của artifact).
Sau mỗi thay đổi: `node --check src/game.js && node tests/smoke.js`.

## 2. Kiến trúc
- `scene` ∈ `'street' | 'market' | 'map'`. Modal trong market: `shop` (index quầy hoặc `null`) và `sellOpen` (bool).
- Vòng lặp: **fixed timestep 60 update/s** (`loop`), `update()` → dispatch `updateStreet()/updateMarket()`; `draw()` → `drawStreet()/drawMarket()/drawMap()`.
- Thời gian game: `dayT` đếm frame, `DAYLEN=5400` (=90s thật/ngày). Đồng hồ 06:00→22:00 (`clockS()`). `dayT/DAYLEN>.72` ⇒ ban đêm (chỉ ở street, `nightFx()`). `dayT` đứng yên khi mở shop/sell/map. Hết ngày ⇒ `dayChange()`.
- Entities được **sort theo y chân** rồi vẽ (player, NPC, xe).
- Hệ toạ độ (quan trọng):
  - **Street**: canvas 1200×675 = đúng toạ độ ảnh `street_bg.png`. HUD street vẽ trong `ctx.scale(1.5)` với không gian ảo `HW×HH = 800×450`.
  - **Market + Shop + Sell**: vẽ trong `ctx.scale(K)` với `K=1200/1344`, tức toạ độ = toạ độ ảnh `market_bg.jpg`/`shop_bg.jpg` (1344×756). Click chuột chia `K` để ra toạ độ này.
  - **Map**: toạ độ canvas thô 1200×675.
- Va chạm: street = `solid(x,y)` (mảng `SOL` rect + luật tường `y<236` trừ hẻm cổng chợ x∈(520,680), y>30); market = đa giác đi được `MPOLY` (`inPoly`).
- Vào chợ: bấm vùng cổng (x500-700,y<240) hoặc đi vào hẻm đến y<46.

### Bẫy khi sửa code (đã dính)
1. `reset()` được gọi **lúc load**, trước khi các `const` ở phần market (`SHOPS`, `CITIES`…) được khởi tạo (TDZ). Vì vậy `reset()` chỉ đặt `needDay=1`; việc khởi tạo thế giới (`CITIES[].own/seen`, `newDay()`, `spawnStreet()`) làm trong `update()` khi thấy `needDay`. Đừng tham chiếu `SHOPS/CITIES` trong `reset()`.
2. `function` được hoist, `const/let` thì không: thứ tự khai báo ở đầu file (khối `let cityI,…`) quyết định.
3. `txt()` đổi `textAlign/textBaseline/fillStyle` toàn cục – luôn set lại trước khi `fillText` trực tiếp (xem `hotbar`).
4. Emoji vẽ bằng `fillText` (phụ thuộc font hệ thống).
5. Ảnh cắt từ AI-art có viền mềm: dùng `drawImage` với smoothing bật cho sprite NPC/market, tắt cho nền street.

### Chọn nhân vật & nhân vật chính (mới)
Khi load game `picking=true` → `drawPick()` (màn chọn; `update()` chỉ tăng `t`). `CHARS[]` = danh sách nhân vật chọn được `{row,name,title,desc}` (`row` = hàng trong `npc_walk.png`); hiện có Nam (anh áo vest, row 7) và Lan (chị áo đen, row 6); 2 ô "Sắp ra mắt" để mở rộng (`PK.n`). Chọn xong `chRow`/`pName` dùng cho `heroDraw` (street 1×, chợ 1.25×), `heroFace` (HUD) và chữ tên. Chưa có mặt sau nên đi lên dùng mặt trước. Muốn thêm nhân vật: thêm 1 hàng vào `characters_walk.png`/`build_assets.py` + 1 mục `CHARS`.
Khung hình đi được căn theo **tâm thân người** (không phải bbox) để không bị giật ngang khi chân/tay/đồ cầm vung.

### Giao thông street (mới)
`LANES` (đầu `game.js`): 2 làn. Làn trên (b=497) chạy phải: car/xe tải xanh/xe tải rồng (bản `_r`). Làn dưới (b=577) chạy trái: bus 61, xe khách Thành Quý, xe tải. Hết màn hình ⇒ xe đổi loại ngẫu nhiên và xếp hàng sau xe cuối làn (`VGAP`) nên không chồng nhau. 3 xe máy cũ (`bike1-3`) chạy xen giữa 2 làn. Thêm loại xe: thêm vào `VI` + `pool`. NPC street: `N(k,…)` với `k` = hàng trong `npc_walk.png`; NPC tự dừng ngẫu nhiên và làm pose cầm đồ.

## 3. Trạng thái toàn cục chính
`coins` (₫), `energy` (0..`MAXE=100`), `day`, `dayT`, `cityI` (thành phố hiện tại, mặc định 3 = Đà Nẵng), `bag[]` (xe đẩy: lô `{n,e,c,cost,vsum,cat}` – `cost`=tổng vốn, `vsum`=tổng giá trị cơ bản), `quest{cheap,hag,r1,r2,r3}`, `hearts` (5, mất khi xe tông; hết ⇒ `state='lose'`, Enter/chạm ⇒ `reset()` **mất toàn bộ tiến độ**), `toast/toastT` (thông báo `say()`), `items[]` (đồ nhặt trên phố), `veh[]`, `npcs[]` (street), `mnpcs[]` (market), `sel/qty` (shop), `sSel/sPct` (sell), `mapSel`.
`CITIES[i]`: `{n,s,mk,tint,sign,pos,d,sup{cat},dem{cat},own{shopKey:planIdx},seen{shopKey:day},deals{shopKey:[{m,h,rare}]},noise{cat}}`.
`SHOPS[i]`: `{k,cat,fran?{fee,base},n,title,vendor,row,tint,greet,r:[x0,y0,x1,y1] hotspot,items:[[tên,emoji,giáGốc,mô tả]]}`.
Danh mục `cat`: `sea fash spec veg food junk` (`CATN` = tên hiển thị).

## 4. Công thức kinh tế (chỉnh ở đây để cân bằng)
- **Giá trị cơ sở** `base = giáGốc × (rare ? 2.5 : 1)`; `val = round(base/500)*500` (giá thị trường chuẩn, chưa nhân cầu).
- **Deal hằng ngày/thành phố** (`newDay`): mỗi món `m∈[0.8,1.25]`; 2 món ngẫu nhiên/quầy là **rẻ** `m∈[0.45,0.70]`; 8% là **hiếm** (`rare`, `m∈[0.4,0.7]`).
- **Giá chào** `ask = round(base × m × sup[cat] × (1−disc)/500)*500`, tối thiểu 500; `disc` = giảm giá của kế hoạch nhượng quyền nếu bạn sở hữu quầy.
- **Nhãn rẻ**: `ask ≤ 0.7×val` (🔥, tính vào quest `cheap`).
- **Mặc cả** (H): tốn 5⚡, mỗi món 1 lần/ngày, thành công 55% ⇒ `m×=0.85`.
- **Đi săn**: mở quầy lần đầu mỗi ngày/thành phố tốn 3⚡. Hồi 1⚡/2s; sang ngày hồi đầy.
- **Xe đẩy**: `CAP=20` món. Đồ nhặt phố: miễn phí, `cost=0`, giá trị theo `FINDS`.
- **Bán** (`sellDo`): giá thị trường tại thành phố `lotP = (vsum/c) × dem[cat] × noise[cat]` (`noise∈[0.92,1.08]`/ngày). Người chơi chọn `sPct∈[70,140]` (bước 5). Xác suất mỗi món bán được `1` nếu ≤100%, ngược lại `max(0.05, 1−(sPct−100)/40)`. Giá làm tròn 100.
- **Nhượng quyền** (`franchiseAct`): quầy có `fran`: cloth 150k/base 25k, dalat 180k/30k, food 90k/15k (fish, veg không nhượng quyền). `PLANS`: Đại trà (inc×1, disc 10%), Cao cấp (inc×1.7, disc 5%, 35% ngày ế còn ×0.25), Khuyến mãi (inc×1.25, disc 25%). Thu nhập mỗi ngày cho **mọi** thành phố: `fran.base × plan.inc × dem[cat] × U(0.85,1.15)`.
- **Du lịch** (`travel`): vé `8000+dist×140` (làm tròn 500), năng lượng `4+dist/25`, tốn `dist/1000` ngày. Khởi đầu: 60.000₫, Đà Nẵng.
- **Quest khởi nghiệp** (thưởng 10.000₫ mỗi mục, 1 lần): mua 5 món giá rẻ; mặc cả thành công 2 lần; `profit()≥50.000` (lãi dự kiến của xe đẩy).
- Bảng cung–cầu từng thành phố nằm trong `CITIES` (`sup` = hệ số giá nhập, `dem` = hệ số giá bán). Ý đồ: Đà Nẵng nhập hải sản rẻ → bán HN/HCM; Đà Lạt nhập đặc sản/rau rẻ → bán HCM/HN; Huế ăn uống cầu cao.
> Cân bằng **chưa được test chơi thật**; số liệu là ước lượng.

## 5. Điều khiển
WASD/mũi tên đi · chuột bấm cổng chợ/quầy · `M` bản đồ · `B` bán hàng (trong chợ) · `1-5` mở nhanh quầy · trong quầy: `↑↓` chọn, `←→`/`-+` số lượng, `H` mặc cả, `F` nhượng quyền / đổi kế hoạch, `Enter` mua, `Esc` đóng · trong sell: `↑↓` chọn lô, `←→` giá ±5%, `Enter` bán lô, `A` bán hết · map: `↑↓←→` chọn, `Enter` đi · `Esc` ra phố/đóng. Có d-pad HTML cho mobile (chỉ di chuyển).

## 6. Assets (`assets/`)
| File | Dùng cho | Ghi chú |
|---|---|---|
| `street_bg.png` 1200×675 | nền street | ảnh gốc đã **xoá xe buýt, xe máy, 6 NPC** (inpaint), quantize 256 màu |
| `bus.png` `bike1-3.png` | xe chạy ngang đường | cắt từ ảnh gốc; xe buýt/bike2/bike1 hướng đầu xe: bus→phải, bike1→trái, bike2→trái, bike3→phải (**vx phải khớp hướng**) |
| `npc_A..F.png` | 6 người đi lại ở street | A,B đi dọc (hẻm), C,D,E,F đi ngang; có 3 bản sao đổi màu bằng `ctx.filter hue-rotate` |
| `player_sheet.png` 128×232 | nhân vật chính | lưới 4×4 ô 32×58; hàng = down,left,right,up; cột = khung bước |
| `npc_sheet.png` 400×648 | NPC trong chợ | 6 nhân vật × 4 hướng, ô 100×108, chân sát đáy giữa ô |
| `market_bg.jpg` 1344×756 | nền chợ | đã xoá nhân vật đứng giữa; HUD gốc trong ảnh bị **che** bằng panel vẽ lại (`tlHud`, `questPanel`, `hotbar`, `mkFx`) |
| `shop_bg.jpg` 1344×756 | nền modal quầy | bảng gỗ trong ảnh gốc bị che bởi `drawShop` |
| `npc_walk.png` 840×664 | **NPC đi lại ở street + chợ** | 8 nhân vật (hàng) × 8 khung (cột 0-3 đi chính diện, 4-7 đi ngang quay PHẢI), ô 105×83, chân sát đáy giữa ô. Khung 4 của mỗi nhóm là "pose cầm đồ" (cá, váy, kẹp, ly…) dùng khi NPC dừng lại. Hàng: 0 học sinh, 1 cô bán cá, 2 cô bán quần áo, 3 cô hàng rong, 4 shipper, 5 chú cà phê, 6 chị áo đen, 7 anh áo vest |
| `veh_*.png` | phương tiện ở street | xe nguồn đều **quay đầu sang TRÁI**. `_r` = bản lật cho xe chạy phải (chỉ xe không có chữ: car, truck_blue, truck_dragon). `veh_bus61`, `veh_coach` (có chữ) không lật. Đã scale sẵn về cỡ vẽ (1:1) |
| `prop_guixe.png` | rào "GỬI XE" | vật cản tĩnh (`PROPS` + rect trong `SOL`) |
| `npc_A..F.png`, `bus.png`, `npc_sheet.png` (6 hàng) | **không còn dùng cho NPC đi lại / xe buýt cũ** | `npc_sheet` vẫn dùng cho chân dung chủ quầy; còn lại giữ để tham khảo |
| `source/*.png` | ảnh gốc | cần để tạo lại / thêm nhân vật, map |

### Pipeline & cách mở rộng
`python3 tools/build_assets.py [out_dir]` tái tạo **100% giống** assets hiện tại (đã so sánh từng pixel). Toạ độ cắt đo tay trên ảnh gốc, ghi chú ngay trong script. Muốn thêm thành phố có art riêng: thêm ảnh street/market mới vào `assets/source`, thêm bước trong script, rồi thêm field `bg/mbg` vào `CITIES[i]` và đổi `drawStreet/drawMarket` dùng ảnh theo `cityI` (hiện chỉ đổi `signFx/cityFx/mkFx`).

## 7. Cách thêm nội dung thường gặp
- **Món hàng**: thêm vào `SHOPS[i].items` `[tên, emoji, giáGốc, mô tả]` (UI hiển thị tối đa 6 hàng; list/ô click dựa `282+i*54`).
- **Quầy mới**: thêm object vào `SHOPS` (cần `k,cat,n,title,vendor,row(npc_sheet),tint,greet,r,items`), thêm hotspot hiển thị tự động; phím `1-N` tự mở. `row` chọn chân dung từ `npc_sheet`.
- **Thành phố mới**: thêm vào `CITIES` (đủ `sup/dem` cho mọi `cat`, `pos` trong vùng `LAND`), thêm vào mảng đường nối trong `drawMap`; `cityI` mặc định 3.
- **Kế hoạch nhượng quyền**: thêm vào `PLANS` (`{n,inc,disc,risk,d}`).
- **Loại hàng mới**: thêm `CATN`, và `sup/dem` mọi thành phố.

## 8. Lỗi/hạn chế đã biết
- Người đứng sẵn trong ảnh (chủ quầy, khách ăn trong chợ; người bán bánh mì, chú mũ trắng, chị áo đỏ, bé mũ xanh… ngoài phố) là **ảnh tĩnh**, không đi lại được (đứng đè lên quầy nên không tách được).
- NPC đã có hoạt ảnh chân (`npc_walk.png`), nhưng chỉ có mặt trước + mặt nghiêng: đi lên/xuống đều dùng mặt trước (chưa có mặt sau).
- Chân dung chủ quầy là crop đầu từ `npc_sheet` (không phải portrait riêng).
- Mọi thành phố dùng chung ảnh nền; chỉ đổi biển chợ, màu phủ, tên.
- Không có save/load; thua (`hearts==0`) ⇒ reset toàn bộ. Không có âm thanh.
- Vùng đi được trong chợ (`MPOLY`) là ước lượng thủ công; có thể xuyên nhẹ qua đồ vật.
- Khoảng sơ sài ở bản đồ: tuyến đường nối chỉ là nét đứt minh hoạ.
- `claude:search` meta trong `index.html` dành cho khi publish thành Claude Artifact; cập nhật khi thêm tính năng lớn.

## 9. Roadmap đề xuất (bám GDD – sheet *Progression/Staff & Idle/Events*)
Ưu tiên theo giá trị:
1. **Lưu game** (`localStorage` bọc try/catch: `coins,energy,day,dayT,cityI,bag,CITIES[].own/seen,quest,totalProfit`) + **offline reward** (giới hạn 8–12h, tính từ các quầy nhượng quyền).
2. **Quản lý shop** cho quầy đã nhượng quyền: kho/hàng tồn, nâng cấp cấp độ, doanh thu tách khỏi random; UI panel "Cửa hàng của tôi".
3. **Nhân viên** (GDD): bán hàng (tăng tốc bán), thu mua (giảm giá nhập), quản lý (offline), định giá (lợi nhuận hàng hiếm), marketing, logistics; độ hiếm Common/Rare/Epic/Legendary.
4. **Danh tiếng** (tài nguyên thứ 3) mở ngành/khu vực/VIP; **mốc tiền** 1.000 → 100.000 → 1 triệu → 10 triệu → 1 tỷ (mở quầy → shop → TTTM → chi nhánh quốc tế → tập đoàn).
5. **Ngành mới**: Siêu thị mini, Điện tử & Công nghệ (theo xu hướng), Trang sức/xa xỉ (VIP), Nhà hàng & Café, Đại lý xe & BĐS.
6. **Sự kiện** (1 chính + 1 phụ): Chợ phiên săn hàng hiếm, Đại hội kinh doanh, Đấu giá, Thương mại quốc tế, Lễ hội; điểm sự kiện + reward track.
7. Daily login/quest, bảng xếp hạng, thành tựu; art riêng từng thành phố; âm thanh; hoạt ảnh NPC; tối ưu mobile (nút hành động).
Khi làm, giữ nguyên tắc GDD: Trading + Tycoon là trọng tâm early; Idle là mid/late; không pay-to-win.

## 10. Quy ước
- Tiền hiển thị `fmt(n)+' ₫'` (dấu chấm ngăn cách nghìn). Dấu nháy/ngoặc kiểu typographic trong chữ hiển thị.
- Không thêm thư viện ngoài; giữ 1 file JS (hoặc tách có kiểm soát và cập nhật `build.py`).
- Mọi chuỗi UI tiếng Việt có dấu; test bằng `tests/smoke.js` trước khi giao.
- Khi publish làm Claude Artifact: 1 file HTML < 16MB, CSP chỉ cho script từ cdnjs/jsdelivr; không `fetch` ra ngoài; `localStorage` dùng được nhưng phải try/catch.

## 11. Prompt gợi ý để AI khác làm tiếp
> Bạn đang tiếp quản dự án *Pixel Tycoon – Phố Pixel*. Đọc `README.md`, `docs/HANDOFF.md`, `docs/Pixel_Tycoon_Game_Concept.xlsx`, rồi `src/game.js` (theo các banner `// 1.` … `// 4.`). Chạy `node tests/smoke.js` để chắc môi trường ổn. Nhiệm vụ: <mô tả, ví dụ "làm hệ thống lưu game + offline reward theo §9.1">. Giữ tiếng Việt cho UI, không thêm dependency, giữ `tests/smoke.js` pass (mở rộng nó cho tính năng mới), chạy `python3 build.py` ở cuối và báo lại những gì đã đổi.


## QA bots
`tests/bots/bots.js` + `run_bots.py`: 6 bot (lang thang, thám hiểm, thương nhân, phá sản, fuzz, soak) chạy trên game thật qua Playwright; `python3 tests/bots/run_bots.py` → `tests/bots/result.json`, thoát mã 1 nếu có lỗi mức cao. Báo cáo đợt đầu: `bot-report.md`.

## Điều khiển (đã đổi)
Không còn nút ▲◀▼▶ trên màn hình. PC: phím WASD / mũi tên. Điện thoại/máy tính bảng (pointerType touch/pen): chạm xuống đất để nhân vật tự đi tới (BFS lưới 8px, né vật cản, vòng tròn vàng đánh dấu đích; `tapStart/findPath/tapVec` trong `game.js`). Chuột trên PC chỉ bấm nút, không làm nhân vật đi. Bấm phím sẽ huỷ đường đi chạm. Chạm cổng chợ / nút / sạp hàng vẫn hoạt động như trước; chạm lên các khung HUD thì không di chuyển. Dòng hướng dẫn `#how` dưới game tự đổi theo thiết bị. Bot `tapBot` kiểm tra các luồng này.

## Bộ nhân vật v2 (12 người) & hướng đi
`npc_walk.png` giờ 840×996: 12 hàng × 8 cột — cột 0-2 đi chính diện, **cột 3 mặt sau**, cột 4-7 đi nghiêng (quay phải, lật khi đi trái). Hàng: 0 học sinh, 1 cô bán cá, 2 cô quần áo, 3 hàng rong, 4 shipper, 5 chú cà phê, 6 chị áo đen, 7 anh vest, 8 nữ sinh áo dài, 9 bác xe ôm, 10 cụ bà áo bà ba, 11 chú bộ đội. Mọi nhân vật (hero, NPC phố, NPC chợ) vẽ qua `walkerDraw(row,x,y,dir,tick,moving,k)`: xuống = mặt trước, trái/phải = mặt nghiêng, **lên = mặt sau** (lật xen kẽ để giả bước chân). Hàng 8-11 chưa có mặt sau (`HASBACK`) nên đi lên dùng mặt nghiêng; có ảnh mặt sau thì đặt vào cột 3 và bật cờ. Bản v1 giữ ở `assets/source/characters_walk_v1.png`; không còn pose cầm đồ.
