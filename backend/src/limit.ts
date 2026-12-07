/**
 * Dem so lan theo khoa (IP, MSSV...) trong mot khoang thoi gian, du max lan thi khoa tam.
 * Giu trong bo nho: khoi dong lai server la het khoa.
 */
type Entry = { n: number; first: number; until?: number };

export function makeLimiter(max: number, windowMinutes: number, lockMinutes: number) {
  const windowMs = windowMinutes * 60_000;
  const lockMs = lockMinutes * 60_000;
  const m = new Map<string, Entry>();

  // don cac muc da het han de bang khong phinh mai
  setInterval(() => {
    const t = Date.now();
    for (const [k, e] of m) if ((e.until ?? 0) < t && e.first + windowMs < t) m.delete(k);
  }, 60_000).unref();

  return {
    /** Thoi diem het khoa, null neu khong bi khoa. */
    lockedUntil(key: string) {
      const u = m.get(key)?.until;
      return u && u > Date.now() ? u : null;
    },
    /** Ghi them mot lan; tra ve thoi diem het khoa neu lan nay lam bi khoa. */
    hit(key: string) {
      const t = Date.now();
      let e = m.get(key);
      if (!e || (e.until ?? 0) > t || e.first + windowMs < t) e = { n: 0, first: t };
      e.n++;
      if (e.n >= max) e = { n: 0, first: t, until: t + lockMs };
      m.set(key, e);
      return e.until ?? null;
    },
    reset(key: string) {
      m.delete(key);
    },
  };
}
