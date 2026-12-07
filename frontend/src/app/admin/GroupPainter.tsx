"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import type { DemoState, SeatGroup } from "@/lib/types";
import { hasSeat, seatKey } from "@/lib/types";
import { autoAssign, paintSeatGroups, saveGroups, setSeatMode } from "@/lib/store";
import { GROUP_COLORS, groupOf, newId, seatAtCell, seatsOf } from "@/lib/hall";
import { normalizeName } from "@/lib/text";
import SeatGrid, { type PaintMode, type SeatView } from "@/components/SeatGrid";
import { XIcon } from "@/components/Icons";

type Brush = string | null; // id nhom, null = bo to

/**
 * Phan khu theo khoa: chon mot nhom (khoa) roi keo tren so do de to ghe danh cho nhom do.
 * Ghe chua to thi ai cung chon duoc khi bat che do sinh vien tu chon ghe.
 * Ben canh moi nhom la so ghe da to so voi so sinh vien cua nhom trong danh sach.
 */
export default function GroupPainter({ s }: { s: DemoState }) {
  const eid = s.event.id;
  const [brush, setBrush] = useState<Brush>(s.groups[0]?.id ?? null);
  const [pan, setPan] = useState(false);
  // mau chua co nhom: net to dau tien se tao nhom moi mang mau nay
  const [newColor, setNewColor] = useState<string | null>(null);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const pendingRef = useRef<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const color = useMemo(() => new Map(s.groups.map((g) => [g.id, g])), [s.groups]);
  const occupied = useMemo(() => new Set(s.students.filter(hasSeat).map(seatKey)), [s.students]);

  // thong ke tung nhom: ghe da to, sinh vien thuoc nhom, sinh vien chua co ghe
  const stats = useMemo(() => {
    const m = new Map(s.groups.map((g) => [g.id, { seats: 0, freeSeats: 0, students: 0, unseated: 0 }]));
    for (const c of seatsOf(s.layout)) {
      const st = m.get(s.seatGroups[c.key]);
      if (!st) continue;
      st.seats++;
      if (!occupied.has(c.key)) st.freeSeats++;
    }
    let none = 0;
    for (const x of s.students) {
      const g = groupOf(s, x);
      if (!g) {
        none++;
        continue;
      }
      const st = m.get(g.id)!;
      st.students++;
      if (!hasSeat(x)) st.unseated++;
    }
    return { m, none };
  }, [s, occupied]);

  // lop / khoa trong danh sach chua co nhom
  const missingUnits = useMemo(() => {
    const have = new Set(s.groups.map((g) => normalizeName(g.name)));
    const out = new Map<string, number>();
    for (const x of s.students) if (x.unit && !have.has(normalizeName(x.unit))) out.set(x.unit, (out.get(x.unit) ?? 0) + 1);
    return [...out].sort((a, b) => b[1] - a[1]);
  }, [s.groups, s.students]);

  const paint: PaintMode | undefined = pan
    ? undefined
    : {
        extra: 0,
        onCell: (cx, cy) => {
          const c = seatAtCell(s.layout, cx, cy);
          if (!c || pendingRef.current.has(c.key)) return;
          pendingRef.current = new Set(pendingRef.current).add(c.key);
          setPending(pendingRef.current);
        },
        onEnd: async () => {
          const keys = [...pendingRef.current];
          if (!keys.length) return;
          try {
            let gid = brush;
            if (newColor) {
              // chuyen sang nhom moi ngay de net to tiep theo khong tao them nhom trung mau
              const g = { id: newId("grp"), name: freeName(s.groups), color: newColor };
              gid = g.id;
              setBrush(g.id);
              setNewColor(null);
              await saveGroups(eid, [...s.groups, g]);
            }
            const r = await paintSeatGroups(eid, keys, gid);
            if (r.error) setMsg({ ok: false, text: r.error });
          } catch (e) {
            setMsg({ ok: false, text: (e as Error).message });
          } finally {
            pendingRef.current = new Set();
            setPending(pendingRef.current);
          }
        },
      };

  const seat = useCallback(
    (p: { zone: string; row: number; seat: number }): SeatView => {
      const k = seatKey(p);
      const gid = pending.has(k) ? brush : s.seatGroups[k];
      const g = pending.has(k) && newColor ? { name: "nhóm mới", color: newColor } : gid ? color.get(gid) : undefined;
      const who = occupied.has(k);
      const t = s.seatTypes?.[k];
      const label = `Khu ${p.zone}, hàng ${p.row}, ghế ${p.seat}${g ? `: ${g.name}` : ": chưa tô"}${who ? ", đã có sinh viên" : ""}`;
      if (g)
        return {
          cls: "seat-paint",
          label,
          style: { background: g.color, opacity: who ? 0.55 : 1 },
          content: t === "vip" ? <span className="text-[60%]">★</span> : t === "blocked" ? <XIcon className="w-[45%] h-[45%]" /> : undefined,
        };
      if (t === "blocked") return { cls: "seat-blocked", label, content: <XIcon className="w-[45%] h-[45%]" /> };
      if (t === "vip") return { cls: "seat-vip", label, content: <span className="text-[60%]">★</span> };
      return { cls: who ? "seat-missing" : "seat-empty", label };
    },
    [pending, brush, newColor, s.seatGroups, s.seatTypes, color, occupied],
  );
  const noop = useCallback(() => {}, []);

  async function update(groups: SeatGroup[]) {
    try {
      await saveGroups(eid, groups);
      setMsg(null);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }
  const nextColor = (i: number) => GROUP_COLORS[i % GROUP_COLORS.length];

  async function runAuto() {
    setBusy(true);
    try {
      const r = await autoAssign(eid);
      setMsg({
        ok: r.short.length === 0,
        text:
          `Đã xếp ${r.assigned} sinh viên.` +
          (r.short.length ? ` Còn thiếu ghế: ${r.short.map((x) => `${x.name} ${x.missing}`).join(", ")}. Tô thêm ghế rồi bấm lại.` : ""),
      });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  // chon mau tren bang mau: mau da co nhom thi to cho nhom do
  const pickColor = (c: string) => {
    const g = s.groups.find((x) => x.color.toLowerCase() === c.toLowerCase());
    setBrush(g ? g.id : null);
    setNewColor(g ? null : c);
    setPan(false);
  };
  const pickGroup = (id: string | null) => {
    setBrush(id);
    setNewColor(null);
    setPan(false);
  };
  const brushColor = newColor ?? (brush ? color.get(brush)?.color : undefined);

  const choose = s.event.seatMode === "choose";
  const unseatedInGroups = [...stats.m.values()].reduce((n, x) => n + x.unseated, 0);

  return (
    <div className="grid xl:grid-cols-[minmax(0,1fr)_24rem] gap-6">
      <section className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-line flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Bảng màu">
          {GROUP_COLORS.map((c) => {
            const g = s.groups.find((x) => x.color.toLowerCase() === c);
            const on = !pan && brushColor?.toLowerCase() === c;
            return (
              <button
                key={c}
                role="radio"
                aria-checked={on}
                aria-label={g ? `Màu của ${g.name}` : "Màu chưa dùng, tô để tạo nhóm mới"}
                title={g?.name ?? "Màu mới"}
                onClick={() => pickColor(c)}
                className={`w-9 h-9 rounded-full grid place-items-center ${on ? "ring-[3px] ring-offset-2 ring-ink" : ""}`}
                style={{ background: c }}
              >
                {g && <span className="w-2 h-2 rounded-full bg-white/90" aria-hidden />}
              </button>
            );
          })}
          <label
            className={`relative w-9 h-9 rounded-full cursor-pointer grid place-items-center bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)] ${
              !pan && brushColor && !GROUP_COLORS.includes(brushColor.toLowerCase()) ? "ring-[3px] ring-offset-2 ring-ink" : ""
            }`}
            title="Chọn màu khác"
          >
            <span className="sr-only">Chọn màu khác</span>
            <input type="color" value={brushColor ?? "#2f6fdf"} onChange={(e) => pickColor(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" />
          </label>
          <button
            role="radio"
            aria-checked={!pan && !brush && !newColor}
            onClick={() => pickGroup(null)}
            className={`h-9 px-3 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 bg-paper ${!pan && !brush && !newColor ? "ring-[3px] ring-offset-2 ring-ink" : ""}`}
          >
            <span className="seat seat-empty !w-4 !h-4" aria-hidden /> Bỏ tô
          </button>
          <button onClick={() => setPan(!pan)} aria-pressed={pan} className={`ml-auto rounded-full px-3.5 py-2 text-sm font-semibold ${pan ? "bg-hall text-white" : "bg-paper text-ink"}`}>
            {pan ? "✓ Đang kéo xem" : "Kéo xem"}
          </button>
          <p className="w-full text-sm text-body">
            {pan
              ? "Kéo để xem sơ đồ."
              : newColor
                ? "Chạm hoặc kéo qua ghế để tô. Màu này chưa có nhóm: tô xong sẽ tạo nhóm mới, đặt tên ở khung bên phải."
                : brush
                  ? `Chạm hoặc kéo qua ghế để tô cho ${color.get(brush)?.name}.`
                  : "Chạm hoặc kéo qua ghế để bỏ tô (ai cũng chọn được)."}
          </p>
        </div>
        <SeatGrid layout={s.layout} seat={seat} onPick={noop} paint={paint} className="h-[min(44rem,calc(100dvh-15rem))] min-h-96" />
      </section>

      <div className="space-y-6">
        <section className="card p-6">
          <h2 className="font-semibold text-lg">Nhóm ghế theo khoa</h2>
          <p className="mt-1 text-sm text-muted">Chọn nhóm rồi kéo trên sơ đồ. Sinh viên thuộc nhóm khi cột “Lớp hoặc khoa” trong danh sách trùng tên nhóm.</p>
          <ul className="mt-4 space-y-1.5" role="radiogroup" aria-label="Chọn nhóm để tô">
            {s.groups.map((g, i) => {
              const st = stats.m.get(g.id)!;
              const short = st.students - st.seats;
              return (
                <li key={g.id} className="flex flex-wrap items-center gap-1">
                  <button
                    role="radio"
                    aria-checked={brush === g.id}
                    onClick={() => pickGroup(g.id)}
                    className={`flex-1 min-w-0 flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-left border-2 ${brush === g.id ? "border-hall bg-hall-soft" : "border-transparent hover:bg-paper"}`}
                  >
                    <span className="w-5 h-5 rounded-md shrink-0" style={{ background: g.color }} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-[15px] truncate">{g.name}</span>
                      <span className={`block text-[13px] tabular-nums ${short > 0 ? "text-warn" : "text-muted"}`}>
                        {st.seats} ghế · {st.students} sinh viên{short > 0 ? ` · thiếu ${short} ghế` : st.students ? " ✓" : ""}
                      </span>
                    </span>
                  </button>
                  <label className="sr-only" htmlFor={`gc-${g.id}`}>Màu nhóm {g.name}</label>
                  <input
                    id={`gc-${g.id}`}
                    type="color"
                    value={g.color}
                    onChange={(e) => update(s.groups.map((x, j) => (j === i ? { ...x, color: e.target.value } : x)))}
                    className="w-8 h-8 rounded-full cursor-pointer bg-transparent"
                  />
                  <button
                    aria-label={`Xóa nhóm ${g.name}`}
                    onClick={() => {
                      if (st.seats && !confirm(`Xóa nhóm ${g.name}? ${st.seats} ghế đã tô sẽ thành ghế tự do.`)) return;
                      if (brush === g.id) setBrush(null);
                      update(s.groups.filter((x) => x.id !== g.id));
                    }}
                    className="grid place-items-center w-9 h-9 rounded-full text-muted hover:bg-bad-soft hover:text-bad"
                  >
                    <XIcon className="w-4 h-4" />
                  </button>
                  {brush === g.id && (
                    <GroupName
                      key={g.name}
                      name={g.name}
                      onSave={(name) => {
                        if (s.groups.some((x) => x.id !== g.id && normalizeName(x.name) === normalizeName(name))) return setMsg({ ok: false, text: `Đã có nhóm ${name}.` });
                        update(s.groups.map((x) => (x.id === g.id ? { ...x, name } : x)));
                      }}
                    />
                  )}
                </li>
              );
            })}
            <li>
              <button
                role="radio"
                aria-checked={brush === null}
                onClick={() => pickGroup(null)}
                className={`w-full flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-left border-2 ${brush === null ? "border-hall bg-hall-soft" : "border-transparent hover:bg-paper"}`}
              >
                <span className="seat seat-empty !w-5 !h-5 shrink-0" />
                <span>
                  <span className="block font-semibold text-[15px]">Bỏ tô</span>
                  <span className="block text-[13px] text-muted">Ghế tự do, ai cũng chọn được</span>
                </span>
              </button>
            </li>
          </ul>
          <AddGroup
            onAdd={(name) => {
              if (s.groups.some((g) => normalizeName(g.name) === normalizeName(name))) return setMsg({ ok: false, text: `Đã có nhóm ${name}.` });
              const g = { id: newId("grp"), name, color: nextColor(s.groups.length) };
              update([...s.groups, g]);
              pickGroup(g.id);
            }}
          />
          {missingUnits.length > 0 && (
            <div className="mt-4 rounded-[14px] bg-paper p-3 text-sm">
              <p className="text-body">
                {missingUnits.reduce((n, [, c]) => n + c, 0)} sinh viên thuộc {missingUnits.length} lớp/khoa chưa có nhóm:{" "}
                {missingUnits.slice(0, 4).map(([u]) => u).join(", ")}
                {missingUnits.length > 4 ? "…" : ""}
              </p>
              <button
                onClick={() => update([...s.groups, ...missingUnits.map(([name], i) => ({ id: newId("grp"), name, color: nextColor(s.groups.length + i) }))])}
                className="btn-soft mt-2 px-3.5 py-2 text-sm"
              >
                Tạo nhóm cho các lớp/khoa này
              </button>
            </div>
          )}
        </section>

        <section className="card p-6 space-y-4">
          <div>
            <h2 className="font-semibold text-lg">Xếp ghế</h2>
            <p className="mt-1 text-sm text-muted">
              Xếp sinh viên chưa có ghế vào ghế đã tô của khoa mình, theo thứ tự danh sách. Sinh viên đã được BTC xếp ghế giữ nguyên.
            </p>
          </div>
          <button disabled={busy || !unseatedInGroups} onClick={runAuto} className="btn-primary w-full py-3">
            {busy ? "Đang xếp" : unseatedInGroups ? `Xếp tự động ${unseatedInGroups} sinh viên` : "Không còn sinh viên cần xếp"}
          </button>

          <label className="flex items-start gap-3 rounded-[14px] bg-paper p-3 cursor-pointer">
            <input type="checkbox" checked={choose} onChange={(e) => setSeatMode(eid, e.target.checked ? "choose" : "assigned")} className="mt-1 w-5 h-5 accent-[var(--color-hall)]" />
            <span>
              <span className="block font-semibold text-[15px]">Cho sinh viên tự chọn ghế</span>
              <span className="block text-[13px] text-body">
                Sinh viên chưa có ghế tự chọn khi check-in: chọn trong ghế của khoa mình hoặc ghế chưa tô. Sinh viên BTC đã xếp vẫn vào thẳng ghế đã xếp.
              </span>
            </span>
          </label>
          {stats.none > 0 && <p className="text-[13px] text-muted">{stats.none} sinh viên không thuộc nhóm nào: chỉ chọn được ghế chưa tô.</p>}
          {msg && <p role="status" className={`text-sm rounded-xl px-3 py-2 ${msg.ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>{msg.text}</p>}
        </section>
      </div>
    </div>
  );
}

/** Ten nhom mac dinh cho nhom tao tu bang mau: Nhom 1, Nhom 2... */
function freeName(groups: SeatGroup[]) {
  const used = new Set(groups.map((g) => normalizeName(g.name)));
  for (let i = 1; ; i++) if (!used.has(normalizeName(`Nhóm ${i}`))) return `Nhóm ${i}`;
}

/** Doi ten nhom dang chon, luu khi roi o hoac bam Enter. */
function GroupName({ name, onSave }: { name: string; onSave: (name: string) => void }) {
  const [v, setV] = useState(name);
  const commit = () => {
    const n = v.trim();
    if (n && n !== name) onSave(n);
    else setV(name);
  };
  return (
    <label className="w-full pl-11 pr-10 pb-1">
      <span className="sr-only">Tên nhóm</span>
      <input
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        placeholder="Tên khoa trong danh sách"
        className="field !text-[15px] !py-2"
      />
      <span className="mt-1 block text-[12px] text-muted">Đặt đúng tên khoa như cột “Lớp hoặc khoa” để xếp ghế tự động.</span>
    </label>
  );
}

function AddGroup({ onAdd }: { onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <form
      className="mt-3 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const n = name.trim();
        if (!n) return;
        onAdd(n);
        setName("");
      }}
    >
      <label className="sr-only" htmlFor="new-group">Tên nhóm mới</label>
      <input id="new-group" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên khoa, ví dụ Khoa Luật" className="field flex-1 !text-base !py-2.5" />
      <button disabled={!name.trim()} className="btn-soft px-4 py-2 text-[15px]">+ Thêm</button>
    </form>
  );
}
