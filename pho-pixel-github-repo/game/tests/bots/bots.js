// In-page QA bots for Pixel Tycoon. Injected after the game script (shares its global scope) by run_bots.py.
// Each bot plays the REAL game code with a seeded Math.random, calls invariants every tick, and files bugs into window.__R.
(function () {
  const R = window.__R = { bugs: {}, stats: {}, log: [] };
  const bug = (id, title, sev, detail) => {
    const b = R.bugs[id] || (R.bugs[id] = { id, title, sev, count: 0, examples: [] });
    b.count++; if (b.examples.length < 3) b.examples.push(typeof detail === 'string' ? detail : JSON.stringify(detail));
  };
  const rngSeed = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  let rnd = Math.random;
  const ri = n => Math.floor(rnd() * n), pick = a => a[ri(a.length)];
  const kd = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k })), ku = k => window.dispatchEvent(new KeyboardEvent('keyup', { key: k }));
  const clickAt = (x, y) => { const r = cv.getBoundingClientRect(); cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + x / W * r.width, clientY: r.top + y / H * r.height, bubbles: true })); };
  const safe = (tag, f) => { try { return f(); } catch (e) { bug('exception:' + (e.message || e).slice(0, 80), 'Exception thrown in game code (' + tag + ')', 'high', String(e.stack || e).split('\n').slice(0, 4).join(' | ')); return undefined; } };

  function fresh(seed, hero) {
    Math.random = rnd = rngSeed(seed);
    for (const k in keys) keys[k] = 0;
    lastDay = 0; picking = true; pickI = hero; scene = 'street'; sellOpen = false; shop = null;
    reset(); pickStart(); update();
  }

  // ------------------------------------------------------------------ invariants
  let lastDay = 0;
  function inv(tag) {
    for (const [k, v] of Object.entries({ coins, energy, day, dayT, hearts })) if (!Number.isFinite(v)) bug('nan_' + k, k + ' is NaN/Infinity', 'high', tag);
    if (coins < 0) bug('neg_coins', 'Coins went negative', 'high', tag + ' coins=' + coins);
    if (energy < 0 || energy > MAXE) bug('energy_range', 'Energy outside 0..MAXE', 'medium', tag + ' energy=' + energy);
    if (hearts < 0 || hearts > 5) bug('hearts_range', 'Hearts outside 0..5', 'medium', tag + ' hearts=' + hearts);
    if (day < lastDay) bug('day_backwards', 'Day counter went backwards', 'high', tag); lastDay = day;
    if (units() > CAP) bug('bag_over_cap', 'Cart holds more than CAP items', 'high', tag + ' units=' + units());
    for (const b of bag) if (!(b.c > 0) || !Number.isInteger(b.c) || !Number.isFinite(b.cost) || !Number.isFinite(b.vsum) || b.cost < -1 || b.vsum < -1) bug('bag_lot_invalid', 'Invalid cart lot', 'high', JSON.stringify(b));
    if (sellOpen && scene !== 'market') bug('sell_open_outside_market', 'Sell dialog open outside the market', 'medium', tag + ' scene=' + scene);
    if (shop !== null && scene !== 'market') bug('shop_open_outside_market', 'Shop modal open outside the market', 'medium', tag + ' scene=' + scene);
    if (scene === 'street') {
      if (!Number.isFinite(P.x) || !Number.isFinite(P.y)) bug('nan_player', 'Player position NaN', 'high', tag);
      else {
        if (solid(P.x, P.y)) bug('player_in_solid', 'Player stands inside an obstacle', 'high', tag + ' @' + Math.round(P.x) + ',' + Math.round(P.y));
        if (P.x < 0 || P.x > W || P.y < 0 || P.y > H) bug('player_oob', 'Player outside the street', 'high', tag);
      }
      for (const n of npcs) {
        if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) bug('nan_npc', 'Street NPC position NaN', 'high', tag);
        if (n[n.ax] < n.mn - 1 || n[n.ax] > n.mx + 1) bug('npc_oob', 'Street NPC left its patrol range', 'medium', tag);
        if (solid(n.x, n.y)) bug('npc_in_solid', 'Street NPC walks through an obstacle', 'low', 'row ' + n.k + ' @' + Math.round(n.x) + ',' + Math.round(n.y));
        if (n.k === chRow) bug('npc_clone_of_hero', 'A street NPC has the same look as the hero', 'low', tag + ' row=' + n.k);
      }
      for (const v of veh) {
        if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) bug('nan_vehicle', 'Vehicle position NaN', 'high', tag);
        if (v.lane !== undefined) for (const o of veh) if (o !== v && o.lane === v.lane && v.x < o.x + o.im.width && o.x < v.x + v.im.width) bug('veh_overlap', 'Two vehicles overlap in the same lane', 'medium', 'lane ' + v.lane + ' ' + Math.round(v.x) + ' vs ' + Math.round(o.x));
      }
    }
    if (scene === 'market') {
      if (!inPoly(MP.x, MP.y)) bug('player_off_walkable', 'Market player outside walkable polygon', 'high', tag);
      for (const n of mnpcs) { if (!inPoly(n.x, n.y)) bug('mnpc_off_walkable', 'Market NPC outside walkable polygon', 'medium', tag); if (n.r === chRow) bug('mnpc_clone_of_hero', 'A market NPC has the same look as the hero', 'low', tag); }
    }
  }
  const step = (tag, doDraw) => { if (state === 'lose') lastDay = 0; safe(tag + ':update', update); inv(tag); if (state === 'lose') lastDay = 0; if (doDraw) safe(tag + ':draw', draw); };

  // ------------------------------------------------------------------ BOT 1: street wanderer (collision + stuck + traffic fairness)
  function wanderer(seed, hero, ticks) {
    fresh(seed, hero); const tag = 'wander#' + seed + '/h' + hero; let hits = 0, loses = 0, resets = 0, heldDir = null, left = 0, stuck = 0, lastPos = [P.x, P.y];
    for (let i = 0; i < ticks; i++) {
      if (left-- <= 0) { for (const k of ['w', 'a', 's', 'd']) keys[k] = 0; heldDir = pick([[], ['w'], ['a'], ['s'], ['d'], ['w', 'a'], ['w', 'd'], ['s', 'a'], ['s', 'd']]); for (const k of heldDir) keys[k] = 1; left = 20 + ri(120); stuck = 0; lastPos = [P.x, P.y]; }
      const h0 = hearts, py = P.y; step(tag, i % 240 === 0);
      if (hearts < h0) { hits++; R.stats.hitY = (R.stats.hitY || []).concat([Math.round(py)]); if (py < 405 || py > 590) bug('unfair_hit', 'Player lost a heart while standing off the road', 'high', tag + ' y=' + Math.round(py)); }
      if (state === 'lose') { loses++; for (const k of ['w', 'a', 's', 'd']) keys[k] = 0; kd('Enter'); ku('Enter'); resets++; inv(tag + ':after-reset'); if (state !== 'play') bug('reset_failed', 'Enter did not restart after losing', 'high', tag); if (picking) bug('reset_returns_to_select', 'Reset after losing shows the select screen again', 'low', tag); }
      if (heldDir && heldDir.length === 1 && Math.hypot(P.x - lastPos[0], P.y - lastPos[1]) < .5) { if (++stuck === 90) R.stats.blockedAt = (R.stats.blockedAt || []).concat([[Math.round(P.x), Math.round(P.y), heldDir[0]]]); } else { stuck = 0; lastPos = [P.x, P.y]; }
    }
    return { hits, loses, resets };
  }

  // ------------------------------------------------------------------ BOT 2: explorer (reachability by BFS using the game's own movement rules)
  function bfsStreet() {
    const S = 6, seen = new Set(), q = [[480, 640]], key = (x, y) => Math.round(x / S) + ',' + Math.round(y / S); seen.add(key(480, 640));
    while (q.length) {
      const [x, y] = q.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let nx = x, ny = y; const tx = x + dx * S, ty = y + dy * S;
        if (dx && tx > 14 && tx < W - 14 && !solid(tx, y)) nx = tx; if (dy && ty < H - 6 && !solid(x, ty)) ny = ty;
        if ((nx !== x || ny !== y) && !seen.has(key(nx, ny))) { seen.add(key(nx, ny)); q.push([nx, ny]); }
      }
    }
    return seen;
  }
  function explorer() {
    fresh(7, 0); const seen = bfsStreet(); const has = (x, y) => { for (let dx = -6; dx <= 6; dx += 6) for (let dy = -6; dy <= 6; dy += 6) if (seen.has(Math.round((x + dx) / 6) + ',' + Math.round((y + dy) / 6))) return true; return false; };
    R.stats.streetReachableCells = seen.size;
    if (!has(600, 40)) bug('gate_unreachable', 'Market gate (alley end) unreachable on foot', 'high', 'BFS');
    let bad = 0, total = 0, hidden = 0;
    for (let rep = 0; rep < 120; rep++) { safe('spawn', spawnStreet); for (const o of items) {
      total++; if (![[0, 0], [0, 30], [0, 40], [0, 50]].some(([dx, dy]) => has(o.x + dx, o.y + dy + 0))) { bad++; bug('item_unreachable', 'Street pickup spawned where the player cannot reach it', 'medium', Math.round(o.x) + ',' + Math.round(o.y)); }
      if (o.x > 370 && o.x < 830 && o.y > 590) { hidden++; } } }
    if (hidden) bug('item_under_hud', 'Street pickups can spawn underneath the bottom hotbar HUD (invisible)', 'medium', hidden + ' of ' + total + ' spawns in 120 days');
    R.stats.itemSpawnsChecked = total;
    // market
    const Ms = 8, ms = new Set(), mq = [[560, 610]], mk = (x, y) => Math.round(x / Ms) + ',' + Math.round(y / Ms); ms.add(mk(560, 610));
    while (mq.length) { const [x, y] = mq.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx * Ms, ny = y + dy * Ms; if (inPoly(nx, ny) && !ms.has(mk(nx, ny))) { ms.add(mk(nx, ny)); mq.push([nx, ny]); } } }
    R.stats.marketReachableCells = ms.size; let polyCells = 0; for (let x = 0; x < 1200; x += Ms) for (let y = 0; y < 675; y += Ms) if (inPoly(x, y)) polyCells++;
    if (ms.size < polyCells * .97) bug('market_disconnected', 'Walkable market polygon has disconnected pockets', 'medium', ms.size + '/' + polyCells);
    const exitY = [...ms].map(s => +s.split(',')[1] * Ms); R.stats.marketMinY = Math.min(...exitY);
  }

  // ------------------------------------------------------------------ BOT 3: traders (economy + softlocks + exploits)
  function shopRun(buyMax, haggleOn) {
    if (scene === 'street') enterMarket();
    for (let si = 0; si < SHOPS.length; si++) {
      safe('openShop', () => openShop(si)); if (shop === null) continue; const s = SHOPS[si];
      const order = [...s.items.keys()].sort((a, b) => (val(s, b) - ask(s, b)) / ask(s, b) - (val(s, a) - ask(s, a)) / ask(s, a));
      for (const i of order) { sel = i; if (haggleOn && energy >= 5 && ask(s, i) <= val(s, i) * .75) safe('haggle', haggle); for (let g = 0; g < 9; g++) { if (ask(s, i) > val(s, i) * buyMax || units() >= CAP || coins < ask(s, i)) break; const u0 = units(); safe('buy', () => buy(s, i, Math.min(5, CAP - units()))); if (units() === u0) break; } }
      shop = null;
    }
  }
  function sellAll(pct) { openSell(); sPct = pct; for (let k = 0; k < 4 && bag.length; k++) safe('sell', () => sellDo(true)); sellOpen = false; }
  function nextDay() { // fast-forward to day change
    const d0 = day; for (let i = 0; i < DAYLEN + 5 && day === d0; i++) { step('ffwd', false); } }
  function trader(seed, hero, days, opts) {
    fresh(seed, hero); const tag = 'trader#' + seed + '/' + opts.name; const hist = [coins]; let franBought = 0;
    for (let d = 0; d < days; d++) {
      if (opts.travel && d % 2 === 1) { // arbitrage: go to the city with best demand for what we hold
        const best = CITIES.map((c, i) => ({ i, sc: bag.reduce((a, b) => a + (b.vsum / b.c) * b.c * c.dem[b.cat], 0) })).sort((a, b) => b.sc - a.sc)[0]; openMap(); safe('travel', () => travel(best.i)); if (scene === 'map') closeMap(); }
      shopRun(opts.buyMax, true);
      if (opts.franchise) for (let si = 0; si < SHOPS.length; si++) { if (!SHOPS[si].fran) continue; if (CITIES[cityI].own[SHOPS[si].k] === undefined && coins > SHOPS[si].fran.fee * 1.3) { shop = si; safe('fran', franchiseAct); shop = null; franBought++; } }
      sellAll(opts.pct); if (scene === 'market') exitMarket(); nextDay(); hist.push(coins);
    }
    R.stats['econ_' + opts.name] = R.stats['econ_' + opts.name] || []; R.stats['econ_' + opts.name].push({ seed, hero, final: Math.round(coins), hist: hist.filter((_, i) => i % 5 === 0).map(Math.round), franchises: franBought });
  }
  function bankrupt() { // can a broke player recover? (free street pickups)
    fresh(99, 0); coins = 0; bag = []; let ok = 0;
    for (let d = 0; d < 5; d++) { for (const o of [...items]) { P.x = o.x; P.y = Math.min(o.y + 36, H - 8); step('bankrupt', false); } if (bag.length) { enterMarket(); sellAll(100); exitMarket(); } nextDay(); }
    R.stats.bankruptRecoveredCoins = coins; if (coins <= 0) bug('bankrupt_softlock', 'With 0 coins and empty cart the player cannot earn anything', 'high', 'coins=' + coins);
  }

  // ------------------------------------------------------------------ BOT 4: fuzzer (random keys, clicks, scene hops)
  const KEYS = ['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'm', 'b', 'h', 'f', 'Enter', 'Escape', ' ', '1', '2', '3', '4', '5', '6', '7', '9', '0', '+', '-', '=', 'x'];
  function fuzzer(seed, hero, ticks) {
    fresh(seed, hero); const tag = 'fuzz#' + seed; const held = new Set();
    for (let i = 0; i < ticks; i++) {
      const r = rnd();
      if (r < .08) { const k = pick(KEYS); kd(k); held.add(k); } else if (r < .15 && held.size) { const k = pick([...held]); ku(k); held.delete(k); }
      else if (r < .19) clickAt(rnd() * W, rnd() * H);
      else if (r < .195) { safe('enterMarket', enterMarket); } else if (r < .20) { safe('exitMarket', exitMarket); }
      else if (r < .202) { safe('travel', () => travel(ri(CITIES.length))); } else if (r < .204) { coins = Math.max(coins, 400000); energy = Math.max(energy, 30); }
      else if (r < .205 && state === 'play') { hearts = 1; }
      step(tag, i % 7 === 0);
    }
    for (const k of held) ku(k);
  }

  // ------------------------------------------------------------------ BOT 5: soak + perf
  function soak(days) {
    fresh(5, 1); const t0 = performance.now(), lens = []; let ticks = 0;
    for (let d = 0; d < days; d++) { for (let i = 0; i < DAYLEN; i++) { safe('soak', update); ticks++; if (i % 90 === 0) inv('soak'); } if (d % 10 === 0) lens.push([day, items.length, npcs.length, veh.length, bag.length]); }
    R.stats.soak = { ticks, msPerUpdate: +((performance.now() - t0) / ticks).toFixed(4), arrays: lens.slice(0, 12) };
    const ls = lens.map(l => l.slice(1).join()); if (new Set(ls).size > 12) bug('array_growth', 'Entity arrays keep growing over time', 'high', ls.join(' | '));
    let t1 = performance.now(); for (let i = 0; i < 60; i++) draw(); R.stats.drawStreetMs = +((performance.now() - t1) / 60).toFixed(2);
    enterMarket(); t1 = performance.now(); for (let i = 0; i < 60; i++) { update(); draw(); } R.stats.drawMarketMs = +((performance.now() - t1) / 60).toFixed(2); exitMarket();
  }

  // ------------------------------------------------------------------ BOT 6: select-screen + save-less lifecycle checks
  function selectScreen() {
    Math.random = rnd = rngSeed(1); picking = true; pickI = 0; safe('drawPick', draw);
    kd('ArrowRight'); if (pickI !== 1) bug('select_arrow', 'ArrowRight does not change the selection', 'medium', 'pickI=' + pickI);
    kd('ArrowRight'); if (pickI !== 0) bug('select_wrap', 'Selection does not wrap around', 'low', 'pickI=' + pickI);
    kd('2'); if (pickI !== 1) bug('select_digit', 'Key 2 does not select character 2', 'low', 'pickI=' + pickI);
    clickAt(pkx(3) + 20, PK.y + 40); if (!picking || pickI !== 1) bug('select_locked_click', 'Clicking a locked slot changed state', 'medium', 'picking=' + picking + ' pickI=' + pickI);
    clickAt(pkx(0) + 20, PK.y + 40); if (pickI !== 0) bug('select_click', 'Click on card 1 does not select it', 'medium', 'pickI=' + pickI);
    clickAt(PBTN[0] + 10, PBTN[1] + 10); if (picking) bug('select_button', 'Start button does not start the game', 'high', '');
    // hero must change HUD name / look
    if (pName !== CHARS[0].name) bug('select_name', 'Hero name not applied', 'medium', pName);
  }

  window.__bots = { wanderer, explorer, trader, bankrupt, fuzzer, soak, selectScreen, fresh, inv, shopRun, sellAll };

  // ------------------------------------------------------------------ BOT 7: input modes (tap-to-move on touch, keys on PC, mouse never moves)
  function tapBot() {
    const tap = (x, y, type) => { const r = cv.getBoundingClientRect(); cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + x / W * r.width, clientY: r.top + y / H * r.height, pointerType: type, bubbles: true })); };
    const run = n => { for (let i = 0; i < n; i++) step('tap', i % 50 === 0); };
    fresh(21, 0); scene = 'street'; P.x = 480; P.y = 640; P.dir = 0; stopTap();
    // 1. mouse click on the ground must NOT move the hero
    tap(900, 330, 'mouse'); run(200); if (Math.hypot(P.x - 480, P.y - 640) > 1) bug('mouse_moves_hero', 'A mouse click moved the hero (PC must use keys)', 'medium', P.x + ',' + P.y);
    // 2. touch tap walks there, around obstacles, and stops on the spot
    const tests = [[900, 330], [200, 330], [1100, 650], [300, 300], [60, 660], [1000, 640]]; let ok = 0;
    for (const [x, y] of tests) { tap(x, y, 'touch'); run(900); const d = Math.hypot(P.x - x, P.y - y); const nearest = d < 12 || solid(x, y) || (y < 236 && !(x > 520 && x < 680)); if (d < 12) ok++; else if (!nearest) bug('tap_not_arrived', 'Tap-to-move stopped short of a free target', 'high', 'target ' + x + ',' + y + ' got ' + Math.round(P.x) + ',' + Math.round(P.y)); }
    R.stats.tapArrived = ok + '/' + tests.length;
    // 3. tapping a solid spot gets close, never inside
    tap(120, 630, 'touch'); run(900); if (solid(P.x, P.y)) bug('tap_into_solid', 'Tap-to-move ended inside an obstacle', 'high', P.x + ',' + P.y);
    // 4. keyboard cancels an active tap path
    tap(900, 330, 'touch'); run(10); kd('d'); run(2); ku('d'); keys.d = 0; if (tapPath) bug('key_not_cancel_tap', 'Pressing a key does not cancel tap-to-move', 'low', '');
    // 5. HUD taps do not move, map button still opens the map on touch
    stopTap(); tap(600, 640, 'touch'); if (tapPath) bug('hud_tap_moves', 'Tapping the bottom hotbar moves the hero', 'low', ''); tap(600, 65, 'touch'); if (scene !== 'map') bug('touch_map_button', 'Map button does not work with touch', 'high', scene); closeMap();
    // 6. touch on the gate enters the market; market tap-to-move and shop tap
    tap(600, 150, 'touch'); if (scene !== 'market') bug('touch_gate', 'Tapping the market gate does not enter', 'high', scene);
    if (scene === 'market') {
      const tgt = [MP.x - 60, MP.y - 20]; tap(tgt[0] * K, tgt[1] * K, 'touch'); run(300); const d = Math.hypot(MP.x - tgt[0], MP.y - tgt[1]); R.stats.marketTapDist = Math.round(d); if (inPoly(tgt[0], tgt[1]) && d > 10) bug('market_tap_not_arrived', 'Market tap-to-move stopped short', 'high', 'dist=' + Math.round(d));
      const s0 = SHOPS[0]; tap((s0.r[0] + s0.r[2]) / 2 * K, (s0.r[1] + s0.r[3]) / 2 * K, 'touch'); if (shop !== 0 && energy >= 3) bug('touch_shop', 'Tapping a stall does not open it', 'high', 'shop=' + shop);
      shop = null; tap(620 * K, 35 * K, 'touch'); if (scene !== 'street') bug('touch_exit_market', 'Exit button does not work with touch', 'high', scene);
    }
    // 7. random touch spam never throws and never leaves the hero in a wall
    for (let i = 0; i < 400; i++) { tap(rnd() * W, rnd() * H, pick(['touch', 'touch', 'pen'])); run(1 + ri(60)); if (scene === 'map') closeMap(); if (scene === 'market' && rnd() < .05) exitMarket(); if (picking) break; }
  }
  window.__bots.tapBot = tapBot;
})();
