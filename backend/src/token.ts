import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "./config.js";

/** Ma QR xoay vong: HMAC cua ma su kien va khung thoi gian hien tai, chi cap va kiem tra o day. */
function sign(eventId: string, window: number) {
  return createHmac("sha256", config.qrSecret).update(`${eventId}:${window}`).digest("base64url").slice(0, 16);
}

export function windowIndex(rotateSeconds: number, now = Date.now()) {
  return Math.floor(now / (rotateSeconds * 1000));
}

export function currentToken(eventId: string, rotateSeconds: number, now = Date.now()) {
  const w = windowIndex(rotateSeconds, now);
  return { token: sign(eventId, w), expiresAt: (w + 1) * rotateSeconds * 1000 };
}

/** Chap nhan khung hien tai va khung truoc (cho may quet cham). */
export function isTokenValid(eventId: string, rotateSeconds: number, token: string, now = Date.now()) {
  const w = windowIndex(rotateSeconds, now);
  const got = Buffer.from(token);
  return [w, w - 1].some((i) => {
    const want = Buffer.from(sign(eventId, i));
    return want.length === got.length && timingSafeEqual(want, got);
  });
}
