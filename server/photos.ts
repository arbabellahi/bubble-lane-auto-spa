import { saveReviewedGalleryCopy } from "./reviewed-gallery.ts";
import { ApiError, json, readJSON, readLimited, requireOwner, sha256, textField, type Env } from "./security.ts";

export const MAX_PHOTOS = 30;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_PHOTO_TEXT = 1000;
export const PHOTO_VARIANT_EDGES = [480, 960, 1600] as const;
const MAX_VARIANT_BYTES = 1500000;
type PhotoVariant = { edge: number; width: number; height: number; contentType: string; key: string; bytes: number };
type PhotoVariants = { source: string; originalBytes: number; variants: PhotoVariant[] };
const variantSetting = (id: string) => "photo_variants:" + id;
function parseVariants(value: string | null | undefined): PhotoVariants | null {
  try {
    const data = JSON.parse(value || "null");
    return data && /^[a-f0-9]{64}$/.test(data.source) && Array.isArray(data.variants) &&
      data.variants.length > 0 && data.variants.length <= 3 && data.variants.every((v: PhotoVariant) =>
        PHOTO_VARIANT_EDGES.includes(v.edge as 480 | 960 | 1600) && Number.isInteger(v.width) && v.width > 0 &&
        Number.isInteger(v.height) && v.height > 0 && typeof v.key === "string" &&
        ["image/jpeg", "image/webp"].includes(v.contentType) && Number.isInteger(v.bytes) && v.bytes > 0) ? data : null;
  } catch { return null; }
}
async function photoVariants(env: Env, id: string) {
  const entry = await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(variantSetting(id)).first<{value:string}>();
  return parseVariants(entry?.value);
}
async function variantCatalogue(env: Env) {
  const entries = (await env.DB.prepare("SELECT key, value FROM settings WHERE key LIKE 'photo_variants:%'").all<{key:string;value:string}>()).results;
  return new Map(entries.map(entry => [entry.key.slice(15), parseVariants(entry.value)]));
}
type Photo = {
  id: string; object_key: string | null; asset_path: string | null; caption: string; alt: string;
  width: number; height: number; content_type: string; position: number; published: number; created_at: string;
  upload_fingerprint?: string | null;
};
const INITIAL: Photo[] = [
  { id: "original-front-after", object_key: null, asset_path: "/assets/front-after.jpg",
    caption: "Front interior after detailing", alt: "A customer's front interior after detailing at Bubble Lane Auto Spa",
    width: 1536, height: 1152, content_type: "image/jpeg", position: 0, published: 1, created_at: "2026-11-19T00:00:00Z" },
  { id: "original-rear-after", object_key: null, asset_path: "/assets/rear-after.jpg",
    caption: "Rear interior after detailing", alt: "A customer's rear interior after detailing at Bubble Lane Auto Spa",
    width: 1152, height: 1536, content_type: "image/jpeg", position: 1, published: 1, created_at: "2026-11-19T00:00:00Z" },
];
// Correct this exact legacy label only. Custom descriptions and service scope
// remain owner-authored; a vehicle trim never supplies an inferred make/model.
function correctPhotoLabel(value: string) {
  return /^full[ \t]+detailed$/i.test(value.trim()) ? "Full Detail" : value;
}
function photoTextField(data: Record<string, unknown>, key: string, required = false) {
  // Multipart textareas use CRLF on the wire; count and store each line break once.
  const value = typeof data[key] === "string" ? data[key].replace(/\r\n?/g, "\n") : data[key];
  return correctPhotoLabel(textField({ [key]: value }, key, MAX_PHOTO_TEXT, required ? 1 : 0));
}
function photoJSON(row: Photo, admin = false, optimized: PhotoVariants | null = null) {
  return { id: row.id, url: row.asset_path || "/media/" + row.id,
    caption: correctPhotoLabel(row.caption), alt: correctPhotoLabel(row.alt), width: row.width, height: row.height, position: row.position,
    ...(optimized ? { sources: optimized.variants.map(v => ({url: "/media/" + row.id + "?size=" + v.edge, width: v.width, height: v.height})),
      ...(admin ? {optimized:true,originalBytes:optimized.originalBytes,displayBytes:Math.max(...optimized.variants.map(v => v.bytes))} : {}) } : {}),
    ...(admin ? { published: !!row.published, createdAt: row.created_at } : {}) };
}
export async function publicPhotos(env: Env) {
  await publishMercedesInterior(env);
  await saveReviewedGalleryCopy(env);
  const initialized = await env.DB.prepare("SELECT value FROM settings WHERE key = 'photos_initialized'").first();
  const rows = initialized
    ? (await env.DB.prepare("SELECT * FROM photos WHERE published = 1 ORDER BY position, created_at, id").all<Photo>()).results
    : INITIAL;
  const variants = await variantCatalogue(env);
  return json({ coverId: rows[0]?.id || null, photos: rows.map(row => photoJSON(row, false, variants.get(row.id))) });
}
async function initializePhotos(env: Env) {
  await env.DB.batch([
    ...INITIAL.map(p => env.DB.prepare(
      "INSERT OR IGNORE INTO photos (id, asset_path, caption, alt, width, height, content_type, position, published, created_at) " +
      "SELECT ?, ?, ?, ?, ?, ?, ?, ?, 1, ? WHERE NOT EXISTS (SELECT 1 FROM settings WHERE key = 'photos_initialized')")
      .bind(p.id, p.asset_path, p.caption, p.alt, p.width, p.height, p.content_type, p.position, p.created_at)),
    env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('photos_initialized', '1')"),
  ]);
  await publishMercedesInterior(env);
}
// One-time owner-approved gallery addition. The durable marker lets later owner
// edits, hiding, reordering and deletion take precedence on every future visit.
async function publishMercedesInterior(env: Env) {
  const marker = "gallery_mercedes_gt_20261129";
  if (await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(marker).first()) return;
  const id = "mercedes-amg-gt-interior-20261129";
  const trdId = "948c66ec-0172-4a8d-96bf-268cd1137222";
  await env.DB.batch([
    env.DB.prepare(
      "INSERT OR IGNORE INTO photos (id, asset_path, caption, alt, width, height, content_type, position, published, created_at) " +
      "SELECT ?, ?, ?, ?, 900, 1200, 'image/webp', position + 1, 1, ? FROM photos WHERE id = ? " +
      "AND NOT EXISTS (SELECT 1 FROM settings WHERE key = ?) AND (SELECT COUNT(*) FROM photos) < ?")
      .bind(id, "/assets/mercedes-amg-gt-interior-900.webp", "Mercedes-AMG GT front · Diamond deep clean",
        "Mercedes-AMG GT dashboard, center console and leather interior after cleaning at Bubble Lane Auto Spa",
        "2026-11-30T00:00:00Z", trdId, marker, MAX_PHOTOS),
    env.DB.prepare(
      "UPDATE photos SET position = position + 1 WHERE id != ? " +
      "AND position >= (SELECT position FROM photos WHERE id = ?) " +
      "AND NOT EXISTS (SELECT 1 FROM settings WHERE key = ?)").bind(id, id, marker),
    env.DB.prepare(
      "INSERT OR IGNORE INTO settings (key, value) SELECT ?, '1' WHERE EXISTS (SELECT 1 FROM photos WHERE id = ?)")
      .bind(marker, id),
  ]);
}
export async function listPhotos(env: Env) {
  await initializePhotos(env);
  await saveReviewedGalleryCopy(env);
  const rows = (await env.DB.prepare("SELECT * FROM photos ORDER BY position, created_at, id").all<Photo>()).results;
  const variants = await variantCatalogue(env);
  return json({ coverId: rows.find(p => p.published)?.id || null, photos: rows.map(p => photoJSON(p, true, variants.get(p.id))) });
}
export function imageInfo(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  let width = 0, height = 0, type = "";
  if (bytes.length >= 24 && bytes[0] === 137 && ascii(1, 4) === "PNG" &&
      bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10 && ascii(12, 16) === "IHDR") {
    let offset = 8, hasData = false, ended = false;
    while (offset + 12 <= bytes.length) {
      const size = view.getUint32(offset), chunk = ascii(offset + 4, offset + 8);
      if (size > bytes.length - offset - 12 || (offset === 8 && size !== 13)) break;
      if (chunk === "IDAT" && size > 0) hasData = true;
      offset += size + 12;
      if (chunk === "IEND") { ended = size === 0 && offset === bytes.length; break; }
    }
    if (!hasData || !ended) throw new ApiError(400, "This photo appears incomplete. Choose the original image again.");
    width = view.getUint32(16); height = view.getUint32(20); type = "image/png";
  } else if (bytes.length >= 12 && bytes[0] === 255 && bytes[1] === 216) {
    if (bytes[bytes.length - 2] !== 255 || bytes[bytes.length - 1] !== 217) {
      throw new ApiError(400, "This photo appears incomplete. Choose the original image again.");
    }
    let offset = 2;
    while (offset + 8 < bytes.length) {
      if (bytes[offset] !== 255) break;
      while (bytes[offset] === 255) offset++;
      const marker = bytes[offset++];
      if (marker === 217 || marker === 218) break;
      if (marker === 1 || (marker >= 208 && marker <= 215)) continue;
      if (offset + 2 > bytes.length) break;
      const size = view.getUint16(offset);
      if (size < 2 || offset + size > bytes.length) break;
      if ([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)) {
        height = view.getUint16(offset + 3); width = view.getUint16(offset + 5); type = "image/jpeg"; break;
      }
      offset += size;
    }
  } else if (bytes.length >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
    let offset = 12, hasData = false;
    if (view.getUint32(4, true) !== bytes.length - 8) throw new ApiError(400, "This photo appears incomplete. Choose the original image again.");
    while (offset + 8 <= bytes.length) {
      const kind = ascii(offset, offset + 4), size = view.getUint32(offset + 4, true);
      if (size > bytes.length - offset - 8) break;
      if ((kind === "VP8 " || kind === "VP8L") && size > 5) hasData = true;
      offset += 8 + size + (size % 2);
    }
    if (!hasData || offset !== bytes.length) throw new ApiError(400, "This photo appears incomplete. Choose the original image again.");
    const chunk = ascii(12, 16);
    if (chunk === "VP8X" && !(bytes[20] & 2)) {
      width = 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16);
      height = 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16);
    } else if (chunk === "VP8 " && bytes[23] === 157 && bytes[24] === 1 && bytes[25] === 42) {
      width = view.getUint16(26, true) & 16383; height = view.getUint16(28, true) & 16383;
    } else if (chunk === "VP8L" && bytes[20] === 47) {
      const bits = view.getUint32(21, true);
      width = (bits & 16383) + 1; height = ((bits >>> 14) & 16383) + 1;
    }
    type = "image/webp";
  }
  if (!width || !height || width > 12000 || height > 12000 || width * height > 40000000) {
    throw new ApiError(400, "Choose a JPEG, PNG or WebP photo under 40 megapixels.");
  }
  return { width, height, type };
}
export async function uploadPhoto(request: Request, env: Env) {
  await initializePhotos(env);
  const type = request.headers.get("Content-Type") || "";
  if (!type.toLowerCase().startsWith("multipart/form-data;")) throw new ApiError(415, "Choose a photo to upload.");
  const bytes = await readLimited(request, MAX_IMAGE_BYTES + 32768);
  let form: FormData;
  try { form = await new Response(bytes, {headers:{"Content-Type": type}}).formData(); }
  catch { throw new ApiError(400, "The photo upload could not be read. Try again."); }
  const file = form.get("image");
  if (!file || typeof file === "string" || !file.size || file.size > MAX_IMAGE_BYTES) {
    throw new ApiError(400, "Choose a photo smaller than 8 MB.");
  }
  const fields = { caption: form.get("caption"), alt: form.get("alt") };
  const caption = photoTextField(fields, "caption", true);
  const alt = photoTextField(fields, "alt") || caption;
  const image = new Uint8Array(await file.arrayBuffer());
  const info = imageInfo(image);
  const suppliedId = form.get("upload_id");
  if (suppliedId !== null && (typeof suppliedId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(suppliedId))) {
    throw new ApiError(400, "Choose this photo again to create a new upload.");
  }
  const id = typeof suppliedId === "string" ? suppliedId.toLowerCase() : crypto.randomUUID();
  const fingerprint = await sha256(image);
  const existing = await env.DB.prepare("SELECT * FROM photos WHERE id = ?").bind(id).first<Photo>();
  if (existing) {
    if (existing.upload_fingerprint !== fingerprint) throw new ApiError(409, "This upload already belongs to a different photo. Choose the photo again.");
    return json({photo:photoJSON(existing, true),reused:true});
  }
  const objectKey = "showcase/" + id + "/" + fingerprint;
  const position = (await env.DB.prepare("SELECT COALESCE(MAX(position), -1) + 1 AS position FROM photos").first<{position:number}>())!.position;
  const count = (await env.DB.prepare("SELECT COUNT(*) AS count FROM photos").first<{count:number}>())!.count;
  if (count >= MAX_PHOTOS) throw new ApiError(400, "Your slideshow holds 30 photos. Remove one before adding another.");
  const created = new Date().toISOString();
  await env.BUCKET.put(objectKey, image, {httpMetadata: {contentType: info.type}});
  // A stable queue ID makes retries safe even if the first response was interrupted.
  const result = await env.DB.prepare(
    "INSERT OR IGNORE INTO photos (id, object_key, upload_fingerprint, caption, alt, width, height, content_type, position, published, created_at) " +
    "SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ? WHERE (SELECT COUNT(*) FROM photos) < ?")
    .bind(id, objectKey, fingerprint, caption, alt, info.width, info.height, info.type, position, created, MAX_PHOTOS).run();
  if (!result.meta.changes) {
    const concurrent = await env.DB.prepare("SELECT * FROM photos WHERE id = ?").bind(id).first<Photo>();
    if (concurrent?.upload_fingerprint === fingerprint) return json({photo:photoJSON(concurrent,true),reused:true});
    if (concurrent?.object_key !== objectKey) await env.BUCKET.delete(objectKey);
    throw new ApiError(409, concurrent ? "This upload already belongs to a different photo. Choose the photo again." :
      "Your slideshow is full. Reload to see the latest photos.");
  }
  const row = await env.DB.prepare("SELECT * FROM photos WHERE id = ?").bind(id).first<Photo>();
  return json({ photo: photoJSON(row!, true) }, 201);
}
export async function updatePhoto(request: Request, id: string, env: Env) {
  const row = await env.DB.prepare("SELECT * FROM photos WHERE id = ?").bind(id).first<Photo>();
  if (!row) throw new ApiError(404, "This photo was already removed. Reload the list.");
  if (request.method === "DELETE") {
    const optimized = await photoVariants(env, id);
    const removed = await env.DB.prepare(
      "DELETE FROM photos WHERE id = ? AND (published = 0 OR (SELECT COUNT(*) FROM photos WHERE published = 1) > 1)")
      .bind(id).run();
    if (!removed.meta.changes) throw new ApiError(400, "Keep at least one photo visible. Add another photo first.");
    if (row.object_key) await env.BUCKET.delete(row.object_key);
    if (optimized) await Promise.all(optimized.variants.map(v => env.BUCKET.delete(v.key)));
    await env.DB.prepare("DELETE FROM settings WHERE key = ?").bind(variantSetting(id)).run();
    return json({ success: true });
  }
  const data = await readJSON(request);
  const caption = "caption" in data ? photoTextField(data, "caption", true) : row.caption;
  const alt = "alt" in data ? photoTextField(data, "alt") || caption : row.alt;
  if ("published" in data && typeof data.published !== "boolean") throw new ApiError(400, "Choose whether to show this photo.");
  const published = "published" in data ? Number(data.published) : row.published;
  const result = await env.DB.prepare(
    "UPDATE photos SET caption = ?, alt = ?, published = ? WHERE id = ? " +
    "AND (? = 1 OR published = 0 OR (SELECT COUNT(*) FROM photos WHERE published = 1) > 1)")
    .bind(caption, alt, published, id, published).run();
  if (!result.meta.changes) throw new ApiError(400, "Keep at least one photo visible. Add another photo first.");
  const updated = await env.DB.prepare("SELECT * FROM photos WHERE id = ?").bind(id).first<Photo>();
  return json({ photo: photoJSON(updated!, true, await photoVariants(env, id)) });
}
export async function reorderPhotos(request: Request, env: Env) {
  const data = await readJSON(request);
  const ids = data.ids;
  const rows = (await env.DB.prepare("SELECT id FROM photos").all<{id:string}>()).results;
  if (!Array.isArray(ids) || ids.length !== rows.length || new Set(ids).size !== ids.length ||
      !ids.every(id => typeof id === "string" && rows.some(row => row.id === id))) {
    throw new ApiError(409, "The photo list changed. Reload it before reordering.");
  }
  if (ids.length) await env.DB.batch(ids.map((id, index) =>
    env.DB.prepare("UPDATE photos SET position = ? WHERE id = ?").bind(index, id)));
  return listPhotos(env);
}
// Owner-only derivative upload. The original and its publication state remain authoritative.
// The caller is authenticated and CSRF checked by app.ts before this function runs.
export async function uploadPhotoVariants(request: Request, id: string, env: Env) {
  const row = await env.DB.prepare("SELECT * FROM photos WHERE id = ?").bind(id).first<Photo>();
  if (!row?.object_key) throw new ApiError(404, "This uploaded photo was not found. Refresh the gallery.");
  const type = request.headers.get("Content-Type") || "";
  if (!type.toLowerCase().startsWith("multipart/form-data;")) throw new ApiError(415, "Choose image files for optimization.");
  const bytes = await readLimited(request, MAX_VARIANT_BYTES * 3 + 32768);
  let form: FormData;
  try { form = await new Response(bytes, {headers:{"Content-Type":type}}).formData(); }
  catch { throw new ApiError(400, "The optimized photos could not be read. Try again."); }
  const original = await env.BUCKET.get(row.object_key);
  if (!original) throw new ApiError(404, "The original photo was not found.");
  const source = row.upload_fingerprint || await sha256(new Uint8Array(await original.arrayBuffer()));
  if (form.get("source_fingerprint") !== source) throw new ApiError(409, "The original photo changed. Refresh before optimizing it.");
  const previous = await photoVariants(env, id);
  if (previous?.source === source) return json({photo:photoJSON(row,true,previous),reused:true});
  const variants: PhotoVariant[] = [];
  const pending: Array<{key:string;image:Uint8Array;type:string}> = [];
  for (const edge of PHOTO_VARIANT_EDGES) {
    const file = form.get("size_" + edge);
    if (file === null) continue;
    if (typeof file === "string" || !file.size || file.size > MAX_VARIANT_BYTES) throw new ApiError(400, "An optimized photo is too large.");
    const image = new Uint8Array(await file.arrayBuffer()), info = imageInfo(image);
    const scale = Math.min(1, edge / Math.max(row.width,row.height));
    if (!["image/jpeg","image/webp"].includes(info.type) ||
        Math.abs(info.width - Math.max(1,Math.round(row.width*scale))) > 1 ||
        Math.abs(info.height - Math.max(1,Math.round(row.height*scale))) > 1) {
      throw new ApiError(400, "Keep the complete photo and its original proportions when optimizing.");
    }
    const key = "showcase/" + id + "/variants/" + source + "/" + edge + "-" + await sha256(image);
    variants.push({edge,width:info.width,height:info.height,contentType:info.type,key,bytes:image.length});
    pending.push({key,image,type:info.type});
  }
  const expected = PHOTO_VARIANT_EDGES.filter((edge,index,all) => index === 0 || Math.min(all[index-1],Math.max(row.width,row.height)) !== Math.min(edge,Math.max(row.width,row.height)));
  if (variants.length !== expected.length || !expected.every(edge => variants.some(v => v.edge === edge))) {
    throw new ApiError(400, "Prepare every image size before saving. Try optimizing this photo again.");
  }
  const optimized: PhotoVariants = {source,originalBytes:original.size,variants};
  try {
    for (const item of pending) await env.BUCKET.put(item.key,item.image,{httpMetadata:{contentType:item.type}});
    // Do not restore a photo removed while its variants were being prepared.
    const saved = await env.DB.prepare("INSERT INTO settings (key,value) SELECT ?, ? WHERE EXISTS (SELECT 1 FROM photos WHERE id = ? AND object_key = ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(variantSetting(id),JSON.stringify(optimized),id,row.object_key).run();
    if (!saved.meta.changes) throw new ApiError(409,"This photo was removed. Refresh the gallery.");
  } catch (error) {
    await Promise.all(pending.filter(v => !previous?.variants.some(old => old.key === v.key)).map(v => env.BUCKET.delete(v.key)));
    throw error;
  }
  if (previous) await Promise.all(previous.variants.filter(old => !variants.some(v => v.key === old.key)).map(v => env.BUCKET.delete(v.key)));
  return json({photo:photoJSON(row,true,optimized),reused:false});
}
function matchesPhotoETag(request: Request, etag: string | null) {
  return !!etag && (request.headers.get("If-None-Match") || "").split(",").some(tag =>
    tag.trim().replace(/^W\//, "") === etag || tag.trim() === "*");
}
export async function servePhoto(request: Request, id: string, env: Env) {
  if (!/^[A-Za-z0-9-]{8,80}$/.test(id)) throw new ApiError(404, "Photo not found.");
  // A live alias lets the HTML display real work before JavaScript fetches the
  // catalogue. Resolve publication/order every time; never pin a deleted photo.
  const firstPhoto = id === "gallery-first";
  let row: Photo | null;
  if (firstPhoto) {
    const initialized = await env.DB.prepare("SELECT value FROM settings WHERE key = 'photos_initialized'").first();
    row = initialized
      ? await env.DB.prepare("SELECT * FROM photos WHERE published = 1 ORDER BY position, created_at, id LIMIT 1").first<Photo>()
      : INITIAL[0];
  } else row = await env.DB.prepare("SELECT * FROM photos WHERE id = ?").bind(id).first<Photo>();
  if (!row) throw new ApiError(404, "Photo not found.");
  if (!row.published) {
    try { await requireOwner(request, env); } catch { throw new ApiError(404, "Photo not found."); }
  }
  const requestedSize = new URL(request.url).searchParams.get("size");
  if (requestedSize !== null && !PHOTO_VARIANT_EDGES.some(edge => String(edge) === requestedSize)) {
    throw new ApiError(404,"Photo size not found.");
  }
  if (firstPhoto && row.asset_path && !row.object_key) {
    const assetURL = new URL(row.asset_path, request.url);
    const asset = await env.ASSETS.fetch(new Request(assetURL, {method:request.method}));
    if (!asset.ok) throw new ApiError(404, "Photo not found.");
    const headers = new Headers(asset.headers);
    headers.set("Content-Type", row.content_type);
    headers.set("Cache-Control", "private, no-cache, max-age=0, must-revalidate");
    headers.set("Vary", "Cookie");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Content-Disposition", "inline");
    headers.set("X-Gallery-Photo-Id", row.id);
    if (matchesPhotoETag(request, headers.get("ETag"))) return new Response(null, {status:304,headers});
    return new Response(request.method === "HEAD" ? null : asset.body, {headers});
  }
  if (!row.object_key) throw new ApiError(404, "Photo not found.");
  let selected: PhotoVariant | undefined;
  if (firstPhoto || requestedSize !== null) {
    const choices = (await photoVariants(env,row.id))?.variants || [];
    selected = choices.find(v => v.edge === Number(requestedSize || 960));
    if (!selected && firstPhoto) selected = choices.slice().sort((a,b) => a.edge-b.edge).find(v => v.edge >= 960) || choices[choices.length-1];
    if (!selected && !firstPhoto) throw new ApiError(404,"Photo size not found.");
  }
  let object = await env.BUCKET.get(selected?.key || row.object_key);
  if (!object && firstPhoto && selected) {
    // Optimization is optional and resumable. The first real photo must still
    // display if a derivative has not been generated or is temporarily absent.
    selected = undefined;
    object = await env.BUCKET.get(row.object_key);
  }
  if (!object) throw new ApiError(404, "Photo not found.");
  const headers: Record<string,string> = {
    "Content-Type": selected?.contentType || row.content_type,
    "Cache-Control": row.published ? "private, no-cache, max-age=0, must-revalidate" : "private, no-store",
    "X-Content-Type-Options":"nosniff", "Content-Disposition":"inline", "ETag":object.httpEtag,
    "Vary":"Cookie", "X-Gallery-Photo-Id":row.id,
  };
  // Revalidate only after the current publication/owner checks. A hidden or deleted
  // photo can never be resurrected from a shared cache or a matching old ETag.
  if (row.published && matchesPhotoETag(request, object.httpEtag)) return new Response(null,{status:304,headers});
  headers["Content-Length"] = String(object.size);
  return new Response(request.method === "HEAD" ? null : object.body,{headers});
}
