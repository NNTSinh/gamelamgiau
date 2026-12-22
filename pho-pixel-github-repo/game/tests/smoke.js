// Headless smoke test: node tests/smoke.js  (no browser needed; canvas/DOM are stubbed)
// Exercises: street, map travel, market, shop buy/haggle/franchise, sell dialog, day rollover, all draw paths.
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'game.js'), 'utf8');
const noop = () => {};
const ctx = new Proxy({}, { get: (o, k) => k === 'measureText' ? () => ({ width: 10 }) : (k === 'createRadialGradient' || k === 'createLinearGradient') ? () => ({ addColorStop: noop }) : noop, set: () => true });
const el = () => ({ getContext: () => ctx, addEventListener: noop, width: 1200, height: 675, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 675 }), style: {} });
global.document = { getElementById: el, querySelectorAll: () => [], createElement: el };
global.Image = function () { this.width = 50; this.height = 50; };
global.addEventListener = noop; global.requestAnimationFrame = noop;
const out = eval(src.replace(/^'use strict';/, '') + `
draw(); pickKey('ArrowRight'); update(); draw(); pickClick(pkx(0) + 50, 300); pickClick(pkx(0) + 50, 300);   // character select: both heroes
if (picking) throw new Error('pick failed'); chRow = CHARS[1].row;
update(); draw();
openMap(); draw(); mapSel = 1; coins = 800000; energy = 100; travel(1); update(); draw();
enterMarket(); for (let i = 0; i < 5; i++) { update(); draw(); }
openShop(1); franchiseAct(); franchiseAct(); sel = 0; buy(SHOPS[1], 0, 2); draw(); shop = null;
openShop(0); sel = 0; buy(SHOPS[0], 0, 3); haggle(); draw(); shop = null;
openSell(); sPct = 110; draw(); sellDo(false); sellDo(true); draw(); sellOpen = false;
for (let i = 0; i < 6000; i++) update(); draw();
openMap(); mapSel = 4; draw(); travel(4); draw();
({ day, coins, city: CITIES[cityI].s, franchised: CITIES.map(c => Object.keys(c.own)), scene });
`);
console.log('SMOKE OK', JSON.stringify(out));
if (out.day < 2) { console.error('day rollover failed'); process.exit(1); }
