"use client";

import { use, useEffect, useState } from "react";
import { browser } from "react-dom";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useDemo } from "@/lib/store";
import { api } from "@/lib/api";
import { useStaff } from "@/lib/auth";
import { formatDateVN } from "@/lib/text";
import HallMap from "@/components/HallMap";
import { ExternalIcon } from "@/components/Icons";
import { Logo } from "@/components/Brand";

export default function PresentClient() {
  use(browser("Ma QR doi theo gio va lay tu backend."));
  const eid = useSearchParams().get("e");
  const s = useDemo(eid);
  // ma QR chi cap cho BTC da dang nhap, nen man hinh trinh chieu phai mo tren may cua BTC
  const user = useStaff();
  const [now, setNow] = useState(() => Date.now());
  const [origin] = useState(() => window.location.origin);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const qr = useQrToken(eid, !!user && s?.settings.rotatingQr, s?.settings.rotateSeconds, now);

  if (!eid)
    return (
      <main className="flex-1 min-h-screen bg-paper grid place-items-center p-6 text-center">
        <p className="text-xl text-body">
          Chưa chọn sự kiện. Mở màn hình QR từ{" "}
          <Link href="/" className="font-semibold text-hall hover:underline">danh sách sự kiện</Link>.
        </p>
      </main>
    );
  if (user === null)
    return (
      <main className="flex-1 min-h-screen bg-paper grid place-items-center p-6 text-center">
        <p className="text-xl text-body">
          Màn hình QR chỉ mở được trên máy của Ban tổ chức.{" "}
          <Link href="/login" className="font-semibold text-hall hover:underline">Đăng nhập</Link> rồi mở lại trang này.
        </p>
      </main>
    );
  if (!s || user === undefined) return <div className="flex-1 bg-hall-deep" />;

  const { event, settings } = s;
  const total = s.students.length;
  const checked = Object.keys(s.checkins).length;
  const token = settings.rotatingQr ? (qr?.token ?? "") : "";
  const url = `${origin}/checkin?e=${encodeURIComponent(event.id)}${token ? `&t=${token}` : ""}`;
  const left = qr ? Math.max(0, Math.ceil((qr.expiresAt - qr.offset - now) / 1000)) : settings.rotateSeconds;
  const isLocal = /localhost|127\.0\.0\.1/.test(origin);

  return (
    <main className="flex-1 min-h-screen lg:h-dvh lg:overflow-hidden bg-paper p-5 lg:p-6 grid lg:grid-cols-[1.2fr_1fr] gap-5 lg:gap-6">
      <section className="card relative flex flex-col items-center justify-center px-8 pt-24 pb-20 lg:py-12">
        <div className="absolute top-6 left-7">
          <Logo className="h-11" priority />
        </div>
        <h1 className="display text-center text-[clamp(2.25rem,4vw,4rem)]">
          Quét mã để check-in
        </h1>
        <p className="mt-3 text-xl text-body text-center">Mở camera điện thoại, không cần cài ứng dụng.</p>

        <div className="mt-8 p-6 rounded-[24px] bg-paper">
          <div className="p-5 rounded-[14px] bg-white">
            <QRCodeSVG value={url} size={520} level="M" marginSize={0} fgColor="#00528a" className="w-[min(46vh,38vw,480px)] h-auto" />
          </div>
        </div>

        {settings.rotatingQr && (
          <div className="mt-6 w-[min(46vh,38vw,480px)] flex items-center gap-3">
            <div className="flex-1 h-3 rounded-full bg-paper overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-hall to-hall-bright transition-[width] duration-1000 ease-linear motion-reduce:transition-none"
                style={{ width: `${(left / settings.rotateSeconds) * 100}%` }}
              />
            </div>
            <span className="text-sm text-muted tnum w-28 text-right">Mã mới sau {left}s</span>
          </div>
        )}

        <div className="absolute bottom-5 inset-x-7 flex flex-wrap justify-between gap-2 text-[15px] text-muted">
          <Link href="/" className="hover:text-ink">Danh sách sự kiện</Link>
          <span className="flex items-center gap-4">
            {isLocal && <span className="text-warn">Điện thoại chỉ quét được khi trang mở bằng IP mạng LAN.</span>}
            <a href={url} target="_blank" className="inline-flex items-center gap-1 font-semibold text-hall hover:underline">
              Mở trang check-in <ExternalIcon className="w-3.5 h-3.5" />
            </a>
          </span>
        </div>
      </section>

      <section className="hero-glass text-white rounded-[24px] flex flex-col p-9 overflow-hidden">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1.5 text-[15px] font-medium">
            <span className="live-dot w-2 h-2 rounded-full bg-[#4ade80]" aria-hidden /> Đang check-in
          </span>
          <span className="text-white/70 tnum">{event.start}–{event.end}</span>
        </div>
        <p className="display mt-8 text-[clamp(1.9rem,2.8vw,3rem)]">{event.name}</p>
        <p className="mt-3 text-xl text-white/75">{event.hall}, ngày {formatDateVN(event.date)}</p>

        <div className="flex-1 flex items-center justify-center py-8">
          <HallMap s={s} mode="live" tone="dark" dot={13} gap={5} />
        </div>

        <div className="rounded-[18px] bg-white text-ink p-6">
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-body text-lg">Sinh viên đã vào</p>
            <p className="text-muted text-right">Không quét được? Gặp lễ tân tại cửa.</p>
          </div>
          <p className="num text-[clamp(4rem,6.5vw,6.5rem)] mt-2 whitespace-nowrap" aria-live="polite">
            {checked}
            <span className="unit text-[0.45em]"> / {total}</span>
          </p>
        </div>
      </section>
    </main>
  );
}

type Qr = { token: string; expiresAt: number; offset: number };

/** Lay ma QR tu backend, lay ma moi khi ma cu het han. offset = gio server - gio may. */
function useQrToken(eid: string | null, enabled: boolean | undefined, rotateSeconds: number | undefined, now: number) {
  const [qr, setQr] = useState<Qr | null>(null);
  const [tries, setTries] = useState(0);
  const expired = !qr || qr.expiresAt - qr.offset <= now;

  useEffect(() => {
    if (!eid || !enabled || !expired) return;
    let stop = false;
    api
      .get<{ enabled: boolean; token?: string; expiresAt?: number; serverNow?: number }>(`/events/${encodeURIComponent(eid)}/qr`)
      .then((r) => {
        if (stop) return;
        if (r.enabled && r.token && r.expiresAt && r.serverNow) setQr({ token: r.token, expiresAt: r.expiresAt, offset: r.serverNow - Date.now() });
        else setQr(null);
      })
      .catch((e) => {
        console.error(e);
        if (!stop) setTimeout(() => setTries((n) => n + 1), 2000); // thu lai sau 2s
      });
    return () => {
      stop = true;
    };
  }, [eid, enabled, rotateSeconds, expired, tries]);

  return enabled ? qr : null;
}
