/* Medisüem — ส่วนแอพ (PWA) ใช้ร่วมกันทุกหน้า
   หน้าบทเรียนไม่ต้องใส่แท็กเอง: mds-search.js โหลดไฟล์นี้ให้ · หน้าแรกโหลดตรง ๆ และมีกล่อง #mdsApp */
(function () {
  "use strict";
  if (window.__mdsPwa) return;
  window.__mdsPwa = true;

  var D = document, W = window, N = navigator;
  var BASE = new URL("./", D.currentScript.src).href;
  var PAGES = "mds-pages", DAY = 864e5, K_SAVED = "medisuem-offline";
  /* ไฟล์ที่ไม่ได้อยู่ใน LESSONS แต่บทเรียนต้องใช้ */
  var EXTRA = ["pft/lesson.html", "pft/calc.js", "pft/gli_data.json", "dhf/docs/th-adult.jpg", "dhf/docs/th-child.jpg", "dhf/docs/th-manual.jpg"];

  function head(tag, attrs) {
    var sel = tag + (attrs.rel ? '[rel="' + attrs.rel + '"]' : '[name="' + attrs.name + '"]');
    var el = D.head.querySelector(sel);
    if (el) return el;
    el = D.createElement(tag);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    return D.head.appendChild(el);
  }
  head("link", { rel: "manifest", href: BASE + "manifest.webmanifest" });
  head("link", { rel: "icon", type: "image/svg+xml", href: BASE + "icons/icon.svg" });
  head("link", { rel: "apple-touch-icon", href: BASE + "icons/apple-touch-icon.png" });
  head("meta", { name: "apple-mobile-web-app-title", content: "Medisüem" });
  /* แถบสถานะบนมือถือให้สีเดียวกับพื้นหน้านั้น ทั้งธีมสว่างและมืด */
  var bar = head("meta", { name: "theme-color", content: "#F1F3F7" });
  function tint() {
    var c = getComputedStyle(D.body).backgroundColor;
    if (c && c !== "transparent" && c !== "rgba(0, 0, 0, 0)") bar.setAttribute("content", c);
  }
  tint();
  new MutationObserver(tint).observe(D.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", tint); } catch (e) {}

  /* ต้องดักก่อนทุกอย่าง เพราะเบราว์เซอร์ส่งมาครั้งเดียว */
  var prompt = null, box = D.getElementById("mdsApp"), draw = function () {};
  W.addEventListener("beforeinstallprompt", function (e) { if (!box) return; e.preventDefault(); prompt = e; draw(); });
  W.addEventListener("appinstalled", function () { prompt = null; installed = true; draw(); });

  var installed = matchMedia("(display-mode: standalone)").matches || N.standalone === true;
  var canSave = "serviceWorker" in N && "caches" in W;

  /* ต้องตรงกับ keyOf ใน sw.js */
  function keyOf(u) {
    var x = new URL(u, BASE);
    return x.origin + x.pathname.replace(/\/index(\.html)?$/, "/").replace(/\.html$/, "");
  }
  function save(cache, url) {
    /* X-Mds-Save บอก service worker ให้ปล่อยผ่าน ไม่งั้นตอนเน็ตช้าจะได้สำเนาเก่ากลับมาบันทึกทับ */
    return fetch(url, { cache: "no-cache", headers: { "X-Mds-Save": "1" } }).then(function (r) {
      if (!r.ok) throw new Error(url + " " + r.status);
      return r.blob().then(function (b) {
        return cache.put(keyOf(url), new Response(b, { headers: { "Content-Type": r.headers.get("Content-Type") || "", "X-Mds-Saved": String(Date.now()) } }));
      });
    });
  }
  function thaiDate(ms) { return new Date(ms).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }); }

  if (canSave) {
    var hadWorker = !!N.serviceWorker.controller;
    N.serviceWorker.register(BASE + "sw.js", { scope: BASE, updateViaCache: "none" }).then(function () {
      return N.serviceWorker.ready;
    }).then(function () {
      /* เข้าเว็บครั้งแรก หน้านี้โหลดมาก่อน service worker จึงเก็บเองหนึ่งครั้ง */
      if (!hadWorker) return caches.open(PAGES).then(function (c) { return save(c, location.href.split("#")[0]); });
    }).catch(function () {});

    if (hadWorker) {
      var ch = new MessageChannel();
      ch.port1.onmessage = function (e) { if (e.data) offlineNote(e.data); };
      N.serviceWorker.controller.postMessage("served", [ch.port2]);
    }
  }

  function offlineNote(at) {
    var n = D.createElement("div");
    n.setAttribute("role", "status");
    n.className = "mds-offline";
    n.style.cssText = "position:fixed;left:50%;top:calc(10px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:2147482000;display:flex;align-items:center;gap:10px;width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;padding:8px 8px 8px 14px;border-radius:12px;background:#16213A;color:#fff;font:500 13.5px/1.45 'IBM Plex Sans Thai','Sarabun','Noto Sans Thai',system-ui,sans-serif;box-shadow:0 6px 20px rgba(10,16,30,.35)";
    var t = D.createElement("span");
    t.textContent = "เปิดจากสำเนาในเครื่อง" + (at > 1 ? " บันทึกเมื่อ " + thaiDate(at) : "");
    var b = D.createElement("button");
    b.type = "button"; b.textContent = "ปิด";
    b.style.cssText = "flex:none;min-height:32px;padding:0 12px;border:0;border-radius:8px;background:rgba(255,255,255,.16);color:#fff;font:inherit;cursor:pointer";
    b.onclick = function () { n.remove(); };
    n.append(t, b); D.body.appendChild(n);
  }

  /* ---------- กล่องในหน้าแรก ---------- */
  if (!box) return;
  var ua = N.userAgent;
  var ios = /iPhone|iPad|iPod/.test(ua) || (N.platform === "MacIntel" && N.maxTouchPoints > 1);
  var android = /Android/.test(ua);
  var inLine = /\bLine\//i.test(ua);
  var $ = function (id) { return D.getElementById(id); };
  var bIn = $("mdsInstall"), bSave = $("mdsSave"), how = $("mdsHow"), msg = $("mdsMsg");

  function getSaved() { try { return JSON.parse(localStorage.getItem(K_SAVED) || "null"); } catch (e) { return null; } }
  function setSaved(n) { try { localStorage.setItem(K_SAVED, JSON.stringify({ at: Date.now(), n: n })); } catch (e) {} }

  var busy = false;
  draw = function () {
    bIn.hidden = installed || !(prompt || ios || android);
    if (installed) how.hidden = true;
    bSave.hidden = !canSave;
    box.hidden = bIn.hidden && bSave.hidden;
    if (busy) return;
    var s = getSaved();
    bSave.textContent = s ? "อัปเดตบทที่เก็บไว้" : "เก็บทุกบทไว้อ่านออฟไลน์";
    msg.textContent = s ? "เก็บไว้ในเครื่องแล้ว " + s.n + " บท อัปเดตล่าสุด " + thaiDate(s.at)
      : "ใช้เน็ตราว 4 MB ไม่รวมไฟล์ PDF ของบทไข้เลือดออก";
  };

  bIn.onclick = function () {
    if (prompt) {
      var p = prompt; prompt = null;
      p.prompt(); p.userChoice.then(draw, draw);
      return;
    }
    how.innerHTML = "";
    if (inLine) {
      how.append("ติดตั้งจากในแอพ LINE ไม่ได้ ");
      var a = D.createElement("a");
      a.href = BASE + "?openExternalBrowser=1"; a.textContent = "เปิดในเบราว์เซอร์ของเครื่อง";
      how.append(a, " แล้วกดติดตั้งอีกครั้ง");
    } else if (ios) {
      how.textContent = "แตะปุ่มแชร์ของเบราว์เซอร์ (บางรุ่นอยู่ในเมนู ···) แล้วเลือก “เพิ่มไปยังหน้าจอโฮม” จากนั้นเปิดแอพจากไอคอนใหม่ แล้วค่อยกดเก็บทุกบทไว้อ่านออฟไลน์ในแอพ";
    } else {
      how.textContent = "เปิดเมนูของเบราว์เซอร์ (⋮) แล้วเลือก “ติดตั้งแอป” หรือ “เพิ่มลงในหน้าจอหลัก”";
    }
    how.hidden = false;
  };

  function lessonUrls() {
    /* LESSONS ประกาศในหน้าแรก บทใหม่จึงเข้ามาเอง */
    return typeof LESSONS === "undefined" ? [] : LESSONS.map(function (l) { return l.href; });
  }
  function saveAll(quiet) {
    if (busy) return;
    busy = true;
    var lessons = lessonUrls(), list = lessons.concat(EXTRA, ["./", "mds-search.js", "pwa.js"]);
    var i = 0, done = 0, failed = 0;
    if (!quiet) { bSave.disabled = true; bSave.textContent = "กำลังเก็บ…"; }
    if (!quiet && N.storage && N.storage.persist) N.storage.persist().catch(function () {});
    caches.open(PAGES).then(function (c) {
      function next() {
        if (i >= list.length) return;
        return save(c, new URL(list[i++], BASE).href).catch(function () { failed++; }).then(function () {
          done++;
          if (!quiet) msg.textContent = "เก็บแล้ว " + done + " จาก " + list.length + " ไฟล์";
          return next();
        });
      }
      return Promise.all([next(), next(), next(), next(), next(), next()]);
    }).catch(function () { failed = failed || list.length; }).then(function () {
      busy = false; bSave.disabled = false;
      if (!failed) setSaved(lessons.length);
      draw();
      if (failed && !quiet) msg.textContent = "เก็บไม่สำเร็จ " + failed + " ไฟล์ ตรวจสัญญาณเน็ตหรือพื้นที่ว่างในเครื่อง แล้วกดอีกครั้ง";
    });
  }
  bSave.onclick = function () { saveAll(false); };
  draw();

  /* คนที่เก็บไว้แล้ว: เปิดหน้าแรกตอนมีเน็ต วันละครั้ง ให้สำเนาทุกบทใหม่ตามเว็บ (ไฟล์ที่ไม่เปลี่ยนไม่โหลดซ้ำ) */
  var s = getSaved();
  if (canSave && s && N.onLine && Date.now() - s.at > DAY) setTimeout(function () { saveAll(true); }, 3000);
})();
