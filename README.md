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
All `css/` and `js/` links in `index.html` carry `?v=20261211b`, and `version.json` holds the same number. A page that finds a NEWER number in `version.json` reloads itself once from the network.
**Every time you upload new files:** use Find & Replace on the whole project to change `20261211b` to a new value (e.g. `20261211b`) — it appears in `index.html` (many places) and `version.json`. Upload the complete `css/` and `js/` folders together with `index.html` (a new index.html with old js files looks half-updated). Delete the removed folders `js/exchange`, `js/recon`, `js/payments`.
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

## UX audit (senior-designer pass) — what was found and fixed
Audited all 20 pages at 390px and 1366px (automated checks + visual review).
| Finding | Before | After |
|---|---|---|
| Text below WCAG-AA contrast (orange text 1.9:1, white on orange 2:1, grey 3–4:1) | 158 | 21 (rest are gradient false-positives) |
| Text under 11px | ~73 | 3 |
| Touch targets under 32px | 14 | 2 |
| Page horizontal overflow | 0 | 0 |
Also fixed: truncated stat labels, half-width search fields, clipped "Empty Trash Permanently", cramped All-Inventory tabs (now a dropdown), Tailwind `.ring` class clashing with the hero circles, empty states now show an icon.
Palette decisions live in `css/theme/ux-polish.css` (`--accent-text`, `--on-accent`).

## Fixed after real-device screenshots (build 20261211b)
- **Modals were clipped to the page area** (e.g. "Add HH Unit"): the page-entrance animation used a transform, which turned each page into the containing block of its `position:fixed` modals. It is now opacity-only with no fill-mode (`css/theme/pages-v3.css`). Rule of thumb: never put `transform`, `filter` or `will-change:transform` on `.sec-panel`.
- EMI Rate Sheet: Sheet Settings and Accessories Bundle sit left/right on screens ≥1100px.
- Chalan Records: month tabs became a dropdown that follows the page's re-renders; one tidy filter row.
- Drawer keyboard focus ring redesigned (no heavy outline around the active item).

## Build 20261211b
- **Login redesigned** (split card: orange story panel with motorcycle illustration + clean form). All ids/behaviour unchanged (`email`, `pass`, `togglePassBtn`, `rememberMe`, `loginBtn`, `loginErr`…). Styles: `css/auth/login.css`; text colour on orange is `--lg-ink`, panel colour `--lg-orange`.
- Stock Report / HH Stock Report: tables are no longer frozen (normal page scroll).
- EMI Rate Sheet in Outdoor mode: Settings spans the full width; table-header tags readable.
- DP Allocations: accessory inputs no longer overflow their card; Documents-Required card top-aligned.

## Build 20261211b
- **Chalan preview = full view** (same approach as the Rate Sheet / DP quotation previews): the A4 page is scaled to fit (`fitChalanPreview()` in `js/chalan/chalan-print.js`), so there is never left-right sliding. The **"Both"** print option is removed; only *Top Only* (default) and *Bottom Only* remain.
- Fixed two bugs my earlier styling had introduced: stacked cards touching each other (Storage backup/restore, Stock Report) and extra indent + divider on card title rows (Restore From Backup).
- Storage "Storage Details" rows no longer split the numbers over two lines; Document Vault "Download All (ZIP)" matches the other buttons.

## Premium layer (build 20261211b)
`css/theme/premium.css` — loaded last. Layered soft shadows + hairline borders, glowing deep-teal drawer with a gold hairline, tinted canvas with brand light, refined buttons/fields/tables, richer dashboard hero (shine + grain), staggered dashboard entrance, glass modal backdrop with a gentle pop. Pure styling; remove its `<link>` to go back. Tokens at the top of the file (`--pm-*`).

## Document Vault — "My Drive" style (build 20261211b)
Header filters (Type · People · Sort) + Upload → dark stat cards per file type (click to filter) → Recent uploads → All files as a list (sortable columns) or grid. Styles: `css/theme/doc-vault.css`; logic: `js/documents/documents-page.js` (`getDocsFiltered()` feeds both the page and "Download All (ZIP)").
**Fixed:** "Download All (ZIP)" had stopped working (`downloadAllDocuments` was removed together with the old Blue Book file) — restored. Also removed a dead call (`populateSendToDatalist`) left behind in `js/hh/mela-areas.js`.

## Security hardening (build 20261211b)
Rules, App Check, CSP and library changes are described in `SECURITY-SETUP.md`. New files: `firestore.rules`, `storage.rules`, `vendor/` (Font Awesome, JSZip, html2canvas). Role is no longer auto-granted in `js/auth/profile-loader.js`; a Master ID is set by hand in the Firebase Console.

## "My Drive" look (build 20261211b)
- `css/theme/drive-style.css` (loaded last) + `js/ui/drive-style.js` — presentation only. Remove the `<link>` / `<script>` to revert.
- Dark stat cards: Dashboard (Units Sold / Available show a fill bar from the sell-through / stock-in-hand rings), Stock Report tiles, Price List tiles.
- Folder-style cards: Price List → Categories; Inventory → Areas (units per area).
- Sidebar storage ring (Document Vault used vs cap) with a "Storage Limits" button.
- Grid / List toggle on Price List, Inventory, HH Inventory, All Inventory, Accessories, Chalan Records (choice remembered in localStorage `yng_view_<section>`). Grid reuses the phone "record card" layout.
- Row hover = white rounded pill; active sidebar item = translucent pill.
- "Added by" avatar column on Chalan Records (new chalans store `createdBy` / `createdByEmail`; older ones show —) and avatar in the Activity Log "By" column. Helper: `userAvatarHtml()` in `js/core/helpers.js`.

## Personal EMI + access changes (build 20261211b)
- **Personal EMI** (`js/tools/personal-emi.js`, `css/tools/personal-emi.css`, section `secPersonalEmi`): free-form calculator open to all team members — price + down payment (% or Rs) or loan only, any rate (reducing / flat), tenure in months/years, processing fee, extra financed charges, advance EMIs, "What can I afford?" mode, tenure comparison, full schedule, copy / WhatsApp summary. Defaults: 50 % down payment, 60 months.
- EMI Rate Sheet now defaults the tenure to 60 months when the scheme offers it (DP Allocations already did).
- **All Inventory** is Master-only (nav hidden + redirect). **Accessories** is open to every team member (`firestore.rules` updated — re-publish them).

## Price List + Personal EMI redesign (build 20261211f)
- **Price List** is no longer frozen: the page scrolls normally and only the table scrolls left-right (a mirrored scrollbar stays at the top while the table is wide). On phones it shows the real table (class `no-cards`) instead of stacked cards. Changed: `js/ui/frozen-tables.js`, `css/base/tokens-and-base.css`, `css/theme/drive-style.css`.
- **Personal EMI** redesigned (`js/tools/personal-emi.js`, `css/tools/personal-emi.css`): result hero with donut chart, sliders linked to the typed values, DP % chips, reducing/flat switch, extras in a collapsible, tabs for tenure comparison / schedule.

## Make Year on inventory (build 20261211g)
- New field `makeYear` on `inventory` and `hh_inventory` units. Helpers + quick-edit modal + Master banner: `js/inventory/make-year.js`.
- New units (form, Excel import, backup restore, transfers between Inventory and HH) get the current year by default; the form has a Make Year field, and every row has a clickable "MY 2026" chip.
- Excel import also reads an optional Make Year / MFD / Year column; blank or invalid = current year.
- Chalan and DP Allocations pick the unit's make year (fallback: current year).
- Existing units without a year: Master sees a banner on Inventory / HH Inventory with a one-tap "Set to <year>" (batch write, one time).

## Make Year everywhere + organised Inventory columns (build 20261211h)
- **Inventory** table is now: S.N · Model · **Make Year** · **Area** · Chassis · Engine · Reg · Colour · Status · Actions (Make Year and Area moved out of the crowded Model cell). **HH Inventory**, **All Inventory** and **Chalan Records** got a Make Year column too.
- **Make Year filter** (select next to the Model filter) on Inventory / HH / All Inventory — options are built from the years that exist, plus "Year not set".
- Make year is searchable (Inventory, HH, All Inventory, Chalan, global search), included in the selected-units Excel export and the full backup, and shown as "By make year" cards on Stock Report and HH Stock Report.
- Chalan and DP Allocations take the make year from the unit (fallback: current year).

## Dashboard grid restored + Personal EMI example (build 20261211i)
- Dashboard stat cards are back to the normal grid (no swipe row). Swipe/drag rows remain on Stock Report, Price List, Storage and Document Vault.
- Personal EMI opens with a ready example (price 3,00,000 · 50 % DP · 9.99 % · 60 months) marked "Example — type your own numbers"; typing, sliders or chips clear the marker; Reset returns to the example. Payment schedule can be viewed Monthly or Yearly.

## Make Year: 3-dot edit + full audit (build 20261211j)
- Make Year is now a plain value in its own column **right of Colour, left of Status** (Inventory, HH Inventory, All Inventory). Editing: row 3-dot menu → **Edit Make Year** (Inventory + HH Inventory). All Inventory has no row menu — edit from Inventory / HH.
- Audit: every file that handles a unit (`regNo`) now also handles `makeYear` — added to the stock-report and HH-stock-report detail tables (the JPG report), all Excel exports, quick search, customer purchase list, and the Trash list.

## Chalan make year (build 20261211k)
- Chalan Records: 3-dot menu → **Edit Make Year**. If the chalan's unit still exists, a tick-box "Also update the unit in Inventory / HH Inventory" (on by default) keeps both in step. Chalan years stay stored as text, as before; the backup keeps using the "MFD Date" column.
- Chalan table columns: Date · Model · Chassis · **Make Year** · Customer · Chalan No · Added by · Actions.

## Dropdowns + Sunday weeks (build 20261211l)
- Native dropdowns replaced by the app's styled ones: Make Year filter (now the same pill + menu as "All Models"), Finance category, Service-charge status, Storage / file-size limit units. Only the visually-hidden `sr-only-select` helpers (DP / tenure / model chips) stay native. The select engine now re-syncs its label when options are rebuilt later.
- `js/ui/date-picker.js`: styled calendar for the Events start/end date fields (`enhanceDateInput(input)`), weeks start on **Sunday**.
- Dashboard week strip starts on Sunday (was Monday).

## DP Allocations follows the unit's Make Year live (build 20261211m)
- If a unit's Make Year is edited in Inventory / HH Inventory while that chassis is loaded in DP Allocations, the form's Make Year updates by itself (live inventory subscription). A year typed by hand in the DP form is never overwritten; loading a unit again (Find / dropdown) re-takes the unit's year.

## No future Make Year (build 20261211n)
- Rule: Make Year must be **2000 … this year**. Earlier years are fine; a future year is never accepted (`normalizeMakeYear` / `makeYearHint()` in `js/inventory/make-year.js`, used everywhere).
- Enforced in: Inventory + HH forms, the Edit Make Year pop-up (Inventory, HH, Chalan), Chalan preview/print, DP Allocations year box, Excel imports (a given-but-invalid year fails that row; a blank cell = this year), backup restore (invalid → this year). Input boxes carry `max = this year`.
- A stored year that is no longer valid (e.g. 2027) shows as **Invalid**; the Master banner counts it and "Set to <year>" fixes it. The rule is client-side; Firestore rules do not check it.

## Toast stacking + EMI schedule (build 20261211o)
- **Bug fixed:** `#toast` had `z-index:500` while every modal uses 600–750, so any toast fired while a modal was open appeared dimmed *behind* it. Toasts (`#toast`, DP `#validationToast`) are now `z-index:10050`; the Make-Year pop-up is 900 (above app modals, below toasts). Validation messages use the amber "Heads up" toast instead of the red "Something went wrong".
- **Personal EMI schedule:** opens as **Yearly** (5 rows for 60 months), Monthly one tap away; compact rows, zebra stripes, a sticky **Total** row, shorter scroll area.

## One dropdown at a time + HH Sold stays in HH (build 20261211p)
- **Dropdown manager** (`js/ui/drive-style.js`, section 6): when any dropdown opens (filter pills incl. Make Year, custom selects, date picker, tab dropdowns, kebab row menus, notification/profile menus, DP/EMI panels) every other one closes; Esc closes all. Filter menus (`.model-filter-menu`) and the date picker are repositioned so they never run off-screen (the Make Year menu opened off the left edge because the app's default is right-aligned). The Make Year pill no longer swallows the click.
- **HH Inventory:** marking a unit **Sold** no longer auto-moves it to showroom Inventory — it stays in HH Inventory (Sold tab). Manual "Transfer to Inventory" is unchanged. `autoTransferSoldHHToInventory` was removed. The 12-month Sold archive now covers `hh_inventory` too, since Sold HH units stay. Units already moved earlier are not touched (bulk-move them back from Inventory if wanted).

## PDF preview fix (build 20261211q)
- Document Vault previews PDFs with an `<embed>`, which is governed by the CSP's `object-src` — it was `'none'`, so PDFs previewed blank. `object-src` / `frame-src` now allow Firebase Storage URLs (`firebasestorage.googleapis.com`, `*.firebasestorage.app`) and `data:` / `blob:` (older inline files). Anything else stays blocked.

## Pre-publish audit (build 20261213a)
See `PUBLISH-CHECKLIST.md`. Audit fixes: removed a stray file (`indow.cancelInvEdit=()=>{p`) and a dead 56-line function from `area-stock.js`; import failure reasons are escaped where displayed; background polling pauses while the tab is hidden; `robots.txt` + `noindex` (admin panel must not be indexed); `tools/bump-version.js` for the cache-busting version.

## Chalan stays linked after a transfer (build see version.json)
- A transfer between Inventory and HH Inventory creates a new document (new id), so a chalan's `unitId` went stale and the unit's menu offered "Delivery Challan" (new) instead of "Re-print". Now: `findChalanForUnit()` / `chalansForUnit()` (js/chalan/chalan-data.js) match a unit's chalan by id **or chassis number**; single and bulk transfers also re-point the chalan's `unitId` at the new document (`relinkChalansToUnit`, or inside the bulk batch). Already-transferred units work immediately through the chassis match.

## Safety net + chassis ids + tests (this release)
1. **Backup reminder** — Master sees a banner on the Dashboard when the last backup is missing or 7+ days old (red at 14+). Date kept in `settings/backup`; shown on the Storage page too. (`js/core/safety-net.js`)
2. **App error log** — uncaught errors / failed promises are written to `client_errors` (max 20 per session, noise filtered, 30-day auto-clean); Master reads them under Activity Log → *App errors*. Needs the updated `firestore.rules`.
3. **Edit stamps** — every write to `inventory` / `hh_inventory` records `updatedBy` + `updatedAt` (new units also `createdBy`). Wrapper around `updateDoc/setDoc/addDoc/writeBatch`; the unit's 3-dot menu shows "Last edit: Ram · 3 days ago".
4. **Chassis = document id** (`js/inventory/unit-ids.js`) — new units are created in a transaction under their chassis number, so the same chassis can't exist twice in one list; transfers keep the id; editing a chassis moves the document and re-links chalans; trash restore refuses to overwrite. Old units convert via the Master banner (backup first; chalans re-linked; conflicts skipped).
5. **Tests** — `npm install && npm test` (node:test + jsdom, in-memory Firestore in `tests/_helpers.js`).

## Post-publish review fixes
- Events date picker: the real `<input type="date">` was visible next to the styled button (CSS only hid `<select>`); now hidden.
- Edit stamps: renumbering (`{ sn }` only) and the bulk Make-Year fill no longer count as someone editing a unit.
- Id conversion: batches are cut by operation count (≤ 400), not by unit count, so a unit with many chalans can't exceed Firestore's 500-op limit.
- Adding / renaming a unit offline now says "No internet connection — nothing was saved" (transactions need a connection).
- `tests/regressions.test.js` has one test per bug above.
