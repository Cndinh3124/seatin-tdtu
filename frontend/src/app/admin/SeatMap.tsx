"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { DemoState, SeatType, Student } from "@/lib/types";
import { hasSeat, seatKey } from "@/lib/types";
import { setSeatTypes } from "@/lib/store";
import { formatTime, pad2 } from "@/lib/text";
import SeatGrid, { type SeatView } from "@/components/SeatGrid";
import { CheckIcon, XIcon } from "@/components/Icons";
import LayoutCreator from "./LayoutCreator";
import StudentPhoto from "@/components/StudentPhoto";
import GroupPainter from "./GroupPainter";
import { seatsOf } from "@/lib/hall";

type Pos = { zone: string; row: number; seat: number };
const codeOf = (k: string) => {
  const [z, r, s] = k.split("-");
  return `${z}-${pad2(r)}-${pad2(s)}`;
};
const TYPES: { id: SeatType | "normal"; label: string; cls: string }[] = [
  { id: "normal", label: "Thường", cls: "seat-free" },
  { id: "vip", label: "Khách mời", cls: "seat-vip" },
  { id: "blocked", label: "Khóa ghế", cls: "seat-blocked" },
];

/**
 * Quan ly so do ghe: tinh trang truc tiep + khung doi loai ghe.
 * Cham chon mot ghe; "Chon nhieu" (hoac Shift/Ctrl + click) de chon nhieu ghe.
 */
export default function SeatMap({ s, canEdit }: { s: DemoState; canEdit: boolean }) {
  const [mode, setMode] = useState<"seats" | "layout" | "groups">("seats");
  return (
    <div className="space-y-5">
      {canEdit && (
        <div className="inline-flex rounded-full bg-white p-1 shadow-[0_0_0_1px_var(--color-line)]" role="tablist" aria-label="Chế độ quản lý sơ đồ">
          {(
            [
              ["seats", "Ghế & trạng thái"],
              ["layout", "Vẽ hội trường"],
              ["groups", "Phân khu theo khoa"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={mode === id}
              onClick={() => setMode(id)}
              className={`rounded-full px-4 py-2 text-[15px] font-semibold ${mode === id ? "bg-night text-white" : "text-body hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {mode === "layout" && canEdit ? <LayoutCreator s={s} /> : mode === "groups" && canEdit ? <GroupPainter s={s} /> : <SeatsView s={s} canEdit={canEdit} />}
    </div>
  );
}

function SeatsView({ s, canEdit }: { s: DemoState; canEdit: boolean }) {
  const [sel, setSel] = useState<string[]>([]);
  const [multi, setMulti] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const bySeat = useMemo(() => new Map(s.students.filter(hasSeat).map((x) => [seatKey(x), x as Student])), [s.students]);
  const holds = useMemo(() => Object.fromEntries(Object.entries(s.holds ?? {}).filter(([, h]) => h.until > now)), [s.holds, now]);
  // tap ghe dang giu chi doi khi bat dau / het giu, nen lop ghe khong render lai moi giay
  const holdSig = Object.keys(holds).sort().join(",");
  const latest = useMemo(() => Object.values(s.checkins).sort((a, b) => b.at.localeCompare(a.at))[0], [s.checkins]);
  const selSet = useMemo(() => new Set(sel), [sel]);
  // MSSV -> cac danh hieu vinh danh, de danh dau ghe va hien o khung ben phai
  const honorOf = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const t of s.honors ?? []) for (const x of t.mssv) m.set(x, [...(m.get(x) ?? []), t.title]);
    return m;
  }, [s.honors]);

  const seat = useCallback(
    (p: Pos): SeatView => {
      const k = seatKey(p);
      const st = bySeat.get(k);
      const type = s.seatTypes?.[k];
      const name = `Khu ${p.zone}, hàng ${p.row}, ghế ${p.seat}`;
      const pressed = selSet.has(k);
      const picked = pressed ? " seat-picked" : "";
      const vip = type === "vip" ? " seat-vipmark" : "";
      if (st) {
        const c = s.checkins[st.mssv];
        const honor = honorOf.get(st.mssv);
        const extra = `${vip}${latest?.mssv === st.mssv ? " seat-latest" : ""}${picked}${honor ? " seat-honor" : ""}`;
        const h = honor ? `, vinh danh: ${honor.join(", ")}` : "";
        return c
          ? { cls: `seat-in${extra}`, label: `${name}: ${st.name}, đã vào ${formatTime(c.at)}${h}`, content: <CheckIcon className="w-[55%] h-[55%]" />, pressed }
          : { cls: `seat-missing${extra}`, label: `${name}: ${st.name}, chưa vào${h}`, pressed };
      }
      if (holdSig.split(",").includes(k)) return { cls: `seat-held${picked}`, label: `${name}: sinh viên đang giữ`, pressed };
      if (type === "blocked") return { cls: `seat-blocked${picked}`, label: `${name}: đang khóa`, content: <XIcon className="w-[45%] h-[45%]" />, pressed };
      if (type === "vip") return { cls: `seat-vip${picked}`, label: `${name}: ghế khách mời, trống`, content: <span className="text-[60%]">★</span>, pressed };
      return { cls: `seat-empty${picked}`, label: `${name}: trống`, pressed };
    },
    [bySeat, s.checkins, s.seatTypes, latest, selSet, holdSig, honorOf],
  );

  const onPick = useCallback(
    (p: Pos) => {
      const k = seatKey(p);
      // Shift/Ctrl/⌘ de chon them tren may tinh, giong trinh quan ly file
      const ev = window.event;
      const additive = multi || (ev instanceof MouseEvent && (ev.shiftKey || ev.ctrlKey || ev.metaKey));
      setSel((cur) => (additive ? (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]) : cur.length === 1 && cur[0] === k ? [] : [k]));
    },
    [multi],
  );

  const counts = useMemo(() => {
    const total = seatsOf(s.layout).length;
    const types = Object.values(s.seatTypes ?? {});
    return {
      total,
      occupied: bySeat.size,
      vip: types.filter((t) => t === "vip").length,
      blocked: types.filter((t) => t === "blocked").length,
      held: Object.keys(holds).length,
    };
  }, [s.layout, s.seatTypes, bySeat, holds]);

  const legend = (cls: string, label: string, inner?: React.ReactNode) => (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <span className={`seat ${cls} !w-5 !h-5 shrink-0 m-1`} style={{ fontSize: 10 }}>{inner}</span>
      {label}
    </span>
  );

  return (
    <div className="grid lg:grid-cols-[1fr_22rem] gap-6">
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 text-sm text-body border-b border-line">
          {legend("seat-in", "Đã vào", <CheckIcon className="w-3 h-3" />)}
          {legend("seat-missing", "Chưa vào")}
          {legend("seat-empty", "Trống")}
          {legend("seat-held", "Đang giữ")}
          {legend("seat-vip", "Khách mời", "★")}
          {legend("seat-blocked", "Khóa", <XIcon className="w-3 h-3" />)}
          {honorOf.size > 0 && legend("seat-missing seat-honor", "Vinh danh")}
          {canEdit && (
            <button
              onClick={() => {
                if (multi) setSel((c) => c.slice(-1));
                setMulti(!multi);
              }}
              aria-pressed={multi}
              className={`ml-auto rounded-full px-3.5 py-2 text-sm font-semibold ${multi ? "bg-hall text-white" : "bg-paper text-ink"}`}
            >
              {multi ? "✓ Đang chọn nhiều" : "Chọn nhiều ghế"}
            </button>
          )}
        </div>
        <SeatGrid layout={s.layout} seat={seat} onPick={onPick} className="h-[min(40rem,calc(100dvh-15rem))] min-h-96" />
      </section>

      <Inspector s={s} sel={sel} bySeat={bySeat} holds={holds} now={now} counts={counts} canEdit={canEdit} onClear={() => setSel([])} />
    </div>
  );
}

function Inspector({
  s,
  sel,
  bySeat,
  holds,
  now,
  counts,
  canEdit,
  onClear,
}: {
  s: DemoState;
  sel: string[];
  bySeat: Map<string, Student>;
  holds: DemoState["holds"];
  now: number;
  counts: { total: number; occupied: number; vip: number; blocked: number; held: number };
  canEdit: boolean;
  onClear: () => void;
}) {
  const [note, setNote] = useState<string | null>(null);
  const typeOf = (k: string): SeatType | "normal" => s.seatTypes?.[k] ?? "normal";
  const types = new Set(sel.map(typeOf));
  const current = types.size === 1 ? [...types][0] : null;

  function apply(t: SeatType | "normal") {
    // khong khoa ghe da co nguoi
    const ok = t === "blocked" ? sel.filter((k) => !bySeat.has(k) && !holds[k]) : sel;
    const skipped = sel.length - ok.length;
    if (ok.length) setSeatTypes(s.event.id, ok, t);
    setNote(skipped ? `Bỏ qua ${skipped} ghế đang có người hoặc đang được giữ.` : `Đã cập nhật ${ok.length} ghế.`);
    setTimeout(() => setNote(null), 2500);
  }

  if (sel.length === 0) {
    return (
      <aside className="card p-6 h-fit" aria-label="Thuộc tính ghế">
        <h2 className="text-2xl">Chưa chọn ghế</h2>
        <p className="mt-2 text-body">
          {canEdit ? "Chạm một ghế để xem ai ngồi và đổi loại ghế. Giữ Shift hoặc bật “Chọn nhiều ghế” để đổi nhiều ghế một lúc." : "Chạm một ghế để xem ai ngồi."}
        </p>
        <p className="mt-5 pt-4 border-t border-line text-[15px] text-body tabular-nums">
          {counts.vip} ghế khách mời, {counts.blocked} ghế khóa{counts.held ? `, ${counts.held} ghế đang có người giữ` : ""}.
        </p>
      </aside>
    );
  }

  const single = sel.length === 1 ? sel[0] : null;
  const st = single ? bySeat.get(single) : undefined;
  const hold = single ? holds[single] : undefined;
  const holder = hold ? s.students.find((x) => x.mssv === hold.mssv) : undefined;

  return (
    <aside className="card p-6 h-fit space-y-5" aria-label="Thuộc tính ghế" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">{single ? "Ghế" : `${sel.length} ghế đã chọn`}</p>
          <p className="num text-[30px] mt-1 text-hall truncate">{single ? codeOf(single) : sel.slice(0, 3).map(codeOf).join(", ") + (sel.length > 3 ? "…" : "")}</p>
        </div>
        <button onClick={onClear} className="text-sm font-semibold text-body hover:text-ink rounded-full px-3 py-1.5 bg-paper">Bỏ chọn</button>
      </div>

      {single && (
        <div className="rounded-[16px] bg-paper p-4 text-[15px]">
          {st ? (
            <>
              <div className="flex items-center gap-3">
                <StudentPhoto eid={s.event.id} mssv={st.mssv} name={st.name} v={s.photos?.[st.mssv]} className="w-12 h-12 rounded-full bg-white text-hall text-sm font-bold" />
                <div className="min-w-0">
                  <p className="font-semibold text-base">{st.name}</p>
                  <p className="text-muted tabular-nums">MSSV {st.mssv}{st.unit ? ` · ${st.unit}` : ""}</p>
                </div>
              </div>
              <p className="mt-2">{s.checkins[st.mssv] ? `✓ Đã vào lúc ${formatTime(s.checkins[st.mssv].at)}` : "Chưa vào"}</p>
              {(s.honors ?? []).some((t) => t.mssv.includes(st.mssv)) && (
                <p className="mt-2 rounded-xl bg-warn-soft text-warn px-3 py-2 text-sm font-semibold">
                  ★ Vinh danh: {(s.honors ?? []).filter((t) => t.mssv.includes(st.mssv)).map((t) => t.title).join(", ")}
                </p>
              )}
            </>
          ) : hold ? (
            <>
              <p className="font-semibold text-warn">Đang được giữ</p>
              <p className="text-body">{holder?.name ?? hold.mssv} đang chọn ghế này, còn {Math.max(0, Math.ceil((hold.until - now) / 1000))} giây.</p>
            </>
          ) : (
            <p className="text-body">Ghế trống{s.event.seatMode === "choose" && typeOf(single) === "normal" ? ", sinh viên có thể tự chọn." : "."}</p>
          )}
        </div>
      )}

      {canEdit ? (
        <div>
          <p className="text-sm font-medium text-body">Loại ghế</p>
          <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Loại ghế">
            {TYPES.map((t) => (
              <button
                key={t.id}
                onClick={() => apply(t.id)}
                aria-pressed={current === t.id}
                className={`flex flex-col items-center gap-1.5 rounded-[14px] px-2 py-3 text-sm font-semibold border-2 ${current === t.id ? "border-hall bg-hall-soft text-hall" : "border-transparent bg-paper text-ink hover:bg-[#e9ebef]"}`}
              >
                <span className={`seat ${t.cls} !w-6 !h-6`} style={{ fontSize: 11 }}>
                  {t.id === "vip" ? "★" : t.id === "blocked" ? <XIcon className="w-3 h-3" /> : null}
                </span>
                {t.label}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">Ghế khách mời và ghế khóa không cho sinh viên tự chọn. Ghế đang có người không khóa được.</p>
          {note && <p role="status" className="mt-3 text-sm rounded-xl bg-ok-soft text-ok px-3 py-2">{note}</p>}
        </div>
      ) : (
        <p className="text-sm text-muted">Chỉ admin mới đổi được loại ghế.</p>
      )}
      {single && !st && !hold && <p className="text-sm text-muted">Muốn xếp sinh viên vào ghế này: vào Danh sách, bấm Đổi ghế ở sinh viên đó.</p>}
      {sel.length > 1 && <p className="text-sm text-muted tabular-nums">{sel.filter((k) => bySeat.has(k)).length} / {sel.length} ghế đang có người</p>}
    </aside>
  );
}
