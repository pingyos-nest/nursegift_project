import "server-only";
import { randomInt } from "node:crypto";
import { connection } from "next/server";
import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { pool } from "../db";
import { decodeEntities, toIso } from "../utils/text";
import { giftImageUrl } from "../gift-image-url";
import { IMAGE_V, imageJoin } from "./images";

// ---------- Flags (admin switches) ----------

export const FLAG_KEYS = { registrationOpen: "registration_open", drawOpen: "sub_draw_open" } as const;
export type FlagName = keyof typeof FLAG_KEYS;

export async function getFlags(): Promise<Record<FlagName, boolean>> {
  // Admin switches change at any time: always read at request time, never at build
  // (there is no database during `next build` in Docker).
  await connection();
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT setting_key, setting_value FROM settings WHERE setting_key IN (?, ?)",
      [FLAG_KEYS.registrationOpen, FLAG_KEYS.drawOpen],
    );
    const map = new Map(rows.map((r) => [String(r.setting_key), String(r.setting_value)]));
    return {
      registrationOpen: (map.get(FLAG_KEYS.registrationOpen) ?? "1") === "1",
      drawOpen: (map.get(FLAG_KEYS.drawOpen) ?? "0") === "1",
    };
  } catch {
    return { registrationOpen: false, drawOpen: false };
  }
}

// ---------- Input rules ----------

export const CODE_MAX = 50;
export const NAME_MAX = 255;

/** Card numbers: letters, digits and dashes. Kept as typed (leading zeros matter), trimmed, upper-cased. */
export function normalizeCode(raw: unknown): string | null {
  const code = String(raw ?? "").trim().toUpperCase();
  if (!code || code.length > CODE_MAX || !/^[0-9A-Z-]+$/.test(code)) return null;
  return code;
}

export function normalizeName(raw: unknown): string | null {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > NAME_MAX) return null;
  return name;
}

// ---------- Registration ----------

export type RegisterResult =
  | { ok: true; code: string; fullname: string }
  | { ok: false; error: "closed" | "invalid_code" | "invalid_name" | "duplicate" };

export async function register(rawCode: unknown, rawName: unknown, opts: { force?: boolean } = {}): Promise<RegisterResult> {
  const code = normalizeCode(rawCode);
  const fullname = normalizeName(rawName);
  if (!code) return { ok: false, error: "invalid_code" };
  if (!fullname) return { ok: false, error: "invalid_name" };
  if (!opts.force && !(await getFlags()).registrationOpen) return { ok: false, error: "closed" };
  try {
    await pool.query("INSERT INTO registrations (code, fullname) VALUES (?, ?)", [code, fullname]);
  } catch (err) {
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") return { ok: false, error: "duplicate" };
    throw err;
  }
  return { ok: true, code, fullname };
}

// ---------- Sub prize draw ----------

async function subImageUrl(conn: PoolConnection, giftId: number): Promise<string | null> {
  const [rows] = await conn.query<RowDataPacket[]>(
    "SELECT UNIX_TIMESTAMP(updated_at) AS v FROM gift_images WHERE kind = 'sub' AND gift_id = ?",
    [giftId],
  );
  return giftImageUrl("sub", giftId, rows.length ? Number(rows[0].v) : null);
}

export type DrawResult =
  | { ok: true; code: string; fullname: string; giftname: string; imageUrl: string | null; drawnAt: string | null; already: boolean }
  | { ok: false; error: "closed" | "invalid_code" | "not_registered" | "sold_out" };

/**
 * One draw per registration code. Picks uniformly among the remaining *units* of every sub prize
 * (a prize with 40 left is 4× as likely as one with 10 left). Runs in a transaction that locks the
 * sub-prize rows, so concurrent draws can never over-allocate stock or let a code draw twice.
 */
export async function drawSubPrize(rawCode: unknown): Promise<DrawResult> {
  const code = normalizeCode(rawCode);
  if (!code) return { ok: false, error: "invalid_code" };

  const conn = await pool.getConnection();
  try {
    // READ COMMITTED + taking the lock *first*: every read below sees draws committed by
    // concurrent requests. (Under the default REPEATABLE READ, a read before the lock would pin
    // an old snapshot and stock could be over-allocated.)
    await conn.query("SET TRANSACTION ISOLATION LEVEL READ COMMITTED");
    await conn.beginTransaction();
    // Serialise all draws on the prize pool — must be the first statement.
    const [gifts] = await conn.query<RowDataPacket[]>("SELECT id, giftname, quantity FROM gif_sub ORDER BY id FOR UPDATE");

    const [reg] = await conn.query<RowDataPacket[]>("SELECT fullname FROM registrations WHERE code = ?", [code]);
    if (!reg.length) {
      await conn.rollback();
      return { ok: false, error: "not_registered" };
    }
    const fullname = String(reg[0].fullname);

    const [prev] = await conn.query<RowDataPacket[]>(
      "SELECT groupId, giftname, dateCreate FROM user_sub WHERE name = ? ORDER BY id LIMIT 1",
      [code],
    );
    if (prev.length) {
      const imageUrl = await subImageUrl(conn, Number(prev[0].groupId));
      await conn.rollback();
      return { ok: true, code, fullname, giftname: decodeEntities(prev[0].giftname), imageUrl, drawnAt: toIso(prev[0].dateCreate), already: true };
    }

    // Admin may close the draw — but people who already drew can still see their result (above).
    const [flag] = await conn.query<RowDataPacket[]>("SELECT setting_value FROM settings WHERE setting_key = 'sub_draw_open'");
    if (String(flag[0]?.setting_value ?? "0") !== "1") {
      await conn.rollback();
      return { ok: false, error: "closed" };
    }

    const [given] = await conn.query<RowDataPacket[]>("SELECT groupId, COUNT(*) AS n FROM user_sub GROUP BY groupId");
    const used = new Map(given.map((r) => [Number(r.groupId), Number(r.n)]));
    const pool_ = gifts
      .map((g) => ({ id: Number(g.id), giftname: String(g.giftname), left: Math.max(0, Number(g.quantity) - (used.get(Number(g.id)) ?? 0)) }))
      .filter((g) => g.left > 0);
    const total = pool_.reduce((s, g) => s + g.left, 0);
    if (total === 0) {
      await conn.rollback();
      return { ok: false, error: "sold_out" };
    }

    let pick = randomInt(total);
    const won = pool_.find((g) => (pick -= g.left) < 0)!;
    await conn.query("INSERT INTO user_sub (name, giftname, groupId, dateCreate) VALUES (?, ?, ?, NOW())", [code, won.giftname, won.id]);
    await conn.commit();
    const imageUrl = await subImageUrl(conn, won.id);
    return { ok: true, code, fullname, giftname: decodeEntities(won.giftname), imageUrl, drawnAt: new Date().toISOString(), already: false };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

// ---------- Admin views ----------

export interface SubStock {
  id: number;
  giftname: string;
  imageUrl: string | null;
  quantity: number;
  given: number;
  left: number;
}

export async function getSubStock(): Promise<SubStock[]> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT g.id, g.giftname, g.quantity, COUNT(u.id) AS given, ${IMAGE_V}
       FROM gif_sub g LEFT JOIN user_sub u ON u.groupId = g.id ${imageJoin("sub", "g")}
      GROUP BY g.id, gi.updated_at ORDER BY g.id`,
  );
  return rows.map((r) => {
    const quantity = Number(r.quantity);
    const given = Number(r.given);
    return {
      id: Number(r.id),
      giftname: decodeEntities(r.giftname),
      imageUrl: giftImageUrl("sub", Number(r.id), r.img_v == null ? null : Number(r.img_v)),
      quantity, given, left: Math.max(0, quantity - given),
    };
  });
}

export interface RegistrationRow {
  id: number;
  code: string;
  fullname: string;
  createdAt: string | null;
  prize: string | null;
  winnerId: number | null;
  drawnAt: string | null;
}

export const REG_PER_PAGE = 50;

export async function listRegistrations(opts: { q?: string; status?: "all" | "drawn" | "waiting"; page: number }) {
  const where: string[] = ["1=1"];
  const params: unknown[] = [];
  if (opts.q) {
    where.push("(r.code LIKE ? OR r.fullname LIKE ?)");
    params.push(`%${opts.q}%`, `%${opts.q}%`);
  }
  if (opts.status === "drawn") where.push("u.id IS NOT NULL");
  if (opts.status === "waiting") where.push("u.id IS NULL");
  const w = where.join(" AND ");
  // First draw per code (there is only ever one, but be safe with legacy data).
  const join = `LEFT JOIN user_sub u ON u.id = (SELECT MIN(id) FROM user_sub WHERE name = r.code)`;

  const [[cnt]] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM registrations r ${join} WHERE ${w}`, params);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT r.id, r.code, r.fullname, r.created_at, u.id AS winner_id, u.giftname, u.dateCreate
       FROM registrations r ${join}
      WHERE ${w}
      ORDER BY r.id DESC LIMIT ? OFFSET ?`,
    [...params, REG_PER_PAGE, (opts.page - 1) * REG_PER_PAGE],
  );
  const [[summary]] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS registered,
            (SELECT COUNT(DISTINCT u.name) FROM user_sub u JOIN registrations r2 ON r2.code = u.name) AS drawn
       FROM registrations`,
  );
  return {
    total: Number(cnt.total),
    registered: Number(summary.registered),
    drawn: Number(summary.drawn),
    rows: rows.map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      fullname: String(r.fullname),
      createdAt: toIso(r.created_at),
      prize: r.giftname == null ? null : decodeEntities(r.giftname),
      winnerId: r.winner_id == null ? null : Number(r.winner_id),
      drawnAt: toIso(r.dateCreate),
    })) as RegistrationRow[],
  };
}

export async function countRegistrations(): Promise<number> {
  const [[r]] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM registrations");
  return Number(r.n);
}
