import { withBase } from "./base-path";

/** URL of a prize picture, or null when the prize has none. `v` busts the long browser cache after a change. */
export function giftImageUrl(kind: "main" | "sub", id: number, v: number | null | undefined): string | null {
  return v ? withBase(`/api/gift-image/${kind}/${id}?v=${v}`) : null;
}
