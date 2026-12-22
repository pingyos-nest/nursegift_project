import "server-only";
import sharp from "sharp";
import type { RowDataPacket } from "mysql2";
import { pool } from "../db";

export type ImageKind = "main" | "sub";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_SIDE = 800;

/**
 * Normalise any uploaded photo: fix phone rotation, shrink to fit 800×800, re-encode as WebP.
 * Re-encoding also strips metadata (GPS etc.) and rejects anything that isn't a real image.
 */
export async function processImage(input: Uint8Array) {
  const { data, info } = await sharp(input, { failOn: "error", limitInputPixels: 50_000_000 })
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, mime: "image/webp" };
}

export async function saveGiftImage(kind: ImageKind, giftId: number, input: Uint8Array) {
  const img = await processImage(input);
  await pool.query(
    `INSERT INTO gift_images (kind, gift_id, mime, data, width, height) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE mime = VALUES(mime), data = VALUES(data), width = VALUES(width), height = VALUES(height), updated_at = NOW()`,
    [kind, giftId, img.mime, img.data, img.width, img.height],
  );
  return img;
}

export async function deleteGiftImage(kind: ImageKind, giftId: number) {
  await pool.query("DELETE FROM gift_images WHERE kind = ? AND gift_id = ?", [kind, giftId]);
}

export async function getGiftImage(kind: ImageKind, giftId: number) {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT mime, data, UNIX_TIMESTAMP(updated_at) AS v FROM gift_images WHERE kind = ? AND gift_id = ?",
    [kind, giftId],
  );
  if (!rows.length) return null;
  return { mime: String(rows[0].mime), data: rows[0].data as Buffer, v: Number(rows[0].v) };
}

/** SQL fragment: `img_v` = image version (unix time) or NULL. Use with `alias` = the prize table alias. */
export const imageJoin = (kind: ImageKind, alias: string) =>
  `LEFT JOIN gift_images gi ON gi.kind = '${kind}' AND gi.gift_id = ${alias}.id`;
export const IMAGE_V = "UNIX_TIMESTAMP(gi.updated_at) AS img_v";
