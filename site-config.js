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

  version: 1,
  changelog: [
    {
      v: 1,
      date: "10/12/2026",
      items: [
        "impostazione PIN personale al primo accesso e possibilità di cambiarlo",
        "scelta iniziale di nome, due colori primari e sfondo",
        "spazio personale con MP3, Memories, Games, Diary, Box e Style Wishlist"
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

  memories: [],

  offlineAssets: [
    "assets/foto/icon-192.png",
    "assets/foto/icon-512.png",
    "assets/foto/icona-sito.gif",
    "assets/foto/sfondo.jpg"
  ]
};