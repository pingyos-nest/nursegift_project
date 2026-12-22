"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CreditCard, Dices, Gift, Info, Loader2, PartyPopper, RotateCcw } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";
import { withBase } from "@/lib/base-path";

type Result = { code: string; fullname: string; giftname: string; imageUrl: string | null; already: boolean };
export type ReelPrize = { name: string; imageUrl: string | null };

// Reel geometry
const CARD_W = 128; // px
const GAP = 12;
const STEP = CARD_W + GAP;
const REEL_LEN = 48; // cards in the strip
const WIN_INDEX = 40; // where the prize is placed (far enough for a long spin)
const SPIN_MS = 5200;
const REVEAL_DELAY_MS = 900; // pause on the winning card before the result screen

function shuffled<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Strip of prize names with `winner` at WIN_INDEX. Shuffled only for a spin — the idle strip
 * is rendered on the server too, so it must be deterministic (no hydration mismatch).
 */
function buildReel(prizes: ReelPrize[], winner?: ReelPrize): ReelPrize[] {
  const pool = prizes.length ? prizes : [{ name: "?", imageUrl: null }];
  const reel: ReelPrize[] = [];
  while (reel.length < REEL_LEN) reel.push(...(winner ? shuffled(pool) : pool));
  reel.length = REEL_LEN;
  if (winner) reel[WIN_INDEX] = winner;
  return reel;
}

export function DrawForm({ t, lang, prizes }: { t: Dictionary; lang: string; prizes: ReelPrize[] }) {
  const [code, setCode] = useState("");
  const [phase, setPhase] = useState<"idle" | "loading" | "spinning" | "landed" | "done">("idle");
  const [reel, setReel] = useState<ReelPrize[]>(() => buildReel(prizes));
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<{ text: string; register?: boolean } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Idle: centre the strip on the first card so the line sits on a card.
  useEffect(() => {
    if (phase !== "idle" || !strip.current || !viewport.current) return;
    strip.current.style.transition = "none";
    strip.current.style.transform = `translateX(${viewport.current.clientWidth / 2 - CARD_W / 2 - STEP * 2}px)`;
  }, [phase, reel]);

  const messages: Record<string, string> = {
    not_registered: t.draw_error_not_registered,
    sold_out: t.draw_error_sold_out,
    closed: t.draw_closed_title,
    invalid_code: t.register_error_code,
    rate_limited: t.form_error_rate_limited,
  };

  function spinTo(data: Result) {
    const el = strip.current;
    const vp = viewport.current;
    if (!el || !vp) {
      setResult(data);
      setPhase("done");
      return;
    }
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduceMotion ? 600 : SPIN_MS;
    // Land somewhere inside the winning card (not always dead-centre) so it feels natural.
    const jitter = (Math.random() - 0.5) * CARD_W * 0.6;
    const target = vp.clientWidth / 2 - (WIN_INDEX * STEP + CARD_W / 2) + jitter;

    setReel(buildReel(prizes, { name: data.giftname, imageUrl: data.imageUrl }));
    setPhase("spinning");
    // Wait for the new strip to render, then animate from the start position.
    requestAnimationFrame(() => {
      el.style.transition = "none";
      el.style.transform = `translateX(${vp.clientWidth / 2 - CARD_W / 2}px)`;
      void el.offsetWidth; // flush so the transition starts from here
      el.style.transition = `transform ${duration}ms cubic-bezier(0.08, 0.82, 0.17, 1)`;
      el.style.transform = `translateX(${target}px)`;
    });
    timers.current.push(
      setTimeout(() => setPhase("landed"), duration),
      setTimeout(() => {
        setResult(data);
        setPhase("done");
      }, duration + REVEAL_DELAY_MS),
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setError(null);
    setPhase("loading");
    try {
      // The server picks the prize; the reel only animates the result it returns.
      const res = await fetch(withBase("/api/draw"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError({ text: messages[data.error] ?? t.search_error_generic, register: data.error === "not_registered" });
        setPhase("idle");
      } else if (data.already) {
        setResult(data); // already drawn → show the stored result straight away
        setPhase("done");
      } else {
        spinTo(data);
      }
    } catch {
      setError({ text: t.search_error_connection });
      setPhase("idle");
    }
  }

  function reset() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setResult(null);
    setCode("");
    setReel(buildReel(prizes));
    setPhase("idle");
  }

  if (phase === "done" && result) {
    return (
      <div className="mx-auto max-w-md animate-spotlight rounded-3xl bg-gradient-to-br from-brand-500 to-brand-700 p-8 text-center text-white shadow-xl">
        <PartyPopper className="mx-auto size-12" aria-hidden />
        {result.already && (
          <p className="mx-auto mt-3 flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-sm">
            <Info className="size-4" aria-hidden /> {t.draw_already}
          </p>
        )}
        {result.imageUrl && (
          <Image src={result.imageUrl} alt={result.giftname} width={320} height={240} unoptimized className="mx-auto mt-4 aspect-[4/3] w-full max-w-xs rounded-2xl object-cover shadow-lg ring-4 ring-white/30" />
        )}
        <p className="mt-4 opacity-90">{t.draw_result_title}</p>
        <p className="mt-2 flex items-center justify-center gap-2 text-3xl font-bold break-words sm:text-4xl">
          {!result.imageUrl && <Gift className="size-8 shrink-0" aria-hidden />} {result.giftname}
        </p>
        <div className="mx-auto mt-6 w-fit rounded-2xl bg-white/15 px-6 py-3">
          <p className="font-medium">{result.fullname}</p>
          <p className="text-sm tracking-wider opacity-80">{t.register_code} {result.code}</p>
        </div>
        <button onClick={reset} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-medium text-brand-700 hover:bg-brand-50">
          <RotateCcw className="size-4" aria-hidden /> {t.draw_again}
        </button>
      </div>
    );
  }

  const busy = phase !== "idle";
  return (
    <div className="space-y-5">
      <PrizeReel reel={reel} viewport={viewport} strip={strip} landed={phase === "landed"} spinning={phase === "spinning"} />

      <form onSubmit={onSubmit} className="mx-auto max-w-md space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <label className="block">
          <span className="sr-only">{t.register_code}</span>
          <span className="relative block">
            <CreditCard className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-stone-400" aria-hidden />
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              maxLength={50}
              inputMode="numeric"
              autoComplete="off"
              disabled={busy}
              placeholder={t.draw_code_placeholder}
              className="w-full rounded-xl border border-stone-300 bg-white py-3.5 pl-11 pr-4 text-center text-2xl tracking-widest outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
            />
          </span>
        </label>
        {error && (
          <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-700">
            <p className="flex items-center gap-2"><AlertCircle className="size-5 shrink-0" aria-hidden /> {error.text}</p>
            {error.register && (
              <Link href={`/${lang}/register`} className="mt-2 inline-block font-medium underline">{t.nav_register}</Link>
            )}
          </div>
        )}
        <button disabled={busy || !code.trim()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 py-3.5 text-lg font-semibold text-white transition hover:bg-brand-600 disabled:opacity-60">
          {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Dices className="size-5" aria-hidden />}
          {busy ? t.draw_drawing : t.draw_submit}
        </button>
      </form>
    </div>
  );
}

function PrizeReel({
  reel, viewport, strip, spinning, landed,
}: {
  reel: ReelPrize[];
  viewport: React.RefObject<HTMLDivElement | null>;
  strip: React.RefObject<HTMLDivElement | null>;
  spinning: boolean;
  landed: boolean;
}) {
  const cards = useMemo(() => reel.map((p, i) => ({ ...p, i })), [reel]);
  return (
    <div
      ref={viewport}
      aria-hidden
      className="relative overflow-hidden rounded-2xl border border-stone-200 bg-gradient-to-b from-white to-stone-50 py-5 shadow-sm"
    >
      {/* Centre line + markers */}
      <div className="pointer-events-none absolute inset-y-0 left-1/2 z-20 -translate-x-1/2">
        <div className="absolute left-1/2 top-0 size-0 -translate-x-1/2 border-x-[10px] border-t-[12px] border-x-transparent border-t-brand-500" />
        {/* The line fades out once the reel stops so it doesn't cover the winning card's text */}
        <div className={`mx-auto h-full w-1 rounded-full bg-brand-500 shadow-[0_0_8px_rgba(255,106,0,0.5)] transition-opacity duration-300 ${landed ? "opacity-0" : "opacity-100"}`} />
        <div className="absolute bottom-0 left-1/2 size-0 -translate-x-1/2 border-x-[10px] border-b-[12px] border-x-transparent border-b-brand-500" />
      </div>
      {/* Edge fades */}
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-white to-transparent sm:w-24" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-white to-transparent sm:w-24" />

      <div ref={strip} className="flex will-change-transform" style={{ gap: GAP }}>
        {cards.map(({ name, imageUrl, i }) => {
          const isWinner = landed && i === WIN_INDEX;
          return (
            <div
              key={i}
              style={{ width: CARD_W }}
              className={`flex h-40 shrink-0 flex-col items-center gap-2 overflow-hidden rounded-xl border text-center transition duration-300 ${imageUrl ? "justify-start" : "justify-center"} ${
                isWinner
                  ? "z-10 scale-110 border-brand-500 bg-brand-500 text-white shadow-lg"
                  : landed
                    ? "border-stone-200 bg-white opacity-40"
                    : "border-stone-200 bg-white"
              } ${spinning ? "blur-[0.3px]" : ""}`}
            >
              {imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- tiny decorative reel thumbnails, already resized server-side
                <img src={imageUrl} alt="" draggable={false} className="h-24 w-full shrink-0 object-cover" />
              ) : (
                <span className={`flex size-10 items-center justify-center rounded-full ${isWinner ? "bg-white/20" : "bg-brand-50 text-brand-600"}`}>
                  <Gift className="size-5" />
                </span>
              )}
              <span className={`line-clamp-2 px-3 text-sm font-semibold leading-tight ${imageUrl ? "pb-2" : ""}`}>{name}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
