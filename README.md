# Bajaj Admin Panel

DOS — Dealer Operating System for Samriddhi And Brothers Auto (Bikers Phidim / Go! YNG) — inventory, HH stock, finance tools, reports and more.
Plain HTML + CSS + JavaScript and Firebase. Tailwind utilities are pre-built into a static file (`css/tailwind.css`), so no Tailwind CDN is loaded at runtime.

## Structure
- `index.html` — page markup, loads all CSS and JS
- `css/` — stylesheets by area (base, auth, layout, components, sections, tools, print)
  - `css/tailwind.css` — generated file (do not edit by hand), loaded last
- `tailwind.config.js`, `src/tailwind-input.css`, `package.json` — only needed to regenerate `css/tailwind.css`
- `js/` — scripts by feature (inventory, hh, finance, chalan, reports, auth, ...)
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

## UI theme ("Quiet authority")
- `css/theme/quiet-authority.css` — the whole UI/UX refinement layer (tokens, typography, buttons, forms, tables, shell, a11y focus, reduced-motion). Pure CSS, screen-only (print untouched).
- It is loaded **after** `css/tailwind.css`. Remove its `<link>` in `index.html` to revert instantly.
- Change colours/radius/shadows from the `:root` variables at the top of that file.

## Removed from this project
Exchange (Mela + Showroom), Payment Ledger, Recondition Stock, Blue Book tools and the "Recondition ID" role now live in a separate project. Their sections, scripts, CSS, limits, backup sheets and role logic were removed here.

## Page memory
A browser refresh stays on the open page (kept per tab in sessionStorage, key `yng_lastSection`). A new tab or a fresh login always opens the Dashboard.

## Drawer + Dashboard theme
- `css/theme/app-drawer.css` — dark app drawer. Open by default on PC (>=1024px), slides shut with the hamburger / chevron / drag-left; on phones it slides over the page. State is remembered in localStorage (`yng_drawerCollapsed`).
- `css/theme/dashboard-redesign.css` — hero greeting, week strip, stat cards, stock rings, tinted side panel. Re-colour from the `:root` variables at the top (`--d-accent`, `--d-rose`, `--d-side`, and `--rail` in app-drawer.css).
- Remove either `<link>` in `index.html` to revert that part.
- `css/theme/pages-v3.css` — gives every other page the same look as the Dashboard (fonts, rounded cards, soft shadows, pill badges, dark-teal tabs, orange highlights). Styling only; remove its `<link>` to revert.
- Dashboard "Recent customers" now lists full names (reads `custName` from Chalans and `customerName` from Sold units).

## Updating every device (office PC, staff PC, phones)
All `css/` and `js/` links in `index.html` carry `?v=20261208a`, and `version.json` holds the same number. A page that finds a NEWER number in `version.json` reloads itself once from the network.
**Every time you upload new files:** use Find & Replace on the whole project to change `20261208a` to a new value (e.g. `20261208a`) — it appears in `index.html` (many places) and `version.json`. Upload the complete `css/` and `js/` folders together with `index.html` (a new index.html with old js files looks half-updated). Delete the removed folders `js/exchange`, `js/recon`, `js/payments`.
A device that still has the old pre-update page needs ONE hard refresh the first time (PC: Ctrl+Shift+R; phone: Chrome menu > Settings > Privacy > clear site data, or open the site in a new private tab). After that it updates by itself.

## Frozen shell
Drawer, top header and footer never scroll. Big tables scroll inside their card (sticky header row, left-right scrollbar always at the card's bottom edge). `css/theme/frozen-shell.css` + `js/ui/frozen-tables.js` (layout only). Phones keep normal page scroll with record cards.

## Name
**DOS = Dealer Operating System** (final). Finishing layer for the frozen frame: `css/theme/workspace.css` (calm work area, compact page headers, one consistent set of scrollbars).

## Filter dropdowns, toolbars, sheet heading
- `js/ui/tab-dropdowns.js` — every row of filter tabs (All / Available / Booked / Sold…, document types, contact types) becomes one dropdown. The original tabs stay hidden in the page and do the real work. "Available" is listed first and is the default wherever that tab exists.
- `js/ui/footer-flow.js` — footer is frozen on PC, scrolls with the page on phones.
- `js/ui/frozen-tables.js` — also freezes the EMI Rate Sheet heading row (all screen sizes).
- Dashboard "Recent customers" shows the latest 4 (`rows.slice(0,4)` in `js/dashboard/dashboard.js`).
