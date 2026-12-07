"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createUser, deleteUser, listUsers, randomPassword, ROLE_LABEL, updateUser, useStaff, type Role, type StaffUser } from "@/lib/auth";
import { BrandLink, initials, UserChip } from "@/components/Brand";
import { ArrowRightIcon, CheckIcon, KeyIcon, PlusIcon, SearchIcon, TrashIcon, UsersIcon, XIcon } from "@/components/Icons";

/** Trang quan ly tai khoan BTC: chi admin vao duoc. */
export default function AccountsClient() {
  const user = useStaff();
  const router = useRouter();
  useEffect(() => {
    if (user === null) router.replace("/login");
    else if (user && user.role !== "admin") router.replace("/");
  }, [user, router]);
  if (!user || user.role !== "admin") return <div className="flex-1 min-h-screen bg-paper" />;
  return <Accounts me={user} />;
}

const ROLE_DESC: Record<Role, string> = {
  admin: "Mọi việc: tạo sự kiện, import, sơ đồ, cài đặt, quản lý tài khoản.",
  reception: "Xem số liệu, tìm sinh viên và check-in thủ công tại cửa.",
};

function Accounts({ me }: { me: StaffUser }) {
  const [users, setUsers] = useState<StaffUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<StaffUser | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const reload = useCallback(() => {
    listUsers()
      .then(setUsers)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(reload, [reload]);
  useEffect(() => {
    if (!flash) return;
    // thong bao co mat khau moi thi giu lau hon de kip ghi lai
    const t = setTimeout(() => setFlash(null), flash.includes("Mật khẩu") ? 20000 : 4000);
    return () => clearTimeout(t);
  }, [flash]);

  const needle = q.trim().toLowerCase();
  const shown = (users ?? []).filter((u) => !needle || u.username.includes(needle) || u.name.toLowerCase().includes(needle));
  const admins = users?.filter((u) => u.role === "admin").length ?? 0;

  async function remove(u: StaffUser) {
    if (!confirm(`Xóa tài khoản "${u.username}" (${u.name})? Người này sẽ bị đăng xuất ngay và không đăng nhập lại được.`)) return;
    try {
      await deleteUser(u.username);
      setFlash(`Đã xóa tài khoản ${u.username}.`);
      reload();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  return (
    <div className="flex-1 min-h-screen bg-paper">
      <header className="sticky top-0 z-30 bg-paper/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[4.5rem] flex items-center gap-3">
          <BrandLink sub="Tài khoản BTC" />
          <span className="ml-auto">
            <UserChip user={me} />
          </span>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-3 pb-10">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-body hover:text-hall">
          <ArrowRightIcon className="w-4 h-4 rotate-180" /> Danh sách sự kiện
        </Link>
        <div className="mt-2">
          <h1 className="text-[28px] sm:text-[32px] font-bold leading-tight">Tài khoản Ban tổ chức</h1>
          <p className="mt-1 text-body">Tạo tài khoản cho admin và lễ tân, đổi quyền, đặt lại mật khẩu.</p>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-4 max-w-2xl">
          <Stat hero label="Tổng tài khoản" value={users?.length ?? 0} />
          <Stat label="Admin" value={admins} />
          <Stat label="Lễ tân" value={(users?.length ?? 0) - admins} />
        </div>

        {flash && (
          <p role="status" className="rise mt-5 inline-flex items-center gap-2 rounded-full bg-ok-soft text-ok px-4 py-2 text-sm font-medium">
            <CheckIcon className="w-4 h-4" /> {flash}
          </p>
        )}

        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_23rem] items-start">
          <section className="card p-5" aria-labelledby="list-h">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="list-h" className="text-lg font-semibold">Danh sách tài khoản</h2>
              <div className="relative">
                <label htmlFor="acc-q" className="sr-only">Tìm theo tên hoặc tên đăng nhập</label>
                <SearchIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  id="acc-q"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Tìm tài khoản"
                  className="w-48 rounded-full bg-paper pl-9 pr-3 py-2 text-sm outline-none focus:bg-white focus:shadow-[0_0_0_1.5px_var(--color-hall-bright)]"
                />
              </div>
            </div>

            {error && <p className="mt-4 rounded-2xl bg-bad-soft text-bad px-4 py-3">{error}</p>}

            <div className="mt-4 overflow-x-auto -mx-5">
              <table className="w-full min-w-[36rem] text-left text-[15px]">
                <thead>
                  <tr className="text-xs text-muted bg-paper/70">
                    <th className="font-medium py-2.5 pl-5 pr-3">Người dùng</th>
                    <th className="font-medium py-2.5 px-3">Tên đăng nhập</th>
                    <th className="font-medium py-2.5 px-3">Quyền</th>
                    <th className="font-medium py-2.5 pl-3 pr-5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {!users && !error && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-body">Đang tải…</td>
                    </tr>
                  )}
                  {shown.map((u) => (
                    <tr key={u.username} className="hover:bg-paper/50">
                      <td className="py-3 pl-5 pr-3">
                        <span className="flex items-center gap-3">
                          <span className={`grid place-items-center w-9 h-9 rounded-full text-xs font-bold shrink-0 ${u.role === "admin" ? "bg-hall text-white" : "bg-hall-soft text-hall"}`} aria-hidden>
                            {initials(u.name)}
                          </span>
                          <span className="font-medium">
                            {u.name}
                            {u.username === me.username && <span className="ml-2 text-xs font-medium text-muted">(bạn)</span>}
                          </span>
                        </span>
                      </td>
                      <td className="py-3 px-3 text-body tabular-nums">{u.username}</td>
                      <td className="py-3 px-3">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${u.role === "admin" ? "bg-hall-soft text-hall" : "bg-warn-soft text-warn"}`}>
                          {ROLE_LABEL[u.role]}
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-5">
                        <span className="flex justify-end gap-1.5">
                          <button onClick={() => setEditing(u)} className="btn-soft px-3 py-1.5 text-sm">
                            <KeyIcon className="w-4 h-4" /> Sửa
                          </button>
                          {u.username !== me.username && (
                            <button
                              onClick={() => remove(u)}
                              className="grid place-items-center w-9 h-9 rounded-full text-muted hover:bg-red-soft hover:text-tdt-red"
                              aria-label={`Xóa tài khoản ${u.username}`}
                              title="Xóa tài khoản"
                            >
                              <TrashIcon className="w-4 h-4" />
                            </button>
                          )}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {users && shown.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-body">Không có tài khoản nào khớp.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <CreateForm
            onCreated={(u) => {
              setFlash(`Đã tạo tài khoản ${u.username} (${ROLE_LABEL[u.role]}).`);
              reload();
            }}
          />
        </div>
      </main>

      {editing && (
        <EditDialog
          user={editing}
          isMe={editing.username === me.username}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            setFlash(msg);
            reload();
          }}
        />
      )}
    </div>
  );
}

function Stat({ label, value, hero }: { label: string; value: number; hero?: boolean }) {
  return (
    <div className={`${hero ? "stat-hero" : "card"} p-4`}>
      <p className={`text-sm ${hero ? "text-white/85" : "text-body"}`}>{label}</p>
      <p className="kpi mt-2 text-[28px]">{value}</p>
    </div>
  );
}

/** Chon quyen dang hai nut, kem mo ta ngan. */
function RolePicker({ value, onChange, disabled }: { value: Role; onChange: (r: Role) => void; disabled?: boolean }) {
  return (
    <div>
      <div className="grid grid-cols-2 gap-1 rounded-full bg-paper p-1" role="radiogroup" aria-label="Quyền">
        {(["reception", "admin"] as Role[]).map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={value === r}
            disabled={disabled}
            onClick={() => onChange(r)}
            className={`rounded-full py-2 text-sm font-semibold transition-colors disabled:opacity-60 ${value === r ? "bg-hall text-white shadow-sm" : "text-body hover:text-ink"}`}
          >
            {ROLE_LABEL[r]}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-sm text-muted">{ROLE_DESC[value]}</p>
    </div>
  );
}

/** O mat khau co nut hien / an va nut tao ngau nhien. */
function PasswordField({ id, value, onChange, placeholder }: { id: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="mt-1.5 flex gap-2">
      <div className="relative flex-1">
        <input
          id={id}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="new-password"
          placeholder={placeholder}
          className="field !py-2.5 !text-base pr-14"
        />
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-hall">
          {show ? "Ẩn" : "Hiện"}
        </button>
      </div>
      <button
        type="button"
        onClick={() => {
          onChange(randomPassword());
          setShow(true);
        }}
        className="btn-soft px-3 text-sm shrink-0"
      >
        Tạo ngẫu nhiên
      </button>
    </div>
  );
}

function CreateForm({ onCreated }: { onCreated: (u: StaffUser) => void }) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<Role>("reception");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ username: string; password: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = await createUser({ name: name.trim(), username: username.trim().toLowerCase(), role, password });
      setDone({ username: u.username, password });
      onCreated(u);
      setName("");
      setUsername("");
      setPassword("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-5 lg:sticky lg:top-24" aria-labelledby="create-h">
      <div className="flex items-center gap-3">
        <span className="grid place-items-center w-10 h-10 rounded-full bg-hall-soft text-hall">
          <PlusIcon className="w-5 h-5" />
        </span>
        <div>
          <h2 id="create-h" className="text-lg font-semibold leading-tight">Tạo tài khoản</h2>
          <p className="text-sm text-muted">Cho thành viên BTC hoặc lễ tân</p>
        </div>
      </div>

      {done && (
        <div className="rise mt-4 rounded-2xl bg-ok-soft p-4 text-[15px]">
          <p className="font-semibold text-ok">Đã tạo. Gửi thông tin này cho người dùng:</p>
          <p className="mt-2 text-ink">
            Tên đăng nhập: <b className="tabular-nums">{done.username}</b>
            <br />
            Mật khẩu: <b className="tabular-nums">{done.password}</b>
          </p>
          <p className="mt-2 text-sm text-body">Mật khẩu chỉ hiện lần này. Đăng nhập tại trang /login.</p>
          <button onClick={() => setDone(null)} className="mt-2 text-sm font-semibold text-hall hover:underline">Đã ghi lại</button>
        </div>
      )}

      <form onSubmit={submit} className="mt-4 space-y-4">
        {error && (
          <p role="alert" className="rise flex gap-2 rounded-2xl bg-bad-soft text-bad px-4 py-3 text-[15px] font-medium">
            <XIcon className="w-4 h-4 mt-1" /> {error}
          </p>
        )}
        <label className="block">
          <span className="text-sm font-medium text-body">Tên hiển thị</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder="Lễ tân cửa 2" className="field mt-1.5 !py-2.5 !text-base" />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-body">Tên đăng nhập</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))}
            required
            autoCapitalize="none"
            autoComplete="off"
            placeholder="letan2"
            className="field mt-1.5 !py-2.5 !text-base"
          />
          <span className="mt-1 block text-xs text-muted">Chữ thường không dấu, số, dấu chấm, gạch ngang. 3–32 ký tự.</span>
        </label>
        <div>
          <span className="text-sm font-medium text-body">Quyền</span>
          <div className="mt-1.5">
            <RolePicker value={role} onChange={setRole} />
          </div>
        </div>
        <div>
          <label htmlFor="new-pw" className="text-sm font-medium text-body">Mật khẩu</label>
          <PasswordField id="new-pw" value={password} onChange={setPassword} placeholder="Ít nhất 8 ký tự" />
        </div>
        <button disabled={busy} className="btn-primary w-full py-3">
          <UsersIcon className="w-4 h-4" /> {busy ? "Đang tạo" : "Tạo tài khoản"}
        </button>
      </form>
    </section>
  );
}

/** Hop thoai sua: doi ten, quyen va dat lai mat khau (bo trong thi giu nguyen). */
function EditDialog({ user, isMe, onClose, onSaved }: { user: StaffUser; isMe: boolean; onClose: () => void; onSaved: (msg: string) => void }) {
  const [name, setName] = useState(user.name);
  const [role, setRole] = useState<Role>(user.role);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await updateUser(user.username, {
        ...(name.trim() !== user.name ? { name: name.trim() } : {}),
        ...(role !== user.role ? { role } : {}),
        ...(password ? { password } : {}),
      });
      onSaved(password ? `Đã cập nhật ${user.username}. Mật khẩu mới: ${password}` : `Đã cập nhật ${user.username}.`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form role="dialog" aria-modal="true" aria-labelledby="edit-h" onSubmit={submit} className="rise card w-full max-w-md p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="edit-h" className="text-xl font-semibold">Sửa tài khoản</h2>
            <p className="text-sm text-muted tabular-nums">{user.username}</p>
          </div>
          <button type="button" onClick={onClose} className="grid place-items-center w-9 h-9 rounded-full hover:bg-paper" aria-label="Đóng">
            <XIcon className="w-5 h-5" />
          </button>
        </div>
        {error && <p role="alert" className="rounded-2xl bg-bad-soft text-bad px-4 py-3 text-[15px] font-medium">{error}</p>}
        <label className="block">
          <span className="text-sm font-medium text-body">Tên hiển thị</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} className="field mt-1.5 !py-2.5 !text-base" />
        </label>
        <div>
          <span className="text-sm font-medium text-body">Quyền{isMe && <span className="text-muted font-normal"> · không tự đổi quyền của mình</span>}</span>
          <div className="mt-1.5">
            <RolePicker value={role} onChange={setRole} disabled={isMe} />
          </div>
        </div>
        <div>
          <label htmlFor="edit-pw" className="text-sm font-medium text-body">Đặt lại mật khẩu</label>
          <PasswordField id="edit-pw" value={password} onChange={setPassword} placeholder="Bỏ trống để giữ nguyên" />
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-soft px-5 py-2.5">Hủy</button>
          <button disabled={busy} className="btn-primary px-5 py-2.5">{busy ? "Đang lưu" : "Lưu thay đổi"}</button>
        </div>
      </form>
    </div>
  );
}
