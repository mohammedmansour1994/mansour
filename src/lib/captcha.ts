import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt } from "node:crypto";

/**
 * "I'm not a robot" picture check for the sign-in form.
 * The answer travels with the form, encrypted (AES-256-GCM) so the page cannot reveal it,
 * and expires after 10 minutes. Pictures are sent as images, without names in the markup.
 */
// Picture shapes from Lucide (ISC licence), inlined as SVG so no names appear in the page.
const KINDS: { key: string; ar: string; en: string; svg: string }[] = [
  { key: "car", ar: "السيارات", en: "cars", svg: "<path d=\"M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2\"/><circle cx=\"7\" cy=\"17\" r=\"2\"/><path d=\"M9 17h6\"/><circle cx=\"17\" cy=\"17\" r=\"2\"/>" },
  { key: "house", ar: "المنازل", en: "houses", svg: "<path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\"/><path d=\"M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/>" },
  { key: "tree", ar: "الأشجار", en: "trees", svg: "<path d=\"M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0\"/><path d=\"M7 16v6\"/><path d=\"M13 19v3\"/><path d=\"M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5\"/>" },
  { key: "cat", ar: "القطط", en: "cats", svg: "<path d=\"M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7s4.72.23 6.5 2.23A9 9 0 0 1 12 5\"/><path d=\"M8 14v.5\"/><path d=\"M16 14v.5\"/><path d=\"M11.25 16.25h1.5L12 17z\"/>" },
  { key: "plane", ar: "الطائرات", en: "planes", svg: "<path d=\"M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2\"/>" },
  { key: "bike", ar: "الدراجات", en: "bicycles", svg: "<path d=\"M12 17.5v-2.672a2 2 0 0 0-.586-1.414l-2.006-2.006a.5.5 0 0 1 .053-.754l3.116-2.337a.5.5 0 0 1 .716.123l1.113 1.67a2 2 0 0 0 1.664.89H17\"/><circle cx=\"16\" cy=\"5\" r=\"1\" fill=\"currentColor\"/><circle cx=\"18.5\" cy=\"17.5\" r=\"3.5\"/><circle cx=\"5.5\" cy=\"17.5\" r=\"3.5\"/>" },
  { key: "umbrella", ar: "المظلات", en: "umbrellas", svg: "<path d=\"M12 13v7a2 2 0 0 0 4 0\"/><path d=\"M12 2v2\"/><path d=\"M20.992 13a1 1 0 0 0 .97-1.274 10.284 10.284 0 0 0-19.923 0A1 1 0 0 0 3 13z\"/>" },
  { key: "coffee", ar: "أكواب القهوة", en: "coffee cups", svg: "<path d=\"M10 2v2\"/><path d=\"M14 2v2\"/><path d=\"M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1\"/><path d=\"M6 2v2\"/>" },
];
const COLORS = ["#2563eb", "#7c3aed", "#059669", "#d97706", "#db2777", "#0891b2", "#4f46e5", "#dc2626"];
const TTL_MS = 10 * 60 * 1000;

function key() {
  const secret = process.env.CAPTCHA_SECRET || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.CAPTCHA_BUILD_SECRET || "mansour-captcha";
  return createHash("sha256").update(secret).digest();
}

function seal(payload: object) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(payload), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

function open(token: string): { a: number[]; e: number } | null {
  try {
    const buf = Buffer.from(token, "base64url");
    const d = createDecipheriv("aes-256-gcm", key(), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"));
  } catch {
    return null;
  }
}

function shuffle<T>(xs: T[]) {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}

export type Captcha = { token: string; prompt: { ar: string; en: string }; tiles: string[] };

/** A new 3×3 challenge: 3 or 4 tiles of one kind among other kinds. */
export function newCaptcha(): Captcha {
  const target = KINDS[randomInt(KINDS.length)];
  const others = KINDS.filter((k) => k !== target);
  const hits = 3 + randomInt(2);
  const kinds = shuffle([...Array(hits).fill(target), ...Array.from({ length: 9 - hits }, () => others[randomInt(others.length)])]);
  const answer = kinds.flatMap((k, i) => (k === target ? [i] : []));
  const tiles = kinds.map(({ svg }) => {
    const rot = randomInt(41) - 20;
    const color = COLORS[randomInt(COLORS.length)];
    const width = (1.6 + randomInt(6) / 10).toFixed(1);
    const wrapped = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 32 32" width="64" height="64" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><g transform="rotate(${rot} 12 12)">${svg}</g></svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(wrapped).toString("base64")}`;
  });
  return { token: seal({ a: answer, e: Date.now() + TTL_MS }), prompt: { ar: target.ar, en: target.en }, tiles };
}

/** True when the picked tiles are exactly the right ones and the challenge has not expired. */
export function checkCaptcha(token: string, picked: string[]) {
  const data = open(token);
  if (!data || data.e < Date.now()) return false;
  const got = [...new Set(picked.map(Number))].sort((a, b) => a - b);
  return got.length === data.a.length && got.every((v, i) => v === data.a[i]);
}
