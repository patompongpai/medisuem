/* Medisüem — service worker
   หลักการ: เนื้อหาการแพทย์ต้องใหม่ก่อนเสมอ → มีเน็ตโหลดจากเว็บทุกครั้ง แล้วเก็บสำเนาไว้
   ใช้สำเนาเฉพาะตอนไม่มีเน็ต เซิร์ฟเวอร์ล่ม หรือเน็ตช้าเกิน SLOW ms
   เพิ่มบทใหม่ไม่ต้องแก้ไฟล์นี้ (รายชื่อบทอ่านจาก LESSONS ในหน้าแรก ดู pwa.js) */
"use strict";
const PAGES = "mds-pages";
const FONTS = "mds-fonts";
const SLOW = 4000;
const BASE = new URL("./", self.location).href;
const CORE = ["./", "offline.html", "mds-search.js", "pwa.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon.svg"];

/* กุญแจ cache: Cloudflare Pages ย้าย x/index.html → x/ และ y.html → y จึงให้ทุกแบบชี้กุญแจเดียวกัน
   ต้องตรงกับ keyOf ใน pwa.js */
function keyOf(u) {
  const x = new URL(u, BASE);
  return x.origin + x.pathname.replace(/\/index(\.html)?$/, "/").replace(/\.html$/, "");
}

/* สร้าง response ใหม่ เพราะ response ที่ผ่าน redirect ใช้ตอบการเปิดหน้าไม่ได้ และเพื่อประทับเวลาที่บันทึก */
async function put(cache, url, res) {
  const body = await res.blob();
  await cache.put(keyOf(url), new Response(body, {
    headers: { "Content-Type": res.headers.get("Content-Type") || "", "X-Mds-Saved": String(Date.now()) }
  }));
}

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(PAGES);
    await Promise.all(CORE.map(async (p) => {
      const url = new URL(p, BASE).href;
      const r = await fetch(url, { cache: "no-cache" });
      if (!r.ok) throw new Error(p + " " + r.status);
      await put(c, url, r);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keep = [PAGES, FONTS];
    await Promise.all((await caches.keys()).filter((k) => k.startsWith("mds-") && !keep.includes(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

/* หน้าไหนถูกเปิดจากสำเนา → pwa.js ถามกลับมาเพื่อขึ้นป้ายบอกวันที่ */
const servedFromCopy = new Map();
self.addEventListener("message", (e) => {
  if (e.data === "served" && e.ports[0] && e.source) e.ports[0].postMessage(servedFromCopy.get(e.source.id) || 0);
});

async function fresh(e) {
  const req = e.request, nav = req.mode === "navigate";
  const cache = await caches.open(PAGES);
  const hit = await cache.match(keyOf(req.url));
  const net = fetch(req).then((r) => {
    if (r.ok && r.status === 200 && r.type === "basic") e.waitUntil(put(cache, req.url, r.clone()).catch(() => {}));
    return r;
  });
  const copy = () => {
    if (nav && e.resultingClientId) {
      if (servedFromCopy.size > 50) servedFromCopy.clear();
      servedFromCopy.set(e.resultingClientId, Number(hit.headers.get("X-Mds-Saved")) || 1);
    }
    return hit;
  };
  if (!hit) {
    try { return await net; }
    catch (err) {
      const off = nav && await cache.match(keyOf("offline.html"));
      if (off) return off;
      throw err;
    }
  }
  let timer;
  const slow = new Promise((ok) => { timer = setTimeout(ok, SLOW, null); });
  const r = await Promise.race([net.catch(() => null), slow]);
  clearTimeout(timer);
  e.waitUntil(net.catch(() => {}));
  return r && r.status < 500 ? r : copy();
}

/* ฟอนต์/ไลบรารีภายนอก: ไฟล์ไม่เปลี่ยน ใช้สำเนาก่อน */
async function stable(req) {
  const cache = await caches.open(FONTS);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  const r = await fetch(req.url, { mode: "cors", credentials: "omit" });
  if (r.ok) await cache.put(req.url, r.clone()).catch(() => {});
  return r;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range") || req.headers.has("X-Mds-Save")) return;
  const u = new URL(req.url);
  if (/^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com)$/.test(u.hostname)) { e.respondWith(stable(req)); return; }
  if (!u.href.startsWith(BASE) || /\.pdf$/i.test(u.pathname) || u.pathname.endsWith("/sw.js")) return;
  e.respondWith(fresh(e));
});
