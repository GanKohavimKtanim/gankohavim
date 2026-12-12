# Google Business Profile (GBP) & Parent Reviews Guide

Creating and optimizing a **Google Business Profile** puts the kindergarten on **Google Maps** and dramatically boosts the landing page's ranking when parents search the kindergarten name.

## 1. Create & Verify the Profile
1. Go to [business.google.com](https://business.google.com) signed into the kindergarten owner's Google account (preferably a dedicated kindergarten Google account with 2-Step Verification).
2. **Business Name:** Use the exact official name of the kindergarten (avoid extra keywords in the title).
3. **Primary Category:** `Kindergarten` (you can add `Preschool` or `Day care center` as secondary categories).
4. **Location:** Enter the exact street address and drag the map pin right onto the entrance gate/door.
5. **Contact & Website:** Enter the exact phone number, opening hours, and the live website URL (matching `content/site.json` character-for-character for SEO).
6. **Verification:** Complete Google's verification (usually a short video showing the street sign, entrance, and unlocking the door).

## 2. Connect Google Maps Back to the Landing Page
Once the profile is live:
1. Search the kindergarten on Google Maps → click **Share → Embed a map** → copy the `src` URL into `content/site.json` → `contact.googleMapsEmbedUrl`.
2. Copy the Google Maps share link into `contact.googleMapsProfileUrl`.
3. In the GBP dashboard, click **Ask for reviews** → copy the short review link into `contact.googleReviewUrl`.
4. Rebuild with `python3 build.py`.

## 3. Photo Checklist for Google Business Profile
Upload 10–15 bright, real photos:
- Exterior entrance & street view (helps parents find it easily)
- Main playroom, reading corner, art corner
- Outdoor yard / play area
- Logo & cover photo
- *(Always get parent consent before uploading photos showing children's faces.)*

## 4. Trilingual WhatsApp Templates to Request Parent Reviews

Send this to 5–10 happy current or recent parents once your Google Review link is ready:

### Hebrew
> היי [שם ההורה] 💛
> פתחנו עכשיו עמוד רשמי לגן בגוגל כדי שהורים חדשים יוכלו למצוא אותנו בקלות.
> נשמח ממש אם תוכלו להקדיש דקה ולכתוב כמה מילים על החוויה שלכם בגן — זה עוזר לנו המון!
> [הדביקו כאן את קישור ה-Google Review]
> תודה ענקית! 🌷

### English
> Hi [Parent Name] 💛
> We just launched an official Google page for the kindergarten so new families can find us easily.
> If you have a minute, we'd be so grateful if you could share a short review about your experience with us — it helps us a ton!
> [Paste Google Review link here]
> Thank you so much! 🌷

### Russian
> Привет, [Имя родителя] 💛
> Мы открыли официальную страницу нашего садика в Google, чтобы новым семьям было проще нас находить.
> Если у вас найдётся минутка, будем очень благодарны за короткий отзыв о нашем садике — это нам очень поможет!
> [Вставьте ссылку на Google Review]
> Огромное спасибо! 🌷
