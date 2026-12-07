"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { honorBgUrl, honorLogoUrl, stagePhotoUrl, useDemo } from "@/lib/store";
import type { DemoState, StageView } from "@/lib/types";
import { seatKey } from "@/lib/types";
import { normalizeName } from "@/lib/text";
import { Logo } from "@/components/Brand";
import StudentPhoto from "@/components/StudentPhoto";
import { HallDots } from "@/components/HallMap";
import { TrophyIcon } from "@/components/Icons";

/**
 * Man hinh vinh danh tren san khau. Khong can dang nhap; chi nhan luot dang chieu
 * (ten, lop / khoa, ghe) qua ban cong khai, BTC dieu khien o muc Vinh danh.
 */
export default function HonorClient() {
  const eid = useSearchParams().get("e");
  const s = useDemo(eid);

  if (!eid)
    return (
      <main className="flex-1 min-h-screen bg-paper grid place-items-center p-6 text-center">
        <p className="text-xl text-body">
          Chưa chọn sự kiện. Mở màn hình vinh danh từ mục Vinh danh trong{" "}
          <Link href="/" className="font-semibold text-hall hover:underline">bảng điều khiển</Link>.
        </p>
      </main>
    );
  if (!s) return <div className="stage-bg flex-1 min-h-screen" />;

  const stage = s.stage ?? null;
  const showMap = !!s.settings.honorShowMap && !!stage && stage.people.some((p) => p.zone);
  // ten su kien trung voi tieu de luot (hoac dang cho, Idle da hien ten) thi khong lap lai tren header
  const headerName = stage && !normalizeName(s.event.name).includes(normalizeName(stage.title)) ? s.event.name : null;
  return (
    <main
      className="stage-bg relative isolate flex-1 h-dvh max-h-dvh overflow-hidden text-(--stage-text) flex flex-col px-[4vw] py-[3.5vh]"
      style={{ "--stage-text": s.settings.honorText ?? "#ffffff", "--stage-accent": s.settings.honorAccent ?? "#ffc93c" } as React.CSSProperties}
    >
      {s.honorBg && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={honorBgUrl(s.event.id, s.honorBg)} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
          <div className="absolute inset-0 -z-10 bg-black" style={{ opacity: (s.settings.honorDim ?? 55) / 100 }} />
        </>
      )}
      <header className="flex items-center justify-between gap-6">
        <div className="flex items-center gap-4 min-w-0">
          {/* goc trai luon la logo truong; logo su kien hien o giua, tren dong vinh danh */}
          <span className="contents" style={{ "--logo-s": (s.settings.honorSchoolLogoScale ?? 100) / 100 } as React.CSSProperties}>
            <Logo onDark className="h-[calc(clamp(2.5rem,5.5vh,4rem)*var(--logo-s,1))]" priority />
          </span>
          {headerName && <p className="text-[clamp(1rem,1.5vw,1.4rem)] font-semibold text-(--stage-text)/80 truncate">{headerName}</p>}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <FullscreenButton />
        </div>
      </header>

      {/* co so do thi chia ba cot: cot trai rong bang cot so do de the ten van nam giua man hinh */}
      <div className={`flex-1 min-h-0 grid grid-rows-[minmax(0,1fr)] py-[3vh] ${showMap ? "grid-cols-[var(--map-w)_minmax(0,1fr)_var(--map-w)] gap-[2vw]" : ""}`} style={showMap ? ({ "--map-w": "clamp(11rem,15vw,18rem)" } as React.CSSProperties) : undefined}>
        {showMap && <span aria-hidden />}
        <FitBox>
          {stage ? <Stage key={stage.turnId} eid={s.event.id} stage={stage} kicker={s.settings.honorKicker ?? "Vinh danh"} logo={s.honorLogo ? honorLogoUrl(s.event.id, s.honorLogo) : undefined} logoScale={(s.settings.honorLogoScale ?? 100) / 100} /> : <Idle s={s} />}
        </FitBox>
        {showMap && stage && <SeatStrip s={s} stage={stage} />}
      </div>
    </main>
  );
}

/**
 * O giua man hinh: noi dung cao hon khung (logo lon, nhom dong, man hinh thap) thi
 * thu nho ca khoi cho vua, khong de dong lop / khoa bi day ra ngoai.
 */
function FitBox({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const b = box.current;
    const i = inner.current;
    if (!b || !i) return;
    // transform khong doi offsetHeight nen do duoc kich thuoc that cua noi dung
    const fit = () => setK(Math.min(1, b.clientHeight / Math.max(1, i.offsetHeight), b.clientWidth / Math.max(1, i.offsetWidth)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="@container relative min-w-0 min-h-0 grid place-items-center">
      <div ref={inner} className="w-full grid place-items-center" style={k < 1 ? { transform: `scale(${k})` } : undefined}>
        {children}
      </div>
    </div>
  );
}

function Idle({ s }: { s: DemoState }) {
  return (
    <div className="rise text-center max-w-5xl">
      <span className="stage-trophy mx-auto grid place-items-center w-[clamp(6rem,14vh,9rem)] h-[clamp(6rem,14vh,9rem)] rounded-full">
        <TrophyIcon className="w-1/2 h-1/2" />
      </span>
      <p className="mt-[4vh] text-[clamp(1rem,1.6vw,1.5rem)] font-semibold uppercase tracking-[0.2em] text-(--stage-accent)">Lễ vinh danh</p>
      <h1 className="mt-3 display text-[clamp(2.5rem,5.5vw,5.5rem)]">{s.event.name}</h1>
      <p className="mt-4 text-[clamp(1.1rem,1.7vw,1.6rem)] text-(--stage-text)/65">Chương trình vinh danh sẽ bắt đầu trong giây lát.</p>
    </div>
  );
}

function Stage({ eid, stage, kicker, logo, logoScale = 1 }: { eid: string; stage: StageView; kicker: string; logo?: string; logoScale?: number }) {
  const n = stage.people.length;
  const single = n === 1;
  return (
    <section className="w-full max-w-[110rem] text-center" aria-live="polite">
      <div className="rise">
        {/* logo su kien phia tren dong vinh danh, chi hien khi BTC da tai len */}
        {logo && (
          <div className="mb-[1.5vh] flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} alt="Logo sự kiện" className="w-auto max-w-[60vw] object-contain" style={{ height: `calc(clamp(2.5rem,8vh,6rem) * ${logoScale})` }} />
          </div>
        )}
        {/* nhan nho kieu tieu de phu: chu vang giua hai gach, khong khung, hop voi moi anh nen */}
        {kicker && (
          <p className="stage-kicker inline-flex items-center gap-[0.9em] text-(--stage-accent) text-[clamp(0.9rem,1.3vw,1.25rem)] font-semibold uppercase tracking-[0.32em]">
            {single ? kicker : `${kicker} · ${n} sinh viên`}
          </p>
        )}
        <h1 className={`mt-[1.2vh] display ${single ? "text-[clamp(2.2rem,min(5vw,8vh),5.5rem)]" : "text-[clamp(2rem,min(4.2vw,7vh),4.5rem)]"}`}>{stage.title}</h1>
        {stage.note && <p className="mt-[1vh] text-[clamp(1rem,min(1.6vw,2.6vh),1.6rem)] text-(--stage-text)/70">{stage.note}</p>}
      </div>

      {single ? <Hero eid={eid} p={stage.people[0]} /> : <Group eid={eid} people={stage.people} />}
    </section>
  );
}

type Person = StageView["people"][number];

/** Dong duoi ten: MSSV va lop / khoa. */
const idLine = (p: Person) => [p.mssv && `MSSV ${p.mssv}`, p.unit].filter(Boolean).join(" · ");

/** Mot sinh vien: the lon o giua. */
function Hero({ eid, p }: { eid: string; p: Person }) {
  return (
    <div className="stage-card rise mx-auto mt-[3vh] w-fit max-w-full rounded-[32px] px-[clamp(2rem,5vw,5rem)] py-[clamp(1rem,3vh,2.5rem)]" style={{ animationDelay: "120ms", animationFillMode: "both" }}>
      {/* co anh thi anh lon hon de nhin ro tu cuoi hoi truong */}
      <StudentPhoto
        eid={eid}
        src={p.photo ? stagePhotoUrl(eid, 0, p.photo) : undefined}
        name={p.name}
        v={p.photo}
        className={`stage-avatar mx-auto rounded-full font-bold ${p.photo ? "w-[clamp(7rem,24vh,16rem)] h-[clamp(7rem,24vh,16rem)]" : "w-[clamp(6rem,16vh,10rem)] h-[clamp(6rem,16vh,10rem)] text-[clamp(2rem,5vh,3.5rem)]"}`}
      />
      <p className="mt-[2.2vh] font-bold tracking-[-0.03em] leading-[1.05] text-[clamp(2rem,min(7.5cqw,9.5vh),7rem)]">{p.name}</p>
      <p className="mt-[0.8vh] text-[clamp(1rem,min(2vw,3.4vh),2rem)] text-(--stage-text)/75 tnum">{idLine(p)}</p>
    </div>
  );
}

/** Nhieu sinh vien: luoi the, so cot va co chu tu nho lai khi nhom dong. */
function Group({ eid, people }: { eid: string; people: Person[] }) {
  const n = people.length;
  const cols = n <= 3 ? n : n <= 8 ? 4 : n <= 15 ? 5 : 6;
  const big = n <= 4;
  return (
    <ul className="mt-[4vh] grid gap-[clamp(0.75rem,1.4vw,1.5rem)] mx-auto" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, maxWidth: cols <= 3 ? "70rem" : "110rem" }}>
      {people.map((p, i) => (
        <li
          key={i}
          className="stage-card rise rounded-[24px] px-4 py-[clamp(0.9rem,2.2vh,1.75rem)] flex flex-col items-center"
          style={{ animationDelay: `${100 + i * 60}ms`, animationFillMode: "both" }}
        >
          <StudentPhoto
            eid={eid}
            src={p.photo ? stagePhotoUrl(eid, i, p.photo) : undefined}
            name={p.name}
            v={p.photo}
            className={`stage-avatar rounded-full font-bold ${big ? "w-[clamp(5rem,14vh,8rem)] h-[clamp(5rem,14vh,8rem)] text-[clamp(1.4rem,3vh,2rem)]" : n <= 10 ? "w-[clamp(3.5rem,9vh,5.5rem)] h-[clamp(3.5rem,9vh,5.5rem)] text-[clamp(1rem,2vh,1.4rem)]" : "w-[clamp(2.75rem,6.5vh,4rem)] h-[clamp(2.75rem,6.5vh,4rem)] text-[clamp(0.9rem,1.8vh,1.2rem)]"}`}
          />
          <p className={`mt-3 font-bold tracking-[-0.02em] leading-tight ${big ? "text-[clamp(1.5rem,2.6vw,2.6rem)]" : n <= 10 ? "text-[clamp(1.1rem,1.7vw,1.7rem)]" : "text-[clamp(0.95rem,1.3vw,1.3rem)]"}`}>{p.name}</p>
          <p className={`mt-1 text-(--stage-text)/70 tnum ${big ? "text-[clamp(1rem,1.4vw,1.4rem)]" : "text-[clamp(0.8rem,1vw,1.05rem)]"}`}>{idLine(p)}</p>
        </li>
      ))}
    </ul>
  );
}

/** So do nho o cot phai: ghe cua nguoi duoc vinh danh sang vang. */
function SeatStrip({ s, stage }: { s: DemoState; stage: StageView }) {
  const keys = new Set(stage.people.filter((p) => p.zone && p.row && p.seat).map((p) => seatKey(p as { zone: string; row: number; seat: number })));
  return (
    <aside className="self-end">
      <div className="rounded-2xl bg-white/6 p-3" aria-hidden>
        <HallDots
          layout={s.layout}
          dot={9}
          gap={2}
          stageCls="rounded-full bg-white/30"
          cls={(c) => (keys.has(c.key) ? "bg-lamp shadow-[0_0_8px_rgb(255_201_60/0.8)]" : "bg-white/12")}
        />
      </div>
      <p className="mt-2 text-[clamp(0.8rem,0.9vw,0.95rem)] text-(--stage-text)/55">Ghế vàng là chỗ ngồi của sinh viên.</p>
    </aside>
  );
}

/** Nut toan man hinh, an khi dang toan man hinh. */
function FullscreenButton() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  if (full) return null;
  return (
    <button
      onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
      className="rounded-full bg-white/10 hover:bg-white/15 px-4 py-1.5 text-sm font-semibold text-white/80"
    >
      Toàn màn hình
    </button>
  );
}
