# SOFT.SIGNAL v3

Spazio personale offline (PWA) con estetica retro/LCD: PIN, MP3, Memories, Games, Diary, Box + menu ★ (Home, Habits, Countdown).

## Struttura cartelle

```
soft-signal/
├── index.html              # pagina principale
├── app.js                  # logica core (PIN, stile, MP3, memories, diary, box…)
├── star-features.js        # ★ menu: Home, Habits, Countdown + miglioramenti diario
├── style_mori.css          # stile principale (+ CSS star menu)
├── site-config.js          # config sito, versione, changelog
├── diario-foto.js          # foto nel diario
├── suonerie.js             # creator suonerie (BOX)
├── config.js               # opzionale (vuoto)
├── sw.js                   # service worker
├── manifest.json
├── manifest_mori.json
├── README.md
│
├── extras/                 # temi, PIN diario, impostazioni comuni
│   ├── extras.js
│   └── extras.css
│
├── readme/                 # tutorial in-app read-me.exe
│   ├── readme.js
│   └── readme_mori.css
│
├── tamagochi/              # gioco Pou
│   ├── pou_mori.html
│   ├── pou_mori.css
│   └── pou_mori.js
│
├── games/                  # giochi extra
│   ├── index.html
│   ├── galaga.html
│   ├── peggle.html
│   └── block-blaster.html
│
└── assets/                 # (da aggiungere sul tuo server/repo)
    ├── foto/               # icon-192.png, icon-512.png, icona-sito.gif, sfondo.jpg, cover…
    ├── mp3/                # brani di esempio
    └── audio/
```

## Novità v3 (menu ★)

- Bottone **★** in alto a sinistra (sopra read-me.exe)
- **Home**: dashboard (saluto, mood, abitudini di oggi, prossimo countdown, todo, ultima nota, player)
- **Habits**: tracker abitudini con suggerimenti + streak
- **Countdown**: date importanti con suggerimenti (compleanno, viaggio, esame…)
- Diario: stats, tag, “in questo giorno”, export .txt
- Tutto salvato in localStorage e incluso nel backup

## Come usare

1. Copia l’intera cartella `soft-signal/` sul tuo hosting / GitHub Pages / locale.
2. Metti le tue immagini in `assets/foto/` (almeno `sfondo.jpg`, icone 192/512, eventualmente cover GIF).
3. Apri `index.html` (meglio da server locale o HTTPS per PWA / IndexedDB).
4. Al primo avvio: scegli nome, colori, PIN.

## File da aggiornare se già hai il sito

Sostituisci/aggiungi:

| File | Azione |
|------|--------|
| `star-features.js` | **nuovo** — mettilo nella root |
| `index.html` | aggiornato (include `star-features.js`) |
| `style_mori.css` | aggiornato (stili ★ + home/habits/countdown) |
| `site-config.js` | changelog v3 |
| `readme/readme.js` | tutorial aggiornato (pagina ★) |
| `extras/extras.js` | touch-press anche su bottoni star |

Il resto può restare uguale.

## Home dashboard (v3.1)

- aspetto più “Apple”: card arrotondate, ombre morbide, player scuro
- **modifica**: nell’header Home → sposta ↑↓ e nascondi le sezioni
- sezioni nascoste si ripristinano dalla lista in fondo (in modalità modifica)
- **colore header**: scegli colore 1 o colore 2 (non più mesh)
- bottone ★ a forma di stella (non cerchio)
