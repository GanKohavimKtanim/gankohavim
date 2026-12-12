# Kindergarten Trilingual Landing Page (HE / EN / RU)

A fast, zero-dependency, SEO-optimized static landing page in **Hebrew (RTL)**, **English (LTR)**, and **Russian (LTR)** with a custom lead form connected to **Google Sheets**.

## Quick Start (Local Development)

Requires only built-in **Python 3** (no `npm` or external packages needed):

```bash
# 1. Build the static site into ./dist/
python3 build.py

# 2. Preview locally at http://localhost:8000
python3 -m http.server 8000 --directory dist
```

- Hebrew (default): `http://localhost:8000/`
- English: `http://localhost:8000/en/`
- Russian: `http://localhost:8000/ru/`

## Customizing Content & Assets

1. **General info, brand colors, phone, WhatsApp, map & form endpoint:** edit [`content/site.json`](content/site.json).
2. **Text in each language:** edit [`content/he.json`](content/he.json), [`content/en.json`](content/en.json), and [`content/ru.json`](content/ru.json).
3. **Logo & photos:** drop your real images into `src/images/` (JPG/PNG/WebP) and update the filenames in `content/site.json` → `images`.
4. Rebuild with `python3 build.py`.

## Guides
- **Google Sheets Form Setup:** [`docs/google-sheets-setup.md`](docs/google-sheets-setup.md)
- **Google Business Profile & Reviews:** [`docs/google-business-profile.md`](docs/google-business-profile.md)

---

## DevOps Handoff (Hosting, Domain & Google Indexing)

This project builds into a pure static directory (`dist/`) that works on any static host (Netlify, Vercel, Cloudflare Pages, GitHub Pages, S3/CloudFront, Nginx, etc.).

### Build Command & Environment Overrides
```bash
SITE_URL="https://your-real-domain.co.il" \
FORM_ENDPOINT="https://script.google.com/macros/s/.../exec" \
python3 build.py
```
- **Output directory:** `dist/`
- **Pre-rendered routes:** `/index.html` (`he`), `/en/index.html` (`en`), `/ru/index.html` (`ru`)
- **Auto-generated SEO files:** `/sitemap.xml` (with `hreflang` alternates) and `/robots.txt`

### Launch SEO Checklist (So Google Shows the Site for Brand Searches)
1. Enable **HTTPS** and redirect `http://` → `https://` (and `www` → root or vice versa consistently).
2. Verify the domain in **Google Search Console** (via DNS TXT record).
3. Submit `https://<domain>/sitemap.xml` in Google Search Console.
4. Use **URL Inspection → Request Indexing** on `/`, `/en/`, and `/ru/`.
5. Add the live website URL to the verified **Google Business Profile**.
