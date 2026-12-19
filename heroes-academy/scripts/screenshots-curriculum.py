#!/usr/bin/env python3
"""Screenshots of curriculum screens via headless Chrome CDP."""
import asyncio, base64, json, subprocess, sys, time, urllib.request
from pathlib import Path

OUT = Path.home() / "workspace/projects/brother-game/curriculum-screenshots"
OUT.mkdir(parents=True, exist_ok=True)
PORT = 9333

async def main():
    import websockets
    proc = subprocess.Popen(["/opt/meta-chromium/chrome", "--headless=new", "--disable-gpu",
                             "--no-sandbox", f"--remote-debugging-port={PORT}",
                             "--window-size=420,900", "about:blank"],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                tabs = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json").read())
                break
            except Exception:
                time.sleep(0.5)
        ws_url = tabs[0]["webSocketDebuggerUrl"]
        async with websockets.connect(ws_url, max_size=64 * 1024 * 1024) as ws:
            _id = 0
            async def send(method, params=None):
                nonlocal _id
                _id += 1
                await ws.send(json.dumps({"id": _id, "method": method, "params": params or {}}))
                while True:
                    msg = json.loads(await ws.recv())
                    if msg.get("id") == _id:
                        return msg
            await send("Page.enable")
            await send("Runtime.enable")
            await send("Emulation.setDeviceMetricsOverride",
                       {"width": 420, "height": 900, "deviceScaleFactor": 2, "mobile": True})

            async def shot(name):
                r = await send("Page.captureScreenshot", {"format": "png"})
                data = r["result"]["data"]
                (OUT / name).write_bytes(base64.b64decode(data))
                print("shot", name, flush=True)

            async def goto(path, wait=3.0):
                await send("Page.navigate", {"url": f"http://127.0.0.1:8931{path}"})
                await asyncio.sleep(wait)

            async def click_text(text):
                r = await send("Runtime.evaluate", {"expression": f"""
                  (() => {{
                    const els = [...document.querySelectorAll('*')].filter(e => e.children.length===0 && (e.textContent||'').includes({json.dumps(text)}));
                    if (!els.length) return 'not-found';
                    let el = els[0];
                    el.scrollIntoView({{block:'center'}});
                    const r = el.getBoundingClientRect();
                    return JSON.stringify({{x: r.x + r.width/2, y: r.y + r.height/2}});
                  }})()""", "returnByValue": True})
                val = r["result"]["result"].get("value", "not-found")
                if val == "not-found":
                    print("click not found:", text); return False
                pt = json.loads(val)
                await send("Input.dispatchMouseEvent", {"type": "mousePressed", "x": pt["x"], "y": pt["y"], "button": "left", "clickCount": 1})
                await send("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": pt["x"], "y": pt["y"], "button": "left", "clickCount": 1})
                await asyncio.sleep(1.2)
                return True

            await goto("/", 4)
            await shot("00-home.png")
            # curriculum path
            if await click_text("منهج الصف الرابع"):
                await asyncio.sleep(2)
                await shot("01-curriculum-path.png")
                # scroll to weekly plan / ladder
                await send("Runtime.evaluate", {"expression": "window.scrollTo(0, 900)"})
                await asyncio.sleep(1)
                await shot("02-curriculum-ladder.png")
                await send("Runtime.evaluate", {"expression": "window.scrollTo(0, 0)"})
                await asyncio.sleep(0.5)
                # open first arabic poem lesson (ابتهالات)
                if await click_text("ابتهالات"):
                    await asyncio.sleep(2)
                    await shot("03-poem-lesson.png")
                    # press play in SyncReader (▶ or استمع)
                    await click_text("▶")
                    await asyncio.sleep(2.5)
                    await shot("04-poem-playing.png")
            # math topic via direct route
            await goto("/curriculum", 3)
            await send("Runtime.evaluate", {"expression": "window.scrollTo(0, 2600)"})
            await asyncio.sleep(1)
            await shot("05-curriculum-math.png")
            print("done")
    finally:
        proc.kill()

asyncio.run(main())
