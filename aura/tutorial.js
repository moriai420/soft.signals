// tutorial.js: guided tour with arrows. Opens the first time on the device and after initial setup.
// Tap the screen to move forward. Can be restarted with window.SSTour.start() (or from read-me).
(() => {
  "use strict";
  const KEY = "ss_tour_v1:" + location.pathname;
  const $ = (s) => document.querySelector(s);
  const get = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const set = (v) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch {} };

  // s = element to highlight, tab/box = tab to open, menu = opens the star menu
  const STEPS = [
    { t: "★ welcome!", d: "I'll give you a quick tour. tap the screen to move forward." },
    { s: "#starFab", t: "the star", d: "tap it to open the secret menu with aura, habits, countdown, and wishlist items." },
    { s: '[data-star="aura"]', menu: true, t: "aura", d: "your dashboard: time, mp3, habits, countdown, and shortcuts. with edit you can move or hide the boxes." },
    { s: '[data-star="habits"]', menu: true, t: "habits", d: "daily habits to check off. with + you add one and keep your day streak." },
    { s: '[data-star="countdown"]', menu: true, t: "countdown", d: "how many days left until birthdays, trips, and events, even with a photo." },
    { s: '[data-star="style"]', menu: true, t: "items wishlist", d: "your list of things you wish for: with + you add one." },
    { s: "#openPrefBtn", t: "settings", d: "name, colors, wallpaper, PIN, and backup: you change everything from here." },
    { s: "label:has(> #prefShowGenshin)", pref: true, t: "genshin tracker", d: "in settings, tick this box and press SAVE STYLE: the GENSHIN tab appears." },
    { s: ".signal-strip .lcd-screen", t: "channel", d: "shows the open section and the song: tap it to play or pause." },
    { s: '.tab-btn[data-tab="home"]', tab: "home", t: "home", d: "your letter and daily things." },
    { s: "#playPauseBtn", tab: "playlist", t: "mp3 player", d: "play and pause; on the sides you skip to the previous or next track." },
    { s: "#trackPlusBtn", tab: "playlist", t: "add music", d: "with + you upload your own mp3 with title and cover." },
    { s: "#galleryPlusBtn", tab: "memories", t: "memories", d: "photo galleries: tap one to open it. with + you create a new one." },
    { s: ".arcade-switcher", tab: "arcade", t: "games", d: "pick the game here, then tap the screen to play." },
    { s: "#dyPromptBtn", tab: "diary", t: "prompt", d: "don't know what to write? this suggests a question." },
    { s: "#saveDiaryBtn", tab: "diary", t: "save note", d: "saves what you wrote in the diary." },
    { s: "#exportDiaryBtn", tab: "diary", t: "export", d: "downloads the entire diary as a text file." },
    { s: "#dyBlurBtn", tab: "diary", t: "privacy", d: "blurs the text if someone is looking." },
    { s: '[data-box="todo"]', tab: "box", box: "todo", t: "box: todo", d: "to-dos and notes, with date and time if you like." },
    { s: "#todoPlusBtn", tab: "box", box: "todo", t: "new todo", d: "with + you add a task to the list." },
    { s: '[data-box="sites"]', tab: "box", box: "sites", t: "sites", d: "save links to the sites you use most." },
    { s: '[data-box="places"]', tab: "box", box: "places", t: "places", d: "maps and places to visit." },
    { s: '[data-box="suonerie"]', tab: "box", box: "suonerie", t: "ringtones", d: "pick an audio file, trim a piece, and create your ringtone." },
    { s: "#dmFab, #dailyMemeBtn", t: "daily meme", d: "the meme of the day." },
    { s: "#petGifBox", t: "mascot", d: "your gif: change it with the ✎ button." },
    { s: ".rm-icon", t: "read-me.exe", d: "the full guide: read it again whenever you want, and from there you can retake this tour." },
    { t: "done! ♥", d: "now it's all yours. have fun." },
  ];

  const css = `
#tour{position:fixed;inset:0;z-index:1000;cursor:pointer;-webkit-tap-highlight-color:transparent}
#tour.dim{background:rgba(10,6,20,.78)}
#tourHole{position:absolute;border:3px dashed var(--pink,#a98bec);border-radius:10px;box-shadow:0 0 0 200vmax rgba(10,6,20,.78);pointer-events:none}
#tourCard{position:absolute;left:50%;transform:translateX(-50%);width:min(330px,calc(100vw - 24px));box-sizing:border-box;padding:12px;background:var(--panel-bg,#eceee9);color:var(--ink,#2a2147);border:2px solid var(--border-dark,#3b2f63);border-radius:10px;box-shadow:inset 1px 1px 0 var(--border-light,#fff),4px 4px 0 var(--border-dark,#3b2f63);font-family:var(--font-title,monospace);font-size:13px;line-height:1.45}
#tourCard b{display:block;font-size:15px;margin-bottom:4px}
#tourCard p{margin:0 0 10px}
.tour-foot{display:flex;justify-content:space-between;align-items:center;gap:8px}
.tour-foot button{font:inherit;font-size:11px;cursor:pointer;padding:6px 10px;background:var(--pink,#a98bec);color:#fff;border:2px solid var(--border-dark,#3b2f63);border-radius:7px}
#tourArrow{position:absolute;font-size:34px;line-height:1;color:var(--pink,#a98bec);text-shadow:2px 2px 0 var(--border-dark,#3b2f63),0 0 10px #fff;pointer-events:none;animation:tourBob .8s ease-in-out infinite alternate}
@keyframes tourBob{to{margin-top:6px}}
@media (prefers-reduced-motion:reduce){#tourArrow{animation:none}}`;

  let root, list, i = 0, startTab;

  const visible = (n) => n && n.getClientRects().length > 0 && getComputedStyle(n).visibility !== "hidden";
  const openTab = (tab, box) => {
    const b = tab && $(`.tab-nav .tab-btn[data-tab="${tab}"]`);
    if (b && !b.classList.contains("active")) b.click();
    if (box) $(`[data-box="${box}"]`)?.click();
  };
  const menu = (open) => { const m = $("#starMenuPanel"); if (m) m.hidden = !open; };
  const prefs = (open) => {
    const m = $("#prefModal");
    if (m && m.classList.contains("hidden") === open) $(open ? "#openPrefBtn" : "#closePrefModalBtn")?.click();
  };
  const prepare = (step) => { openTab(step.tab, step.box); menu(!!step.menu); prefs(!!step.pref); };

  function paint(dir = 1) {
    // skip steps that do not exist on this site
    let step, target;
    for (; i >= 0 && i < list.length; i += dir) {
      step = list[i]; prepare(step);
      target = step.s ? $(step.s) : null;
      if (!step.s || visible(target)) break;
    }
    if (i >= list.length) return end();
    if (i < 0) { i = 0; return paint(1); }

    const hole = root.querySelector("#tourHole"), card = root.querySelector("#tourCard"), arrow = root.querySelector("#tourArrow");
    card.querySelector("b").textContent = step.t;
    card.querySelector("p").textContent = step.d;
    card.querySelector("span").textContent = `${i + 1}/${list.length}`;
    root.classList.toggle("dim", !target);
    hole.hidden = arrow.hidden = !target;
    if (!target) { card.style.top = Math.max(12, (innerHeight - card.offsetHeight) / 2) + "px"; return; }

    target.scrollIntoView({ block: "center", behavior: "instant" });
    const r = target.getBoundingClientRect();
    Object.assign(hole.style, { left: r.left - 6 + "px", top: r.top - 6 + "px", width: r.width + 12 + "px", height: r.height + 12 + "px" });
    const h = card.offsetHeight, below = innerHeight - r.bottom > h + 56;
    const top = below ? r.bottom + 50 : Math.max(12, r.top - h - 50);
    card.style.top = top + "px";
    arrow.textContent = below ? "▲" : "▼";
    arrow.style.left = Math.min(innerWidth - 40, Math.max(8, r.left + r.width / 2 - 16)) + "px";
    arrow.style.top = (below ? r.bottom + 10 : r.top - 46) + "px";
  }

  const go = (d) => { i += d; paint(d); };
  const key = (e) => {
    if (e.key === "Escape") end();
    else if (e.key === "ArrowRight" || e.key === "Enter") { e.preventDefault(); go(1); }
    else if (e.key === "ArrowLeft") go(-1);
  };
  const resize = () => paint(1);

  function start() {
    if (root) return;
    $(".rm-overlay:not([hidden]) .rm-head-btns button:last-child")?.click();
    startTab = $(".tab-nav .tab-btn.active")?.dataset.tab;
    list = STEPS; i = 0;
    root = document.createElement("div");
    root.id = "tour";
    root.setAttribute("role", "dialog");
    root.innerHTML = `<div id="tourHole"></div><div id="tourArrow"></div>
      <div id="tourCard"><b></b><p></p><div class="tour-foot">
      <button type="button" data-a="back">◀</button><span></span>
      <button type="button" data-a="skip">skip</button><button type="button" data-a="next">▶</button></div></div>`;
    root.addEventListener("click", (e) => {
      e.stopPropagation();
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "skip") end(); else go(a === "back" ? -1 : 1);
    });
    document.body.appendChild(root);
    document.addEventListener("keydown", key);
    addEventListener("resize", resize);
    paint(1);
  }

  function end() {
    set("1");
    menu(false);
    prefs(false);
    openTab(startTab);
    document.removeEventListener("keydown", key);
    removeEventListener("resize", resize);
    root?.remove();
    root = null;
    scrollTo(0, 0);
  }

  window.SSTour = { start };
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  // starts when the site is unlocked and the intro has finished
  function auto() {
    const t = setInterval(() => {
      const lock = $("#lockScreen");
      if (get() === "1") return clearInterval(t);
      if ((lock && !lock.classList.contains("unlocked") && visible(lock)) || document.body.classList.contains("is-locked") || $(".boot")) return;
      clearInterval(t);
      setTimeout(start, 500);
    }, 500);
  }
  // after customization setup, the tour restarts
  $("#saveSetupBtn")?.addEventListener("click", () => { set(null); auto(); });
  setTimeout(auto, 800);
})();
