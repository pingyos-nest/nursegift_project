import { drawSubPrize } from "@/lib/data/registration";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (!(await rateLimit("draw", 12, 60_000))) {
    return Response.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }
  let body: { code?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "invalid_code" }, { status: 400 });
  }
  try {
    const result = await drawSubPrize(body.code);
    return Response.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    console.error("draw failed:", err);
    return Response.json({ ok: false, error: "server" }, { status: 500 });
  }
}
