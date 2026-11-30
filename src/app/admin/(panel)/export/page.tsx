import { Suspense } from "react";
import PageSkeleton from "../loading";
import { withBase } from "@/lib/base-path";
import { FileSpreadsheet, PartyPopper } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/guard";
import { getExportRows, getGroups } from "@/lib/data/admin";
import { Card, Empty, PageHeader } from "@/components/admin/layout-bits";
import { formatDate } from "@/lib/utils/text";
import { GroupSelect, PrintButton } from "./controls";

export const metadata = { title: "ส่งออกข้อมูล" };

async function ExportPageContent({ searchParams }: PageProps<"/admin/export">) {
  await getCurrentUser();
  const sp = await searchParams;
  const dgNum = Number(sp.datagroup);
  const dg = Number.isInteger(dgNum) && dgNum > 0 ? dgNum : "all";

  const [groups, rows] = await Promise.all([getGroups(), getExportRows("main", dg)]);
  const csvHref = withBase(`/admin/export/csv?datagroup=${dg}`);

  return (
    <>
      <PageHeader title="รายชื่อผู้โชคดี" subtitle="Export Winners Data" />

      <Card
        title={`รายชื่อผู้โชคดี${dg === "all" ? " (ทั้งหมด)" : ` (ชุดที่ ${dg})`} — ${rows.length.toLocaleString()} คน`}
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <GroupSelect groups={groups} value={String(dg)} />
            <a href={csvHref} className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"><FileSpreadsheet className="size-4" aria-hidden />Export CSV</a>
            <PrintButton />
          </div>
        }
      >
        {rows.length === 0 ? (
          <Empty title="ไม่มีข้อมูลผู้โชคดี" desc="ยังไม่มีการบันทึกผู้โชคดีในระบบ" icon={PartyPopper} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-stone-200 text-left text-stone-500">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">ชื่อผู้โชคดี</th>
                  <th className="px-3 py-2">ของรางวัล</th>
                  <th className="px-3 py-2 text-center">ชุดที่</th>
                  <th className="px-3 py-2">วันที่</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2 text-stone-400">{i + 1}</td>
                    <td className="px-3 py-2 font-medium">{r.name}</td>
                    <td className="px-3 py-2">{r.giftname || "-"}</td>
                    <td className="px-3 py-2 text-center">{r.datagroup ?? "-"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-stone-500">{formatDate(r.dateCreate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

export default function ExportPage(props: PageProps<"/admin/export">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ExportPageContent {...props} />
    </Suspense>
  );
}
