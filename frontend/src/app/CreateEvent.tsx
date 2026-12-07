"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createEvent, type EventInput } from "@/lib/store";
import { todayYMD } from "@/lib/text";
import type { SeatMode } from "@/lib/types";
import { Modal } from "./admin/StudentList";

/** Form tao su kien moi (chi admin). Tao xong mo bang dieu khien o muc Import danh sach. */
export default function CreateEvent({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState<EventInput>({
    name: "",
    hall: "Hội trường A",
    date: todayYMD(),
    start: "08:00",
    end: "11:00",
    seatMode: "assigned",
    zones: 4,
    rows: 6,
    seatsPerRow: 10,
  });
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const put = <K extends keyof EventInput>(k: K, v: EventInput[K]) => setF((p) => ({ ...p, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.end <= f.start) return setError("Giờ kết thúc phải sau giờ bắt đầu.");
    setBusy(true);
    setError(null);
    try {
      const { id } = await createEvent(f);
      router.push(`/admin?e=${encodeURIComponent(id)}&tab=import`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const num = (k: "zones" | "rows" | "seatsPerRow", label: string, min: number, max: number) => (
    <label className="block">
      <span className="text-sm font-medium text-body">{label}</span>
      <input type="number" min={min} max={max} required value={f[k]} onChange={(e) => put(k, Number(e.target.value))} className="field mt-1.5 tnum" />
    </label>
  );

  return (
    <Modal title="Tạo sự kiện" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="text-sm font-medium text-body">Tên sự kiện</span>
          <input value={f.name} onChange={(e) => put("name", e.target.value)} required autoFocus maxLength={120} placeholder="Hội thảo Kỹ năng mềm 2027" className="field mt-1.5" />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-body">Hội trường</span>
          <input value={f.hall} onChange={(e) => put("hall", e.target.value)} required maxLength={120} className="field mt-1.5" />
        </label>
        <div className="grid grid-cols-3 gap-3">
          <label className="block">
            <span className="text-sm font-medium text-body">Ngày</span>
            <input type="date" value={f.date} onChange={(e) => put("date", e.target.value)} required className="field mt-1.5" />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-body">Bắt đầu</span>
            <input type="time" value={f.start} onChange={(e) => put("start", e.target.value)} required className="field mt-1.5" />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-body">Kết thúc</span>
            <input type="time" value={f.end} onChange={(e) => put("end", e.target.value)} required className="field mt-1.5" />
          </label>
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-body">Sơ đồ hội trường</legend>
          <div className="mt-1.5 grid grid-cols-3 gap-3">
            {num("zones", "Số khu", 1, 8)}
            {num("rows", "Hàng mỗi khu", 1, 15)}
            {num("seatsPerRow", "Ghế mỗi hàng", 2, 16)}
          </div>
          <p className="mt-1.5 text-sm text-muted tabular-nums">{f.zones * f.rows * f.seatsPerRow} ghế. Có thể chỉnh lại trong Quản lý sơ đồ.</p>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium text-body">Xếp ghế</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {(
              [
                ["assigned", "BTC xếp sẵn"],
                ["choose", "Sinh viên tự chọn"],
              ] as [SeatMode, string][]
            ).map(([id, label]) => (
              <label key={id} className={`rounded-xl border-2 px-3 py-2.5 cursor-pointer text-[15px] ${f.seatMode === id ? "border-hall bg-hall-soft text-hall font-semibold" : "border-line"}`}>
                <input type="radio" name="seatMode" value={id} checked={f.seatMode === id} onChange={() => put("seatMode", id)} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        {error && <p role="alert" className="rounded-xl bg-bad-soft text-bad px-3 py-2 text-sm">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 font-semibold text-body hover:bg-paper">Hủy</button>
          <button disabled={busy} className="btn-primary px-5 py-2.5">{busy ? "Đang tạo" : "Tạo sự kiện"}</button>
        </div>
      </form>
    </Modal>
  );
}
