// READ-ME.EXE: bottom-left icon with the site's tutorial and tools.
// Pages: tutorial, what's new, settings, diary PIN, message me, backup.
// Configured from site-config.js (window.SITE) and uses extras/extras.js (window.SS).
// Shared across all sites: to remove it just delete readme/ and the lines in index.html.
(() => {
  const SS = window.SS || null;
  const SITE = window.SITE || {};
  const SEEN_KEY = "rm_seen_v1";
  const BACKUP_KEY = "rm_last_backup_v1";
  const APP_ID = "soft-signal-backup";
  const PREFIXES = (SITE.storagePrefixes && SITE.storagePrefixes.length ? SITE.storagePrefixes : ["nfc_"]).slice();
  const EXTRA_KEYS = ["rm_settings_v1", "rm_diary_pin_v1"];
  const DB_NAMES = SITE.dbNames || [];
  const DB_OK = /nfc|diar|foto|blob/i;
  // FULL BACKUP: saves ALL site keys, except the technical ones below.
  // That way any new section (with any key name) gets included in the backup without touching the config.
  const SKIP = [/^g_state$/, /^_grecaptcha/, /^rm_seen/, /^firebase:/, /^loglevel/];
  const mine = (k) => EXTRA_KEYS.includes(k) || PREFIXES.some((p) => k.startsWith(p)) || !SKIP.some((r) => r.test(k));

  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;

  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const has = (id) => !!document.getElementById(id);
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const mb = (n) => (n / 1048576).toFixed(1);

  /* ================= BACKUP ================= */
  const openExisting = (name) => new Promise((res, rej) => {
    const r = indexedDB.open(name);
    r.onupgradeneeded = () => { try { r.transaction.abort(); } catch {} };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error("blocked"));
  });

  // on import: if the database doesn't exist yet (new phone) create it with the same "shelves" as the backup
  const openOrCreate = (name, metas) => new Promise((res, rej) => {
    const r = indexedDB.open(name);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const m of metas) {
        if (db.objectStoreNames.contains(m.store)) continue;
        const opt = { autoIncrement: !!m.ai };
        if (m.kp !== null && m.kp !== undefined) opt.keyPath = m.kp;
        db.createObjectStore(m.store, opt);
      }
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error("blocked"));
  });

  async function dbNames() {
    const out = new Set(DB_NAMES);
    try {
      if (window.indexedDB && indexedDB.databases) {
        for (const d of await indexedDB.databases()) if (d.name && true) out.add(d.name);
      }
    } catch {}
    if (!out.size) out.add("nfc_blobs_v1");
    return [...out];
  }
  const okDb = (n) => !!n;

  const toDataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });

  async function ser(v) {
    if (v instanceof Blob) return { __blob: await toDataUrl(v), type: v.type || "", name: v.name || null };
    if (v instanceof Date) return { __date: v.toISOString() };
    if (Array.isArray(v)) { const a = []; for (const x of v) a.push(await ser(x)); return a; }
    if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) { const o = {}; for (const k of Object.keys(v)) o[k] = await ser(v[k]); return o; }
    return v;
  }
  async function deser(v) {
    if (Array.isArray(v)) { const a = []; for (const x of v) a.push(await deser(x)); return a; }
    if (v && typeof v === "object") {
      if (typeof v.__blob === "string") { const b = await (await fetch(v.__blob)).blob(); return new Blob([b], { type: v.type || b.type }); }
      if (typeof v.__date === "string") return new Date(v.__date);
      const o = {}; for (const k of Object.keys(v)) o[k] = await deser(v[k]); return o;
    }
    return v;
  }
  const readStore = (db, name) => new Promise((res, rej) => {
    const tx = db.transaction(name, "readonly"), s = tx.objectStore(name);
    const kq = s.getAllKeys(), vq = s.getAll();
    tx.oncomplete = () => res({ kp: s.keyPath, ai: s.autoIncrement, keys: kq.result, vals: vq.result });
    tx.onerror = tx.onabort = () => rej(tx.error);
  });

  async function buildBackup(progress) {
    const ls = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && mine(k)) ls[k] = localStorage.getItem(k); }
    const parts = [`{"app":${JSON.stringify(APP_ID)},"site":${JSON.stringify(SITE.id || "")},"v":2,"created":${JSON.stringify(new Date().toISOString())},"title":${JSON.stringify(document.title)},"ls":${JSON.stringify(ls)},"idb":[`];
    let firstDb = true, files = 0;
    for (const name of await dbNames()) {
      let db; try { db = await openExisting(name); } catch { continue; }
      parts.push((firstDb ? "" : ",") + `{"name":${JSON.stringify(name)},"stores":[`); firstDb = false;
      let firstSt = true;
      for (const sn of [...db.objectStoreNames]) {
        const info = await readStore(db, sn);
        parts.push((firstSt ? "" : ",") + `{"store":${JSON.stringify(sn)},"kp":${JSON.stringify(info.kp)},"ai":${info.ai ? "true" : "false"},"items":[`); firstSt = false;
        for (let i = 0; i < info.vals.length; i++) { parts.push((i ? "," : "") + JSON.stringify([info.keys[i], await ser(info.vals[i])])); files++; if (progress) progress(files); }
        parts.push("]}");
      }
      parts.push("]}"); db.close();
    }
    parts.push("]}");
    return { blob: new Blob(parts, { type: "application/json" }), files, texts: Object.keys(ls).length };
  }

  async function saveFile(blob, name) {
    const file = new File([blob], name, { type: "application/json" });
    const touch = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return true; } catch (e) { if (e && e.name === "AbortError") return false; }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }
  async function readBackup(file) {
    const data = JSON.parse(await file.text());
    if (!data || data.app !== APP_ID || typeof data.ls !== "object") throw new Error("invalid file");
    if (data.site && SITE.id && data.site !== SITE.id) throw new Error("other site");
    return data;
  }
  async function applyBackup(data) {
    for (const [k, v] of Object.entries(data.ls || {})) if (mine(k) && typeof v === "string") lsSet(k, v);
    for (const d of data.idb || []) {
      if (!d || !okDb(d.name)) continue;
      let db; try { db = await openOrCreate(d.name, d.stores || []); } catch { continue; }
      for (const s of d.stores || []) {
        if (!db.objectStoreNames.contains(s.store)) continue;
        const vals = [];
        for (const [k, v] of s.items || []) vals.push([k, await deser(v)]);
        await new Promise((res, rej) => {
          const tx = db.transaction(s.store, "readwrite"), os = tx.objectStore(s.store);
          for (const [k, v] of vals) { if (os.keyPath !== null) os.put(v); else os.put(v, k); }
          tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error);
        });
      }
      db.close();
    }
  }
  const fmtDate = (iso) => { try { return new Date(iso).toLocaleString("en-US", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch { return ""; } };
  const slug = (s) => (s || "site").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  function initBackup(root) {
    const box = el("div", "rm-actions");
    const exp = el("button", "rm-btn rm-accent rm-wide", "⬇ EXPORT BACKUP"); exp.type = "button";
    const imp = el("button", "rm-btn rm-wide", "⬆ IMPORT BACKUP"); imp.type = "button";
    const ok = el("button", "rm-btn rm-next rm-wide", "✓ CONFIRM: OVERWRITE DATA"); ok.type = "button"; ok.hidden = true;
    const file = el("input"); file.type = "file"; file.accept = ".json,application/json"; file.hidden = true;
    const st = el("p", "rm-status"); st.setAttribute("role", "status");
    const last = lsGet(BACKUP_KEY);
    st.textContent = last ? `last backup: ${fmtDate(last)}` : "no backup made yet.";
    box.append(exp, imp, ok, file, st); root.append(box);
    let pending = null, busy = false;

    exp.addEventListener("click", async () => {
      if (busy) return; busy = true; exp.disabled = true; ok.hidden = true; pending = null;
      try {
        st.textContent = "preparing backup...";
        const { blob, files, texts } = await buildBackup((n) => { st.textContent = `preparing backup... (${n} files)`; });
        const name = `backup-${slug(SITE.id || document.title)}-${new Date().toISOString().slice(0, 10)}.json`;
        const saved = await saveFile(blob, name);
        if (saved) { lsSet(BACKUP_KEY, new Date().toISOString()); st.textContent = `done ✓ ${texts} items + ${files} files (${mb(blob.size)} MB). keep it somewhere safe.`; }
        else st.textContent = "save canceled.";
      } catch (e) { st.textContent = "couldn't create the backup (file too large or storage full)."; }
      busy = false; exp.disabled = false;
    });
    imp.addEventListener("click", () => { ok.hidden = true; pending = null; file.value = ""; file.click(); });
    file.addEventListener("change", async () => {
      const f = file.files && file.files[0]; if (!f) return;
      try {
        st.textContent = "reading file...";
        pending = await readBackup(f);
        st.textContent = `backup from ${fmtDate(pending.created)}. warning: data on this device with the same name will be overwritten.`;
        ok.hidden = false;
      } catch (e) { pending = null; ok.hidden = true; st.textContent = e && e.message === "other site" ? "this backup is from another site." : "this file is not a valid backup for this site."; }
    });
    ok.addEventListener("click", async () => {
      if (!pending || busy) return; busy = true; ok.disabled = true;
      try { st.textContent = "importing..."; await applyBackup(pending); st.textContent = "done ✓ reloading site..."; setTimeout(() => location.reload(), 1200); }
      catch { st.textContent = "import failed. current data may only be partially updated: try again."; ok.disabled = false; busy = false; }
    });
  }

  /* ================= EXTRA PAGES (settings, PIN, message me) ================= */
  const seg = (opts, current, onChange) => {
    const w = el("div", "rm-seg");
    opts.forEach((o) => {
      const b = el("button", "rm-btn" + (o === current ? " on" : ""), o); b.type = "button"; b.setAttribute("aria-pressed", o === current ? "true" : "false");
      b.addEventListener("click", () => { [...w.children].forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); onChange(o); });
      w.append(b);
    });
    return w;
  };
  const toggle = (val, onChange) => {
    const b = el("button", "rm-btn" + (val ? " on" : ""), val ? "ON" : "OFF"); b.type = "button"; b.setAttribute("aria-pressed", val ? "true" : "false");
    b.addEventListener("click", () => { val = !val; b.classList.toggle("on", val); b.textContent = val ? "ON" : "OFF"; b.setAttribute("aria-pressed", val ? "true" : "false"); onChange(val); });
    return b;
  };
  const row = (label, ctl) => { const r = el("div", "rm-row"); r.append(el("span", "", label), ctl); return r; };

  function initSettings(root) {
    const S = SS.settings.get();
    const box = el("div", "rm-set");
    box.append(row("theme", seg(SS.settings.themes, S.theme, (v) => SS.settings.set("theme", v))));
    box.append(row("large text", toggle(S.big, (v) => SS.settings.set("big", v))));
    box.append(row("reduced motion", toggle(S.calm, (v) => SS.settings.set("calm", v))));
    box.append(row("sounds and vibration", toggle(S.sound, (v) => SS.settings.set("sound", v))));
    root.append(box);
  }

  function initPin(root) {
    const st = el("p", "rm-status"); st.setAttribute("role", "status");
    const box = el("div", "rm-actions");
    const mk = (ph) => { const i = el("input", "rm-input"); i.type = "password"; i.inputMode = "numeric"; i.pattern = "[0-9]*"; i.maxLength = 6; i.placeholder = ph; i.autocomplete = "off"; return i; };
    const valid = (v) => /^\d{4,6}$/.test(v);
    function draw() {
      box.innerHTML = ""; st.textContent = ""; st.className = "rm-status";
      if (!SS.pin.has()) {
        const a = mk("new PIN (4-6 digits)"), b = mk("repeat PIN");
        const go = el("button", "rm-btn rm-accent rm-wide", "SET PIN"); go.type = "button";
        go.addEventListener("click", async () => {
          if (!valid(a.value)) { st.className = "rm-status rm-err"; st.textContent = "PIN must be 4 to 6 digits."; return; }
          if (a.value !== b.value) { st.className = "rm-status rm-err"; st.textContent = "the two PINs don't match."; return; }
          await SS.pin.set(a.value); draw(); st.className = "rm-status rm-ok"; st.textContent = "PIN set ✓";
        });
        box.append(a, b, go, st);
      } else {
        const cur = mk("current PIN"), nw = mk("new PIN (only to change it)");
        const ch = el("button", "rm-btn rm-accent rm-wide", "CHANGE PIN"); ch.type = "button";
        const rm = el("button", "rm-btn rm-wide", "REMOVE PIN"); rm.type = "button";
        ch.addEventListener("click", async () => {
          if (!(await SS.pin.verify(cur.value))) { st.className = "rm-status rm-err"; st.textContent = "wrong current PIN."; return; }
          if (!valid(nw.value)) { st.className = "rm-status rm-err"; st.textContent = "new PIN must be 4 to 6 digits."; return; }
          await SS.pin.set(nw.value); draw(); st.className = "rm-status rm-ok"; st.textContent = "PIN changed ✓";
        });
        rm.addEventListener("click", async () => {
          if (!(await SS.pin.verify(cur.value))) { st.className = "rm-status rm-err"; st.textContent = "wrong current PIN."; return; }
          SS.pin.remove(); draw(); st.className = "rm-status rm-ok"; st.textContent = "PIN removed ✓";
        });
        box.append(cur, nw, ch, rm, st);
      }
    }
    draw(); root.append(box);
  }

  function initContact(root) {
    const c = SS.contact.cfg(), box = el("div", "rm-actions");
    const ta = el("textarea", "rm-input"); ta.placeholder = "write a message (or pick a quick one)"; ta.maxLength = 500;
    const st = el("p", "rm-status"); st.setAttribute("role", "status");
    const presets = (c.presets && c.presets.length ? c.presets : []);
    presets.forEach((p) => { const b = el("button", "rm-btn rm-wide", esc(p)); b.type = "button"; b.addEventListener("click", () => { ta.value = p; }); box.append(b); });
    box.append(ta);
    const send = (kind) => {
      const text = ta.value.trim();
      if (!text) { st.className = "rm-status rm-err"; st.textContent = "write or choose a message."; return; }
      if (kind === "wa") { window.open(SS.contact.waUrl(text), "_blank", "noopener"); st.textContent = ""; return; }
      const done = () => { st.className = "rm-status rm-ok"; st.textContent = "message copied: paste it in the chat ✓"; window.open(SS.contact.tgUrl(), "_blank", "noopener"); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done); else done();
    };
    if (SS.contact.hasWa()) { const b = el("button", "rm-btn rm-accent rm-wide", "SEND ON WHATSAPP"); b.type = "button"; b.addEventListener("click", () => send("wa")); box.append(b); }
    if (SS.contact.hasTg()) { const b = el("button", "rm-btn rm-wide", "OPEN TELEGRAM"); b.type = "button"; b.addEventListener("click", () => send("tg")); box.append(b); }
    box.append(st); root.append(box);
  }

  /* ================= PAGES ================= */
  const installHtml = () => {
    if (standalone) return `<p>✓ you're already using the site as an app, nice!</p><p class="rm-note">if you switch phones, remember to make a backup (dedicated page).</p>`;
    const ios = `<p><b>iPhone / iPad (Safari)</b></p><ol><li>open the site in <b>Safari</b> (not inside another app).</li><li>tap <b>Share</b> (the square with an arrow pointing up: at the bottom on iPhone, top right on iPad).</li><li>scroll and tap <b>Add to Home Screen</b>.</li><li>tap <b>Add</b>. the icon appears among your apps.</li></ol>`;
    const and = `<p><b>Android (Chrome)</b></p><ol><li>open the site with <b>Chrome</b>.</li><li>tap the <b>three dots</b> in the top right.</li><li>choose <b>Install app</b> (or <b>Add to Home screen</b>) and confirm.</li></ol>`;
    return `<p>this way the site opens full screen, like an app, with its own icon on the Home screen.</p>` + (isAndroid ? and + ios : ios + and)
      + `<p class="rm-note">on iPhone/iPad it also helps prevent losing saved data: the browser may clear data for sites you haven't opened for a long time, but not for a site added to the Home screen. after installing, always open the site from that icon.</p>`;
  };
  const newsHtml = () => {
    const list = SS ? SS.news.entries(3) : [];
    if (!list.length) return "<p>no news for now.</p>";
    return list.map((c) => `<div class="rm-news"><b class="v">v${esc(c.v)}${c.date ? " · " + esc(c.date) : ""}</b><ul>${(c.items || []).map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>`).join("");
  };

  function buildPages() {
    const P = [];
    const unseen = SS && SS.news.unseen();
    if (unseen) P.push({ id: "news", t: "🆕 what's new", h: newsHtml, on: () => { SS.news.markSeen(); paintBadge(); } });
    P.push(
      { id: "welcome", t: "★ welcome!", h: () => `<p>this is your space: music, photos, mini-games, a private diary, and a few handy tools.</p><p>everything you write, add, or check off stays saved <b>on your device</b> (it doesn't go online). if you switch phones or clear browser data, you lose it: that's what <b>💾 backup</b> is for.</p><p>this tutorial takes a minute: use <b>NEXT</b> / <b>BACK</b> below. you can reopen it anytime from the <b>read-me.exe</b> icon.</p><p>want to see the buttons one by one, with arrows? tap below.</p>`, init: (root) => {
        if (!window.SSTour) return;
        const b = el("button", "rm-btn rm-accent rm-wide", "▶ ARROW TOUR"); b.type = "button";
        b.addEventListener("click", () => { close(); window.SSTour.start(); });
        root.append(b);
      } },
      { id: "star", t: "★ the star", h: () => `<p>the <b>star</b> next to the title opens the menu:</p><ul><li><b>aura</b>: dashboard with time, mp3, habits, countdown, and shortcuts. with <b>edit</b> you move or hide boxes and pick the top color.</li><li><b>habits</b>: daily habits to check off. tapping a suggestion fills in the name and kaomoji.</li><li><b>countdown</b>: days left until a date, with a photo or kaomoji.</li><li><b>items wishlist</b>: things you wish for, with <b>+</b> you add one.</li></ul>` },
      ...(has("prefShowGenshin") ? [{ id: "genshin", t: "✧ GENSHIN TRACKER", h: () => `<p>the Genshin Tracker is optional. to turn it on:</p><ol><li>tap <b>⚙</b> next to the clock to open settings.</li><li>tick <b>enable Genshin Tracker tab</b>.</li><li>press <b>SAVE STYLE</b>: the <span class="rm-tag">GENSHIN</span> tab appears.</li></ol><p>to hide it again, untick the box and save.</p>` }] : []),
      { id: "move", t: "☰ getting around", h: () => `<ul><li>at the top you'll find the tabs: <span class="rm-tag">MP3</span> <span class="rm-tag">MEMORIES</span> <span class="rm-tag">GAMES</span> <span class="rm-tag">DIARY</span> <span class="rm-tag">BOX</span></li><li>the <b>CHANNEL</b> bar below the title shows the song: tap it to play/pause.</li><li>little hearts ♥ appear wherever you tap (you can turn them off in <b>⚙ settings</b>)</li><li>the <b>+</b> buttons open the forms to add things (tap + again to close them).</li><li>the read-me.exe icon hides while you scroll and comes back when you stop.</li></ul>` },
      { id: "mp3", t: "♫ MP3 and MEMORIES", h: () => `<p><b>MP3</b>: pick a track from the list, use PREV / PLAY / NEXT and the bar to scrub through it. with <b>+</b> you add your own mp3 with title and cover (even a GIF).</p><p><b>MEMORIES</b>: these are photo galleries. tap a gallery to view it full screen, browse with the arrows or by swiping. with <b>+</b> you create a new one, and inside the gallery <b>+</b> lets you edit it, add photos, or link a song.</p>` },
      { id: "games", t: "XD GAMES", h: () => `<p>at the top pick the game using the buttons in the <span class="rm-tag">GAMES</span> tab.</p><ul><li><b>pac-man</b>: press PLAY, move with the arrow keys, buttons, or swiping on screen.</li><li>the other games are played by tapping directly on the screen.</li></ul>` },
      { id: "diary", t: "✎ DIARY", h: () => `<ul><li>pick your <b>mood</b>, write (the title is optional), and press <b>save note</b>.</li><li>don't know what to write? press <b>✦ prompt</b>.</li><li>you can search, filter by mood, mark notes as <b>★ favorites</b>, and use <b>👁 privacy</b> to blur the text if someone is looking.</li><li><b>export .txt</b> downloads the entire diary as a text file.</li><li>you can lock the diary with a <b>PIN</b> (<b>🔒 diary PIN</b> page).</li></ul>` },
      { id: "box1", t: "✉ BOX: todo and places", h: () => `<p>the <b>BOX</b> tab has 4 sections: <span class="rm-tag">TODO</span> <span class="rm-tag">PLACES</span> <span class="rm-tag">SITES</span> <span class="rm-tag">RINGTONES</span></p><p><b>TODO</b>: notes and to-dos in the same list. with <b>+</b> you add a task, with date and time if you like. <b>export calendar</b> creates a .ics file to open with Notion Calendar or Google Calendar.</p><p><b>PLACES</b>: maps with spots to visit.</p>` },
      { id: "suonerie", t: "♪ BOX: ringtones", h: () => `<ol><li>tap <b>CHOOSE AN AUDIO</b> (a video works too).</li><li>drag the highlighted area on the waveform or use the <b>start</b> and <b>duration</b> sliders (29 seconds max).</li><li>tap <b>PREVIEW</b> to listen, then <b>CREATE RINGTONE</b>.</li><li>on iPhone use <b>SAVE TO IPHONE</b> and follow the steps shown (GarageBand → Share → Ringtone).</li></ol><p>you can use audio files you already have (mp3, m4a, wav), voice memos, or a video you shot. if the format isn't supported, use <b>CONVERT AUDIO</b> and try again.</p>` },
      { id: "install", t: "-> on the home screen", h: installHtml }
    );
    if (SS) {
      P.push(
        { id: "settings", t: "⚙ settings", h: () => `<p>change how the site looks: <b>theme</b> (classic, night, high contrast), <b>large text</b>, <b>reduced motion</b>, and <b>sounds and vibration</b>. applies only to this device.</p>`, init: initSettings },
        { id: "pin", t: "🔒 diary PIN", h: () => `<p>with a PIN, the <b>diary</b> only opens when you type it in. it locks again when you leave the tab or switch apps.</p><p class="rm-note">it's a screen lock to keep prying eyes away, not encryption: it doesn't protect against someone tinkering with the browser. if you forget it, the site's entry code removes it.</p>`, init: initPin }
      );
    }
    P.push({ id: "backup", t: "💾 backup", h: () => `<p>your data is only on this device. with backup you create a file to keep safe (in iCloud, Drive, or by sending it to yourself): useful if you switch phones or the browser clears data.</p><p><b>export</b> saves your diary, todos, galleries, and added tracks and photos, plus settings and PIN. <b>import</b> restores them (overwriting current ones).</p><p class="rm-note">if you have lots of photos and mp3s the file can get quite large.</p>`, init: initBackup });
    if (!unseen && SS && (SITE.changelog || []).length) P.push({ id: "news", t: "🆕 what's new", h: newsHtml, on: () => { SS.news.markSeen(); paintBadge(); } });
    P.push({ id: "last", t: "☆ final bits", h: () => `<p>there are <b>hidden secrets</b> on the site... try tapping the things up top near the ★ title many times in a row</p><p>have fun ♥</p>` });
    return P;
  }

  /* ================= UI ================= */
  let PAGES = [], page = 0;
  const icon = el("button", "rm-icon");
  icon.type = "button"; icon.setAttribute("aria-label", "Open read-me.exe");
  const iconImg = el("span", "rm-icon-img", "📄");
  const badge = el("span", "rm-badge"); badge.hidden = true; badge.setAttribute("aria-hidden", "true");
  iconImg.append(badge);
  icon.append(iconImg, el("span", "rm-icon-label", "read-me.exe"));
  function paintBadge() { badge.hidden = !(SS && SS.news.unseen()); }

  const overlay = el("div", "rm-overlay");
  overlay.hidden = true; overlay.setAttribute("role", "dialog"); overlay.setAttribute("aria-modal", "true"); overlay.setAttribute("aria-label", "read-me.exe");
  const win = el("div", "rm-win");
  const head = el("div", "rm-head");
  head.append(el("span", "rm-title", "◈ READ-ME.EXE"));
  const headBtns = el("div", "rm-head-btns");
  const mkHead = (txt, label) => { const b = el("button", "rm-close", txt); b.type = "button"; b.setAttribute("aria-label", label); return b; };
  const setBtn = mkHead("⚙", "Settings"), bkBtn = mkHead("💾", "Backup"), closeBtn = mkHead("✕", "Close");
  headBtns.append(setBtn, bkBtn, closeBtn); head.append(headBtns);
  const body = el("div", "rm-body"), dots = el("div", "rm-dots"), foot = el("div", "rm-foot");
  const prev = el("button", "rm-btn", "◀ BACK"); prev.type = "button";
  const count = el("span", "rm-count");
  const next = el("button", "rm-btn rm-next", "NEXT ▶"); next.type = "button";
  foot.append(prev, count, next);
  win.append(head, el("div", "rm-strip"), body, dots, foot); overlay.append(win);

  function show(i) {
    page = Math.max(0, Math.min(PAGES.length - 1, i));
    const p = PAGES[page];
    body.innerHTML = "<h2></h2>" + p.h();
    body.firstChild.textContent = p.t;
    if (p.init) p.init(body);
    if (p.on) p.on();
    body.scrollTop = 0;
    count.textContent = `${page + 1}/${PAGES.length}`;
    prev.disabled = page === 0;
    next.textContent = page === PAGES.length - 1 ? "DONE ✓" : "NEXT ▶";
    [...dots.children].forEach((d, k) => d.classList.toggle("on", k === page));
  }
  const goTo = (id) => { const i = PAGES.findIndex((p) => p.id === id); if (i >= 0) show(i); };

  // while read-me is open, hides the DAILY MEME and STYLE buttons
  document.head.append(el("style", "", "body.rm-open #dmFab,body.rm-open #styleFab,body.rm-open #dailyMemeBtn{display:none!important}"));

  function open(id) {
    PAGES = buildPages();
    dots.innerHTML = "";
    PAGES.forEach((_, i) => { const d = el("button", "rm-dot"); d.type = "button"; d.setAttribute("aria-label", "Page " + (i + 1)); d.addEventListener("click", () => show(i)); dots.append(d); });
    overlay.hidden = false; document.body.classList.add("rm-open");
    if (id) goTo(id); else show(0);
    closeBtn.focus();
  }
  function close() { overlay.hidden = true; document.body.classList.remove("rm-open"); icon.focus(); paintBadge(); }

  icon.addEventListener("click", () => open());
  setBtn.addEventListener("click", () => goTo("settings"));
  bkBtn.addEventListener("click", () => goTo("backup"));
  closeBtn.addEventListener("click", close);
  prev.addEventListener("click", () => show(page - 1));
  next.addEventListener("click", () => (page === PAGES.length - 1 ? close() : show(page + 1)));
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", (e) => {
    if (overlay.hidden) return;
    const t = e.target && e.target.tagName;
    if (e.key === "Escape") close();
    else if (t !== "INPUT" && t !== "TEXTAREA" && e.key === "ArrowRight") next.click();
    else if (t !== "INPUT" && t !== "TEXTAREA" && e.key === "ArrowLeft") prev.click();
  });

  // the icon hides while scrolling and comes back when you stop
  let awayT;
  window.addEventListener("scroll", () => { icon.classList.add("rm-away"); clearTimeout(awayT); awayT = setTimeout(() => icon.classList.remove("rm-away"), 700); }, { passive: true });

  document.body.append(icon, overlay);
  paintBadge();

  // first time: opens automatically after access code + intro (only once)
  function autoOpen() {
    if (window.SSTour) return; // first time the arrow tour starts instead
    if (lsGet(SEEN_KEY) === "1") return;
    let tries = 0;
    const t = setInterval(() => {
      tries++;
      if (!document.querySelector(".boot") || tries > 40) {
        clearInterval(t);
        setTimeout(() => {
          if (!overlay.hidden || lsGet(SEEN_KEY) === "1") return;
          lsSet(SEEN_KEY, "1");
          if (SS) SS.news.markSeen();
          open();
        }, 500);
      }
    }, 300);
  }
  const lock = document.getElementById("lockScreen");
  if (!lock || lock.classList.contains("unlocked")) setTimeout(autoOpen, 800);
  else new MutationObserver((_, ob) => { if (!lock.classList.contains("unlocked")) return; ob.disconnect(); setTimeout(autoOpen, 600); }).observe(lock, { attributes: true, attributeFilter: ["class"] });
})();
