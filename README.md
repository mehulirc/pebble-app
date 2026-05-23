# Pebble

Interactive prototype for **Pebble**, a conversational alarm app. Eight phone screens in a single-page demo.

## Project structure

```
pebble-app/
├── index.html          # Semantic markup (no inline styles or scripts)
├── css/
│   ├── tokens.css      # Design tokens (colors, fonts, sizes)
│   ├── base.css        # Reset, page chrome, prototype nav
│   ├── components.css  # UI components (cards, buttons, alarms, modal)
│   ├── layout.css      # Screen layouts, orb, voice panels
│   └── main.css        # Entry point (imports all stylesheets)
├── js/
│   ├── main.js         # App bootstrap
│   ├── config.js       # Screen map and demo copy
│   ├── navigation.js   # Screen switching
│   ├── greeting.js     # Time-aware home greeting
│   ├── voice.js        # Voice / recording demo flow
│   └── ui.js           # Event delegation (clicks, toggles, modal)
├── package.json
├── netlify.toml
└── vercel.json
```

## Local preview

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Or serve the folder with any static server:

```bash
python3 -m http.server 3000
```

## Deploy

**Netlify:** Connect the repo; publish directory `.` (see `netlify.toml`).

**Vercel:** Import the project; output directory `.` (see `vercel.json`).

**GitHub Pages:** Enable Pages for the repo root, or publish `index.html`, `css/`, and `js/`.

No build step — static HTML, CSS (ES modules), and JavaScript only.
