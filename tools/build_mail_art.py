"""Thương Về: make the images used in the weekly letter email.

Email apps do not show SVG, so each story illustration (img/il-*.svg) is turned into
a JPEG in img/mail/, cropped the same way as on the homepage. Also makes the airmail
stripe and the stamp. Run after adding stories:  python3 tools/build_mail_art.py
Needs rsvg-convert (brew install librsvg) and Pillow.
"""
import glob, os, subprocess, tempfile
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "img", "mail")
os.makedirs(OUT, exist_ok=True)
CREAM = (246, 241, 230)


def svg_png(svg_path, w, h, png_path):
    subprocess.run(["rsvg-convert", "-w", str(w), "-h", str(h), "-b", "#efe8da", "-o", png_path, svg_path], check=True)


def art():
    n = 0
    for svg in sorted(glob.glob(os.path.join(ROOT, "img", "il-*.svg"))):
        name = os.path.splitext(os.path.basename(svg))[0]
        out = os.path.join(OUT, name + ".jpg")
        if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(svg):
            continue
        with tempfile.TemporaryDirectory() as d:
            png = os.path.join(d, "a.png")
            svg_png(svg, 1800, 1200, png)  # source is 600x400
            im = Image.open(png).convert("RGB")
            # same crop as the homepage card: 2:1 box, centred low, zoomed 1.5x
            im = im.crop((300, 426, 1500, 1026))
            im.save(out, "JPEG", quality=84, optimize=True, progressive=True)
        n += 1
    return n


def stripe():
    w, h = 1200, 12
    im = Image.new("RGB", (w, h), CREAM)
    d = ImageDraw.Draw(im)
    period, x = 68, -40
    while x < w + 40:
        for off, col in ((0, (184, 57, 31)), (34, (29, 63, 138))):
            x0 = x + off
            d.polygon([(x0, h), (x0 + 22, h), (x0 + 22 + h, 0), (x0 + h, 0)], fill=col)
        x += period
    im.save(os.path.join(OUT, "air.png"), optimize=True)


def stamp():
    svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 58 68" width="174" height="204">
<rect width="58" height="68" fill="#b8391f"/><rect x="5" y="5" width="48" height="58" fill="none" stroke="#f6f1e6" stroke-width="2" stroke-dasharray="2 3"/>
<g transform="translate(9 14) scale(.83)"><path d="M25 27C21.5 19.5 17 14.5 9.5 11.5 13.5 17.5 16.5 22.5 19 28Z" fill="#fff4dc" opacity=".75"/>
<path d="M2.5 34 16.5 28.2C19 26.6 21 25.8 23 25.6 26.5 17.5 31.5 11.5 42 7 37 14.5 34 19.5 32.3 24.4 35.4 23.3 38.2 23.4 40.6 25 38.4 26.8 35.8 28.2 32.6 29.4 28.6 31.2 24.3 32 20.2 32L5 41 15.4 30.8Z" fill="#fff4dc"/></g></svg>"""
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "s.svg"); open(p, "w").write(svg)
        subprocess.run(["rsvg-convert", "-o", os.path.join(OUT, "stamp.png"), p], check=True)


if __name__ == "__main__":
    print("illustrations:", art())
    stripe(); stamp()
    print("done:", OUT)
