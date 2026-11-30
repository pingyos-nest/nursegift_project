"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertCircle, CheckCircle2, CreditCard, Dices, Loader2, UserPlus, UserRound } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";
import { withBase } from "@/lib/base-path";

const input =
  "w-full rounded-xl border border-stone-300 bg-white py-3 pl-11 pr-4 text-lg outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100";

export function RegisterForm({ t, lang }: { t: Dictionary; lang: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: string; fullname: string } | null>(null);

  const messages: Record<string, string> = {
    duplicate: t.register_error_duplicate,
    invalid_code: t.register_error_code,
    invalid_name: t.register_error_name,
    closed: t.register_closed_title,
    rate_limited: t.form_error_rate_limited,
  };

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    try {
      const res = await fetch(withBase("/api/register"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullname: fd.get("fullname"), code: fd.get("code") }),
      });
      const data = await res.json();
      if (data.ok) setDone({ code: data.code, fullname: data.fullname });
      else setError(messages[data.error] ?? t.search_error_generic);
    } catch {
      setError(t.search_error_connection);
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="animate-card-in rounded-2xl border border-green-200 bg-white p-8 text-center shadow-sm">
        <CheckCircle2 className="mx-auto size-14 text-green-600" aria-hidden />
        <h2 className="mt-3 text-xl font-bold">{t.register_success_title}</h2>
        <p className="mt-1 text-stone-600">{done.fullname}</p>
        <div className="mx-auto mt-5 w-fit rounded-2xl bg-brand-50 px-8 py-4">
          <p className="text-sm text-brand-700">{t.register_code}</p>
          <p className="text-4xl font-bold tracking-wider text-brand-600">{done.code}</p>
        </div>
        <p className="mt-4 text-sm text-stone-500">{t.register_success_desc}</p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href={`/${lang}/draw`} className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 py-3 font-medium text-white hover:bg-brand-600">
            <Dices className="size-5" aria-hidden /> {t.nav_draw}
          </Link>
          <button onClick={() => setDone(null)} className="rounded-xl px-5 py-3 font-medium text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50">
            {t.register_again}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
      <label className="block">
        <span className="mb-1.5 block font-medium">{t.register_name}</span>
        <span className="relative block">
          <UserRound className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-stone-400" aria-hidden />
          <input name="fullname" required minLength={2} maxLength={255} autoComplete="name" placeholder={t.register_name_placeholder} className={input} />
        </span>
      </label>
      <label className="block">
        <span className="mb-1.5 block font-medium">{t.register_code}</span>
        <span className="relative block">
          <CreditCard className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-stone-400" aria-hidden />
          <input
            name="code"
            required
            maxLength={50}
            inputMode="numeric"
            autoComplete="off"
            pattern="[0-9A-Za-z\-]+"
            placeholder={t.register_code_placeholder}
            className={`${input} tracking-wider`}
          />
        </span>
        <span className="mt-1.5 block text-sm text-stone-500">{t.register_code_hint}</span>
      </label>
      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-red-700">
          <AlertCircle className="size-5 shrink-0" aria-hidden /> {error}
        </p>
      )}
      <button disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 py-3.5 text-lg font-semibold text-white transition hover:bg-brand-600 disabled:opacity-60">
        {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <UserPlus className="size-5" aria-hidden />}
        {t.register_submit}
      </button>
    </form>
  );
}
