import { register } from "@/lib/data/registration";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (!(await rateLimit("register", 10, 60_000))) {
    return Response.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }
  let body: { code?: unknown; fullname?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "invalid_code" }, { status: 400 });
  }
  try {
    const result = await register(body.code, body.fullname);
    return Response.json(result, { status: result.ok ? 200 : result.error === "duplicate" ? 409 : 400 });
  } catch (err) {
    console.error("register failed:", err);
    return Response.json({ ok: false, error: "server" }, { status: 500 });
  }
}
