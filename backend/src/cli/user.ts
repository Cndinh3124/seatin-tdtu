// Doi mat khau hoac them tai khoan BTC.
//   Doi mat khau (giu nguyen quyen):  npm run user -- admin mat-khau-moi
//   Them tai khoan le tan:            npm run user -- letan2 mat-khau-moi letan "Le tan cua 2"
//   Them tai khoan admin:             npm run user -- truongbtc mat-khau-moi admin
import { findUserRole, upsertUser, type Role } from "../auth.js";

const USAGE = `Cach dung:
  Doi mat khau:      npm run user -- <ten-dang-nhap> <mat-khau-moi>
  Them tai khoan:    npm run user -- <ten-dang-nhap> <mat-khau> <admin|letan> ["Ten hien thi"]`;

const [rawName, password, rawRole, name] = process.argv.slice(2);
const username = (rawName ?? "").toLowerCase();

if (!username || !password) {
  console.log(USAGE);
  process.exit(1);
}
if (password.length < 8) {
  console.log("Mat khau can it nhat 8 ky tu.");
  process.exit(1);
}

const ROLES: Record<string, Role> = { admin: "admin", letan: "reception", reception: "reception" };
const current = findUserRole(username);
const role = rawRole ? ROLES[rawRole.toLowerCase()] : current;
if (!role) {
  console.log(rawRole ? `Quyen "${rawRole}" khong hop le, chi co: admin, letan.` : `Chua co tai khoan "${username}". Them moi thi ghi ro quyen admin hoac letan.\n\n${USAGE}`);
  process.exit(1);
}

const u = upsertUser(username, role, password, name);
console.log(`${current ? "Da cap nhat" : "Da tao"} tai khoan ${u.username} · quyen ${u.role === "admin" ? "admin" : "le tan"} · ${u.name}`);
