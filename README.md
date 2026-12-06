# Bajaj Admin Panel

Admin panel for Samriddhi And Brothers Auto (Bikers Phidim / Go! YNG) — inventory, HH stock, exchange, finance tools, reports and more.
Plain HTML + CSS + JavaScript and Firebase. Tailwind utilities are pre-built into a static file (`css/tailwind.css`), so no Tailwind CDN is loaded at runtime.

## Structure
- `index.html` — page markup, loads all CSS and JS
- `css/` — stylesheets by area (base, auth, layout, components, sections, tools, print)
  - `css/tailwind.css` — generated file (do not edit by hand), loaded last
- `tailwind.config.js`, `src/tailwind-input.css`, `package.json` — only needed to regenerate `css/tailwind.css`
- `js/` — scripts by feature (inventory, hh, exchange, finance, chalan, reports, auth, ...)
  - `js/boot/startup.js` must always load **last**

## Run locally
```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy on GitHub Pages
1. Repo → **Settings → Pages**
2. Source: **Deploy from a branch** → `main` / `(root)` → Save
3. Site: `https://<username>.github.io/<repo-name>/`

## Notes
- Add your own `favicon.png` and `logo.jpg` in the root (the page references them).
- The Firebase web config in `js/core/firebase-init.js` is not a secret, but real protection comes from
  Firestore / Storage security rules and Authentication settings in the Firebase Console.
  Also add your GitHub Pages domain under Firebase → Authentication → Settings → Authorized domains.
- **New Tailwind classes:** if you use a Tailwind class in HTML/JS that was not used before (e.g. `mt-7`, `bg-rose-100`),
  it will not exist in `css/tailwind.css` until you rebuild it on a PC:
  ```bash
  npm install
  npm run build:css
  ```
  then commit the updated `css/tailwind.css`. Plain CSS you write in `css/*.css` needs no rebuild.
- When adding a JS file, put its `<script defer>` line in `index.html` before `js/boot/startup.js`. Do not reorder CSS links.
