"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { DemoState, Student } from "@/lib/types";
import { hasSeat } from "@/lib/types";
import { changeSeat, seatState } from "@/lib/store";
import { pad2, seatCode } from "@/lib/text";
import { seatsOf } from "@/lib/hall";
import SeatGrid, { type SeatView } from "@/components/SeatGrid";
import { XIcon } from "@/components/Icons";

const HOLD_SECONDS = 120;
type Pos = { zone: string; row: number; seat: number };
const code = (p: Partial<Pos>) => seatCode(p);

/**
 * Luong doi ghe. ~70% man hinh la so do; khung duoi chi giu nhung gi can de
 * hoan tat: ghe da chon, trang thai, nut xac nhan va dong ho dem nguoc.
 */
export default function SeatPicker({
  s,
  st,
  onClose,
  onDone,
}: {
  s: DemoState;
  st: Student;
  onClose: () => void;
  onDone: (m: string) => void;
}) {
  const [held, setPick] = useState<(Pos & { at: number }) | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const verb = hasSeat(st) ? "Đổi ghế" : "Xếp ghế";

  const occupied = useMemo(() => {
    const m = new Map<string, Student>();
    for (const x of s.students) if (x.mssv !== st.mssv) m.set(`${x.zone}-${x.row}-${x.seat}`, x);
    return m;
  }, [s.students, st.mssv]);

  // du lieu truc tiep: nguoi khac da lay ghe dang chon -> bo chon
  const lost = held && occupied.has(`${held.zone}-${held.row}-${held.seat}`) ? held : null;
  const pick = lost ? null : held;
  const shownNotice = lost ? `Ghế ${code(lost)} vừa được xếp cho người khác. Chọn ghế khác.` : notice;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const seat = useCallback(
    (p: Pos): SeatView => {
      const k = `${p.zone}-${p.row}-${p.seat}`;
      const who = occupied.get(k);
      const name = `Khu ${p.zone}, hàng ${p.row}, ghế ${p.seat}`;
      if (who) return { cls: "seat-taken", inactive: true, label: `${name}: đã có người`, content: <XIcon className="w-[55%] h-[55%]" /> };
      if (pick && pick.zone === p.zone && pick.row === p.row && pick.seat === p.seat)
        return { cls: "seat-selected", pressed: true, label: `${name}: đang chọn` };
      if (st.zone === p.zone && st.row === p.row && st.seat === p.seat)
        return { cls: "seat-current", inactive: true, label: `${name}: ghế hiện tại của ${st.name}` };
      const state = seatState(s, k, st.mssv, now);
      if (state === "blocked") return { cls: "seat-blocked", inactive: true, label: `${name}: đang khóa`, content: <XIcon className="w-[45%] h-[45%]" /> };
      if (state === "held") return { cls: "seat-held", inactive: true, label: `${name}: sinh viên khác đang giữ` };
      // admin duoc phep xep nguoi vao ghe khach moi
      if (state === "vip") return { cls: "seat-vip", pressed: false, label: `${name}: ghế khách mời, trống`, content: <span className="text-[60%]">★</span> };
      return { cls: "seat-free", pressed: false, label: `${name}: trống` };
    },
    [occupied, pick, st, s, now],
  );

  const onPick = useCallback((p: Pos) => {
    setNotice(null);
    setErr(null);
    setPick((cur) => (cur && cur.zone === p.zone && cur.row === p.row && cur.seat === p.seat ? null : { ...p, at: Date.now() }));
  }, []);

  async function confirm() {
    if (!pick) return;
    const e = await changeSeat(s.event.id, st.mssv, pick.zone, pick.row, pick.seat).catch((x: Error) => x.message);
    if (e) return setErr(e);
    onDone(`Đã ${verb.toLowerCase()} ${st.name} → ${code(pick)}`);
    onClose();
  }

  const free = useMemo(() => {
    let n = 0;
    for (const c of seatsOf(s.layout)) if (seatState(s, c.key, st.mssv, now) === "free") n++;
    return n - (hasSeat(st) ? 1 : 0);
  }, [s, st, now]);

  return (
    <div role="dialog" aria-modal aria-label={`${verb} cho ${st.name}`} className="fixed inset-0 z-50 bg-ink/40 sm:p-6 flex sm:items-center justify-center">
      <div className="rise relative bg-white w-full sm:max-w-4xl h-dvh sm:h-[min(52rem,calc(100dvh-3rem))] sm:rounded-[28px] overflow-hidden flex flex-col shadow-2xl">
        <header className="flex items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-line">
          <button onClick={onClose} aria-label="Đóng" className="grid place-items-center w-11 h-11 -ml-1 rounded-full hover:bg-paper">
            <XIcon className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="font-semibold leading-tight truncate">{verb} · {st.name}</h2>
            <p className="text-[15px] text-muted tabular-nums">MSSV {st.mssv} · {free} ghế trống</p>
          </div>
        </header>

        <Legend />

        <SeatGrid
          layout={s.layout}
          seat={seat}
          onPick={onPick}
          focusOn={hasSeat(st) ? st : undefined}
          trapWheel
          className="flex-1 min-h-0"
        />

        <Sheet
          st={st}
          pick={pick}
          notice={shownNotice}
          err={err}
          onExpire={() => {
            setNotice("Hết thời gian giữ ghế. Ghế đã được trả lại, chọn lại nếu cần.");
            setPick(null);
          }}
          onConfirm={confirm}
        />
      </div>
    </div>
  );
}

function Legend() {
  const item = (cls: string, label: string, inner?: React.ReactNode) => (
    <span className="flex items-center gap-1.5">
      <span className={`seat ${cls} !w-5 !h-5 shrink-0 m-1`} style={{ fontSize: 0 }}>{inner}</span>
      {label}
    </span>
  );
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 px-4 py-2.5 text-[15px] text-body border-b border-line">
      {item("seat-free", "Trống")}
      {item("seat-selected", "Đang chọn")}
      {item("seat-taken", "Đã có người", <XIcon className="w-3 h-3" />)}
      {item("seat-current", "Ghế hiện tại")}
      <span className="basis-full text-muted text-xs sm:basis-auto sm:ml-auto">Chụm 2 ngón để phóng to · kéo để di chuyển</span>
    </div>
  );
}

function Sheet({
  st,
  pick,
  notice,
  err,
  onExpire,
  onConfirm,
}: {
  st: Student;
  pick: (Pos & { at: number }) | null;
  notice: string | null;
  err: string | null;
  onExpire: () => void;
  onConfirm: () => void;
}) {
  return (
    <section
      aria-label="Ghế đã chọn"
      className="sheet-up relative z-10 -mt-5 rounded-t-[24px] bg-white shadow-[0_-8px_24px_-12px_rgb(16_24_40/0.25)] px-5 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      <span aria-hidden className="block mx-auto w-10 h-1.5 rounded-full bg-line" />
      <div aria-live="polite" className="mt-3 flex items-end gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] text-muted">Ghế mới</p>
          <p className="num text-[34px] mt-1 text-hall">{pick ? code(pick) : <span className="text-[#c3c8d1]">--</span>}</p>
          <p className="mt-1.5 text-sm text-body tabular-nums truncate">
            {pick ? (
              <>Từ <b className="text-ink">{code(st)}</b> → <b className="text-ink">{code(pick)}</b> · ghế trống</>
            ) : (
              <>Đang ở <b className="text-ink">{code(st)}</b>. Chạm một ghế trống để chọn.</>
            )}
          </p>
        </div>
      </div>
      {(notice || err) && (
        <p role="alert" className={`mt-3 text-sm rounded-xl px-3 py-2 ${err ? "bg-bad-soft text-bad" : "bg-warn-soft text-warn"}`}>
          {err ?? notice}
        </p>
      )}
      <div className="mt-4 flex items-center gap-3">
        {pick && <HoldTimer key={pick.at} start={pick.at} onExpire={onExpire} />}
        <button disabled={!pick} onClick={onConfirm} className="btn-primary flex-1 py-3.5 text-[19px] min-h-12">
          Xác nhận vị trí
        </button>
      </div>
    </section>
  );
}

/** Vong dem nguoc canh nut xac nhan; xanh chuyen dan sang cam khi sap het gio. */
function HoldTimer({ start, onExpire }: { start: number; onExpire: () => void }) {
  const [now, setNow] = useState(start);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, HOLD_SECONDS - (now - start) / 1000);
  useEffect(() => {
    if (left <= 0) onExpire();
  }, [left, onExpire]);
  const frac = left / HOLD_SECONDS;
  const hue = 28 + 122 * frac; // 150 xanh -> 28 cam
  const color = `hsl(${hue} 72% 38%)`;
  const R = 21;
  const C = 2 * Math.PI * R;
  const secs = Math.ceil(left);
  return (
    <div className="relative w-12 h-12 shrink-0" role="timer" aria-label={`Giữ ghế còn ${secs} giây`}>
      <svg viewBox="0 0 48 48" className="w-12 h-12 -rotate-90" aria-hidden>
        <circle cx="24" cy="24" r={R} fill="none" stroke="#eef0f3" strokeWidth="4" />
        <circle
          cx="24"
          cy="24"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - frac)}
          style={{ transition: "stroke-dashoffset 0.25s linear, stroke 0.6s" }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[14px] font-semibold tabular-nums" style={{ color }} aria-hidden>
        {Math.floor(secs / 60)}:{pad2(secs % 60)}
      </span>
    </div>
  );
}
