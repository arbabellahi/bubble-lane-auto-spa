"""Render the code-native social card; the supplied brand image is embedded unchanged."""
from base64 import b64encode
from html import escape
from pathlib import Path
import subprocess

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "site" / "assets"
FONTS = Path("/usr/share/fonts/truetype/open-sans")
headline_font = TTFont(FONTS / "OpenSans-ExtraBoldItalic.ttf")
body_font = TTFont(FONTS / "OpenSans-Semibold.ttf")


def lettering(text, x, y, size, color, font=body_font, spacing=0):
    """Outline text so the resulting SVG has no font dependency."""
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap()
    scale = size / font["head"].unitsPerEm
    out = [f'<g aria-label="{escape(text, quote=True)}" fill="{color}">']
    for char in text:
        name = cmap[ord(char)]
        pen = SVGPathPen(glyphs)
        glyphs[name].draw(pen)
        path = pen.getCommands()
        if path:
            out.append(f'<path transform="translate({x:.3f} {y:.3f}) scale({scale:.7f} {-scale:.7f})" d="{path}"/>')
        x += font["hmtx"][name][0] * scale + spacing
    out.append("</g>")
    return "\n".join(out)


# Inkscape's renderer cannot decode WebP here. PNG only changes the container;
# the supplied artwork retains its original dimensions and decoded pixels.
brand_png = subprocess.run(
    ["magick", str(ASSETS / "bubble-lane-board-brand.webp"), "PNG:-"],
    check=True, stdout=subprocess.PIPE,
).stdout
brand = b64encode(brand_png).decode()
parts = [f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-labelledby="title description">
<title id="title">Bubble Lane Auto Spa — Clean cars. Happier days.</title>
<desc id="description">Car wash and detailing in Addison, Illinois. The supplied blue-car Bubble Lane logo, bright blue and lime slogan, website, address, telephone, and regular hours.</desc>
<defs>
  <linearGradient id="navy" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#081029"/><stop offset="1" stop-color="#07335f"/></linearGradient>
  <linearGradient id="blue" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#00d4e9"/><stop offset="1" stop-color="#0a84ff"/></linearGradient>
  <linearGradient id="teal" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#d8f5ed"/><stop offset="1" stop-color="#c4eaf8"/></linearGradient>
</defs>
<rect width="1200" height="630" fill="url(#navy)"/>
<g fill="none" stroke="#3ac5f3" stroke-width="2" opacity=".16">
  <circle cx="1176" cy="65" r="93"/><circle cx="1106" cy="-3" r="36"/>
  <circle cx="1149" cy="404" r="50"/><circle cx="808" cy="408" r="17"/>
  <circle cx="22" cy="437" r="32"/>
</g>
<rect x="0" y="0" width="1200" height="7" fill="url(#blue)"/>
<rect x="39" y="42" width="745" height="362" rx="24" fill="#081029" stroke="#26bbec" stroke-opacity=".35" stroke-width="1.5"/>
<image x="53" y="64" width="717" height="315.638" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/png;base64,{brand}"/>
<rect x="58" y="423" width="5" height="26" rx="2.5" fill="#c6f20b"/>
''']
parts += [
    lettering("CAR WASH & DETAILING", 78, 445, 25, "#d5f4ef", spacing=.5),
    lettering("ADDISON, ILLINOIS", 824, 112, 16, "#62dcf7", spacing=1.4),
    lettering("CLEAN CARS.", 818, 184, 48, "#f5fffd", headline_font),
    lettering("HAPPIER", 818, 266, 70, "#c6f20b", headline_font),
    lettering("DAYS.", 818, 343, 70, "#c6f20b", headline_font),
    '<path d="M824 376H1128" stroke="url(#blue)" stroke-width="4"/>',
    '<rect y="486" width="1200" height="144" fill="url(#teal)"/>',
    '<rect y="480" width="1200" height="8" fill="#c6f20b"/>',
    lettering("bubblelaneautospa.com", 61, 541, 28, "#0b2240"),
    lettering("731 Addison Road · Addison, IL 60101", 63, 582, 20, "#284d60"),
    lettering("(224) 323-6938", 821, 541, 29, "#0b2240"),
    lettering("9:30am–5:30pm · Closed Tuesdays", 821, 582, 17, "#284d60"),
    "</svg>",
]
svg = ASSETS / "bubble-lane-social.svg"
png = ASSETS / "bubble-lane-social.png"
svg.write_text("\n".join(parts), encoding="utf-8")
subprocess.run(["inkscape", str(svg), "--export-type=png", f"--export-filename={png}", "--export-width=1200", "--export-height=630"], check=True)
print(f"SVG: {svg.stat().st_size:,} bytes; PNG: {png.stat().st_size:,} bytes")
