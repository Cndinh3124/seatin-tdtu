"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "./api";

/** admin: moi thao tac. reception (le tan): xem va check-in thu cong. */
export type Role = "admin" | "reception";
export type StaffUser = { username: string; name: string; role: Role };

export const ROLE_LABEL: Record<Role, string> = { admin: "Admin", reception: "Lễ tân" };

/** Tai khoan BTC dang dang nhap: undefined khi dang kiem tra, null khi chua dang nhap. */
export function useStaff() {
  const [user, setUser] = useState<StaffUser | null | undefined>(undefined);
  useEffect(() => {
    let stop = false;
    api
      .get<StaffUser>("/auth/me")
      .then((u) => !stop && setUser(u))
      .catch((e) => !stop && setUser(e instanceof ApiError ? null : undefined));
    return () => {
      stop = true;
    };
  }, []);
  return user;
}

export function login(username: string, password: string) {
  return api.post<StaffUser>("/auth/login", { username, password });
}

export function logout() {
  return api.post("/auth/logout", {});
}

// ---- quan ly tai khoan (chi admin) ----

export type NewUser = StaffUser & { password: string };
export type UserPatch = Partial<Pick<StaffUser, "name" | "role">> & { password?: string };

export const listUsers = () => api.get<StaffUser[]>("/users");
export const createUser = (u: NewUser) => api.post<StaffUser>("/users", u);
export const updateUser = (username: string, patch: UserPatch) => api.patch<StaffUser>(`/users/${encodeURIComponent(username)}`, patch);
export const deleteUser = (username: string) => api.del(`/users/${encodeURIComponent(username)}`);

/** Mat khau ngau nhien 10 ky tu, bo cac ky tu de nham (0/O, 1/l/I). */
export function randomPassword(len = 10) {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => chars[n % chars.length]).join("");
}
