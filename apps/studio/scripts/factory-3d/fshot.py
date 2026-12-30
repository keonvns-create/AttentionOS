import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
    pg = b.new_page()
    pg.on("console", lambda m: print("console:", m.text) if m.type=="error" else None)
    pg.on("pageerror", lambda e: print("pageerror:", e))
    for a in sys.argv[1:]:
        qs, out = a.split("@")
        kv = dict(x.split("=") for x in qs.split("&"))
        pg.set_viewport_size({"width": int(kv.get("w",1800)), "height": int(kv.get("h",1100))})
        pg.goto(f"http://127.0.0.1:8765/factory.html?{qs}")
        pg.wait_for_function("document.title==='done'", timeout=300000)
        pg.screenshot(path=out); print("saved", out)
    b.close()
