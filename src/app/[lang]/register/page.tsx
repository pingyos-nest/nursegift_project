import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getDictionary, isLocale, type Dictionary } from "@/lib/i18n";
import { getFlags } from "@/lib/data/registration";
import { PageHero } from "@/components/site/page-hero";
import { ClosedCard } from "@/components/site/closed-card";
import { RegisterForm } from "./register-form";

async function Gate({ t, lang }: { t: Dictionary; lang: string }) {
  const { registrationOpen } = await getFlags();
  if (!registrationOpen) return <ClosedCard title={t.register_closed_title} desc={t.register_closed_desc} />;
  return <RegisterForm t={t} lang={lang} />;
}

export default async function RegisterPage({ params }: PageProps<"/[lang]/register">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <>
      <PageHero title={t.register_title} subtitle={t.register_subtitle} />
      <section className="mx-auto max-w-md px-4 pb-16">
        <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl bg-stone-200/70" />}>
          <Gate t={t} lang={lang} />
        </Suspense>
      </section>
    </>
  );
}
