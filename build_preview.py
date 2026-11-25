"""Legacy frontend-only export. The current production Site requires npm run build and its server."""
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / 'site'
OUTPUT = ROOT / 'dist'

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
# Keep the business-domain URLs supplied by source for production metadata.
print('Frontend-only export in dist/. Do not publish: booking storage and owner tools require the server build.')
