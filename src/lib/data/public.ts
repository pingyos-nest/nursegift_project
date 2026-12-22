import "server-only";
import type { RowDataPacket } from "mysql2";
import { pool } from "../db";
import { decodeEntities } from "../utils/text";
import { giftImageUrl } from "../gift-image-url";
import { IMAGE_V, imageJoin } from "./images";

export type GiftType = "main" | "sub";

export interface Gift {
  key: string; // unique across both tables, e.g. "12_main"
  name: string;
  giftname: string;
  type: GiftType;
  datagroup: number | null;
  dateCreate: string | null;
  imageUrl: string | null; // prize picture
}

interface GiftRow extends RowDataPacket {
  id: number;
  name: string;
  giftname: string;
  dateCreate: Date | string | null;
  gift_type: GiftType;
  datagroup?: number | null;
  gift_id?: number | null;
  img_v?: number | null;
}

function toGift(row: GiftRow): Gift {
  const d = row.dateCreate ? new Date(row.dateCreate) : null;
  return {
    key: `${row.id}_${row.gift_type}`,
    name: row.name,
    giftname: decodeEntities(row.giftname),
    type: row.gift_type,
    datagroup: row.datagroup == null ? null : Number(row.datagroup),
    dateCreate: d && !isNaN(d.getTime()) ? d.toISOString() : null,
    imageUrl: row.gift_id ? giftImageUrl(row.gift_type, Number(row.gift_id), row.img_v == null ? null : Number(row.img_v)) : null,
  };
}

function newestFirst(a: Gift, b: Gift) {
  return (b.dateCreate ? Date.parse(b.dateCreate) : 0) - (a.dateCreate ? Date.parse(a.dateCreate) : 0);
}

async function getSettings(): Promise<Map<string, string>> {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT setting_key, setting_value FROM settings WHERE setting_key LIKE 'live_show_%'",
  );
  return new Map(rows.map((r) => [r.setting_key as string, String(r.setting_value)]));
}

/** Port of livedata/livedata.php — latest 50 awarded gifts for the live feed. */
export async function getLiveGifts(limit = 50): Promise<Gift[]> {
  let settings = new Map<string, string>();
  try {
    settings = await getSettings();
  } catch {
    // settings table missing → everything visible (same default as PHP)
  }


  const results: Gift[] = [];

  // Main prizes can be hidden per set; sub prizes (attendee draw) with one switch.
  const [groupRows] = await pool.query<RowDataPacket[]>("SELECT DISTINCT datagroup FROM `group`");
  const visibleSets = groupRows
    .map((g) => Number(g.datagroup))
    .filter((dg) => (settings.get(`live_show_main_group_${dg}`) ?? "1") === "1");
  if (visibleSets.length) {
    const [rows] = await pool.query<GiftRow[]>(
      `SELECT u.id, u.name, u.giftname, u.dateCreate, g.datagroup, g.id AS gift_id, ${IMAGE_V}, 'main' AS gift_type
         FROM user u JOIN gif_main g ON u.groupId = g.id ${imageJoin("main", "g")}
        WHERE g.datagroup IN (?) ORDER BY u.id DESC LIMIT ?`,
      [visibleSets, limit],
    );
    results.push(...rows.map(toGift));
  }
  if ((settings.get("live_show_sub") ?? "1") === "1") {
    const [rows] = await pool.query<GiftRow[]>(
      `SELECT u.id, u.name, u.giftname, u.dateCreate, NULL AS datagroup, g.id AS gift_id, ${IMAGE_V}, 'sub' AS gift_type
         FROM user_sub u LEFT JOIN gif_sub g ON u.groupId = g.id ${imageJoin("sub", "g")}
        ORDER BY u.id DESC LIMIT ?`,
      [limit],
    );
    results.push(...rows.map(toGift));
  }

  return results.sort(newestFirst).slice(0, limit);
}

/** Port of livedata/search_api.php — search both prize tables by name/number. */
export async function searchGifts(keyword: string, limit = 10): Promise<Gift[]> {
  const like = `%${keyword}%`;
  const [[main], [sub]] = await Promise.all([
    pool.query<GiftRow[]>(
      `SELECT u.id, u.name, u.giftname, u.dateCreate, g.datagroup, g.id AS gift_id, ${IMAGE_V}, 'main' AS gift_type
         FROM \`user\` u LEFT JOIN gif_main g ON u.groupId = g.id ${imageJoin("main", "g")}
        WHERE u.name LIKE ? ORDER BY u.id DESC LIMIT ?`,
      [like, limit],
    ),
    pool.query<GiftRow[]>(
      `SELECT u.id, u.name, u.giftname, u.dateCreate, NULL AS datagroup, g.id AS gift_id, ${IMAGE_V}, 'sub' AS gift_type
         FROM user_sub u LEFT JOIN gif_sub g ON u.groupId = g.id ${imageJoin("sub", "g")}
        WHERE u.name LIKE ? ORDER BY u.id DESC LIMIT ?`,
      [like, limit],
    ),
  ]);
  return [...main, ...sub].map(toGift).sort(newestFirst).slice(0, limit);
}

export const MIN_SEARCH_LENGTH = 4;
