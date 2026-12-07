"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { DemoState, Student } from "@/lib/types";
import { hasSeat } from "@/lib/types";
import { manualCheckIn, undoCheckIn } from "@/lib/store";
import { formatTime, normalizeName, seatCode } from "@/lib/text";
import { StatusBadge } from "@/components/Status";
import { SearchIcon } from "@/components/Icons";
import type { Role } from "@/lib/auth";
import SeatPicker from "./SeatPicker";
import { rowsOf } from "@/lib/hall";

const PAGE = 50;

export default function StudentList({
  s,
  role,
  initialQuery = "",
  initialStatus,
}: {
  s: DemoState;
  role: Role;
  initialQuery?: string;
  initialStatus?: "missing" | "noseat" | "held";
}) {
  const [q, setQ] = useState(initialQuery);
  const [status, setStatus] = useState<"all" | "in" | "missing" | "held" | "noseat" | "self">(initialStatus ?? "all");
  const [zone, setZone] = useState("all");
  const [row, setRow] = useState("all");
  const [now] = useState(() => Date.now());
  const [confirm, setConfirm] = useState<Student | null>(null);
  const [seatEdit, setSeatEdit] = useState<Student | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // phim "/" de nhay vao o tim kiem
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const start = new Date(`${s.event.date}T${s.event.start}:00`).getTime();
  const lateAt = start + s.event.lateAfterMinutes * 60_000;

  const filtered = useMemo(() => {
    const nq = normalizeName(q);
    const holding = new Set(Object.values(s.holds ?? {}).filter((h) => h.until > now).map((h) => h.mssv));
    return s.students.filter((x) => {
      if (zone !== "all" && x.zone !== zone) return false;
      if (row !== "all" && String(x.row) !== row) return false;
      const c = s.checkins[x.mssv];
      if (status === "in" && !c) return false;
      if (status === "missing" && (c || !hasSeat(x))) return false;
      if (status === "held" && !holding.has(x.mssv)) return false;
      if (status === "noseat" && hasSeat(x)) return false;
      if (status === "self" && !x.selfRegistered) return false;
      if (!nq) return true;
      return x.mssv.includes(nq) || normalizeName(x.name).includes(nq);
    });
  }, [s, q, status, zone, row, now]);

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center">
        <label className="relative flex-1 min-w-64">
          <span className="sr-only">Tìm theo MSSV hoặc họ tên</span>
          <SearchIcon className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input
            ref={searchRef}
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm MSSV hoặc họ tên"
            aria-keyshortcuts="/"
            className="w-full rounded-xl bg-white pl-11 pr-12 py-2.5 shadow-[0_0_0_1px_var(--color-line)] outline-none focus-visible:outline-none focus:shadow-[0_0_0_1.5px_var(--color-hall-bright)]"
          />
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-line px-1.5 text-xs text-muted font-sans">/</kbd>
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="rounded-xl bg-white px-3 py-2.5 text-sm shadow-[0_0_0_1px_var(--color-line)] outline-none">
          <option value="all">Tất cả trạng thái</option>
          <option value="in">Đã check-in</option>
          <option value="missing">Có ghế, chưa vào</option>
          <option value="held">Đang giữ ghế</option>
          <option value="noseat">Chưa có ghế</option>
          <option value="self">Tự đăng ký</option>
        </select>
        <select value={zone} onChange={(e) => setZone(e.target.value)} className="rounded-xl bg-white px-3 py-2.5 text-sm shadow-[0_0_0_1px_var(--color-line)] outline-none">
          <option value="all">Tất cả khu</option>
          {s.layout.sections.map((x) => x.name).map((z) => (
            <option key={z} value={z}>Khu {z}</option>
          ))}
        </select>
        <select value={row} onChange={(e) => setRow(e.target.value)} aria-label="Lọc theo hàng ghế" className="rounded-xl bg-white px-3 py-2.5 text-sm shadow-[0_0_0_1px_var(--color-line)] outline-none">
          <option value="all">Tất cả hàng</option>
          {Array.from({ length: Math.max(0, ...s.layout.sections.map(rowsOf)) }, (_, i) => (
            <option key={i} value={String(i + 1)}>Hàng {String(i + 1).padStart(2, "0")}</option>
          ))}
        </select>
        <span className="text-sm text-muted tabular-nums">{filtered.length} kết quả</span>
      </div>

      <div className="card overflow-auto max-h-[calc(100dvh-16rem)] min-h-80 overscroll-contain">
        <table className="w-full text-sm">
          <thead className="text-muted text-left sticky top-0 z-10 bg-white shadow-[inset_0_-1px_0_var(--color-line)]">
            <tr>
              <th className="px-4 py-3 font-medium">MSSV</th>
              <th className="px-4 py-3 font-medium">Họ và tên</th>
              <th className="px-4 py-3 font-medium text-[15px] hidden md:table-cell">Lớp/khoa</th>
              <th className="px-4 py-3 font-medium">Ghế</th>
              <th className="px-4 py-3 font-medium">Trạng thái</th>
              <th className="px-4 py-3 font-medium">Giờ vào</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {filtered.slice(0, PAGE).map((x) => {
              const c = s.checkins[x.mssv];
              const late = c && new Date(c.at).getTime() > lateAt;
              return (
                <tr key={x.mssv} className="hover:bg-paper">
                  <td className="px-4 py-3 tabular-nums">{x.mssv}</td>
                  <td className="px-4 py-3 font-medium">{x.name}</td>
                  <td className="px-4 py-3 text-muted hidden md:table-cell">{x.unit}</td>
                  <td className="px-4 py-3 tabular-nums font-medium">{hasSeat(x) ? seatCode(x) : <span className="text-warn font-normal whitespace-nowrap">Chưa có ghế</span>}</td>
                  <td className="px-4 py-3">
                    <span className="flex flex-wrap gap-1">
                      {c ? <StatusBadge kind="in" /> : hasSeat(x) ? <StatusBadge kind="missing" /> : null}
                      {c?.method === "manual" && <StatusBadge kind="manual" />}
                      {late && <StatusBadge kind="late" />}
                      {x.selfRegistered && <StatusBadge kind="self" />}
                    </span>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-muted">{c ? formatTime(c.at) : "–"}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    {!c && hasSeat(x) && (
                      <button onClick={() => setConfirm(x)} className="btn-primary text-sm px-4 py-1.5">
                        Check-in
                      </button>
                    )}
                    {!hasSeat(x) ? (
                      <button onClick={() => setSeatEdit(x)} className="btn-primary text-sm px-4 py-1.5">
                        Xếp ghế
                      </button>
                    ) : (
                      role === "admin" && (
                        <button onClick={() => setSeatEdit(x)} className="btn-soft text-sm px-4 py-1.5">
                          Đổi ghế
                        </button>
                      )
                    )}
                    {role === "admin" && c && (
                      <button
                        onClick={() => {
                          undoCheckIn(s.event.id, x.mssv);
                          flash(`Đã hủy check-in của ${x.name}`);
                        }}
                        className="text-muted hover:text-bad font-semibold px-1"
                      >
                        Hủy
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length > PAGE && (
          <p className="px-4 py-3 text-xs text-muted border-t border-line">
            Đang hiện {PAGE} / {filtered.length}. Gõ MSSV hoặc tên để thu hẹp.
          </p>
        )}
        {filtered.length === 0 && <p className="px-4 py-8 text-center text-muted">Không có sinh viên phù hợp.</p>}
      </div>

      {confirm && (
        <Modal onClose={() => setConfirm(null)} title="Check-in thủ công">
          <p className="text-muted text-sm">Đối chiếu thẻ sinh viên trước khi xác nhận. Lượt này được ghi là <b>thủ công</b> kèm tên người thực hiện.</p>
          <div className="mt-4 rounded-[20px] bg-paper p-5">
            <p className="font-bold text-lg">{confirm.name}</p>
            <p className="text-sm text-muted tabular-nums">MSSV {confirm.mssv} · {confirm.unit}</p>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-hall">
              {seatCode(confirm)}
            </p>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setConfirm(null)} className="rounded-full px-4 py-2 font-semibold text-body hover:bg-paper">Hủy</button>
            <button
              autoFocus
              onClick={async () => {
                const c = confirm;
                setConfirm(null);
                try {
                  const r = await manualCheckIn(s.event.id, c.mssv);
                  flash(r.kind === "ok" ? `Đã check-in ${c.name} · ${seatCode(c)}` : r.kind === "noseat" ? `${c.name} chưa có ghế. Xếp ghế trước.` : r.kind === "notfound" ? `Không tìm thấy ${c.mssv}` : `${c.name} đã vào trước đó`);
                } catch (e) {
                  flash((e as Error).message);
                }
              }}
              className="btn-primary px-5 py-2.5"
            >
              Đã đối chiếu thẻ, check-in
            </button>
          </div>
        </Modal>
      )}

      {seatEdit && <SeatPicker s={s} st={seatEdit} onClose={() => setSeatEdit(null)} onDone={flash} />}

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 rise rounded-full bg-ink text-white px-6 py-3 shadow-xl text-sm font-medium">
          {toast}
        </div>
      )}
    </div>
  );
}

export function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4" onClick={onClose} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div role="dialog" aria-modal aria-label={title} className="rise bg-white rounded-[28px] shadow-2xl w-full max-w-md p-7 max-h-[calc(100dvh-2rem)] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-ink">{title}</h3>
        <div className="mt-2">{children}</div>
      </div>
    </div>
  );
}
