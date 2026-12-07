"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { DemoState, Student } from "@/lib/types";
import { seatKey } from "@/lib/types";
import { confirmSeat, holdSeat, releaseHold, seatState, type CheckInResult } from "@/lib/store";
import { pad2 } from "@/lib/text";
import { groupOf, seatAllowedFor, seatsOf } from "@/lib/hall";
import SeatGrid, { type SeatView } from "@/components/SeatGrid";
import HoldTimer from "@/components/HoldTimer";
import { AlertIcon, CheckIcon, XIcon } from "@/components/Icons";

type Pos = { zone: string; row: number; seat: number };
const code = (k: string) => {
  const [z, r, s] = k.split("-");
  return `${z}-${pad2(r)}-${pad2(s)}`;
};

/**
 * Buoc 2 cua check-in khi su kien cho sinh vien tu chon ghe.
 * Dau trang (su kien + tien trinh) · chu thich · so do (phan lon man hinh) · khung thao tac duoi.
 */
export default function SeatChooser({
  s,
  student,
  tag,
  onBack,
  onDone,
}: {
  s: DemoState;
  student: Student;
  /** ma an danh cua sinh vien nay trong du lieu cong khai (du lieu cong khai khong co MSSV) */
  tag: string;
  onBack: () => void;
  onDone: (r: Extract<CheckInResult, { kind: "ok" }>) => void;
}) {
  // dong ho tho de ghe het han giu cua nguoi khac hien lai la trong
  const [now, setNow] = useState(() => Date.now());
  const [toast, setToast] = useState<{ msg: string; id: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5000);
    document.body.style.overflow = "hidden";
    return () => {
      clearInterval(id);
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const flash = useCallback((msg: string) => setToast({ msg, id: Math.random() }), []);

  // ghe dang giu nam tren backend nen admin thay ngay
  const mine = useMemo(() => {
    const e = Object.entries(s.holds ?? {}).find(([, h]) => h.mssv === tag);
    if (!e) return null;
    // trong luc do admin da xep nguoi khac vao ghe: huy luot giu
    if (seatState(s, e[0], tag, 0) === "taken") return null;
    return { key: e[0], until: e[1].until };
  }, [s, tag]);

  // ghe da to cho khoa khac thi khong chon duoc; ghe khoa minh to vien mau nhom
  const group = groupOf(s, student);
  const groupName = useCallback((k: string) => s.groups.find((g) => g.id === s.seatGroups[k])?.name ?? "khoa khác", [s.groups, s.seatGroups]);
  const seat = useCallback(
    (p: Pos): SeatView => {
      const k = seatKey(p);
      const name = `Khu ${p.zone}, hàng ${p.row}, ghế ${p.seat}`;
      if (mine?.key === k) return { cls: "seat-selected", pressed: true, label: `${name}: bạn đang chọn` };
      if (!seatAllowedFor(s, k, student)) return { cls: "seat-other", label: `${name}: dành cho ${groupName(k)}, không chọn được` };
      const own = group && s.seatGroups[k] === group.id;
      switch (seatState(s, k, tag, now)) {
        case "taken":
          return { cls: "seat-taken", label: `${name}: đã có người, không chọn được`, content: <XIcon className="w-[55%] h-[55%]" /> };
        case "held":
          return { cls: "seat-taken", label: `${name}: đang có người giữ, không chọn được`, content: <XIcon className="w-[55%] h-[55%]" /> };
        case "blocked":
          return { cls: "seat-blocked", label: `${name}: ghế khóa, không chọn được`, content: <XIcon className="w-[45%] h-[45%]" /> };
        case "vip":
          return { cls: "seat-vip", label: `${name}: ghế khách mời, không chọn được`, content: <span className="text-[60%]">★</span> };
        default:
          return own
            ? { cls: "seat-free", pressed: false, label: `${name}: trống, ghế của ${group.name}`, style: { boxShadow: `inset 0 0 0 2.5px ${group.color}` } }
            : { cls: "seat-free", pressed: false, label: `${name}: trống` };
      }
    },
    [s, student, mine, now, group, groupName],
  );

  const onPick = useCallback(
    (p: Pos) => {
      const k = seatKey(p);
      if (mine?.key === k) return releaseHold(s.event.id, student);
      if (!seatAllowedFor(s, k, student)) return flash(`Ghế này dành cho ${groupName(k)}. Vui lòng chọn ghế ${group ? `viền màu của ${group.name} hoặc ` : ""}ghế xanh chưa tô.`);
      const st = seatState(s, k, tag);
      if (st === "vip") return flash("Hàng này dành cho khách mời. Vui lòng chọn ghế màu xanh.");
      if (st === "blocked") return flash("Ghế này đã bị ban tổ chức khóa. Vui lòng chọn ghế khác.");
      if (st === "taken") return flash("Ghế này đã có người. Vui lòng chọn ghế màu xanh.");
      holdSeat(s.event.id, student, k)
        .then((r) => "error" in r && flash(r.error))
        .catch(() => flash("Không kết nối được máy chủ. Vui lòng thử lại."));
    },
    [mine, s, student, flash, group, groupName],
  );

  const onExpire = useCallback(() => {
    releaseHold(s.event.id, student);
    flash("Hết thời gian giữ ghế. Ghế đã được trả lại, vui lòng chọn lại.");
  }, [s.event.id, student, flash]);

  async function confirm() {
    if (!mine) return;
    setBusy(true);
    try {
      const r = await confirmSeat(s.event.id, student, mine.key);
      if (r.kind === "ok") onDone(r);
      else if (r.kind === "conflict") {
        releaseHold(s.event.id, student);
        flash(r.message);
      }
    } catch {
      flash("Không kết nối được máy chủ. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  const free = useMemo(
    () => seatsOf(s.layout).filter((c) => seatAllowedFor(s, c.key, student) && seatState(s, c.key, tag, now) === "free").length,
    [s, student, now],
  );
  // mo so do o ghe trong dau tien cua khoa minh
  const [focus] = useState(() => {
    const c = group && seatsOf(s.layout).find((c) => s.seatGroups[c.key] === group.id && seatState(s, c.key, tag) === "free");
    return c ? { zone: c.zone, row: c.row, seat: c.seat } : undefined;
  });

  return (
    <div className="soar fixed inset-0 z-40 flex flex-col h-dvh">
      {/* Dau trang: quay lai, su kien, tien trinh */}
      <header className="text-white px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="max-w-2xl mx-auto flex items-center gap-2">
          <button
            onClick={() => {
              releaseHold(s.event.id, student);
              onBack();
            }}
            aria-label="Quay lại"
            className="grid place-items-center w-11 h-11 -ml-2 rounded-full hover:bg-white/10"
          >
            <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <p className="soar-headline text-xl">Chọn ghế của bạn</p>
            <p className="text-sm text-[var(--soar-text-2)] truncate">
              {s.event.name} | {s.event.hall}
            </p>
          </div>
        </div>
        <Progress />
      </header>

      <Legend free={free} group={group && Object.values(s.seatGroups).includes(group.id) ? group : undefined} others={s.groups.length > 0} />

      <div className="relative flex-1 min-h-0">
        <SeatGrid layout={s.layout} seat={seat} onPick={onPick} focusOn={focus} trapWheel className="h-full" />
        {toast && (
          <div key={toast.id} role="alert" className="rise absolute left-3 right-3 top-10 z-20 mx-auto max-w-md flex gap-3 items-start rounded-2xl bg-ink text-white px-4 py-3 shadow-xl">
            <AlertIcon className="w-5 h-5 mt-0.5 text-[#ffb35c]" />
            <p className="flex-1 text-[15px] leading-snug">{toast.msg}</p>
            <button onClick={() => setToast(null)} aria-label="Đóng thông báo" className="-mr-1 -mt-0.5 grid place-items-center w-8 h-8 rounded-full hover:bg-white/10">
              <XIcon className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Khung thao tac phia duoi */}
      <section
        aria-label="Ghế đang chọn"
        className="sheet-up relative z-10 -mt-5 rounded-t-[26px] bg-[#031322] shadow-[inset_0_1px_0_rgb(120_190_240/0.45),0_-12px_40px_-12px_rgb(43_147_220/0.45)] px-5 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <span aria-hidden className="block mx-auto w-10 h-1.5 rounded-full bg-white/20" />
        <div className="max-w-2xl mx-auto">
          <div aria-live="polite" className="mt-3 flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm text-[var(--soar-text-2)]">Ghế đang chọn</p>
              <p className="text-[34px] font-bold tnum leading-none mt-1 grad-num">{mine ? code(mine.key) : <span className="text-white/25">--</span>}</p>
            </div>
            <div className="text-right">
              <p className="text-sm text-[var(--soar-text-2)]">Số lượng</p>
              <p className="text-2xl font-bold tnum leading-none mt-1">{mine ? 1 : 0}<span className="text-base font-medium text-white/45"> ghế</span></p>
            </div>
          </div>
          <p className="mt-2 text-[15px] text-[var(--soar-text-2)]">
            {mine ? "Ghế đang được giữ cho bạn. Xác nhận trước khi hết giờ." : "Chạm một ghế màu xanh để chọn. Mỗi sinh viên một ghế."}
          </p>
          <div className="mt-4 flex items-start gap-3">
            {mine && <HoldTimer key={mine.key + mine.until} until={mine.until} total={s.event.holdMinutes * 60} onExpire={onExpire} />}
            <button disabled={!mine || busy} onClick={confirm} className="btn-glow flex-1 py-3.5 text-lg min-h-12">
              {busy ? "Đang xác nhận" : "Xác nhận vị trí"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function Progress() {
  const steps = ["Xác thực", "Chọn ghế", "Vào cổng"];
  const at = 1;
  return (
    <ol className="max-w-2xl mx-auto mt-3 grid grid-cols-3 gap-2" aria-label={`Bước ${at + 1} trên ${steps.length}`}>
      {steps.map((label, i) => (
        <li key={label} aria-current={i === at ? "step" : undefined}>
          <span className={`block h-1.5 rounded-full ${i <= at ? "bg-gradient-to-r from-[#0067ac] to-[#7cc7f2] shadow-[0_0_10px_rgb(43_147_220/0.8)]" : "bg-white/12"}`} />
          <span className={`mt-1.5 flex items-center gap-1 text-[13px] ${i === at ? "text-white font-semibold" : "text-white/70"}`}>
            {i < at && <CheckIcon className="w-3.5 h-3.5" />}
            {i + 1}. {label}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Legend({ free, group, others }: { free: number; group?: { name: string; color: string }; others: boolean }) {
  const item = (cls: string, label: string, inner?: React.ReactNode) => (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <span className={`seat ${cls} !w-5 !h-5 shrink-0 m-1.5`} style={{ fontSize: 10 }}>{inner}</span>
      {label}
    </span>
  );
  return (
    <div className="border-y border-white/8 bg-white/[0.02]">
      <div className="max-w-2xl mx-auto flex flex-wrap gap-x-4 gap-y-2 px-4 py-2.5 text-sm text-[var(--soar-text-2)]">
        {item("seat-free", "Ghế thường")}
        {group && (
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="seat seat-free !w-5 !h-5 shrink-0 m-1.5" style={{ boxShadow: `inset 0 0 0 2.5px ${group.color}` }} />
            Ghế {group.name}
          </span>
        )}
        {others && item("seat-other", "Khoa khác")}
        {item("seat-selected", "Đang chọn")}
        {item("seat-vip", "Khách mời", "★")}
        {item("seat-taken", "Đã có người", <XIcon className="w-3 h-3" />)}
        <span className="ml-auto text-white/45 tabular-nums">{free} ghế trống</span>
      </div>
    </div>
  );
}
