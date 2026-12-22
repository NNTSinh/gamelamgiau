#!/usr/bin/env python3
"""Build the scrolling street world from the 3 reference screenshots (assets/source/world_{left,center,right}.jpg).
Outputs (assets/): street_world.jpg (background), world_fx.png (atlas of foreground cut-outs), world_wires.png (overhead cables),
world_meta.json (placement of every cut-out, in game pixels).  Run: python3 tools/build_world.py"""
import json, os, sys
import cv2, numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'source'); OUT = os.path.join(ROOT, 'assets')
l = cv2.imread(f'{SRC}/world_left.jpg'); c = cv2.imread(f'{SRC}/world_center.jpg'); r = cv2.imread(f'{SRC}/world_right.jpg')
H0, SW = c.shape[:2]                      # 1104 x 2576
OFF = {'l': 0, 'c': 1428, 'r': 1428 + 1342}   # x of each screenshot inside the world (SIFT-registered: scale 1.00, dy 0)
WWS = OFF['r'] + SW                       # 5346 source px wide
Y0 = 280                                  # rows above are covered by the HUD of the screenshots -> cropped away
HS = H0 - Y0                              # 824
S = 675 / HS                              # source px -> game px
GW, GH = round(WWS * S), 675

# ---- 1. stitch (HUD arrows masked out, centre image has priority) ---------------------------------
def mask(left_arrow, right_arrow):
    m = np.zeros((H0, SW), np.uint8)
    if left_arrow: m[500:630, 5:120] = 255
    if right_arrow: m[500:630, 2460:2576] = 255
    return m
imgs = {'l': l, 'c': c, 'r': r}; masks = {'l': mask(0, 1), 'c': mask(1, 1), 'r': mask(1, 0)}
world = np.zeros((H0, WWS, 3), np.uint8); have = np.zeros((H0, WWS), bool)
for k in 'crl':
    o = OFF[k]; ok = masks[k] == 0; sl = (slice(0, H0), slice(o, o + SW)); new = ok & ~have[sl]
    world[sl][new] = imgs[k][new]; have[sl] |= ok
assert have[Y0:].all(), 'unfilled pixels below the crop line'

# ---- 2. the parked scooters baked into the road art would be run over by traffic: paint plain asphalt over them
def clear_road(x0, x1, y0=912, y1=990, px=(1010, 1260)):
    patch = world[y0:y1, px[0]:px[1]]; w = x1 - x0
    world[y0:y1, x0:x1] = np.tile(patch, (1, w // patch.shape[1] + 1, 1))[:, :w]
for base in (0, OFF['c']):
    for a_, b_ in ((525, 640), (796, 925), (949, 992)):      # leave the tree (645-797) and the pole (915-960) untouched
        clear_road(base + a_, base + b_)
# ---- 3. foreground cut-outs (taken from the road strip, drawn again over the traffic) -----------------
rgb = cv2.cvtColor(world, cv2.COLOR_BGR2RGB).astype(int); R_, G_, B_ = rgb[..., 0], rgb[..., 1], rgb[..., 2]
sprites = []   # dicts: name, rgba (source res), x, y (source px), key (source y of the base)
def add(name, mask_, x0, y0, key):
    ys, xs = np.where(mask_)
    if not len(ys): return
    ax0, ax1, ay0, ay1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    rgba = np.dstack([rgb[y0:y0 + mask_.shape[0], x0:x0 + mask_.shape[1]].astype('uint8'), (mask_ * 255).astype('uint8')])[ay0:ay1, ax0:ax1]
    sprites.append(dict(name=name, rgba=rgba, x=x0 + ax0, y=y0 + ay0, key=key))

# 3a. tree canopies = big green blobs in the road strip
gm = (G_ > R_ + 8) & (G_ > B_ + 8); gm[:830] = False; gm[1030:] = False
lab, n = ndi.label(ndi.binary_closing(gm, np.ones((3, 3))), structure=np.ones((3, 3)))
szs = ndi.sum(gm, lab, range(1, n + 1))
for i in [k + 1 for k, z in enumerate(szs) if z > 6000]:
    m = ndi.binary_fill_holes(ndi.binary_closing((lab == i) & gm, np.ones((3, 3))))
    m |= ndi.binary_dilation(m, np.ones((3, 3))) & ~m & (G_ > R_ + 2)
    ys, xs = np.where(m); x0, y0 = xs.min() - 1, ys.min() - 1
    sub = m[y0:ys.max() + 2, x0:xs.max() + 2]
    # cut off the canopy at the curb line: the trunk below belongs to the pavement and is never covered by traffic
    sub = sub.copy(); sub[1008 - y0:] = False
    add('tree', sub, x0, y0, 1040)

# 3b. poles / cabinet / BUS sign: colour difference against the local asphalt
def asphalt_like(box):
    x0, y0, x1, y1 = box; sub = rgb[y0:y1, x0:x1].reshape(-1, 3)
    return np.median(sub, 0)
def cutout(name, cx, box, key, core=16, keep_cream=False, thr=70, body=None):
    x0, y0, x1, y1 = box; sub = rgb[y0:y1, x0:x1]
    road = np.median(sub.reshape(-1, 3), 0)
    d = np.abs(sub - road).sum(2) > thr
    yy, xx = np.mgrid[y0:y1, x0:x1]
    if body: d &= ~((yy >= 880) & (np.abs(xx - cx) > body))     # below the cross-arms only the shaft (+attached boxes) belongs to the pole
    sr, sg, sb = sub[..., 0], sub[..., 1], sub[..., 2]
    cream = (sr > 180) & (sr - sb > 12)
    if not keep_cream: d &= ~(cream & (np.abs(xx - cx) > core))
    d = ndi.binary_closing(d, np.ones((3, 3)))
    lab_, n_ = ndi.label(d, structure=np.ones((3, 3)))
    cy_, cx_ = (y1 - y0) // 2, cx - x0
    if lab_[cy_, cx_] == 0:       # pick the biggest blob near the centre column
        cnt = ndi.sum(d, lab_, range(1, n_ + 1)); m = lab_ == (1 + int(np.argmax(cnt)))
    else: m = lab_ == lab_[cy_, cx_]
    m = ndi.binary_fill_holes(m)
    add(name, m, x0, y0, key)
MOD_POLES = [410, 935, 1976]      # module x of the three utility poles
SIGN = 1406                       # BUS sign shaft
CAB = (1871, 1941)                # utility cabinet next to the 3rd pole
def instances2(mod_x, half):
    """world x of a module column in every screenshot module, only where that module is what the stitched world shows"""
    out = []
    if mod_x + half <= 1428: out.append(mod_x)                                   # left screenshot owns x < 1428
    if 1428 <= OFF['c'] + mod_x - half and OFF['c'] + mod_x + half <= 4004: out.append(OFF['c'] + mod_x)   # centre owns 1428..4004
    if OFF['r'] + mod_x - half >= 4004: out.append(OFF['r'] + mod_x)             # right screenshot owns the rest
    return out
for px, bw in zip(MOD_POLES, (34, 20, 20)):
    for wx in instances2(px, 50):
        cutout('pole', wx, (wx - 55, 790, wx + 55, 1000), 1048, core=18, body=bw)
for wx in instances2(SIGN, 30):
    cutout('sign', wx, (wx - 34, 842, wx + 34, 1000), 1048, core=10, keep_cream=True, thr=60)
for wx in instances2((CAB[0] + CAB[1]) // 2, 45):
    cutout('cabinet', wx, (wx - 45, 940, wx + 45, 1000), 1040, core=50, keep_cream=True, thr=50)

# ---- 4. overhead cables: very dark, non-green pixels of the road band ---------------------------------
lum = (R_ * 299 + G_ * 587 + B_ * 114) // 1000
wire = np.clip((95 - lum) / 45.0, 0, 1) * ((G_ <= R_ + 8) | (lum < 40))
wm = np.zeros_like(lum, float); wm[800:955] = wire[800:955]
wm[(G_ > R_ + 8) & (G_ > B_ + 8)] = 0
wires_rgba = np.dstack([np.full(wm.shape + (3,), 18, np.uint8), (wm * 235).astype('uint8')])[800:955]

# ---- 5. write everything out (scaled to game pixels) ---------------------------------------------------
def rs(rgba, k):
    im = Image.fromarray(rgba, 'RGBA').convert('RGBa')
    w, h = max(1, round(rgba.shape[1] * k)), max(1, round(rgba.shape[0] * k))
    return im.resize((w, h), Image.LANCZOS).convert('RGBA')
bg = Image.fromarray(cv2.cvtColor(world[Y0:], cv2.COLOR_BGR2RGB)).resize((GW, GH), Image.LANCZOS)
bg.save(f'{OUT}/street_world.jpg', quality=88, optimize=True)
wr = rs(wires_rgba, S); wr.save(f'{OUT}/world_wires.png', optimize=True)
# atlas (shelf packing)
items = []
for sp in sprites:
    im = rs(sp['rgba'], S); items.append((sp, im))
ATW = 1024; x = y = rowh = 0; placed = []
for sp, im in sorted(items, key=lambda t: -t[1].height):
    if x + im.width > ATW: x = 0; y += rowh + 2; rowh = 0
    placed.append((sp, im, x, y)); x += im.width + 2; rowh = max(rowh, im.height)
atlas = Image.new('RGBA', (ATW, y + rowh + 2), (0, 0, 0, 0))
meta = []
for sp, im, ax, ay in placed:
    atlas.alpha_composite(im, (ax, ay))
    meta.append(dict(t=sp['name'], sx=ax, sy=ay, w=im.width, h=im.height, x=round(sp['x'] * S, 1), y=round((sp['y'] - Y0) * S, 1), key=round((sp['key'] - Y0) * S, 1)))
atlas.save(f'{OUT}/world_fx.png', optimize=True)
meta.sort(key=lambda m: m['x'])
json.dump(dict(GW=GW, GH=GH, S=S, fx=meta, wy=round(0, 1), wiresY=round((800 - Y0) * S, 1)), open(f'{OUT}/world_meta.json', 'w'))
print('world', GW, GH, 'scale', round(S, 4), '| sprites', len(meta), {t: sum(1 for m in meta if m['t'] == t) for t in {m['t'] for m in meta}})
