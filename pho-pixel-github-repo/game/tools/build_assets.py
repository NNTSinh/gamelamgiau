#!/usr/bin/env python3
"""Regenerate every game asset in ../assets from the original artwork in ../assets/source.
Usage: python3 tools/build_assets.py [out_dir]     (default: assets/)   Needs: pillow numpy scipy
All pixel coordinates below are hand-measured on the SOURCE images (see docs/HANDOFF.md, 'Asset pipeline')."""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'assets', 'source'); OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'assets')
os.makedirs(OUT, exist_ok=True)
save = lambda im, n, **k: im.save(os.path.join(OUT, n), **k)
rgb = lambda n: np.array(Image.open(os.path.join(SRC, n)).convert('RGB')).astype(int)

# ---- 1. Player sprite sheet: 4 cols (walk frames) x 4 rows (down,left,right,up); cell 32x58 --------------
im = Image.open(os.path.join(SRC, 'player_collage.png')).convert('RGBA')
cx, ry = [676, 744, 811, 879], [15, 82, 150, 218]
sheet = Image.new('RGBA', (128, 232), (0, 0, 0, 0))
for r, y in enumerate(ry):
    for c, x in enumerate(cx):
        a = np.array(im.crop((x - 1, y, x + 31, y + 58))); a[a[:, :, :3].min(2) > 225, 3] = 0   # white bg -> transparent
        sheet.paste(Image.fromarray(a), (c * 32, r * 58))
save(sheet, 'player_sheet.png', optimize=True)

# ---- 2. Street background: remove bus/bikes/people so they can move as sprites ---------------------------
o = rgb('street_scene.png'); c = o.copy()
ROAD, DASH = np.array([128, 129, 134]), np.array([222, 215, 196])
regs = {'bike1': (192, 405, 278, 484), 'bike2': (695, 388, 775, 468), 'bike3': (955, 456, 1040, 538), 'bus': (322, 406, 662, 580)}
def dashes(x0, x1):
    for x in range(x0, x1):
        if (x - 7) % 40 < 26: c[496:501, x] = DASH           # lane dashes: period 40px, 26px long
for k, (x0, y0, x1, y1) in regs.items():
    c[max(y0, 410):y1, x0:x1] = ROAD
    if y0 < 410: c[y0:410, x0:x1] = o[y0:410, x0 - 100:x1 - 100]
    dashes(x0, x1)
def sprite(box, base, thr, name, crop=True, post=None):
    x0, y0, x1, y1 = box; sub = o[y0:y1, x0:x1]
    d = np.abs(sub - base[y0:y1, x0:x1]).sum(2) > thr
    if post: d = post(d, sub)
    a = np.zeros(sub.shape[:2] + (4,), 'uint8'); a[:, :, :3] = sub; a[:, :, 3] = d * 255
    s = Image.fromarray(a); s = s.crop(s.getbbox()) if crop else s; save(s, name, optimize=True)
for k in ('bike1', 'bike2', 'bike3'): sprite(regs[k], c, 24, k + '.png')   # sprites diffed against the cleaned road
# The diff against the cleaned road also grabs the road markings/curbs that sat behind the bikes in the source art (pale bars, drain comb).
# Wipe them with hand-measured sprite-local rects ('all' = everything, 'cream' = only the pale marking colours), then drop specks/whiskers.
BIKE_CLEAN = {
    'bike1': [('all', 0, 9, 5, 32), ('cream', 9, 31, 5, 14), ('all', 60, 86, 5, 14)],
    'bike2': [('all', 0, 31, 0, 20), ('all', 0, 29, 21, 34), ('cream', 29, 34, 21, 34), ('cream', 54, 62, 22, 34),
              ('all', 62, 80, 0, 42), ('cream', 62, 80, 42, 52), ('all', 74, 80, 38, 52), ('all', 31, 62, 0, 3)],
    'bike3': [('cream', 0, 31, 36, 47), ('all', 0, 8, 36, 48), ('all', 59, 86, 35, 46), ('cream', 59, 86, 46, 50)],
}
def clean_bike(name, rects):
    pth = os.path.join(OUT, name + '.png'); a = np.array(Image.open(pth).convert('RGBA'))
    r_, g_, b_ = [a[..., i].astype(int) for i in range(3)]
    cream = (r_ > 130) & (r_ - b_ > 6) & (np.abs(r_ - g_) < 40) & (np.max([r_, g_, b_], 0) - np.min([r_, g_, b_], 0) < 70)
    for mode, x0, x1, y0, y1 in rects:
        sel = np.zeros(a.shape[:2], bool); sel[y0:y1, x0:x1] = True
        a[..., 3][sel & (True if mode == 'all' else cream)] = 0
    m = a[..., 3] > 20; lab, n = ndi.label(m, structure=np.ones((3, 3))); sz = ndi.sum(m, lab, range(1, n + 1))
    a[..., 3][~np.isin(lab, [i + 1 for i, z in enumerate(sz) if z >= 25])] = 0
    for _ in range(2):
        m = a[..., 3] > 20; nb = ndi.convolve(m.astype(int), np.ones((3, 3), int), mode='constant') - m; a[..., 3][m & (nb < 3)] = 0
    im = Image.fromarray(a); save(im.crop(im.getbbox()), name + '.png', optimize=True)
for k, rc in BIKE_CLEAN.items(): clean_bike(k, rc)
sub = o[410:580, 298:326]; c[410:580, 298:326][sub[:, :, 2] > sub[:, :, 0] + 50] = ROAD   # leftover bus sliver by the pole
dashes(298, 326)
for x0, x1 in [(192, 278), (695, 775), (955, 1040), (298, 662)]:      # restore curb lines from clean columns
    for x in range(x0, x1):
        sx = 820 + ((x - x0) % 260); c[410:424, x] = o[410:424, sx]
        if x0 == 298: c[574:590, x] = o[574:590, sx]
cl2 = c.copy()
def bus_post(d, sub): d[150:, 236:340] = False; return d                    # keep the 2 bus-stop pedestrians out of the bus
sprite(regs['bus'], cl2, 24, 'bus.png', crop=False, post=bus_post)
for x in range(298, 662): sx = 965 + ((x - 298) % 110); c[574:590, x] = o[574:590, sx]
def inpaint(b, shifts):                                                       # copy tiles from a 40px-periodic neighbour
    x0, y0, x1, y1 = b; M = np.zeros(c.shape[:2], bool); m = 4
    M[y0 - m:y0, x0 - m:x1 + m] = 1; M[y1:y1 + m, x0 - m:x1 + m] = 1; M[y0:y1, x0 - m:x0] = 1; M[y0:y1, x1:x1 + m] = 1
    best = min(((np.abs(c[M] - np.roll(c, -s, axis=1)[M]).mean(), s) for s in shifts if x0 + s >= 0 and x1 + s <= 1200))
    s = best[1]; c[y0:y1, x0:x1] = c[y0:y1, x0 + s:x1 + s]
inpaint((563, 552, 656, 640), [-120, -160, -200])                              # bus-stop pair
for y in range(150, 238): c[y, 538:636] = np.median(np.concatenate([c[y, 524:536], c[y, 640:676]]), axis=0)  # alley floor is flat grey
inpaint((540, 238, 582, 274), [80, 120]); inpaint((582, 283, 620, 366), [-120, -80, 80, 120]); inpaint((832, 302, 880, 386), [-240, -200, -160, -120, -80])
save(Image.fromarray(c.astype('uint8')).quantize(256, dither=Image.Dither.NONE), 'street_bg.png', optimize=True)

# ---- 3. Street NPC sprites cut from the original scene (diff vs the inpainted background) -------------------
people = {'A': (588, 150, 632, 236), 'B': (540, 190, 582, 272), 'C': (582, 283, 620, 366), 'D': (832, 302, 880, 386), 'E': (563, 552, 608, 636), 'F': (611, 550, 656, 634)}
for k, (x0, y0, x1, y1) in people.items():
    sub = o[y0:y1, x0:x1]; d = np.abs(sub - c[y0:y1, x0:x1]).sum(2) > 70
    if k in 'EF':
        bus = (sub[:, :, 2] > sub[:, :, 0] + 40) | (sub.sum(2) < 120); bus[(np.arange(y1 - y0) + y0) > 600, :] = False; d &= ~bus; d[:8, :] = False
    grey = (np.abs(sub[:, :, 0] - sub[:, :, 1]) < 22) & (np.abs(sub[:, :, 1] - sub[:, :, 2]) < 22) & (sub.sum(2) > 300) & (sub.sum(2) < 520)
    d &= ~(grey & (np.arange(y1 - y0)[:, None] > (y1 - y0) - 22))              # drop the cast shadow
    lab, n = ndi.label(d, structure=np.ones((3, 3)))
    if n > 1: d = lab == (1 + int(np.argmax(ndi.sum(d, lab, range(1, n + 1)))))
    d = ndi.binary_closing(d, iterations=1)
    a = np.zeros(sub.shape[:2] + (4,), 'uint8'); a[:, :, :3] = sub; a[:, :, 3] = d * 255
    s = Image.fromarray(a); s = s.crop(s.getbbox()); a = np.array(s); r, g, b = [a[:, :, i].astype(int) for i in range(3)]
    if k == 'E': a[:10][~(g[:10] > r[:10] + 10), 3] = 0                              # strip bus bits above the green hat
    if k == 'F': a[:10][~(np.minimum(np.minimum(r, g), b)[:10] > 170), 3] = 0         # strip bus bits above the grey hair
    if k == 'A': a[-5:, :, 3] = 0                                                      # strip leftover shadow
    s = Image.fromarray(a); save(s.crop(s.getbbox()), f'npc_{k}.png', optimize=True)

# ---- 4. Market NPC sheet: 6 characters x 4 dirs (down,left,right,up); cell 100x108, feet at bottom-centre ------
P1, P2 = 'sprites_saigon_life.png', 'sprites_market_vendors.png'
rows = [(P1, [(912, 191, 1064, 474), (1172, 193, 1314, 474), (1421, 193, 1563, 474), (1685, 196, 1883, 473)]),   # street vendor
        (P1, [(918, 516, 1059, 800), (1193, 516, 1301, 800), (1435, 516, 1542, 800), (1696, 516, 1863, 799)]),   # shipper
        (P1, [(918, 842, 1052, 1126), (1162, 847, 1288, 1126), (1448, 847, 1574, 1125), (1693, 847, 1848, 1126)]), # uncle
        (P1, [(918, 1166, 1059, 1453), (1197, 1170, 1315, 1452), (1422, 1170, 1538, 1452), (1692, 1173, 1848, 1452)]), # student
        (P2, [(852, 221, 990, 473), (1157, 223, 1283, 473), (1424, 223, 1550, 473), (1659, 224, 1923, 473)]),   # fish vendor
        (P2, [(858, 562, 983, 807), (1184, 565, 1272, 808), (1437, 565, 1525, 807), (1709, 566, 1913, 807)])]    # clothing vendor
CW, CH, S = 100, 108, 0.36; ns = Image.new('RGBA', (CW * 4, CH * len(rows)), (0, 0, 0, 0)); cache = {}
for r, (p, cells) in enumerate(rows):
    im2 = cache.setdefault(p, rgb(p)); bg = np.median(im2[200:800, 840:1900].reshape(-1, 3), axis=0)
    for ci, (x0, y0, x1, y1) in enumerate(cells):
        s = im2[y0 - 6:y1 + 6, x0 - 6:x1 + 6]; d = ndi.binary_fill_holes(ndi.binary_closing(np.abs(s - bg).sum(2) > 45, iterations=2))
        lab, n = ndi.label(d)
        if n > 1: d = lab == (1 + int(np.argmax(ndi.sum(d, lab, range(1, n + 1)))))
        a = np.zeros(s.shape[:2] + (4,), 'uint8'); a[:, :, :3] = s; a[:, :, 3] = d * 255
        sp = Image.fromarray(a); sp = sp.crop(sp.getbbox()); sp = sp.resize((max(1, round(sp.width * S)), max(1, round(sp.height * S))), Image.LANCZOS)
        ns.alpha_composite(sp, (ci * CW + (CW - sp.width) // 2, r * CH + CH - sp.height))
save(ns, 'npc_sheet.png', optimize=True)

# ---- 5. Market interior (remove the baked-in player) + shop modal background -----------------------------------
mk = Image.open(os.path.join(SRC, 'market_interior.png')).convert('RGB'); box, dx = (638, 424, 710, 552), 72
patch = mk.crop((box[0] + dx, box[1], box[2] + dx, box[3])); m = Image.new('L', patch.size, 0)
ImageDraw.Draw(m).rectangle((6, 6, patch.width - 6, patch.height - 6), fill=255); mk.paste(patch, box[:2], m.filter(ImageFilter.GaussianBlur(4)))
save(mk, 'market_bg.jpg', quality=88)
save(Image.open(os.path.join(SRC, 'shop_ui_ref.png')).convert('RGB'), 'shop_bg.jpg', quality=86)

# ---- 6. Street walkers (12 characters x 8 frames) -> npc_walk.png; cell 105x83, feet at bottom-centre -------
# source: characters_walk.png (transparent bg, 2720x1530). Rows = 12 characters. Cols 0-2 = front walk, col 3 = BACK view,
# cols 4-7 = side walk (faces RIGHT). v1 of the sheet (8 characters, prop poses) is kept as characters_walk_v1.png.
ch_im = np.array(Image.open(os.path.join(SRC, 'characters_walk.png')).convert('RGBA'))
NCH = 12; RP, R0 = 116.4, 177.0
rowB = [(int(R0 + RP * i - RP / 2), int(R0 + RP * i + RP / 2)) for i in range(NCH)]
colC = [515, 756, 997, 1237, 1486, 1729, 1971, 2214]; colB = [(c - 120, c + 120) for c in colC]
CWS, CHS = 146, 116; cw, chh = 105, 83
fr = {}
for r, (y0, y1) in enumerate(rowB):
    for c, (x0, x1) in enumerate(colB):
        sub = ch_im[max(0, y0):y1, x0:x1].copy(); m = sub[:, :, 3] > 20; ys, xs = np.where(m)
        top, hgt = ys.min(), ys.max() - ys.min(); band = m[top + int(hgt * .20):top + int(hgt * .60)]       # torso band
        fr[(r, c)] = (sub, xs.min(), xs.max(), ys.max(), np.where(band)[1].mean())                           # torso centre x
walk = Image.new('RGBA', (cw * 8, chh * NCH), (0, 0, 0, 0))
for r in range(NCH):
    base = max(fr[(r, c)][3] for c in range(8))
    for c in range(8):    # every frame is aligned on its own TORSO centre (legs/arms swing, the body does not) -> no sideways jitter
        cell = Image.new('RGBA', (CWS, CHS), (0, 0, 0, 0)); cell.alpha_composite(Image.fromarray(fr[(r, c)][0]), (int(round(CWS / 2 - fr[(r, c)][4])), int(round(CHS - 2 - base))))
        walk.alpha_composite(cell.resize((cw, chh), Image.LANCZOS), (c * cw, r * chh))
# The per-row crops above straddle neighbouring characters (feet of row r-1 land on top of row r's head, row r's own feet fall into
# row r+1's cell). The 12 characters themselves are separated by empty rows, so cut them out by those gaps and re-lay them on a clean grid:
# 105x90 cells, one whole character per cell, feet 2px above the cell bottom (game.js: NWH=90, NWTOP = dest_top per row).
_a = np.array(walk)[:, :, 3] > 20; _rows = _a.any(1); bands = []; _s = None
for _y, _v in enumerate(_rows):
    if _v and _s is None: _s = _y
    if not _v and _s is not None: bands.append((_s, _y - 1)); _s = None
if _s is not None: bands.append((_s, len(_rows) - 1))
assert len(bands) == NCH, bands
CELLH = 90; packed = Image.new('RGBA', (cw * 8, CELLH * NCH), (0, 0, 0, 0)); NWTOP = []
for r, (y0, y1) in enumerate(bands):
    NWTOP.append((CELLH - 2) - (y1 - y0)); packed.alpha_composite(walk.crop((0, y0, cw * 8, y1 + 1)), (0, r * CELLH + NWTOP[-1]))
print('NWTOP =', NWTOP)
save(packed, 'npc_walk.png', optimize=True)

# ---- 7. Street vehicles cut from vehicles.png (flat grey bg 112,109,115; flat shadow 88,78,81 -> soft black shadow) -------
vimg = rgb('vehicles.png'); BGC, SHC = np.array([112, 109, 115]), np.array([88, 78, 81])
def veh(box, name, scale, flipped=False):
    x0, y0, x1, y1 = box; sub = vimg[y0 - 3:y1 + 3, x0 - 3:x1 + 3]
    seg = SHC - BGC; t = ((sub - BGC) @ seg) / (seg @ seg); dist = np.abs(sub - (BGC + np.clip(t, 0, 1)[:, :, None] * seg)).sum(2)
    cand = dist <= 9; lab, n = ndi.label(cand, structure=np.ones((3, 3), int))
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bgm = np.isin(lab, list(edge))
    alpha = np.where(bgm, np.clip(t, 0, 1) * 0.30 * 255, 255).astype('uint8'); alpha[bgm & (t < 0.12)] = 0
    rgba = np.zeros(sub.shape[:2] + (4,), 'uint8'); rgba[:, :, :3] = np.where(bgm[:, :, None], 0, sub); rgba[:, :, 3] = alpha
    lab2, n2 = ndi.label(alpha == 255, structure=np.ones((3, 3), int))
    if n2 > 1:
        keep = 1 + int(np.argmax(ndi.sum(alpha == 255, lab2, range(1, n2 + 1)))); far = (lab2 != keep) & (alpha == 255); rgba[far, 3] = 0
    s = Image.fromarray(rgba); s = s.crop(s.getbbox()); s = s.resize((round(s.width * scale), round(s.height * scale)), Image.LANCZOS)
    save(s, name + '.png', optimize=True)
    if flipped: save(s.transpose(Image.FLIP_LEFT_RIGHT), name + '_r.png', optimize=True)     # right-moving copy (only for sprites without text)
# all source art faces LEFT. text sprites (bus 61, Thanh Quy coach) are never mirrored.
veh((129, 285, 382, 431), 'veh_car', 0.62, True)
veh((120, 547, 382, 716), 'veh_truck_blue', 0.68, True)
veh((577, 538, 854, 715), 'veh_truck_dragon', 0.66, True)
veh((533, 234, 882, 431), 'veh_bus61', 0.85)
veh((405, 802, 882, 1031), 'veh_coach', 0.72)
veh((120, 908, 262, 992), 'prop_guixe', 0.62)

print('assets written to', os.path.abspath(OUT))

# ---- 8. Road-tree canopies as foreground cut-outs (game.js TREES): traffic must pass BEHIND them -------------------
_bg = np.array(Image.open(os.path.join(OUT, 'street_bg.png')).convert('RGB')).astype(int); _r, _g, _b = _bg[..., 0], _bg[..., 1], _bg[..., 2]
_gr = (_g > _r + 8) & (_g > _b + 8); _gr[:430] = False; _gr[606:] = False
_lab, _n = ndi.label(ndi.binary_closing(_gr, np.ones((3, 3))), structure=np.ones((3, 3)))
_sz = ndi.sum(_gr, _lab, range(1, _n + 1)); _keep = [i + 1 for i in np.argsort(-_sz)[:2]]      # the two big canopies
_m = ndi.binary_fill_holes(ndi.binary_closing(np.isin(_lab, _keep) & _gr, np.ones((3, 3))))
_m |= ndi.binary_dilation(_m, np.ones((3, 3))) & ~_m & (_g > _r + 2); _m[606:] = False       # +1px anti-aliased rim
_full = Image.fromarray(np.dstack([_bg.astype('uint8'), (_m * 255).astype('uint8')]), 'RGBA')
for _nm, (_x0, _x1) in {'tree_l': (40, 200), 'tree_m': (795, 950)}.items(): save(_full.crop((_x0, 455, _x1, 610)), _nm + '.png', optimize=True)

# ---- 9. Street furniture as foreground cut-outs (game.js POLES): the two utility poles and the BUS sign must hide passing traffic --------
# The left pole in the generated background was damaged by the lane-dash/bus-sliver repair above, so it is rebuilt from the intact right
# pole (same model): wipe the old one with clean 40px-periodic road columns, paste the right pole's sprite there. pole.png = right pole
# (road part, y 446-566), sign_bus.png = BUS sign head + shaft down to the curb. game.js draws them again over the vehicles.
def make_poles(OUT):
    bg = np.array(Image.open(os.path.join(OUT, 'street_bg.png')).convert('RGB')).astype(int)
    ROAD, DASH = np.array([128, 129, 134]), np.array([222, 215, 196])
    # --- right pole (clean original) -> sprite
    x0, x1, y0, y1 = 1150, 1200, 440, 567
    sub = bg[y0:y1, x0:x1]
    diff = np.abs(sub - ROAD).sum(2) > 28
    diff &= ~(np.abs(sub - DASH).sum(2) < 14)
    # keep the road part only: below the curb (y>=574) only the pole column survives
    yy, xx = np.mgrid[y0:y1, x0:x1]
    diff &= ~((yy >= 484) & ((xx < 1168) | (xx > 1190)))
    cream = (sub[..., 0] > 190) & (sub[..., 1] > 180) & (sub[..., 2] > 150) & (sub[..., 0] - sub[..., 2] > 10)
    diff &= ~(cream & (yy >= 484) & ((xx < 1171) | (xx > 1186)))
    diff &= ~(xx < 1156)                                  # cabinet to the left
    lab, n = ndi.label(ndi.binary_closing(diff, np.ones((3, 3))), structure=np.ones((3, 3)))
    cx = 1177 - x0; cy = 520 - y0
    m = lab == lab[cy, cx]
    m = ndi.binary_fill_holes(m)
    ys, xs = np.where(m); bx0, bx1, by0, by1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    rgba = np.dstack([sub.astype('uint8'), (m * 255).astype('uint8')])
    spr = Image.fromarray(rgba, 'RGBA').crop((bx0, by0, bx1, by1))
    pole_x, pole_y = x0 + bx0, y0 + by0
    spr.save(os.path.join(OUT, 'pole.png'), optimize=True)
    # body centre at y=520 (for aligning the copy on the left)
    row = m[520 - y0]; cxr = x0 + np.where(row)[0].mean()
    print('pole sprite', spr.size, 'at', pole_x, pole_y, 'body centre', cxr)
    # --- left pole: wipe the glitched one (copy clean road/curb/sidewalk columns, 40px-periodic so lane dashes keep phase)
    new = bg.copy()
    new[410:600, 284:332] = bg[410:600, 644:692]
    lcx = 301.0; dx = int(round(lcx - cxr))
    pa = np.array(spr); mm = pa[..., 3] > 0
    ys, xs = np.where(mm)
    new[pole_y + ys, pole_x + xs + dx] = pa[ys, xs, :3]
    new[567:600, 1168 + dx:1191 + dx] = bg[567:600, 1168:1191]       # pole foot where it crosses the curb
    Image.fromarray(new.astype('uint8')).save(os.path.join(OUT, 'street_bg.png'), optimize=True)
    # --- BUS sign: head rect + pole down to the curb
    sx0, sx1, sy0, sy1 = 682, 720, 498, 578
    sb = bg[sy0:sy1, sx0:sx1]
    d2 = np.abs(sb - ROAD).sum(2) > 28
    d2 &= ~(np.abs(sb - DASH).sum(2) < 14)
    yy, xx = np.mgrid[sy0:sy1, sx0:sx1]
    d2 &= ~((yy > 548) & ((xx < 696) | (xx > 705)))
    d2 &= ~((yy < 504) & (sb[..., 0] > 190))
    d2 &= np.abs(sb - ROAD).sum(2) > 40
    lab, n = ndi.label(ndi.binary_closing(d2, np.ones((3, 3))), structure=np.ones((3, 3)))
    m2 = ndi.binary_fill_holes(lab == lab[520 - sy0, 700 - sx0])
    ys, xs = np.where(m2)
    sp2 = Image.fromarray(np.dstack([sb.astype('uint8'), (m2 * 255).astype('uint8')]), 'RGBA').crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    sp2.save(os.path.join(OUT, 'sign_bus.png'), optimize=True)
    print('sign', sp2.size, 'at', sx0 + xs.min(), sy0 + ys.min())
    return (pole_x, pole_y, dx)

make_poles(OUT)

