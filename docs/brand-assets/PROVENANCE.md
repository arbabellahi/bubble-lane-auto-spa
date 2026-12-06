# Vehicle make artwork

Downloaded 2026-11-30 for the Bubble Lane “Makes we’ve cared for” strip. These are unchanged SVG files; their geometry, view boxes, artwork and fills have not been redrawn or recolored. The recommended/ directory contains the selected nine files. See asset-manifest.json for exact pinned source URLs, byte counts and SHA-256 hashes.

## Sources

- Honda, Ford, BMW, Mercedes-Benz, Audi, Lexus and Cadillac: https://github.com/diegojasso/car-logos-SVG at commit `0d69b26e835638cc3b7d2285d16118c1ee3ee014`. The project states it sources SVGs from Wikimedia Commons. Its MIT license covers code/data structure; logo marks belong to their respective companies and are included for identification.
- Toyota emblem and Porsche crest: https://github.com/vehiclespecs/brand-logos at commit `3f0929e70e0a9a2a502063edc4b3e5c0146cba74`. The project states it compiles publicly available logo materials for identification/reference. Its MIT license covers organization/metadata, not trademark rights.

These source repositories are curated collections, not official manufacturer download portals. No claim of a manufacturer license, endorsement, affiliation or certification is made. If the business requires express permission to use a mark, obtain it from the rights holder. Keep brand ownership/independence clear in the page context.

## Display notes

- Use a white background with `object-fit: contain`; preserve aspect ratio and clear space.
- Preserve original colors. Audi, Lexus, Cadillac and Toyota use monochrome artwork in this selection; do not invent branded colors or recolor marks into Bubble Lane colors.
- Honda and BMW marks are tall; Porsche uses the full crest; Mercedes-Benz uses the metallic star; Ford uses the blue oval. Lexus is a wide wordmark. Allow per-make optical sizing within a consistent box.
- Include readable make labels and descriptive alt text where needed; use empty alt text when the adjacent visible label duplicates it.
- Avoid “partner,” “certified,” “approved by,” or dealership-like co-brand lockups. “Makes we’ve cared for” is the owner-authorized claim.
- All selected files parse as XML; scans found no script elements, foreignObject elements, inline event handlers or external resource links. Render them as image resources rather than inline markup.
- Runtime visual review at mobile/desktop sizes remains required. The SVGs are not generated approximations.

The initial nine selected SVGs total 61,774 bytes uncompressed. Alternate source variants remain outside recommended/ for comparison only and need not be deployed.

The expandable A–Z directory adds 24 owner-confirmed makes from the same pinned diegojasso collection. Alfa Romeo, Buick and GMC are served as lossless WebP renderings to reduce download size. All other additions retain the supplied SVG. Each manifest entry identifies the source artwork and gives the byte count and SHA-256 of the deployed image.
