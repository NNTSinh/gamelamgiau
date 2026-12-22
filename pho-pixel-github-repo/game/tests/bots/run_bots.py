#!/usr/bin/env python3
"""Runs the QA bots (tests/bots/bots.js) against the built game in headless Chromium and writes a JSON result.
Usage: python3 tests/bots/run_bots.py [dist/pixel-tycoon.html] [out.json]   Needs: playwright (chromium)"""
import asyncio, json, os, sys, time
from playwright.async_api import async_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
html = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'dist', 'pixel-tycoon.html')
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(root, 'tests', 'bots', 'result.json')
JOBS = [
  ('selectScreen', "__bots.selectScreen()"),
  ('explorer', "__bots.explorer()"),
  ('tapBot (touch tap-to-move vs mouse)', "__bots.tapBot()"),
  ('wanderer x6 (both heroes, 6 x 30k ticks)', "[1,2,3].map(s=>[0,1].map(h=>__bots.wanderer(s,h,30000)))"),
  ('bankrupt', "__bots.bankrupt()"),
  ('trader same-city safe', "[1,2,3,4,5].map(s=>__bots.trader(s,s%2,30,{name:'safe',buyMax:.7,pct:100}))"),
  ('trader same-city greedy price', "[1,2,3].map(s=>__bots.trader(s,0,30,{name:'greedy',buyMax:.75,pct:115}))"),
  ('trader travel+franchise', "[1,2,3,4,5].map(s=>__bots.trader(s,1,60,{name:'tycoon',buyMax:.8,pct:100,travel:1,franchise:1}))"),
  ('fuzzer x8', "[11,12,13,14,15,16,17,18].map(s=>__bots.fuzzer(s,s%2,25000))"),
  ('soak 120 days', "__bots.soak(120)"),
]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1200, 'height': 760})
        pageerrs = []; pg.on('pageerror', lambda e: pageerrs.append(str(e)))
        await pg.goto('file://' + os.path.abspath(html)); await pg.wait_for_timeout(1500)
        await pg.add_script_tag(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bots.js'))
        timing = {}
        for name, js in JOBS:
            t = time.time()
            try: await pg.evaluate(js)
            except Exception as e: pageerrs.append(f'{name}: {e}')
            timing[name] = round(time.time() - t, 1); print(f'{name}: {timing[name]}s', flush=True)
        res = await pg.evaluate('window.__R'); res['pageerrors'] = pageerrs; res['timing'] = timing
        json.dump(res, open(out, 'w'), ensure_ascii=False, indent=1); print('bugs:', {k: v['count'] for k, v in res['bugs'].items()}); await b.close()
        sys.exit(1 if any(v['sev'] == 'high' for v in res['bugs'].values()) or pageerrs else 0)
asyncio.run(main())
