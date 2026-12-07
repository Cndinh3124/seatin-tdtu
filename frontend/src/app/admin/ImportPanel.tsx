"use client";

import { useState } from "react";
import type { DemoState } from "@/lib/types";
import { downloadSample, parseStudentFile, type ImportResult } from "@/lib/excel";
import { replaceStudents } from "@/lib/store";
import { seatCode } from "@/lib/text";
import { seatsOf } from "@/lib/hall";
import { CheckIcon, DownloadIcon, UploadIcon, XIcon } from "@/components/Icons";

export default function ImportPanel({ s }: { s: DemoState }) {
  const [file, setFile] = useState<File | null>(null);
  const [res, setRes] = useState<ImportResult | null>(null);
  const [saved, setSaved] = useState(false);
  const [drag, setDrag] = useState(false);

  async function handle(f: File | undefined) {
    if (!f) return;
    setFile(f);
    setSaved(false);
    setRes(await parseStudentFile(f, s.layout));
  }

  return (
    <div className="grid lg:grid-cols-[1fr_20rem] gap-6">
      <section className="space-y-4">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            handle(e.dataTransfer.files[0]);
          }}
          className={`flex flex-col items-center justify-center rounded-[28px] border-2 border-dashed p-12 text-center cursor-pointer transition ${
            drag ? "border-hall-bright bg-hall-soft" : "border-line bg-white hover:bg-paper"
          }`}
        >
          <UploadIcon className="w-10 h-10 text-hall" />
          <p className="mt-3 font-bold text-ink">Kéo thả file Excel (.xlsx) hoặc CSV vào đây</p>
          <p className="text-sm text-muted">hoặc bấm để chọn file · mỗi dòng một sinh viên</p>
          <input type="file" accept=".xlsx,.csv" className="sr-only" onChange={(e) => handle(e.target.files?.[0])} />
        </label>

        {res && (
          <div className="card p-6 rise">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold text-ink">{file?.name}</p>
                <p className="text-sm text-muted tabular-nums">
                  {res.totalRows} dòng · {res.students.length} sinh viên đọc được · {res.errors.length} lỗi
                </p>
              </div>
              {res.errors.length === 0 && res.students.length > 0 ? (
                <button
                  disabled={saved}
                  onClick={() => {
                    setSaved(true);
                    replaceStudents(s.event.id, res.students).catch((e: Error) => {
                      setSaved(false);
                      alert(e.message);
                    });
                  }}
                  className="btn-primary px-5 py-2.5"
                >
                  {saved ? "Đã lưu" : `Lưu ${res.students.length} sinh viên`}
                </button>
              ) : (
                <span className="text-sm font-semibold text-bad">Sửa lỗi trong file rồi tải lại. Chưa có gì được lưu.</span>
              )}
            </div>

            {saved && (
              <p className="mt-3 flex items-center gap-2 text-sm text-ok bg-ok-soft rounded-full px-4 py-2">
                <CheckIcon className="w-4 h-4" /> Đã thay danh sách. Lượt check-in cũ được xóa trong bản demo.
              </p>
            )}

            {res.errors.length > 0 && (
              <table className="mt-4 w-full text-sm">
                <thead className="text-left text-muted bg-bad-soft">
                  <tr>
                    <th className="px-3 py-2 w-20">Dòng</th>
                    <th className="px-3 py-2">Lỗi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {res.errors.map((e, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 tabular-nums font-medium">{e.row}</td>
                      <td className="px-3 py-2 flex items-center gap-2 text-bad">
                        <XIcon className="w-4 h-4" /> {e.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {res.errors.length === 0 && res.students.length > 0 && (
              <table className="mt-4 w-full text-sm">
                <thead className="text-left text-muted bg-paper">
                  <tr>
                    <th className="px-3 py-2">MSSV</th>
                    <th className="px-3 py-2">Họ và tên</th>
                    <th className="px-3 py-2">Ghế</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {res.students.slice(0, 8).map((x) => (
                    <tr key={x.mssv}>
                      <td className="px-3 py-2 tabular-nums">{x.mssv}</td>
                      <td className="px-3 py-2">{x.name}</td>
                      <td className="px-3 py-2 tabular-nums">{seatCode(x)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </section>

      <aside className="card p-6 h-fit text-sm space-y-3">
        <h2 className="font-bold text-ink text-base">Định dạng file</h2>
        <p className="text-muted">Có ghế: BTC xếp sẵn. Để trống cả Khu, Hàng, Ghế: sinh viên tự chọn khi check-in (nếu sự kiện bật chế độ tự chọn).</p>
        <ul className="space-y-1 text-ink">
          <li><b>MSSV</b> · bắt buộc</li>
          <li><b>Họ và tên</b> · bắt buộc</li>
          <li>Lớp hoặc khoa · không bắt buộc</li>
          <li>Email · không bắt buộc</li>
          <li><b>Khu, Hàng, Ghế</b> · điền đủ cả ba hoặc để trống</li>
        </ul>
        <p className="text-muted">Kiểm tra trước khi lưu: trùng MSSV, trùng ghế, thiếu cột hoặc ô trống, vị trí ngoài sơ đồ (khu {s.layout.sections.map((x) => x.name).join(", ")}, {seatsOf(s.layout).length} ghế).</p>
        <button onClick={downloadSample} className="btn-soft px-4 py-2">
          <DownloadIcon className="w-4 h-4" /> File mẫu có lỗi
        </button>
        <a href="/samples/danh-sach-10-sinh-vien.xlsx" download className="btn-soft px-4 py-2 ml-2">
          <DownloadIcon className="w-4 h-4" /> File 10 sinh viên
        </a>
      </aside>
    </div>
  );
}
