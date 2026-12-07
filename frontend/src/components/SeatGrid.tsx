"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Fixture, FixtureType, HallLayout } from "@/lib/types";
import { seatKey } from "@/lib/types";
import { CELL, PAD, FIXTURE_KINDS, cellPx, hallBounds, seatAt, seatAtCell, seatsOf, snap } from "@/lib/hall";
import { pad2 } from "@/lib/text";

/**
 * So do hoi truong phong to / keo duoc, dung chung cho man chon ghe va so do admin.
 *
 * - Moi ghe la vung cham 44x44 o 100% (hinh 32px + dem 6px).
 * - Chum hai ngon / ctrl+cuon de phong to quanh ngon tay, keo mot ngon de di chuyen;
 *   cham khi ghe con nho thi phong to thay vi chon (tranh cham nham).
 * - So ghe va so hang chi hien khi ghe du lon de doc.
 * - Che do to (paint): keo mot ngon / chuot de to tung o luoi, hai ngon de phong to,
 *   cuon chuot de di chuyen.
 */

export type SeatView = {
  /** class cho hinh ghe (xem .seat-* trong globals.css) */
  cls: string;
  label: string;
  /** thay cho so ghe, vi du icon ✕ hoac ✓ */
  content?: ReactNode;
  inactive?: boolean;
  pressed?: boolean;
  /** mau rieng, vi du mau nhom ghe */
  style?: React.CSSProperties;
};
type Pos = { zone: string; row: number; seat: number };

const GUTTER = 12; // le trong khung nhin
const MAX_SCALE = 2;
const DETAIL_SCALE = 0.85; // o ~37px: so 15px hien >= 12.75px
const TAP_ZOOM_BELOW = 0.72; // o nho hon ~32px: cham de phong to thay vi chon

type ViewT = { k: number; tx: number; ty: number };

/** Dung cho trinh tao so do: khi co, vat the chon / keo duoc va tha duoc tu bang mau. */
export type FixtureEdit = {
  selected: string | null;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
  onDrop: (type: FixtureType, x: number, y: number) => void;
};
export const FIXTURE_MIME = "application/x-hall-fixture";

/** Che do to: moi o luoi tro qua khi keo duoc bao qua onCell (toa do o tuyet doi). */
export type PaintMode = {
  onCell: (cx: number, cy: number) => void;
  onEnd?: () => void;
  /** so o trong them ben phai / duoi de ve tiep */
  extra?: number;
};

/** Cac o tren duong thang giua hai o (de keo nhanh khong bi sot o). */
function line(a: { x: number; y: number }, b: { x: number; y: number }) {
  const out: { x: number; y: number }[] = [];
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  for (let i = 1; i <= n; i++) out.push({ x: Math.round(a.x + ((b.x - a.x) * i) / n), y: Math.round(a.y + ((b.y - a.y) * i) / n) });
  return out;
}
export default function SeatGrid({
  layout,
  seat,
  onPick,
  focusOn,
  trapWheel = false,
  edit,
  paint,
  children,
  className = "",
}: {
  layout: HallLayout;
  seat: (p: Pos) => SeatView;
  onPick: (p: Pos) => void;
  /** ghe can phong to toi khi mo lan dau */
  focusOn?: Pos;
  /** chiem cuon chuot thuong (khi toan man hinh); neu khong chi khi so do tran */
  trapWheel?: boolean;
  edit?: FixtureEdit;
  paint?: PaintMode;
  /** ve them tren so do, toa do pixel cua so do */
  children?: ReactNode;
  className?: string;
}) {
  const TOP = 0;
  const seats = seatsOf(layout);
  const { W, H } = hallBounds(layout, paint ? (paint.extra ?? 6) : 0);

  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<ViewT>({ k: 1, tx: 0, ty: 0 });
  const [anim, setAnim] = useState(false);
  const viewRef = useRef(view);
  const apply = useCallback((v: ViewT) => {
    viewRef.current = v;
    setView(v);
  }, []);

  const fitFor = useCallback((sz: { w: number; h: number }) => Math.min((sz.w - GUTTER * 2) / W, (sz.h - 16 - TOP) / H, 1), [W, H, TOP]);
  const clampFor = useCallback(
    (v: ViewT, sz: { w: number; h: number }): ViewT => {
      const k = Math.min(MAX_SCALE, Math.max(fitFor(sz), v.k));
      const sw = W * k;
      const sh = H * k;
      const tx = sw <= sz.w - GUTTER * 2 ? (sz.w - sw) / 2 : Math.min(GUTTER, Math.max(sz.w - GUTTER - sw, v.tx));
      const ty = sh <= sz.h - 16 - TOP ? TOP + (sz.h - TOP - sh) / 2 : Math.min(TOP + 8, Math.max(sz.h - 8 - sh, v.ty));
      return { k, tx, ty };
    },
    [fitFor, W, H, TOP],
  );

  const fitK = size.w ? fitFor(size) : 1;
  const minK = fitK;
  const clamp = useCallback((v: ViewT) => clampFor(v, size), [clampFor, size]);

  const zoomTo = useCallback(
    (k: number, cx: number, cy: number, animate = true) => {
      // giu diem (cx, cy) o giua khung nhin
      setAnim(animate);
      apply(clamp({ k, tx: size.w / 2 - cx * k, ty: size.h / 2 - cy * k }));
    },
    [clamp, apply, size],
  );

  // do kich thuoc; lan dau dat goc nhin ban dau, cac lan sau gioi han lai
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    let started = false;
    const target = focusOn ? seatAt(layout, seatKey(focusOn)) : undefined;
    const ro = new ResizeObserver(([e]) => {
      const sz = { w: e.contentRect.width, h: e.contentRect.height };
      if (!sz.w) return;
      setSize(sz);
      if (!started) {
        started = true;
        if (target && fitFor(sz) < DETAIL_SCALE) {
          const cx = cellPx(target.cx) + CELL / 2;
          const cy = cellPx(target.cy) + CELL / 2;
          apply(clampFor({ k: 1, tx: sz.w / 2 - cx, ty: sz.h / 2 - cy }, sz));
        } else {
          apply(clampFor({ k: fitFor(sz), tx: 0, ty: 0 }, sz));
        }
      } else {
        apply(clampFor(viewRef.current, sz));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
    // chi khoi tao mot lan; props so do co dinh suot vong doi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- cu chi ----
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const lastPointerUp = useRef(0);
  const gesture = useRef<{
    moved: boolean;
    start: ViewT;
    p0: { x: number; y: number };
    d0: number;
    m0: { x: number; y: number };
    downSeat: string | null;
  } | null>(null);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = boxRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  // ---- to o luoi ----
  const stroke = useRef<{ x: number; y: number } | null>(null);
  const cellOf = (p: { x: number; y: number }) => {
    const v = viewRef.current;
    return { x: Math.floor(((p.x - v.tx) / v.k - PAD) / CELL), y: Math.floor(((p.y - v.ty) / v.k - PAD) / CELL) };
  };
  const paintCell = (c: { x: number; y: number }) => {
    if (c.x >= 0 && c.y >= 0) paint?.onCell(c.x, c.y);
  };
  const endStroke = () => {
    if (!stroke.current) return;
    stroke.current = null;
    paint?.onEnd?.();
  };

  const beginGesture = (downSeat: string | null) => {
    const pts = [...pointers.current.values()];
    const [a, b] = pts;
    gesture.current = {
      moved: gesture.current?.moved ?? false,
      start: viewRef.current,
      p0: a,
      d0: b ? Math.hypot(a.x - b.x, a.y - b.y) : 0,
      m0: b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a,
      downSeat,
    };
  };

  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointers.current.set(e.pointerId, local(e));
    if (paint) {
      if (pointers.current.size === 1) {
        const c = cellOf(local(e));
        stroke.current = c;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        paintCell(c);
        gesture.current = null;
        return;
      }
      // ngon thu hai: thoi to, chuyen sang chum de phong to
      endStroke();
    }
    const seatEl = (e.target as HTMLElement).closest<HTMLElement>("[data-seat]");
    if (pointers.current.size === 1) gesture.current = null;
    beginGesture(pointers.current.size === 1 ? (seatEl?.dataset.seat ?? null) : null);
    setAnim(false);
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    if (stroke.current) {
      pointers.current.set(e.pointerId, local(e));
      const c = cellOf(local(e));
      if (c.x !== stroke.current.x || c.y !== stroke.current.y) {
        line(stroke.current, c).forEach(paintCell);
        stroke.current = c;
      }
      return;
    }
    if (!gesture.current) return;
    pointers.current.set(e.pointerId, local(e));
    const g = gesture.current;
    const pts = [...pointers.current.values()];
    if (pts.length >= 2) {
      const [a, b] = pts;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const k = Math.min(MAX_SCALE, Math.max(minK, g.start.k * (d / (g.d0 || d))));
      const cx = (g.m0.x - g.start.tx) / g.start.k;
      const cy = (g.m0.y - g.start.ty) / g.start.k;
      g.moved = true;
      apply(clamp({ k, tx: m.x - cx * k, ty: m.y - cy * k }));
    } else {
      const p = pts[0];
      const dx = p.x - g.p0.x;
      const dy = p.y - g.p0.y;
      if (!g.moved && Math.hypot(dx, dy) < 8) return;
      if (!g.moved) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      g.moved = true;
      apply(clamp({ ...g.start, tx: g.start.tx + dx, ty: g.start.ty + dy }));
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    lastPointerUp.current = e.timeStamp;
    const p = local(e);
    pointers.current.delete(e.pointerId);
    if (stroke.current) {
      endStroke();
      return;
    }
    const g = gesture.current;
    if (pointers.current.size > 0) {
      // nhac mot ngon khi dang chum: tiep tuc keo bang ngon con lai
      beginGesture(null);
      return;
    }
    gesture.current = null;
    if (!g || g.moved || e.type === "pointercancel" || paint) return;
    const v = viewRef.current;
    if (v.k < TAP_ZOOM_BELOW) {
      zoomTo(1, (p.x - v.tx) / v.k, (p.y - v.ty) / v.k);
      return;
    }
    if (!g.downSeat && edit) edit.onSelect(null);
    if (g.downSeat) {
      const [zone, row, s] = g.downSeat.split("-");
      const sv = seat({ zone, row: +row, seat: +s });
      if (!sv.inactive) onPick({ zone, row: +row, seat: +s });
    }
  }

  // cuon: ctrl/⌘ (va chum trackpad) de phong to; cuon thuong chi keo khi so do tran
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const v = viewRef.current;
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const px = e.clientX - r.left;
        const py = e.clientY - r.top;
        const k = Math.min(MAX_SCALE, Math.max(minK, v.k * Math.exp(-e.deltaY * 0.01)));
        const cx = (px - v.tx) / v.k;
        const cy = (py - v.ty) / v.k;
        setAnim(false);
        apply(clamp({ k, tx: px - cx * k, ty: py - cy * k }));
        return;
      }
      const next = clamp({ ...v, tx: v.tx - e.deltaX, ty: v.ty - e.deltaY });
      if (trapWheel || next.tx !== v.tx || next.ty !== v.ty) {
        e.preventDefault();
        setAnim(false);
        apply(next);
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [clamp, apply, minK, trapWheel]);

  // ban phim: dua ghe dang focus vao khung nhin (va du lon de doc)
  function onFocus(e: React.FocusEvent) {
    const key = (e.target as HTMLElement).dataset?.seat;
    if (!key) return;
    const c = seatAt(layout, key);
    if (!c) return;
    const cx = cellPx(c.cx) + CELL / 2;
    const cy = cellPx(c.cy) + CELL / 2;
    const v = viewRef.current;
    const sx = v.tx + cx * v.k;
    const sy = v.ty + cy * v.k;
    const margin = GUTTER + CELL;
    if (v.k < DETAIL_SCALE || sx < margin || sx > size.w - margin || sy < CELL || sy > size.h - CELL) {
      zoomTo(Math.max(v.k, 1), cx, cy);
    }
  }

  // ghe it thay doi; khong render lai moi khung hinh
  const seatLayer = useMemo(
    () =>
      seats.map((c) => {
        const p = { zone: c.zone, row: c.row, seat: c.seat };
        const sv = seat(p);
        return (
          <button
            key={c.key}
            type="button"
            data-seat={c.key}
            aria-label={sv.label}
            aria-disabled={sv.inactive || undefined}
            aria-pressed={sv.pressed}
            onClick={(e) => {
              // cham chuot xu ly o onPointerUp; day chi cho Enter/Space
              if (e.timeStamp - lastPointerUp.current < 600 || sv.inactive) return;
              onPick(p);
            }}
            className="seat-hit absolute"
            style={{ left: cellPx(c.cx), top: cellPx(c.cy), width: CELL, height: CELL }}
          >
            <span className={`seat ${sv.cls}`} style={sv.style}>
              {sv.content ?? <span className="seat-num">{c.seat}</span>}
            </span>
          </button>
        );
      }),
    [seats, seat, onPick],
  );

  // so hang ben trai ghe dau moi hang, neu o do trong
  const rowLabels = useMemo(() => {
    const out: ReactNode[] = [];
    const firsts = new Map<string, (typeof seats)[number]>();
    for (const c of seats) if (c.seat === 1) firsts.set(`${c.zone}-${c.row}`, c);
    for (const [id, c] of firsts) {
      if (seatAtCell(layout, c.cx - 1, c.cy)) continue;
      out.push(
        <span
          key={id}
          aria-hidden
          className="seat-num absolute grid place-items-center font-display font-semibold tabular-nums text-[14px] text-muted pointer-events-none"
          style={{ left: cellPx(c.cx - 1), top: cellPx(c.cy), width: CELL, height: CELL }}
        >
          <span>
            <span className="text-hall">{c.zone}</span>
            {pad2(c.row)}
          </span>
        </span>,
      );
    }
    return out;
  }, [seats, layout]);

  const detailed = view.k >= DETAIL_SCALE;

  const btn = "grid place-items-center w-11 h-11 rounded-full bg-white text-ink text-xl font-semibold shadow-[0_1px_3px_rgb(16_24_40/0.18)] active:scale-95";

  return (
    <div
      ref={boxRef}
      className={`relative overflow-hidden touch-none select-none bg-paper ${className}`}
      data-detail={detailed || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onFocus={onFocus}
      onDragOver={edit ? (e) => e.dataTransfer.types.includes(FIXTURE_MIME) && e.preventDefault() : undefined}
      onDrop={
        edit
          ? (e) => {
              const type = e.dataTransfer.getData(FIXTURE_MIME) as FixtureType;
              if (!type) return;
              e.preventDefault();
              const r = boxRef.current!.getBoundingClientRect();
              const v = viewRef.current;
              edit.onDrop(type, (e.clientX - r.left - v.tx) / v.k, (e.clientY - r.top - v.ty) / v.k);
            }
          : undefined
      }
    >
      <div
        className={`absolute left-0 top-0 origin-top-left ${anim ? "seatgrid-anim" : ""}`}
        style={{ width: W, height: H, transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.k})` }}
      >
        {paint && (
          <div
            aria-hidden
            className="absolute pointer-events-none"
            style={{
              left: PAD,
              top: PAD,
              width: W - PAD,
              height: H - PAD,
              backgroundImage: "linear-gradient(to right, #dfe2e8 1px, transparent 1px), linear-gradient(to bottom, #dfe2e8 1px, transparent 1px)",
              backgroundSize: `${CELL}px ${CELL}px`,
            }}
          />
        )}
        {children}
        {rowLabels}
        {seatLayer}
        {(layout.fixtures ?? []).map((f) => (
          <FixtureBox
            key={f.id}
            f={f}
            k={view.k}
            edit={edit}
          />
        ))}
      </div>

      {/* ten khu giu co chu co dinh o moi muc phong to */}
      {layout.sections.map((sec) => (
        <span
          key={sec.id}
          aria-hidden
          className={`pointer-events-none absolute -translate-y-full pb-1 ${view.k < 0.5 ? "text-[14px]" : "text-[16px]"} font-bold text-ink leading-none whitespace-nowrap ${anim ? "seatgrid-anim-label" : ""}`}
          style={{ left: view.tx + (cellPx(sec.x) + 6) * view.k, top: view.ty + cellPx(sec.y) * view.k }}
        >
          Khu {sec.name}
        </span>
      ))}

      <div className="absolute right-4 bottom-6 flex flex-col gap-2" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Phóng to" className={btn} onClick={() => zoomTo(viewRef.current.k * 1.4, (size.w / 2 - view.tx) / view.k, (size.h / 2 - view.ty) / view.k)}>
          +
        </button>
        <button type="button" aria-label="Thu nhỏ" className={btn} onClick={() => zoomTo(viewRef.current.k / 1.4, (size.w / 2 - view.tx) / view.k, (size.h / 2 - view.ty) / view.k)}>
          −
        </button>
        <button type="button" aria-label="Xem toàn bộ hội trường" className={`${btn} text-[13px] font-bold`} onClick={() => zoomTo(fitK, W / 2, H / 2)}>
          Tất cả
        </button>
      </div>
    </div>
  );
}

const FIX_STYLE: Record<FixtureType, string> = {
  stage: "bg-white text-body rounded-[28px] font-semibold shadow-[0_1px_3px_rgb(16_24_40/0.12),inset_0_0_0_1.5px_#d5d9e0]",
  wall: "bg-[#4b5263] rounded-[3px]",
  exit: "bg-[#138a5b] text-white rounded-[8px] font-bold",
  toilet: "bg-white text-ink rounded-[10px] shadow-[inset_0_0_0_2px_#9aa3b2] font-bold",
  door: "bg-hall-soft text-hall rounded-[6px] shadow-[inset_0_0_0_2px_var(--color-hall)] font-semibold",
  desk: "bg-[#eef0f3] text-body rounded-[10px] shadow-[inset_0_0_0_2px_#c3c8d1] font-semibold",
};

/** Vat the tren so do. O che do sua co the chon va keo (bat theo 1/4 ghe). */
function FixtureBox({ f, k, edit }: { f: Fixture; k: number; edit?: FixtureEdit }) {
  const [drag, setDrag] = useState<{ x0: number; y0: number; dx: number; dy: number; moved: boolean } | null>(null);
  // ban sao cho handler: su kien con tro co the nhanh hon React render
  const live = useRef<typeof drag>(null);
  const put = (d: typeof drag) => {
    live.current = d;
    setDrag(d);
  };
  const sel = edit?.selected === f.id;
  const kind = FIXTURE_KINDS[f.type];
  const vertical = f.h > f.w;
  const text = f.type === "wall" ? "" : f.type === "exit" ? "EXIT" : f.type === "toilet" ? "WC" : (f.label ?? kind.label);
  const x = f.x + (drag?.dx ?? 0);
  const y = f.y + (drag?.dy ?? 0);
  return (
    <div
      role={edit ? "button" : "img"}
      tabIndex={edit ? 0 : undefined}
      aria-label={`${f.label ?? kind.label}${edit ? ", kéo để di chuyển" : ""}`}
      aria-pressed={edit ? sel : undefined}
      className={`absolute grid place-items-center overflow-hidden leading-none text-center ${FIX_STYLE[f.type]} ${
        edit ? `cursor-move ${sel ? "outline-3 outline-offset-2 outline-hall-bright" : "hover:outline-2 hover:outline-offset-2 hover:outline-hall-bright/50"}` : "pointer-events-none"
      } ${drag?.moved ? "opacity-80 shadow-xl" : ""}`}
      style={{ left: x, top: y, width: f.w, height: f.h, fontSize: f.type === "stage" ? 17 : f.type === "exit" || f.type === "toilet" ? 15 : 13 }}
      onPointerDown={
        edit
          ? (e) => {
              e.stopPropagation(); // khong keo so do
              try {
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              } catch {
                // con tro da roi; van keo duoc khi con nam tren vat the
              }
              put({ x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, moved: false });
            }
          : undefined
      }
      onPointerMove={
        edit
          ? (e) => {
              const d = live.current;
              if (!d) return;
              const dx = (e.clientX - d.x0) / k;
              const dy = (e.clientY - d.y0) / k;
              put({ ...d, dx, dy, moved: d.moved || Math.hypot(dx * k, dy * k) > 4 });
            }
          : undefined
      }
      onPointerUp={
        edit
          ? () => {
              const d = live.current;
              if (!d) return;
              if (d.moved) edit.onMove(f.id, snap(f.x + d.dx), snap(f.y + d.dy));
              edit.onSelect(f.id);
              put(null);
            }
          : undefined
      }
      onPointerCancel={() => put(null)}
      onKeyDown={
        edit
          ? (e) => {
              // phim mui ten dich vat the dang chon
              const step = e.shiftKey ? 44 : 11;
              const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
              if (d) {
                e.preventDefault();
                edit.onMove(f.id, f.x + d[0], f.y + d[1]);
              } else if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                edit.onSelect(f.id);
              }
            }
          : undefined
      }
    >
      {text && <span className={vertical ? "[writing-mode:vertical-rl]" : ""}>{text}</span>}
    </div>
  );
}
