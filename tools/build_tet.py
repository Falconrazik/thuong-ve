"""Rebuild the Tết card data and share pages after stories change in index.html.
Run from the repo root:  python3 tools/build_tet.py
Makes tet-stories.js, t/<story>.html (link previews that open tet.html) and t/<story>.png (1200x630)."""
import asyncio,base64,json,os,subprocess,html
from playwright.async_api import async_playwright
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),".."));BASE="https://thuongve.org/"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();pg=await b.new_page()
        await pg.goto("file://"+ROOT+"/index.html");await pg.wait_for_timeout(800)
        q="Object.values(TV_X).map(o=>({id:o.id,key:o.key,m:o.m,t:o.x[0],x:o.x[1].split('\\n')[0],n:(TV_P[o.key]||{}).n}))"
        vi=await pg.evaluate(q);await pg.click("#lang");await pg.wait_for_timeout(400);en=await pg.evaluate(q)
        ac=await pg.evaluate("({ac:TV_AC,bin:TV_BIN})")
        json.dump({"vi":vi,"en":en,"ac":ac["ac"],"bin":ac["bin"]},open("/tmp/st.json","w"),ensure_ascii=False)
        subprocess.run(["python3",ROOT+"/tools/tet_stories.py","/tmp/st.json"],cwd=ROOT,check=True)
        src=open(ROOT+"/tet-stories.js").read();S=json.loads(src[src.index("=")+1:].strip().rstrip(";"))
        os.makedirs(ROOT+"/t",exist_ok=True)
        for s in [{"k":"","sl":"chon","w":None}]:
            o=await b.new_page();await o.goto(f"file://{ROOT}/tet.html?og={s['k']}");await o.wait_for_function("window.OG");d=await o.evaluate("window.OG");await o.close()
            open(f"{ROOT}/t/{s['sl']}.jpg","wb").write(base64.b64decode(d.split(",")[1]))
            desc=f"Ai đó đã giúp {s['w'][0]} thay cho bạn. Mở thiệp để đọc lời chúc Tết." if s["w"] else "Mở thiệp để đọc lời chúc Tết và chọn một người đang cần giúp để gửi thương về."
            dest="../tet.html"+(f"?s={s['k']}" if s["k"] else "")
            e=html.escape
            open(f"{ROOT}/t/{s['sl']}.html","w").write(f"""<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Một lì xì thương gửi bạn · Thương Về</title><meta name="robots" content="noindex">
<meta name="description" content="{e(desc)}"><meta property="og:type" content="website"><meta property="og:site_name" content="Thương Về">
<meta property="og:title" content="Một lì xì thương gửi bạn 🧧"><meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{BASE}t/{s['sl']}.html"><meta property="og:image" content="{BASE}t/{s['sl']}.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="{BASE}t/{s['sl']}.jpg">
<script>location.replace("{dest}"+location.hash)</script></head>
<body style="font-family:system-ui;padding:24px"><p><a href="{dest}">Mở thiệp Tết · Open the Tết card</a></p></body></html>
""")
        ix=open(f"{ROOT}/t/chon.html").read().replace('content="https://thuongve.org/t/chon.html"','content="https://thuongve.org/t/"').replace('<script>location.replace("../tet.html"+location.hash)</script>','<script>var h=location.hash.slice(1);location.replace("../tet.html"+(/^[a-z0-9]{5,16}$/.test(h)?"#k="+h:location.hash))</script>')
        open(f"{ROOT}/t/index.html","w").write(ix)
        await b.close();print("share pages t/chon.html, t/index.html")
asyncio.run(main())
