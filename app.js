// ==========================================
// HELPER BASE (storage, IndexedDB, immagini)
// ==========================================
const SS_DB_NAME = "soft_signal_blobs_v1";
const SS_DB_STORE = "blobs";

function lsGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function lsSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function flash(el, text) {
  if (!el) return;
  el.textContent = text || "";
}

function openSsDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error("no indexedDB"));
    const req = indexedDB.open(SS_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(SS_DB_STORE)) {
        req.result.createObjectStore(SS_DB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function storeBlob(prefix, blob) {
  const id = `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const db = await openSsDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(SS_DB_STORE, "readwrite");
    tx.objectStore(SS_DB_STORE).put(blob, id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  return `idb:${id}`;
}

async function resolveRef(ref) {
  if (!ref) return "";
  if (!ref.startsWith("idb:")) return ref;
  const id = ref.slice(4);
  const db = await openSsDb();
  const blob = await new Promise((resolve, reject) => {
    const tx = db.transaction(SS_DB_STORE, "readonly");
    const req = tx.objectStore(SS_DB_STORE).get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return blob ? URL.createObjectURL(blob) : "";
}

async function dropRef(ref) {
  if (!ref || !ref.startsWith("idb:")) return;
  const id = ref.slice(4);
  try {
    const db = await openSsDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SS_DB_STORE, "readwrite");
      tx.objectStore(SS_DB_STORE).delete(id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

function fileToImageBlob(file, maxSide = 1600, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("blob error"))), "image/jpeg", quality);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image load error"));
    };
    img.src = url;
  });
}

// INTRO "BOOT" dopo il codice
(() => {
  const lock = document.getElementById("lockScreen");
  if (lock) {
    new MutationObserver((_, ob) => {
      if (!lock.classList.contains("unlocked")) return;
      ob.disconnect();
      const mk = (tag, cls) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        return e;
      };
      const o = mk("div", "boot"),
        lines = [
          "SOFT.SIGNAL v3.0 booting...",
          "carico i ricordi ........ <b>OK</b>",
          "cerco la persona preferita ... <b>trovata ♥</b>",
          "sblocco il portachiavi ... <b>OK</b>",
        ];
      o.innerHTML = '<div id="bt"></div><div class="bar"><i></i></div><small>tocca per saltare</small>';
      document.body.append(o);
      const done = () => {
        o.classList.add("out");
        setTimeout(() => o.remove(), 450);
      };
      o.onclick = done;
      let k = 0;
      const t = setInterval(() => {
        if (k < lines.length) {
          o.querySelector("#bt").innerHTML += lines[k++] + "<br>";
        } else {
          clearInterval(t);
          setTimeout(done, 500);
        }
      }, 520);
      requestAnimationFrame(() => (o.querySelector(".bar i").style.width = "100%"));
    }).observe(lock, { attributes: true, attributeFilter: ["class"] });
  }
})();

  // PWA
  if ("serviceWorker" in navigator && location.protocol.startsWith("http"))
    navigator.serviceWorker.register("sw.js").catch(() => {});

  
// ==========================================
// PIN PERSISTENTE + CAMBIO PIN + STILE INIZIALE
// ==========================================
const STYLE_KEY = "soft_signal_style_v1";
const PIN_RECORD_KEY = "soft_signal_pin_v1";
const SESSION_UNLOCK_KEY = "soft_signal_unlocked_session_v1";

const DEFAULT_STYLE = {
  ownerName: "",
  primaryColor: "#a98bec",
  secondaryColor: "#22b3a0",
  bgMode: "image",
  bgRef: "",
  showPetGif: true,
  showGenshin: false,
};

const lockScreen = document.getElementById("lockScreen");
const lockWinTitle = document.getElementById("lockWinTitle");
const lockWinTag = document.getElementById("lockWinTag");
const firstTimeSetupBox = document.getElementById("firstTimeSetupBox");
const loginPinBox = document.getElementById("loginPinBox");

const setupNameInput = document.getElementById("setupNameInput");
const setupColor1 = document.getElementById("setupColor1");
const setupColor2 = document.getElementById("setupColor2");
const setupBgMode = document.getElementById("setupBgMode");
const setupBgFileWrap = document.getElementById("setupBgFileWrap");
const setupBgFileInput = document.getElementById("setupBgFileInput");
const setupPinInput = document.getElementById("setupPinInput");
const setupPinConfirmInput = document.getElementById("setupPinConfirmInput");
const setupMsg = document.getElementById("setupMsg");
const saveSetupBtn = document.getElementById("saveSetupBtn");

const secretCodeInput = document.getElementById("secretCodeInput");
const unlockBtn = document.getElementById("unlockBtn");
const bakaFlash = document.getElementById("bakaFlash");

const prefModal = document.getElementById("prefModal");
const openPrefBtn = document.getElementById("openPrefBtn");
const closePrefModalBtn = document.getElementById("closePrefModalBtn");
const prefNameInput = document.getElementById("prefNameInput");
const prefColor1 = document.getElementById("prefColor1");
const prefColor2 = document.getElementById("prefColor2");
const prefBgMode = document.getElementById("prefBgMode");
const prefBgFileInput = document.getElementById("prefBgFileInput");
const saveStylePrefBtn = document.getElementById("saveStylePrefBtn");
const curPinChangeInput = document.getElementById("curPinChangeInput");
const newPinChangeInput = document.getElementById("newPinChangeInput");
const confirmPinChangeInput = document.getElementById("confirmPinChangeInput");
const changePinBtn = document.getElementById("changePinBtn");
const prefMsg = document.getElementById("prefMsg");
const siteBrandTitle = document.getElementById("siteBrandTitle");

let bakaTimer = null;
let livePreviewObjectUrl = "";

function setLivePreviewObjectUrl(nextUrl) {
  if (livePreviewObjectUrl && livePreviewObjectUrl !== nextUrl) {
    try {
      URL.revokeObjectURL(livePreviewObjectUrl);
    } catch {}
  }
  livePreviewObjectUrl = nextUrl || "";
}

function formatBrandTitle(rawName) {
  const clean = String(rawName || "").trim();
  if (!clean) return "SOFT.SIGNAL";
  const possessive = /['’]s$/i.test(clean) ? clean : `${clean}'s`;
  return `SOFT.SIGNAL // ${possessive.toUpperCase()}`;
}


function formatShortName(rawName) {
  const clean = String(rawName || "").trim();
  if (!clean) return "SOFT.SIGNAL";
  const possessive = /['’]s$/i.test(clean) ? clean : `${clean}'s`;
  return possessive.toUpperCase();
}

function applyPetVisibility(show) {
  const box = document.getElementById("petGifBox");
  if (!box) return;
  box.classList.toggle("pet-hidden", !show);
}

let genshinScriptRequested = false;
function ensureGenshinTrackerLoaded() {
  if (
    genshinScriptRequested ||
    document.getElementById("gtRoot") ||
    window.__SOFT_GENSHIN_TRACKER__ 
  ) {
    if (typeof window.syncGenshinTheme === "function") window.syncGenshinTheme();
    return;
  }
  genshinScriptRequested = true;
  const s = document.createElement("script");
  s.src = "genshin/genshin.js?v=1";
  s.onload = () => {
    if (typeof window.syncGenshinTheme === "function") window.syncGenshinTheme();
  };
  s.onerror = () => {
    genshinScriptRequested = false;
    const mount = document.getElementById("gt-standalone-mount");
    if (mount && !mount.children.length) {
      const p = document.createElement("p");
      p.className = "helper-text";
      p.textContent = "missing file: put genshin.js inside the genshin/ folder next to index.html.";
      mount.appendChild(p);
    }
  };
  document.body.appendChild(s);
}

function applyGenshinVisibility(show) {
  const enabled = Boolean(show);
  const tabBtn = document.getElementById("genshinTabBtn");
  const panel = document.getElementById("tab-genshin");
  if (tabBtn) {
    tabBtn.classList.toggle("genshin-hidden", !enabled);
    tabBtn.hidden = !enabled;
  }
  if (panel) {
    panel.classList.toggle("genshin-hidden", !enabled);
    panel.hidden = !enabled;
    if (!enabled && panel.classList.contains("active")) {
      document.querySelector('.tab-nav .tab-btn[data-tab="playlist"]')?.click();
    }
  }
  if (enabled && !document.body.classList.contains("is-locked")) {
    ensureGenshinTrackerLoaded();
  }
}

function pushColorsToGameFrames(c1, c2, forceReload) {
  const primary = c1 || DEFAULT_STYLE.primaryColor;
  const secondary = c2 || DEFAULT_STYLE.secondaryColor;
  const payload = { type: "soft-signal-theme", primary, secondary };

  function themedSrc(basePath) {
    const base = String(basePath || "").split("?")[0];
    return `${base}?c1=${encodeURIComponent(primary)}&c2=${encodeURIComponent(secondary)}`;
  }

  const defaults = {
    tamaFrame: "tamagochi/pou_mori.html",
    extraFrame: "games/index.html",
  };

  Object.keys(defaults).forEach((id) => {
    const frame = document.getElementById(id);
    if (!frame) return;

    try {
      frame.contentWindow?.postMessage(payload, "*");
    } catch {}

    try {
      const win = frame.contentWindow;
      if (win && typeof win.SS_APPLY_THEME === "function") {
        win.SS_APPLY_THEME(primary, secondary);
      }
    } catch {}

    try {
      const doc = frame.contentDocument;
      if (doc) {
        let st = doc.getElementById("ss-theme-inject");
        if (!st) {
          st = doc.createElement("style");
          st.id = "ss-theme-inject";
          (doc.head || doc.documentElement).appendChild(st);
        }
        st.textContent =
          `:root{--pink:${primary};--green:${secondary};--rm-accent:${primary};--lcd-bg:${secondary};}` +
          `body,html{background:${secondary}!important;}`;
      }
    } catch {}

    const cur = frame.getAttribute("src") || defaults[id];
    const base = cur.split("?")[0] || defaults[id];
    const next = themedSrc(base);
    const curC1 = decodeURIComponent((cur.match(/[?&]c1=([^&]*)/) || [])[1] || "");
    const curC2 = decodeURIComponent((cur.match(/[?&]c2=([^&]*)/) || [])[1] || "");
    if (forceReload || curC1 !== primary || curC2 !== secondary) {
      // aggiorna src solo se i colori sono cambiati (o al primo set)
      if (frame.getAttribute("src") !== next) {
        frame.setAttribute("src", next);
      }
    }
  });
}

// i giochi dentro iframe possono chiedere i colori
window.addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.type !== "soft-signal-theme-request") return;
  const st = { ...DEFAULT_STYLE, ...lsGet(STYLE_KEY, DEFAULT_STYLE) };
  try {
    e.source?.postMessage(
      { type: "soft-signal-theme", primary: st.primaryColor, secondary: st.secondaryColor },
      "*"
    );
  } catch {}
});

let dynamicManifestUrl = "";
function updateDynamicManifest(styleCfg) {
  const cfg = { ...DEFAULT_STYLE, ...(styleCfg || {}) };
  const shortName = formatShortName(cfg.ownerName);
  const fullName = cfg.ownerName
    ? `SOFT.SIGNAL // ${shortName}`
    : "SOFT.SIGNAL";
  const manifest = {
    name: fullName,
    short_name: shortName,
    start_url: "./",
    scope: "./",
    display: "standalone",
    background_color: cfg.secondaryColor || "#22b3a0",
    theme_color: cfg.primaryColor || "#a98bec",
    icons: [
      { src: "assets/foto/icon-192.png", sizes: "192x192", type: "image/png" },
      {
        src: "assets/foto/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any maskable",
      },
    ],
  };
  try {
    const blob = new Blob([JSON.stringify(manifest)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.getElementById("appManifestLink") || document.querySelector('link[rel="manifest"]');
    if (link) {
      if (dynamicManifestUrl) {
        try { URL.revokeObjectURL(dynamicManifestUrl); } catch {}
      }
      dynamicManifestUrl = url;
      link.setAttribute("href", url);
    }
  } catch {}
  const appleTitle = document.getElementById("appleAppTitle");
  if (appleTitle) appleTitle.setAttribute("content", shortName);
  const themeMeta = document.getElementById("themeColorMeta");
  if (themeMeta) themeMeta.setAttribute("content", cfg.primaryColor || "#a98bec");
}


function paintBackground(bgValue) {
  document.body.style.background = bgValue;
  if (lockScreen) lockScreen.style.background = bgValue;
}

async function applyStyleConfig(styleCfg) {
  const cfg = { ...DEFAULT_STYLE, ...(styleCfg || {}) };
  const c1 = cfg.primaryColor;
  const c2 = cfg.secondaryColor;
  const rootStyle = document.documentElement.style;

  if (c1) {
    rootStyle.setProperty("--pink", c1);
    rootStyle.setProperty("--rm-accent", c1);
  }
  if (c2) {
    rootStyle.setProperty("--green", c2);
    rootStyle.setProperty("--lcd-bg", c2);
    rootStyle.setProperty("--rm-next-bg", c2);
    rootStyle.setProperty("--bg-fallback", c2);
  }

  const brandText = formatBrandTitle(cfg.ownerName);
  if (siteBrandTitle) siteBrandTitle.textContent = brandText;
  document.title = brandText;
  updateDynamicManifest(cfg);
  applyPetVisibility(cfg.showPetGif !== false);
  applyGenshinVisibility(cfg.showGenshin === true);
  if (typeof window.syncGenshinTheme === "function") window.syncGenshinTheme();
  pushColorsToGameFrames(c1 || DEFAULT_STYLE.primaryColor, c2 || DEFAULT_STYLE.secondaryColor, false);

  if (cfg.bgMode === "color" && c1 && c2) {
    setLivePreviewObjectUrl("");
    paintBackground(`linear-gradient(135deg, ${c1}, ${c2})`);
    return;
  }

  if (cfg.bgMode === "custom-image" && cfg.bgRef) {
    try {
      const resolved = await resolveRef(cfg.bgRef);
      if (resolved) {
        if (resolved.startsWith("blob:")) setLivePreviewObjectUrl(resolved);
        paintBackground(`url("${resolved}") center / cover fixed no-repeat`);
        return;
      }
    } catch (err) {
      console.warn("Error loading saved background:", err);
    }
  }

  setLivePreviewObjectUrl("");
  paintBackground(`url("assets/foto/sfondo.jpg") center / cover fixed no-repeat`);
}

function previewSetupStyleLive() {
  const c1 = setupColor1?.value || DEFAULT_STYLE.primaryColor;
  const c2 = setupColor2?.value || DEFAULT_STYLE.secondaryColor;
  const mode = setupBgMode?.value || "image";
  const root = document.documentElement.style;

  root.setProperty("--pink", c1);
  root.setProperty("--rm-accent", c1);
  root.setProperty("--green", c2);
  root.setProperty("--lcd-bg", c2);
  root.setProperty("--rm-next-bg", c2);
  root.setProperty("--bg-fallback", c2);

  if (mode === "custom-image" && setupBgFileInput?.files?.[0]) {
    const tempUrl = URL.createObjectURL(setupBgFileInput.files[0]);
    setLivePreviewObjectUrl(tempUrl);
    paintBackground(`url("${tempUrl}") center / cover fixed no-repeat`);
    return;
  }

  if (mode === "color") {
    setLivePreviewObjectUrl("");
    paintBackground(`linear-gradient(135deg, ${c1}, ${c2})`);
    return;
  }

  setLivePreviewObjectUrl("");
  paintBackground(`url("assets/foto/sfondo.jpg") center / cover fixed no-repeat`);
}

function cyrb53Hash(str) {
  let h1 = 0xdeadbeef,
    h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

async function computePinHash(salt, pinValue) {
  const payload = `${salt}:${pinValue}`;
  if (window.crypto && window.crypto.subtle && window.isSecureContext !== false) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return cyrb53Hash(payload);
}

function getSavedPinRecord() {
  const rec = lsGet(PIN_RECORD_KEY, null);
  return rec && typeof rec === "object" && rec.hash && rec.salt ? rec : null;
}

async function saveNewPin(pinValue) {
  const salt = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const hash = await computePinHash(salt, pinValue);
  return lsSet(PIN_RECORD_KEY, { salt, hash });
}

async function verifySavedPin(pinValue) {
  const rec = getSavedPinRecord();
  if (!rec) return false;
  const candidate = await computePinHash(rec.salt, pinValue);
  return candidate === rec.hash;
}

function applyUnlockedState() {
  document.body.classList.remove("is-locked");
  if (lockScreen) {
    lockScreen.classList.add("unlocked");
    lockScreen.style.display = "none";
  }
  const st = { ...DEFAULT_STYLE, ...lsGet(STYLE_KEY, DEFAULT_STYLE) };
  if (st.showGenshin === true) applyGenshinVisibility(true);
}

function syncLockScreenMode() {
  const hasPin = Boolean(getSavedPinRecord());
  if (firstTimeSetupBox) firstTimeSetupBox.hidden = hasPin;
  if (loginPinBox) loginPinBox.hidden = !hasPin;
  if (lockWinTitle) lockWinTitle.textContent = hasPin ? "◈ ACCESS_PIN.EXE" : "◈ FIRST_SETUP.EXE";
  if (lockWinTag) lockWinTag.textContent = hasPin ? "LOCKED" : "SETUP";
}

function triggerBaka() {
  if (!bakaFlash) return;
  bakaFlash.classList.add("show");
  clearTimeout(bakaTimer);
  bakaTimer = setTimeout(() => {
    bakaFlash.classList.remove("show");
  }, 2000);
}

async function tryUnlock() {
  if (!secretCodeInput) return;
  const val = secretCodeInput.value.trim();
  if (await verifySavedPin(val)) {
    clearTimeout(bakaTimer);
    if (bakaFlash) bakaFlash.classList.remove("show");
    try {
      sessionStorage.setItem(SESSION_UNLOCK_KEY, "1");
    } catch {}
    applyUnlockedState();
  } else {
    secretCodeInput.value = "";
    secretCodeInput.focus();
    triggerBaka();
  }
}

setupColor1?.addEventListener("input", previewSetupStyleLive);
setupColor2?.addEventListener("input", previewSetupStyleLive);
setupBgFileInput?.addEventListener("change", previewSetupStyleLive);
setupBgMode?.addEventListener("change", () => {
  if (setupBgFileWrap) setupBgFileWrap.hidden = setupBgMode.value !== "custom-image";
  previewSetupStyleLive();
});

saveSetupBtn?.addEventListener("click", async () => {
  const pinVal = (setupPinInput?.value || "").trim();
  const pinConfirm = (setupPinConfirmInput?.value || "").trim();
  if (!/^\d{4,6}$/.test(pinVal)) {
    return flash(setupMsg, "enter a PIN with 4–6 digits");
  }
  if (pinVal !== pinConfirm) {
    return flash(setupMsg, "the two PINs don't match");
  }

  saveSetupBtn.disabled = true;
  try {
    const currentStyle = { ...DEFAULT_STYLE, ...lsGet(STYLE_KEY, DEFAULT_STYLE) };
    const bgMode = setupBgMode?.value || "image";
    let bgRef = currentStyle.bgRef || "";

    if (bgMode === "custom-image") {
      const file = setupBgFileInput?.files?.[0];
      if (!file) {
        saveSetupBtn.disabled = false;
        return flash(setupMsg, "choose a background image");
      }
      const blob = await fileToImageBlob(file, 1600, 0.85);
      const newRef = await storeBlob("bg", blob);
      if (bgRef && bgRef !== newRef) dropRef(bgRef);
      bgRef = newRef;
    }

    const nextStyle = {
      ownerName: (setupNameInput?.value || "").trim(),
      primaryColor: setupColor1?.value || DEFAULT_STYLE.primaryColor,
      secondaryColor: setupColor2?.value || DEFAULT_STYLE.secondaryColor,
      bgMode,
      bgRef,
      showPetGif: true,
      showGenshin: Boolean(currentStyle.showGenshin),
    };

    const savedStyleOk = lsSet(STYLE_KEY, nextStyle);
    const savedPinOk = await saveNewPin(pinVal);
    if (!savedStyleOk || !savedPinOk) {
      saveSetupBtn.disabled = false;
      return flash(setupMsg, "can't save in this browser/mode");
    }

    await applyStyleConfig(nextStyle);
    try {
      sessionStorage.setItem(SESSION_UNLOCK_KEY, "1");
    } catch {}
    applyUnlockedState();
  } catch (err) {
    console.error("Errore salvataggio setup:", err);
    flash(setupMsg, "error while saving");
  }
  saveSetupBtn.disabled = false;
});

unlockBtn?.addEventListener("click", tryUnlock);
secretCodeInput?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") tryUnlock();
});

function openPrefModal() {
  if (!prefModal) return;
  document.body.classList.add("pref-modal-open");
  const st = { ...DEFAULT_STYLE, ...lsGet(STYLE_KEY, DEFAULT_STYLE) };
  if (prefNameInput) prefNameInput.value = st.ownerName || "";
  if (prefColor1) prefColor1.value = st.primaryColor || DEFAULT_STYLE.primaryColor;
  if (prefColor2) prefColor2.value = st.secondaryColor || DEFAULT_STYLE.secondaryColor;
  if (prefBgMode) prefBgMode.value = st.bgMode || "image";
  if (prefBgFileInput) prefBgFileInput.value = "";
  const showPet = document.getElementById("prefShowPetGif");
  if (showPet) showPet.checked = st.showPetGif !== false;
  const showGenshin = document.getElementById("prefShowGenshin");
  if (showGenshin) showGenshin.checked = st.showGenshin === true;
  if (curPinChangeInput) curPinChangeInput.value = "";
  if (newPinChangeInput) newPinChangeInput.value = "";
  if (confirmPinChangeInput) confirmPinChangeInput.value = "";
  if (prefMsg) prefMsg.textContent = "";
  prefModal.classList.remove("hidden");
}

function closePrefModal() {
  if (prefModal) prefModal.classList.add("hidden");
  document.body.classList.remove("pref-modal-open");
}

openPrefBtn?.addEventListener("click", openPrefModal);
closePrefModalBtn?.addEventListener("click", closePrefModal);
prefModal?.addEventListener("click", (e) => {
  if (e.target === prefModal) closePrefModal();
});

saveStylePrefBtn?.addEventListener("click", async () => {
  const prev = { ...DEFAULT_STYLE, ...lsGet(STYLE_KEY, DEFAULT_STYLE) };
  const bgMode = prefBgMode?.value || "image";
  let bgRef = prev.bgRef || "";

  const file = prefBgFileInput?.files?.[0];
  if (file) {
    const blob = await fileToImageBlob(file, 1600, 0.85);
    const newRef = await storeBlob("bg", blob);
    if (bgRef && bgRef !== newRef) dropRef(bgRef);
    bgRef = newRef;
  }

  const showPetEl = document.getElementById("prefShowPetGif");
  const showGenshinEl = document.getElementById("prefShowGenshin");
  const updated = {
    ownerName: (prefNameInput?.value || "").trim(),
    primaryColor: prefColor1?.value || DEFAULT_STYLE.primaryColor,
    secondaryColor: prefColor2?.value || DEFAULT_STYLE.secondaryColor,
    bgMode,
    bgRef,
    showPetGif: showPetEl ? !!showPetEl.checked : true,
    showGenshin: showGenshinEl ? !!showGenshinEl.checked : false,
  };

  lsSet(STYLE_KEY, updated);
  await applyStyleConfig(updated);
  pushColorsToGameFrames(updated.primaryColor, updated.secondaryColor, true);
  if (prefBgFileInput) prefBgFileInput.value = "";
  flash(prefMsg, "style saved ✓");
});

document.getElementById("prefShowGenshin")?.addEventListener("change", (e) => {
  const enabled = Boolean(e.target.checked);
  const prev = { ...DEFAULT_STYLE, ...lsGet(STYLE_KEY, DEFAULT_STYLE) };
  lsSet(STYLE_KEY, { ...prev, showGenshin: enabled });
  applyGenshinVisibility(enabled);
  flash(prefMsg, enabled ? "genshin tracker enabled ✓" : "genshin tracker hidden ✓");
});

changePinBtn?.addEventListener("click", async () => {
  const curVal = (curPinChangeInput?.value || "").trim();
  const nextVal = (newPinChangeInput?.value || "").trim();
  const confVal = (confirmPinChangeInput?.value || "").trim();

  if (!(await verifySavedPin(curVal))) {
    return flash(prefMsg, "current PIN is invalid");
  }
  if (!/^\d{4,6}$/.test(nextVal)) {
    return flash(prefMsg, "the new PIN must be 4–6 digits");
  }
  if (nextVal !== confVal) {
    return flash(prefMsg, "new PIN confirmation doesn't match");
  }

  await saveNewPin(nextVal);
  curPinChangeInput.value = "";
  newPinChangeInput.value = "";
  confirmPinChangeInput.value = "";
  flash(prefMsg, "PIN updated ✓");
});


const resetPinBtn = document.getElementById("resetPinBtn");
resetPinBtn?.addEventListener("click", async () => {
  const curVal = (curPinChangeInput?.value || "").trim();
  if (!(await verifySavedPin(curVal))) {
    return flash(prefMsg, "enter the current PIN to reset it");
  }
  if (!confirm("Are you sure? This clears the PIN and you'll do setup again next time.")) return;
  try {
    localStorage.removeItem(PIN_RECORD_KEY);
    sessionStorage.removeItem(SESSION_UNLOCK_KEY);
  } catch {}
  flash(prefMsg, "PIN reset — reloading…");
  setTimeout(() => location.reload(), 700);
});

// Orologio live sincronizzato
(function initLiveClock() {
  const el = document.getElementById("liveClock");
  if (!el) return;
  const tick = () => {
    const now = new Date();
    try {
      el.textContent = now.toLocaleTimeString("it-IT", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    } catch {
      const h = String(now.getHours()).padStart(2, "0");
      const m = String(now.getMinutes()).padStart(2, "0");
      el.textContent = `${h}:${m}`;
    }
  };
  tick();
  setInterval(tick, 1000);
})();

// Re-push theme into game iframes when they load
["tamaFrame", "extraFrame"].forEach((id) => {
  const frame = document.getElementById(id);
  frame?.addEventListener("load", () => {
    const st = { ...DEFAULT_STYLE, ...lsGet(STYLE_KEY, DEFAULT_STYLE) };
    pushColorsToGameFrames(st.primaryColor, st.secondaryColor);
  });
});

(async function initAuthAndStyle() {
  const savedStyle = { ...DEFAULT_STYLE, ...lsGet(STYLE_KEY, DEFAULT_STYLE) };
  await applyStyleConfig(savedStyle);
  syncLockScreenMode();

  try {
    if (getSavedPinRecord() && sessionStorage.getItem(SESSION_UNLOCK_KEY) === "1") {
      applyUnlockedState();
      return;
    }
  } catch {}

  if (getSavedPinRecord() && secretCodeInput) {
    secretCodeInput.focus();
  } else if (setupNameInput) {
    setupNameInput.focus();
  }
})();

// ==========================================
// CAMBIO SCHEDE (MP3, MEMORIES, GAMES, DIARY, BOX)
// ==========================================
(function initTabsFallback() {
  const tabButtons = Array.from(document.querySelectorAll(".tab-nav .tab-btn[data-tab]"));
  const panels = Array.from(document.querySelectorAll("main.viewport .panel"));
  const channelLabel = document.getElementById("activeChannelName");

  const channelMap = {
    playlist: "MP3.EXE",
    memories: "GALLERY.DIR",
    arcade: "ARCADE.ROM",
    diary: "DIARY.LOG",
    box: "TOOLBOX.DIR",
    genshin: "GENSHIN.EXE",
  };

  if (!tabButtons.length || !panels.length) return;

  function activateTab(tabName) {
    if (!tabName) return;

    tabButtons.forEach((btn) => {
      const isMatch = btn.getAttribute("data-tab") === tabName;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    });

    panels.forEach((panel) => {
      const isMatch = panel.id === `tab-${tabName}`;
      panel.classList.toggle("active", isMatch);
    });

    if (channelLabel && channelMap[tabName]) {
      channelLabel.textContent = channelMap[tabName];
    }
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const targetTab = btn.getAttribute("data-tab");
      if (targetTab === "genshin" && btn.classList.contains("active")) {
        if (typeof window.resetGenshinTracker === "function") window.resetGenshinTracker();
        return;
      }
      activateTab(targetTab);
      if (targetTab === "genshin" && typeof window.syncGenshinTheme === "function") {
        window.syncGenshinTheme();
      }
    });
  });

  const initiallyActive = tabButtons.find((b) => b.classList.contains("active"));
  activateTab(initiallyActive ? initiallyActive.getAttribute("data-tab") : "playlist");
})();

// ==========================================
// SOTTOTAB BOX + ARCADE + RIMOZIONE FILTRO MOOD DIARY
// ==========================================
(function initSubTabsAndDiaryFilter() {
  // 2. Sottotab di BOX (TODO, SITES, LUOGHI, SUONERIE)
  const boxButtons = Array.from(document.querySelectorAll("#boxSwitcher [data-box]"));
  const boxSections = Array.from(document.querySelectorAll("#tab-box .box-sec"));

  function activateBox(boxName) {
    if (!boxName) return;
    boxButtons.forEach((btn) => {
      const active = btn.getAttribute("data-box") === boxName;
      btn.classList.toggle("active-sub", active);
      btn.setAttribute("aria-selected", String(active));
    });
    boxSections.forEach((sec) => {
      const active = sec.id === `box-${boxName}`;
      sec.classList.toggle("active", active);
      sec.hidden = !active;
      sec.style.display = active ? "block" : "none";
    });
  }

  boxButtons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      activateBox(btn.getAttribute("data-box"));
    });
  });

  if (boxButtons.length && boxSections.length) {
    const currentBox = boxButtons.find((b) => b.classList.contains("active-sub"))?.getAttribute("data-box") || "todo";
    activateBox(currentBox);
  }

  // 3. Sottotab di ARCADE (PAC-MAN, TAMAGOTCHI, GIOCHI EXTRA)
  const gameButtons = Array.from(document.querySelectorAll(".arcade-switcher [data-game]"));
  const gameBoxes = Array.from(document.querySelectorAll("#tab-arcade .game-box"));

  function activateGame(gameName) {
    if (!gameName) return;
    gameButtons.forEach((btn) => {
      const active = btn.getAttribute("data-game") === gameName;
      btn.classList.toggle("active-sub", active);
      btn.classList.remove("orange-accent", "black-accent");
    });
    gameBoxes.forEach((box) => {
      const active = box.id === `game-${gameName}`;
      box.classList.toggle("active-game", active);
      box.hidden = !active;
      box.style.display = active ? "block" : "none";
    });
  }

  gameButtons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      activateGame(btn.getAttribute("data-game"));
    });
  });

  (() => {
    const backBtn = document.getElementById("backToGamesBtn");
    const extraFrame = document.getElementById("extraFrame");
    if (!backBtn || !extraFrame) return;

    // Rimuove eventuali listener vecchi sostituendo il bottone
    const freshBtn = backBtn.cloneNode(true);
    backBtn.replaceWith(freshBtn);

    freshBtn.addEventListener("click", (e) => {
      e.preventDefault();
      try {
        extraFrame.contentWindow.postMessage({ type: "reset-extra-home" }, "*");
      } catch {}

      try {
        const win = extraFrame.contentWindow;
        const baseSrc = extraFrame.getAttribute("src") || "games/index.html";
        if (win && win.location && win.location.origin === window.location.origin) {
          win.location.replace(baseSrc);
        } else {
          extraFrame.src = baseSrc;
        }
      } catch {
        extraFrame.src = "games/index.html";
      }
    });
  })();

  if (gameButtons.length && gameBoxes.length) {
    const currentGame =
      gameButtons.find((b) => b.classList.contains("active-sub"))?.getAttribute("data-game") || "pacman";
    activateGame(currentGame);
  }
})();

// ==========================================
// LUOGHI / MAPPE LIBERE (SENZA IFRAME)
// ==========================================
(function initCustomPlaces() {
  const PLACES_KEY = "soft_signal_custom_places_v1";
  const plusBtn = document.getElementById("placePlusBtn");
  const addPanel = document.getElementById("placeAddPanel");
  const titleInput = document.getElementById("placeTitleInput");
  const urlInput = document.getElementById("placeUrlInput");
  const noteInput = document.getElementById("placeNoteInput");
  const addBtn = document.getElementById("placeAddBtn");
  const msgEl = document.getElementById("placeMsg");
  const listEl = document.getElementById("placesList");

  if (!listEl) return;

  let places = lsGet(PLACES_KEY, []);
  if (!Array.isArray(places)) places = [];

  function normalizeUrl(raw) {
    const clean = String(raw || "").trim();
    if (!clean) return "";
    if (/^https?:\/\//i.test(clean)) return clean;
    return `https://${clean}`;
  }

  function savePlaces() {
    lsSet(PLACES_KEY, places);
  }

  function renderPlaces() {
    listEl.innerHTML = "";
    if (!places.length) {
      const empty = document.createElement("p");
      empty.className = "helper-text";
      empty.textContent = "no maps saved yet: press +.";
      listEl.appendChild(empty);
      return;
    }

    places.forEach((item, idx) => {
      const card = document.createElement("div");
      card.className = "todo-item";

      const main = document.createElement("div");
      main.className = "todo-main";

      const title = document.createElement("div");
      title.className = "todo-title";
      title.style.fontWeight = "700";
      title.textContent = item.title || "mappa wout title";

      const link = document.createElement("a");
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "retro-btn small-btn pink-accent";
      link.style.display = "inline-block";
      link.style.marginTop = "6px";
      link.style.textDecoration = "none";
      link.textContent = "↗ open map";

      main.append(title);
      if (item.note) {
        const note = document.createElement("div");
        note.className = "todo-note";
        note.textContent = item.note;
        main.append(note);
      }
      main.append(link);

      const side = document.createElement("div");
      side.className = "todo-side";

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "delete-note-btn";
      delBtn.textContent = "✕";
      delBtn.setAttribute("aria-label", "delete map");
      delBtn.addEventListener("click", () => {
        places.splice(idx, 1);
        savePlaces();
        renderPlaces();
      });

      side.appendChild(delBtn);
      card.append(main, side);
      listEl.appendChild(card);
    });
  }

  if (plusBtn && addPanel) {
    plusBtn.addEventListener("click", () => {
      const nextOpen = addPanel.hidden;
      addPanel.hidden = !nextOpen;
      plusBtn.classList.toggle("open", nextOpen);
      plusBtn.setAttribute("aria-expanded", String(nextOpen));
      if (nextOpen) titleInput?.focus();
    });
  }

  addBtn?.addEventListener("click", () => {
    const title = (titleInput?.value || "").trim();
    const url = normalizeUrl(urlInput?.value || "");
    const note = (noteInput?.value || "").trim();

    if (!title && !url) {
      return flash(msgEl, "enter at least a name or a link.");
    }
    if (!url) {
      return flash(msgEl, "enter a valid link.");
    }

    places.unshift({
      id: Date.now().toString(36),
      title: title || url,
      url,
      note,
    });
    savePlaces();
    renderPlaces();

    if (titleInput) titleInput.value = "";
    if (urlInput) urlInput.value = "";
    if (noteInput) noteInput.value = "";
    flash(msgEl, "mappa salvata ✓");
  });

  renderPlaces();
})();

// WIDGET GIF TRASCINABILE
const boxEl = document.getElementById("petGifBox");
const POS_KEY = "soft_signal_pet_gif_pos_v1";

function clampPos(left, top) {
  if (!boxEl) return { left: 14, top: 14 };
  const rect = boxEl.getBoundingClientRect();
  const w = rect.width || 92;
  const h = rect.height || 92;
  const maxLeft = Math.max(6, window.innerWidth - w - 6);
  const maxTop = Math.max(6, window.innerHeight - h - 6);
  return {
    left: Math.min(maxLeft, Math.max(6, left)),
    top: Math.min(maxTop, Math.max(6, top)),
  };
}

function setBoxPosition(left, top, save = true) {
  if (!boxEl) return;
  const pos = clampPos(left, top);
  boxEl.style.left = `${pos.left}px`;
  boxEl.style.top = `${pos.top}px`;
  boxEl.style.right = "auto";
  boxEl.style.bottom = "auto";
  if (save) {
    try {
      localStorage.setItem(POS_KEY, JSON.stringify(pos));
    } catch {}
  }
}

try {
  const savedPos = JSON.parse(localStorage.getItem(POS_KEY) || "null");
  if (savedPos && typeof savedPos.left === "number" && typeof savedPos.top === "number") {
    setBoxPosition(savedPos.left, savedPos.top, false);
  }
} catch {}

window.addEventListener("resize", () => {
  if (!boxEl || !boxEl.style.left) return;
  setBoxPosition(parseFloat(boxEl.style.left), parseFloat(boxEl.style.top), true);
});

let dragState = null;

boxEl?.addEventListener("pointerdown", (e) => {
  if (e.target.closest("#petGifEditBtn") || e.target.closest("#petGifModal")) return;
  e.stopPropagation();
  const rect = boxEl.getBoundingClientRect();
  dragState = {
    pointerId: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    origLeft: rect.left,
    origTop: rect.top,
  };
  boxEl.classList.add("dragging");
  try {
    boxEl.setPointerCapture(e.pointerId);
  } catch {}
  e.preventDefault();
});

boxEl?.addEventListener("pointermove", (e) => {
  if (!dragState || e.pointerId !== dragState.pointerId) return;
  const dx = e.clientX - dragState.startX;
  const dy = e.clientY - dragState.startY;
  setBoxPosition(dragState.origLeft + dx, dragState.origTop + dy, false);
});

function stopDrag(e) {
  if (!dragState || (e && e.pointerId !== dragState.pointerId)) return;
  const rect = boxEl?.getBoundingClientRect();
  if (rect) setBoxPosition(rect.left, rect.top, true);
  dragState = null;
  boxEl?.classList.remove("dragging");
}

boxEl?.addEventListener("pointerup", stopDrag);
boxEl?.addEventListener("pointercancel", stopDrag);

(() => {
  const GALLERIES_KEY = "soft_signal_galleries_v1";

  const DEFAULT_GALLERIES = [
    {
      id: "gal_default_1",
      title: "memories",
      date: "",
      desc: "personal gallery",
      trackId: "",
      photos: ["assets/foto/sfondo.jpg"],
    },
  ];

  const plusBtn = document.getElementById("galleryPlusBtn");
  const addPanel = document.getElementById("galleryAddPanel");
  const titleInput = document.getElementById("newGalleryTitleInput");
  const dateInput = document.getElementById("newGalleryDateInput");
  const descInput = document.getElementById("newGalleryDescInput");
  const trackSelect = document.getElementById("newGalleryTrackSelect");
  const photosFileInput = document.getElementById("newGalleryPhotosFileInput");
  const photoUrlInput = document.getElementById("newGalleryPhotoUrlInput");
  const createBtn = document.getElementById("createGalleryBtn");
  const resetBtn = document.getElementById("resetGalleriesBtn");
  const msgEl = document.getElementById("galleryMsg");
  const gridEl = document.getElementById("memoriesGrid");

  const modal = document.getElementById("memoryModal");
  const modalTitle = document.getElementById("modalTitle");
  const closeModalBtn = document.getElementById("closeModalBtn");
  const modalPhoto = document.getElementById("modalPhoto");
  const prevPhotoBtn = document.getElementById("prevPhotoBtn");
  const nextPhotoBtn = document.getElementById("nextPhotoBtn");
  const photoCounter = document.getElementById("photoCounter");

  const editToggleBtn = document.getElementById("editGalleryToggleBtn");
  const editPanel = document.getElementById("editGalleryPanel");
  const modalDate = document.getElementById("modalDate");
  const modalDesc = document.getElementById("modalDesc");
  const removePhotoBtn = document.getElementById("removeCurrentPhotoBtn");
  const editTitleInput = document.getElementById("editGalleryTitleInput");
  const editDateInput = document.getElementById("editGalleryDateInput");
  const editDescInput = document.getElementById("editGalleryDescInput");
  const editTrackSelect = document.getElementById("editGalleryTrackSelect");
  const addPhotosFileInput = document.getElementById("addGalleryPhotosFileInput");
  const addPhotoUrlInput = document.getElementById("addGalleryPhotoUrlInput");
  const saveEditsBtn = document.getElementById("saveGalleryEditsBtn");
  const deleteGalleryBtn = document.getElementById("deleteGalleryBtn");
  const editMsgEl = document.getElementById("editGalleryMsg");

  if (!gridEl) return;

  let galleries = typeof lsGet === "function" ? lsGet(GALLERIES_KEY, DEFAULT_GALLERIES) : DEFAULT_GALLERIES;
  if (!Array.isArray(galleries)) galleries = [...DEFAULT_GALLERIES];

  let activeGalleryIdx = -1;
  let activePhotoIdx = 0;
  let galleryObjectUrls = [];

  function setMsg(el, txt) {
    if (typeof flash === "function") flash(el, txt);
    else if (el) el.textContent = txt || "";
  }

  function saveGalleries() {
    if (typeof lsSet === "function") lsSet(GALLERIES_KEY, galleries);
  }

  function revokeUrls() {
    galleryObjectUrls.forEach((u) => {
      try {
        URL.revokeObjectURL(u);
      } catch {}
    });
    galleryObjectUrls = [];
  }

  async function resolvePhoto(ref) {
    if (!ref) return "assets/foto/sfondo.jpg";
    if (typeof resolveRef === "function") {
      const r = await resolveRef(ref);
      if (r && r.startsWith("blob:")) galleryObjectUrls.push(r);
      return r || "assets/foto/sfondo.jpg";
    }
    return ref;
  }

  async function filesToRefs(fileList) {
    const refs = [];
    if (!fileList || !fileList.length) return refs;
    for (const file of Array.from(fileList)) {
      if (typeof storeBlob === "function") {
        const blob = typeof fileToImageBlob === "function" ? await fileToImageBlob(file, 1600, 0.85) : file;
        refs.push(await storeBlob("gal", blob));
      } else {
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => resolve("");
          reader.readAsDataURL(file);
        });
        if (dataUrl) refs.push(dataUrl);
      }
    }
    return refs;
  }

  function parseUrls(raw) {
    return String(raw || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function populateTrackSelects(selectedVal = "") {
    const tracks = typeof lsGet === "function" ? lsGet("soft_signal_mp3_tracks_v1", []) : [];
    const targets = [trackSelect, editTrackSelect].filter(Boolean);
    targets.forEach((sel) => {
      sel.innerHTML = `<option value="">Nessun brano associato</option>`;
      if (Array.isArray(tracks)) {
        tracks.forEach((t, i) => {
          const opt = document.createElement("option");
          opt.value = t.id || String(i);
          opt.textContent = t.title || `Brano ${i + 1}`;
          sel.appendChild(opt);
        });
      }
      if (selectedVal) sel.value = selectedVal;
    });
  }

  async function renderGrid() {
    revokeUrls();
    gridEl.innerHTML = "";
    if (!galleries.length) {
      const p = document.createElement("p");
      p.className = "helper-text";
      p.textContent = "nessuna gallery presente: premi + per crearne una.";
      gridEl.appendChild(p);
      return;
    }

    for (let i = 0; i < galleries.length; i++) {
      const gal = galleries[i];
      const card = document.createElement("div");
      card.className = "memory-card";

      const img = document.createElement("img");
      const firstRef = Array.isArray(gal.photos) && gal.photos.length ? gal.photos[0] : "";
      img.src = await resolvePhoto(firstRef);
      img.alt = gal.title || "Galleria";

      const title = document.createElement("div");
      title.className = "memory-card-title";
      title.textContent = gal.title || "senza titolo";

      card.append(img, title);
      card.addEventListener("click", () => openGalleryModal(i));
      gridEl.appendChild(card);
    }
  }

  async function updateModalPhoto() {
    const gal = galleries[activeGalleryIdx];
    if (!gal) return;
    const photos = Array.isArray(gal.photos) ? gal.photos : [];
    if (!photos.length) {
      if (modalPhoto) modalPhoto.src = "assets/foto/sfondo.jpg";
      if (photoCounter) photoCounter.textContent = "0 / 0";
      return;
    }
    activePhotoIdx = ((activePhotoIdx % photos.length) + photos.length) % photos.length;
    if (modalPhoto) modalPhoto.src = await resolvePhoto(photos[activePhotoIdx]);
    if (photoCounter) photoCounter.textContent = `${activePhotoIdx + 1} / ${photos.length}`;
  }

  async function openGalleryModal(idx) {
    const gal = galleries[idx];
    if (!gal || !modal) return;
    activeGalleryIdx = idx;
    activePhotoIdx = 0;

    if (modalTitle) modalTitle.textContent = gal.title || "gallery";
    if (modalDate) modalDate.textContent = gal.date ? `📅 ${gal.date}` : "";
    if (modalDesc) modalDesc.textContent = gal.desc || "";

    if (editPanel) editPanel.hidden = true;
    if (editToggleBtn) {
      editToggleBtn.classList.remove("open");
      editToggleBtn.setAttribute("aria-expanded", "false");
    }
    if (editTitleInput) editTitleInput.value = gal.title || "";
    if (editDateInput) editDateInput.value = gal.date || "";
    if (editDescInput) editDescInput.value = gal.desc || "";
    populateTrackSelects(gal.trackId || "");
    setMsg(editMsgEl, "");

    await updateModalPhoto();
    modal.classList.remove("hidden");
  }

  function closeGalleryModal() {
    if (modal) modal.classList.add("hidden");
    activeGalleryIdx = -1;
  }

  plusBtn?.addEventListener("click", () => {
    const open = addPanel.hidden;
    addPanel.hidden = !open;
    plusBtn.classList.toggle("open", open);
    plusBtn.setAttribute("aria-expanded", String(open));
    if (open) {
      populateTrackSelects("");
      titleInput?.focus();
    }
  });

  createBtn?.addEventListener("click", async () => {
    const title = (titleInput?.value || "").trim();
    const date = (dateInput?.value || "").trim();
    const desc = (descInput?.value || "").trim();
    const trackId = trackSelect?.value || "";
    const fileRefs = await filesToRefs(photosFileInput?.files);
    const urlRefs = parseUrls(photoUrlInput?.value);
    const photos = [...fileRefs, ...urlRefs];

    if (!title && !photos.length) {
      return setMsg(msgEl, "enter at least a title or a photo.");
    }

    galleries.unshift({
      id: `gal_${Date.now().toString(36)}`,
      title: title || "new gallery",
      date,
      desc,
      trackId,
      photos: photos.length ? photos : ["assets/foto/sfondo.jpg"],
    });

    saveGalleries();
    await renderGrid();

    if (titleInput) titleInput.value = "";
    if (dateInput) dateInput.value = "";
    if (descInput) descInput.value = "";
    if (photosFileInput) photosFileInput.value = "";
    if (photoUrlInput) photoUrlInput.value = "";
    setMsg(msgEl, "gallery created ✓");
  });

  resetBtn?.addEventListener("click", async () => {
    galleries.forEach((g) => {
      (g.photos || []).forEach((p) => {
        if (typeof dropRef === "function") dropRef(p);
      });
    });
    galleries = [...DEFAULT_GALLERIES];
    saveGalleries();
    await renderGrid();
    setMsg(msgEl, "galleries restored ✓");
  });

  closeModalBtn?.addEventListener("click", closeGalleryModal);
  modal?.addEventListener("click", (e) => {
    if (e.target === modal) closeGalleryModal();
  });

  prevPhotoBtn?.addEventListener("click", async () => {
    activePhotoIdx -= 1;
    await updateModalPhoto();
  });

  nextPhotoBtn?.addEventListener("click", async () => {
    activePhotoIdx += 1;
    await updateModalPhoto();
  });

  let touchStartX = null;
  modalPhoto?.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 1) touchStartX = e.touches[0].clientX;
    },
    { passive: true },
  );
  modalPhoto?.addEventListener(
    "touchend",
    async (e) => {
      if (touchStartX == null || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      touchStartX = null;
      if (Math.abs(dx) > 45) {
        activePhotoIdx += dx < 0 ? 1 : -1;
        await updateModalPhoto();
      }
    },
    { passive: true },
  );

  editToggleBtn?.addEventListener("click", () => {
    if (!editPanel) return;
    const open = editPanel.hidden;
    editPanel.hidden = !open;
    editToggleBtn.classList.toggle("open", open);
    editToggleBtn.setAttribute("aria-expanded", String(open));
  });

  removePhotoBtn?.addEventListener("click", async () => {
    const gal = galleries[activeGalleryIdx];
    if (!gal || !Array.isArray(gal.photos) || !gal.photos.length) return;
    const [removed] = gal.photos.splice(activePhotoIdx, 1);
    if (removed && typeof dropRef === "function") dropRef(removed);
    saveGalleries();
    await updateModalPhoto();
    await renderGrid();
    setMsg(editMsgEl, "photo removed ✓");
  });

  saveEditsBtn?.addEventListener("click", async () => {
    const gal = galleries[activeGalleryIdx];
    if (!gal) return;

    gal.title = (editTitleInput?.value || "").trim() || gal.title || "gallery";
    gal.date = (editDateInput?.value || "").trim();
    gal.desc = (editDescInput?.value || "").trim();
    gal.trackId = editTrackSelect?.value || "";

    const addedFiles = await filesToRefs(addPhotosFileInput?.files);
    const addedUrls = parseUrls(addPhotoUrlInput?.value);
    if (addedFiles.length || addedUrls.length) {
      gal.photos = [...(gal.photos || []), ...addedFiles, ...addedUrls];
    }

    saveGalleries();
    if (modalTitle) modalTitle.textContent = gal.title;
    if (modalDate) modalDate.textContent = gal.date ? `📅 ${gal.date}` : "";
    if (modalDesc) modalDesc.textContent = gal.desc || "";
    if (addPhotosFileInput) addPhotosFileInput.value = "";
    if (addPhotoUrlInput) addPhotoUrlInput.value = "";

    await updateModalPhoto();
    await renderGrid();
    setMsg(editMsgEl, "changes saved ✓");
  });

  deleteGalleryBtn?.addEventListener("click", async () => {
    const gal = galleries[activeGalleryIdx];
    if (!gal) return;
    (gal.photos || []).forEach((p) => {
      if (typeof dropRef === "function") dropRef(p);
    });
    galleries.splice(activeGalleryIdx, 1);
    saveGalleries();
    closeGalleryModal();
    await renderGrid();
  });

  window.addEventListener("beforeunload", revokeUrls);
  renderGrid();
})();

(() => {
  const TRACKS_KEY = "soft_signal_mp3_tracks_v1";
  const STATE_KEY = "soft_signal_mp3_state_v1";

  const DEFAULT_TRACKS = [
    {
      id: "default_1",
      title: "track 01",
      artist: "soft.signal",
      src: "assets/mp3/track1.mp3",
      cover: "assets/foto/cover1.gif",
    },
  ];

  const audio = document.getElementById("audioPlayer");
  const coverEl = document.getElementById("mp3Cover");
  const titleEl = document.getElementById("mp3Title");
  const artistEl = document.getElementById("mp3Artist");
  const seekEl = document.getElementById("mp3Seek");
  const curTimeEl = document.getElementById("mp3Current");
  const durTimeEl = document.getElementById("mp3Duration");
  const prevBtn = document.getElementById("prevTrackBtn");
  const playPauseBtn = document.getElementById("playPauseBtn");
  const nextBtn = document.getElementById("nextTrackBtn");
  const nowPlayingMini = document.getElementById("nowPlayingMini");

  const plusBtn = document.getElementById("trackPlusBtn");
  const addPanel = document.getElementById("trackAddPanel");
  const fileInput = document.getElementById("newTrackFileInput");
  const titleInput = document.getElementById("newTrackTitleInput");
  const artistInput = document.getElementById("newTrackArtistInput");
  const coverFileInput = document.getElementById("newTrackCoverFileInput");
  const coverUrlInput = document.getElementById("newTrackCoverUrlInput");
  const addTrackBtn = document.getElementById("addTrackBtn");

  const editCoverFileInput = document.getElementById("editTrackCoverFileInput");
  const editCoverUrlInput = document.getElementById("editTrackCoverUrlInput");
  const saveCoverBtn = document.getElementById("saveTrackCoverBtn");
  const msgEl = document.getElementById("trackMsg");
  const listEl = document.getElementById("trackList");

  if (!audio || !listEl) return;

  let tracks = typeof lsGet === "function" ? lsGet(TRACKS_KEY, DEFAULT_TRACKS) : DEFAULT_TRACKS;
  if (!Array.isArray(tracks) || !tracks.length) tracks = [...DEFAULT_TRACKS];

  const savedState = typeof lsGet === "function" ? lsGet(STATE_KEY, { index: 0 }) : { index: 0 };
  let currentIndex = Math.min(Math.max(0, Number(savedState?.index) || 0), tracks.length - 1);
  let activeObjectUrls = [];
  let isSeeking = false;

  function setMsg(txt) {
    if (typeof flash === "function") flash(msgEl, txt);
    else if (msgEl) msgEl.textContent = txt || "";
  }

  function saveTracks() {
    if (typeof lsSet === "function") lsSet(TRACKS_KEY, tracks);
    if (typeof lsSet === "function") lsSet(STATE_KEY, { index: currentIndex });
  }

  function revokeTempUrls() {
    activeObjectUrls.forEach((u) => {
      try {
        URL.revokeObjectURL(u);
      } catch {}
    });
    activeObjectUrls = [];
  }

  async function resolveMediaRef(ref, fallback = "") {
    if (!ref) return fallback;
    if (typeof resolveRef === "function") {
      const resolved = await resolveRef(ref);
      if (resolved && resolved.startsWith("blob:")) activeObjectUrls.push(resolved);
      return resolved || fallback;
    }
    return ref;
  }

  async function storeMediaFile(file, prefix, isImage = false) {
    if (!file) return "";
    if (typeof storeBlob === "function") {
      const blob = isImage && typeof fileToImageBlob === "function" ? await fileToImageBlob(file, 900, 0.85) : file;
      return await storeBlob(prefix, blob);
    }
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });
  }

  function fmtTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function updatePlayButton() {
    const playing = !audio.paused && !audio.ended;
    if (playPauseBtn) playPauseBtn.textContent = playing ? "⏸ PAUSE" : "▶ PLAY";
    const tr = tracks[currentIndex];
    if (nowPlayingMini) {
      nowPlayingMini.textContent = tr ? `${playing ? "♪" : "❚❚"} ${tr.title}` : "♪ READY";
    }
    renderList();
  }

  async function loadTrack(index, autoPlay = false) {
    if (!tracks.length) return;
    currentIndex = ((index % tracks.length) + tracks.length) % tracks.length;
    const tr = tracks[currentIndex];
    saveTracks();

    if (titleEl) titleEl.textContent = tr.title || "untitled track";
    if (artistEl) artistEl.textContent = tr.artist || "unknown artist";

    const coverSrc = await resolveMediaRef(tr.cover, "assets/foto/cover1.gif");
    if (coverEl) {
      coverEl.style.display = "block";
      coverEl.src = coverSrc;
    }

    const audioSrc = await resolveMediaRef(tr.src, "");
    if (audioSrc) {
      audio.src = audioSrc;
      audio.load();
      if (autoPlay) {
        try {
          await audio.play();
        } catch {}
      }
    } else {
      audio.removeAttribute("src");
    }
    updatePlayButton();
  }

  function renderList() {
    listEl.innerHTML = "";
    tracks.forEach((tr, idx) => {
      const li = document.createElement("li");
      li.className = `track-item${idx === currentIndex ? " playing" : ""}`;

      const meta = document.createElement("div");
      meta.className = "track-meta";

      const badge = document.createElement("span");
      badge.textContent = idx === currentIndex && !audio.paused ? "▶" : `${idx + 1}.`;

      const label = document.createElement("span");
      label.textContent = `${tr.title}${tr.artist ? ` — ${tr.artist}` : ""}`;

      meta.append(badge, label);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "delete-note-btn";
      delBtn.textContent = "✕";
      delBtn.setAttribute("aria-label", "Delete track");
      const confirmModal = document.getElementById("songConfirmModal");
      const confirmText = document.getElementById("songConfirmText");
      const confirmYesBtn = document.getElementById("songConfirmYesBtn");
      const confirmNoBtn = document.getElementById("songConfirmNoBtn");
      const confirmCloseBtn = document.getElementById("songConfirmCloseBtn");

      function askDeleteTrack(trackTitle) {
        return new Promise((resolve) => {
          if (!confirmModal || !confirmYesBtn || !confirmNoBtn) {
            resolve(window.confirm(`are you sure???? delete "${trackTitle}"?`));
            return;
          }

          if (confirmText) {
            confirmText.textContent = trackTitle ? `are you sure???? delete "${trackTitle}"?` : "are you sure????";
          }

          confirmModal.classList.remove("hidden");

          const cleanup = (answer) => {
            confirmModal.classList.add("hidden");
            confirmYesBtn.removeEventListener("click", onYes);
            confirmNoBtn.removeEventListener("click", onNo);
            confirmCloseBtn?.removeEventListener("click", onNo);
            confirmModal.removeEventListener("click", onBackdrop);
            window.removeEventListener("keydown", onKey);
            resolve(answer);
          };

          const onYes = () => cleanup(true);
          const onNo = () => cleanup(false);
          const onBackdrop = (ev) => {
            if (ev.target === confirmModal) cleanup(false);
          };
          const onKey = (ev) => {
            if (ev.key === "Escape") cleanup(false);
          };

          confirmYesBtn.addEventListener("click", onYes);
          confirmNoBtn.addEventListener("click", onNo);
          confirmCloseBtn?.addEventListener("click", onNo);
          confirmModal.addEventListener("click", onBackdrop);
          window.addEventListener("keydown", onKey);
        });
      }

      delBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const ok = await askDeleteTrack(tr.title);
        if (!ok) return;

        const removed = tracks[idx];
        if (removed?.src && typeof dropRef === "function") dropRef(removed.src);
        if (removed?.cover && typeof dropRef === "function") dropRef(removed.cover);
        tracks.splice(idx, 1);
        if (!tracks.length) tracks = [...DEFAULT_TRACKS];
        if (idx < currentIndex) currentIndex = Math.max(0, currentIndex - 1);
        else if (idx === currentIndex) currentIndex = 0;
        saveTracks();
        await loadTrack(currentIndex, false);
      });
      li.append(meta, delBtn);
      li.addEventListener("click", () => loadTrack(idx, true));
      listEl.appendChild(li);
    });
  }

  if (plusBtn && addPanel) {
    plusBtn.addEventListener("click", () => {
      const open = addPanel.hidden;
      addPanel.hidden = !open;
      plusBtn.classList.toggle("open", open);
      plusBtn.setAttribute("aria-expanded", String(open));
    });
  }

  playPauseBtn?.addEventListener("click", async () => {
    if (!audio.src && tracks[currentIndex]) {
      await loadTrack(currentIndex, true);
      return;
    }
    if (audio.paused) {
      try {
        await audio.play();
      } catch {}
    } else {
      audio.pause();
    }
    updatePlayButton();
  });

  prevBtn?.addEventListener("click", () => loadTrack(currentIndex - 1, !audio.paused));
  nextBtn?.addEventListener("click", () => loadTrack(currentIndex + 1, !audio.paused));

  audio.addEventListener("play", updatePlayButton);
  audio.addEventListener("pause", updatePlayButton);
  audio.addEventListener("ended", () => loadTrack(currentIndex + 1, true));

  audio.addEventListener("loadedmetadata", () => {
    if (durTimeEl) durTimeEl.textContent = fmtTime(audio.duration);
    if (seekEl) {
      seekEl.max = Number.isFinite(audio.duration) && audio.duration > 0 ? String(audio.duration) : "100";
    }
  });

  audio.addEventListener("timeupdate", () => {
    if (curTimeEl) curTimeEl.textContent = fmtTime(audio.currentTime);
    if (seekEl && !isSeeking && Number.isFinite(audio.duration) && audio.duration > 0) {
      seekEl.value = String(audio.currentTime);
    }
  });

  seekEl?.addEventListener("pointerdown", () => {
    isSeeking = true;
  });
  seekEl?.addEventListener("input", () => {
    if (curTimeEl) curTimeEl.textContent = fmtTime(parseFloat(seekEl.value) || 0);
  });
  seekEl?.addEventListener("change", () => {
    const val = parseFloat(seekEl.value) || 0;
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = Math.min(audio.duration, Math.max(0, val));
    }
    isSeeking = false;
  });
  window.addEventListener("pointerup", () => {
    isSeeking = false;
  });

  addTrackBtn?.addEventListener("click", async () => {
    const audioFile = fileInput?.files?.[0];
    if (!audioFile) {
      return setMsg("select an MP3 audio file.");
    }

    addTrackBtn.disabled = true;
    try {
      const srcRef = await storeMediaFile(audioFile, "mp3", false);
      let coverRef = (coverUrlInput?.value || "").trim();
      const coverFile = coverFileInput?.files?.[0];
      if (coverFile) {
        coverRef = await storeMediaFile(coverFile, "cover", true);
      }

      const rawName = audioFile.name.replace(/\.[^/.]+$/, "");
      const title = (titleInput?.value || "").trim() || rawName || "new track";
      const artist = (artistInput?.value || "").trim() || "locale";

      tracks.push({
        id: `tr_${Date.now().toString(36)}`,
        title,
        artist,
        src: srcRef,
        cover: coverRef || "assets/foto/cover1.gif",
      });

      currentIndex = tracks.length - 1;
      saveTracks();
      await loadTrack(currentIndex, true);

      if (fileInput) fileInput.value = "";
      if (titleInput) titleInput.value = "";
      if (artistInput) artistInput.value = "";
      if (coverFileInput) coverFileInput.value = "";
      if (coverUrlInput) coverUrlInput.value = "";
      setMsg("track added ✓");
    } catch {
      setMsg("error while saving the track.");
    }
    addTrackBtn.disabled = false;
  });

  saveCoverBtn?.addEventListener("click", async () => {
    const tr = tracks[currentIndex];
    if (!tr) return;

    const urlVal = (editCoverUrlInput?.value || "").trim();
    const fileVal = editCoverFileInput?.files?.[0];
    if (!urlVal && !fileVal) {
      return setMsg("choose an image file or enter a cover URL.");
    }

    saveCoverBtn.disabled = true;
    try {
      let nextCover = urlVal;
      if (fileVal) {
        nextCover = await storeMediaFile(fileVal, "cover", true);
      }
      if (tr.cover && tr.cover !== nextCover && typeof dropRef === "function") {
        dropRef(tr.cover);
      }
      tr.cover = nextCover;
      saveTracks();
      const resolved = await resolveMediaRef(tr.cover, "assets/foto/cover1.gif");
      if (coverEl) {
        coverEl.style.display = "block";
        coverEl.src = resolved;
      }
      if (editCoverFileInput) editCoverFileInput.value = "";
      if (editCoverUrlInput) editCoverUrlInput.value = "";
      setMsg("cover updated ✓");
    } catch {
      setMsg("error updating the cover.");
    }
    saveCoverBtn.disabled = false;
  });

  window.addEventListener("beforeunload", revokeTempUrls);

  loadTrack(currentIndex, false);
})();

// ==========================================
// DIARIO (note, contatori, tag)
// ==========================================
const DIARY_KEY = "soft_signal_diary_entries_v1";
const DIARY_DRAFT_KEY = "nfc_private_diary_draft_v1";
const DIARY_BLUR_KEY = "nfc_private_diary_blur_v1";
const diaryInput = document.getElementById("diaryInput");
const diaryTitle = document.getElementById("diaryTitle");
const diaryMood = document.getElementById("diaryMood");
const saveDiaryBtn = document.getElementById("saveDiaryBtn");
const exportDiaryBtn = document.getElementById("exportDiaryBtn");
const diaryEntriesEl = document.getElementById("diaryEntries");
const dyStats = document.getElementById("dyStats");
const dyToday = document.getElementById("dyToday");
const dyCount = document.getElementById("dyCount");
const dyDraft = document.getElementById("dyDraft");
const dyCancelBtn = document.getElementById("dyCancelBtn");
const dyPromptBtn = document.getElementById("dyPromptBtn");
const dySearch = document.getElementById("dySearch");
const dyMoodFilter = document.getElementById("dyMoodFilter");
const dyFavFilter = document.getElementById("dyFavFilter");
const dyBlurBtn = document.getElementById("dyBlurBtn");

const DY_PROMPTS = [
  "una cosa che oggi mi ha fatto sorridere...",
  "se potessi dire una cosa senza conseguenze, direi...",
  "oggi sono grata per...",
  "una cosa che sto rimandando e perche'...",
  "la canzone che mi descrive oggi e'...",
  "una persona a cui penso e cosa vorrei dirle...",
  "cosa mi farebbe stare meglio adesso?",
  "una piccola vittoria di oggi...",
  "una paura che ho e cosa direbbe la me di tra un anno...",
  "il momento migliore della giornata e' stato...",
  "una cosa che voglio fare prima della fine del mese...",
  "oggi mi sono sentita... perche'...",
];

let dyEditingId = null;
let dyFavOnly = false;
let dyBlur = localStorage.getItem(DIARY_BLUR_KEY) === "1";
let dyDraftTimer = null;

function dyNormalize(e) {
  const ts = e.ts || parseInt(String(e.id).split("-")[0], 10) || Date.now();
  return { ...e, ts, title: e.title || "", fav: Boolean(e.fav), edited: Boolean(e.edited) };
}

function getDiaryEntries() {
  try {
    const list = JSON.parse(localStorage.getItem(DIARY_KEY) || "[]");
    return Array.isArray(list) ? list.map(dyNormalize) : [];
  } catch {
    return [];
  }
}

function saveDiaryEntries(entries) {
  try {
    localStorage.setItem(DIARY_KEY, JSON.stringify(entries));
  } catch (err) {
    alert("Memoria piena: non riesco a salvare. Togli qualche foto o elimina una nota vecchia.");
    throw err;
  }
  if (window.dySyncPush) window.dySyncPush(entries);
}

function deleteDiaryEntry(id) {
  if (!confirm("delete this note? this can't be undone.")) return;
  saveDiaryEntries(getDiaryEntries().filter((item) => item.id !== id));
  if (dyEditingId === id) dyResetForm();
  renderDiaryEntries();
}

function applyMoodPublishedStyle() {
  if (!diaryMood) return;
  diaryMood.classList.add("diary-published-text");
  diaryMood.style.setProperty("color", "#ff4fa3", "important");
  diaryMood.style.setProperty("font-weight", "bold", "important");
}

const dyWords = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);
const dyDayKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

function dyMoodClass(m) {
  const s = String(m).toLowerCase();
  if (s.includes("chill")) return "dy-m-chill";
  if (s.includes("happy")) return "dy-m-happy";
  if (s.includes("overthinker")) return "dy-m-over";
  if (s.includes("power")) return "dy-m-power";
  if (s.includes("tired")) return "dy-m-tired";
  return "";
}

function dyDayLabel(ts) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  const diff = Math.round((today - d) / 86400000);
  if (diff === 0) return "oggi";
  if (diff === 1) return "ieri";
  return new Date(ts).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function dyRenderStats(entries) {
  if (!dyStats) return;
  const days = new Set(entries.map((e) => dyDayKey(e.ts)));
  let streak = 0;
  const cur = new Date();
  if (!days.has(dyDayKey(cur.getTime()))) cur.setDate(cur.getDate() - 1);
  while (days.has(dyDayKey(cur.getTime()))) {
    streak++;
    cur.setDate(cur.getDate() - 1);
  }
  const counts = {};
  entries.forEach((e) => {
    counts[e.mood] = (counts[e.mood] || 0) + 1;
  });
  const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  const words = entries.reduce((a, e) => a + dyWords(e.text), 0);
  dyStats.innerHTML = "";
  [
    [String(entries.length), "notes"],
    [`${streak}🔥`, "streak"],
    [String(words), "words"],
    [top ? top : "-", "top mood"],
  ].forEach(([v, l]) => {
    const box = document.createElement("div");
    box.className = "dy-stat";
    const b = document.createElement("b");
    b.textContent = v;
    if (l === "top mood" && top) b.className = `dy-mood ${dyMoodClass(top)}`;
    const s = document.createElement("span");
    s.textContent = l;
    box.append(b, s);
    dyStats.appendChild(box);
  });
}

function renderDiaryEntries() {
  if (!diaryEntriesEl) return;
  const all = getDiaryEntries();
  dyRenderStats(all);
  diaryEntriesEl.innerHTML = "";

  if (all.length === 0) {
    diaryEntriesEl.innerHTML = `<p class="helper-text">no notes saved yet.</p>`;
    return;
  }

  const q = (dySearch ? dySearch.value : "").trim().toLowerCase();
  const mf = dyMoodFilter ? dyMoodFilter.value : "";
  const entries = all.filter(
    (e) =>
      (!mf || e.mood === mf) &&
      (!q || `${e.title} ${e.text} ${e.mood}`.toLowerCase().includes(q)),
  );
  if (entries.length === 0) {
    diaryEntriesEl.innerHTML = `<p class="helper-text">no notes match this search ( ・_・)</p>`;
    return;
  }

  let lastDay = "";
  entries.forEach((entry) => {
    const dk = dyDayKey(entry.ts);
    if (dk !== lastDay) {
      lastDay = dk;
      const h = document.createElement("div");
      h.className = "dy-day";
      h.textContent = dyDayLabel(entry.ts);
      diaryEntriesEl.appendChild(h);
    }

    const card = document.createElement("article");
    card.className = "diary-note dy-note" + (dyBlur ? " dy-blurred" : "");

    const head = document.createElement("div");
    head.className = "diary-note-head";
    const meta = document.createElement("div");
    meta.className = "dy-meta";
    const time = document.createElement("span");
    time.className = "dy-time";
    time.textContent =
      new Date(entry.ts).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) +
      (entry.edited ? " · edited" : "");
    const mood = document.createElement("span");
    mood.className = `dy-mood ${dyMoodClass(entry.mood)}`;
    mood.textContent = entry.mood;
    meta.append(time, mood);

    head.append(meta);
    card.appendChild(head);

    if (entry.title) {
      const t = document.createElement("div");
      t.className = "dy-title";
      t.textContent = entry.title;
      card.appendChild(t);
    }
    const body = document.createElement("div");
    body.className = "dy-body";
    body.textContent = entry.text;
    card.appendChild(body);
    if (Array.isArray(entry.tags) && entry.tags.length) {
      const row = document.createElement("div");
      row.className = "dy-tags";
      entry.tags.forEach((t) => {
        const chip = document.createElement("span");
        chip.className = "dy-tag";
        chip.textContent = "#" + t;
        row.appendChild(chip);
      });
      card.appendChild(row);
    }
    // se le foto danno errore, la nota si vede lo stesso
    try {
      if (window.dyFotoRender) dyFotoRender(card, entry.photos);
    } catch (err) {
      console.error("Errore foto nota:", err);
    }

    const foot = document.createElement("div");
    foot.className = "dy-foot";
    const wc = document.createElement("span");
    wc.textContent = `${dyWords(entry.text)} words`;
    const acts = document.createElement("span");
    acts.className = "dy-acts";
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "dy-link";
    editBtn.textContent = "edit";
    editBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      dyStartEdit(entry);
    });
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "delete-note-btn";
    delBtn.textContent = "delete";
    delBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      deleteDiaryEntry(entry.id);
    });
    acts.append(editBtn, delBtn);
    foot.append(wc, acts);
    card.appendChild(foot);

    card.addEventListener("click", () => {
      if (dyBlur) card.classList.toggle("dy-revealed");
    });
    diaryEntriesEl.appendChild(card);
  });
}

// i tag li gestisce questo file (star-features.js non li tocca)
window.SS_APP_TAGS = true;
function dyTagsInput() {
  let input = document.getElementById("diaryTags");
  if (!input && diaryTitle) {
    input = document.createElement("input");
    input.type = "text";
    input.id = "diaryTags";
    input.className = "retro-select";
    input.maxLength = 120;
    input.placeholder = "tags, comma separated: school, love";
    diaryTitle.after(input);
  }
  return input;
}
dyTagsInput();

function dyUpdateCount() {
  if (dyCount && diaryInput) dyCount.textContent = `${dyWords(diaryInput.value)} words`;
}

function dyResetForm() {
  dyEditingId = null;
  if (dyTagsInput()) dyTagsInput().value = "";
  if (window.dyFotoReset) dyFotoReset();
  if (diaryInput) diaryInput.value = "";
  if (diaryTitle) diaryTitle.value = "";
  if (saveDiaryBtn) saveDiaryBtn.textContent = "save note";
  if (dyCancelBtn) dyCancelBtn.hidden = true;
  localStorage.removeItem(DIARY_DRAFT_KEY);
  if (dyDraft) dyDraft.textContent = "";
  dyUpdateCount();
}

function dyStartEdit(entry) {
  dyEditingId = entry.id;
  if (dyTagsInput()) dyTagsInput().value = (Array.isArray(entry.tags) ? entry.tags : []).join(", ");
  diaryInput.value = entry.text || "";
  diaryTitle.value = entry.title || "";
  diaryMood.value = entry.mood;
  if (window.dyFotoLoad) dyFotoLoad(entry.photos);
  saveDiaryBtn.textContent = "update note";
  dyCancelBtn.hidden = false;
  dyUpdateCount();
  diaryInput.scrollIntoView({ behavior: "smooth", block: "center" });
  diaryInput.focus();
}

function dySaveDraft() {
  if (dyEditingId) return;
  clearTimeout(dyDraftTimer);
  dyDraftTimer = setTimeout(() => {
    const text = diaryInput.value,
      title = diaryTitle.value;
    if (text.trim() || title.trim()) {
      localStorage.setItem(DIARY_DRAFT_KEY, JSON.stringify({ text, title, mood: diaryMood.value }));
      dyDraft.textContent = "draft saved ✓";
    } else {
      localStorage.removeItem(DIARY_DRAFT_KEY);
      dyDraft.textContent = "";
    }
  }, 500);
}

if (saveDiaryBtn && diaryInput && diaryMood) {
  if (dyToday)
    dyToday.textContent = new Date().toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });

  if (dyMoodFilter) {
    dyMoodFilter.innerHTML =
      `<option value="">tutti i mood</option>` +
      Array.from(diaryMood.options)
        .map((o) => `<option value="${o.value.replace(/"/g, "&quot;")}">${o.textContent}</option>`)
        .join("");
    dyMoodFilter.addEventListener("change", renderDiaryEntries);
  }
  if (dySearch) dySearch.addEventListener("input", renderDiaryEntries);
  if (dyFavFilter)
    dyFavFilter.addEventListener("click", () => {
      dyFavOnly = !dyFavOnly;
      dyFavFilter.setAttribute("aria-pressed", String(dyFavOnly));
      dyFavFilter.classList.toggle("on", dyFavOnly);
      renderDiaryEntries();
    });
  if (dyBlurBtn) {
    dyBlurBtn.setAttribute("aria-pressed", String(dyBlur));
    dyBlurBtn.classList.toggle("on", dyBlur);
    dyBlurBtn.addEventListener("click", () => {
      dyBlur = !dyBlur;
      localStorage.setItem(DIARY_BLUR_KEY, dyBlur ? "1" : "0");
      dyBlurBtn.setAttribute("aria-pressed", String(dyBlur));
      dyBlurBtn.classList.toggle("on", dyBlur);
      renderDiaryEntries();
    });
  }
  if (dyPromptBtn)
    dyPromptBtn.addEventListener("click", () => {
      const p = DY_PROMPTS[Math.floor(Math.random() * DY_PROMPTS.length)];
      diaryInput.value = diaryInput.value.trim() ? `${diaryInput.value.trim()}\n\n${p} ` : `${p} `;
      dyUpdateCount();
      dySaveDraft();
      diaryInput.focus();
    });
  if (dyCancelBtn) dyCancelBtn.addEventListener("click", dyResetForm);

  diaryInput.addEventListener("input", () => {
    dyUpdateCount();
    dySaveDraft();
  });
  diaryTitle.addEventListener("input", dySaveDraft);
  diaryMood.addEventListener("change", dySaveDraft);

  try {
    const d = JSON.parse(localStorage.getItem(DIARY_DRAFT_KEY) || "null");
    if (d && (d.text || d.title)) {
      diaryInput.value = d.text || "";
      diaryTitle.value = d.title || "";
      if (d.mood) diaryMood.value = d.mood;
      dyDraft.textContent = "draft restored";
    }
  } catch {}
  dyUpdateCount();

  saveDiaryBtn.addEventListener("click", () => {
    const text = diaryInput.value.trim();
    const fotos = window.dyFotoGet ? dyFotoGet() : [];
    if (!text && !fotos.length) return;
    const title = diaryTitle.value.trim();
    const tags = String(dyTagsInput()?.value || "")
      .split(/[,、，]/)
      .map((t) => t.trim().replace(/^#+/, ""))
      .filter(Boolean)
      .slice(0, 12);

    const entries = getDiaryEntries();

    if (dyEditingId) {
      const it = entries.find((x) => x.id === dyEditingId);
      if (it) {
        it.text = text;
        it.title = title;
        it.mood = diaryMood.value;
        it.edited = true;
        it.tags = tags;
        it.photos = fotos;
      }
    } else {
      const ts = Date.now();
      entries.unshift({
        id: `${ts}-${Math.random().toString(36).slice(2, 7)}`,
        ts,
        date: new Date(ts).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" }),
        mood: diaryMood.value,
        title,
        text,
        tags,
        published: true,
        photos: fotos,
      });
    }

    saveDiaryEntries(entries);
    dyResetForm();
    renderDiaryEntries();
    applyMoodPublishedStyle();
  });
}

if (exportDiaryBtn) {
  exportDiaryBtn.addEventListener("click", () => {
    const entries = getDiaryEntries();
    const content = entries
      .map(
        (e) =>
          `[${new Date(e.ts).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" })}] (${e.mood})${(e.tags || []).map((t) => " #" + t).join("")}\n${e.title ? e.title + "\n" : ""}${e.text}\n-------------------`,
      )
      .join("\n");
    const blob = new Blob([content || "Nessuna nota salvata."], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "diario-privato.txt";
    a.click();
    URL.revokeObjectURL(url);
  });
}

renderDiaryEntries();


// ==========================================
// UPGRADED 80s PAC-MAN (vanilla JS)
// ==========================================
(function initUpgradedPacman() {
  var canvas = document.getElementById("pacCanvas");
  var ctx = canvas ? canvas.getContext("2d") : null;
  var scoreEl = document.getElementById("pacScore");
  var bestEl = document.getElementById("pacBest");
  var levelEl = document.getElementById("pacLevel");
  var livesEl = document.getElementById("pacLives");
  var startBtn = document.getElementById("startPacBtn");
  var pauseBtn = document.getElementById("pausePacBtn");
  var muteBtn = document.getElementById("mutePacBtn");
  var ov = document.getElementById("pacOverlay");
  var ovTitle = document.getElementById("pacOverlayTitle");
  var ovSub = document.getElementById("pacOverlaySub");
  var dpad = document.querySelectorAll("#game-pacman .dpad-btn");
  if (!canvas || !ctx) return;

  var BEST_KEY = "soft_signal_pacman_best_v1";
  var TILE = 20;
  var BASE_MAP = [
    "#################",
    "#o......#......o#",
    "#.##.##.#.##.##.#",
    "#...............#",
    "#.##.#.###.#.##.#",
    "#....#..#..#....#",
    "####.##   ##.####",
    "T   .  # #  .   T",
    "####.# GGG #.####",
    "#....# ### #....#",
    "#.##.... ....##.#",
    "#..#.#.###.#.#..#",
    "#..#.#..#..#.#..#",
    "#o.............o#",
    "#################"
  ];
  var ROWS = BASE_MAP.length;
  var COLS = BASE_MAP[0].length;
  canvas.width = COLS * TILE;
  canvas.height = ROWS * TILE;

  var GHOST_DEF = [
    { name: "BLINKY", color: "#ef4444", x: 8, y: 8 },
    { name: "PINKY", color: "#f472b6", x: 7, y: 8 },
    { name: "INKY", color: "#38bdf8", x: 9, y: 8 },
    { name: "CLYDE", color: "#f59e0b", x: 8, y: 7 }
  ];

  var sfxOn = true;
  var actx = null;
  function tone(f, d, type, v, delay) {
    if (!sfxOn) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = actx || new AC();
      if (actx.state === "suspended") actx.resume();
      var t = actx.currentTime + (delay || 0);
      var o = actx.createOscillator();
      var g = actx.createGain();
      o.type = type || "square";
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(v || 0.05, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g);
      g.connect(actx.destination);
      o.start(t);
      o.stop(t + d);
    } catch (e) {}
  }

  var state = "IDLE"; // IDLE, PLAYING, PAUSED, GAME_OVER
  var map = [];
  var score = 0;
  var best = Number(localStorage.getItem(BEST_KEY) || "0") || 0;
  var level = 1;
  var lives = 3;
  var frightened = 0;
  var tick = 0;
  var pac = { x: 8, y: 13, dir: "left", next: "left", mouth: 0 };
  var ghosts = [];
  var wakaToggle = false;

  function loadMap() {
    map = BASE_MAP.map(function (r) { return r.split(""); });
  }
  function resetActors() {
    pac = { x: 8, y: 13, dir: "left", next: "left", mouth: 0 };
    ghosts = GHOST_DEF.map(function (g) {
      return { name: g.name, color: g.color, x: g.x, y: g.y, homeX: g.x, homeY: g.y, dir: "up" };
    });
  }
  function updateHud() {
    if (scoreEl) scoreEl.textContent = String(score).padStart(2, "0");
    if (bestEl) bestEl.textContent = String(best).padStart(2, "0");
    if (levelEl) levelEl.textContent = String(level);
    if (livesEl) livesEl.textContent = "●".repeat(Math.max(0, lives)) || "—";
    if (pauseBtn) pauseBtn.textContent = state === "PAUSED" ? "RESUME" : "PAUSE";
    if (muteBtn) muteBtn.textContent = sfxOn ? "SFX ON" : "MUTED";
  }
  function showOv(title, sub) {
    if (!ov) return;
    if (!title) { ov.classList.add("hidden"); return; }
    ov.classList.remove("hidden");
    if (ovTitle) ovTitle.textContent = title;
    if (ovSub) ovSub.textContent = sub || "";
  }
  function canWalk(x, y) {
    if (y === 7 && (x < 0 || x >= COLS)) return true;
    if (y < 0 || y >= ROWS || x < 0 || x >= COLS) return false;
    return map[y][x] !== "#";
  }
  function delta(d) {
    if (d === "up") return { dx: 0, dy: -1 };
    if (d === "down") return { dx: 0, dy: 1 };
    if (d === "left") return { dx: -1, dy: 0 };
    return { dx: 1, dy: 0 };
  }
  function dotsLeft() {
    var c = 0;
    for (var y = 0; y < ROWS; y++)
      for (var x = 0; x < COLS; x++)
        if (map[y][x] === "." || map[y][x] === "o") c++;
    return c;
  }
  function setDir(d) {
    if (!d) return;
    pac.next = d;
    if (state === "IDLE" || state === "GAME_OVER") startNewGame();
  }
  function startNewGame() {
    score = 0;
    level = 1;
    lives = 3;
    frightened = 0;
    loadMap();
    resetActors();
    state = "PLAYING";
    showOv("", "");
    updateHud();
    tone(523, 0.09, "square", 0.05, 0);
    tone(659, 0.09, "square", 0.05, 0.09);
    tone(784, 0.14, "square", 0.05, 0.18);
  }
  function togglePause() {
    if (state === "PLAYING") { state = "PAUSED"; showOv("PAUSED", "PRESS RESUME"); updateHud(); }
    else if (state === "PAUSED") { state = "PLAYING"; showOv("", ""); updateHud(); }
  }
  function isPacVisible() {
    var tab = document.getElementById("tab-arcade");
    var box = document.getElementById("game-pacman");
    return Boolean(tab && tab.classList.contains("active") && box && box.classList.contains("active-game"));
  }
  function step() {
    if (state !== "PLAYING" || !isPacVisible()) return;
    tick++;
    pac.mouth = (pac.mouth + 1) % 2;

    var nd = delta(pac.next);
    if (canWalk(pac.x + nd.dx, pac.y + nd.dy)) pac.dir = pac.next;
    var cd = delta(pac.dir);
    var nx = pac.x + cd.dx, ny = pac.y + cd.dy;
    if (canWalk(nx, ny)) {
      if (ny === 7 && nx < 0) nx = COLS - 1;
      else if (ny === 7 && nx >= COLS) nx = 0;
      pac.x = nx; pac.y = ny;
    }

    var cell = map[pac.y][pac.x];
    if (cell === ".") {
      map[pac.y][pac.x] = " ";
      score += 10;
      wakaToggle = !wakaToggle;
      tone(wakaToggle ? 440 : 340, 0.04, "triangle", 0.04);
    } else if (cell === "o") {
      map[pac.y][pac.x] = " ";
      score += 50;
      frightened = 36;
      tone(220, 0.12, "square", 0.06, 0);
      tone(520, 0.14, "square", 0.06, 0.08);
    }
    if (score > best) { best = score; localStorage.setItem(BEST_KEY, String(best)); }

    if (frightened > 0) frightened--;

    var moveGhost = tick % Math.max(2, 4 - Math.min(2, level - 1)) === 0 || (frightened === 0 && tick % 2 === 0);
    if (moveGhost) {
      var dirs = ["up", "down", "left", "right"];
      ghosts.forEach(function (g) {
        var opts = dirs.filter(function (d) {
          var v = delta(d);
          return canWalk(g.x + v.dx, g.y + v.dy);
        });
        if (!opts.length) return;
        opts.sort(function (a, b) {
          var va = delta(a), vb = delta(b);
          var da = Math.abs(g.x + va.dx - pac.x) + Math.abs(g.y + va.dy - pac.y);
          var db = Math.abs(g.x + vb.dx - pac.x) + Math.abs(g.y + vb.dy - pac.y);
          return frightened > 0 ? db - da : da - db;
        });
        var pick = Math.random() < 0.72 ? opts[0] : opts[Math.floor(Math.random() * opts.length)];
        var mv = delta(pick);
        g.x = g.x + mv.dx;
        g.y = g.y + mv.dy;
        if (g.y === 7 && g.x < 0) g.x = COLS - 1;
        else if (g.y === 7 && g.x >= COLS) g.x = 0;
        g.dir = pick;
      });
    }

    for (var i = 0; i < ghosts.length; i++) {
      var g = ghosts[i];
      if (g.x === pac.x && g.y === pac.y) {
        if (frightened > 0) {
          score += 200;
          if (score > best) { best = score; localStorage.setItem(BEST_KEY, String(best)); }
          g.x = g.homeX; g.y = g.homeY;
          tone(780, 0.14, "square", 0.06);
        } else {
          lives--;
          tone(260, 0.2, "sawtooth", 0.06, 0);
          tone(140, 0.3, "sawtooth", 0.06, 0.16);
          if (lives <= 0) {
            state = "GAME_OVER";
            showOv("GAME OVER", "PRESS PLAY");
          } else {
            resetActors();
            frightened = 0;
          }
          break;
        }
      }
    }

    if (dotsLeft() === 0) {
      level++;
      score += 100;
      loadMap();
      resetActors();
      frightened = 0;
      tone(523, 0.08, "square", 0.06, 0);
      tone(659, 0.08, "square", 0.06, 0.09);
      tone(784, 0.08, "square", 0.06, 0.18);
      tone(1046, 0.18, "square", 0.06, 0.27);
    }

    updateHud();
    draw();
  }

  function draw() {
    ctx.fillStyle = "#040410";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var ch = map[y][x];
        var px = x * TILE, py = y * TILE;
        if (ch === "#") {
          ctx.fillStyle = "#172554";
          ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
          ctx.strokeStyle = "#3b82f6";
          ctx.lineWidth = 1.6;
          ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
        } else if (ch === ".") {
          ctx.fillStyle = "#fef08a";
          ctx.beginPath();
          ctx.arc(px + TILE / 2, py + TILE / 2, 2.3, 0, Math.PI * 2);
          ctx.fill();
        } else if (ch === "o") {
          ctx.fillStyle = "#fde047";
          ctx.beginPath();
          ctx.arc(px + TILE / 2, py + TILE / 2, 5 + (tick % 2), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    var cx = pac.x * TILE + TILE / 2, cy = pac.y * TILE + TILE / 2;
    var ang = pac.dir === "right" ? 0 : pac.dir === "down" ? Math.PI / 2 : pac.dir === "left" ? Math.PI : -Math.PI / 2;
    var mouth = pac.mouth ? 0.65 : 0.16;
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, TILE * 0.44, ang + mouth, ang + Math.PI * 2 - mouth);
    ctx.closePath();
    ctx.fill();

    ghosts.forEach(function (g) {
      var gx = g.x * TILE + TILE / 2, gy = g.y * TILE + TILE / 2;
      var col = frightened > 0 ? (frightened < 10 && tick % 2 ? "#ffffff" : "#2563eb") : g.color;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(gx, gy - 1, TILE * 0.42, Math.PI, 0);
      ctx.lineTo(gx + TILE * 0.42, gy + TILE * 0.38);
      ctx.lineTo(gx - TILE * 0.42, gy + TILE * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(gx - 3, gy - 2, 2.3, 0, Math.PI * 2);
      ctx.arc(gx + 3, gy - 2, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1e1b4b";
      ctx.beginPath();
      ctx.arc(gx - 3, gy - 2, 1.1, 0, Math.PI * 2);
      ctx.arc(gx + 3, gy - 2, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "bold 6px Space Mono, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff";
      ctx.fillText(g.name, gx, gy - 10);
    });
  }

  dpad.forEach(function (b) { b.addEventListener("click", function () { setDir(b.dataset.dir); }); });
  if (startBtn) startBtn.addEventListener("click", startNewGame);
  if (pauseBtn) pauseBtn.addEventListener("click", togglePause);
  if (muteBtn) muteBtn.addEventListener("click", function () { sfxOn = !sfxOn; updateHud(); });

  window.addEventListener("keydown", function (e) {
    if (!isPacVisible()) return;
    if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].indexOf(e.key) >= 0) e.preventDefault();
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") setDir("up");
    else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") setDir("down");
    else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") setDir("left");
    else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") setDir("right");
    else if (e.key === "p" || e.key === "P") togglePause();
  });

  var tx = 0, ty = 0;
  canvas.addEventListener("touchstart", function (e) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  canvas.addEventListener("touchend", function (e) {
    var dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    setDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  });

  loadMap();
  resetActors();
  updateHud();
  draw();
  setInterval(step, 175);
})();
