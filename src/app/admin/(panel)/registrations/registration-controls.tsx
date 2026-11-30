"use client";

import { useState, useTransition } from "react";
import { Dices, Loader2, RotateCcw, Trash2, UserPlus } from "lucide-react";
import { addRegistration, deleteRegistration, deleteWinner, setFlag, type ActionResult } from "@/actions/admin";
import type { RegistrationRow } from "@/lib/data/registration";
import { Empty } from "@/components/admin/layout-bits";
import { Button, Field, Switch, inputClass, useFeedback } from "@/components/admin/ui";
import { formatDate } from "@/lib/utils/text";
import { withBase } from "@/lib/base-path";

function useAct() {
  const { toast } = useFeedback();
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<ActionResult>, after?: () => void) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast("success", res.message ?? "สำเร็จ");
        after?.();
      } else toast("error", "ข้อผิดพลาด", res.message);
    });
  return { act, pending };
}

export function FlagSwitches({ flags }: { flags: { registrationOpen: boolean; drawOpen: boolean } }) {
  const { act, pending } = useAct();
  const [state, setState] = useState(flags);
  const items = [
    { key: "registrationOpen" as const, title: "เปิดรับลงทะเบียน", desc: "แสดงเมนู “ลงทะเบียน” บนหน้าเว็บ", path: "/th/register", icon: UserPlus },
    { key: "drawOpen" as const, title: "เปิดให้สุ่มรางวัลย่อย", desc: "แสดงเมนู “สุ่มรางวัล” ผู้ลงทะเบียนสุ่มได้คนละ 1 ครั้ง", path: "/th/draw", icon: Dices },
  ];
  return (
    <div className="mb-6 grid gap-3 md:grid-cols-2">
      {items.map((it) => {
        const on = state[it.key];
        return (
          <div key={it.key} className={`flex items-center gap-4 rounded-2xl border p-5 transition ${on ? "border-green-300 bg-green-50" : "border-stone-200 bg-white"}`}>
            <span className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${on ? "bg-green-600 text-white" : "bg-stone-100 text-stone-500"}`}>
              <it.icon className="size-6" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{it.title}</p>
              <p className="text-sm text-stone-500">{it.desc}</p>
              <p className={`mt-1 text-xs font-semibold ${on ? "text-green-700" : "text-stone-400"}`}>
                {on ? "● เปิดอยู่" : "○ ปิดอยู่"}
                {on && <a href={withBase(it.path)} target="_blank" className="ml-2 font-normal text-brand-600 underline">ดูหน้าเว็บ</a>}
              </p>
            </div>
            <Switch
              checked={on}
              disabled={pending}
              label={it.title}
              onChange={(v) => {
                setState((s) => ({ ...s, [it.key]: v }));
                act(() => setFlag(it.key, v));
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

export function AddRegistrationForm() {
  const { act, pending } = useAct();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        act(() => addRegistration(String(fd.get("code")), String(fd.get("fullname"))), () => form.reset());
      }}
    >
      <Field label="ชื่อ-นามสกุล"><input name="fullname" required className={inputClass} /></Field>
      <Field label="รหัสท้ายบัตร" hint="เพิ่มได้แม้ปิดรับลงทะเบียนอยู่"><input name="code" required maxLength={50} className={`${inputClass} tracking-wider`} /></Field>
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <UserPlus className="size-4" aria-hidden />} ลงทะเบียน
      </Button>
    </form>
  );
}

export function RegistrationTable({ rows }: { rows: RegistrationRow[] }) {
  const { confirm } = useFeedback();
  const { act, pending } = useAct();
  if (rows.length === 0) return <Empty title="ยังไม่มีผู้ลงทะเบียน" />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-stone-200 text-left text-stone-500">
          <tr>
            <th className="px-3 py-2">รหัส</th>
            <th className="px-3 py-2">ชื่อ-นามสกุล</th>
            <th className="px-3 py-2">ผลการสุ่ม</th>
            <th className="w-24 px-3 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-stone-50">
              <td className="px-3 py-2 font-semibold tracking-wider">{r.code}</td>
              <td className="px-3 py-2">
                {r.fullname}
                <span className="block text-xs text-stone-400">ลงทะเบียน {formatDate(r.createdAt)}</span>
              </td>
              <td className="px-3 py-2">
                {r.prize ? (
                  <>
                    <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">{r.prize}</span>
                    <span className="block text-xs text-stone-400">{formatDate(r.drawnAt)}</span>
                  </>
                ) : (
                  <span className="text-xs text-stone-400">ยังไม่สุ่ม</span>
                )}
              </td>
              <td className="px-3 py-2">
                <div className="flex justify-end gap-1">
                  {r.winnerId && (
                    <button
                      title="ยกเลิกผลการสุ่ม (คืนของเข้าคลัง ให้สุ่มใหม่ได้)"
                      aria-label={`ยกเลิกผลการสุ่มของ ${r.code}`}
                      disabled={pending}
                      onClick={async () => {
                        if (await confirm({ title: "ยกเลิกผลการสุ่ม?", message: `${r.code} ${r.fullname} — “${r.prize}” จะคืนเข้าคลัง และสุ่มใหม่ได้อีกครั้ง`, confirmLabel: "ยกเลิกผล", danger: true }))
                          act(() => deleteWinner("sub", r.winnerId!));
                      }}
                      className="rounded-lg p-2 text-stone-400 hover:bg-amber-50 hover:text-amber-600"
                    >
                      <RotateCcw className="size-4" aria-hidden />
                    </button>
                  )}
                  <button
                    title="ลบผู้ลงทะเบียน"
                    aria-label={`ลบ ${r.code}`}
                    disabled={pending}
                    onClick={async () => {
                      if (await confirm({ title: "ลบผู้ลงทะเบียน?", message: `${r.code} ${r.fullname}${r.prize ? ` — ผลการสุ่ม “${r.prize}” จะถูกยกเลิกด้วย` : ""}`, confirmLabel: "ลบ", danger: true }))
                        act(() => deleteRegistration(r.id));
                    }}
                    className="rounded-lg p-2 text-stone-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
