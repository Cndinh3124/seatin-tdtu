"use client";

import type { DemoState, HallLayout, Student } from "./types";
import { formatTime, normalizeName, pad2 } from "./text";
import { seatAt } from "./hall";

export type RowError = { row: number; message: string };
export type ImportResult = { students: Student[]; errors: RowError[]; totalRows: number };

const HEADERS: Record<string, keyof Student> = {
  mssv: "mssv",
  "ma so sinh vien": "mssv",
  "ho va ten": "name",
  "ho ten": "name",
  "lop hoac khoa": "unit",
  lop: "unit",
  khoa: "unit",
  email: "email",
  khu: "zone",
  hang: "row",
  ghe: "seat",
};
const REQUIRED: (keyof Student)[] = ["mssv", "name"];
// cot ghe khong bat buoc: de trong ca ba neu sinh vien se tu chon ghe
const SEAT: (keyof Student)[] = ["zone", "row", "seat"];
const LABEL: Record<string, string> = { mssv: "MSSV", name: "Họ và tên", zone: "Khu", row: "Hàng", seat: "Ghế" };

async function readRows(file: File): Promise<string[][]> {
  const buf = await file.arrayBuffer();
  if (file.name.toLowerCase().endsWith(".csv")) {
    const text = new TextDecoder("utf-8").decode(buf).replace(/^﻿/, "");
    return text
      .split(/\r?\n/)
      .filter((l) => l.trim() !== "")
      .map((l) => l.split(/[,;](?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.replace(/^"|"$/g, "").trim()));
  }
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  const rows: string[][] = [];
  ws.eachRow({ includeEmpty: true }, (row) => {
    const vals = (row.values as unknown[]).slice(1).map((v) => {
      if (v == null) return "";
      if (typeof v === "object" && "text" in (v as object)) return String((v as { text: string }).text).trim();
      if (typeof v === "object" && "result" in (v as object)) return String((v as { result: unknown }).result ?? "").trim();
      return String(v).trim();
    });
    rows.push(vals);
  });
  return rows;
}

export async function parseStudentFile(file: File, layout?: HallLayout): Promise<ImportResult> {
  const rows = await readRows(file);
  const errors: RowError[] = [];
  if (rows.length === 0) return { students: [], errors: [{ row: 1, message: "File trống." }], totalRows: 0 };

  const header = rows[0].map((h) => HEADERS[normalizeName(h)]);
  const missing = REQUIRED.filter((k) => !header.includes(k));
  if (missing.length) {
    return {
      students: [],
      errors: [{ row: 1, message: `Thiếu cột bắt buộc: ${missing.map((m) => LABEL[m]).join(", ")}.` }],
      totalRows: rows.length - 1,
    };
  }

  const students: Student[] = [];
  const seenMssv = new Map<string, number>();
  const seenSeat = new Map<string, number>();

  rows.slice(1).forEach((cells, i) => {
    const rowNo = i + 2;
    if (cells.every((c) => c === "")) return;
    const rec: Record<string, string> = {};
    header.forEach((k, idx) => k && (rec[k] = cells[idx] ?? ""));
    const empty = REQUIRED.filter((k) => !rec[k]);
    if (empty.length) {
      errors.push({ row: rowNo, message: `Ô trống: ${empty.map((m) => LABEL[m]).join(", ")}.` });
      return;
    }
    if (!/^\d{8,10}$/.test(rec.mssv) && !/^[A-Z0-9]{8,10}$/i.test(rec.mssv)) {
      errors.push({ row: rowNo, message: `MSSV "${rec.mssv}" không đúng định dạng.` });
    }
    const prevMssv = seenMssv.get(rec.mssv);
    const filled = SEAT.filter((k) => rec[k]);
    if (filled.length === 0) {
      if (prevMssv) errors.push({ row: rowNo, message: `MSSV ${rec.mssv} trùng với dòng ${prevMssv}.` });
      else seenMssv.set(rec.mssv, rowNo);
      students.push({ mssv: rec.mssv, name: rec.name, unit: rec.unit || undefined, email: rec.email || undefined });
      return;
    }
    if (filled.length < 3) {
      errors.push({ row: rowNo, message: `Thiếu ${SEAT.filter((k) => !rec[k]).map((m) => LABEL[m]).join(", ")}. Điền đủ Khu, Hàng, Ghế hoặc để trống cả ba.` });
      return;
    }
    const row = Number(rec.row);
    const seat = Number(rec.seat);
    const zone = rec.zone.toUpperCase();
    if (!Number.isInteger(row) || !Number.isInteger(seat) || row < 1 || seat < 1) {
      errors.push({ row: rowNo, message: "Hàng và ghế phải là số nguyên dương." });
      return;
    }
    if (layout && !seatAt(layout, `${zone}-${row}-${seat}`)) {
      errors.push({ row: rowNo, message: `Vị trí ${zone}-${row}-${seat} không có trong sơ đồ hội trường.` });
    }
    const prevM = seenMssv.get(rec.mssv);
    if (prevM) errors.push({ row: rowNo, message: `MSSV ${rec.mssv} trùng với dòng ${prevM}.` });
    else seenMssv.set(rec.mssv, rowNo);
    const seatKey = `${zone}-${row}-${seat}`;
    const prevS = seenSeat.get(seatKey);
    if (prevS) errors.push({ row: rowNo, message: `Ghế ${zone}-${pad2(row)}-${pad2(seat)} trùng với dòng ${prevS}.` });
    else seenSeat.set(seatKey, rowNo);

    students.push({ mssv: rec.mssv, name: rec.name, unit: rec.unit || undefined, email: rec.email || undefined, zone, row, seat });
  });

  return { students, errors, totalRows: rows.length - 1 };
}

function download(buf: ArrayBuffer, filename: string) {
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadSample() {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Danh sach");
  ws.addRow(["MSSV", "Họ và tên", "Lớp hoặc khoa", "Email", "Khu", "Hàng", "Ghế"]);
  ws.addRow(["52300123", "Nguyễn Văn An", "23050201", "52300123@student.tdtu.edu.vn", "A", 1, 1]);
  ws.addRow(["52300456", "Trần Thị Bình", "23050201", "", "A", 1, 2]);
  ws.addRow(["52300456", "Lê Minh Châu", "23040101", "", "A", 1, 2]); // loi co y de demo
  ws.addRow(["52300789", "", "23040101", "", "B", 2, 5]);
  ws.getRow(1).font = { bold: true };
  ws.columns.forEach((c) => (c.width = 18));
  download(await wb.xlsx.writeBuffer(), "mau-danh-sach-checkin.xlsx");
}

export async function exportReport(s: DemoState) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const start = new Date(`${s.event.date}T${s.event.start}:00`).getTime();
  const lateAt = start + s.event.lateAfterMinutes * 60_000;

  const total = s.students.length;
  const checked = Object.keys(s.checkins).length;
  const summary = wb.addWorksheet("Tong hop");
  summary.addRows([
    ["Sự kiện", s.event.name],
    ["Hội trường", s.event.hall],
    ["Ngày", s.event.date],
    ["Tổng đăng ký", total],
    ["Đã vào", checked],
    ["Vắng", total - checked],
    ["Tỷ lệ tham dự", `${((checked / Math.max(total, 1)) * 100).toFixed(1)}%`],
    ["Check-in thủ công", Object.values(s.checkins).filter((c) => c.method === "manual").length],
    ["Đến trễ", Object.values(s.checkins).filter((c) => new Date(c.at).getTime() > lateAt).length],
  ]);
  summary.getColumn(1).font = { bold: true };
  summary.getColumn(1).width = 22;
  summary.getColumn(2).width = 40;

  const ws = wb.addWorksheet("Chi tiet");
  ws.addRow(["MSSV", "Họ và tên", "Lớp/khoa", "Khu", "Hàng", "Ghế", "Trạng thái", "Giờ vào", "Cách check-in", "Ghi chú"]);
  for (const st of s.students) {
    const c = s.checkins[st.mssv];
    const late = c && new Date(c.at).getTime() > lateAt;
    ws.addRow([
      st.mssv,
      st.name,
      st.unit ?? "",
      st.zone ?? "",
      st.row ?? "",
      st.seat ?? "",
      c ? "Đã vào" : st.zone ? "Vắng" : "Vắng (chưa có ghế)",
      c ? formatTime(c.at) : "",
      c ? (c.method === "manual" ? `Thủ công (${c.by ?? ""})` : "QR") : "",
      late ? "Trễ" : "",
    ]);
  }
  ws.getRow(1).font = { bold: true };
  ws.columns.forEach((c) => (c.width = 16));
  ws.getColumn(2).width = 26;
  ws.autoFilter = { from: "A1", to: "J1" };

  const log = wb.addWorksheet("Nhat ky");
  log.addRow(["Thời gian", "Người thực hiện", "Hành động", "Chi tiết"]);
  s.audit.forEach((a) => log.addRow([new Date(a.at).toLocaleString("vi-VN"), a.actor, a.action, a.detail]));
  log.getRow(1).font = { bold: true };
  log.columns.forEach((c) => (c.width = 24));

  download(await wb.xlsx.writeBuffer(), `bao-cao-${s.event.id}-${s.event.date}.xlsx`);
}
