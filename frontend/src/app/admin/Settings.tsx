"use client";

import { useState } from "react";
import type { DemoState, SeatMode } from "@/lib/types";
import { hasSeat } from "@/lib/types";
import { deleteEvent, setSeatMode, updateEvent, updateEventInfo, updateSettings } from "@/lib/store";

const MODES: { id: SeatMode; title: string; body: string }[] = [
  {
    id: "assigned",
    title: "Ban tổ chức xếp ghế sẵn",
    body: "Ghế lấy từ file danh sách. Sinh viên chưa có ghế được nhắc gặp lễ tân.",
  },
  {
    id: "choose",
    title: "Sinh viên tự chọn ghế",
    body: "Ai đã được BTC xếp ghế thì giữ nguyên. Ai chưa có ghế sẽ chọn trên sơ đồ khi check-in.",
  },
];

export default function Settings({ s }: { s: DemoState }) {
  const seatless = s.students.filter((x) => !hasSeat(x)).length;
  return (
    <div className="grid lg:grid-cols-2 gap-6 max-w-5xl">
      <EventInfoForm s={s} />
      <DangerZone s={s} />
      <section className="card p-6">
        <h2 className="font-semibold text-lg">Chế độ xếp ghế</h2>
        <p className="mt-1 text-body">Áp dụng cho sự kiện này. Có thể đổi bất cứ lúc nào.</p>
        <div className="mt-5 space-y-3" role="radiogroup" aria-label="Chế độ xếp ghế">
          {MODES.map((m) => {
            const on = s.event.seatMode === m.id;
            return (
              <button
                key={m.id}
                role="radio"
                aria-checked={on}
                onClick={() => !on && setSeatMode(s.event.id, m.id)}
                className={`w-full text-left rounded-[16px] p-4 border-2 flex gap-3 transition ${on ? "border-hall bg-hall-soft" : "border-line hover:bg-paper"}`}
              >
                <span className={`mt-0.5 w-5 h-5 rounded-full border-2 grid place-items-center shrink-0 ${on ? "border-hall" : "border-[#c3c8d1]"}`}>
                  {on && <span className="w-2.5 h-2.5 rounded-full bg-hall" />}
                </span>
                <span>
                  <span className={`block font-semibold ${on ? "text-hall" : "text-ink"}`}>{m.title}</span>
                  <span className="block mt-1 text-[15px] text-body">{m.body}</span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-4 text-sm text-muted tabular-nums">Hiện có {seatless} sinh viên chưa có ghế.</p>
      </section>

      <section className="card p-6 space-y-6">
        <div>
          <h2 className="font-semibold text-lg">Giữ ghế khi sinh viên đang chọn</h2>
          <p className="mt-1 text-body">Hết thời gian mà chưa xác nhận, ghế tự trả lại cho người khác.</p>
          <div className="mt-4 flex gap-2" role="group" aria-label="Thời gian giữ ghế">
            {[3, 5, 10].map((m) => (
              <button
                key={m}
                onClick={() => updateEvent(s.event.id, { holdMinutes: m })}
                aria-pressed={s.event.holdMinutes === m}
                disabled={s.event.seatMode !== "choose" && !s.settings.allowSelfRegister}
                className={`rounded-full px-4 py-2 font-semibold disabled:opacity-50 ${s.event.holdMinutes === m ? "bg-hall text-white" : "bg-paper text-ink"}`}
              >
                {m} phút
              </button>
            ))}
          </div>
        </div>

        <div>
          <h2 className="font-semibold text-lg">Mã QR ở cửa</h2>
          <label className="mt-3 flex items-center gap-3 cursor-pointer">
            <span className="relative inline-flex">
              <input type="checkbox" checked={s.settings.rotatingQr} onChange={(e) => updateSettings(s.event.id, { rotatingQr: e.target.checked })} className="peer sr-only" />
              <span className="w-11 h-6 rounded-full bg-[#d5d9e0] peer-checked:bg-hall transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-hall-bright" />
              <span className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
            </span>
            <span className="text-body">Đổi mã mỗi {s.settings.rotateSeconds} giây để ảnh chụp QR không dùng lại được</span>
          </label>
        </div>

        <div>
          <h2 className="font-semibold text-lg">Sinh viên ngoài danh sách</h2>
          <label className="mt-3 flex items-center gap-3 cursor-pointer">
            <span className="relative inline-flex">
              <input
                type="checkbox"
                checked={!!s.settings.allowSelfRegister}
                onChange={(e) => updateSettings(s.event.id, { allowSelfRegister: e.target.checked })}
                className="peer sr-only"
              />
              <span className="w-11 h-6 rounded-full bg-[#d5d9e0] peer-checked:bg-hall transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-hall-bright" />
              <span className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
            </span>
            <span className="text-body">Cho tự check-in bằng MSSV và họ tên, rồi tự chọn ghế trống</span>
          </label>
          <p className="mt-2 text-sm text-muted tabular-nums">
            Được đánh dấu &quot;Tự đăng ký&quot; trong danh sách. Hiện có {s.students.filter((x) => x.selfRegistered).length} sinh viên tự đăng ký.
          </p>
        </div>

        <div>
          <h2 className="font-semibold text-lg">Tính trễ sau giờ bắt đầu</h2>
          <div className="mt-3 flex gap-2" role="group" aria-label="Tính trễ sau">
            {[10, 15, 30].map((m) => (
              <button
                key={m}
                onClick={() => updateEvent(s.event.id, { lateAfterMinutes: m })}
                aria-pressed={s.event.lateAfterMinutes === m}
                className={`rounded-full px-4 py-2 font-semibold ${s.event.lateAfterMinutes === m ? "bg-hall text-white" : "bg-paper text-ink"}`}
              >
                {m} phút
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

type Info = Pick<DemoState["event"], "name" | "hall" | "date" | "start" | "end">;

/** Sua ten, hoi truong, ngay gio cua su kien. */
function EventInfoForm({ s }: { s: DemoState }) {
  const pick = (): Info => ({ name: s.event.name, hall: s.event.hall, date: s.event.date, start: s.event.start, end: s.event.end });
  const [f, setF] = useState<Info>(pick);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = (Object.keys(f) as (keyof Info)[]).some((k) => f[k] !== s.event[k]);
  const put = (k: keyof Info) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setMsg(null);
    setF((p) => ({ ...p, [k]: e.target.value }));
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (f.end <= f.start) return setMsg({ ok: false, text: "Giờ kết thúc phải sau giờ bắt đầu." });
    setBusy(true);
    try {
      await updateEventInfo(s.event.id, f);
      setMsg({ ok: true, text: "Đã lưu thông tin sự kiện." });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="card p-6 space-y-4">
      <h2 className="font-semibold text-lg">Thông tin sự kiện</h2>
      <label className="block">
        <span className="text-sm font-medium text-body">Tên sự kiện</span>
        <input value={f.name} onChange={put("name")} required maxLength={120} className="field mt-1.5" />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-body">Hội trường</span>
        <input value={f.hall} onChange={put("hall")} required maxLength={120} className="field mt-1.5" />
      </label>
      <div className="grid grid-cols-3 gap-3">
        <label className="block">
          <span className="text-sm font-medium text-body">Ngày</span>
          <input type="date" value={f.date} onChange={put("date")} required className="field mt-1.5" />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-body">Bắt đầu</span>
          <input type="time" value={f.start} onChange={put("start")} required className="field mt-1.5" />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-body">Kết thúc</span>
          <input type="time" value={f.end} onChange={put("end")} required className="field mt-1.5" />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button disabled={!changed || busy} className="btn-primary px-5 py-2.5">{busy ? "Đang lưu" : "Lưu thay đổi"}</button>
        {changed && (
          <button type="button" onClick={() => setF(pick())} className="text-sm font-medium text-body hover:text-ink">
            Hoàn tác
          </button>
        )}
      </div>
      {msg && <p role="status" className={`text-sm rounded-xl px-3 py-2 ${msg.ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>{msg.text}</p>}
    </form>
  );
}

/** Xoa su kien: phai go dung ten de tranh bam nham. */
function DangerZone({ s }: { s: DemoState }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const checked = Object.keys(s.checkins).length;

  async function remove() {
    setBusy(true);
    try {
      await deleteEvent(s.event.id);
      window.location.replace("/");
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <section className="card p-6 border-2 border-bad-soft self-start">
      <h2 className="font-semibold text-lg text-bad">Xóa sự kiện</h2>
      <p className="mt-1 text-body">
        Xóa vĩnh viễn danh sách {s.students.length} sinh viên, {checked} lượt check-in, sơ đồ và nhật ký của sự kiện này. Không khôi phục được.
        Nên xuất báo cáo Excel trước.
      </p>
      <label className="block mt-4">
        <span className="text-sm font-medium text-body">Gõ tên sự kiện để xác nhận</span>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={s.event.name} className="field mt-1.5" />
      </label>
      <button
        disabled={typed.trim() !== s.event.name || busy}
        onClick={remove}
        className="mt-4 rounded-full px-5 py-2.5 font-semibold bg-bad text-white disabled:opacity-40"
      >
        {busy ? "Đang xóa" : "Xóa sự kiện"}
      </button>
      {err && <p role="alert" className="mt-3 text-sm rounded-xl px-3 py-2 bg-bad-soft text-bad">{err}</p>}
    </section>
  );
}
