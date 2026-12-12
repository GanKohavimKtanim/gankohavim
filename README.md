# גן כוכבים קטנים · Little Stars Kindergarten (HE / EN / RU)

A fast, zero-dependency, SEO-optimized static landing page in **Hebrew (RTL)**, **English (LTR)**, and **Russian (LTR)**, with a lead form that saves to **Google Sheets** and falls back to **WhatsApp**.

Domain: **https://gankohavim.com** (hosting details: [`docs/infrastructure.md`](docs/infrastructure.md))

## Quick Start (Local Development)

Requires only built-in **Python 3.10+** (no `npm` or external packages needed):

```bash
# 1. Build the static site into ./dist/
python3 build.py

# 2. Preview locally at http://localhost:8000
python3 -m http.server 8000 --directory dist
```

- Hebrew (default): `http://localhost:8000/`
- English: `http://localhost:8000/en/`
- Russian: `http://localhost:8000/ru/`

`dist/` is committed: rebuild and commit it together with every change to `src/` or `content/`.
The build fails if any `{{placeholder}}` in the template is left unreplaced.

## Customizing Content & Assets

1. **General info, brand colors, phone, WhatsApp, map, form endpoint, registration date:** edit [`content/site.json`](content/site.json).
2. **Text in each language:** edit [`content/he.json`](content/he.json), [`content/en.json`](content/en.json), and [`content/ru.json`](content/ru.json). All three must keep the same keys.
3. **Logo & photos:** drop real images into `src/images/` (JPG/PNG/WebP) and update the filenames in `content/site.json` → `images`.
4. **Weekly menu, legal pages & accessibility toolbar:** the menu is `menu` in each content file; the Accessibility, Privacy and Terms pages (`/accessibility/`, `/privacy/`, `/terms/` per language) are rendered from `src/legal-template.html` and the `legal` / `a11y` content keys.
5. **"What we do", FAQ & holiday calendar:** `learning`, `faq` and `holidays` in each content file. Holiday dates live once in `site.json` → `holidays` (`openUntil` marks a short day); weekday names are computed from the dates, and past holidays are greyed out in the browser. The FAQ also generates FAQPage structured data.
6. **Light / dark mode:** follows the visitor's system setting, with a toggle in the header (saved in `localStorage`). Dark colors are defined once in `src/styles.css` under `html[data-theme="dark"]`.
7. **Parent reviews:** add them to `reviews.items` in each language file. While the list is empty, the reviews section and its menu link are hidden automatically.
8. Rebuild with `python3 build.py`.

## Lead Form

| `site.json` → `form` | What a submitted form does |
|---|---|
| `appsScriptUrl` empty | Opens WhatsApp to the kindergarten with the parent's details prefilled |
| `appsScriptUrl` set | Saves a row to the Google Sheet + emails an alert; on any failure, keeps the form and offers the same details via WhatsApp |
| `whatsappOnly: true` | Forces the WhatsApp flow even when a Sheet is connected |

Setup guide (Hebrew, for the Sheet owner): [`docs/google-sheets-setup.md`](docs/google-sheets-setup.md).
The receiving script is [`scripts/google-apps-script.gs`](scripts/google-apps-script.gs).

## Registration Countdown

The top ribbon and the form label count down to `registrationOpenDate` in `site.json` ("opens in N days" → "tomorrow" → "registration is open!"). The countdown runs in the browser, so it stays correct without rebuilding. Wording per language lives under `registration` in each content file.

## Deploying

Pushing to `main` of the GitHub repo connected to DigitalOcean App Platform deploys automatically (~1–3 min). The App Platform component must serve **`dist/`** as its output directory, with no build command. See [`docs/infrastructure.md`](docs/infrastructure.md).

`SITE_URL` and `FORM_ENDPOINT` environment variables override `siteUrl` / `form.appsScriptUrl` at build time:

```bash
SITE_URL="https://gankohavim.com" FORM_ENDPOINT="https://script.google.com/macros/s/.../exec" python3 build.py
```

Generated SEO files: `/sitemap.xml` (with `hreflang` alternates) and `/robots.txt`.

## Guides

- **Google Sheets form setup (Hebrew):** [`docs/google-sheets-setup.md`](docs/google-sheets-setup.md)
- **Google Business Profile & reviews:** [`docs/google-business-profile.md`](docs/google-business-profile.md)
- **Hosting, domain & DNS:** [`docs/infrastructure.md`](docs/infrastructure.md)

### Launch SEO Checklist

1. Verify the domain in **Google Search Console** (DNS TXT record in DigitalOcean, see the infrastructure doc).
2. Submit `https://gankohavim.com/sitemap.xml`.
3. Use **URL Inspection → Request Indexing** on `/`, `/en/`, and `/ru/`.
4. Add `https://gankohavim.com` to the verified **Google Business Profile**.
