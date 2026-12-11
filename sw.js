// SOFT.SIGNAL service worker
// network-first, cache shell + media; supporta "salva offline" e "check"
self.SS_SW = function (cfg) {
  const CORE = "softsignal-" + cfg.id + "-v" + cfg.version;
  const ASSETS = "ss-" + cfg.id + "-assets";
  const MEDIA = /\.(png|jpe?g|gif|webp|svg|ico|mp3|m4a|aac|wav|ogg|opus|mp4|webm|woff2?)$/i;
  const CORE_URLS = (cfg.core || []).map((u) => {
    try { return new URL(u, self.location).href; } catch { return u; }
  });

  self.addEventListener("install", (e) => {
    e.waitUntil(
      caches.open(CORE)
        .then((c) => Promise.all(CORE_URLS.map((u) => c.add(u).catch(() => {}))))
        .then(() => self.skipWaiting())
    );
  });

  self.addEventListener("activate", (e) => {
    e.waitUntil(
      caches.keys()
        .then((ks) =>
          Promise.all(
            ks
              .filter((k) => k.startsWith("softsignal-" + cfg.id + "-") && k !== CORE)
              .map((k) => caches.delete(k))
          )
        )
        .then(() => self.clients.claim())
    );
  });

  async function sliceResponse(req, resp) {
    const buf = await resp.arrayBuffer();
    const size = buf.byteLength;
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") || "");
    let s = 0, e = size - 1;
    if (m) {
      if (m[1] === "" && m[2] !== "") {
        s = Math.max(0, size - parseInt(m[2], 10));
      } else {
        s = parseInt(m[1] || "0", 10);
        if (m[2] !== "") e = Math.min(size - 1, parseInt(m[2], 10));
      }
    }
    if (s >= size || s > e) {
      return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
    }
    return new Response(buf.slice(s, e + 1), {
      status: 206,
      headers: {
        "Content-Type": resp.headers.get("Content-Type") || "application/octet-stream",
        "Content-Range": "bytes " + s + "-" + e + "/" + size,
        "Content-Length": String(e - s + 1),
        "Accept-Ranges": "bytes",
      },
    });
  }

  async function matchAny(url) {
    const abs = (() => { try { return new URL(url, self.location).href; } catch { return url; } })();
    return (
      (await caches.match(abs)) ||
      (await caches.match(url)) ||
      (await caches.match(new Request(abs))) ||
      null
    );
  }

  self.addEventListener("fetch", (e) => {
    const req = e.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    if (req.headers.get("range")) {
      e.respondWith(
        (async () => {
          const hit = await caches.match(new Request(req.url));
          if (hit && hit.status === 200) return sliceResponse(req, hit);
          return fetch(req);
        })()
      );
      return;
    }

    e.respondWith(
      (async () => {
        try {
          const r = await fetch(req);
          if (r && r.status === 200) {
            const cp = r.clone();
            caches.open(MEDIA.test(url.pathname) ? ASSETS : CORE).then((c) => c.put(req, cp)).catch(() => {});
          }
          return r;
        } catch (err) {
          const hit = await caches.match(req);
          if (hit) return hit;
          if (req.mode === "navigate") {
            const idx = (await caches.match("index.html")) || (await caches.match("./"));
            if (idx) return idx;
          }
          return Response.error();
        }
      })()
    );
  });

  self.addEventListener("message", (e) => {
    const d = e.data;
    const port = e.ports && e.ports[0];

    // check: array di URL mancanti (compatibile col banner in index.html)
    if (d === "check" || (d && d.type === "check")) {
      if (!port) return;
      e.waitUntil(
        (async () => {
          const list = Array.from(
            new Set([
              ...CORE_URLS,
              ...((d && d.urls) || []).map((u) => {
                try { return new URL(u, self.location).href; } catch { return u; }
              }),
            ])
          );
          const missing = [];
          for (const u of list) {
            const hit = await matchAny(u);
            if (!hit) {
              try {
                missing.push(new URL(u).pathname.replace(/^\//, "") || u);
              } catch {
                missing.push(u);
              }
            }
          }
          port.postMessage(missing);
        })()
      );
      return;
    }

    // salva offline: scarica l'elenco e mettilo in cache assets
    if (!d || d.type !== "cache-urls" || !port) return;
    e.waitUntil(
      (async () => {
        const urls = Array.from(
          new Set(
            (d.urls || []).map((u) => {
              try { return new URL(u, self.location).href; } catch { return u; }
            })
          )
        );
        const cache = await caches.open(ASSETS);
        let done = 0,
          failed = 0,
          next = 0;
        const worker = async () => {
          while (next < urls.length) {
            const u = urls[next++];
            try {
              const r = await fetch(u, { cache: "no-cache" });
              if (r && r.status === 200) await cache.put(u, r);
              else failed++;
            } catch (err) {
              failed++;
            }
            done++;
            try {
              port.postMessage({ type: "progress", done, total: urls.length, failed });
            } catch {}
          }
        };
        await Promise.all([worker(), worker(), worker()]);
        try {
          port.postMessage({ type: "done", done, total: urls.length, failed });
        } catch {}
      })()
    );
  });
};

// ATTIVA il worker (prima mancava questa chiamata → offline non faceva nulla)
SS_SW({
  id: "soft-signal",
  version: 7,
  core: [
    "./",
    "index.html",
    "app.js",
    "site-config.js",
    "diario-foto.js",
    "suonerie.js",
    "style_mori.css",
    "manifest.json",
    "manifest_mori.json",
    "assets/foto/icon-192.png",
    "assets/foto/icon-512.png",
    "assets/foto/icona-sito.gif",
    "assets/foto/sfondo.jpg",
  ],
});
