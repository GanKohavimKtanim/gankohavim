#!/usr/bin/env python3
"""
Zero-dependency static site generator for the trilingual (HE / EN / RU)
kindergarten landing page.

Usage:
    python3 build.py
    SITE_URL=https://my-domain.co.il python3 build.py

Outputs a portable static website into ./dist/
"""

from __future__ import annotations

import datetime
import html
import json
import os
import re
import shutil
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONTENT_DIR = ROOT / "content"
SRC_DIR = ROOT / "src"
DIST_DIR = ROOT / "dist"

LANGUAGES = ["he", "en", "ru"]

ABOUT_ICON_FILES = {
    "heart": "images/icons/heart.webp",
    "utensils": "images/icons/apple.webp",
    "sun": "images/icons/slide.webp",
    "globe": "images/icons/rainbow.webp",
    "music": "images/icons/music.webp",
    "balloons": "images/icons/balloons.webp",
    "ministry": "images/icons/ministry.svg",
    "camera": "images/icons/camera.svg",
}

# Stable values posted by the lead form, index-aligned with
# form.startDateOptions / form.contactPrefOptions in every content/<lang>.json.
# Keep in sync with START_DATE_LABELS / CONTACT_PREF_LABELS in
# scripts/google-apps-script.gs.
START_DATE_CODES = ["now", "sep2027", "flexible"]
CONTACT_PREF_CODES = ["whatsapp", "phone"]

SCHEDULE_ICON_FILES = [
    "images/icons/house.webp",
    "images/icons/apple.webp",
    "images/icons/art.webp",
    "images/icons/slide.webp",
    "images/icons/apple.webp",
    "images/icons/cloud.webp",
    "images/icons/blocks.webp",
]


def load_json(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def esc(value: str) -> str:
    return html.escape(str(value), quote=True)


def route_path(lang: str, default_lang: str) -> str:
    return "/" if lang == default_lang else f"/{lang}/"


def relative_lang_href(current_lang: str, target_lang: str, default_lang: str) -> str:
    """Use relative links so the site works both on a custom domain and local preview."""
    if current_lang == default_lang:
        return "./" if target_lang == default_lang else f"./{target_lang}/"
    return "../" if target_lang == default_lang else f"../{target_lang}/"


def build_json_ld(site: dict, t: dict, canonical_url: str, site_url: str) -> str:
    lang = t["lang"]
    names = site["names"]
    primary_name = names.get(lang, names["he"])
    alternate_names = [v for k, v in names.items() if v != primary_name]

    same_as = [
        url
        for url in [
            site["contact"].get("googleMapsProfileUrl", ""),
            site.get("social", {}).get("facebook", ""),
            site.get("social", {}).get("instagram", ""),
        ]
        if url
    ]

    data = {
        "@context": "https://schema.org",
        "@type": ["ChildCare", "Preschool", "LocalBusiness"],
        "name": primary_name,
        "alternateName": alternate_names,
        "description": t["seo"]["description"],
        "url": canonical_url,
        "image": f"{site_url}/{site['images']['ogImage']}",
        "telephone": site["contact"]["phoneHref"],
        "email": site["contact"].get("email", ""),
        "address": {
            "@type": "PostalAddress",
            "streetAddress": site["contact"]["address"].get(lang, ""),
            "addressLocality": site["contact"].get("city", ""),
            "postalCode": site["contact"].get("postalCode", ""),
            "addressCountry": site["contact"].get("country", "IL"),
        },
        "geo": {
            "@type": "GeoCoordinates",
            "latitude": site["contact"]["geo"]["lat"],
            "longitude": site["contact"]["geo"]["lng"],
        },
        "availableLanguage": ["Hebrew", "English", "Russian"],
        "sameAs": same_as,
    }
    return json.dumps(data, ensure_ascii=False, indent=2)


def icon_path(name: str) -> str:
    """images/icons/<name>.webp, or .svg for the few vector icons."""
    for ext in ("webp", "svg"):
        rel = f"images/icons/{name}.{ext}"
        if (SRC_DIR / rel).exists():
            return rel
    raise SystemExit(f"unknown icon: {name}")


def render_learning(t: dict, asset_prefix: str) -> str:
    return "\n          ".join(
        f'<article class="about-card">'
        f'<div class="about-icon" aria-hidden="true">'
        f'<img src="{asset_prefix}{icon_path(item["icon"])}" alt="" width="68" height="68" loading="lazy" />'
        f'</div>'
        f'<div class="about-card-body"><h3>{esc(item["title"])}</h3><p>{esc(item["text"])}</p></div>'
        f'</article>'
        for item in t["learning"]["items"]
    )


def render_faq(t: dict) -> tuple[str, str]:
    """FAQ accordion (native <details>) and its FAQPage JSON-LD, from one list."""
    items = t["faq"]["items"]
    html_out = "\n          ".join(
        f'<details class="faq-item">'
        f'<summary>{esc(item["q"])}</summary>'
        f'<div class="faq-answer"><p>{esc(item["a"])}</p></div>'
        f'</details>'
        for item in items
    )
    ld = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "inLanguage": t["lang"],
        "mainEntity": [
            {"@type": "Question", "name": item["q"], "acceptedAnswer": {"@type": "Answer", "text": item["a"]}}
            for item in items
        ],
    }
    return html_out, json.dumps(ld, ensure_ascii=False, indent=2).replace("</", "<\\/")


def render_holidays(site: dict, t: dict) -> str:
    """Holiday table rows. data-to lets main.js grey out past rows and mark the next one."""
    h = t["holidays"]
    weekdays = h["weekdays"]  # Sunday first

    def wd(d: datetime.date) -> str:
        return weekdays[(d.weekday() + 1) % 7]

    def dmy(d: datetime.date) -> str:
        return f"{d.day}/{d.month}/{d.year % 100:02d}"

    rows = []
    for item in site["holidays"]:
        start = datetime.date.fromisoformat(item["from"])
        end = datetime.date.fromisoformat(item["to"])
        days = wd(start) if start == end else f"{wd(start)}–{wd(end)}"
        dates = dmy(start) if start == end else f"{dmy(start)}–{dmy(end)}"
        if item.get("openUntil"):
            status = f'<span class="holiday-tag holiday-tag-short">{esc(h["shortDay"].replace("{time}", item["openUntil"]))}</span>'
        else:
            status = f'<span class="holiday-tag">{esc(h["closed"])}</span>'
        rows.append(
            f'<tr data-to="{item["to"]}">'
            f'<th scope="row">{esc(h["names"][item["key"]])} {status}</th>'
            f'<td>{esc(days)}</td>'
            f'<td dir="ltr">{dates}</td>'
            f'</tr>'
        )
    return "\n              ".join(rows)


def render_page(template: str, site: dict, all_langs: dict[str, dict], lang: str, site_url: str, form_endpoint: str) -> str:
    t = all_langs[lang]
    default_lang = site.get("defaultLang", "he")
    asset_prefix = "./" if lang == default_lang else "../"

    url_he = f"{site_url}{route_path('he', default_lang)}"
    url_en = f"{site_url}{route_path('en', default_lang)}"
    url_ru = f"{site_url}{route_path('ru', default_lang)}"
    canonical_url = f"{site_url}{route_path(lang, default_lang)}"
    og_image_url = f"{site_url}/{site['images']['ogImage']}"

    brand_name = site["names"].get(lang, site["names"]["he"])
    wa_text = urllib.parse.quote(t.get("whatsappPrefill", ""))
    whatsapp_url = f"https://wa.me/{site['contact']['whatsappNumber']}?text={wa_text}"

    # Language switcher pills
    switcher_parts = []
    for code in LANGUAGES:
        active_cls = " active" if code == lang else ""
        aria_cur = ' aria-current="page"' if code == lang else ""
        href = relative_lang_href(lang, code, default_lang)
        short_label = esc(all_langs[code]["shortLabel"])
        full_label = esc(all_langs[code]["label"])
        switcher_parts.append(
            f'<a href="{href}" class="lang-pill{active_cls}" data-lang="{code}" title="{full_label}"{aria_cur}>{short_label}</a>'
        )
    lang_switcher_html = "\n          ".join(switcher_parts)

    # Hero quick visual highlights (with watercolor icons, no boring text dump)
    facts_html = "\n            ".join(
        f'<span class="hero-tag">'
        f'<img src="{asset_prefix}images/icons/{esc(f.get("icon", "star"))}.webp" alt="" width="28" height="28" />'
        f'<span>{esc(f["value"])}</span>'
        f'</span>'
        for f in t["hero"]["facts"]
    )

    # About milestones (12 years, 4 core team, 3 languages)
    milestones_html = "\n          ".join(
        f'<div class="milestone-item">'
        f'<img src="{asset_prefix}images/icons/{esc(m["icon"])}.webp" alt="" width="48" height="48" loading="lazy" />'
        f'<strong class="milestone-num">{esc(m["number"])}</strong>'
        f'<span class="milestone-label">{esc(m["label"])}</span>'
        f'</div>'
        for m in t["about"].get("milestones", [])
    )

    # Age groups progression (4 groups split by age)
    groups_html = "\n          ".join(
        f'<div class="age-group-step">'
        f'<img src="{asset_prefix}images/icons/{esc(g["icon"])}.webp" alt="" width="54" height="54" loading="lazy" />'
        f'<h3>{esc(g["name"])}</h3>'
        f'<p>{esc(g["desc"])}</p>'
        f'</div>'
        for g in t["about"].get("groups", [])
    )

    # About highlights (watercolor illustrated icons)
    highlights_html = "\n          ".join(
        f'<article class="about-card">'
        f'<div class="about-icon" aria-hidden="true">'
        f'<img src="{asset_prefix}{ABOUT_ICON_FILES.get(h.get("icon", ""), "images/icons/star.webp")}" alt="" width="68" height="68" loading="lazy" />'
        f'</div>'
        f'<div class="about-card-body"><h3>{esc(h["title"])}</h3><p>{esc(h["text"])}</p></div>'
        f'</article>'
        for h in t["about"]["highlights"]
    )

    # Daily routine (gentle rhythm rows with watercolor icons)
    schedule_html = "\n          ".join(
        f'<li class="rhythm-item">'
        f'<img class="rhythm-icon" src="{asset_prefix}{SCHEDULE_ICON_FILES[idx % len(SCHEDULE_ICON_FILES)]}" alt="" width="48" height="48" loading="lazy" />'
        f'<span class="rhythm-time" dir="ltr">{esc(item["time"])}</span>'
        f'<div class="rhythm-body"><h3>{esc(item["title"])}</h3><p>{esc(item["desc"])}</p></div>'
        f'</li>'
        for idx, item in enumerate(t["schedule"]["items"])
    )

    # Weekly Menu (Desktop 5-day table + Mobile day tabs)
    menu = t.get("menu", {})
    menu_days = menu.get("days", [])
    meals_meta = menu.get("meals", {})

    day_headers_html = "".join(f'<th scope="col">{esc(d["name"])}</th>' for d in menu_days)

    def meal_row_html(meal_key: str, meal_label: str) -> str:
        cells = []
        for d in menu_days:
            items = "".join(f"<li>{esc(x)}</li>" for x in d.get(meal_key, []))
            cells.append(f'<td><ul class="menu-cell-list">{items}</ul></td>')
        return f'<tr><th scope="row" class="menu-meal-col">{esc(meal_label)}</th>{"".join(cells)}</tr>'

    menu_table_html = (
        '<table class="menu-table">'
        f'<thead><tr><th scope="col" class="menu-corner"></th>{day_headers_html}</tr></thead>'
        "<tbody>"
        + meal_row_html("breakfast", meals_meta.get("breakfast", ""))
        + meal_row_html("lunch", meals_meta.get("lunch", ""))
        + meal_row_html("snack", meals_meta.get("snack", ""))
        + "</tbody></table>"
    )

    menu_tabs_html = "".join(
        f'<button type="button" class="menu-day-tab{" active" if i == 0 else ""}" '
        f'role="tab" aria-selected="{"true" if i == 0 else "false"}" data-day-index="{i}">'
        f'{esc(d["short"])}</button>'
        for i, d in enumerate(menu_days)
    )

    menu_panels_html = []
    for i, d in enumerate(menu_days):
        hidden_attr = "" if i == 0 else " hidden"
        b_items = "".join(f"<li>{esc(x)}</li>" for x in d.get("breakfast", []))
        l_items = "".join(f"<li>{esc(x)}</li>" for x in d.get("lunch", []))
        s_items = "".join(f"<li>{esc(x)}</li>" for x in d.get("snack", []))
        menu_panels_html.append(
            f'<div class="menu-day-panel" role="tabpanel" data-day-panel="{i}"{hidden_attr}>'
            f'<h3 class="menu-mobile-day-title">{esc(d["name"])}</h3>'
            f'<div class="menu-mobile-meal"><h4>{esc(meals_meta.get("breakfast", ""))}</h4><ul>{b_items}</ul></div>'
            f'<div class="menu-mobile-meal"><h4>{esc(meals_meta.get("lunch", ""))}</h4><ul>{l_items}</ul></div>'
            f'<div class="menu-mobile-meal"><h4>{esc(meals_meta.get("snack", ""))}</h4><ul>{s_items}</ul></div>'
            f"</div>"
        )
    menu_mobile_html = (
        f'<div class="menu-mobile">'
        f'<div class="menu-day-tabs" role="tablist">{menu_tabs_html}</div>'
        f'{"".join(menu_panels_html)}'
        f"</div>"
    )

    # Gallery
    captions = t["gallery"]["captions"]
    gallery_html = "\n          ".join(
        f'<figure class="gallery-card" tabindex="0">'
        f'<img src="{asset_prefix}{esc(photo["src"])}" alt="{esc(captions.get(photo["key"], brand_name))}" loading="lazy" width="600" height="450" />'
        f'<figcaption>{esc(captions.get(photo["key"], ""))}</figcaption>'
        f'</figure>'
        for photo in site["images"]["gallery"]
    )

    # Reviews
    reviews_html = "\n          ".join(
        f'<article class="review-card">'
        f'<p class="review-quote">“{esc(r["quote"])}”</p>'
        f'<div class="review-author"><strong>{esc(r["author"])}</strong><span>{esc(r["meta"])}</span></div>'
        f'</article>'
        for r in t["reviews"]["items"]
    )

    # Form options. Values are language-neutral codes (see START_DATE_CODES /
    # CONTACT_PREF_CODES) so the leads Sheet stays in one language; the Apps
    # Script maps them back to Hebrew labels.
    start_date_options_html = "\n                ".join(
        f'<option value="{code}">{esc(opt)}</option>'
        for code, opt in zip(START_DATE_CODES, t["form"]["startDateOptions"], strict=True)
    )
    contact_pref_html = "\n                ".join(
        f'<label class="radio-pill">'
        f'<input type="radio" name="contactPref" value="{code}"{" checked" if idx == 0 else ""} />'
        f'<span>{esc(opt)}</span></label>'
        for idx, (code, opt) in enumerate(zip(CONTACT_PREF_CODES, t["form"]["contactPrefOptions"], strict=True))
    )

    # Hours list
    hours_html = "\n                ".join(
        f"<li>{esc(line)}</li>" for line in t["location"]["hoursLines"]
    )

    faq_html, faq_json_ld = render_faq(t)
    brand = site["brand"]
    # "whatsapp": no Sheet connected yet, so the form hands the details to WhatsApp.
    # "sheet": POST to the Apps Script, falling back to WhatsApp on any failure.
    form_mode = "whatsapp" if (not form_endpoint or site["form"].get("whatsappOnly", False)) else "sheet"

    # Registration countdown: static text for no-JS visitors (correct as of the
    # build date); main.js recomputes it daily in the browser from reg_json.
    reg = t["registration"]
    open_date = datetime.date.fromisoformat(site["registrationOpenDate"])
    reg_state = "open" if datetime.date.today() >= open_date else "before"
    reg_json = json.dumps(
        {"openDate": site["registrationOpenDate"], "badge": reg["badge"], "pill": reg["pill"]},
        ensure_ascii=False,
    ).replace("</", "<\\/")

    replacements = {
        "{{lang}}": esc(lang),
        "{{dir}}": esc(t["dir"]),
        "{{locale}}": esc(t["locale"]),
        "{{seo_title}}": esc(t["seo"]["title"]),
        "{{seo_description}}": esc(t["seo"]["description"]),
        "{{seo_keywords}}": esc(t["seo"]["keywords"]),
        "{{canonical_url}}": esc(canonical_url),
        "{{url_he}}": esc(url_he),
        "{{url_en}}": esc(url_en),
        "{{url_ru}}": esc(url_ru),
        "{{og_image_url}}": esc(og_image_url),
        "{{brand_name}}": esc(brand_name),
        "{{asset_prefix}}": asset_prefix,
        "{{logo_src}}": esc(site["images"]["logo"]),
        "{{hero_image_src}}": esc(site["images"]["hero"]),
        "{{color_primary}}": esc(brand["primaryColor"]),
        "{{color_primary_dark}}": esc(brand["primaryDark"]),
        "{{color_primary_text}}": esc(brand["primaryText"]),
        "{{color_primary_text_hover}}": esc(brand["primaryTextHover"]),
        "{{color_secondary}}": esc(brand["secondaryColor"]),
        "{{color_accent}}": esc(brand["accentColor"]),
        "{{color_sage}}": esc(brand["sageColor"]),
        "{{color_bg_warm}}": esc(brand["bgWarm"]),
        "{{color_bg_soft}}": esc(brand["bgSoft"]),
        "{{json_ld}}": build_json_ld(site, t, canonical_url, site_url),
        "{{nav_about}}": esc(t["nav"]["about"]),
        "{{nav_schedule}}": esc(t["nav"]["schedule"]),
        "{{nav_menu}}": esc(t["nav"].get("menu", "")),
        "{{nav_gallery}}": esc(t["nav"]["gallery"]),
        "{{nav_reviews}}": esc(t["nav"]["reviews"]),
        "{{nav_location}}": esc(t["nav"]["location"]),
        "{{nav_cta}}": esc(t["nav"]["cta"]),
        "{{lang_switcher_html}}": lang_switcher_html,
        "{{reg_badge}}": esc(reg["badge"][reg_state]),
        "{{reg_pill}}": esc(reg["pill"][reg_state]),
        "{{reg_json}}": reg_json,
        "{{hero_headline}}": esc(t["hero"]["headline"]),
        "{{hero_subheadline}}": esc(t["hero"]["subheadline"]),
        "{{hero_primary_cta}}": esc(t["hero"]["primaryCta"]),
        "{{hero_secondary_cta}}": esc(t["hero"]["secondaryCta"]),
        "{{whatsapp_url}}": esc(whatsapp_url),
        "{{hero_facts_html}}": facts_html,
        "{{about_eyebrow}}": esc(t["about"]["eyebrow"]),
        "{{about_title}}": esc(t["about"]["title"]),
        "{{about_lead}}": esc(t["about"]["lead"]),
        "{{about_milestones_html}}": milestones_html,
        "{{about_groups_title}}": esc(t["about"].get("groupsTitle", "")),
        "{{about_groups_subtitle}}": esc(t["about"].get("groupsSubtitle", "")),
        "{{about_groups_html}}": groups_html,
        "{{about_highlights_html}}": highlights_html,
        "{{schedule_eyebrow}}": esc(t["schedule"]["eyebrow"]),
        "{{schedule_title}}": esc(t["schedule"]["title"]),
        "{{schedule_subtitle}}": esc(t["schedule"]["subtitle"]),
        "{{schedule_items_html}}": schedule_html,
        "{{menu_eyebrow}}": esc(menu.get("eyebrow", "")),
        "{{menu_title}}": esc(menu.get("title", "")),
        "{{menu_subtitle}}": esc(menu.get("subtitle", "")),
        "{{menu_table_html}}": menu_table_html,
        "{{menu_mobile_html}}": menu_mobile_html,
        "{{nav_faq}}": esc(t["nav"]["faq"]),
        "{{nav_holidays}}": esc(t["nav"]["holidays"]),
        "{{learning_eyebrow}}": esc(t["learning"]["eyebrow"]),
        "{{learning_title}}": esc(t["learning"]["title"]),
        "{{learning_subtitle}}": esc(t["learning"]["subtitle"]),
        "{{learning_items_html}}": render_learning(t, asset_prefix),
        "{{faq_eyebrow}}": esc(t["faq"]["eyebrow"]),
        "{{faq_title}}": esc(t["faq"]["title"]),
        "{{faq_items_html}}": faq_html,
        "{{faq_json_ld}}": faq_json_ld,
        "{{holidays_eyebrow}}": esc(t["holidays"]["eyebrow"]),
        "{{holidays_title}}": esc(t["holidays"]["title"]),
        "{{holidays_subtitle}}": esc(t["holidays"]["subtitle"]),
        "{{holidays_note}}": esc(t["holidays"]["note"]),
        "{{holidays_col_name}}": esc(t["holidays"]["columns"][0]),
        "{{holidays_col_days}}": esc(t["holidays"]["columns"][1]),
        "{{holidays_col_dates}}": esc(t["holidays"]["columns"][2]),
        "{{holidays_rows_html}}": render_holidays(site, t),
        "{{gallery_eyebrow}}": esc(t["gallery"]["eyebrow"]),
        "{{gallery_title}}": esc(t["gallery"]["title"]),
        "{{gallery_subtitle}}": esc(t["gallery"]["subtitle"]),
        "{{gallery_items_html}}": gallery_html,
        "{{reviews_eyebrow}}": esc(t["reviews"]["eyebrow"]),
        "{{reviews_title}}": esc(t["reviews"]["title"]),
        "{{reviews_items_html}}": reviews_html,
        "{{reviews_google_cta}}": esc(t["reviews"]["googleCta"]),
        "{{reviews_leave_cta}}": esc(t["reviews"]["leaveReviewCta"]),
        "{{google_maps_profile_url}}": esc(site["contact"]["googleMapsProfileUrl"]),
        "{{google_review_url}}": esc(site["contact"]["googleReviewUrl"]),
        "{{form_title}}": esc(t["form"]["title"]),
        "{{form_subtitle}}": esc(t["form"]["subtitle"]),
        "{{form_endpoint}}": esc(form_endpoint),
        "{{form_mode}}": form_mode,
        "{{whatsapp_number}}": esc(site["contact"]["whatsappNumber"]),
        "{{whatsapp_prefill}}": esc(t.get("whatsappPrefill", "")),
        "{{form_submitting}}": esc(t["form"]["submitting"]),
        "{{form_submit}}": esc(t["form"]["submit"]),
        "{{form_error_message}}": esc(t["form"]["errorMessage"]),
        "{{form_parent_name}}": esc(t["form"]["parentName"]),
        "{{form_parent_name_ph}}": esc(t["form"]["parentNamePlaceholder"]),
        "{{form_phone}}": esc(t["form"]["phone"]),
        "{{form_phone_ph}}": esc(t["form"]["phonePlaceholder"]),
        "{{form_child_age}}": esc(t["form"]["childAge"]),
        "{{form_child_age_ph}}": esc(t["form"]["childAgePlaceholder"]),
        "{{form_start_date}}": esc(t["form"]["startDate"]),
        "{{form_start_date_options}}": start_date_options_html,
        "{{form_contact_pref}}": esc(t["form"]["contactPref"]),
        "{{form_contact_pref_options}}": contact_pref_html,
        "{{form_notes}}": esc(t["form"]["notes"]),
        "{{form_notes_ph}}": esc(t["form"]["notesPlaceholder"]),
        "{{form_privacy_note}}": esc(t["form"]["privacyNote"]),
        "{{form_consent_html}}": t["form"].get("consentHtml", ""),
        "{{form_success_title}}": esc(t["form"]["successTitle"]),
        "{{form_success_message}}": esc(t["form"]["successMessage"]),
        "{{form_wa_title}}": esc(t["form"]["waTitle"]),
        "{{form_wa_message}}": esc(t["form"]["waMessage"]),
        "{{form_wa_button}}": esc(t["form"]["waButton"]),
        "{{location_eyebrow}}": esc(t["location"]["eyebrow"]),
        "{{location_title}}": esc(t["location"]["title"]),
        "{{location_address_label}}": esc(t["location"]["addressLabel"]),
        "{{contact_address}}": esc(site["contact"]["address"].get(lang, "")),
        "{{location_hours_label}}": esc(t["location"]["hoursLabel"]),
        "{{location_hours_html}}": hours_html,
        "{{location_phone_label}}": esc(t["location"]["phoneLabel"]),
        "{{phone_href}}": esc(site["contact"]["phoneHref"]),
        "{{phone_display}}": esc(site["contact"]["phoneDisplay"]),
        "{{location_open_maps}}": esc(t["location"]["openInMaps"]),
        "{{location_whatsapp_cta}}": esc(t["location"]["whatsappCta"]),
        "{{google_maps_embed_url}}": esc(site["contact"]["googleMapsEmbedUrl"]),
        "{{footer_tagline}}": esc(t["footer"]["tagline"]),
        "{{footer_rights}}": esc(t["footer"]["rights"]),
        "{{year}}": str(datetime.date.today().year),
        "{{skip_to_content}}": esc(t["a11y"]["skipToContent"]),
        "{{a11y_menu_label}}": esc(t["a11y"]["menuLabel"]),
        "{{theme_toggle_label}}": esc(t["a11y"]["darkMode"]),
        "{{brand_short}}": esc(site["shortNames"][t["lang"]]),
        "{{a11y_font_inc}}": esc(t["a11y"]["fontInc"]),
        "{{a11y_font_dec}}": esc(t["a11y"]["fontDec"]),
        "{{a11y_contrast}}": esc(t["a11y"]["contrast"]),
        "{{a11y_grayscale}}": esc(t["a11y"]["grayscale"]),
        "{{a11y_links}}": esc(t["a11y"]["links"]),
        "{{a11y_readable}}": esc(t["a11y"]["readable"]),
        "{{a11y_reset}}": esc(t["a11y"]["reset"]),
        "{{legal_accessibility}}": esc(t["legal"]["accessibilityLabel"]),
        "{{legal_privacy}}": esc(t["legal"]["privacyLabel"]),
        "{{legal_terms}}": esc(t["legal"]["termsLabel"]),
    }

    output = apply_conditionals(template, {"reviews": bool(t["reviews"]["items"])})
    for key, value in replacements.items():
        output = output.replace(key, value)

    leftover = sorted(set(re.findall(r"\{\{[^}]*\}\}", output)))
    if leftover:
        raise SystemExit(f"[{lang}] unreplaced placeholders in template: {', '.join(leftover)}")
    return output


def apply_conditionals(template: str, flags: dict[str, bool]) -> str:
    """Keep or drop `<!-- if:name -->…<!-- endif:name -->` blocks.

    `if:!name` blocks are kept when the flag is false. Lets a section (and its
    nav link / splitters) disappear while its content list is empty.
    """
    def repl(m: re.Match) -> str:
        negate, name, body = m.group(1) == "!", m.group(2), m.group(3)
        if name not in flags:
            raise SystemExit(f"unknown template condition: {name}")
        return body if flags[name] != negate else ""

    output = re.sub(r"<!-- if:(!?)(\w+) -->(.*?)<!-- endif:\1\2 -->", repl, template, flags=re.S)
    if "<!-- if:" in output or "<!-- endif:" in output:
        raise SystemExit("unbalanced <!-- if: --> markers in template")
    return output


def render_legal_page(legal_template: str, site: dict, t: dict, page_key: str, site_url: str) -> str:
    lang = t["lang"]
    default_lang = site.get("defaultLang", "he")
    # Legal pages live inside /<page_key>/index.html or /<lang>/<page_key>/index.html
    asset_prefix = "../" if lang == default_lang else "../../"
    brand_name = site["names"].get(lang, site["names"]["he"])
    brand = site["brand"]
    page = t["legal"][page_key]
    canonical_url = f"{site_url}{route_path(lang, default_lang)}{page_key}/"

    body_parts = []
    for sec in page.get("sections", []):
        body_parts.append(f'<h2>{esc(sec["heading"])}</h2>')
        for p in sec.get("paragraphs", []):
            body_parts.append(f"<p>{esc(p)}</p>")
        if sec.get("list"):
            items = "".join(f"<li>{esc(item)}</li>" for item in sec["list"])
            body_parts.append(f"<ul>{items}</ul>")

    replacements = {
        "{{lang}}": esc(lang),
        "{{dir}}": esc(t["dir"]),
        "{{page_title}}": esc(page["title"]),
        "{{page_description}}": esc(page["description"]),
        "{{canonical_url}}": esc(canonical_url),
        "{{brand_name}}": esc(brand_name),
        "{{asset_prefix}}": asset_prefix,
        "{{logo_src}}": esc(site["images"]["logo"]),
        "{{color_primary}}": esc(brand["primaryColor"]),
        "{{color_primary_dark}}": esc(brand["primaryDark"]),
        "{{color_primary_text}}": esc(brand["primaryText"]),
        "{{color_primary_text_hover}}": esc(brand["primaryTextHover"]),
        "{{color_secondary}}": esc(brand["secondaryColor"]),
        "{{color_accent}}": esc(brand["accentColor"]),
        "{{color_sage}}": esc(brand["sageColor"]),
        "{{color_bg_warm}}": esc(brand["bgWarm"]),
        "{{color_bg_soft}}": esc(brand["bgSoft"]),
        "{{back_to_home}}": esc(t["legal"]["backToHome"]),
        "{{last_updated_label}}": esc(t["legal"]["lastUpdated"]),
        "{{today_date}}": datetime.date.today().strftime("%d.%m.%Y"),
        "{{page_body_html}}": "\n        ".join(body_parts),
        "{{footer_tagline}}": esc(t["footer"]["tagline"]),
        "{{footer_rights}}": esc(t["footer"]["rights"]),
        "{{year}}": str(datetime.date.today().year),
        "{{skip_to_content}}": esc(t["a11y"]["skipToContent"]),
        "{{a11y_menu_label}}": esc(t["a11y"]["menuLabel"]),
        "{{theme_toggle_label}}": esc(t["a11y"]["darkMode"]),
        "{{brand_short}}": esc(site["shortNames"][t["lang"]]),
        "{{a11y_font_inc}}": esc(t["a11y"]["fontInc"]),
        "{{a11y_font_dec}}": esc(t["a11y"]["fontDec"]),
        "{{a11y_contrast}}": esc(t["a11y"]["contrast"]),
        "{{a11y_grayscale}}": esc(t["a11y"]["grayscale"]),
        "{{a11y_links}}": esc(t["a11y"]["links"]),
        "{{a11y_readable}}": esc(t["a11y"]["readable"]),
        "{{a11y_reset}}": esc(t["a11y"]["reset"]),
        "{{legal_accessibility}}": esc(t["legal"]["accessibilityLabel"]),
        "{{legal_privacy}}": esc(t["legal"]["privacyLabel"]),
        "{{legal_terms}}": esc(t["legal"]["termsLabel"]),
    }

    out = legal_template
    for k, v in replacements.items():
        out = out.replace(k, v)
    return out


def build_sitemap(site_url: str, default_lang: str) -> str:
    today = datetime.date.today().isoformat()
    urls = {lang: f"{site_url}{route_path(lang, default_lang)}" for lang in LANGUAGES}
    entries = []
    for lang in LANGUAGES:
        alternates = "\n".join(
            f'    <xhtml:link rel="alternate" hreflang="{alt}" href="{urls[alt]}" />'
            for alt in LANGUAGES
        )
        alternates += f'\n    <xhtml:link rel="alternate" hreflang="x-default" href="{urls[default_lang]}" />'
        entries.append(
            f"  <url>\n"
            f"    <loc>{urls[lang]}</loc>\n"
            f"    <lastmod>{today}</lastmod>\n"
            f"{alternates}\n"
            f"  </url>"
        )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n'
        '        xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
        + "\n".join(entries)
        + "\n</urlset>\n"
    )


def build_robots(site_url: str) -> str:
    return f"User-agent: *\nAllow: /\n\nSitemap: {site_url}/sitemap.xml\n"


def main() -> None:
    site = load_json(CONTENT_DIR / "site.json")
    all_langs = {lang: load_json(CONTENT_DIR / f"{lang}.json") for lang in LANGUAGES}
    template = (SRC_DIR / "template.html").read_text(encoding="utf-8")
    legal_template = (SRC_DIR / "legal-template.html").read_text(encoding="utf-8")

    site_url = os.environ.get("SITE_URL", site["siteUrl"]).rstrip("/")
    form_endpoint = os.environ.get("FORM_ENDPOINT", site["form"].get("appsScriptUrl", "")).strip()
    default_lang = site.get("defaultLang", "he")

    # Clean and recreate dist/
    if DIST_DIR.exists():
        shutil.rmtree(DIST_DIR)
    DIST_DIR.mkdir(parents=True)

    # Copy static assets
    shutil.copy2(SRC_DIR / "styles.css", DIST_DIR / "styles.css")
    shutil.copy2(SRC_DIR / "main.js", DIST_DIR / "main.js")
    if (SRC_DIR / "images").exists():
        shutil.copytree(SRC_DIR / "images", DIST_DIR / "images")

    # Render each language route + legal pages (accessibility, privacy, terms)
    for lang in LANGUAGES:
        rendered = render_page(template, site, all_langs, lang, site_url, form_endpoint)
        out_dir = DIST_DIR if lang == default_lang else DIST_DIR / lang
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "index.html").write_text(rendered, encoding="utf-8")
        for page_key in ("accessibility", "privacy", "terms"):
            legal_html = render_legal_page(legal_template, site, all_langs[lang], page_key, site_url)
            legal_dir = out_dir / page_key
            legal_dir.mkdir(parents=True, exist_ok=True)
            (legal_dir / "index.html").write_text(legal_html, encoding="utf-8")

    # Write SEO files
    (DIST_DIR / "sitemap.xml").write_text(build_sitemap(site_url, default_lang), encoding="utf-8")
    (DIST_DIR / "robots.txt").write_text(build_robots(site_url), encoding="utf-8")

    print(f"Built trilingual static site -> {DIST_DIR}")
    print(f"  - {DIST_DIR / 'index.html'} (he - default)")
    print(f"  - {DIST_DIR / 'en' / 'index.html'} (en)")
    print(f"  - {DIST_DIR / 'ru' / 'index.html'} (ru)")
    print(f"  - {DIST_DIR / 'sitemap.xml'} & robots.txt (SITE_URL={site_url})")


if __name__ == "__main__":
    main()
