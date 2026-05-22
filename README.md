# Pebble

Interactive prototype for **Pebble**, a conversational alarm app. Eight phone screens in a single-page demo.

## Project structure

```
pebble-app/
├── index.html      # App markup and screen content
├── css/main.css    # Styles
├── js/app.js       # Screen navigation, voice demo, time-aware greeting
├── package.json    # Local preview scripts
├── netlify.toml    # Netlify static deploy
└── vercel.json     # Vercel static deploy
```

## Local preview

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Or serve the folder with any static server, for example:

```bash
python3 -m http.server 3000
```

## Deploy

**Netlify:** Connect the repo and deploy with publish directory `.` (default from `netlify.toml`).

**Vercel:** Import the project; output directory is `.` (see `vercel.json`).

**GitHub Pages:** Enable Pages for the repo root, or copy `index.html`, `css/`, and `js/` to `docs/`.

No build step is required — static HTML, CSS, and JavaScript only.
