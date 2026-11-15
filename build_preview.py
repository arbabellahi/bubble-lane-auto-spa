"""Build the private review copy from portable, dependency-free website source."""
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / 'site'
OUTPUT = ROOT / 'dist'
SOURCE_ORIGIN = 'https://bubblelaneautospa.com'
PREVIEW_ORIGIN = 'https://bubble-lane-auto-spa.browneucalyptus8.chatgpt.site'

# dist contains generated output only. Rebuild it so QA pages never ship.
if OUTPUT.exists():
    shutil.rmtree(OUTPUT)
for src in SOURCE.rglob('*'):
    if not src.is_file():
        continue
    # Preserve the high-resolution masters in source; serve the optimized WebP files.
    if src.suffix == '.png' and src.stem.startswith('blue-coupe-'):
        continue
    dest = OUTPUT / src.relative_to(SOURCE)
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dest)
for name in ['index.html', 'privacy.html', 'sitemap.xml', 'robots.txt']:
    page = OUTPUT / name
    page.write_text(page.read_text().replace(SOURCE_ORIGIN, PREVIEW_ORIGIN))
print('Private review build ready in dist/.')
