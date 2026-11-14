"""Copy portable site source to the private Sites deployment output."""
from pathlib import Path
import shutil
ROOT=Path(__file__).resolve().parent
SOURCE_ORIGIN='https://bubblelaneautospa.com'
PREVIEW_ORIGIN='https://bubble-lane-auto-spa.browneucalyptus8.chatgpt.site'
for src in (ROOT/'site').rglob('*'):
    if src.is_file():
        dest=ROOT/'dist'/src.relative_to(ROOT/'site')
        dest.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(src,dest)
for name in ['index.html','privacy.html','sitemap.xml','robots.txt']:
    p=ROOT/'dist'/name
    p.write_text(p.read_text().replace(SOURCE_ORIGIN,PREVIEW_ORIGIN))
