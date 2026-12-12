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
  - The .gs escapes formula-leading cells, stores phones as text, dedupes the same phone within 10 minutes, rate-limits, and wraps the alert email in its own try/catch. It is deployed by hand in the owner's Google account (`docs/google-sheets-setup.md`, in Hebrew).
- **Legal pages and accessibility**: build.py also renders `src/legal-template.html` into `/accessibility/`, `/privacy/` and `/terms/` per language, from the `legal` and `a11y` content keys. main.js has the accessibility toolbar (saved in localStorage `kg_a11y`) and the weekly-menu day tabs. The privacy page text must stay consistent with how the form actually handles data (Google Sheets, or WhatsApp in `whatsapp` mode).
- **Theming**: every palette color in `src/styles.css` is a CSS variable (`--s-*` surfaces, `--l-*` lines, `--t-*` text, plus `--surface`, `--solid`, `--primary-text`, `--primary-btn`). Light values live in `:root`, and dark values in `html[data-theme="dark"]`. Add new colors as variables with values for both themes, never as raw hex. An inline script in both templates' `<head>` sets `data-theme` before first paint. Text in the brand coral uses `--primary-text` (#B3513A, 5:1 on white); the lighter `--primary` is decorative only.
- **Holidays / FAQ / learning**: `site.json` → `holidays` holds the dates. Per-language names, weekday names and labels are in `holidays`; `render_holidays()` builds the rows. `render_faq()` renders the `<details>` list and the FAQPage JSON-LD from the same `faq.items`.
- **Template conditionals**: `<!-- if:name -->…<!-- endif:name -->` (and `if:!name`) in `template.html` are resolved by `apply_conditionals()` in build.py. Today `reviews` hides the reviews section, its nav link and its splitters while `reviews.items` is empty.
- **Registration countdown**: `registrationOpenDate` (site.json) plus the `registration` strings in each language. build.py renders the build-day text, and main.js recomputes "in N days / tomorrow / open" in the browser using `Intl.PluralRules` keys (`two` for he; `one/few/many` for ru).
- **Hosting**: DigitalOcean App Platform serves `dist/` for https://gankohavim.com and auto-deploys on push to `main` of the connected repo. See `docs/infrastructure.md`.
- `Design/` holds reference mockup images. They are not used by the build. Real site assets go in `src/images/`.

## Docs

- `docs/google-sheets-setup.md`: setting up the form backend.
- `docs/google-business-profile.md`: Google Business Profile and reviews.
- `README.md`: the hosting/SEO launch checklist.
