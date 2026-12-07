// Tao file Excel mau 10 sinh vien dung dinh dang import.
import ExcelJS from "exceljs";

const rows = [
  ["52300123", "Nguyễn Văn An", "23050201", "A", 1, 1],
  ["52300145", "Trần Thị Bích Ngọc", "23050201", "A", 1, 2],
  ["52300178", "Lê Hoàng Minh", "23050202", "A", 1, 3],
  ["52300201", "Phạm Thu Hà", "23050202", "A", 2, 1],
  ["52300236", "Võ Quốc Huy", "23040101", "A", 2, 2],
  ["52300259", "Đặng Khánh Linh", "23040101", "B", 1, 1],
  ["52300284", "Huỳnh Gia Bảo", "23H50301", "B", 1, 2],
  ["52300312", "Bùi Ngọc Trâm", "23H50301", "B", 1, 3],
  ["52300347", "Đỗ Minh Khoa", "23070201", "B", 2, 1],
  ["52300369", "Ngô Thị Mai Anh", "23070201", "B", 2, 2],
];

const wb = new ExcelJS.Workbook();
wb.creator = "SeatIn";
const ws = wb.addWorksheet("Danh sach");
ws.columns = [
  { header: "MSSV", key: "mssv", width: 14 },
  { header: "Họ và tên", key: "name", width: 26 },
  { header: "Lớp hoặc khoa", key: "unit", width: 16 },
  { header: "Email", key: "email", width: 32 },
  { header: "Khu", key: "zone", width: 8 },
  { header: "Hàng", key: "row", width: 8 },
  { header: "Ghế", key: "seat", width: 8 },
];
for (const [mssv, name, unit, zone, row, seat] of rows) {
  ws.addRow({ mssv, name, unit, email: `${mssv}@student.tdtu.edu.vn`, zone, row, seat });
}
// MSSV giu dang chu de Excel khong bo so 0 dau hoac doi dinh dang
ws.getColumn("mssv").numFmt = "@";
const header = ws.getRow(1);
header.font = { bold: true, color: { argb: "FFFFFFFF" } };
header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF15489F" } };
header.alignment = { vertical: "middle" };
header.height = 22;
ws.views = [{ state: "frozen", ySplit: 1 }];
ws.autoFilter = { from: "A1", to: "G1" };

const out = process.argv[2] ?? "samples/danh-sach-10-sinh-vien.xlsx";
await wb.xlsx.writeFile(out);
console.log("Đã tạo", out);
