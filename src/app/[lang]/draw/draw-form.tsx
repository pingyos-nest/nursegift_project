"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, CreditCard, Dices, Gift, Info, Loader2, PartyPopper, RotateCcw } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";
import { withBase } from "@/lib/base-path";

type Result = { code: string; fullname: string; giftname: string; already: boolean };
const SHUFFLE_MS = 2200;

export function DrawForm({ t, lang, names }: { t: Dictionary; lang: string; names: string[] }) {
  const [code, setCode] = useState("");
  const [phase, setPhase] = useState<"idle" | "drawing" | "done">("idle");
  const [shuffle, setShuffle] = useState(names[0] ?? "");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<{ text: string; register?: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(() => () => clearInterval(timer.current), []);

  const messages: Record<string, string> = {
    not_registered: t.draw_error_not_registered,
    sold_out: t.draw_error_sold_out,
    closed: t.draw_closed_title,
    invalid_code: t.register_error_code,
    rate_limited: t.form_error_rate_limited,
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setError(null);
    setPhase("drawing");
    const pool = names.length ? names : ["🎁"];
    let i = 0;
    timer.current = setInterval(() => setShuffle(pool[i++ % pool.length]), 90);
    const started = Date.now();
    try {
      const res = await fetch(withBase("/api/draw"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      // Let the shuffle run a moment for a fresh draw; show stored results straight away.
      if (data.ok && !data.already) await new Promise((r) => setTimeout(r, Math.max(0, SHUFFLE_MS - (Date.now() - started))));
      clearInterval(timer.current);
      if (data.ok) {
        setResult(data);
        setPhase("done");
      } else {
        setError({ text: messages[data.error] ?? t.search_error_generic, register: data.error === "not_registered" });
        setPhase("idle");
      }
    } catch {
      clearInterval(timer.current);
      setError({ text: t.search_error_connection });
      setPhase("idle");
    }
  }

  if (phase === "done" && result) {
    return (
      <div className="animate-spotlight rounded-3xl bg-gradient-to-br from-brand-500 to-brand-700 p-8 text-center text-white shadow-xl">
        <PartyPopper className="mx-auto size-12" aria-hidden />
        {result.already && (
          <p className="mx-auto mt-3 flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-sm">
            <Info className="size-4" aria-hidden /> {t.draw_already}
          </p>
        )}
        <p className="mt-4 opacity-90">{t.draw_result_title}</p>
        <p className="mt-2 flex items-center justify-center gap-2 text-3xl font-bold break-words sm:text-4xl">
          <Gift className="size-8 shrink-0" aria-hidden /> {result.giftname}
        </p>
        <div className="mx-auto mt-6 w-fit rounded-2xl bg-white/15 px-6 py-3">
          <p className="font-medium">{result.fullname}</p>
          <p className="text-sm tracking-wider opacity-80">{t.register_code} {result.code}</p>
        </div>
        <button
          onClick={() => { setPhase("idle"); setResult(null); setCode(""); }}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-medium text-brand-700 hover:bg-brand-50"
        >
          <RotateCcw className="size-4" aria-hidden /> {t.draw_again}
        </button>
      </div>
    );
  }

  const drawing = phase === "drawing";
  return (
    <form onSubmit={onSubmit} className="space-y-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
      <div className={`flex h-28 items-center justify-center rounded-2xl text-center transition ${drawing ? "bg-brand-50" : "bg-stone-50"}`}>
        {drawing ? (
          <p className="px-4 text-2xl font-bold text-brand-600 break-words">{shuffle}</p>
        ) : (
          <Dices className="size-14 text-brand-500" aria-hidden />
        )}
      </div>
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
            disabled={drawing}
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
      <button disabled={drawing || !code.trim()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 py-3.5 text-lg font-semibold text-white transition hover:bg-brand-600 disabled:opacity-60">
        {drawing ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Dices className="size-5" aria-hidden />}
        {drawing ? t.draw_drawing : t.draw_submit}
      </button>
    </form>
  );
}
