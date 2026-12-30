import base64, sys
from playwright.sync_api import sync_playwright
jobs = [a.split("@") for a in sys.argv[1:]]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
    pg = b.new_page()
    pg.on("console", lambda m: print("console:", m.text) if m.type=="error" else None)
    for qs, out in jobs:
        pg.goto(f"http://127.0.0.1:8765/sprite.html?{qs}")
        pg.wait_for_function("document.title==='done'", timeout=180000)
        data = pg.evaluate("window.SHEET").split(",",1)[1]
        open(out,"wb").write(base64.b64decode(data)); print("saved", out)
    b.close()
