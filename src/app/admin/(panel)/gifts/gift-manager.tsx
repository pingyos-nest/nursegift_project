"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AlertTriangle, ArrowRightLeft, CheckCircle2, CircleDashed, Image as ImageIcon, X, ChevronLeft, ChevronRight, Download, FileUp, FolderPlus, Loader2, Pencil, Plus, Save, Search, Trash2 } from "lucide-react";
import type { GiftRow, Kind } from "@/lib/data/admin";
import { addGift, addGroup, deleteGift, editGift, importGifts, moveGifts, removeGiftImage, uploadGiftImage, type ActionResult } from "@/actions/admin";
import { GiftImageInput, type ImageChoice } from "@/components/admin/gift-image-input";
import { giftImageUrl } from "@/lib/gift-image-url";
import Image from "next/image";
import { Card, KindBadge } from "@/components/admin/layout-bits";
import { Button, Field, Modal, inputClass, useFeedback } from "@/components/admin/ui";
import { withBase } from "@/lib/base-path";

const PAGE_SIZE = 25;
type Dialog = { type: "add" } | { type: "edit"; gift: GiftRow } | { type: "import" } | { type: "group" } | null;

export function GiftManager({ kind, gifts, groups, winners }: { kind: Kind; gifts: GiftRow[]; groups: number[]; winners: number }) {
  const { toast, confirm } = useFeedback();
  const [pending, start] = useTransition();
  const [dialog, setDialogState] = useState<Dialog>(null);
  const setDialog = (d: Dialog) => { setImageChoice({ file: null, remove: false }); setDialogState(d); };
  const [tab, setTab] = useState<number | "all">("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"all" | "empty" | "claimed">("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return gifts.filter((g) => (tab === "all" || g.datagroup === tab) &&
        (kind !== "main" || status === "all" || (status === "empty" ? !g.given : !!g.given)) &&
        (!q || g.giftname.toLowerCase().includes(q)));
  }, [gifts, tab, query, status, kind]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  // ---- Bulk selection (main prizes: move to another set) ----
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [moveTo, setMoveTo] = useState("");
  const selectedCount = useMemo(() => gifts.filter((g) => selected.has(g.id)).length, [gifts, selected]); // ignore ids that no longer exist
  const filteredIds = useMemo(() => filtered.map((g) => g.id), [filtered]);
  const allFilteredSelected = filteredIds.length > 0 && filteredIds.every((id) => selected.has(id));
  const someFilteredSelected = !allFilteredSelected && filteredIds.some((id) => selected.has(id));
  const toggle = (id: number) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAllFiltered = () =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (allFilteredSelected) filteredIds.forEach((id) => next.delete(id));
      else filteredIds.forEach((id) => next.add(id));
      return next;
    });
  const clearSelection = () => setSelected(new Set());
  const selectedClaimed = useMemo(() => gifts.filter((g) => selected.has(g.id) && g.given).length, [gifts, selected]);
  const dropClaimed = () => setSelected(new Set(gifts.filter((g) => selected.has(g.id) && !g.given).map((g) => g.id)));
  const moveSelected = () => {
    const ids = gifts.filter((g) => selected.has(g.id)).map((g) => g.id);
    start(async () => {
      const res = await moveGifts(ids, Number(moveTo));
      if (res.ok) {
        toast("success", "ย้ายสำเร็จ", res.message);
        clearSelection();
        setMoveTo("");
      } else toast("error", "ข้อผิดพลาด", res.message);
    });
  };

  const [imageChoice, setImageChoice] = useState<ImageChoice>({ file: null, remove: false });

  /** Save name/set, then apply the picture change (upload needs the prize id, so it runs after). */
  const saveGift = async (name: string, value: number): Promise<ActionResult> => {
    if (dialog?.type !== "add" && dialog?.type !== "edit") return { ok: false, message: "" };
    const res = dialog.type === "edit" ? await editGift(kind, dialog.gift.id, name, value) : await addGift(kind, name, value);
    if (!res.ok) return res;
    const id = dialog.type === "edit" ? dialog.gift.id : res.id;
    if (id && imageChoice.file) {
      const fd = new FormData();
      fd.set("image", imageChoice.file);
      const up = await uploadGiftImage(kind, id, fd);
      if (!up.ok) return { ok: false, message: `บันทึกข้อมูลแล้ว แต่ ${up.message}` };
    } else if (id && imageChoice.remove) {
      await removeGiftImage(kind, id);
    }
    return res;
  };

  /** Run an action, toast the result, close the dialog on success. */
  const act = (fn: () => Promise<ActionResult>, successTitle = "สำเร็จ") =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast("success", successTitle, res.message);
        setDialog(null);
      } else toast("error", "ข้อผิดพลาด", res.message);
    });

  const remove = async (g: GiftRow) => {
    const ok = await confirm({ title: "ยืนยัน?", message: `ต้องการลบ "${g.giftname}"?`, confirmLabel: "ลบ", danger: true });
    if (ok) act(() => deleteGift(kind, g.id), "ลบสำเร็จ");
  };

  const isMain = kind === "main";
  const kindLabel = isMain ? "ใหญ่" : "ย่อย";

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <KindBadge kind={kind} /> ของรางวัล({isMain ? "ใหญ่" : "ย่อย"})
          <span className="text-sm font-normal text-stone-500">
            · {gifts.length.toLocaleString()} รายการ
            {isMain ? ` · ${groups.length} ชุด` : ` · รวม ${gifts.reduce((n, g) => n + (g.quantity ?? 0), 0).toLocaleString()} ชิ้น`}
            {" "}· {winners.toLocaleString()} ผู้รับ
          </span>
        </span>
      }
      actions={
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setDialog({ type: "add" })}><Plus className="size-4" aria-hidden /> เพิ่มรางวัล</Button>
          <Button variant="secondary" onClick={() => setDialog({ type: "import" })}><FileUp className="size-4" aria-hidden /> นำเข้า Excel</Button>
          {isMain && <Button variant="secondary" onClick={() => setDialog({ type: "group" })}><FolderPlus className="size-4" aria-hidden /> เพิ่มชุดรางวัล</Button>}
        </div>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {isMain && (
          <div className="flex flex-wrap gap-1" role="tablist">
            {(["all", ...groups] as const).map((g) => (
              <button
                key={g}
                role="tab"
                aria-selected={tab === g}
                onClick={() => { setTab(g); setPage(1); }}
                className={`rounded-full px-3 py-1 text-sm ${tab === g ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-600 hover:bg-stone-200"}`}
              >
                {g === "all" ? "ทั้งหมด" : `ชุดที่ ${g}`}
              </button>
            ))}
          </div>
        )}
        {isMain && (
          <div className="flex gap-1" role="tablist" aria-label="กรองสถานะ">
            {([["all", "ทุกสถานะ"], ["empty", "ว่าง"], ["claimed", "มีผู้รับแล้ว"]] as const).map(([k, label]) => (
              <button
                key={k}
                role="tab"
                aria-selected={status === k}
                onClick={() => { setStatus(k); setPage(1); }}
                className={`rounded-full px-3 py-1 text-sm ring-1 ${status === k ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-stone-600 ring-stone-200 hover:bg-stone-50"}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="relative ml-auto w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setPage(1); }}
            placeholder="ค้นหาชื่อรางวัล..."
            aria-label="ค้นหาชื่อรางวัล"
            className={`${inputClass} pl-9`}
          />
        </div>
      </div>

      {isMain && selectedCount > 0 && (
        <div className="sticky top-16 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand-100 bg-brand-50 px-4 py-2.5 shadow-sm" role="region" aria-label="จัดการรายการที่เลือก">
          <span className="font-medium text-brand-700">เลือกแล้ว {selectedCount.toLocaleString()} รายการ</span>
          {!allFilteredSelected && filteredIds.length > 0 && (
            <button type="button" onClick={toggleAllFiltered} className="text-sm text-brand-700 underline">
              เลือกทั้งหมดที่แสดง ({filteredIds.length.toLocaleString()})
            </button>
          )}
          {selectedClaimed > 0 && (
            <span className="flex flex-wrap items-center gap-2 text-sm text-amber-700">
              <AlertTriangle className="size-4" aria-hidden />
              มี {selectedClaimed.toLocaleString()} รายการที่มีผู้รับแล้ว (ผู้รับจะย้ายตามไปด้วย)
              <button type="button" onClick={dropClaimed} className="font-medium underline">เลือกเฉพาะที่ว่าง</button>
            </span>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 whitespace-nowrap text-sm text-stone-700">
              ย้ายไป
              <select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className={`${inputClass} w-auto py-1.5`} aria-label="ชุดปลายทาง">
                <option value="">เลือกชุด…</option>
                {groups.map((g) => <option key={g} value={g}>ชุดที่ {g}</option>)}
              </select>
            </label>
            <Button onClick={moveSelected} disabled={pending || !moveTo}>
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowRightLeft className="size-4" aria-hidden />} ย้าย
            </Button>
            <Button variant="ghost" onClick={clearSelection} aria-label="ยกเลิกการเลือก"><X className="size-4" aria-hidden /> ยกเลิก</Button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-stone-200">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-left text-stone-500">
            <tr>
              {isMain && (
                <th className="w-10 px-3 py-2">
                  <Checkbox
                    checked={allFilteredSelected}
                    indeterminate={someFilteredSelected}
                    onChange={toggleAllFiltered}
                    label={allFilteredSelected ? "ยกเลิกเลือกทั้งหมด" : "เลือกทั้งหมดที่แสดง"}
                  />
                </th>
              )}
              <th className="w-16 px-3 py-2 text-center">ลำดับ</th>
              <th className="px-3 py-2">ชื่อของรางวัล</th>
              {isMain ? (
                <>
                  <th className="w-20 px-3 py-2 text-center">ชุดที่</th>
                  <th className="w-36 px-3 py-2 text-center">สถานะ</th>
                </>
              ) : (
                <>
                  <th className="w-20 px-3 py-2 text-center">จำนวน</th>
                  <th className="w-20 px-3 py-2 text-center">แจกแล้ว</th>
                  <th className="w-20 px-3 py-2 text-center">คงเหลือ</th>
                </>
              )}
              <th className="w-28 px-3 py-2 text-center">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-8 text-center text-stone-400">ไม่พบข้อมูล</td></tr>
            ) : (
              rows.map((g, i) => (
                <tr key={g.id} className={selected.has(g.id) ? "bg-brand-50/60" : "hover:bg-stone-50"}>
                  {isMain && (
                    <td className="px-3 py-2">
                      <Checkbox checked={selected.has(g.id)} onChange={() => toggle(g.id)} label={`เลือก ${g.giftname}`} />
                    </td>
                  )}
                  <td className="px-3 py-2 text-center text-stone-400">{(current - 1) * PAGE_SIZE + i + 1}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-3">
                      <GiftThumb url={giftImageUrl(kind, g.id, g.imageV)} />
                      <span className="break-words">{g.giftname}</span>
                    </div>
                  </td>
                  {isMain ? (
                    <>
                      <td className="px-3 py-2 text-center">{g.datagroup}</td>
                      <td className="px-3 py-2 text-center">
                        {g.given ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-green-600 px-2 py-0.5 text-xs font-medium text-white">
                            <CheckCircle2 className="size-3.5" aria-hidden /> มีผู้รับแล้ว{g.given > 1 ? ` ${g.given}` : ""}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-600">
                            <CircleDashed className="size-3.5" aria-hidden /> ว่าง
                          </span>
                        )}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-3 py-2 text-center tabular-nums">{g.quantity}</td>
                      <td className="px-3 py-2 text-center tabular-nums text-stone-500">{g.given}</td>
                      <td className={`px-3 py-2 text-center font-semibold tabular-nums ${(g.quantity ?? 0) - (g.given ?? 0) > 0 ? "text-green-600" : "text-red-500"}`}>
                        {Math.max(0, (g.quantity ?? 0) - (g.given ?? 0))}
                      </td>
                    </>
                  )}
                  <td className="px-3 py-2 text-center">
                    <div className="flex justify-center gap-1">
                      <button onClick={() => setDialog({ type: "edit", gift: g })} title="แก้ไข" aria-label={`แก้ไข ${g.giftname}`} className="rounded-lg p-2 text-stone-500 hover:bg-brand-50 hover:text-brand-600">
                        <Pencil className="size-4" aria-hidden />
                      </button>
                      <button onClick={() => remove(g)} disabled={pending} title="ลบ" aria-label={`ลบ ${g.giftname}`} className="rounded-lg p-2 text-stone-500 hover:bg-red-50 hover:text-red-600">
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className="mt-3 flex items-center justify-between text-sm text-stone-500">
          <span>แสดง {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, filtered.length)} จาก {filtered.length}</span>
          <div className="flex gap-1">
            <Button variant="secondary" disabled={current <= 1} onClick={() => setPage(current - 1)} aria-label="ก่อนหน้า"><ChevronLeft className="size-4" aria-hidden /></Button>
            <span className="flex items-center px-2 tabular-nums">{current} / {pages}</span>
            <Button variant="secondary" disabled={current >= pages} onClick={() => setPage(current + 1)} aria-label="ถัดไป"><ChevronRight className="size-4" aria-hidden /></Button>
          </div>
        </div>
      )}

      {/* ---- Dialogs ---- */}
      <Modal open={dialog?.type === "add" || dialog?.type === "edit"} onClose={() => setDialog(null)} title={dialog?.type === "edit" ? "แก้ไขของรางวัล" : `เพิ่มของรางวัล${kindLabel}`}>
        {(dialog?.type === "add" || dialog?.type === "edit") && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const name = String(fd.get("giftname") ?? "");
              const value = Number(fd.get(isMain ? "datagroup" : "quantity") ?? 0);
              act(() => saveGift(name, value));
            }}
          >
            <Field label="ชื่อของรางวัล">
              <input name="giftname" required autoFocus defaultValue={dialog.type === "edit" ? dialog.gift.giftname : ""} className={inputClass} />
            </Field>
            <GiftImageInput
              key={dialog.type === "edit" ? dialog.gift.id : "new"}
              currentUrl={dialog.type === "edit" ? giftImageUrl(kind, dialog.gift.id, dialog.gift.imageV) : null}
              onChange={setImageChoice}
            />
            {!isMain && (
              <Field label="จำนวน (ชิ้น)" hint={dialog.type === "edit" && dialog.gift.given ? `แจกไปแล้ว ${dialog.gift.given} ชิ้น — ตั้งน้อยกว่านี้ไม่ได้` : "ผู้ร่วมงานจะสุ่มได้จนกว่าจะหมด"}>
                <input
                  type="number"
                  name="quantity"
                  min={Math.max(1, dialog.type === "edit" ? dialog.gift.given ?? 1 : 1)}
                  required
                  defaultValue={dialog.type === "edit" ? dialog.gift.quantity ?? 1 : 1}
                  className={inputClass}
                />
              </Field>
            )}
            {isMain && (
              <Field label="ชุดที่">
                <select
                  name="datagroup"
                  required
                  defaultValue={dialog.type === "edit" ? String(dialog.gift.datagroup) : tab === "all" ? String(groups[0] ?? "") : String(tab)}
                  className={inputClass}
                >
                  {groups.length === 0 && <option value="">ไม่มีข้อมูลกลุ่ม — เพิ่มชุดรางวัลก่อน</option>}
                  {groups.map((g) => <option key={g} value={g}>ชุดที่ {g}</option>)}
                </select>
              </Field>
            )}
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />} บันทึก
            </Button>
          </form>
        )}
      </Modal>

      <Modal open={dialog?.type === "import"} onClose={() => setDialog(null)} title={`นำเข้าไฟล์ Excel (รางวัล${kindLabel})`}>
        <div className="mb-4 rounded-xl bg-stone-50 p-4 text-sm text-stone-600">
          {isMain ? (
            <>
              คอลัมน์ A = ชื่อรางวัล, คอลัมน์ B = ชุดที่ (ชุดที่ยังไม่มีจะถูกสร้างอัตโนมัติ, แถวหัวตารางจะถูกข้าม) ·{" "}
              <a href={withBase("/gift_template.csv")} download className="inline-flex items-center gap-1 text-brand-600 underline"><Download className="size-3.5" aria-hidden />ดาวน์โหลดแบบฟอร์ม</a>
            </>
          ) : (
            <>คอลัมน์ A = ชื่อรางวัล, คอลัมน์ B = จำนวน (ว่างไว้ = 1 ชิ้น, แถวหัวตารางจะถูกข้าม)</>
          )}
        </div>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); act(() => importGifts(kind, fd), "นำเข้าสำเร็จ"); }}>
          <Field label="เลือกไฟล์ (.xlsx, .xls, .csv — สูงสุด 5MB)">
            <input type="file" name="file" accept=".xlsx,.xls,.csv" required className={`${inputClass} file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1 file:text-brand-700`} />
          </Field>
          <Button type="submit" disabled={pending} className="w-full">
            {pending ? <><Loader2 className="size-4 animate-spin" aria-hidden /> กำลังนำเข้า...</> : <><FileUp className="size-4" aria-hidden /> นำเข้าข้อมูล</>}
          </Button>
        </form>
      </Modal>

      <Modal open={dialog?.type === "group"} onClose={() => setDialog(null)} title="เพิ่มชุดของรางวัล" size="sm">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const dg = Number(new FormData(e.currentTarget).get("datagroup")); act(() => addGroup(dg)); }}>
          <Field label="ชุดที่ (ตัวเลข)">
            <input type="number" name="datagroup" min={1} required autoFocus placeholder="เช่น 1, 2, 3" defaultValue={(groups.at(-1) ?? 0) + 1} className={inputClass} />
          </Field>
          <Button type="submit" disabled={pending} className="w-full"><FolderPlus className="size-4" aria-hidden /> เพิ่มชุดใหม่</Button>
        </form>
      </Modal>
    </Card>
  );
}

function GiftThumb({ url }: { url: string | null }) {
  return url ? (
    <Image src={url} alt="" width={40} height={40} unoptimized className="size-10 shrink-0 rounded-lg object-cover ring-1 ring-stone-200" />
  ) : (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-stone-300">
      <ImageIcon className="size-5" aria-hidden />
    </span>
  );
}

function Checkbox({ checked, indeterminate = false, onChange, label }: { checked: boolean; indeterminate?: boolean; onChange: () => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={label}
      className="size-4 cursor-pointer rounded border-stone-300 accent-brand-500"
    />
  );
}
