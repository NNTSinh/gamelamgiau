'use strict';
// Pixel Tycoon - Pho Pixel. Single-file game logic, no dependencies. See docs/HANDOFF.md
const cv = document.getElementById('c'),
  ctx = cv.getContext('2d');
// ======================================================================
// 1. CORE: constants, assets, input, global state
// ======================================================================
const W = 1200,
  H = 675,
  HW = 800,
  HH = 450,
  TOTAL = 7,
  WW = 4379;
const img = s => {
  const i = new Image();
  i.src = s;
  return i
};
const BG = img('assets/street_world.jpg'),
  FX = img('assets/world_fx.png'),
  WIRES = img('assets/world_wires.png'),
  SH = img('assets/player_sheet.png'),
  B = [img('assets/bike1.png'), img('assets/bike2.png'), img('assets/bike3.png')];
// Walkers: npc_walk.png = 12 characters (rows) x 8 frames; cell 105x90 (one whole character per cell, nothing from the neighbouring rows), feet at bottom-centre.
// Frame 3 / 7 is a 'prop pose' (holding fish, dress, tongs, drink...) used when an NPC pauses.
const NW = img('assets/npc_walk.png'),
  NWC = 105,
  NWH = 90,
  NWTOP = [2, 1, 9, 9, 11, 12, 12, 12, 13, 13, 11, 10], // y of the head top inside each row's cell (feet sit ~2px above the bottom)
  FSEQ = [0, 1, 2, 1],
  HASBACK = [1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0]; // rows of npc_walk.png that have a real back view in col 3
// npc_walk.png: 12 characters (rows) x 8 cols: 0-2 front walk, 3 back view, 4-7 side walk (faces RIGHT).
// rows: 0 student, 1 fish seller, 2 clothes seller, 3 hawker, 4 shipper, 5 coffee uncle, 6 lady in black, 7 man in blazer,
//       8 schoolgirl (ao dai), 9 xe-om driver, 10 old woman, 11 soldier
// dir: 0 down (front), 1 left / 2 right (side, mirrored for left), 3 up (back view; rows without a back view use the side view).
// tick = walk-cycle step counter, moving = false -> standing pose. k = scale. Feet are at (x,y).
function walkerDraw(row, x, y, dir, tick, moving, k) {
  let c, flip = dir === 1,
    bob = 0;
  if (dir === 0) c = moving ? FSEQ[tick & 3] : 1;
  else if (dir === 3 && HASBACK[row]) {
    c = 3;
    if (moving) {
      flip = !!(tick & 1);
      bob = tick & 1 ? -1 : 0
    }
  } else c = 4 + (moving ? tick & 3 : 1);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.translate(Math.round(x), Math.round(y) + bob);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(NW, c * NWC, row * NWH, NWC, NWH, -NWC * k / 2, -NWH * k, NWC * k, NWH * k);
  ctx.restore()
}
// Vehicles: every source sprite faces LEFT. '_r' = mirrored copy for right-moving traffic (only sprites without text have one).
const VI = {
  car: [img('assets/veh_car.png'), img('assets/veh_car_r.png')],
  tb: [img('assets/veh_truck_blue.png'), img('assets/veh_truck_blue_r.png')],
  td: [img('assets/veh_truck_dragon.png'), img('assets/veh_truck_dragon_r.png')],
  bus: [img('assets/veh_bus61.png')],
  coach: [img('assets/veh_coach.png')]
};
// World: street_world.jpg (4379 x 675) stitched from 3 screens (left district | market | right district); the camera follows the hero.
// FXS = foreground cut-outs (utility poles, BUS signs, cabinets, tree canopies) in world_fx.png: drawn in the y-sorted pass (key = base y) so traffic passes BEHIND them.
const FXS = [{"t":"tree","sx":669,"sy":0,"w":129,"h":125,"x":103.2,"y":471.8,"key":622.6},{"t":"pole","sx":0,"sy":0,"w":88,"h":167,"x":291.6,"y":421.9,"key":629.1},{"t":"tree","sx":800,"sy":0,"w":127,"h":125,"x":525.1,"y":471.8,"key":622.6},{"t":"pole","sx":180,"sy":0,"w":88,"h":134,"x":721.7,"y":454.6,"key":629.1},{"t":"tree","sx":0,"sy":169,"w":129,"h":125,"x":1273.0,"y":471.8,"key":622.6},{"t":"pole","sx":90,"sy":0,"w":88,"h":167,"x":1461.4,"y":421.9,"key":629.1},{"t":"tree","sx":540,"sy":0,"w":127,"h":125,"x":1694.9,"y":471.0,"key":622.6},{"t":"pole","sx":270,"sy":0,"w":88,"h":134,"x":1891.5,"y":454.6,"key":629.1},{"t":"sign","sx":664,"sy":169,"w":54,"h":96,"x":2294.5,"y":493.1,"key":629.1},{"t":"tree","sx":532,"sy":169,"w":130,"h":116,"x":2426.4,"y":480.9,"key":622.6},{"t":"cabinet","sx":776,"sy":169,"w":72,"h":40,"x":2695.1,"y":548.8,"key":622.6},{"t":"pole","sx":360,"sy":0,"w":88,"h":134,"x":2744.2,"y":454.6,"key":629.1},{"t":"tree","sx":131,"sy":169,"w":132,"h":117,"x":2923.6,"y":479.2,"key":622.6},{"t":"sign","sx":720,"sy":169,"w":54,"h":96,"x":3393.8,"y":493.1,"key":629.1},{"t":"tree","sx":265,"sy":169,"w":130,"h":116,"x":3525.7,"y":480.0,"key":622.6},{"t":"cabinet","sx":850,"sy":169,"w":72,"h":40,"x":3794.4,"y":548.8,"key":622.6},{"t":"pole","sx":450,"sy":0,"w":88,"h":134,"x":3843.6,"y":454.6,"key":629.1},{"t":"tree","sx":397,"sy":169,"w":133,"h":116,"x":4022.1,"y":480.0,"key":622.6}];
const WIRES_Y = 426.0,
  MKT0 = 1448,
  MKT1 = 3005,
  GATE_X = 2226,
  GATE = [2145, 100, 2308, 250];   // market gate: click rect + walking corridor (world px)
let camX = 0;
// highest walkable y per area (pavement top): market plaza / side districts / right plaza
const topLimit = x => x < MKT0 ? 303 : x < MKT1 ? 256 : x < 3744 ? 303 : x < 4104 ? 229 : 303;
// Traffic lanes: b = y of the wheels' bottom edge, vx = speed (+ right / - left), pool = sprite types respawned at random, n = vehicles in lane, hp = footprint height used for collision.
const LANES = [{
  b: 497,
  vx: 3.4,
  r: 1,
  pool: ['car', 'tb', 'td', 'car'],
  n: 6,
  hp: 56
}, {
  b: 577,
  vx: -2.6,
  r: 0,
  pool: ['bus', 'coach', 'td', 'tb', 'bus', 'coach'],
  n: 6,
  hp: 66
}];
const VGAP = 170;

function laneSprite(L) {
  const k = L.pool[Math.floor(Math.random() * L.pool.length)];
  return VI[k][L.r ? 1 : 0]
}
// Playable characters (row in npc_walk.png). Add a new entry + a row in npc_walk.png to add a character.
const CHARS = [{
  row: 7,
  name: 'NAM',
  title: 'Anh áo vest',
  desc: 'Dân văn phòng chuyển nghề buôn'
}, {
  row: 6,
  name: 'LAN',
  title: 'Chị áo đen',
  desc: 'Nhanh nhẹn, mê săn hàng hiệu'
}];
let picking = true,
  pickI = 0,
  chRow = CHARS[0].row,
  pName = CHARS[0].name;
const keys = {};
addEventListener('keydown', e => {
  if (touchMode) {
    touchMode = false;
    setHow()
  }
  keys[e.key.toLowerCase()] = 1;
  if (e.key.startsWith('Arrow')) e.preventDefault();
  if (picking) {
    pickKey(e.key);
    return
  }
  if (e.key === 'Enter' && state !== 'play') reset()
});
addEventListener('keyup', e => keys[e.key.toLowerCase()] = 0);
// ----------------------------------------------------------------------
// INPUT MODES: PC = keyboard (WASD / arrow keys). Phone/tablet (touch or pen) = tap the ground and the hero walks there.
// A mouse click never moves the hero; it only presses UI buttons.
// ----------------------------------------------------------------------
let touchMode = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
  tapPath = null,
  tapDest = null,
  tapStuck = 0;

function setHow() {
  const el = document.getElementById && document.getElementById('how');
  if (el) el.textContent = touchMode ? '👆 Chạm vào mặt đường / sàn chợ để nhân vật tự đi tới đó. Chạm nút hoặc sạp hàng để dùng.' : '⌨ Di chuyển: phím ↑ ↓ ← → hoặc W A S D.'
}
setHow();

function stopTap() {
  tapJob = tapJob && tapPath ? tapJob : null;
  tapPath = null;
  tapDest = null;
  tapStuck = 0
}
// BFS on a grid (cell size S, area 0..mx x 0..my). Returns waypoints to the free cell closest to (tx,ty), or null.
function findPath(sx, sy, tx, ty, free, S, mx, my) {
  const gw = Math.ceil(mx / S) + 1,
    gh = Math.ceil(my / S) + 1,
    par = new Int32Array(gw * gh).fill(-2),
    q = [],
    cx = Math.min(gw - 1, Math.max(0, Math.round(sx / S))),
    cy = Math.min(gh - 1, Math.max(0, Math.round(sy / S))),
    s0 = cy * gw + cx;
  par[s0] = -1;
  q.push(s0);
  let best = s0,
    bd = Math.hypot(cx * S - tx, cy * S - ty);
  for (let h = 0; h < q.length; h++) {
    const c = q[h],
      x = c % gw,
      y = (c / gw) | 0,
      d = Math.hypot(x * S - tx, y * S - ty);
    if (d < bd) {
      bd = d;
      best = c
    }
    for (const [ax, ay] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ]) {
      const nx = x + ax,
        ny = y + ay;
      if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
      const n = ny * gw + nx;
      if (par[n] !== -2 || !free(nx * S, ny * S)) continue;
      par[n] = c;
      q.push(n)
    }
  }
  if (best === s0) return null;
  const cells = [];
  for (let c = best; c !== -1; c = par[c]) cells.push([(c % gw) * S, ((c / gw) | 0) * S]);
  cells.reverse();
  cells.shift();
  const out = [];
  for (let i = 0; i < cells.length; i++) { // drop collinear points
    const a = out[out.length - 1],
      b = cells[i],
      n = cells[i + 1];
    if (a && n && (b[0] - a[0]) * (n[1] - b[1]) === (b[1] - a[1]) * (n[0] - b[0])) continue;
    out.push(b)
  }
  if (bd < S && free(tx, ty)) out[out.length - 1] = [tx, ty];
  return out
}

// `free` wrapped with a 4px clearance so the hero (which is not exactly on a grid cell) never clips a corner on the way.
const fat = f => (x, y) => f(x, y) && f(x + 4, y) && f(x - 4, y) && f(x, y + 4) && f(x, y - 4);
let tapJob = null;

function tapStart(p, tx, ty, free, S, mx, my) {
  tapJob = {
    tx,
    ty,
    free,
    S,
    mx,
    my,
    retry: 2
  };
  tapGo(findPath(p.x, p.y, tx, ty, fat(free), S, mx, my))
}
// called when the hero stops making progress: re-plan from where he stands a couple of times, then give up
function tapRepath(p) {
  const j = tapJob;
  if (j && j.retry-- > 0) {
    const path = findPath(p.x, p.y, j.tx, j.ty, fat(j.free), j.S, j.mx, j.my);
    if (path && path.length) {
      tapPath = path;
      tapStuck = 0;
      return
    }
  }
  stopTap()
}

function tapGo(path) {
  if (!path || !path.length) return;
  tapPath = path;
  tapDest = path[path.length - 1].slice();
  tapStuck = 0
}
// Unit vector towards the next waypoint of the tap path (advances/clears the path). null = nothing to do.
function tapVec(p) {
  while (tapPath && tapPath.length) {
    const w = tapPath[0],
      ex = w[0] - p.x,
      ey = w[1] - p.y,
      d = Math.hypot(ex, ey);
    if (d < 4) {
      tapPath.shift();
      continue
    }
    return [ex / d, ey / d]
  }
  stopTap();
  return null
}
const faceDir = (dx, dy) => Math.abs(dx) >= Math.abs(dy) ? dx < 0 ? 1 : 2 : dy < 0 ? 3 : 0;

function tapRing(k) {
  if (!tapDest) return;
  const r = (10 + (t % 30) * .5) * k;
  ctx.strokeStyle = 'rgba(255,217,138,.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(tapDest[0], tapDest[1], r, r * .38, 0, 0, 7);
  ctx.stroke()
}
// taps on HUD panels must not move the hero (canvas pixels)
let bagOpen = false; // street bag bar is hidden until the hero portrait (top-left) is clicked
const hudTap = (cx, cy) => cy > 580 && cx > 340 && cx < 870 && (scene !== 'street' || bagOpen) || cx < 345 && cy < 110 || cx > 1040 && cy < 130 || cx > 430 && cx < 770 && cy < 75;
cv.addEventListener('pointerdown', () => {
  if (!picking && state !== 'play') reset()
});
const L = document.createElement('canvas');
L.width = W;
L.height = H;
const lc = L.getContext('2d');
// ======================================================================
// 2. STREET SCENE: collision, reset, update, draw (canvas 1200x675)
// ======================================================================
const SOL = [[291,303,328,344],[338,262,378,315],[445,283,547,340],[565,274,659,344],[500,356,565,400],[750,373,782,397],[785,254,818,307],[791,340,878,397],[975,270,1049,352],[1094,283,1163,354],[1764,369,1797,395],[1551,336,1624,395],[1652,242,1760,299],[1694,307,1756,395],[1797,246,1993,311],[1955,229,2091,315],[2087,254,2132,295],[1805,348,1899,397],[1452,295,1493,328],[2386,229,2493,307],[2512,250,2653,307],[2628,295,2648,397],[2657,373,2685,400],[2694,336,2767,397],[2812,242,2916,303],[2939,295,2980,351],[2546,359,2605,400],[3199,360,3228,397],[3232,279,3297,348],[3396,303,3576,400],[3576,266,3703,336],[3709,283,3740,336],[3793,336,3871,400],[3912,242,4014,305],[4039,205,4081,351],[4305,360,4329,400],[4350,254,4379,295],[127,618,209,675],[1297,618,1379,675],[555,618,631,675],[1724,618,1801,675],[2453,618,2531,675],[3552,618,3630,675],[2952,618,3034,675],[4052,618,4134,675],[324,614,352,639],[1493,614,1522,639],[754,614,782,639],[1923,614,1952,639],[2771,614,2804,639],[3871,614,3903,639],[1144,614,1162,637],[2313,614,2331,637],[3413,614,3431,637],[2703,598,2760,647],[3802,598,3859,647],[2584,602,2666,651],[3683,602,3765,651],[799,594,821,618],[1969,594,1991,618]];
const lamps = [[1778,277],[2669,277],[766,277],[307,277],[2961,277],[4059,277],[2960,277],[336,517],[766,550],[1505,517],[1936,550],[2788,550],[3888,550]];
let cityI = 3,
  mapSel = 3,
  mapRet = 'street',
  sellOpen = false,
  sSel = 0,
  sPct = 100,
  totalProfit = 0,
  day = 1,
  dayT = 0,
  energy = 100,
  needDay = 1,
  bag = [],
  quest = {},
  scene = 'street',
  toast = '',
  toastT = 0,
  shop = null,
  hover = -1,
  MP, mnpcs, P, items, veh, npcs, hearts, got, coins, state, t = 0,
  inv = 0,
  dark = 0;

function solid(x, y) {
  if (y < topLimit(x) && !(x > GATE[0] && x < GATE[2] && y > 131)) return true;
  for (const r of SOL)
    if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return true;
  return false
}

// Nearest free pavement point around (x,y): used after a car hit so the player never respawns inside an obstacle.
function safeSpot(x, y) {
  for (let r = 0; r <= 400; r += 8)
    for (let a = 0; a < 16; a++) {
      const px = x + Math.cos(a * Math.PI / 8) * r,
        py = y + Math.sin(a * Math.PI / 8) * r;
      if (px > 20 && px < WW - 20 && py > 240 && py < H - 8 && !solid(px, py) && (py < 412 || py > 600)) return [px, py]
    }
  return [GATE_X, 640]
}
// No street NPC may share the hero's look (called on reset and when the hero is picked).
function heroSwap() {
  for (const n of npcs)
    if (n.k === chRow) n.k = [6, 7].includes(chRow) ? (chRow === 7 ? 6 : 7) : 4
}

function reset() {
  stopTap();
  camX = Math.max(0, Math.min(WW - W, GATE_X - W / 2));
  P = {
    x: GATE_X,
    y: 330,
    dir: 0,
    s: 0
  };
  hearts = 5;
  got = 0;
  coins = 60000;
  bag = [];
  quest = {
    cheap: 0,
    hag: 0
  };
  scene = 'street';
  shop = null;
  day = 1;
  dayT = 0;
  energy = 100;
  needDay = 1;
  cityI = 3;
  sellOpen = false;
  state = 'play';
  inv = 0;
  dark = 0;
  veh = [];
  LANES.forEach((L, li) => {
    for (let q = 0; q < L.n; q++) {
      const im = laneSprite(L),
        w = im.width || 200,
        h = im.height || 100;
      veh.push({
        im,
        lane: li,
        x: L.vx > 0 ? 120 + q * 730 : 60 + q * 740,
        y: L.b - h,
        vx: L.vx,
        hy: Math.max(0, h - L.hp)
      })
    }
  });
  veh.push({im:B[0],x:200,y:461,vx:-4.8,hy:20},{im:B[1],x:680,y:474,vx:-3.8,hy:20},{im:B[2],x:1160,y:446,vx:3.2,hy:20},{im:B[0],x:1640,y:461,vx:-4.8,hy:20},{im:B[1],x:2120,y:474,vx:-3.8,hy:20},{im:B[2],x:2600,y:446,vx:3.2,hy:20},{im:B[0],x:3080,y:461,vx:-4.8,hy:20},{im:B[1],x:3560,y:474,vx:-3.8,hy:20},{im:B[2],x:4040,y:446,vx:3.2,hy:20});
  const N = (k, x, y, ax, mn, mx, v, hue) => ({
    k,
    x,
    y,
    ax,
    mn,
    mx,
    v,
    dir: Math.random() < .5 ? -1 : 1,
    ph: Math.random() * 6,
    hue: hue || 0,
    pz: 0,
    pt: 120 + Math.random() * 500
  });
  // k = row in npc_walk.png (see walkerDraw)
  npcs = [N(0, GATE_X, 200, 'y', 150, 345, .55), N(8, 1700, 380, 'x', 1500, 2100, .5), N(1, 2300, 340, 'x', 2000, 2500, .7), N(2, 2700, 372, 'x', 2300, 2900, .6), N(9, 2550, 330, 'x', 2350, 2950, .8), N(10, 1700, 350, 'x', 1500, 1900, .45), N(11, 2800, 345, 'x', 2600, 3000, .6), N(4, 1550, 392, 'x', 1460, 1900, .55),
    N(3, 300, 360, 'x', 60, 700, .6), N(5, 900, 352, 'x', 650, 1250, .5), N(2, 1100, 380, 'x', 800, 1400, .55), N(0, 150, 345, 'x', 60, 500, .5),
    N(2, 3300, 350, 'x', 3100, 3700, .6), N(9, 3900, 345, 'x', 3650, 4150, .7), N(1, 4200, 340, 'x', 3980, 4350, .55), N(10, 4050, 372, 'x', 3800, 4300, .5),
    N(3, 480, 640, 'x', 350, 900, .6), N(5, 1500, 640, 'x', 1300, 1900, .5), N(11, 2500, 640, 'x', 2200, 2900, .6), N(4, 3400, 640, 'x', 3100, 3800, .55), N(8, 4000, 645, 'x', 3800, 4300, .5)];
  items = [];
  heroSwap()
}
reset();

function updateStreet() {
  t++;
  dark += ((dayT / DAYLEN > .72 ? 1 : 0) - dark) * .02;
  for (const n of npcs) {
    n[n.ax] += n.dir * n.v;
    if (n[n.ax] < n.mn) {
      n[n.ax] = n.mn;
      n.dir = 1
    }
    if (n[n.ax] > n.mx) {
      n[n.ax] = n.mx;
      n.dir = -1
    }
  }
  if (state !== 'play') return;
  let dx = 0,
    dy = 0;
  if (keys.a || keys.arrowleft) dx = -1;
  if (keys.d || keys.arrowright) dx = 1;
  if (keys.w || keys.arrowup) dy = -1;
  if (keys.s || keys.arrowdown) dy = 1;
  let tapMv = false;
  if (dx || dy) stopTap();
  else if (tapPath) {
    const v = tapVec(P);
    if (v) {
      dx = v[0];
      dy = v[1];
      tapMv = true
    }
  }
  if (dx || dy) {
    const sp = 3.4 / Math.hypot(dx, dy),
      tx = P.x + dx * sp,
      ty = P.y + dy * sp,
      ox = P.x,
      oy = P.y;
    if (tx > 14 && tx < WW - 14 && !solid(tx, P.y)) P.x = tx;
    if (ty < H - 6 && !solid(P.x, ty)) P.y = ty;
    P.dir = tapMv ? faceDir(dx, dy) : dx < 0 ? 1 : dx > 0 ? 2 : dy < 0 ? 3 : 0;
    if (tapMv) {
      if (Math.hypot(P.x - ox, P.y - oy) < .5) {
        if (++tapStuck > 20) tapRepath(P)
      } else tapStuck = 0
    }
    P.s += .18
  } else P.s = 0;
  for (const v of veh) {
    let w = v.im.width || 80,
      h = v.im.height || 80;
    v.x += v.vx;
    if (v.lane !== undefined) {
      const L = LANES[v.lane];
      if (v.im.height) {   // re-anchor to the lane every frame: vehicles spawned before their image loaded got h=100 and sat off-lane
        v.y = L.b - h;
        v.hy = Math.max(0, h - L.hp)
      }
      if (v.vx > 0 && v.x > WW + 40 || v.vx < 0 && v.x < -w - 40) {
        // respawn as another vehicle type, queued behind the rest of its lane so lane-mates never overlap
        const others = veh.filter(o => o !== v && o.lane === v.lane);
        v.im = laneSprite(L);
        w = v.im.width;
        h = v.im.height;
        v.y = L.b - h;
        v.hy = Math.max(0, h - L.hp);
        v.x = v.vx > 0 ? Math.min(-w - 40, ...others.map(o => o.x - w - VGAP)) : Math.max(WW + 40, ...others.map(o => o.x + (o.im.width || 80) + VGAP))
      }
    } else {
      if (v.vx > 0 && v.x > WW + 40) v.x = -w - 40;
      if (v.vx < 0 && v.x < -w - 40) v.x = WW + 40
    }
    if (inv <= 0 && P.x > v.x + 4 && P.x < v.x + w - 4 && P.y > v.y + (v.hy) && P.y < v.y + h) {
      hearts--;
      inv = 110;
      const sp = safeSpot(P.x, P.y < 490 ? 340 : 640);
      P.x = sp[0];
      P.y = sp[1];
      if (hearts <= 0) state = 'lose'
    }
  }
  if (inv > 0) inv--;
  camX += (Math.max(0, Math.min(WW - W, P.x - W / 2)) - camX) * .14;
  for (const o of items)
    if (o.on && Math.hypot(o.x - P.x, o.y - (P.y - 36)) < 42) {
      if (addBag(o.n, o.i, 1, 0, o.v, 'junk')) {
        o.on = 0;
        got++;
        say('Nhặt được ' + o.n + ' (~' + fmt(o.v) + ' ₫)')
      }
    }
}

function npcDraw(n) {
  const dir = n.ax === 'x' ? n.dir < 0 ? 1 : 2 : n.dir < 0 ? 3 : 0;
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath();
  ctx.ellipse(n.x, n.y, 17, 5, 0, 0, 7);
  ctx.fill();
  if (n.hue) {
    ctx.save();
    ctx.filter = 'hue-rotate(' + n.hue + 'deg)'
  }
  walkerDraw(n.k, n.x, n.y + 1, dir, Math.floor((t + n.ph * 7) / 9), n.pz <= 0, 1);
  if (n.hue) ctx.restore()
}

function player() {
  if (inv > 0 && Math.floor(inv / 5) % 2) return;
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath();
  ctx.ellipse(P.x, P.y, 19, 6, 0, 0, 7);
  ctx.fill();
  tapRing(1);
  walkerDraw(chRow, P.x, P.y + 1, P.s > 0 ? P.dir : 0, Math.floor(P.s), P.s > 0, 1)
}

// Head+shoulders crop of the chosen character for HUD portraits.
function heroFace(x, y, w, h) {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(NW, NWC + 27, chRow * NWH + NWTOP[chRow], 51, 52, x, y, w, h);
  ctx.restore()
}

function R(x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h)
}

function C(x, y, r, c) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill()
}

function wood(x, y, w, h) {
  R(x, y, w, h, '#6b4a26');
  R(x + 2, y + 2, w - 4, h - 4, '#c9a063');
  R(x + 4, y + 4, w - 8, h - 8, '#d8b574')
}

function heart(x, y, s, on) {
  ctx.fillStyle = on ? '#d8312f' : '#5a2a2a';
  ctx.beginPath();
  ctx.moveTo(x, y + s * .35);
  ctx.bezierCurveTo(x, y - s * .2, x - s, y - s * .2, x - s, y + s * .4);
  ctx.bezierCurveTo(x - s, y + s * .9, x, y + s * 1.2, x, y + s * 1.5);
  ctx.bezierCurveTo(x, y + s * 1.2, x + s, y + s * .9, x + s, y + s * .4);
  ctx.bezierCurveTo(x + s, y - s * .2, x, y - s * .2, x, y + s * .35);
  ctx.fill();
  ctx.strokeStyle = '#2a1810';
  ctx.lineWidth = 1;
  ctx.stroke()
}

function txt(s, x, y, c, sz, al) {
  ctx.font = 'bold ' + (sz || 12) + 'px sans-serif';
  ctx.textAlign = al || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#2a1810';
  ctx.fillText(s, x + 1, y + 1);
  ctx.fillStyle = c || '#fff';
  ctx.fillText(s, x, y)
}

function hud() {
  ctx.save();
  ctx.scale(1.5, 1.5);
  wood(6, 6, 196, 50);
  ctx.save();
  ctx.beginPath();
  ctx.arc(30, 31, 17, 0, 7);
  ctx.clip();
  R(10, 12, 40, 40, '#a8d8e8');
  heroFace(13, 12, 34, 35);
  ctx.restore();
  ctx.strokeStyle = '#6b4a26';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(30, 31, 17, 0, 7);
  ctx.stroke();
  for (let i = 0; i < 5; i++) heart(62 + i * 19, 14, 8, i < hearts);
  R(54, 36, 140, 14, '#3a2a18');
  C(60, 43, 7, '#f0b429');
  txt('$', 57, 43, '#7a4a00', 9);
  txt(fmt(coins) + ' ₫  ⚡' + energy, 72, 43, '#fff', 11);
  nav(HW / 2 - 110, 6, 220, 24);
  txt('NGÀY ' + day + ' • ' + clockS() + ' • ' + CITIES[cityI].s, HW / 2, 18, '#fff', 12, 'center');
  nav(HW / 2 - 60, 34, 120, 22);
  txt('🗺 Bản đồ (M)', HW / 2, 45, '#fff', 11, 'center');
  wood(HW - 76, 6, 70, 70);
  const mx = HW - 41,
    my = 41;
  C(mx, my, 29, '#5aa65a');
  ctx.save();
  ctx.beginPath();
  ctx.arc(mx, my, 29, 0, 7);
  ctx.clip();
  R(mx - 30, my + 4, 60, 14, '#8a8a92');
  R(mx - 30, my - 12, 60, 12, '#c4beb2');
  R(mx - 8, my - 30, 16, 18, '#7a7a84');
  ctx.restore();
  C(mx + (P.x / WW - .5) * 52, my + (P.y / H - .5) * 52, 3, '#ff3b3b');
  ctx.strokeStyle = '#6b4a26';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(mx, my, 29, 0, 7);
  ctx.stroke();
  txt(bagOpen ? '▾' : '🎒', 30, 55, '#fff', 9, 'center');
  const bw = 8 * 38 + 16,
    bx = (HW - bw) / 2,
    by = HH - 62;
  if (!bagOpen) {
    ctx.textAlign = 'left';
    ctx.restore();
    return
  }
  wood(bx, by, bw, 56);
  txt('Xe đẩy ' + units() + '/' + CAP + ' • Lãi dự kiến: ' + (profit() >= 0 ? '+' : '') + fmt(profit()) + ' ₫', HW / 2, by + 13, '#fff', 11, 'center');
  for (let i = 0; i < 8; i++) {
    const x = bx + 8 + i * 38,
      b = bag[i];
    R(x, by + 22, 34, 28, '#4a3220');
    R(x + 2, by + 24, 30, 24, '#6b4a30');
    if (b) {
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText(b.e, x + 17, by + 37);
      if (b.c > 1) txt('x' + b.c, x + 32, by + 46, '#fff', 9, 'right')
    }
  }
  ctx.textAlign = 'left';
  ctx.restore()
}

function nightFx() {
  if (dark < .02) return;
  lc.globalCompositeOperation = 'source-over';
  lc.clearRect(0, 0, W, H);
  lc.fillStyle = 'rgba(10,14,60,' + (dark * .68) + ')';
  lc.fillRect(0, 0, W, H);
  lc.globalCompositeOperation = 'destination-out';
  const gl = (x, y, r) => {
    const g = lc.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,' + dark + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = g;
    lc.fillRect(x - r, y - r, r * 2, r * 2)
  };
  for (const [x, y] of lamps) gl(x - camX, y - 60, 190);
  gl(GATE_X - 160 - camX, 190, 150);
  gl(GATE_X + 160 - camX, 190, 150);
  gl(P.x - camX, P.y - 50, 110);
  for (const v of veh) gl(v.x - camX + (v.im.width || 80) / 2, v.y + 60, 110);
  ctx.drawImage(L, 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, y] of lamps) {
    const g = ctx.createRadialGradient(x - camX, y - 60, 4, x - camX, y - 60, 150);
    g.addColorStop(0, 'rgba(255,190,90,' + .32 * dark + ')');
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - camX - 150, y - 210, 300, 300)
  }
  ctx.globalCompositeOperation = 'source-over'
}

function overlay(m, s) {
  R(0, 0, W, H, 'rgba(0,0,0,.6)');
  ctx.save();
  ctx.scale(1.5, 1.5);
  wood(HW / 2 - 170, HH / 2 - 60, 340, 110);
  txt(m, HW / 2, HH / 2 - 26, '#fff', 26, 'center');
  txt(s, HW / 2, HH / 2 + 16, '#fff', 13, 'center');
  ctx.restore()
}

function drawStreet() {
  ctx.imageSmoothingEnabled = false;
  const cxr = Math.round(camX);
  ctx.drawImage(BG, cxr, 0, W, H, 0, 0, W, H);
  signFx();
  ctx.save();
  ctx.translate(-cxr, 0);
  ctx.font = '36px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const o of items)
    if (o.on) {
      ctx.fillStyle = 'rgba(255,230,120,.3)';
      ctx.beginPath();
      ctx.ellipse(o.x, o.y + 2, 26, 9, 0, 0, 7);
      ctx.fill();
      ctx.fillText(o.i, o.x, o.y - 18 + Math.sin(t / 12 + o.x) * 4)
    }
  const e = [{
    y: P.y,
    f: player
  }, ...npcs.filter(n => n.x > cxr - 80 && n.x < cxr + W + 80).map(n => ({
    y: n.y,
    f: () => npcDraw(n)
  })), ...FXS.filter(o => o.x + o.w > cxr && o.x < cxr + W).map(o => ({
    y: o.key,
    f: () => ctx.drawImage(FX, o.sx, o.sy, o.w, o.h, o.x, o.y, o.w, o.h)
  })), ...veh.map(v => ({
    y: v.y + (v.im.height || 80),
    f: () => ctx.drawImage(v.im, Math.round(v.x), Math.round(v.y))
  }))];
  e.sort((a, b) => a.y - b.y).forEach(o => o.f());
  ctx.drawImage(WIRES, 0, WIRES_Y);
  ctx.restore();
  edgeUi();
  cityFx();
  nightFx();
  hud();
  if (state === 'win') overlay('🎉 Hoàn thành!', 'Bạn đã mua đủ đồ. Enter hoặc chạm để chơi lại');
  if (state === 'lose') overlay('Hết tim 😵', 'Enter hoặc chạm để thử lại')
}
// Edge arrows (scroll to the neighbouring district) + the 'go back to the market' banner, like the reference screens.
function edgeUi() {
  if (state !== 'play') return;
  ctx.save();
  for (const [side, on] of [[0, camX > 2], [1, camX < WW - W - 2]]) {
    if (!on) continue;
    const x = side ? W - 54 : 6;
    ctx.fillStyle = 'rgba(20,26,40,.78)';
    ctx.strokeStyle = '#d9b36a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, 252, 48, 70, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    const mx = x + 24;
    if (side) {
      ctx.moveTo(mx - 9, 270);
      ctx.lineTo(mx + 10, 287);
      ctx.lineTo(mx - 9, 304)
    } else {
      ctx.moveTo(mx + 9, 270);
      ctx.lineTo(mx - 10, 287);
      ctx.lineTo(mx + 9, 304)
    }
    ctx.fill()
  }
  if (P.x < MKT0 - 60 || P.x > MKT1 + 60) {
    ctx.scale(1.5, 1.5);
    const m = P.x < MKT0 ? 'Di chuyển sang phải để về ' : 'Di chuyển sang trái để về ';
    nav(HW / 2 - 165, 66, 330, 26);
    txt(m + (cityI === 3 ? 'Chợ Đà Nẵng' : CITIES[cityI].mk), HW / 2, 79, '#fff', 12, 'center')
  }
  ctx.restore();
  ctx.textAlign = 'left'
}
// ======================================================================
// 3. MARKET / TRADING / WORLD (shared game logic + market scene)
// ======================================================================
let sel = 0,
  qty = 1;
const SBG = img('assets/shop_bg.jpg'),
  MBG = img('assets/market_bg.jpg'),
  NS = img('assets/npc_sheet.png'),
  K = 1200 / 1344;
const MPOLY = [
  [410, 560],
  [500, 490],
  [660, 440],
  [780, 420],
  [840, 445],
  [760, 470],
  [760, 600],
  [700, 660],
  [440, 660]
];
const fmt = n => n.toLocaleString('de-DE');

function inPoly(x, y) {
  let c = false;
  for (let i = 0, j = MPOLY.length - 1; i < MPOLY.length; j = i++) {
    const a = MPOLY[i],
      b = MPOLY[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c
  }
  return c
}

function rndPt() {
  let x, y;
  do {
    x = 400 + Math.random() * 440;
    y = 420 + Math.random() * 240
  } while (!inPoly(x, y));
  return [x, y]
}
const SHOPS = [{
  k: 'fish',
  cat: 'sea',
  n: 'Sạp Cá',
  title: 'SẠP CÁ - CÔ HAI · KIOSK 21',
  vendor: 'Cô Hai',
  row: 4,
  tint: 'rgba(60,120,200,.22)',
  greet: 'Cá lóc đồng sáng nay còn tươi rói! Con lấy mấy ký, cô lựa con ngon nhất cho nha.',
  r: [20, 430, 370, 690],
  items: [
    ['Cá lóc tươi', '🐟', 45000, 'Cá lóc đồng bắt sáng nay, thịt chắc ngọt. Nấu canh chua hay kho tộ đều ngon.'],
    ['Cua biển', '🦀', 120000, 'Cua gạch to, mai đầy. Hấp bia là hết sảy.'],
    ['Tôm sú', '🦐', 80000, 'Tôm sú sống nhảy tanh tách, size lớn, thịt giòn ngọt.'],
    ['Mực tươi', '🦑', 70000, 'Mực ống tươi, nướng hay xào đều ngon.'],
    ['Cá thu một nắng', '🐠', 60000, 'Cá thu phơi một nắng, kho tiêu rất đưa cơm.'],
    ['Nghêu hấp', '🦪', 35000, 'Nghêu sạch cát, hấp sả thơm lừng.']
  ]
}, {
  k: 'cloth',
  cat: 'fash',
  fran: {
    fee: 150000,
    base: 25000
  },
  n: 'Sạp Quần Áo – Cô Ba',
  title: 'SẠP QUẦN ÁO - CÔ BA · KIOSK 08',
  vendor: 'Cô Ba',
  row: 5,
  tint: 'rgba(210,80,150,.18)',
  greet: 'Vải lụa, đồ bộ hoa đủ kiểu đây! Mặc mát lắm, mua về biếu mẹ nha con.',
  r: [330, 220, 690, 445],
  items: [
    ['Áo hoa', '👚', 150000, 'Áo hoa nhí nhiều màu, vải mềm mát.'],
    ['Quần lụa', '👖', 120000, 'Quần lụa ống rộng, mặc ở nhà rất thoải mái.'],
    ['Nón lá', '👒', 40000, 'Nón lá Huế che nắng, nhẹ và bền.'],
    ['Khăn rằn', '🧣', 30000, 'Khăn rằn Nam Bộ, dùng quàng cổ hay lau mồ hôi.'],
    ['Áo bà ba', '👘', 180000, 'Áo bà ba truyền thống, may tay tỉ mỉ.'],
    ['Dép tổ ong', '🩴', 45000, 'Dép tổ ong siêu nhẹ, đi chợ cả ngày không mỏi.']
  ]
}, {
  k: 'dalat',
  cat: 'spec',
  fran: {
    fee: 180000,
    base: 30000
  },
  n: 'Đặc sản Đà Lạt',
  title: 'QUẦY ĐẶC SẢN ĐÀ LẠT - THANH THỦY · KIOSK 143',
  vendor: 'Cô Thanh Thủy',
  row: 5,
  tint: 'rgba(0,0,0,0)',
  greet: 'Mứt dâu tây Đà Lạt chính gốc đây con ơi! Dẻo ngọt, thơm ngon lắm, mua làm quà nhé?',
  r: [640, 90, 960, 390],
  items: [
    ['Mứt dâu tây Đà Lạt', '🍓', 25000, 'Mứt dâu tây dẻo ngọt, thơm tự nhiên, đặc sản nổi tiếng của Đà Lạt. Món quà được mẹ dặn mua.'],
    ['Trà Atisô túi lọc', '🍵', 35000, 'Trà atisô túi lọc tiện lợi, thanh mát giải nhiệt.'],
    ['Hồng treo sấy dẻo', '🍊', 45000, 'Hồng treo sấy dẻo ngọt thanh, ăn vặt cực đã.'],
    ['Mứt khoai lang dẻo', '🍠', 20000, 'Khoai lang dẻo sên đường, bùi và thơm.'],
    ['Rượu vang Đà Lạt', '🍷', 65000, 'Vang Đà Lạt vị dịu nhẹ, hợp làm quà biếu.'],
    ['Trà Atisô bông khô', '🌿', 50000, 'Bông atisô sấy khô nguyên bông, nấu nước uống mát gan.']
  ]
}, {
  k: 'veg',
  cat: 'veg',
  n: 'Rau củ tươi',
  title: 'RAU CỦ TƯƠI - DÌ NĂM · KIOSK 55',
  vendor: 'Dì Năm',
  row: 0,
  tint: 'rgba(60,180,70,.18)',
  greet: 'Rau củ mới hái sáng nay, xanh mướt hết nè. Con mua về nấu canh nha!',
  r: [1030, 280, 1344, 600],
  items: [
    ['Rau muống', '🥬', 15000, 'Rau muống xanh giòn, xào tỏi là nhất.'],
    ['Cà rốt', '🥕', 12000, 'Cà rốt Đà Lạt ngọt, to đều.'],
    ['Bí đỏ', '🎃', 25000, 'Bí đỏ già ruột vàng, nấu canh hay nấu chè đều ngon.'],
    ['Cà chua', '🍅', 20000, 'Cà chua chín cây, mọng nước.'],
    ['Bông cải xanh', '🥦', 18000, 'Bông cải tươi, luộc hay xào đều giòn.'],
    ['Hành lá', '🌱', 10000, 'Hành lá thơm, không thể thiếu trong bếp.']
  ]
}, {
  k: 'food',
  cat: 'food',
  fran: {
    fee: 90000,
    base: 15000
  },
  n: 'Quán ăn – Xe bánh mì',
  title: 'XE BÁNH MÌ - CHÚ TƯ · KIOSK 02',
  vendor: 'Chú Tư',
  row: 2,
  tint: 'rgba(230,150,40,.2)',
  greet: 'Bánh mì nóng giòn, cà phê sữa đá đây! Con ăn sáng chưa?',
  r: [770, 450, 900, 620],
  items: [
    ['Bánh mì', '🥖', 20000, 'Bánh mì giòn rụm, nhân thịt nguội, pate và đồ chua.'],
    ['Cà phê sữa đá', '🥤', 25000, 'Cà phê phin đậm, sữa đặc ngọt dịu.'],
    ['Hủ tiếu', '🍜', 40000, 'Hủ tiếu Nam Vang nước trong, thơm vị xương hầm.'],
    ['Trà đá', '🧊', 5000, 'Ly trà đá mát lạnh giải khát.'],
    ['Bánh flan', '🍮', 15000, 'Bánh flan mềm mịn, caramel đắng nhẹ.'],
    ['Nước mía', '🧃', 12000, 'Nước mía ép tươi, thêm chút quất.']
  ]
}];

function say(m) {
  toast = m;
  toastT = 170
}
// ======================================================================
// 3a. Trading rules & daily economy constants
// ======================================================================
const CAP = 20,
  MAXE = 100,
  DAYLEN = 5400;
const FINDS = [
  ['Chai nhựa', '🧴', 8000],
  ['Đồng hồ cũ', '⌚', 25000],
  ['Radio cũ', '📻', 30000],
  ['Giày cũ', '👟', 20000],
  ['Sách cũ', '📚', 12000],
  ['Đèn bàn cũ', '💡', 15000]
];

function mkFind(x, y, i) {
  const f = FINDS[i % FINDS.length];
  return {
    x,
    y,
    i: f[1],
    n: f[0],
    v: f[2],
    on: 1
  }
}

function spawnStreet() {
  items = [];
  for (let i = 0; i < TOTAL; i++) {
    let x, y, n = 0;
    const seg = WW / 3;
    do {
      x = (i % 3) * seg + 60 + Math.random() * (seg - 120);
      y = i % 2 ? 320 + Math.random() * 70 : 610 + Math.random() * 50
    } while ((solid(x, y) || items.some(o => Math.hypot(o.x - x, o.y - y) < 160)) && ++n < 400);
    items.push(mkFind(x, y, i))
  }
}
// ======================================================================
// 3b. WORLD DATA: categories, CITIES (supply/demand), franchise PLANS, map polygon
// ======================================================================
const CATN = {
  sea: 'hải sản',
  fash: 'thời trang',
  spec: 'đặc sản',
  veg: 'rau củ',
  food: 'ăn uống',
  junk: 'đồ cũ'
};
const CITIES = [{
  n: 'TP. Hồ Chí Minh',
  s: 'TP.HCM',
  mk: 'CHỢ BẾN THÀNH',
  tint: 'rgba(255,190,70,.10)',
  sign: '#c0392b',
  pos: [610, 565],
  d: 'Siêu đô thị sôi động nhất nước. Dân đông, nhu cầu mua sắm lớn, trả giá cao cho đặc sản và thời trang.',
  sup: {
    sea: 1,
    fash: .9,
    spec: 1.3,
    veg: 1,
    food: 1,
    junk: 1
  },
  dem: {
    sea: 1.25,
    fash: 1.35,
    spec: 1.4,
    veg: 1.05,
    food: 1.2,
    junk: 1.1
  }
}, {
  n: 'Hà Nội',
  s: 'Hà Nội',
  mk: 'CHỢ ĐỒNG XUÂN',
  tint: 'rgba(110,130,180,.14)',
  sign: '#7a5a2a',
  pos: [560, 130],
  d: 'Thủ đô nghìn năm văn hiến. Thích đồ cổ, đồ cũ có giá trị và hải sản, nhưng hải sản nhập đắt.',
  sup: {
    sea: 1.3,
    fash: 1,
    spec: 1.2,
    veg: .9,
    food: 1,
    junk: .9
  },
  dem: {
    sea: 1.4,
    fash: 1.1,
    spec: 1.3,
    veg: 1.2,
    food: 1.1,
    junk: 1.35
  }
}, {
  n: 'Huế',
  s: 'Huế',
  mk: 'CHỢ ĐÔNG BA',
  tint: 'rgba(190,120,200,.12)',
  sign: '#6a3a8a',
  pos: [640, 265],
  d: 'Cố đô cung đình. Ẩm thực là linh hồn, đồ ăn bán rất chạy, đồ cũ nhập rẻ.',
  sup: {
    sea: 1.1,
    fash: 1.1,
    spec: 1.1,
    veg: .9,
    food: .85,
    junk: .8
  },
  dem: {
    sea: 1,
    fash: 1.2,
    spec: 1.2,
    veg: .9,
    food: 1.5,
    junk: 1
  }
}, {
  n: 'Đà Nẵng',
  s: 'Đà Nẵng',
  mk: 'CHỢ DÈ NẴNG',
  tint: 'rgba(0,0,0,0)',
  sign: '#4a82c8',
  pos: [668, 345],
  d: 'Thành phố biển. Hải sản tươi nhập rất rẻ, là nơi săn hàng lý tưởng để mang đi bán.',
  sup: {
    sea: .7,
    fash: 1,
    spec: 1.2,
    veg: 1,
    food: .9,
    junk: 1
  },
  dem: {
    sea: 1.1,
    fash: 1,
    spec: 1.2,
    veg: 1,
    food: 1.1,
    junk: 1
  }
}, {
  n: 'Đà Lạt',
  s: 'Đà Lạt',
  mk: 'CHỢ ĐÀ LẠT',
  tint: 'rgba(110,200,130,.12)',
  sign: '#2f8a4a',
  pos: [640, 470],
  d: 'Thành phố sương mù. Đặc sản và rau củ nhập siêu rẻ, nhưng người dân thích hải sản từ biển.',
  sup: {
    sea: 1.4,
    fash: 1.1,
    spec: .7,
    veg: .7,
    food: 1,
    junk: 1
  },
  dem: {
    sea: 1.3,
    fash: 1,
    spec: .9,
    veg: .9,
    food: 1,
    junk: 1.1
  }
}];
CITIES.forEach(c => {
  c.own = {};
  c.seen = {};
  c.deals = {};
  c.noise = {}
});
const PLANS = [{
  n: 'Bán đại trà',
  inc: 1,
  disc: .10,
  risk: 0,
  d: 'Thu ổn định, nhập hàng giảm 10%.'
}, {
  n: 'Hàng cao cấp',
  inc: 1.7,
  disc: .05,
  risk: .35,
  d: 'Lãi cao nhưng 35% ngày ế khách.'
}, {
  n: 'Khuyến mãi mạnh',
  inc: 1.25,
  disc: .25,
  risk: 0,
  d: 'Thu vừa, nhập hàng giảm 25%.'
}];
const LAND = [
  [470, 70],
  [540, 60],
  [600, 90],
  [620, 140],
  [590, 180],
  [610, 230],
  [660, 280],
  [700, 340],
  [700, 400],
  [690, 460],
  [670, 510],
  [640, 560],
  [600, 610],
  [560, 620],
  [520, 590],
  [540, 540],
  [570, 480],
  [580, 420],
  [560, 360],
  [520, 300],
  [490, 250],
  [510, 200],
  [470, 150]
];

// ======================================================================
// 3c. PRICING: daily deals, ask/value, cheap detection
// ======================================================================
function newDay() {
  CITIES.forEach(c => {
    c.deals = {};
    for (const s of SHOPS) {
      const d = s.items.map(() => ({
        m: .8 + Math.random() * .45,
        h: 0,
        rare: 0
      }));
      [...s.items.keys()].sort(() => Math.random() - .5).slice(0, 2).forEach(i => d[i].m = .45 + Math.random() * .25);
      s.items.forEach((o, i) => {
        if (Math.random() < .08) {
          d[i].rare = 1;
          d[i].m = .4 + Math.random() * .3
        }
      });
      c.deals[s.k] = d
    }
    c.noise = {};
    for (const k in CATN) c.noise[k] = .92 + Math.random() * .16
  })
}
const dl = s => CITIES[cityI].deals[s.k];
const base = (s, i) => s.items[i][2] * (dl(s)[i].rare ? 2.5 : 1);
const val = (s, i) => Math.round(base(s, i) / 500) * 500;
const ask = (s, i) => {
  const c = CITIES[cityI],
    o = c.own[s.k];
  return Math.max(500, Math.round(base(s, i) * dl(s)[i].m * c.sup[s.cat] * (o === undefined ? 1 : 1 - PLANS[o].disc) / 500) * 500)
};
const cheapN = s => s.items.filter((o, i) => ask(s, i) <= val(s, i) * .7).length;

// ======================================================================
// 3d. FRANCHISE + DAY CHANGE (passive income)
// ======================================================================
function franchiseAct() {
  const s = SHOPS[shop],
    c = CITIES[cityI];
  if (!s.fran) {
    say('Quầy này không nhận nhượng quyền.');
    return
  }
  if (c.own[s.k] === undefined) {
    if (coins < s.fran.fee) {
      say('Không đủ tiền nhượng quyền (' + fmt(s.fran.fee) + ' ₫)!');
      return
    }
    coins -= s.fran.fee;
    c.own[s.k] = 0;
    say('Đã nhượng quyền ' + s.n + ' tại ' + c.s + '! Nhấn F để đổi kế hoạch.')
  } else {
    c.own[s.k] = (c.own[s.k] + 1) % PLANS.length;
    say(PLANS[c.own[s.k]].n + ': ' + PLANS[c.own[s.k]].d)
  }
}

function dayChange() {
  day++;
  newDay();
  spawnStreet();
  energy = MAXE;
  let inc = 0,
    cnt = 0;
  CITIES.forEach(c => {
    for (const s of SHOPS) {
      const o = c.own[s.k];
      if (o !== undefined) {
        const P = PLANS[o];
        let m = P.inc * c.dem[s.cat] * (.85 + Math.random() * .3);
        if (P.risk && Math.random() < P.risk) m *= .25;
        inc += Math.round(s.fran.base * m / 500) * 500;
        cnt++
      }
    }
  });
  coins += inc;
  say('Sang ngày ' + day + '! ' + (cnt ? 'Nhượng quyền (' + cnt + ' quầy) thu +' + fmt(inc) + ' ₫' : 'Giá hàng đã đổi.'))
}

// ======================================================================
// 3e. SELL DIALOG: pricing % and sale probability
// ======================================================================
function lotP(b) {
  const c = CITIES[cityI];
  return b.vsum / b.c * c.dem[b.cat] * c.noise[b.cat]
}
const prob = p => p <= 100 ? 1 : Math.max(.05, 1 - (p - 100) / 40);

function openSell() {
  sellOpen = true;
  sSel = 0;
  sPct = 100
}

function sellDo(all) {
  if (!bag.length) {
    say('Xe đẩy trống!');
    return
  }
  let K0 = 0,
    PF = 0;
  const lots = all ? [...bag] : [bag[sSel]];
  lots.forEach(b => {
    if (!b) return;
    let k = 0;
    const pr = prob(sPct);
    for (let i = 0; i < b.c; i++)
      if (Math.random() < pr) k++;
    if (!k) return;
    const price = Math.round(lotP(b) * sPct / 100 / 100) * 100,
      vs = b.vsum * k / b.c,
      cs = b.cost * k / b.c;
    b.vsum -= vs;
    b.cost -= cs;
    b.c -= k;
    coins += price * k;
    PF += price * k - cs;
    K0 += k
  });
  bag = bag.filter(o => o.c > 0);
  if (sSel >= bag.length) sSel = Math.max(0, bag.length - 1);
  if (!K0) say('Khách chê đắt, chưa bán được món nào!');
  else {
    totalProfit += PF;
    say('Bán ' + K0 + ' món • lãi ' + (PF >= 0 ? '+' : '') + fmt(Math.round(PF)) + ' ₫');
    chk()
  }
}

function sellClick(x, y) {
  if (x > 972 && x < 1002 && y > 158 && y < 188) {
    sellOpen = false;
    return
  }
  bag.slice(0, 6).forEach((b, i) => {
    const ry = 282 + i * 54;
    if (x > 354 && x < 654 && y > ry && y < ry + 48) sSel = i
  });
  if (x > 790 && x < 818 && y > 402 && y < 430) sPct = Math.max(70, sPct - 5);
  if (x > 890 && x < 918 && y > 402 && y < 430) sPct = Math.min(140, sPct + 5);
  if (x > 696 && x < 838 && y > 556 && y < 594) sellDo(false);
  if (x > 850 && x < 992 && y > 556 && y < 594) sellDo(true);
  if (x < 325 || x > 1020 || y < 148 || y > 660) sellOpen = false
}

function drawSell() {
  const c = CITIES[cityI];
  R(0, 0, 1344, 756, 'rgba(0,0,0,.6)');
  wood2(325, 148, 695, 512);
  box(418, 150, 516, 44, '#5a3718');
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 2;
  ctx.strokeRect(421, 153, 510, 38);
  txt('BÁN HÀNG – ' + c.mk, 676, 172, '#ffd98a', 18, 'center');
  R(972, 158, 30, 30, '#c0392b');
  txt('✕', 987, 174, '#fff', 16, 'center');
  box(550, 200, 240, 32, '#3a2210');
  txt('TIỀN: ' + fmt(coins) + ' ₫', 670, 216, '#ffd98a', 14, 'center');
  box(344, 248, 324, 362, '#3a2210');
  txt('HÀNG TRONG XE ĐẨY (' + units() + '/' + CAP + ')', 506, 265, '#ffd98a', 12, 'center');
  if (!bag.length) wrapT('Xe đẩy trống. Hãy đi săn hàng giá rẻ ở chợ hoặc ngoài phố trước nhé!', 360, 300, 290, 18, '#f0e0c0', 13);
  bag.slice(0, 6).forEach((b, i) => {
    const y = 282 + i * 54,
      on = i === sSel,
      up = lotP(b),
      ac = b.cost / b.c,
      pf = up * sPct / 100 - ac;
    R(354, y, 300, 48, on ? '#f0b429' : '#2a180a');
    R(356, y + 2, 296, 44, on ? '#8a5a24' : '#5a3718');
    box(360, y + 5, 38, 38, '#2a180a', '#1a0e05');
    ctx.font = '24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(b.e, 379, y + 25);
    txt(b.n + '  ×' + b.c, 408, y + 16, '#fff', 13);
    txt('Vốn ' + fmt(Math.round(ac)) + ' → ~' + fmt(Math.round(up)) + ' ₫', 408, y + 34, '#f0e0c0', 10);
    txt((pf >= 0 ? '+' : '') + fmt(Math.round(pf)), 642, y + 22, pf >= 0 ? '#6dff8c' : '#ff8a7a', 14, 'right')
  });
  box(683, 248, 316, 362, '#4a2c14', '#2a180a');
  const b = bag[sSel];
  if (b) {
    const up = lotP(b),
      ac = b.cost / b.c,
      pr = prob(sPct),
      price = Math.round(up * sPct / 100 / 100) * 100,
      dm = c.dem[b.cat],
      pf = price - ac;
    box(696, 260, 74, 74, '#2a180a', '#1a0e05');
    ctx.font = '44px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(b.e, 733, 299);
    txt(b.n.toUpperCase(), 784, 276, '#ffd98a', 14);
    txt('Số lượng: ' + b.c, 784, 300, '#fff', 12);
    txt('Vốn TB/món: ' + fmt(Math.round(ac)) + ' ₫', 784, 320, '#f0e0c0', 12);
    txt('Giá thị trường: ' + fmt(Math.round(up)) + ' ₫/món', 697, 356, '#fff', 12);
    txt('Cầu ' + CATN[b.cat] + ' tại ' + c.s + ': ×' + dm.toFixed(2), 697, 374, dm >= 1.2 ? '#6dff8c' : (dm < 1 ? '#ff8a7a' : '#f0e0c0'), 12);
    R(696, 392, 290, 2, '#2a180a');
    txt('Định giá:', 697, 416, '#fff', 14);
    box(790, 402, 28, 28, '#6b4220');
    txt('−', 804, 416, '#fff', 16, 'center');
    box(822, 402, 64, 28, '#2a180a');
    txt(sPct + '%', 854, 416, '#fff', 14, 'center');
    box(890, 402, 28, 28, '#6b4220');
    txt('+', 904, 416, '#fff', 16, 'center');
    txt('Giá bán: ' + fmt(price) + ' ₫/món', 697, 448, '#ffd98a', 14);
    txt('Khách chịu mua: ' + Math.round(pr * 100) + '%', 697, 468, pr > .7 ? '#6dff8c' : (pr > .3 ? '#f0b429' : '#ff8a7a'), 12);
    txt('Lãi dự kiến/món: ' + (pf >= 0 ? '+' : '') + fmt(Math.round(pf)) + ' ₫', 697, 486, pf > 0 ? '#6dff8c' : '#ff8a7a', 12);
    wrapT('Giá càng cao khách càng ít chịu mua. Mang hàng đến thành phố có cầu cao để lãi hơn!', 697, 504, 290, 15, '#bfae88', 11)
  }
  R(696, 556, 142, 38, bag.length ? '#f0b429' : '#666');
  R(698, 558, 138, 34, bag.length ? '#8a5a10' : '#3a3a3a');
  txt('[ENTER] BÁN LÔ', 767, 575, '#ffe9a8', 12, 'center');
  R(850, 556, 142, 38, bag.length ? '#4aa0e0' : '#666');
  R(852, 558, 138, 34, bag.length ? '#1f5a8a' : '#3a3a3a');
  txt('[A] BÁN HẾT', 921, 575, '#d8efff', 12, 'center');
  if (toastT > 0) txt(toast, 672, 623, '#8dffa8', 12, 'center');
  txt('[↑/↓] Chọn lô  •  [←/→] Giá ±5%  •  [Enter] Bán lô  •  [A] Bán hết  •  [Esc] Đóng', 672, 643, '#ffd98a', 12, 'center')
}
// ======================================================================
// 3f. WORLD MAP + TRAVEL
// ======================================================================
const catL = (o, f) => Object.keys(o).filter(k => f(o[k])).map(k => CATN[k]).join(', ') || '—';
const estC = c => bag.reduce((a, b) => a + b.vsum * c.dem[b.cat] * c.noise[b.cat], 0);
const dist = (a, b) => Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1]);
const fareC = c => Math.round((8000 + dist(CITIES[cityI], c) * 140) / 500) * 500,
  enC = c => Math.round(4 + dist(CITIES[cityI], c) / 25);

function openMap() {
  stopTap();
  mapRet = scene;
  scene = 'map';
  mapSel = cityI;
  sellOpen = false;
  for (const k in keys) keys[k] = 0
}

function closeMap() {
  scene = mapRet
}

function travel(i) {
  stopTap();
  const c = CITIES[i];
  if (i === cityI) {
    say('Bạn đang ở ' + c.n + ' rồi!');
    return
  }
  const f = fareC(c),
    e = enC(c);
  if (coins < f) {
    say('Không đủ tiền vé (' + fmt(f) + ' ₫)!');
    return
  }
  if (energy < e) {
    say('Không đủ năng lượng để di chuyển (' + e + '⚡)!');
    return
  }
  coins -= f;
  energy -= e;
  dayT += Math.round(DAYLEN * dist(CITIES[cityI], c) / 1000);
  cityI = i;
  scene = 'street';
  shop = null;
  sellOpen = false;
  P.x = GATE_X;
  P.y = 330;
  camX = Math.max(0, Math.min(WW - W, GATE_X - W / 2));
  P.dir = 0;
  spawnStreet();
  say('Đã đến ' + c.n + '! (−' + fmt(f) + ' ₫)')
}

function mapClick(cx, cy) {
  CITIES.forEach((c, i) => {
    if (Math.hypot(cx - c.pos[0], cy - c.pos[1]) < 26) mapSel = i
  });
  if (cx > 1100 && cx < 1180 && cy > 20 && cy < 54) {
    closeMap();
    return
  }
  if (cx > 800 && cx < 1100 && cy > 520 && cy < 568) travel(mapSel)
}

function drawMap() {
  ctx.imageSmoothingEnabled = true;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0f2a44');
  g.addColorStop(1, '#1a4a6b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.05)';
  for (let i = 0; i < 30; i++) ctx.fillRect((i * 97) % W, (i * 53) % H, 60, 2);
  ctx.beginPath();
  LAND.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]));
  ctx.closePath();
  ctx.fillStyle = '#6b8f4e';
  ctx.fill();
  ctx.strokeStyle = '#2f4a2a';
  ctx.lineWidth = 4;
  ctx.stroke();
  txt('BIỂN ĐÔNG', 600, 650, 'rgba(255,255,255,.4)', 14, 'center');
  txt('LÀO', 420, 300, 'rgba(255,255,255,.35)', 14, 'center');
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = 'rgba(255,255,255,.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  [1, 2, 3, 4, 0].forEach((i, k) => {
    const q = CITIES[i].pos;
    k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])
  });
  ctx.stroke();
  ctx.setLineDash([]);
  CITIES.forEach((c, i) => {
    const on = i === mapSel,
      cur = i === cityI;
    if (on) {
      ctx.strokeStyle = '#f0b429';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(c.pos[0], c.pos[1], 20, 0, 7);
      ctx.stroke()
    }
    C(c.pos[0], c.pos[1], 12, cur ? '#4ad66d' : '#e8503a');
    C(c.pos[0], c.pos[1], 5, '#fff');
    txt(c.s + (cur ? ' 📍' : ''), c.pos[0] + 24, c.pos[1], '#fff', 15);
    const n = Object.keys(c.own).length;
    if (n) txt('🏪' + n, c.pos[0] - 24, c.pos[1] - 18, '#ffd34d', 12, 'right')
  });
  nav(14, 14, 430, 40);
  txt('NGÀY ' + day + ' • ' + clockS() + '   ' + fmt(coins) + ' ₫   ⚡' + energy, 28, 34, '#fff', 14);
  R(1100, 20, 80, 34, '#7a2a2a');
  txt('✕ Esc', 1140, 37, '#fff', 13, 'center');
  const c = CITIES[mapSel];
  nav(740, 90, 440, 500);
  txt(c.n, 960, 118, '#ffd98a', 24, 'center');
  txt(c.mk, 960, 146, '#fff', 13, 'center');
  wrapT(c.d, 764, 166, 392, 17, '#f0e0c0', 13);
  wrapT('🔥 Cầu cao (bán lãi): ' + catL(c.dem, v => v >= 1.25), 764, 250, 392, 17, '#6dff8c', 13);
  wrapT('💸 Nhập rẻ: ' + catL(c.sup, v => v <= .9), 764, 290, 392, 17, '#8fd0ff', 13);
  const e = estC(c);
  txt('Xe đẩy bán tại đây ước ~' + fmt(Math.round(e)) + ' ₫', 764, 350, '#ffd98a', 14);
  let bi = 0;
  CITIES.forEach((q, i) => {
    if (estC(q) > estC(CITIES[bi])) bi = i
  });
  if (bag.length) txt('Bán tốt nhất: ' + CITIES[bi].s + ' (~' + fmt(Math.round(estC(CITIES[bi]))) + ' ₫)', 764, 374, '#6dff8c', 13);
  txt('🏪 Nhượng quyền ở đây: ' + Object.keys(c.own).length + ' quầy', 764, 404, '#fff', 13);
  const ok = mapSel !== cityI && coins >= fareC(c) && energy >= enC(c);
  if (mapSel === cityI) txt('Bạn đang ở thành phố này', 960, 470, '#6dff8c', 14, 'center');
  else {
    txt('Vé: ' + fmt(fareC(c)) + ' ₫   •   Năng lượng: −' + enC(c) + '⚡', 960, 470, '#f0e0c0', 14, 'center')
  }
  R(800, 520, 300, 48, ok ? '#f0b429' : '#666');
  R(802, 522, 296, 44, ok ? '#8a5a10' : '#3a3a3a');
  txt(mapSel === cityI ? 'ĐANG Ở ĐÂY' : 'ĐI ĐẾN ' + c.s.toUpperCase() + ' [ENTER]', 950, 544, ok ? '#ffe9a8' : '#aaa', 15, 'center');
  txt('Chọn thành phố để mang hàng đến bán. Mỗi nơi giá nhập và nhu cầu khác nhau!', 600, 30, '#e8d9a8', 13, 'center');
  if (toastT > 0) txt(toast, 960, 610, '#8dffa8', 13, 'center');
  ctx.textAlign = 'left'
}

function signFx() {
  if (cityI === 3) return;
  const c = CITIES[cityI];
  const sx = GATE_X - camX;
  R(sx - 127, 96, 254, 52, '#d8e6f2');
  R(sx - 123, 100, 246, 44, c.sign);
  txt(c.mk, sx, 122, '#fff', 20, 'center')
}

function cityFx() {
  const c = CITIES[cityI];
  ctx.fillStyle = c.tint;
  ctx.fillRect(0, 0, W, H)
}

function mkFx() {
  nav(1118, 22, 206, 28);
  txt(CITIES[cityI].mk, 1221, 36, '#ffd34d', 12, 'center')
}

function fillTint() {
  ctx.fillStyle = CITIES[cityI].tint;
  ctx.fillRect(0, 0, 1344, 756)
}
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (scene === 'map') {
    if (k === 'escape') closeMap();
    else if (k === 'arrowup' || k === 'arrowleft') mapSel = (mapSel + CITIES.length - 1) % CITIES.length;
    else if (k === 'arrowdown' || k === 'arrowright') mapSel = (mapSel + 1) % CITIES.length;
    else if (k === 'enter') travel(mapSel);
    return
  }
  if (scene === 'market' && sellOpen) {
    if (k === 'escape') sellOpen = false;
    else if (k === 'arrowup') sSel = Math.max(0, sSel - 1);
    else if (k === 'arrowdown') sSel = Math.min(Math.min(5, bag.length - 1), sSel + 1);
    else if (k === 'arrowleft') sPct = Math.max(70, sPct - 5);
    else if (k === 'arrowright') sPct = Math.min(140, sPct + 5);
    else if (k === 'enter') sellDo(false);
    else if (k === 'a') sellDo(true);
    return
  }
  if (k === 'm' && shop === null && state === 'play') {
    openMap();
    return
  }
  if (scene === 'market' && shop === null && k === 'b') {
    openSell();
    return
  }
  if (scene === 'market' && shop !== null && k === 'f') franchiseAct()
});
const units = () => bag.reduce((a, b) => a + b.c, 0);
const profit = () => bag.reduce((a, b) => a + b.vsum - b.cost, 0);

function addBag(n, e, c, uc, uv, cat) {
  if (units() + c > CAP) {
    say('Xe đẩy đầy (' + CAP + ' món)!');
    return false
  }
  const b = bag.find(o => o.n === n);
  if (b) {
    b.c += c;
    b.cost += uc * c;
    b.vsum += uv * c
  } else bag.push({
    n,
    e,
    c,
    cost: uc * c,
    vsum: uv * c,
    cat: cat || 'junk'
  });
  return true
}
const clockS = () => {
  const m = 360 + Math.floor(dayT / DAYLEN * 960),
    h = Math.floor(m / 60) % 24;
  return String(h).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
};

function streetToast() {
  if (toastT > 0) {
    ctx.save();
    ctx.scale(1.5, 1.5);
    ctx.globalAlpha = Math.min(1, toastT / 30);
    nav(HW / 2 - 210, HH - 106, 420, 30);
    txt(toast, HW / 2, HH - 91, '#fff', 13, 'center');
    ctx.restore();
    ctx.textAlign = 'left'
  }
}

function chk() {
  const q = quest;
  if (q.cheap >= 5 && !q.r1) {
    q.r1 = 1;
    coins += 10000;
    say('Xong: mua 5 món giá rẻ! +10.000 ₫')
  }
  if (q.hag >= 2 && !q.r2) {
    q.r2 = 1;
    coins += 10000;
    say('Xong: mặc cả thành công 2 lần! +10.000 ₫')
  }
  if (profit() >= 50000 && !q.r3) {
    q.r3 = 1;
    coins += 10000;
    say('Xong: lãi dự kiến 50.000 ₫! +10.000 ₫')
  }
}

// ======================================================================
// 3g. MARKET SCENE: walkable polygon, NPCs, player
// ======================================================================
function enterMarket() {
  stopTap();
  scene = 'market';
  shop = null;
  MP = {
    x: 560,
    y: 610,
    dir: 3,
    s: 0
  };
  mnpcs = [3, 5, 10, 8, 11, 9, 1, 2, 0, 4, 6, 7].filter(r => r !== chRow).slice(0, 6).map(r => {   // rows of npc_walk.png (never the hero's own look)
    const p = rndPt(),
      q = rndPt();
    return {
      r,
      x: p[0],
      y: p[1],
      tx: q[0],
      ty: q[1],
      v: .8 + Math.random() * .6,
      w: Math.random() * 60,
      dir: 0,
      ph: Math.random() * 6
    }
  })
}

function exitMarket() {
  stopTap();
  scene = 'street';
  shop = null;
  sellOpen = false;
  P.x = GATE_X;
  P.y = 175;
  camX = Math.max(0, Math.min(WW - W, GATE_X - W / 2));
  P.dir = 0;
  for (const k in keys) keys[k] = 0
}

function openShop(i) {
  const s = SHOPS[i],
    sk = CITIES[cityI].seen;
  if (sk[s.k] !== day) {
    if (energy < 3) {
      say('Hết năng lượng để đi săn! Nghỉ một lát nhé.');
      return
    }
    energy -= 3;
    sk[s.k] = day
  }
  shop = i;
  sel = 0;
  qty = 1
}

function buy(s, i, n) {
  n = n || 1;
  const it = s.items[i],
    a = ask(s, i),
    v = val(s, i),
    tot = a * n;
  if (coins < tot) {
    say('Không đủ tiền để mua ' + it[0] + '!');
    return
  }
  if (!addBag(it[0], it[1], n, a, v, s.cat)) return;
  coins -= tot;
  if (a <= v * .7) quest.cheap += n;
  say('Đã mua ' + n + ' × ' + it[0] + ' (−' + fmt(tot) + ' ₫)');
  qty = 1;
  chk()
}

function haggle() {
  const s = SHOPS[shop],
    d = dl(s)[sel];
  if (d.h) {
    say('Món này hôm nay chủ quầy không mặc cả thêm nữa!');
    return
  }
  if (energy < 5) {
    say('Không đủ năng lượng để mặc cả!');
    return
  }
  energy -= 5;
  d.h = 1;
  if (Math.random() < .55) {
    d.m *= .85;
    quest.hag++;
    say('Mặc cả thành công! Giảm 15%');
    chk()
  } else say('Chủ quầy không chịu giảm giá...')
}

function updateMarket() {
  t++;
  for (const n of mnpcs) {
    if (n.w > 0) {
      n.w--;
      continue
    }
    const dx = n.tx - n.x,
      dy = n.ty - n.y,
      d = Math.hypot(dx, dy);
    if (d < 5) {
      const q = rndPt();
      n.tx = q[0];
      n.ty = q[1];
      n.w = 40 + Math.random() * 120;
      continue
    }
    const nx = n.x + dx / d * n.v,
      ny = n.y + dy / d * n.v;
    if (inPoly(nx, ny)) {
      n.x = nx;
      n.y = ny
    } else {
      const q = rndPt();
      n.tx = q[0];
      n.ty = q[1]
    }
    n.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0)
  }
  if (shop !== null) return;
  let dx = 0,
    dy = 0;
  if (keys.a || keys.arrowleft) dx = -1;
  if (keys.d || keys.arrowright) dx = 1;
  if (keys.w || keys.arrowup) dy = -1;
  if (keys.s || keys.arrowdown) dy = 1;
  let tapMv = false;
  if (dx || dy) stopTap();
  else if (tapPath) {
    const v = tapVec(MP);
    if (v) {
      dx = v[0];
      dy = v[1];
      tapMv = true
    }
  }
  if (dx || dy) {
    const sp = 3 / Math.hypot(dx, dy),
      tx = MP.x + dx * sp,
      ty = MP.y + dy * sp,
      ox = MP.x,
      oy = MP.y;
    if (inPoly(tx, ty)) {
      MP.x = tx;
      MP.y = ty
    } else if (inPoly(tx, MP.y)) MP.x = tx;
    else if (inPoly(MP.x, ty)) MP.y = ty;
    MP.dir = tapMv ? faceDir(dx, dy) : dx < 0 ? 1 : dx > 0 ? 2 : dy < 0 ? 3 : 0;
    if (tapMv) {
      if (Math.hypot(MP.x - ox, MP.y - oy) < .5) {
        if (++tapStuck > 20) tapRepath(MP)
      } else tapStuck = 0
    }
    MP.s += .17
  } else MP.s = 0
}

function nav(x, y, w, h) {
  R(x, y, w, h, '#c9a063');
  R(x + 2, y + 2, w - 4, h - 4, '#16212f')
}

function npcM(n, mv) {
  // market walkers: same npc_walk.png sheet as the street, drawn 1.25x (market art is bigger). n.dir: 0 down,1 left,2 right,3 up
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath();
  ctx.ellipse(n.x, n.y, 22, 6, 0, 0, 7);
  ctx.fill();
  walkerDraw(n.r, n.x, n.y + 2, n.dir, Math.floor((t + n.ph * 7) / 8), mv, 1.25)
}

function playerM() {
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath();
  ctx.ellipse(MP.x, MP.y, 22, 7, 0, 0, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,90,.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(MP.x, MP.y, 30, 10, 0, 0, 7);
  ctx.stroke();
  tapRing(1.4);
  walkerDraw(chRow, MP.x, MP.y + 2, MP.s > 0 ? MP.dir : 0, Math.floor(MP.s), MP.s > 0, 1.25)
}

// ======================================================================
// 3h. MARKET HUD + SHOP (BUY) MODAL
// ======================================================================
function tlHud(w) {
  nav(14, 14, w, 90);
  R(22, 22, 64, 76, '#2a3b52');
  heroFace(30, 28, 48, 49);
  txt(pName + ' - Lv. 3', 112, 36, '#fff', 15);
  txt('HP', 112, 57, '#ccd6e6', 11);
  R(138, 52, 112, 10, '#4a1a1a');
  R(138, 52, 112 * hearts / 5, 10, '#d8312f');
  txt('EP', 112, 75, '#ccd6e6', 11);
  R(138, 70, 112, 10, '#1a2f4a');
  R(138, 70, 112 * energy / MAXE, 10, '#2e9be0');
  C(120, 92, 7, '#f0b429');
  txt(fmt(coins) + ' ₫', 134, 92, '#ffd34d', 14);
  nav(16, 98, 170, 32);
  txt('NGÀY ' + day + ' • ' + clockS(), 26, 114, '#fff', 11)
}

function questPanel(x, y, w) {
  nav(x, y, w, 100);
  txt('MỤC TIÊU KHỞI NGHIỆP:', x + 12, y + 17, '#ffd34d', 12);
  const q = quest,
    pf = profit();
  [
    ['Mua 5 món giá rẻ (' + Math.min(q.cheap, 5) + '/5)', q.cheap >= 5],
    ['Mặc cả thành công (' + Math.min(q.hag, 2) + '/2)', q.hag >= 2],
    ['Lãi dự kiến 50k (' + fmt(Math.max(0, Math.min(pf, 50000))) + ')', pf >= 50000]
  ].forEach((a, i) => {
    C(x + 18, y + 42 + i * 22, 5, a[1] ? '#4ad66d' : '#f0b429');
    txt(a[0], x + 30, y + 42 + i * 22, '#fff', 12)
  })
}

function hotbar(bx, by, bw, bh, sx, sy, sw, sh, pitch, fs) {
  nav(bx, by, bw, bh);
  for (let i = 0; i < 10; i++) {
    const x = sx + i * pitch;
    R(x, sy, sw, sh, '#0e1620');
    R(x + 2, sy + 2, sw - 4, sh - 4, '#2a3b52');
    txt(String(i + 1 === 10 ? 0 : i + 1), x + 3, sy + 8, '#9fb0c8', 9);
    const b = bag[i];
    if (b) {
      ctx.font = fs + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(b.e, x + sw / 2, sy + sh / 2 + 2);
      if (b.c > 1) txt('x' + b.c, x + sw - 3, sy + sh - 6, '#fff', 10, 'right')
    }
  }
}

function mhud() {
  tlHud(244);
  questPanel(1112, 201, 218);
  hotbar(380, 654, 584, 102, 398, 664, 46, 52, 54, 26);
  txt('Xe đẩy ' + units() + '/' + CAP + '  •  Lãi dự kiến: ' + (profit() >= 0 ? '+' : '') + fmt(profit()) + ' ₫' + (touchMode ? '  •  Chạm để di chuyển' : '  •  [WASD] Di chuyển  •  [Esc] Ra phố'), 672, 736, '#e8d9a8', 12, 'center');
  nav(580, 18, 184, 34);
  txt('← Ra phố (Esc)', 672, 35, '#fff', 14, 'center');
  nav(776, 18, 150, 34);
  txt('🗺 Bản đồ (M)', 851, 35, '#fff', 13, 'center');
  nav(938, 18, 160, 34);
  txt('💰 Bán hàng (B)', 1018, 35, '#ffd34d', 13, 'center');
  if (toastT > 0) {
    ctx.globalAlpha = Math.min(1, toastT / 30);
    nav(420, 610, 504, 36);
    txt(toast, 672, 628, '#fff', 14, 'center');
    ctx.globalAlpha = 1
  }
}

function wrapT(s, x, y, w, lh, c, sz) {
  ctx.font = sz + 'px sans-serif';
  ctx.fillStyle = c;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  let line = '',
    yy = y;
  for (const wd of s.split(' ')) {
    const tt = line ? line + ' ' + wd : wd;
    if (ctx.measureText(tt).width > w && line) {
      ctx.fillText(line, x, yy);
      line = wd;
      yy += lh
    } else line = tt
  }
  ctx.fillText(line, x, yy)
}

function wood2(x, y, w, h) {
  R(x, y, w, h, '#2a180a');
  R(x + 3, y + 3, w - 6, h - 6, '#8a5a2c');
  R(x + 7, y + 7, w - 14, h - 14, '#6b4220');
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 9, y + 9, w - 18, h - 18)
}

function box(x, y, w, h, f, b) {
  R(x, y, w, h, b || '#2a180a');
  R(x + 2, y + 2, w - 4, h - 4, f || '#4a2c14')
}

function drawShop() {
  const s = SHOPS[shop],
    it = s.items[sel],
    tot = ask(s, sel) * qty,
    ok = coins >= tot && units() + qty <= CAP;
  ctx.drawImage(SBG, 0, 0, 1344, 756);
  ctx.fillStyle = s.tint;
  ctx.fillRect(0, 0, 1344, 756);
  fillTint();
  tlHud(308);
  questPanel(1136, 176, 200);
  hotbar(450, 702, 444, 54, 462, 708, 38, 42, 42, 22);
  wood2(325, 148, 695, 512);
  box(418, 150, 516, 44, '#5a3718');
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 2;
  ctx.strokeRect(421, 153, 510, 38);
  txt(s.title, 676, 172, '#ffd98a', 18, 'center');
  R(972, 158, 30, 30, '#c0392b');
  ctx.strokeStyle = '#ffd98a';
  ctx.strokeRect(972, 158, 30, 30);
  txt('✕', 987, 174, '#fff', 16, 'center');
  box(550, 200, 240, 32, '#3a2210');
  txt('TÚI TIỀN CỦA ' + pName + ': ' + fmt(coins) + ' ₫', 670, 216, '#ffd98a', 14, 'center');
  box(344, 248, 324, 362, '#3a2210');
  txt('DANH MỤC MẶT HÀNG', 506, 265, '#ffd98a', 13, 'center');
  s.items.forEach((o, i) => {
    const y = 282 + i * 54,
      on = i === sel;
    R(354, y, 300, 48, on ? '#f0b429' : '#2a180a');
    R(356, y + 2, 296, 44, on ? '#8a5a24' : '#5a3718');
    box(360, y + 5, 38, 38, '#2a180a', '#1a0e05');
    ctx.font = '24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(o[1], 379, y + 25);
    const a = ask(s, i),
      v = val(s, i),
      rt = a / v,
      tg = dl(s)[i].rare ? '⭐ HÀNG HIẾM' : (rt <= .7 ? '🔥 GIÁ RẺ −' + Math.round((1 - rt) * 100) + '%' : (rt > 1 ? 'ĐẮT +' + Math.round((rt - 1) * 100) + '%' : ''));
    txt(o[0], 408, y + (tg ? 16 : 24), '#fff', 14);
    if (tg) txt(tg, 408, y + 34, (rt <= .7 || dl(s)[i].rare) ? '#6dff8c' : '#ff8a7a', 9);
    txt(fmt(a) + ' ₫', 642, y + (tg ? 16 : 24), '#ffd98a', 14, 'right')
  });
  box(684, 250, 74, 86, '#2a180a', '#1a0e05');
  ctx.save();
  ctx.beginPath();
  ctx.rect(688, 254, 66, 78);
  ctx.clip();
  R(688, 254, 66, 78, '#d8c8a0');
  ctx.drawImage(NS, 24, s.row * 108 + 8, 52, 56, 688, 262, 66, 70);
  ctx.restore();
  R(766, 250, 232, 86, '#8a5a2c');
  R(768, 252, 228, 82, '#f8ecd0');
  txt(s.vendor + ':', 778, 266, '#7a2a1a', 13);
  wrapT('“' + s.greet + '”', 778, 278, 210, 15, '#3a2210', 12);
  box(683, 348, 316, 262, '#4a2c14', '#2a180a');
  box(696, 360, 74, 74, '#2a180a', '#1a0e05');
  ctx.font = '44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(it[1], 733, 399);
  txt(it[0].toUpperCase(), 784, 374, '#ffd98a', 14);
  wrapT(it[3], 784, 388, 206, 16, '#f0e0c0', 12);
  txt('Giá thị trường: ' + fmt(val(s, sel)) + ' ₫', 697, 446, '#f0e0c0', 12);
  const pr = val(s, sel) - ask(s, sel);
  txt('Lãi dự kiến/món: ' + (pr >= 0 ? '+' : '') + fmt(pr) + ' ₫ (' + (pr >= 0 ? '+' : '') + Math.round(pr / ask(s, sel) * 100) + '%)', 697, 462, pr > 0 ? '#6dff8c' : '#ff8a7a', 12);
  R(696, 474, 290, 2, '#2a180a');
  txt('Số lượng:', 697, 498, '#fff', 14);
  box(774, 484, 28, 28, '#6b4220');
  txt('−', 788, 498, '#fff', 16, 'center');
  box(806, 484, 54, 28, '#2a180a');
  txt(String(qty).padStart(2, '0'), 833, 498, '#fff', 15, 'center');
  box(864, 484, 28, 28, '#6b4220');
  txt('+', 878, 498, '#fff', 16, 'center');
  txt('Tổng cộng:', 697, 541, '#fff', 14);
  txt(fmt(tot) + ' ₫', 985, 541, '#ffd98a', 17, 'right');
  const hg = !dl(s)[sel].h && energy >= 5;
  R(696, 563, 128, 38, hg ? '#4aa0e0' : '#666');
  R(698, 565, 124, 34, hg ? '#1f5a8a' : '#3a3a3a');
  txt('[H] MẶC CẢ −5⚡', 760, 582, hg ? '#d8efff' : '#aaa', 12, 'center');
  R(832, 563, 154, 38, ok ? '#f0b429' : '#666');
  R(834, 565, 150, 34, ok ? '#8a5a10' : '#3a3a3a');
  txt('[ENTER] MUA', 909, 582, ok ? '#ffe9a8' : '#aaa', 14, 'center');
  {
    const o = CITIES[cityI].own[s.k];
    let lab, col;
    if (!s.fran) {
      lab = 'Không nhượng quyền';
      col = '#555'
    } else if (o === undefined) {
      lab = '🏪 NHƯỢNG QUYỀN −' + fmt(s.fran.fee) + '₫ [F]';
      col = coins >= s.fran.fee ? '#2e9b4a' : '#666'
    } else {
      lab = '🏪 ' + PLANS[o].n + ' [F đổi]';
      col = '#b8741a'
    }
    R(800, 200, 200, 32, '#2a180a');
    R(802, 202, 196, 28, col);
    txt(lab, 900, 216, '#fff', 11, 'center')
  }
  if (toastT > 0) txt(toast, 672, 623, '#8dffa8', 12, 'center');
  txt('[↑/↓] Chọn  •  [-/+] Số lượng  •  [H] Mặc cả  •  [ENTER] Mua  •  [ESC] Rời quầy', 672, 643, '#ffd98a', 12, 'center')
}

// ======================================================================
// 3i. MARKET DRAW
// ======================================================================
function drawMarket() {
  ctx.imageSmoothingEnabled = true;
  ctx.save();
  ctx.scale(K, K);
  if (shop !== null) {
    drawShop();
    ctx.restore();
    ctx.textAlign = 'left';
    return
  }
  ctx.drawImage(MBG, 0, 0);
  mkFx();
  if (hover >= 0 && shop === null) {
    const s = SHOPS[hover];
    ctx.strokeStyle = 'rgba(255,220,100,.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(s.r[0], s.r[1], s.r[2] - s.r[0], s.r[3] - s.r[1]);
    ctx.fillStyle = 'rgba(255,220,100,.12)';
    ctx.fillRect(s.r[0], s.r[1], s.r[2] - s.r[0], s.r[3] - s.r[1]);
    nav((s.r[0] + s.r[2]) / 2 - 110, s.r[1] + 8, 220, 28);
    txt('🛒 ' + s.n, (s.r[0] + s.r[2]) / 2, s.r[1] + 23, '#fff', 14, 'center')
  }
  for (const s of SHOPS) {
    const n = cheapN(s);
    if (n > 0) {
      nav(s.r[0] + 10, s.r[1] + 10, 76, 26);
      txt('🔥 ' + n + ' rẻ', s.r[0] + 48, s.r[1] + 23, '#6dff8c', 12, 'center')
    }
  }

  [{
    y: MP.y,
    f: playerM
  }, ...mnpcs.map(n => ({
    y: n.y,
    f: () => npcM(n, n.w <= 0)
  }))].sort((a, b) => a.y - b.y).forEach(o => o.f());
  fillTint();
  mhud();
  if (sellOpen) drawSell();
  ctx.restore();
  ctx.textAlign = 'left'
}

function hint() {
  if (state !== 'play') return;
  ctx.save();
  ctx.scale(1.5, 1.5);
  const hx = (GATE_X - camX) / 1.5;
  if (hx < -100 || hx > HW + 100) {
    ctx.restore();
    return
  }
  nav(hx - 100, 170 / 1.5, 200, 26);
  txt('▶ Bấm vào cổng chợ để vào', hx, 170 / 1.5 + 13, '#fff', 12, 'center');
  ctx.restore();
  ctx.textAlign = 'left'
}

// ======================================================================
// 4. MAIN UPDATE / DRAW DISPATCH + INPUT HANDLERS + LOOP
// ======================================================================
function update() {
  if (picking) {
    t++;
    return
  }
  if (needDay) {
    needDay = 0;
    CITIES.forEach(c => {
      c.own = {};
      c.seen = {}
    });
    totalProfit = 0;
    newDay();
    spawnStreet()
  }
  if (shop === null && scene !== 'map' && !sellOpen) {
    dayT++;
    if (dayT >= DAYLEN) {
      dayT = 0;
      dayChange()
    }
  }
  if (t % 120 === 0 && energy < MAXE) energy++;
  if (toastT > 0) toastT--;
  if (scene === 'map') return;
  if (scene === 'market') updateMarket();
  else {
    updateStreet();
    if (state === 'play' && P.x > GATE[0] && P.x < GATE[2] && P.y < 150) enterMarket()
  }
}

function draw() {
  if (picking) drawPick();
  else if (scene === 'map') drawMap();
  else if (scene === 'market') drawMarket();
  else {
    drawStreet();
    hint();
    streetToast()
  }
}
cv.addEventListener('pointerdown', e => {
  const r = cv.getBoundingClientRect(),
    cx = (e.clientX - r.left) / r.width * W,
    cy = (e.clientY - r.top) / r.height * H,
    tapOk = e.pointerType !== 'mouse';
  if (touchMode !== tapOk) {
    touchMode = tapOk;
    setHow()
  }
  if (picking) {
    pickClick(cx, cy);
    return
  }
  if (scene === 'map') {
    mapClick(cx, cy);
    return
  }
  if (scene === 'street') {
    if (state === 'play' && Math.hypot(cx - 45, cy - 46.5) <= 28) {
      bagOpen = !bagOpen;
      return
    }
    if (cx >= (HW / 2 - 60) * 1.5 && cx <= (HW / 2 + 60) * 1.5 && cy >= 34 * 1.5 && cy <= 56 * 1.5) {
      openMap();
      return
    }
    if (state === 'play' && cy > 230 && cy < 330 && (cx < 56 && camX > 2 || cx > W - 56 && camX < WW - W - 2)) {
      const dxm = cx < 56 ? -520 : 520;
      tapStart(P, Math.max(30, Math.min(WW - 30, P.x + dxm)), P.y, (x, y) => x > 14 && x < WW - 14 && y > 0 && y < H - 6 && !solid(x, y), 8, WW, H);
      return
    }
    if (state === 'play' && cx + camX > GATE[0] && cx + camX < GATE[2] && cy > GATE[1] && cy < GATE[3] + 20) {
      enterMarket();
      return
    }
    if (tapOk && state === 'play' && !hudTap(cx, cy)) tapStart(P, cx + camX, cy, (x, y) => x > 14 && x < WW - 14 && y > 0 && y < H - 6 && !solid(x, y), 8, WW, H);
    return
  }
  const x = cx / K,
    y = cy / K;
  if (sellOpen) {
    sellClick(x, y);
    return
  }
  if (shop !== null) {
    const s = SHOPS[shop];
    if (x > 972 && x < 1002 && y > 158 && y < 188) {
      shop = null;
      return
    }
    if (x > 800 && x < 1000 && y > 200 && y < 232) {
      franchiseAct();
      return
    }
    s.items.forEach((o, i) => {
      const ry = 282 + i * 54;
      if (x > 354 && x < 654 && y > ry && y < ry + 48) {
        sel = i;
        qty = 1
      }
    });
    if (x > 774 && x < 802 && y > 484 && y < 512) qty = Math.max(1, qty - 1);
    if (x > 864 && x < 892 && y > 484 && y < 512) qty = Math.min(9, qty + 1);
    if (x > 696 && x < 824 && y > 563 && y < 601) haggle();
    if (x > 832 && x < 986 && y > 563 && y < 601) buy(s, sel, qty);
    if (x < 325 || x > 1020 || y < 148 || y > 660) shop = null;
    return
  }
  if (x > 580 && x < 764 && y > 18 && y < 52) {
    exitMarket();
    return
  }
  if (x > 776 && x < 926 && y > 18 && y < 52) {
    openMap();
    return
  }
  if (x > 938 && x < 1098 && y > 18 && y < 52) {
    openSell();
    return
  }
  const i = SHOPS.findIndex(s => x > s.r[0] && x < s.r[2] && y > s.r[1] && y < s.r[3]);
  if (i >= 0) openShop(i);
  else if (tapOk && !hudTap(cx, cy)) tapStart(MP, x, y, inPoly, 8, 1344 + 20, 756 + 20)
});
cv.addEventListener('pointermove', e => {
  const r = cv.getBoundingClientRect(),
    cx = (e.clientX - r.left) / r.width * W,
    cy = (e.clientY - r.top) / r.height * H;
  if (scene === 'street') {
    cv.style.cursor = (state === 'play' && cx + camX > GATE[0] && cx + camX < GATE[2] && cy > GATE[1] && cy < GATE[3] + 20) ? 'pointer' : 'default';
    return
  }
  const x = cx / K,
    y = cy / K;
  hover = shop !== null ? -1 : SHOPS.findIndex(s => x > s.r[0] && x < s.r[2] && y > s.r[1] && y < s.r[3]);
  cv.style.cursor = (hover >= 0 || (x > 580 && x < 764 && y > 18 && y < 52) || shop !== null) ? 'pointer' : 'default'
});
addEventListener('keydown', e => {
  if (scene !== 'market' || sellOpen) return;
  if (e.key === 'Escape') {
    shop !== null ? shop = null : exitMarket();
    return
  }
  if (shop !== null) {
    const s = SHOPS[shop];
    if (e.key === 'ArrowUp') {
      sel = (sel + s.items.length - 1) % s.items.length;
      qty = 1;
      return
    }
    if (e.key === 'ArrowDown') {
      sel = (sel + 1) % s.items.length;
      qty = 1;
      return
    }
    if (e.key === 'ArrowLeft' || e.key === '-') {
      qty = Math.max(1, qty - 1);
      return
    }
    if (e.key === 'ArrowRight' || e.key === '+' || e.key === '=') {
      qty = Math.min(9, qty + 1);
      return
    }
    if (e.key === 'Enter') {
      buy(s, sel, qty);
      return
    }
    if (e.key === 'h' || e.key === 'H') {
      haggle();
      return
    }
    const k = parseInt(e.key);
    if (k >= 1 && k <= s.items.length) {
      sel = k - 1;
      qty = 1
    }
    return
  }
  const n = parseInt(e.key);
  if (!(n >= 1)) return;
  if (n <= SHOPS.length) openShop(n - 1)
});

// Fixed 60 updates/sec regardless of monitor refresh rate (120/144Hz safe).
let lastTs = 0,
  acc = 0;

// ======================================================================
// 4a. CHARACTER SELECT (shown on load). Slots beyond CHARS.length are drawn as locked 'coming soon' cards.
// ======================================================================
const PK = {
  w: 220,
  h: 300,
  g: 30,
  y: 190,
  n: 4
};
PK.x0 = (W - (PK.n * PK.w + (PK.n - 1) * PK.g)) / 2;
const pkx = i => PK.x0 + i * (PK.w + PK.g),
  PBTN = [490, 555, 220, 56];

function pickStart() {
  chRow = CHARS[pickI].row;
  pName = CHARS[pickI].name;
  picking = false;
  heroSwap();
  for (const k in keys) keys[k] = 0
}

function pickKey(k) {
  k = k.toLowerCase();
  const n = CHARS.length;
  if (k === 'arrowleft' || k === 'a') pickI = (pickI + n - 1) % n;
  else if (k === 'arrowright' || k === 'd') pickI = (pickI + 1) % n;
  else if (k >= '1' && k <= String(n)) pickI = +k - 1;
  else if (k === 'enter' || k === ' ') pickStart()
}

function pickClick(cx, cy) {
  for (let i = 0; i < CHARS.length; i++)
    if (cx > pkx(i) && cx < pkx(i) + PK.w && cy > PK.y && cy < PK.y + PK.h) {
      if (pickI === i) pickStart();
      else pickI = i;
      return
    }
  if (cx > PBTN[0] && cx < PBTN[0] + PBTN[2] && cy > PBTN[1] && cy < PBTN[1] + PBTN[3]) pickStart()
}

function drawPick() {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(BG, Math.round(GATE_X - W / 2), 0, W, H, 0, 0, W, H);
  R(0, 0, W, H, 'rgba(10,16,28,.78)');
  txt('CHỌN NHÂN VẬT', W / 2, 96, '#ffd98a', 44, 'center');
  txt('Chọn người sẽ đi săn hàng, mở shop và làm giàu ở Phố Pixel', W / 2, 142, '#ccd6e6', 17, 'center');
  for (let i = 0; i < PK.n; i++) {
    const x = pkx(i),
      c = CHARS[i],
      on = c && i === pickI;
    R(x - 3, PK.y - 3, PK.w + 6, PK.h + 6, on ? '#ffd98a' : '#6b4a26');
    R(x, PK.y, PK.w, PK.h, on ? '#2a3b52' : '#16212f');
    if (!c) {
      txt('?', x + PK.w / 2, PK.y + 150, '#3b4b63', 90, 'center');
      txt('Sắp ra mắt', x + PK.w / 2, PK.y + 262, '#7d8ba3', 16, 'center');
      continue
    }
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath();
    ctx.ellipse(x + PK.w / 2, PK.y + 196, 56, 12, 0, 0, 7);
    ctx.fill();
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    const f = on ? FSEQ[Math.floor(t / 10) % 4] : 1;
    ctx.drawImage(NW, f * NWC, c.row * NWH, NWC, NWH, x + PK.w / 2 - NWC * 1.1, PK.y + 200 - NWH * 2.2, NWC * 2.2, NWH * 2.2);
    ctx.restore();
    txt(c.name, x + PK.w / 2, PK.y + 232, on ? '#fff' : '#ccd6e6', 24, 'center');
    txt(c.title, x + PK.w / 2, PK.y + 256, '#ffd98a', 14, 'center');
    txt(c.desc, x + PK.w / 2, PK.y + 279, '#9fb0c8', 12, 'center')
  }
  nav(PBTN[0], PBTN[1], PBTN[2], PBTN[3]);
  txt('▶ BẮT ĐẦU', PBTN[0] + PBTN[2] / 2, PBTN[1] + 29, '#fff', 22, 'center');
  txt('← → hoặc bấm để chọn  •  Enter để vào game', W / 2, 640, '#9fb0c8', 14, 'center')
}

function loop(ts) {
  acc += Math.min(100, ts - lastTs);
  lastTs = ts;
  while (acc >= 1000 / 60) {
    update();
    acc -= 1000 / 60
  }
  draw();
  requestAnimationFrame(loop)
}
requestAnimationFrame(ts => {
  lastTs = ts;
  loop(ts)
});