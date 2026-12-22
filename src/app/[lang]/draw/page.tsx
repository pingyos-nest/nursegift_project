import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getDictionary, isLocale, type Dictionary } from "@/lib/i18n";
import { getFlags, getSubStock } from "@/lib/data/registration";
import { PageHero } from "@/components/site/page-hero";
import { ClosedCard } from "@/components/site/closed-card";
import { DrawForm } from "./draw-form";

async function Gate({ t, lang }: { t: Dictionary; lang: string }) {
  const { drawOpen } = await getFlags();
  if (!drawOpen) return <ClosedCard title={t.draw_closed_title} desc={t.draw_closed_desc} />;
  // Names only, for the shuffle animation.
  const prizes = (await getSubStock()).filter((g) => g.left > 0).map((g) => ({ name: g.giftname, imageUrl: g.imageUrl }));
  return <DrawForm t={t} lang={lang} prizes={prizes} />;
}

export default async function DrawPage({ params }: PageProps<"/[lang]/draw">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <>
      <PageHero title={t.draw_title} subtitle={t.draw_subtitle} />
      <section className="mx-auto max-w-3xl px-4 pb-16">
        <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-stone-200/70" />}>
          <Gate t={t} lang={lang} />
        </Suspense>
      </section>
    </>
  );
}
