import { sb } from "./supabase";

const b64u = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export type PushState = "unsupported" | "needsHome" | "denied" | "off" | "on";

export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return isIos() && !isStandalone() ? "needsHome" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** A step that failed, so the app can say where it stopped. */
export class PushError extends Error { constructor(public step: string, msg: string) { super(msg); } }

const step = <T,>(name: string, p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<T>((_, no) => setTimeout(() => no(new Error("timeout")), ms))])
    .catch((e) => { throw e instanceof PushError ? e : new PushError(name, (e as Error)?.message || String(e)); });

/** The app's service worker, registering it again if the phone lost it. */
async function worker() {
  let reg = await navigator.serviceWorker.getRegistration();
  if (!reg) reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  if (reg.active) return reg;
  return navigator.serviceWorker.ready;
}

/** Asks permission, subscribes this phone and saves it. Throws PushError("denied" | "notSetUp" | step). */
export async function enablePush() {
  // Permission first, straight from the tap, so iPhone shows the prompt.
  const perm = await step("permission", Notification.requestPermission(), 60000);
  if (perm !== "granted") throw new PushError("denied", perm);
  const res = await step("server", fetch("/api/push", { cache: "no-store" }), 10000);
  const r = await res.json().catch(() => ({} as { publicKey?: string }));
  if (!r.publicKey) throw new PushError("notSetUp", "HTTP " + res.status);
  const reg = await step("worker", worker(), 10000);
  let sub = await step("subscribe", reg.pushManager.getSubscription(), 10000);
  if (sub) {
    // re-subscribe if the server key changed
    const cur = sub.options.applicationServerKey;
    if (cur && b64u(cur) !== r.publicKey) { await sub.unsubscribe(); sub = null; }
  }
  if (!sub) sub = await step("subscribe", reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64u(r.publicKey) }), 20000);
  const j = sub.toJSON();
  const { error } = await step("save", Promise.resolve(sb.from("push_subscriptions").upsert({ endpoint: j.endpoint!, p256dh: j.keys!.p256dh, auth: j.keys!.auth })), 15000);
  if (error) throw new PushError("save", error.message);
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

/** Developer: makes new notification keys in this browser (nothing leaves the phone). */
export async function makePushKeys() {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = await crypto.subtle.exportKey("raw", kp.publicKey);
  const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  const secret = b64u(crypto.getRandomValues(new Uint8Array(24)));
  return { publicKey: b64u(pub), privateKey: jwk.d!, secret };
}
