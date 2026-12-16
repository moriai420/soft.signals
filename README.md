# SOFT.SIGNAL v3

Personal offline space (PWA) with a retro/LCD aesthetic: PIN, MP3, Memories, Games, Diary, Box + ★ menu (Home, Habits, Countdown).

## Folder structure

```
soft-signal/
├── index.html              # main page
├── app.js                  # core logic (PIN, style, MP3, memories, diary, box…)
├── star-features.js        # ★ menu: Home, Habits, Countdown + diary improvements
├── style_mori.css          # main style (+ star menu CSS)
├── site-config.js          # site config, version, changelog
├── diario-foto.js          # photos in diary
├── suonerie.js             # ringtone creator (BOX)
├── config.js               # optional (empty)
├── sw.js                   # service worker
├── manifest.json
├── manifest_mori.json
├── README.md
│
├── extras/                 # themes, diary PIN, common settings
│   ├── extras.js
│   └── extras.css
│
├── readme/                 # in-app tutorial read-me.exe
│   ├── readme.js
│   └── readme_mori.css
│
├── tamagochi/              # Pou game
│   ├── pou_mori.html
│   ├── pou_mori.css
│   └── pou_mori.js
│
├── games/                  # extra games
│   ├── index.html
│   ├── galaga.html
│   ├── peggle.html
│   └── block-blaster.html
│
└── assets/                 # (to add on your server/repo)
    ├── foto/               # icon-192.png, icon-512.png, icona-sito.gif, sfondo.jpg, cover…
    ├── mp3/                # sample tracks
    └── audio/
```

## What's new in v3 (★ menu)

- **★** button in the top left (above read-me.exe)
- **Home**: dashboard (greeting, mood, today's habits, next countdown, todo, last note, player)
- **Habits**: habit tracker with suggestions + streak
- **Countdown**: important dates with suggestions (birthday, trip, exam…)
- Diary: stats, tags, “on this day”, .txt export
- Everything saved in localStorage and included in the backup

## How to use

1. Copy the entire `soft-signal/` folder to your hosting / GitHub Pages / local machine.
2. Put your images in `assets/foto/` (at least `sfondo.jpg`, 192/512 icons, optionally a GIF cover).
3. Open `index.html` (best via a local server or HTTPS for PWA / IndexedDB).
4. On first launch: choose name, colors, PIN.

## Files to update if you already have the site

Replace/add:

| File | Action |
|------|--------|
| `star-features.js` | **new** — put it in the root |
| `index.html` | updated (includes `star-features.js`) |
| `style_mori.css` | updated (★ styles + home/habits/countdown) |
| `site-config.js` | v3 changelog |
| `readme/readme.js` | updated tutorial (★ page) |
| `extras/extras.js` | touch-press on star buttons too |

The rest can stay the same.

## Home dashboard (v3.1)

- more “Apple”-like look: rounded cards, soft shadows, dark player
- **edit**: in the Home header → move ↑↓ and hide sections
- hidden sections can be restored from the list at the bottom (in edit mode)
- **header color**: pick color 1 or color 2 (no longer a mesh)
- star-shaped ★ button (not a circle)
