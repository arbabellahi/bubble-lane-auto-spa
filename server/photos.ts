import { ApiError, json, readJSON, readLimited, requireOwner, sha256, textField, type Env } from "./security.ts";

export const MAX_PHOTOS = 30;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_PHOTO_TEXT = 1000;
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
function photoTextField(data: Record<string, unknown>, key: string, required = false) {
  // Multipart textareas use CRLF on the wire; count and store each line break once.
  const value = typeof data[key] === "string" ? data[key].replace(/\r\n?/g, "\n") : data[key];
  return textField({ [key]: value }, key, MAX_PHOTO_TEXT, required ? 1 : 0);
}
function photoJSON(row: Photo, admin = false) {
  return { id: row.id, url: row.asset_path || "/media/" + row.id,
    caption: row.caption, alt: row.alt, width: row.width, height: row.height, position: row.position,
    ...(admin ? { published: !!row.published, createdAt: row.created_at } : {}) };
}
export async function publicPhotos(env: Env) {
  const initialized = await env.DB.prepare("SELECT value FROM settings WHERE key = 'photos_initialized'").first();
  const rows = initialized
    ? (await env.DB.prepare("SELECT * FROM photos WHERE published = 1 ORDER BY position, created_at").all<Photo>()).results
    : INITIAL;
  return json({ photos: rows.map(row => photoJSON(row)) });
}
async function initializePhotos(env: Env) {
  await env.DB.batch([
    ...INITIAL.map(p => env.DB.prepare(
      "INSERT OR IGNORE INTO photos (id, asset_path, caption, alt, width, height, content_type, position, published, created_at) " +
      "SELECT ?, ?, ?, ?, ?, ?, ?, ?, 1, ? WHERE NOT EXISTS (SELECT 1 FROM settings WHERE key = 'photos_initialized')")
      .bind(p.id, p.asset_path, p.caption, p.alt, p.width, p.height, p.content_type, p.position, p.created_at)),
    env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('photos_initialized', '1')"),
  ]);
}
export async function listPhotos(env: Env) {
  await initializePhotos(env);
  const rows = (await env.DB.prepare("SELECT * FROM photos ORDER BY position, created_at").all<Photo>()).results;
  return json({ photos: rows.map(p => photoJSON(p, true)) });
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
    const removed = await env.DB.prepare(
      "DELETE FROM photos WHERE id = ? AND (published = 0 OR (SELECT COUNT(*) FROM photos WHERE published = 1) > 1)")
      .bind(id).run();
    if (!removed.meta.changes) throw new ApiError(400, "Keep at least one photo visible. Add another photo first.");
    if (row.object_key) await env.BUCKET.delete(row.object_key);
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
  return json({ photo: photoJSON(updated!, true) });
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
export async function servePhoto(request: Request, id: string, env: Env) {
  if (!/^[A-Za-z0-9-]{8,80}$/.test(id)) throw new ApiError(404, "Photo not found.");
  const row = await env.DB.prepare("SELECT * FROM photos WHERE id = ?").bind(id).first<Photo>();
  if (!row || !row.object_key) throw new ApiError(404, "Photo not found.");
  if (!row.published) {
    try { await requireOwner(request, env); } catch { throw new ApiError(404, "Photo not found."); }
  }
  const object = await env.BUCKET.get(row.object_key);
  if (!object) throw new ApiError(404, "Photo not found.");
  return new Response(request.method === "HEAD" ? null : object.body, {headers:{
    "Content-Type": row.content_type, "Content-Length": String(object.size),
    "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline", "ETag": object.httpEtag,
  }});
}
