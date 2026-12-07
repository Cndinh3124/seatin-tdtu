"use client";

import { useEffect, useState } from "react";
import { pad2 } from "@/lib/text";
import { ClockIcon } from "./Icons";

/**
 * Dong ho giu ghe canh nut xac nhan: mm:ss trong vien bo tron, thanh mong giam dan;
 * mau chuyen tu xanh sang cam khi sap het gio.
 */
export default function HoldTimer({ until, total, onExpire }: { until: number; total: number; onExpire: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, (until - now) / 1000);
  useEffect(() => {
    if (left <= 0) onExpire();
  }, [left, onExpire]);
  const frac = Math.min(1, left / total);
  const hue = 28 + 122 * frac; // 150 xanh -> 28 cam
  const color = `hsl(${hue} 72% 36%)`;
  const secs = Math.ceil(left);
  return (
    <div className="shrink-0 w-[5.5rem]" role="timer" aria-label={`Giữ ghế còn ${Math.floor(secs / 60)} phút ${secs % 60} giây`}>
      <div className="flex items-center justify-center gap-1.5 rounded-full px-3 py-2.5 font-display font-semibold tabular-nums text-[17px]" style={{ color, background: `hsl(${hue} 70% 94%)` }} aria-hidden>
        <ClockIcon className="w-4 h-4" />
        {pad2(Math.floor(secs / 60))}:{pad2(secs % 60)}
      </div>
      <div className="mt-1.5 h-1 rounded-full bg-line overflow-hidden" aria-hidden>
        <div className="h-full rounded-full" style={{ width: `${frac * 100}%`, background: color, transition: "width 0.25s linear, background 0.6s" }} />
      </div>
    </div>
  );
}
