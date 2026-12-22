"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, Trash2, Undo2 } from "lucide-react";

export type ImageChoice = { file: File | null; remove: boolean };

/**
 * Picture picker for a prize: shows the current picture, previews a new one before saving,
 * and lets the admin remove it. The parent uploads on save (see onChange).
 */
export function GiftImageInput({ currentUrl, onChange }: { currentUrl: string | null; onChange: (c: ImageChoice) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [remove, setRemove] = useState(false);
  const [tooBig, setTooBig] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const shown = preview ?? (remove ? null : currentUrl);

  function pick(f: File | null) {
    if (f && f.size > 5 * 1024 * 1024) {
      setTooBig(true);
      return;
    }
    setTooBig(false);
    setFile(f);
    setRemove(false);
    onChange({ file: f, remove: false });
  }

  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-stone-700">รูปของรางวัล</span>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-stone-300 bg-stone-50 text-stone-400 transition hover:border-brand-500 hover:text-brand-500"
          aria-label="เลือกรูป"
        >
          {shown ? (
            <Image src={shown} alt="" fill unoptimized className="object-cover" sizes="96px" />
          ) : (
            <ImagePlus className="size-8" aria-hidden />
          )}
        </button>
        <div className="space-y-1.5 text-sm">
          <button type="button" onClick={() => input.current?.click()} className="font-medium text-brand-600 hover:underline">
            {shown ? "เปลี่ยนรูป" : "เลือกรูป"}
          </button>
          {file && (
            <button type="button" onClick={() => { pick(null); if (input.current) input.current.value = ""; }} className="flex items-center gap-1 text-stone-500 hover:text-stone-800">
              <Undo2 className="size-3.5" aria-hidden /> ยกเลิกรูปใหม่
            </button>
          )}
          {currentUrl && !file && (
            <button
              type="button"
              onClick={() => { const r = !remove; setRemove(r); onChange({ file: null, remove: r }); }}
              className={`flex items-center gap-1 ${remove ? "text-stone-600" : "text-red-600"} hover:underline`}
            >
              {remove ? <><Undo2 className="size-3.5" aria-hidden /> ไม่ลบรูป</> : <><Trash2 className="size-3.5" aria-hidden /> ลบรูป</>}
            </button>
          )}
          <p className="text-xs text-stone-500">JPG, PNG, WebP, HEIC · ไม่เกิน 5MB · ระบบย่อรูปให้อัตโนมัติ</p>
          {tooBig && <p className="text-xs text-red-600">รูปใหญ่เกิน 5MB</p>}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0] ?? null)}
      />
    </div>
  );
}
