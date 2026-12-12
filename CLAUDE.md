# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Static, zero-dependency landing page for a kindergarten in Kiryat Gat ("Gan Kochavim Ktanim" / Little Stars), in three languages: Hebrew (default, RTL), English and Russian. Only Python 3's standard library is used. There is no npm, no framework, no test suite and no linter.

## Commands

```bash
python3 build.py                                   # regenerate dist/ (wipes it first)
python3 -m http.server 8000 --directory dist       # preview: / (he), /en/, /ru/
SITE_URL="https://domain" FORM_ENDPOINT="https://script.google.com/macros/s/.../exec" python3 build.py
```

`SITE_URL` and `FORM_ENDPOINT` override `site.json` → `siteUrl` / `form.appsScriptUrl`.

`dist/` is committed to git. Run `python3 build.py` after any change to `src/` or `content/`, and commit the regenerated `dist/` with it. Never edit `dist/` by hand.

## Architecture

The build pipeline is: `content/*.json` + `src/template.html` → `build.py` → `dist/`.

- **`src/template.html`**: a single template for all languages, with `{{placeholder}}` tokens. `build.py` → `render_page()` fills them with plain `str.replace` from a `replacements` dict. Adding a placeholder means changing **both** the template and that dict. The build fails if a token is missing from the dict.
- **Repeated sections** (hero facts, milestones, age groups, about cards, schedule, gallery, reviews, form options, hours) are built as HTML strings in Python inside `render_page()`, not in the template. Card markup lives there.
- **Content split**:
  - `content/site.json` holds data that doesn't change by language: brand colors, contact, geo, map URLs, images, form config and per-language `names`.
  - `content/{he,en,ru}.json` hold the translated text. They must keep **identical key structure**, because `build.py` reads keys directly and a missing key raises `KeyError`. Text edits normally need to be made in all three files.
- **Brand colors** go from `site.json` → `brand` into template placeholders (CSS custom properties). They are not hard-coded in `styles.css`.
- **Routing and paths**: Hebrew renders to `dist/index.html` and the other languages to `dist/<lang>/index.html`. Asset and language-switcher links are *relative* (`asset_prefix` is `./` or `../`), so the site works both on the local preview and on any domain. Canonical, hreflang, OG, JSON-LD and sitemap URLs are *absolute*, built from `SITE_URL`.
- **Icons**: content JSON refers to icons by name, and `build.py` turns them into paths in two ways:
  - Hero facts, milestones and age groups use `images/icons/<name>.png`.
  - About highlights go through the `ABOUT_ICON_FILES` mapping.
  - Schedule rows cycle through `SCHEDULE_ICON_FILES` by index.
- **SEO**: `build.py` also generates schema.org JSON-LD (ChildCare/Preschool/LocalBusiness), `sitemap.xml` with hreflang alternates, and `robots.txt`.
- **Lead form**: the flow runs from `src/main.js` to `scripts/google-apps-script.gs`.
  - `data-mode` on `#lead-form` is `whatsapp` when `site.json` → `form.appsScriptUrl` is empty (or `whatsappOnly: true`). In that mode submit opens wa.me with the details prefilled. It must never show a fake success.
  - In `sheet` mode it POSTs JSON as `text/plain`. That keeps it a simple CORS request, so the `{ok}` reply can be read. Any failure, an `ok:false` reply or a 15 s timeout keeps the form and shows a prefilled WhatsApp button.
  - Select and radio values are language-neutral codes (`START_DATE_CODES` / `CONTACT_PREF_CODES` in build.py, index-aligned with the options in the content files). The .gs maps them to Hebrew labels. Keep the two in sync.
  - `FORM_ENDPOINT` / `appsScriptUrl` must start with `https://script.google.com/` (`FORM_ENDPOINT_PREFIX`); the build refuses anything else, because the CSP `connect-src` only allows that host (plus `script.googleusercontent.com` for the redirect).
  - The privacy note under the form is `form.privacyNote` in each language: an object with `whatsapp` and `sheet` variants. build.py renders the one matching the form mode, so edit both.
  - Texts main.js creates at runtime (errors, statuses, lightbox and button labels) come from the `<script type="application/json" id="ui-strings">` block, filled by build.py (`{{ui_json}}`) from content. Add new runtime strings there in all three languages, not hard-coded in main.js.
  - The consent checkbox uses `aria-required="true"` rather than native `required` (so it isn't announced as invalid on load); main.js validation treats both as required.
  - The .gs escapes formula-leading cells, stores phones as text, dedupes identical submissions within 10 minutes, limits per phone and globally (hour/day), caps alert emails per day, records consent + policyVersion, and wraps the alert email in its own try/catch. It is deployed by hand in the owner's Google account (`docs/google-sheets-setup.md`, in Hebrew).
- **Legal pages and accessibility**: build.py also renders `src/legal-template.html` into `/accessibility/`, `/privacy/` and `/terms/` per language, from the `legal` and `a11y` content keys. main.js has the accessibility toolbar (saved in localStorage `kg_a11y`) and the weekly-menu day tabs. The privacy page text must stay consistent with how the form actually handles data (Google Sheets, or WhatsApp in `whatsapp` mode). Each legal document has a fixed `updated` date (ISO `YYYY-MM-DD`) in `legal.<doc>.updated`, shown as "last updated". It is not the build date: change it by hand, in all three languages, whenever the document's content changes. `dist/404.html` is rendered from `src/404-template.html` (Hebrew default, links to all three home pages, root-absolute paths); App Platform must have Custom Pages → Error document = `404.html`.
- **Theming**: every palette color in `src/styles.css` is a CSS variable (`--s-*` surfaces, `--l-*` lines, `--t-*` text, plus `--surface`, `--solid`, `--primary-text`, `--primary-btn`). Light values live in `:root`, and dark values in `html[data-theme="dark"]`. Add new colors as variables with values for both themes, never as raw hex. The desktop/hamburger header switch is a px media query (1180px); when the header row doesn't fit anyway (e.g. the accessibility toolbar's larger text), `fitHeader()` in main.js adds `html.nav-collapsed`, which repeats the hamburger rules, and keeps `--header-h` (used by `scroll-padding-top`, so focus and anchors don't land under the sticky header) equal to the real header height. Keep the two hamburger rule sets in sync. An inline script in both templates' `<head>` sets `data-theme` before first paint. Text in the brand coral uses `--primary-text` (#B3513A, 5:1 on white); the lighter `--primary` is decorative only.
- **Holidays / FAQ / learning**: `site.json` → `holidays` holds the dates. Per-language names, weekday names and labels are in `holidays`; `render_holidays()` builds the rows. `render_faq()` renders the `<details>` list and the FAQPage JSON-LD from the same `faq.items`.
- **Licence and claims**: the daycare holds a Ministry of Education licence (institution code 82214, valid to 2027-08-31, see `site.json` → `license`; the build prints a warning after expiry). Do not publish the holder's ח.פ./ID number. Do not advertise "kosher" (no kashrut certificate). Keep "4 age groups".
- **Security meta**: build.py adds a CSP meta with sha256 hashes of inline scripts/styles at build time. Never add inline event handlers or `style=` attributes; the build fails if you do.
- **Template conditionals**: `<!-- if:name -->…<!-- endif:name -->` (and `if:!name`) in `template.html` are resolved by `apply_conditionals()` in build.py. Today `reviews` hides the reviews section, its nav link and its splitters while `reviews.items` is empty.
- **Registration countdown**: `registrationOpenDate` (site.json) plus the `registration` strings in each language. build.py renders the build-day text, and main.js recomputes "in N days / tomorrow / open" in the browser using `Intl.PluralRules` keys (`two` for he; `one/few/many` for ru).
- **Content-Security-Policy**: both templates (and the 404 template) carry a `{{csp}}` meta, filled by `apply_csp()`/`csp_for()` from `CSP_BASE` plus sha256 hashes of every inline `<script>`/`<style>` block, computed at build time (no manual hash updates; App Platform can't send headers). To keep the policy strict, the build **fails** on: inline `style="..."` attributes, `on*=` event handlers, and any inline `<script>` that isn't a bare `<script>` (with a `src`, or a JSON `application/json` / `application/ld+json` data block, it's fine). Put styles in `styles.css` and behaviour in `main.js`. A new third-party origin (fonts, frames, images, fetch) needs a matching entry in `CSP_BASE`; check the browser console for CSP violations after such changes.
- **Hosting**: DigitalOcean App Platform serves `dist/` for https://gankohavim.com and auto-deploys on push to `main` of the connected repo. See `docs/infrastructure.md`.
- `Design/` holds reference mockup images. They are not used by the build. Real site assets go in `src/images/`.

## Docs

- `docs/google-sheets-setup.md`: setting up the form backend.
- `docs/google-business-profile.md`: Google Business Profile and reviews.
- `README.md`: the hosting/SEO launch checklist.
