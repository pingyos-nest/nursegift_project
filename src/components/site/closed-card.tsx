import { Lock } from "lucide-react";

export function ClosedCard({ title, desc }: { title: string; desc: string }) {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-stone-200 bg-white p-10 text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-stone-100 text-stone-500">
        <Lock className="size-7" aria-hidden />
      </span>
      <h2 className="mt-4 text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-stone-600">{desc}</p>
    </div>
  );
}
