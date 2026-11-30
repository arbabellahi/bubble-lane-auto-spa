import type { Env } from "./security.ts";

// Each description was matched to the uploaded photo and its owner's saved service label.
const reviewed = [
  ["04424867-0087-4a9a-a5f8-833f9269a3c5", "Porsche", "Diamond - Extra Deep Clean", "Porsche · Diamond Inside & Out", "The Porsche cargo area with the hatch open, showing the ribbed cargo liner, side panels and raised parcel shelf.", "Porsche cargo · Diamond deep clean"],
  ["1063f29a-1cc3-4053-ac5e-8596083d7638", "Lexus", "Gold - Deep Clean", "Lexus · Gold Inside & Out", "Front passenger view of the Lexus, with the dashboard screen, gear selector, cup holders and textured floor mat in view.", "Lexus front · Gold deep clean"],
  ["38b75dec-2da0-49f0-9177-981781f5c724", "BMW", "Full Detailed", "BMW · Full Detail", "The BMW’s tan rear bench, contrasting black seatback panels and rear console are visible from the open rear door.", "BMW rear · Full Detail"],
  ["3ec00f00-a715-4134-bd61-79ba01f94ef6", "Porsche", "Diamond - Extra Deep Clean", "Porsche · Diamond Inside & Out", "Porsche front cabin with a brown driver’s seat, a dash-mounted clock and a row of controls beside the gear selector.", "Porsche front · Diamond deep clean"],
  ["57e3e67d-46b7-4a8b-89b1-d04059f33600", "Porsche", "Diamond - Extra Deep Clean", "Porsche · Diamond Inside & Out", "Rear passenger view of the Porsche, showing the brown bench seat, front seatbacks and rear console vents.", "Porsche rear · Diamond deep clean"],
  ["6568ca4d-1db8-47d2-a1d8-5493b84919eb", "Mercedes", "Full Detailed", "Mercedes-Benz · Full Detail", "The Mercedes front cabin has dark seats, wood dashboard trim and a center console with a rotary controller.", "Mercedes front · Full Detail"],
  ["711a4b17-4e90-4e43-bebe-ef6d46e2857f", "Cadillac", "Gold - Deep Clean", "Cadillac · Gold Inside & Out", "Cadillac driver’s area with a black front seat, a wood-trimmed steering wheel and matching trim around the center console.", "Cadillac front · Gold deep clean"],
  ["75c8f188-2e52-4ed5-bc7f-672ed42a1003", "Mercedes", "Diamond - Extra Deep Clean", "Mercedes-Benz · Diamond Inside & Out", "Beige third-row seats and headrests in the Mercedes, viewed past the second row toward the rear window.", "Mercedes third row · Diamond deep clean"],
  ["760cdc00-be1a-4449-bc04-d10dd0b1d833", "Mercedes", "Diamond - Extra Deep Clean", "Mercedes-Benz · Diamond Inside & Out", "The Mercedes second row has a beige bench, mesh seatback pockets and rear air vents above the black floor mat.", "Mercedes second row · Diamond deep clean"],
  ["7a73ef15-8c55-414e-9801-46388f1e6586", "BMW", "Silver - Clean", "BMW · Silver Inside & Out", "The cream front seats contrast with the BMW’s dark dashboard and wood trim, seen through the open driver’s door.", "BMW front · Silver"],
  ["8f35df66-921c-47dd-b7b3-e0190e197878", "Mercedes", "Diamond - Extra Deep Clean", "Mercedes-Benz · Diamond Inside & Out", "Two round dash vents sit above the Mercedes center stack. Beige front seats flank the wood-trimmed console and cup holders.", "Mercedes front · Diamond deep clean"],
  ["948c66ec-0172-4a8d-96bf-268cd1137222", "TRD", "Full Detailed", "Toyota TRD · Full Detail", "View through the open driver’s door of the Toyota TRD, showing the black seat, rubber floor mat and circular dash vents.", "TRD front · Full Detail"],
  ["ade72f12-0b71-47bc-904f-fc0e5e21c05a", "Cadillac", "Gold - Deep Clean", "Cadillac · Gold Inside & Out", "The Cadillac’s black rear bench, rear console and floor mat, viewed from the open rear door.", "Cadillac rear · Gold deep clean"],
  ["b63356cd-fb64-451c-a62a-19c635bb2e42", "BMW", "Full Detailed", "BMW · Full Detail", "The BMW’s tan front seats frame a gloss-black center console. The dashboard and gear selector are visible from the driver’s side.", "BMW front · Full Detail"],
  ["ce73651c-2d2d-4c64-963e-dd3c82c5a41e", "BMW", "Silver - Clean", "BMW · Silver Inside & Out", "Black diamond-quilted rear seats in the BMW, with the rear console, dark carpet and silver door trim in view.", "BMW rear · Silver"],
  ["e8e6aaff-1b55-452c-8e6b-ebc8f1e18866", "Mercedes", "Full Detailed", "Mercedes-Benz · Full Detail", "Two dark third-row seats in the Mercedes, with the seat belts, side trim and cup holders visible.", "Mercedes third row · Full Detail"],
  ["fa4e4def-01bf-4641-ba1d-d0d838b3088d", "BMW", "Silver - Clean", "BMW · Silver Inside & Out", "Cream rear bench and matching front seatbacks in the BMW. Sunlight falls across the seat and black rear footwell.", "BMW rear · Silver"]
] as const;

async function importOriginalDescriptions(env: Env) {
  const marker = "gallery_descriptions_20261130";
  if (await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(marker).first()) return;

  // Commit the edits and marker together. Match the old text as well as the ID
  // to preserve owner edits made between the review and publication.
  await env.DB.batch([
    ...reviewed.map(([id, priorCaption, priorAlt, caption, description]) => env.DB.prepare(
      "UPDATE photos SET caption = ?, alt = ? WHERE id = ? AND caption = ? AND alt = ? " +
      "AND NOT EXISTS (SELECT 1 FROM settings WHERE key = ?)")
      .bind(caption, description, id, priorCaption, priorAlt, marker)),
    env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, '1')").bind(marker),
  ]);
}

export async function saveReviewedGalleryCopy(env: Env) {
  const marker = "gallery_short_captions_v1";
  if (await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(marker).first()) return;
  await importOriginalDescriptions(env);
  const rename = env.DB.prepare(
    "UPDATE photos SET caption = ? WHERE id = ? AND caption = ? " +
    "AND NOT EXISTS (SELECT 1 FROM settings WHERE key = ?)");
  await env.DB.batch([
    ...reviewed.map(([id, , , previous, , caption]) => rename.bind(caption, id, previous, marker)),
    rename.bind("Mercedes-AMG GT front · Diamond deep clean", "mercedes-amg-gt-interior-20261129",
      "Mercedes-AMG GT · Diamond — deep detail", marker),
    env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, '1')").bind(marker),
  ]);
}
