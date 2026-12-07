"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DemoState, Fixture, FixtureType, Section } from "@/lib/types";
import { hasSeat, seatKey } from "@/lib/types";
import { addFixture, removeFixture, saveSections, updateFixture } from "@/lib/store";
import { CELL, FIXTURE_KINDS, cellPx, hallBounds, newFixture, nextSectionName, rowsOf, seatAtCell, newId } from "@/lib/hall";
import { addBlocks, addSeat, buildRows, parseCounts, removeSeat, seatCount, type Align } from "@/lib/sections";
import SeatGrid, { FIXTURE_MIME, type FixtureEdit, type PaintMode, type SeatView } from "@/components/SeatGrid";
import { XIcon } from "@/components/Icons";

const ORDER: FixtureType[] = ["stage", "exit", "door", "toilet", "wall", "desk"];
const SWATCH: Record<FixtureType, string> = {
  stage: "bg-white shadow-[inset_0_0_0_2px_#c3c8d1] w-10 h-4 rounded-full",
  wall: "bg-[#4b5263] w-10 h-2 rounded-[2px]",
  exit: "bg-[#138a5b] text-white w-10 h-6 rounded-md text-[10px] font-bold",
  toilet: "bg-white shadow-[inset_0_0_0_2px_#9aa3b2] w-9 h-7 rounded-md text-[11px] font-bold",
  door: "bg-hall-soft shadow-[inset_0_0_0_2px_var(--color-hall)] w-10 h-4 rounded",
  desk: "bg-[#eef0f3] shadow-[inset_0_0_0_2px_#c3c8d1] w-10 h-6 rounded-md",
};

type Tool = "seat" | "erase" | "move";
type Draft = { sections: Section[]; moves: Record<string, { dx: number; dy: number }> };
const NAME = /^[A-Z0-9]{1,4}$/;

/**
 * Trinh tao so do. Ghe ve truc tiep tren luoi:
 * - "To ghe": keo qua cac o de them ghe vao khu dang chon (chua chon khu thi tao khu moi).
 * - "Xoa ghe": keo qua ghe de bo.
 * - "Keo xem": di chuyen so do, cham ghe de chon khu, keo vat the (san khau, cua...).
 * Thay doi ghe nam trong ban nhap cho toi khi bam Luu; vat the luu ngay.
 */
export default function LayoutCreator({ s }: { s: DemoState }) {
  const eid = s.event.id;
  const [tool, setTool] = useState<Tool>("seat");
  const [draft, setDraftState] = useState<Draft | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const [undo, setUndo] = useState<Draft[]>([]);
  const [secSel, setSecSelState] = useState<string | null>(null);
  const secSelRef = useRef<string | null>(null);
  const [fixSel, setFixSel] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const stroking = useRef(false);

  const base: Draft = useMemo(() => ({ sections: s.layout.sections, moves: {} }), [s.layout.sections]);
  const cur = draft ?? base;
  const layout = useMemo(() => ({ ...s.layout, sections: cur.sections }), [s.layout, cur.sections]);
  const fixtures = s.layout.fixtures ?? [];
  const { W, H } = hallBounds(layout);

  // ref de cac o trong cung mot net to thay ngay thay doi cua o truoc
  const setDraft = (d: Draft | null) => {
    draftRef.current = d;
    setDraftState(d);
  };
  const setSecSel = (id: string | null) => {
    secSelRef.current = id;
    setSecSelState(id);
    if (id) setFixSel(null);
  };
  const change = (fn: (d: Draft) => Draft, snapshot = true) => {
    const now = draftRef.current ?? base;
    if (snapshot) setUndo((u) => [...u.slice(-49), now]);
    setDraft(fn(now));
    setMsg(null);
  };

  const dirty = draft !== null;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const paint: PaintMode | undefined =
    tool === "move"
      ? undefined
      : {
          extra: 6,
          onCell: (cx, cy) => {
            const snap = !stroking.current;
            stroking.current = true;
            const d = draftRef.current ?? base;
            const at = seatAtCell({ sections: d.sections }, cx, cy);
            if (tool === "erase") {
              if (!at) return;
              const id = at.section.id;
              change((x) => {
                const next = removeSeat(x.sections.find((v) => v.id === id)!, cx, cy);
                if (!next && secSelRef.current === id) setSecSel(null);
                return { ...x, sections: next ? x.sections.map((v) => (v.id === id ? next : v)) : x.sections.filter((v) => v.id !== id) };
              }, snap);
              return;
            }
            if (at) {
              if (snap) setSecSel(at.section.id); // bat dau net to tren ghe co san: to tiep cho khu do
              return;
            }
            const selId = secSelRef.current && d.sections.some((v) => v.id === secSelRef.current) ? secSelRef.current : null;
            if (!selId) {
              const sec: Section = { id: newId("sec"), name: nextSectionName(d.sections), x: cx, y: cy, rows: ["#"] };
              change((x) => ({ ...x, sections: [...x.sections, sec] }), snap);
              setSecSel(sec.id);
              return;
            }
            change((x) => ({ ...x, sections: x.sections.map((v) => (v.id === selId ? addSeat(v, cx, cy) : v)) }), snap);
          },
          onEnd: () => {
            stroking.current = false;
          },
        };

  const occupied = useMemo(() => new Set(s.students.filter(hasSeat).map(seatKey)), [s.students]);
  const selSection = cur.sections.find((v) => v.id === secSel) ?? null;
  const seat = useCallback(
    (p: { zone: string; row: number; seat: number }): SeatView => {
      const k = seatKey(p);
      const t = s.seatTypes?.[k];
      const mine = selSection?.name === p.zone;
      const label = `Khu ${p.zone}, hàng ${p.row}, ghế ${p.seat}`;
      if (occupied.has(k)) return { cls: `seat-missing${mine ? " seat-picked" : ""}`, label: `${label}: đã có sinh viên` };
      if (t === "blocked") return { cls: "seat-blocked", label: `${label}: khóa` };
      if (t === "vip") return { cls: "seat-vip", label: `${label}: khách mời` };
      return { cls: mine ? "seat-free" : "seat-empty", label };
    },
    [occupied, s.seatTypes, selSection?.name],
  );
  const onPick = useCallback(
    (p: { zone: string }) => {
      if (tool !== "move") return;
      const sec = (draftRef.current ?? base).sections.find((v) => v.name === p.zone);
      setSecSel(sec && sec.id !== secSelRef.current ? sec.id : null);
    },
    [tool, base],
  );

  const addFix = useCallback(
    (type: FixtureType, cx: number, cy: number) => {
      const f = newFixture(type, cx, cy);
      addFixture(eid, f);
      setFixSel(f.id);
      setSecSel(null);
    },
    [eid],
  );
  const edit: FixtureEdit = {
    selected: fixSel,
    onSelect: (id) => {
      setFixSel(id);
      if (id) setSecSel(null);
    },
    onMove: (id, x, y) => updateFixture(eid, id, { x: Math.max(-40, Math.min(W, x)), y: Math.max(-40, Math.min(H, y)) }),
    onDrop: addFix,
  };

  // ten khu sai hoac trung thi chua cho luu
  const nameError = useMemo(() => {
    const seen = new Set<string>();
    for (const v of cur.sections) {
      if (!NAME.test(v.name)) return `Tên khu "${v.name}" phải là 1–4 chữ cái hoặc số, không dấu.`;
      if (seen.has(v.name)) return `Hai khu cùng tên ${v.name}.`;
      seen.add(v.name);
    }
    return cur.sections.length ? null : "Hội trường cần ít nhất một khu ghế.";
  }, [cur.sections]);

  async function save() {
    if (!draft || nameError) return;
    setBusy(true);
    try {
      const r = await saveSections(eid, draft.sections, draft.moves);
      if (r.error) setMsg({ ok: false, text: r.error });
      else {
        setDraft(null);
        setUndo([]);
        setMsg({
          ok: true,
          text: `Đã lưu sơ đồ.${r.renumbered ? ` ${r.renumbered} sinh viên giữ nguyên chỗ ngồi nhưng đổi số ghế, xem trong Nhật ký.` : ""}`,
        });
      }
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const fixSelected = fixtures.find((f) => f.id === fixSel) ?? null;
  const totalSeats = cur.sections.reduce((n, v) => n + seatCount(v), 0);

  return (
    <div className="grid xl:grid-cols-[14rem_minmax(0,1fr)_22rem] lg:grid-cols-[14rem_minmax(0,1fr)] gap-6">
      <aside className="space-y-4 h-fit" aria-label="Công cụ">
        <section className="card p-4">
          <h2 className="font-semibold px-1">Vẽ ghế</h2>
          <div className="mt-3 grid grid-cols-3 lg:grid-cols-1 gap-2" role="radiogroup" aria-label="Công cụ vẽ">
            {(
              [
                ["seat", "Tô ghế", "Kéo qua các ô để thêm ghế"],
                ["erase", "Xóa ghế", "Kéo qua ghế để bỏ"],
                ["move", "Kéo xem", "Di chuyển, chọn khu, kéo vật thể"],
              ] as const
            ).map(([id, label, hint]) => (
              <button
                key={id}
                role="radio"
                aria-checked={tool === id}
                onClick={() => setTool(id)}
                className={`rounded-[14px] px-3 py-2.5 text-left border-2 ${tool === id ? "border-hall bg-hall-soft" : "border-transparent bg-paper hover:bg-[#e9ebef]"}`}
              >
                <span className={`block font-semibold text-[15px] ${tool === id ? "text-hall" : ""}`}>{label}</span>
                <span className="hidden lg:block text-[13px] text-muted">{hint}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <button
              disabled={!undo.length}
              onClick={() => {
                const prev = undo[undo.length - 1];
                setUndo((u) => u.slice(0, -1));
                setDraft(undo.length === 1 && prev === base ? null : prev);
              }}
              className="btn-soft flex-1 py-2 text-sm disabled:opacity-40"
            >
              ↶ Hoàn tác
            </button>
          </div>
        </section>

        <section className="card p-4">
          <h2 className="font-semibold px-1">Thành phần</h2>
          <p className="mt-1 px-1 text-sm text-muted">Kéo thả vào sơ đồ, hoặc bấm để thêm vào giữa.</p>
          <ul className="mt-3 grid grid-cols-2 lg:grid-cols-1 gap-2">
            {ORDER.map((t) => (
              <li key={t}>
                <button
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(FIXTURE_MIME, t);
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => addFix(t, W / 2, H / 2)}
                  className="w-full flex items-center gap-3 rounded-[14px] bg-paper hover:bg-hall-soft px-3 py-2.5 text-left cursor-grab active:cursor-grabbing"
                >
                  <span className="w-10 grid place-items-center shrink-0">
                    <span className={`grid place-items-center ${SWATCH[t]}`}>{t === "exit" ? "EXIT" : t === "toilet" ? "WC" : ""}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-[15px]">{FIXTURE_KINDS[t].label}</span>
                    <span className="block text-[13px] text-muted truncate">{FIXTURE_KINDS[t].hint}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </aside>

      <section className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-line text-sm text-body flex flex-wrap items-center gap-x-4 gap-y-2">
          <span>
            {tool === "seat"
              ? selSection
                ? `Đang tô cho khu ${selSection.name}. Bấm “Bỏ chọn khu” để vẽ khu mới.`
                : "Kéo qua các ô trống để vẽ khu mới."
              : tool === "erase"
                ? "Kéo qua ghế để xóa."
                : "Chạm một ghế để chọn khu. Kéo sân khấu, cửa… để di chuyển."}
          </span>
          <span className="text-muted tabular-nums ml-auto">
            {cur.sections.length} khu · {totalSeats} ghế
          </span>
        </div>
        <SeatGrid layout={layout} seat={seat} onPick={onPick} edit={edit} paint={paint} className="h-[min(44rem,calc(100dvh-15rem))] min-h-96">
          {selSection && (
            <div
              aria-hidden
              className="absolute rounded-[10px] pointer-events-none shadow-[0_0_0_2px_var(--color-hall-bright)] bg-hall-bright/5"
              style={{ left: cellPx(selSection.x) - 3, top: cellPx(selSection.y) - 3, width: selSection.rows[0].length * CELL + 6, height: selSection.rows.length * CELL + 6 }}
            />
          )}
        </SeatGrid>
        {(dirty || msg) && (
          <div className={`flex flex-wrap items-center gap-3 px-5 py-3 border-t border-line ${dirty ? "bg-[#fff8e6]" : ""}`} aria-live="polite">
            {dirty ? (
              <>
                <p className="text-[15px] text-ink flex-1 min-w-48">
                  Sơ đồ ghế có thay đổi chưa lưu.
                  {nameError && <span className="block text-sm text-bad">{nameError}</span>}
                </p>
                <button
                  onClick={() => {
                    setDraft(null);
                    setUndo([]);
                    setSecSel(null);
                  }}
                  className="btn-soft px-4 py-2 text-[15px]"
                >
                  Bỏ thay đổi
                </button>
                <button disabled={busy || !!nameError} onClick={save} className="btn-primary px-5 py-2 text-[15px]">
                  {busy ? "Đang lưu" : "Lưu sơ đồ"}
                </button>
              </>
            ) : null}
            {msg && <p role="status" className={`w-full text-sm rounded-xl px-3 py-2 ${msg.ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>{msg.text}</p>}
          </div>
        )}
      </section>

      <div className="space-y-6 lg:col-span-2 xl:col-span-1">
        {fixSelected ? (
          <FixturePanel eid={eid} f={fixSelected} onClose={() => setFixSel(null)} />
        ) : selSection ? (
          <SectionPanel
            sec={selSection}
            occupied={occupied}
            onChange={(patch) => change((d) => ({ ...d, sections: d.sections.map((v) => (v.id === selSection.id ? { ...v, ...patch } : v)) }))}
            onMove={(dx, dy) =>
              change((d) => {
                const v = d.sections.find((x) => x.id === selSection.id)!;
                if (v.x + dx < 0 || v.y + dy < 0) return d;
                const m = d.moves[v.id] ?? { dx: 0, dy: 0 };
                return {
                  sections: d.sections.map((x) => (x.id === v.id ? { ...x, x: x.x + dx, y: x.y + dy } : x)),
                  moves: { ...d.moves, [v.id]: { dx: m.dx + dx, dy: m.dy + dy } },
                };
              })
            }
            onDelete={() => {
              change((d) => ({ ...d, sections: d.sections.filter((v) => v.id !== selSection.id) }));
              setSecSel(null);
            }}
            onClose={() => setSecSel(null)}
          />
        ) : (
          <QuickAdd
            onAdd={(count, rows) => {
              change((d) => ({ ...d, sections: addBlocks(d.sections, count, rows) }));
              setTool("move");
            }}
          />
        )}
        <SectionList sections={cur.sections} selected={secSel} onSelect={setSecSel} />
      </div>
    </div>
  );
}

/** Them nhanh mot hoac nhieu khu giong nhau: so hang, so ghe moi hang (vd "10" hoac "6,7,8"). */
function QuickAdd({ onAdd }: { onAdd: (count: number, rows: string[]) => void }) {
  const [count, setCount] = useState(1);
  const [rows, setRows] = useState(4);
  const [per, setPer] = useState("10");
  const [align, setAlign] = useState<Align>("center");
  const counts = parseCounts(per, rows);
  const total = counts ? counts.reduce((a, b) => a + b, 0) * count : 0;
  const num = (label: string, v: number, set: (n: number) => void, min: number, max: number) => (
    <label className="block">
      <span className="text-sm font-medium text-body">{label}</span>
      <input type="number" min={min} max={max} value={v} onChange={(e) => set(Math.max(min, Math.min(max, Number(e.target.value) || min)))} className="field mt-1.5 !text-base !py-2.5 tnum" />
    </label>
  );
  return (
    <section className="card p-6">
      <h2 className="font-semibold text-lg">Thêm khu nhanh</h2>
      <p className="mt-1 text-sm text-muted">Hoặc chọn “Tô ghế” rồi vẽ thẳng trên sơ đồ.</p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {num("Số khu giống nhau", count, setCount, 1, 12)}
        {num("Số hàng", rows, setRows, 1, 60)}
      </div>
      <label className="block mt-3">
        <span className="text-sm font-medium text-body">Ghế mỗi hàng</span>
        <input value={per} onChange={(e) => setPer(e.target.value)} inputMode="numeric" className="field mt-1.5 !text-base !py-2.5 tnum" placeholder="10 hoặc 6,7,8,9" />
        <span className="mt-1 block text-[13px] text-muted">Hàng dài ngắn khác nhau: ghi lần lượt, ví dụ 6,7,8,9. Số cuối lặp cho các hàng còn lại.</span>
      </label>
      <div className="mt-3">
        <p className="text-sm font-medium text-body">Căn hàng</p>
        <div className="mt-1.5 grid grid-cols-3 gap-2">
          {(
            [
              ["left", "Trái"],
              ["center", "Giữa"],
              ["right", "Phải"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} onClick={() => setAlign(id)} aria-pressed={align === id} className={`rounded-full py-2 text-sm font-semibold ${align === id ? "bg-night text-white" : "bg-paper"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {counts && <Preview rows={buildRows(counts, align)} />}
      <button disabled={!counts} onClick={() => counts && onAdd(count, buildRows(counts, align))} className="btn-primary w-full mt-4 py-3">
        {counts ? `Thêm ${count > 1 ? `${count} khu, ` : ""}${total} ghế` : "Số ghế không hợp lệ"}
      </button>
    </section>
  );
}

function Preview({ rows }: { rows: string[] }) {
  const shown = rows.slice(0, 12);
  return (
    <div aria-hidden className="mt-3 rounded-xl bg-paper p-3 grid gap-[3px] justify-center" style={{ gridTemplateColumns: `repeat(${rows[0].length}, minmax(0, 10px))` }}>
      {shown.flatMap((l, r) => [...l].map((ch, c) => <span key={`${r}-${c}`} className={`block aspect-square rounded-[3px] ${ch === "#" ? "bg-hall/60" : ""}`} />))}
      {rows.length > shown.length && <span className="col-span-full text-center text-xs text-muted">… {rows.length - shown.length} hàng nữa</span>}
    </div>
  );
}

function SectionPanel({
  sec,
  occupied,
  onChange,
  onMove,
  onDelete,
  onClose,
}: {
  sec: Section;
  occupied: Set<string>;
  onChange: (patch: Partial<Section>) => void;
  onMove: (dx: number, dy: number) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const people = [...occupied].filter((k) => k.startsWith(`${sec.name}-`)).length;
  const arrow = "grid place-items-center w-11 h-11 rounded-full bg-paper hover:bg-[#e3e6eb] text-lg font-semibold";
  return (
    <section className="card p-6 space-y-4" aria-label={`Khu ${sec.name}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Đang chọn</p>
          <p className="font-display font-semibold text-2xl">Khu {sec.name}</p>
          <p className="text-sm text-body tabular-nums">
            {seatCount(sec)} ghế · hàng {sec.firstRow ?? 1}–{rowsOf(sec)}
            {people ? ` · ${people} sinh viên` : ""}
          </p>
        </div>
        <button onClick={onClose} className="text-sm font-semibold text-body rounded-full px-3 py-1.5 bg-paper">Bỏ chọn khu</button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium text-body">Tên khu</span>
          <input
            value={sec.name}
            maxLength={4}
            onChange={(e) => onChange({ name: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })}
            className="field mt-1.5 !text-base !py-2.5 uppercase"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-body">Số hàng đầu tiên</span>
          <input
            type="number"
            min={1}
            max={98}
            value={sec.firstRow ?? 1}
            onChange={(e) => {
              const n = Math.max(1, Math.min(98, Number(e.target.value) || 1));
              onChange({ firstRow: n === 1 ? undefined : n });
            }}
            className="field mt-1.5 !text-base !py-2.5 tnum"
          />
        </label>
      </div>
      <p className="text-[13px] text-muted -mt-2">Ví dụ khu bên hông bắt đầu từ hàng 5 để ngang với khu giữa.</p>
      <div>
        <p className="text-sm font-medium text-body">Di chuyển khu</p>
        <div className="mt-2 grid grid-cols-3 gap-2 w-fit">
          <span />
          <button aria-label="Lên một ô" className={arrow} onClick={() => onMove(0, -1)}>↑</button>
          <span />
          <button aria-label="Sang trái một ô" className={arrow} onClick={() => onMove(-1, 0)}>←</button>
          <button aria-label="Xuống một ô" className={arrow} onClick={() => onMove(0, 1)}>↓</button>
          <button aria-label="Sang phải một ô" className={arrow} onClick={() => onMove(1, 0)}>→</button>
        </div>
      </div>
      <button onClick={onDelete} className="w-full rounded-full py-2.5 text-[15px] font-semibold bg-bad-soft text-bad inline-flex items-center justify-center gap-1.5">
        <XIcon className="w-4 h-4" /> Xóa khu {sec.name}
      </button>
      {people > 0 && <p className="text-[13px] text-muted -mt-2">Khu đang có sinh viên: khi lưu, hệ thống không cho xóa ghế đang có người.</p>}
    </section>
  );
}

function SectionList({ sections, selected, onSelect }: { sections: Section[]; selected: string | null; onSelect: (id: string | null) => void }) {
  if (!sections.length) return null;
  return (
    <section className="card p-6">
      <h2 className="font-semibold text-lg">Các khu</h2>
      <ul className="mt-2 grid grid-cols-2 gap-1.5">
        {sections.map((v) => (
          <li key={v.id}>
            <button
              onClick={() => onSelect(v.id === selected ? null : v.id)}
              aria-pressed={v.id === selected}
              className={`w-full rounded-xl px-3 py-2 text-left text-[15px] ${v.id === selected ? "bg-hall-soft text-hall font-semibold" : "hover:bg-paper"}`}
            >
              Khu {v.name} <span className="text-muted tabular-nums text-sm">· {seatCount(v)} ghế</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FixturePanel({ eid, f, onClose }: { eid: string; f: Fixture; onClose: () => void }) {
  return (
    <aside className="card p-6 space-y-4" aria-label="Thuộc tính vật thể" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Đang chọn</p>
          <p className="font-display font-semibold text-xl">{FIXTURE_KINDS[f.type].label}</p>
        </div>
        <button onClick={onClose} className="text-sm font-semibold text-body rounded-full px-3 py-1.5 bg-paper">Bỏ chọn</button>
      </div>
      {f.type !== "wall" && (
        <label className="block">
          <span className="text-sm font-medium text-body">Tên hiển thị</span>
          <input
            value={f.label ?? ""}
            placeholder={FIXTURE_KINDS[f.type].label}
            onChange={(e) => updateFixture(eid, f.id, { label: e.target.value || undefined })}
            className="field mt-1.5 !text-base !py-2.5"
          />
        </label>
      )}
      <label className="block">
        <span className="text-sm font-medium text-body">Chiều dài · {Math.round((Math.max(f.w, f.h) / CELL) * 10) / 10} ghế</span>
        <input
          type="range"
          min={22}
          max={f.type === "wall" || f.type === "stage" ? 1760 : 264}
          step={11}
          value={Math.max(f.w, f.h)}
          onChange={(e) => {
            const v = Number(e.target.value);
            updateFixture(eid, f.id, f.h > f.w ? { h: v } : { w: v });
          }}
          className="mt-2 w-full accent-[var(--color-hall)]"
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => updateFixture(eid, f.id, { w: f.h, h: f.w })} className="btn-soft py-2.5 text-[15px]">
          ↻ Xoay 90°
        </button>
        <button
          onClick={() => {
            removeFixture(eid, f.id);
            onClose();
          }}
          className="rounded-full py-2.5 text-[15px] font-semibold bg-bad-soft text-bad inline-flex items-center justify-center gap-1.5"
        >
          <XIcon className="w-4 h-4" /> Xóa
        </button>
      </div>
      <p className="text-sm text-muted">Kéo trên sơ đồ (công cụ “Kéo xem”) hoặc dùng phím mũi tên để di chuyển.</p>
    </aside>
  );
}
