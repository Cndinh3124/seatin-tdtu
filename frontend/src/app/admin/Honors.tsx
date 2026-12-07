"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { DemoState, HonorTurn, Student } from "@/lib/types";
import { honorBgUrl, honorLogoUrl, removeHonorBg, removeHonorLogo, fetchPhoto, removePhoto, saveHonors, setHonorLive, updateSettings, uploadHonorBg, uploadHonorLogo, uploadPhotoData } from "@/lib/store";
import StudentPhoto from "@/components/StudentPhoto";
import PhotoCropper from "@/components/PhotoCropper";
import { normalizeName, seatCode } from "@/lib/text";
import { CameraIcon, ChevronIcon, ExternalIcon, PencilIcon, PlayIcon, PlusIcon, SearchIcon, TrashIcon, TrophyIcon, XIcon } from "@/components/Icons";

/**
 * Vinh danh: admin soan cac luot (mot sinh vien hoac mot nhom), khi dien ra buoi le
 * admin hoac le tan bam Chieu / Luot tiep, man hinh /honor hien ngay nguoi duoc goi ten.
 */
export default function Honors({ s, canEdit }: { s: DemoState; canEdit: boolean }) {
  const honors = useMemo(() => s.honors ?? [], [s.honors]);
  const byMssv = useMemo(() => new Map(s.students.map((x) => [x.mssv, x])), [s.students]);
  const [editing, setEditing] = useState<HonorTurn | null>(null);
  const [error, setError] = useState<string | null>(null);
  const liveIdx = honors.findIndex((t) => t.id === s.honorLive);
  const live = liveIdx >= 0 ? honors[liveIdx] : null;
  const stageHref = `/honor?e=${encodeURIComponent(s.event.id)}`;

  const run = (p: Promise<unknown>) => {
    setError(null);
    p.catch((e) => setError((e as Error).message));
  };
  const show = (id: string | null) => run(setHonorLive(s.event.id, id));
  const save = (next: HonorTurn[]) => run(saveHonors(s.event.id, next));

  function move(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= honors.length) return;
    const next = [...honors];
    [next[i], next[j]] = [next[j], next[i]];
    save(next);
  }
  function remove(t: HonorTurn) {
    if (!confirm(`Xóa lượt vinh danh "${t.title}"?`)) return;
    save(honors.filter((x) => x.id !== t.id));
    if (editing?.id === t.id) setEditing(null);
  }
  function upsert(t: HonorTurn) {
    save(honors.some((x) => x.id === t.id) ? honors.map((x) => (x.id === t.id ? t : x)) : [...honors, t]);
    setEditing(null);
  }

  return (
    <div className="space-y-5">
      {/* bang dieu khien khi dang dien ra buoi le */}
      <section className="hero-glass rounded-[22px] text-white p-5 sm:p-6" aria-label="Điều khiển màn hình vinh danh">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm text-white/70">
              <span className={`w-2 h-2 rounded-full ${live ? "bg-[#4ade80] live-dot" : "bg-white/35"}`} aria-hidden />
              {live ? `Đang chiếu · lượt ${liveIdx + 1}/${honors.length}` : "Màn hình đang chờ"}
            </p>
            <p className="mt-1.5 text-[26px] font-bold leading-tight tracking-[-0.02em] truncate">{live ? live.title : "Chưa chiếu lượt nào"}</p>
            {live && <p className="mt-1 text-white/70">{live.mssv.length > 1 ? `${live.mssv.length} sinh viên` : (byMssv.get(live.mssv[0])?.name ?? "")}</p>}
          </div>
          <Link href={stageHref} target="_blank" className="inline-flex items-center gap-2 rounded-full bg-white text-night font-semibold px-4 py-2.5 text-sm hover:bg-white/90">
            Mở màn hình vinh danh <ExternalIcon className="w-4 h-4" />
          </Link>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            onClick={() => show(honors[liveIdx - 1]?.id ?? null)}
            disabled={liveIdx <= 0}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/15 px-4 py-2.5 text-sm font-semibold disabled:opacity-40"
          >
            <ChevronIcon className="w-4 h-4 rotate-180" /> Lượt trước
          </button>
          <button
            onClick={() => show(honors[liveIdx + 1]?.id ?? null)}
            disabled={honors.length === 0 || liveIdx >= honors.length - 1}
            className="inline-flex items-center gap-1.5 rounded-full bg-lamp text-night px-5 py-2.5 text-sm font-bold disabled:opacity-40"
          >
            {live ? "Lượt tiếp" : "Bắt đầu vinh danh"} <ChevronIcon className="w-4 h-4" />
          </button>
          {live && (
            <button onClick={() => show(null)} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/15 px-4 py-2.5 text-sm font-semibold">
              <XIcon className="w-4 h-4" /> Tắt màn hình
            </button>
          )}
        </div>
      </section>

      {error && <p role="alert" className="rounded-2xl bg-bad-soft text-bad px-4 py-3 font-medium">{error}</p>}

      <div className={`grid gap-5 items-start ${canEdit ? "lg:grid-cols-[minmax(0,1fr)_24rem]" : ""}`}>
        <section className="card p-5" aria-labelledby="turns-h">
          <div className="flex items-center justify-between">
            <h2 id="turns-h" className="text-lg font-semibold">Thứ tự vinh danh</h2>
            <span className="text-sm text-muted">{honors.length} lượt</span>
          </div>
          {honors.length === 0 ? (
            <div className="mt-4 rounded-2xl bg-paper/70 px-5 py-8 text-center">
              <span className="mx-auto grid place-items-center w-12 h-12 rounded-full bg-white text-warn">
                <TrophyIcon className="w-6 h-6" />
              </span>
              <p className="mt-3 font-semibold">Chưa có lượt vinh danh</p>
              <p className="mt-1 text-sm text-body">{canEdit ? "Thêm lượt ở khung bên phải: một sinh viên hoặc cả nhóm." : "Admin chưa soạn danh sách vinh danh."}</p>
            </div>
          ) : (
            <ol className="mt-4 space-y-3">
              {honors.map((t, i) => {
                const isLive = t.id === s.honorLive;
                const people = t.mssv.map((m) => byMssv.get(m)).filter((x): x is Student => !!x);
                const present = people.filter((p) => s.checkins[p.mssv]).length;
                return (
                  <li key={t.id} className={`rounded-2xl p-4 transition-colors ${isLive ? "bg-hall-soft shadow-[0_0_0_2px_var(--color-hall)]" : "bg-paper/70"}`}>
                    <div className="flex items-start gap-3">
                      <span className={`kpi grid place-items-center w-9 h-9 rounded-full text-sm shrink-0 ${isLive ? "bg-hall text-white" : "bg-white text-body"}`}>{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[16px]">{t.title}</span>
                          <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-body">{people.length > 1 ? `Nhóm · ${people.length}` : "Cá nhân"}</span>
                          {isLive && <span className="rounded-full bg-hall text-white px-2 py-0.5 text-xs font-semibold">Đang chiếu</span>}
                        </p>
                        {t.note && <p className="mt-0.5 text-sm text-body">{t.note}</p>}
                        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                          {people.map((p) => (
                            <PersonRow key={p.mssv} s={s} p={p} canEdit={canEdit} onError={setError} />
                          ))}
                        </ul>
                        <p className="mt-2 text-xs">
                          <span className={present < people.length ? "text-warn" : "text-ok"}>{present}/{people.length} đã có mặt</span>
                          <span className="text-muted"> · {people.filter((p) => s.photos?.[p.mssv]).length}/{people.length} có ảnh</span>
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <button
                          onClick={() => show(isLive ? null : t.id)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold ${isLive ? "bg-white text-hall shadow-[0_0_0_1px_var(--color-line)]" : "bg-hall text-white hover:bg-hall-deep"}`}
                        >
                          {isLive ? <XIcon className="w-3.5 h-3.5" /> : <PlayIcon className="w-3.5 h-3.5" />}
                          {isLive ? "Tắt" : "Chiếu"}
                        </button>
                        {canEdit && (
                          <span className="flex gap-0.5 text-muted">
                            <IconBtn label="Lên trên" onClick={() => move(i, -1)} disabled={i === 0}>
                              <ChevronIcon className="w-4 h-4 -rotate-90" />
                            </IconBtn>
                            <IconBtn label="Xuống dưới" onClick={() => move(i, 1)} disabled={i === honors.length - 1}>
                              <ChevronIcon className="w-4 h-4 rotate-90" />
                            </IconBtn>
                            <IconBtn label="Sửa" onClick={() => setEditing(t)}>
                              <PencilIcon className="w-4 h-4" />
                            </IconBtn>
                            <IconBtn label="Xóa" onClick={() => remove(t)} danger>
                              <TrashIcon className="w-4 h-4" />
                            </IconBtn>
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {canEdit && (
          <div className="space-y-5">
            <TurnForm key={editing?.id ?? "new"} s={s} editing={editing} onSave={upsert} onCancel={() => setEditing(null)} />
            <StageLook s={s} onError={setError} />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Mot sinh vien trong luot: anh (hoac chu cai dau), ten, ghe, trang thai.
 * Admin bam vao anh hoac keo tha file anh vao de tai len.
 */
function PersonRow({ s, p, canEdit, onError }: { s: DemoState; p: Student; canEdit: boolean; onError: (m: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [crop, setCrop] = useState<Blob | null>(null); // anh dang mo trong khung can chinh
  const v = s.photos?.[p.mssv];

  // chon file xong thi mo khung can chinh, chua tai len ngay
  function upload(file: File | undefined) {
    if (!file) return;
    onError(null);
    if (!file.type.startsWith("image/")) return onError(`${p.name}: Chỉ nhận file ảnh (JPG, PNG).`);
    setCrop(file);
  }

  async function recrop() {
    if (!v) return;
    setBusy(true);
    onError(null);
    try {
      setCrop(await fetchPhoto(s.event.id, p.mssv, v));
    } catch (e) {
      onError(`${p.name}: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function saveCrop(data: string) {
    try {
      await uploadPhotoData(s.event.id, p.mssv, data);
      setCrop(null);
    } catch (e) {
      onError(`${p.name}: ${(e as Error).message}`);
    }
  }

  const avatar = (
    <StudentPhoto
      eid={s.event.id}
      mssv={p.mssv}
      name={p.name}
      v={v}
      className={`w-12 h-12 rounded-full text-sm font-bold ${v ? "" : "bg-hall-soft text-hall"} ${over ? "ring-2 ring-hall ring-offset-2" : ""}`}
    />
  );

  return (
    <li className="flex items-center gap-3 rounded-xl bg-white p-2 pr-3">
      {canEdit ? (
        <label
          className="relative cursor-pointer group"
          title={v ? "Đổi ảnh" : "Thêm ảnh"}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            upload(e.dataTransfer.files[0]);
          }}
        >
          {avatar}
          <span className={`absolute inset-0 grid place-items-center rounded-full bg-ink/45 text-white transition-opacity ${busy ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
            {busy ? <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" /> : <CameraIcon className="w-4 h-4" />}
          </span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label={`${v ? "Đổi" : "Thêm"} ảnh của ${p.name}`}
            onChange={(e) => {
              upload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      ) : (
        avatar
      )}
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-1.5">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${s.checkins[p.mssv] ? "bg-ok" : "bg-[#c3c8d1]"}`} title={s.checkins[p.mssv] ? "Đã vào" : "Chưa vào"} />
          <span className="font-medium text-[15px] truncate">{p.name}</span>
        </span>
        <span className="block text-xs text-muted tabular-nums truncate">
          <span className="text-hall font-semibold">{seatCode(p, "Chưa có ghế")}</span>
          {p.unit ? ` · ${p.unit}` : ""}
        </span>
      </span>
      {canEdit &&
        (v ? (
          <span className="flex shrink-0 gap-3">
            <button onClick={recrop} disabled={busy} className="text-xs font-semibold text-hall hover:underline">
              Căn chỉnh
            </button>
            <button
              onClick={() => {
                if (confirm(`Xóa ảnh của ${p.name}?`)) removePhoto(s.event.id, p.mssv).catch((e) => onError((e as Error).message));
              }}
              className="text-xs font-semibold text-muted hover:text-tdt-red"
            >
              Xóa ảnh
            </button>
          </span>
        ) : (
          <span className="text-xs font-medium text-muted">Chưa có ảnh</span>
        ))}
      {crop && <PhotoCropper source={crop} title={p.name} onCancel={() => setCrop(null)} onDone={saveCrop} />}
    </li>
  );
}

function IconBtn({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`grid place-items-center w-8 h-8 rounded-full disabled:opacity-30 ${danger ? "hover:bg-red-soft hover:text-tdt-red" : "hover:bg-white hover:text-ink"}`}
    >
      {children}
    </button>
  );
}

/** Them / sua mot luot: ten danh hieu, ghi chu, chon sinh vien theo MSSV hoac ho ten. */
function TurnForm({ s, editing, onSave, onCancel }: { s: DemoState; editing: HonorTurn | null; onSave: (t: HonorTurn) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(editing?.title ?? "");
  const [note, setNote] = useState(editing?.note ?? "");
  const [picked, setPicked] = useState<string[]>(editing?.mssv ?? []);
  const [q, setQ] = useState("");
  const byMssv = useMemo(() => new Map(s.students.map((x) => [x.mssv, x])), [s.students]);

  const needle = normalizeName(q);
  const results = needle
    ? s.students.filter((x) => !picked.includes(x.mssv) && (x.mssv.includes(q.trim()) || normalizeName(x.name).includes(needle) || normalizeName(x.unit ?? "").includes(needle))).slice(0, 8)
    : [];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || picked.length === 0) return;
    onSave({ id: editing?.id ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 7), title: title.trim(), note: note.trim() || undefined, mssv: picked });
  }

  return (
    <section className="card p-5" aria-labelledby="turn-form-h">
      <div className="flex items-center gap-3">
        <span className="grid place-items-center w-10 h-10 rounded-full bg-warn-soft text-warn">
          <TrophyIcon className="w-5 h-5" />
        </span>
        <div>
          <h2 id="turn-form-h" className="text-lg font-semibold leading-tight">{editing ? "Sửa lượt vinh danh" : "Thêm lượt vinh danh"}</h2>
          <p className="text-sm text-muted">Một sinh viên là cá nhân, nhiều sinh viên là nhóm. Thêm xong thì bấm vào ảnh ở từng sinh viên để tải ảnh lên.</p>
        </div>
      </div>

      <form onSubmit={submit} className="mt-4 space-y-4">
        <label className="block">
          <span className="text-sm font-medium text-body">Danh hiệu</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} placeholder="Thủ khoa đầu ra" className="field mt-1.5 !py-2.5 !text-base" />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-body">Ghi chú <span className="text-muted font-normal">· không bắt buộc</span></span>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Khoa Công nghệ thông tin · GPA 3.95" className="field mt-1.5 !py-2.5 !text-base" />
        </label>

        <div>
          <label htmlFor="honor-q" className="text-sm font-medium text-body">Sinh viên được vinh danh</label>
          <div className="relative mt-1.5">
            <SearchIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id="honor-q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm MSSV, họ tên hoặc khoa"
              autoComplete="off"
              className="field !py-2.5 !text-base !pl-10"
            />
          </div>
          {results.length > 0 && (
            <ul className="mt-2 rounded-2xl bg-paper/70 p-1.5 max-h-64 overflow-auto">
              {results.map((x) => (
                <li key={x.mssv}>
                  <button
                    type="button"
                    onClick={() => {
                      setPicked((p) => [...p, x.mssv]);
                      setQ("");
                    }}
                    className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-white"
                  >
                    <PlusIcon className="w-4 h-4 text-hall" />
                    <span className="flex-1 min-w-0">
                      <span className="block font-medium truncate">{x.name}</span>
                      <span className="block text-xs text-muted tabular-nums truncate">{x.mssv}{x.unit ? ` · ${x.unit}` : ""}</span>
                    </span>
                    <span className="text-sm font-semibold text-hall tabular-nums">{seatCode(x, "Chưa có ghế")}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {q && results.length === 0 && <p className="mt-2 text-sm text-muted">Không tìm thấy sinh viên chưa chọn nào khớp.</p>}

          {picked.length > 0 ? (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {picked.map((m) => {
                const x = byMssv.get(m);
                return (
                  <li key={m} className="inline-flex items-center gap-1.5 rounded-full bg-hall-soft text-hall pl-3 pr-1 py-1 text-sm font-medium">
                    {x?.name ?? m}
                    <button type="button" onClick={() => setPicked((p) => p.filter((y) => y !== m))} aria-label={`Bỏ ${x?.name ?? m}`} className="grid place-items-center w-6 h-6 rounded-full hover:bg-white">
                      <XIcon className="w-3.5 h-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">Chưa chọn sinh viên nào.</p>
          )}
        </div>

        <div className="flex gap-2">
          {editing && (
            <button type="button" onClick={onCancel} className="btn-soft flex-1 py-3">
              Hủy
            </button>
          )}
          <button disabled={!title.trim() || picked.length === 0} className="btn-primary flex-1 py-3">
            {editing ? "Lưu thay đổi" : (<><PlusIcon className="w-4 h-4" /> Thêm lượt</>)}
          </button>
        </div>
      </form>
    </section>
  );
}

/** Giao dien man hinh vinh danh: anh nen rieng cua su kien, do toi lop phu, so do ghe. */
function StageLook({ s, onError }: { s: DemoState; onError: (m: string | null) => void }) {
  const eid = s.event.id;
  const saved = s.settings.honorDim ?? 55;
  // gia tri dang keo, null la theo gia tri da luu
  const [draft, setDraft] = useState<number | null>(null);
  const dim = draft ?? saved;
  const [busy, setBusy] = useState<"bg" | "logo" | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const kicker = s.settings.honorKicker ?? "Vinh danh";
  const [kickerDraft, setKickerDraft] = useState<string | null>(null);

  // keo thanh truot xong moi luu, tranh gui lien tuc
  useEffect(() => {
    if (draft === null || draft === saved) return;
    const t = setTimeout(() => updateSettings(eid, { honorDim: draft }), 350);
    return () => clearTimeout(t);
  }, [draft, saved, eid]);

  async function pick(kind: "bg" | "logo", el: HTMLInputElement | null) {
    const file = el?.files?.[0];
    if (!file) return;
    setBusy(kind);
    onError(null);
    try {
      await (kind === "bg" ? uploadHonorBg(eid, file) : uploadHonorLogo(eid, file));
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(null);
      if (el) el.value = "";
    }
  }
  function saveKicker() {
    if (kickerDraft === null) return;
    if (kickerDraft.trim() !== kicker) updateSettings(eid, { honorKicker: kickerDraft.trim() });
    setKickerDraft(null);
  }
  const shownKicker = (kickerDraft ?? kicker).trim();
  const textColor = s.settings.honorText ?? "#ffffff";
  const accentColor = s.settings.honorAccent ?? "#ffc93c";
  const logoScale = (s.settings.honorLogoScale ?? 100) / 100;
  const schoolScale = (s.settings.honorSchoolLogoScale ?? 100) / 100;

  return (
    <section className="card p-5 space-y-4" aria-labelledby="look-h">
      <div>
        <h2 id="look-h" className="text-lg font-semibold">Giao diện màn hình</h2>
        <p className="mt-0.5 text-sm text-body">Ảnh nền riêng cho buổi lễ, ví dụ backdrop sân khấu. Nên dùng ảnh ngang 16:9 (1920 × 1080).</p>
      </div>

      {/* xem truoc: khung dut la vung an toan, chu va the ten nam trong vung nay */}
      <div className="stage-bg relative aspect-video overflow-hidden rounded-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {s.honorBg && <img src={honorBgUrl(eid, s.honorBg)} alt="" className="absolute inset-0 h-full w-full object-cover" />}
        {s.honorBg && <div className="absolute inset-0 bg-black" style={{ opacity: dim / 100 }} />}
        <div className="absolute inset-[8%_10%] rounded-lg border border-dashed border-white/40" />
        {/* goc trai luon la logo truong, logo su kien nam giua phia tren dong vinh danh (giong man hinh chieu) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/tdtu-logo.png" alt="" className="absolute left-[3%] top-[4%] w-auto rounded bg-white p-[0.4%]" style={{ height: `${9 * schoolScale}%` }} />
        <div className="absolute inset-0 grid place-items-center text-center text-white">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {s.honorLogo && <img src={honorLogoUrl(eid, s.honorLogo)} alt="" className="mx-auto mb-1.5 w-auto max-w-[60%] object-contain" style={{ height: `${2 * logoScale}rem` }} />}
            {shownKicker && <p className="text-[10px] font-semibold uppercase tracking-[0.18em]" style={{ color: accentColor }}>{shownKicker}</p>}
            <p className="text-lg font-bold leading-tight" style={{ color: textColor }}>Tên sinh viên</p>
            <p className="text-[11px] opacity-75" style={{ color: textColor }}>Lớp / khoa</p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <input ref={input} type="file" accept="image/*" className="sr-only" onChange={(e) => pick("bg", e.target)} />
        <button onClick={() => input.current?.click()} disabled={!!busy} className="btn-primary px-4 py-2 text-sm">
          {busy === "bg" ? "Đang tải lên" : s.honorBg ? "Đổi ảnh nền" : "Tải ảnh nền"}
        </button>
        {s.honorBg && (
          <button
            onClick={() => removeHonorBg(eid).catch((e) => onError((e as Error).message))}
            className="rounded-full px-4 py-2 text-sm font-semibold text-body shadow-[0_0_0_1px_var(--color-line)] hover:bg-paper"
          >
            Dùng nền mặc định
          </button>
        )}
      </div>

      {s.honorBg && (
        <label className="block">
          <span className="flex justify-between text-sm font-medium text-body">
            Độ tối lớp phủ <span className="tabular-nums text-muted">{dim}%</span>
          </span>
          <input type="range" min={0} max={90} step={5} value={dim} onChange={(e) => setDraft(Number(e.target.value))} className="mt-2 w-full accent-[var(--color-hall)]" />
          <span className="text-xs text-muted">Tăng lên nếu ảnh nhiều chi tiết làm chữ khó đọc.</span>
        </label>
      )}

      <div className="border-t border-line pt-4">
        <p className="text-sm font-medium text-body">Logo sự kiện</p>
        <p className="text-xs text-muted">Hiện ở giữa màn hình, phía trên dòng vinh danh. Logo trường luôn ở góc trái. Nên dùng PNG nền trong suốt.</p>
        <div className="mt-2 flex items-center gap-3">
          <span className="grid h-14 w-24 shrink-0 place-items-center rounded-xl bg-night p-1.5">
            {s.honorLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={honorLogoUrl(eid, s.honorLogo)} alt="Logo chương trình" className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="text-[11px] text-white/50">Chưa có</span>
            )}
          </span>
          <input ref={logoInput} type="file" accept="image/*" className="sr-only" onChange={(e) => pick("logo", e.target)} />
          <span className="flex flex-wrap gap-2">
            <button onClick={() => logoInput.current?.click()} disabled={!!busy} className="rounded-full px-4 py-2 text-sm font-semibold text-hall shadow-[0_0_0_1px_var(--color-line)] hover:bg-hall-soft">
              {busy === "logo" ? "Đang tải lên" : s.honorLogo ? "Đổi logo" : "Tải logo"}
            </button>
            {s.honorLogo && (
              <button onClick={() => removeHonorLogo(eid).catch((e) => onError((e as Error).message))} className="rounded-full px-3 py-2 text-sm font-semibold text-body hover:bg-paper">
                Bỏ logo
              </button>
            )}
          </span>
        </div>
        <div className="mt-4 space-y-3">
          {s.honorLogo && <ScaleField label="Cỡ logo sự kiện" value={s.settings.honorLogoScale ?? 100} onSave={(n) => updateSettings(eid, { honorLogoScale: n })} />}
          <ScaleField label="Cỡ logo trường" value={s.settings.honorSchoolLogoScale ?? 100} onSave={(n) => updateSettings(eid, { honorSchoolLogoScale: n })} />
        </div>
      </div>

      <label className="block">
        <span className="text-sm font-medium text-body">Nhãn phía trên tên giải</span>
        <input
          value={kickerDraft ?? kicker}
          onChange={(e) => setKickerDraft(e.target.value)}
          onBlur={saveKicker}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          maxLength={40}
          placeholder="Để trống để ẩn nhãn"
          className="field mt-1.5"
        />
        <span className="text-xs text-muted">Ví dụ: Vinh danh, Tuyên dương, Khen thưởng. Để trống thì không hiện.</span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <ColorField label="Màu chữ" value={textColor} onSave={(c) => updateSettings(eid, { honorText: c })} />
        <ColorField label="Màu nhãn" value={accentColor} onSave={(c) => updateSettings(eid, { honorAccent: c })} />
      </div>

      <label className="flex items-center gap-3 cursor-pointer">
        <span className="relative inline-flex">
          <input type="checkbox" checked={!!s.settings.honorShowMap} onChange={(e) => updateSettings(eid, { honorShowMap: e.target.checked })} className="peer sr-only" />
          <span className="w-11 h-6 rounded-full bg-[#d5d9e0] peer-checked:bg-hall transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-hall-bright" />
          <span className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
        </span>
        <span className="text-sm text-body">Hiện sơ đồ ghế nhỏ ở góc màn hình</span>
      </label>
    </section>
  );
}

/** Bang mau goi y: sang (hop nen toi) truoc, toi (hop nen sang) sau. */
const PALETTE = [
  "#ffffff", "#fff4d6", "#ffe08a", "#ffc93c", "#f5a524", "#ff8a5b",
  "#de412e", "#f472b6", "#c4b5fd", "#7dd3fc", "#5eead4", "#86efac",
  "#0067ac", "#1e3a8a", "#0f2540", "#14532d", "#3b0a0a", "#111827",
];

/** O chon mau: bang mau goi y, o chon mau tu do va o nhap ma hex; doi xong moi luu. */
function ColorField({ label, value, onSave }: { label: string; value: string; onSave: (c: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [hex, setHex] = useState<string | null>(null); // dang go ma hex
  const shown = draft ?? value;
  useEffect(() => {
    if (draft === null || draft === value) return;
    const t = setTimeout(() => onSave(draft), 400);
    return () => clearTimeout(t);
  }, [draft, value, onSave]);
  function commitHex() {
    if (hex === null) return;
    const h = (hex.startsWith("#") ? hex : `#${hex}`).toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(h)) setDraft(h);
    setHex(null);
  }
  return (
    <div>
      <span className="text-sm font-medium text-body">{label}</span>
      <div className="mt-1.5 flex items-center gap-2">
        <label className="relative h-9 w-9 shrink-0 cursor-pointer rounded-full shadow-[0_0_0_1px_var(--color-line)]" style={{ background: shown }} title="Chọn màu khác">
          <input type="color" value={shown} onChange={(e) => setDraft(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={`${label}: chọn màu tự do`} />
        </label>
        <input
          value={hex ?? shown}
          onChange={(e) => setHex(e.target.value.trim())}
          onBlur={commitHex}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          maxLength={7}
          spellCheck={false}
          className="field w-24 py-1.5 font-mono text-sm uppercase"
          aria-label={`${label}: mã màu`}
        />
      </div>
      <div className="mt-2 grid grid-cols-9 gap-1.5 w-fit" role="group" aria-label={`Bảng ${label.toLowerCase()}`}>
        {PALETTE.map((c) => (
          <button
            key={c}
            onClick={() => setDraft(c)}
            className={`h-6 w-6 rounded-full shadow-[0_0_0_1px_var(--color-line)] ${shown === c ? "ring-2 ring-hall ring-offset-1" : ""}`}
            style={{ background: c }}
            title={c}
            aria-label={`${label} ${c}`}
            aria-pressed={shown === c}
          />
        ))}
      </div>
    </div>
  );
}

/** Thanh truot luu vao cai dat sau khi dung keo. */
function ScaleField({ label, value, onSave }: { label: string; value: number; onSave: (n: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;
  useEffect(() => {
    if (draft === null || draft === value) return;
    const t = setTimeout(() => onSave(draft), 350);
    return () => clearTimeout(t);
  }, [draft, value, onSave]);
  return (
    <label className="block">
      <span className="flex justify-between text-sm font-medium text-body">
        {label}
        <span className="flex items-center gap-2">
          <span className="tabular-nums text-muted">{shown}%</span>
          {shown !== 100 && (
            <button type="button" onClick={() => setDraft(100)} className="text-xs font-semibold text-hall hover:underline">
              Mặc định
            </button>
          )}
        </span>
      </span>
      <input type="range" min={40} max={250} step={5} value={shown} onChange={(e) => setDraft(Number(e.target.value))} className="mt-2 w-full accent-[var(--color-hall)]" />
    </label>
  );
}
