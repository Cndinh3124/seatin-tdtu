"use client";

import { useEffect, useRef, useState } from "react";

const VIEW = 288; // kich thuoc khung xem (px)
const OUT = 720; // kich thuoc anh vuong xuat ra (px)
const MAX_ZOOM = 4;

/**
 * Khung can chinh anh dai dien: keo de di chuyen, cuon chuot hoac thanh truot de
 * phong to, nut xoay 90 do. Vong tron la phan se hien tren man hinh vinh danh.
 * Tra ve anh JPEG vuong (data URL) qua onDone.
 */
export default function PhotoCropper({ source, title, onCancel, onDone }: { source: Blob; title: string; onCancel: () => void; onDone: (data: string) => Promise<void> | void }) {
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0); // 0, 90, 180, 270
  const [pos, setPos] = useState({ x: 0, y: 0 }); // tam anh so voi tam khung, px tren khung xem
  const [saving, setSaving] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: number; sx: number; sy: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    let live = true;
    let made: ImageBitmap | null = null;
    createImageBitmap(source)
      .then((b) => {
        made = b;
        if (live) setBmp(b);
        else b.close();
      })
      .catch(() => live && setErr("Trình duyệt không đọc được ảnh này. Thử đổi sang JPG hoặc PNG."));
    return () => {
      live = false;
      made?.close();
    };
  }, [source]);

  // kich thuoc anh sau khi xoay
  const turned = rot % 180 !== 0;
  const iw = bmp ? (turned ? bmp.height : bmp.width) : 1;
  const ih = bmp ? (turned ? bmp.width : bmp.height) : 1;
  const scale = Math.max(VIEW / iw, VIEW / ih) * zoom; // zoom 1 = vua phu kin khung

  // khong cho keo lo khoang trong ra ngoai khung
  function clamp(p: { x: number; y: number }, s = scale) {
    const mx = Math.max(0, (iw * s - VIEW) / 2);
    const my = Math.max(0, (ih * s - VIEW) / 2);
    return { x: Math.min(mx, Math.max(-mx, p.x)), y: Math.min(my, Math.max(-my, p.y)) };
  }

  function draw(ctx: CanvasRenderingContext2D, size: number, p: { x: number; y: number }) {
    if (!bmp) return;
    const k = size / VIEW;
    ctx.fillStyle = "#fff"; // anh PNG trong suot thi lot nen trang
    ctx.fillRect(0, 0, size, size);
    ctx.save();
    ctx.translate(size / 2 + p.x * k, size / 2 + p.y * k);
    ctx.rotate((rot * Math.PI) / 180);
    const w = bmp.width * scale * k;
    const h = bmp.height * scale * k;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  // ve lai khung xem moi khi doi vi tri / zoom / xoay
  useEffect(() => {
    const c = canvas.current;
    if (!c || !bmp) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = VIEW * dpr;
    c.height = VIEW * dpr;
    draw(c.getContext("2d")!, VIEW * dpr, pos);
  });

  function setZoomKeep(z: number) {
    const nz = Math.min(MAX_ZOOM, Math.max(1, z));
    const ns = Math.max(VIEW / iw, VIEW / ih) * nz;
    // giu diem o tam khung khi phong to
    setPos((p) => clamp({ x: (p.x * ns) / scale, y: (p.y * ns) / scale }, ns));
    setZoom(nz);
  }

  function rotate() {
    setRot((r) => (r + 90) % 360);
    setPos({ x: 0, y: 0 });
  }

  async function save() {
    if (!bmp) return;
    const c = document.createElement("canvas");
    c.width = OUT;
    c.height = OUT;
    draw(c.getContext("2d")!, OUT, pos);
    setSaving(true);
    try {
      await onDone(c.toDataURL("image/jpeg", 0.88));
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel, saving]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/60 p-4" role="dialog" aria-modal="true" aria-labelledby="crop-h" onClick={() => !saving && onCancel()}>
      <div className="card w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
        <h2 id="crop-h" className="text-lg font-semibold">Căn chỉnh ảnh</h2>
        <p className="mt-0.5 text-sm text-body truncate">{title}</p>

        <div
          className="relative mx-auto mt-4 touch-none select-none overflow-hidden rounded-2xl bg-night cursor-grab active:cursor-grabbing outline-none focus-visible:ring-2 focus-visible:ring-hall"
          style={{ width: VIEW, height: VIEW }}
          tabIndex={0}
          aria-label="Kéo để di chuyển ảnh, dùng phím mũi tên để dịch, dấu cộng trừ để phóng to thu nhỏ"
          onPointerDown={(e) => {
            (e.target as Element).setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            setPos(clamp({ x: d.ox + e.clientX - d.sx, y: d.oy + e.clientY - d.sy }));
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onWheel={(e) => setZoomKeep(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 20 : 5;
            const mv: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
            if (mv[e.key]) {
              e.preventDefault();
              setPos((p) => clamp({ x: p.x + mv[e.key][0], y: p.y + mv[e.key][1] }));
            } else if (e.key === "+" || e.key === "=") setZoomKeep(zoom + 0.1);
            else if (e.key === "-") setZoomKeep(zoom - 0.1);
          }}
        >
          <canvas ref={canvas} style={{ width: VIEW, height: VIEW }} className="block" />
          {/* lop phu: ngoai vong tron lam toi, la phan bi an tren man hinh */}
          <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgba(10,20,40,0.55)] ring-2 ring-white/80" />
          {!bmp && <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-white/80">{err ?? "Đang mở ảnh…"}</p>}
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button onClick={() => setZoomKeep(zoom - 0.2)} className="grid h-8 w-8 place-items-center rounded-full text-lg font-semibold text-body shadow-[0_0_0_1px_var(--color-line)] hover:bg-paper" aria-label="Thu nhỏ">
            −
          </button>
          <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom} onChange={(e) => setZoomKeep(Number(e.target.value))} className="flex-1 accent-[var(--color-hall)]" aria-label="Phóng to" />
          <button onClick={() => setZoomKeep(zoom + 0.2)} className="grid h-8 w-8 place-items-center rounded-full text-lg font-semibold text-body shadow-[0_0_0_1px_var(--color-line)] hover:bg-paper" aria-label="Phóng to">
            +
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-muted">
          <span>Kéo ảnh để đặt khuôn mặt vào giữa vòng tròn.</span>
          <span className="flex gap-3">
            <button onClick={rotate} className="font-semibold text-hall hover:underline">Xoay</button>
            <button
              onClick={() => {
                setZoom(1);
                setPos({ x: 0, y: 0 });
              }}
              className="font-semibold text-hall hover:underline"
            >
              Đặt lại
            </button>
          </span>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onCancel} disabled={saving} className="rounded-full px-4 py-2 text-sm font-semibold text-body hover:bg-paper">
            Hủy
          </button>
          <button onClick={save} disabled={!bmp || saving} className="btn-primary px-5 py-2 text-sm">
            {saving ? "Đang lưu…" : "Lưu ảnh"}
          </button>
        </div>
      </div>
    </div>
  );
}
