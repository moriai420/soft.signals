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
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("blob error"))),
        "image/jpeg",
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image load error"));
    };
    img.src = url;
  });
}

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
  bgRef: ""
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
    try { URL.revokeObjectURL(livePreviewObjectUrl); } catch {}
  }
  livePreviewObjectUrl = nextUrl || "";
}

function formatBrandTitle(rawName) {
  const clean = String(rawName || "").trim();
  if (!clean) return "SOFT.SIGNAL";
  const possessive = /['’]s$/i.test(clean) ? clean : `${clean}'s`;
  return `SOFT.SIGNAL // ${possessive.toUpperCase()}`;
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
      console.warn("Errore caricamento sfondo salvato:", err);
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
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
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
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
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
    try { sessionStorage.setItem(SESSION_UNLOCK_KEY, "1"); } catch {}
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
    return flash(setupMsg, "inserisci un PIN da 4 a 6 cifre numeriche");
  }
  if (pinVal !== pinConfirm) {
    return flash(setupMsg, "i due PIN non coincidono");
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
        return flash(setupMsg, "scegli un'immagine per lo sfondo");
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
      bgRef
    };

    const savedStyleOk = lsSet(STYLE_KEY, nextStyle);
    const savedPinOk = await saveNewPin(pinVal);
    if (!savedStyleOk || !savedPinOk) {
      saveSetupBtn.disabled = false;
      return flash(setupMsg, "impossibile salvare in questo browser/modalità");
    }

    await applyStyleConfig(nextStyle);
    try { sessionStorage.setItem(SESSION_UNLOCK_KEY, "1"); } catch {}
    applyUnlockedState();
  } catch (err) {
    console.error("Errore salvataggio setup:", err);
    flash(setupMsg, "errore durante il salvataggio");
  }
  saveSetupBtn.disabled = false;
});

unlockBtn?.addEventListener("click", tryUnlock);
secretCodeInput?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") tryUnlock();
});

function openPrefModal() {
  if (!prefModal) return;
  const st = { ...DEFAULT_STYLE, ...lsGet(STYLE_KEY, DEFAULT_STYLE) };
  if (prefNameInput) prefNameInput.value = st.ownerName || "";
  if (prefColor1) prefColor1.value = st.primaryColor || DEFAULT_STYLE.primaryColor;
  if (prefColor2) prefColor2.value = st.secondaryColor || DEFAULT_STYLE.secondaryColor;
  if (prefBgMode) prefBgMode.value = st.bgMode || "image";
  if (prefBgFileInput) prefBgFileInput.value = "";
  if (curPinChangeInput) curPinChangeInput.value = "";
  if (newPinChangeInput) newPinChangeInput.value = "";
  if (confirmPinChangeInput) confirmPinChangeInput.value = "";
  if (prefMsg) prefMsg.textContent = "";
  prefModal.classList.remove("hidden");
}

function closePrefModal() {
  if (prefModal) prefModal.classList.add("hidden");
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

  const updated = {
    ownerName: (prefNameInput?.value || "").trim(),
    primaryColor: prefColor1?.value || DEFAULT_STYLE.primaryColor,
    secondaryColor: prefColor2?.value || DEFAULT_STYLE.secondaryColor,
    bgMode,
    bgRef
  };

  lsSet(STYLE_KEY, updated);
  await applyStyleConfig(updated);
  if (prefBgFileInput) prefBgFileInput.value = "";
  flash(prefMsg, "stile salvato ✓");
});

changePinBtn?.addEventListener("click", async () => {
  const curVal = (curPinChangeInput?.value || "").trim();
  const nextVal = (newPinChangeInput?.value || "").trim();
  const confVal = (confirmPinChangeInput?.value || "").trim();

  if (!(await verifySavedPin(curVal))) {
    return flash(prefMsg, "PIN attuale non valido");
  }
  if (!/^\d{4,6}$/.test(nextVal)) {
    return flash(prefMsg, "il nuovo PIN deve avere da 4 a 6 cifre");
  }
  if (nextVal !== confVal) {
    return flash(prefMsg, "la conferma del nuovo PIN non coincide");
  }

  await saveNewPin(nextVal);
  curPinChangeInput.value = "";
  newPinChangeInput.value = "";
  confirmPinChangeInput.value = "";
  flash(prefMsg, "PIN aggiornato ✓");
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
    box: "TOOLBOX.DIR"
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
      activateTab(targetTab);
    });
  });

  const initiallyActive = tabButtons.find((b) => b.classList.contains("active"));
  activateTab(initiallyActive ? initiallyActive.getAttribute("data-tab") : "playlist");
})();

// ==========================================
// SOTTOTAB BOX + ARCADE + RIMOZIONE FILTRO MOOD DIARY
// ==========================================
(function initSubTabsAndDiaryFilter() {
  // 1. Rimuovi il filtro mood accanto a "preferite" nel Diary
  const moodFilter = document.getElementById("dyMoodFilter");
  if (moodFilter) moodFilter.remove();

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
  const backToGamesBtn = document.getElementById("backToGamesBtn");

  function activateGame(gameName) {
    if (!gameName) return;
    gameButtons.forEach((btn) => {
      const active = btn.getAttribute("data-game") === gameName;
      btn.classList.toggle("active-sub", active);
      btn.classList.toggle("orange-accent", active);
      btn.classList.toggle("black-accent", !active);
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

  const extraFrame = document.getElementById("extraFrame");

backToGamesBtn?.addEventListener("click", (e) => {
  e.preventDefault();
  activateGame("extra");
  if (extraFrame && extraFrame.contentWindow) {
    try {
      extraFrame.contentWindow.postMessage({ type: "reset-extra-home" }, "*");
    } catch {}
    // Se il contenuto è sullo stesso origin, prova anche a riportarlo all'inizio
    try {
      const targetUrl = new URL("games/index.html", window.location.href).href;
      if (extraFrame.src !== targetUrl) {
        extraFrame.src = "games/index.html";
      } else {
        extraFrame.contentWindow.location.reload();
      }
    } catch {
      extraFrame.src = "games/index.html";
    }
  }
});

  if (gameButtons.length && gameBoxes.length) {
    const currentGame = gameButtons.find((b) => b.classList.contains("active-sub"))?.getAttribute("data-game") || "pacman";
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
      empty.textContent = "nessuna mappa salvata ancora: premi + per aggiungere i link che vuoi.";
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
      title.textContent = item.title || "mappa senza titolo";

      const link = document.createElement("a");
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "retro-btn small-btn pink-accent";
      link.style.display = "inline-block";
      link.style.marginTop = "6px";
      link.style.textDecoration = "none";
      link.textContent = "↗ APRI MAPPA";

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
      delBtn.setAttribute("aria-label", "Elimina mappa");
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
      return flash(msgEl, "inserisci almeno un nome o un link.");
    }
    if (!url) {
      return flash(msgEl, "inserisci un link valido.");
    }

    places.unshift({
      id: Date.now().toString(36),
      title: title || url,
      url,
      note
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
    top: Math.min(maxTop, Math.max(6, top))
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
    try { localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch {}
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
    origTop: rect.top
  };
  boxEl.classList.add("dragging");
  try { boxEl.setPointerCapture(e.pointerId); } catch {}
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