// DIARIO // foto nelle note: scelta, riduzione automatica, anteprima, galleria nelle note, zoom al tocco.
(() => {
  const MAX_LATO = 1600;              // px del lato lungo dopo la riduzione
  const DIARY = "nfc_private_diary_v1";

  // archivio foto in IndexedDB: nelle note resta solo il riferimento "idb:..."
  const DB = "soft_signal_blobs_v1";
  let dbp;
  const apri = () => (dbp ||= new Promise((ok, ko) => {
    const r = indexedDB.open(DB);
    r.onupgradeneeded = () => r.result.createObjectStore("blobs");
    r.onsuccess = () => {
      r.result.onversionchange = () => { r.result.close(); dbp = null; };
      ok(r.result);
    };
    r.onerror = () => ko(r.error);
  }));
  const tx = async (mode, fn) => {
    const db = await apri();
    return new Promise((ok, ko) => {
      const t = db.transaction("blobs", mode), r = fn(t.objectStore("blobs"));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => ko(t.error);
    });
  };
  const metti = async (blob) => {
    const k = `dy_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    await tx("readwrite", (s) => s.put(blob, k));
    navigator.storage?.persist?.();
    return "idb:" + k;
  };
  const urls = new Map();
  const mostra = async (img, ref) => {
    if (!ref.startsWith("idb:")) { img.src = ref; return; }
    if (!urls.has(ref)) {
      const blob = await tx("readonly", (s) => s.get(ref.slice(4)));
      if (!blob) return;
      urls.set(ref, URL.createObjectURL(blob));
    }
    img.src = urls.get(ref);
  };
  let foto = [];

  const st = document.createElement("style");
  st.textContent = `
  .dy-photos{margin:8px 0}
  .dy-photo-preview,.dy-gallery{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
  .dy-photo-preview:empty{display:none}
  .dy-thumb{position:relative;width:78px;height:78px;border:2px solid #2c2f36;border-radius:6px;overflow:hidden;background:#1c1c1c}
  .dy-thumb img{width:100%;height:100%;object-fit:cover;display:block}
  .dy-thumb button{position:absolute;top:2px;right:2px;width:22px;height:22px;border:1px solid #fff;border-radius:50%;background:#9b79e8;color:#fff;font:700 12px/1 "Space Mono",monospace;cursor:pointer;padding:0}
  .dy-gallery{margin:8px 0}
  .dy-gallery img{width:96px;height:96px;object-fit:cover;border:2px solid #2c2f36;border-radius:6px;cursor:zoom-in;display:block}
  .dy-gallery.uno img{width:100%;max-width:320px;height:auto;max-height:340px;object-fit:contain;background:#1c1c1c}
  .dy-blurred .dy-gallery{filter:blur(14px)}
  .dy-blurred.dy-revealed .dy-gallery{filter:none}
  #dyLightbox{position:fixed;inset:0;z-index:300;background:rgba(0,0,0,.88);display:none;align-items:center;justify-content:center;padding:14px}
  #dyLightbox.open{display:flex}
  #dyLightbox img{max-width:100%;max-height:100%;object-fit:contain;border-radius:6px}
  #dyLightbox button{position:absolute;top:12px;right:12px;font:700 12px "Space Mono",monospace;background:#9b79e8;color:#fff;border:1px solid #fff;border-radius:4px;padding:6px 10px;cursor:pointer}`;
  document.head.appendChild(st);

  const lb = document.createElement("div");
  lb.id = "dyLightbox";
  lb.innerHTML = '<button type="button">CLOSE ✕</button><img alt="" />';
  const lbImg = lb.querySelector("img");
  lb.addEventListener("click", () => { lb.classList.remove("open"); lbImg.removeAttribute("src"); });
  document.body.appendChild(lb);
  const zoom = (src) => { lbImg.src = src; lb.classList.add("open"); };

  const save = document.getElementById("saveDiaryBtn");
  const actions = save && save.closest(".diary-actions");
  const input = document.createElement("input");
  input.type = "file"; input.accept = "image/*"; input.multiple = true; input.hidden = true;
  const preview = document.createElement("div");
  preview.className = "dy-photo-preview";
  if (actions) {
    const box = document.createElement("div");
    box.className = "dy-photos";
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "retro-btn"; btn.textContent = "📷 add photos";
    btn.addEventListener("click", () => input.click());
    box.append(btn, input, preview);
    actions.parentNode.insertBefore(box, actions);
  }

  function comprimi(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const k = Math.min(1, MAX_LATO / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        const g = c.getContext("2d");
        g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error("resize failed"))), "image/jpeg", 0.82);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("unreadable image")); };
      img.src = url;
    });
  }

  function disegnaAnteprima() {
    preview.innerHTML = "";
    foto.forEach((src, i) => {
      const t = document.createElement("div"); t.className = "dy-thumb";
      const im = document.createElement("img"); im.alt = ""; mostra(im, src);
      const x = document.createElement("button"); x.type = "button"; x.textContent = "✕"; x.setAttribute("aria-label", "remove photo");
      x.addEventListener("click", () => { foto.splice(i, 1); disegnaAnteprima(); });
      t.append(im, x); preview.appendChild(t);
    });
  }

  input.addEventListener("change", async () => {
    const files = Array.from(input.files || []);
    input.value = "";
    for (const f of files) {
      try { foto.push(await metti(await comprimi(f))); }
      catch { alert("Can't save this photo."); }
    }
    disegnaAnteprima();
  });

  // Funzioni chiamate da app.js
  window.dyFotoGet = () => foto.slice();
  window.dyFotoReset = () => { foto = []; disegnaAnteprima(); };
  window.dyFotoLoad = (arr) => { foto = Array.isArray(arr) ? arr.slice() : []; disegnaAnteprima(); };
  window.dyFotoRender = (card, arr) => {
    if (!Array.isArray(arr) || !arr.length) return;
    const g = document.createElement("div");
    g.className = "dy-gallery" + (arr.length === 1 ? " uno" : "");
    arr.forEach((src) => {
      const im = document.createElement("img"); im.alt = "note photo"; im.loading = "lazy"; mostra(im, src);
      im.addEventListener("click", (ev) => { ev.stopPropagation(); if (card.classList.contains("dy-blurred") && !card.classList.contains("dy-revealed")) return; zoom(im.src); });
      g.appendChild(im);
    });
    const body = card.querySelector(".dy-body");
    if (body && body.nextSibling) card.insertBefore(g, body.nextSibling); else card.appendChild(g);
  };

  // sposta in IndexedDB le foto già salvate nelle vecchie note
  window.addEventListener("load", async () => {
    try {
      const nuove = new Map();
      for (const n of JSON.parse(localStorage.getItem(DIARY) || "[]"))
        for (const s of n.photos || [])
          if (s.startsWith("data:") && !nuove.has(s))
            nuove.set(s, await metti(await (await fetch(s)).blob()));
      if (!nuove.size) return;
      const ora = JSON.parse(localStorage.getItem(DIARY) || "[]");
      ora.forEach((n) => { if (n.photos) n.photos = n.photos.map((s) => nuove.get(s) || s); });
      localStorage.setItem(DIARY, JSON.stringify(ora));
    } catch (e) { console.warn("foto diario non spostate", e); }
  });
})();