window.SITE = {
  id: "soft-signal",
  name: "SOFT.SIGNAL",

  // Colori e sfondo di default (sovrascritti dallo stile scelto dall'utente al primo avvio)
  colors: {
    pink: "#a98bec",
    pinkSoft: "#d9c8fb",
    green: "#22b3a0",
    shellBg: "#d9dcd6",
    panelBg: "#eceee9",
    ink: "#2a2147",
    borderDark: "#3b2f63"
  },

  version: 3,
  changelog: [
    {
      v: 1,
      date: "10/12/2026",
      items: [
        "personal PIN on first launch, with option to change it later",
        "initial name, two primary colors, and background setup",
        "personal space with MP3, Memories, Games, Diary, Box"
      ]
    },
    {
      v: 2,
      date: "11/12/2026",
      items: [
        "unified settings under the gear (style, pin, backup, gif)",
        "live clock, dynamic PWA name (name's), game colors from your style"
      ]
    },
    {
      v: 3,
      date: "15/12/2026",
      items: [
        "★ menu: Home dashboard, Habits (streak tracker), Countdown",
        "Home with greeting, mood, today's habits, next countdown, todos, latest note, now playing",
        "diary upgrades: stats, tags, on this day, .txt export"
      ]
    }
  ],

  // Solo prefissi e DB neutri del nuovo sito
  storagePrefixes: ["soft_signal_"],
  dbNames: ["soft_signal_blobs_v1"],

  // Vuoto di default: nessun tuo contatto personale esposto
  contact: {
    whatsapp: "",
    telegram: "",
    intro: "",
    defaultText: ""
  },

  ytToMp3Endpoint: "",

  // Brani e ricordi di esempio neutri (l'utente può aggiungere i suoi o sostituirli)
  tracks: [
    {
      id: "track-default-1",
      title: "sample track",
      artist: "soft.signal",
      src: "assets/audio/canzone1.mp3",
      cover: "assets/foto/cover1.jpg"
    }
  ],

  memories: []
};
