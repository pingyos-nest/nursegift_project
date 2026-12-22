import { getGiftImage } from "@/lib/data/images";

/** Public prize pictures. URLs carry ?v=<updated time>, so they can be cached for a year. */
export async function GET(request: Request, { params }: RouteContext<"/api/gift-image/[kind]/[id]">) {
  const { kind, id } = await params;
  const giftId = Number(id);
  if ((kind !== "main" && kind !== "sub") || !Number.isInteger(giftId) || giftId <= 0) {
    return new Response("Not found", { status: 404 });
  }
  const img = await getGiftImage(kind, giftId);
  if (!img) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

  const versioned = new URL(request.url).searchParams.get("v") === String(img.v);
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=60",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
