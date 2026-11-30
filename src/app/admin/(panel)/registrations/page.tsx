import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Dices, Gift, PackageOpen, UserPlus, Users } from "lucide-react";
import PageSkeleton from "../loading";
import { getCurrentUser } from "@/lib/auth/guard";
import { getFlags, getSubStock, listRegistrations, REG_PER_PAGE } from "@/lib/data/registration";
import { Card, PageHeader, Stat } from "@/components/admin/layout-bits";
import { withBase } from "@/lib/base-path";
import { FlagSwitches, RegistrationTable, AddRegistrationForm } from "./registration-controls";

export const metadata = { title: "ลงทะเบียน & สุ่มรางวัลย่อย" };

async function Content({ searchParams }: PageProps<"/admin/registrations">) {
  await getCurrentUser();
  const sp = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const q = str(sp.q).trim();
  const status = (["drawn", "waiting"] as const).find((s) => s === sp.status) ?? "all";
  const page = Math.max(1, Number.parseInt(str(sp.page), 10) || 1);

  const [flags, stock, list] = await Promise.all([getFlags(), getSubStock(), listRegistrations({ q, status, page })]);
  const totalQty = stock.reduce((n, g) => n + g.quantity, 0);
  const left = stock.reduce((n, g) => n + g.left, 0);
  const pages = Math.max(1, Math.ceil(list.total / REG_PER_PAGE));
  const href = (p: Record<string, string>) =>
    `/admin/registrations?${new URLSearchParams({ ...(q && { q }), ...(status !== "all" && { status }), ...p })}`;

  return (
    <>
      <PageHeader title="ลงทะเบียน & สุ่มรางวัลย่อย" subtitle="ผู้ร่วมงานลงทะเบียนด้วยชื่อ + รหัสท้ายบัตร แล้วสุ่มรางวัลย่อยเองได้ 1 ครั้ง" />

      <FlagSwitches flags={flags} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="ผู้ลงทะเบียน" value={list.registered} icon={Users} />
        <Stat label="สุ่มแล้ว" value={list.drawn} tone="green" icon={Dices} />
        <Stat label="ยังไม่สุ่ม" value={list.registered - list.drawn} tone="brand" icon={UserPlus} />
        <Stat label={`รางวัลคงเหลือ (จาก ${totalQty.toLocaleString()})`} value={left} tone="sky" icon={Gift} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card
            title="รายชื่อผู้ลงทะเบียน"
            actions={
              <form className="flex flex-wrap gap-2" action={withBase("/admin/registrations")}>
                <input name="q" defaultValue={q} placeholder="ค้นหารหัส / ชื่อ" className="w-44 rounded-lg border border-stone-300 px-3 py-1.5 text-sm outline-none focus:border-brand-500" />
                <select name="status" defaultValue={status} className="rounded-lg border border-stone-300 px-2 py-1.5 text-sm">
                  <option value="all">ทั้งหมด</option>
                  <option value="drawn">สุ่มแล้ว</option>
                  <option value="waiting">ยังไม่สุ่ม</option>
                </select>
                <button className="rounded-lg bg-stone-900 px-3 py-1.5 text-sm text-white">ค้นหา</button>
              </form>
            }
          >
            <RegistrationTable rows={list.rows} />
            {pages > 1 && (
              <nav className="mt-4 flex items-center justify-between text-sm text-stone-500">
                <span>{list.total.toLocaleString()} รายการ · หน้า {page}/{pages}</span>
                <div className="flex gap-1">
                  {page > 1 && <Link href={href({ page: String(page - 1) })} aria-label="ก่อนหน้า" className="rounded-lg px-2 py-1 ring-1 ring-stone-200 hover:bg-stone-50"><ChevronLeft className="size-4" /></Link>}
                  {page < pages && <Link href={href({ page: String(page + 1) })} aria-label="ถัดไป" className="rounded-lg px-2 py-1 ring-1 ring-stone-200 hover:bg-stone-50"><ChevronRight className="size-4" /></Link>}
                </div>
              </nav>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="ลงทะเบียนแทนผู้ร่วมงาน">
            <AddRegistrationForm />
          </Card>
          <Card
            title="ของรางวัลย่อยคงเหลือ"
            actions={<Link href="/admin/gifts" className="text-sm text-brand-600 hover:underline">จัดการรางวัล</Link>}
          >
            {stock.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-stone-500"><PackageOpen className="size-4" aria-hidden /> ยังไม่มีรางวัลย่อย</p>
            ) : (
              <ul className="space-y-3">
                {stock.map((g) => (
                  <li key={g.id}>
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="truncate">{g.giftname}</span>
                      <span className={`tabular-nums ${g.left ? "text-stone-600" : "text-red-500"}`}>{g.left}/{g.quantity}</span>
                    </div>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-stone-100" aria-hidden>
                      <span className="block h-full rounded-full bg-sky-500" style={{ width: `${g.quantity ? (g.left / g.quantity) * 100 : 0}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

export default function RegistrationsPage(props: PageProps<"/admin/registrations">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
