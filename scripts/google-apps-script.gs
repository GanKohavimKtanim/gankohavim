/**
 * Google Apps Script: kindergarten lead form -> Google Sheet + email alert.
 *
 * Setup (step-by-step in Hebrew: docs/google-sheets-setup.md):
 * 1. Create a Google Sheet, then Extensions -> Apps Script, paste this file.
 * 2. Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 * 3. Put the /exec URL in content/site.json -> form.appsScriptUrl and rebuild.
 *
 * When updating this code later, use Deploy -> Manage deployments -> Edit ->
 * Version: New version, so the /exec URL stays the same.
 */

const SHEET_NAME = "לידים";
// Comma-separated. Empty = send alerts to the Google account that deployed the script.
const NOTIFY_EMAILS = "";
const KINDERGARTEN_NAME = "גן כוכבים קטנים";

// Keep in sync with START_DATE_CODES / CONTACT_PREF_CODES in build.py.
const START_DATE_LABELS = {
  now: "מיידי / בחודשים הקרובים",
  sep2027: "ספטמבר 2027 (2027-2028)",
  flexible: "גמיש / מתעניינים לעתיד",
};
const CONTACT_PREF_LABELS = { whatsapp: "וואטסאפ", phone: "שיחת טלפון" };
const LANGUAGE_LABELS = { he: "עברית", en: "אנגלית", ru: "רוסית" };

// Abuse guards for the public /exec URL (Apps Script cannot see visitor IPs).
const MAX_SUBMISSIONS_PER_10_MIN = 20;
const DUPLICATE_WINDOW_SECONDS = 600;
const MAX_FIELD_LENGTH = 1000;

const HEADERS = [
  "תאריך",
  "שם ההורה",
  "טלפון",
  "גיל הילד/ה",
  "מועד כניסה",
  "דרך יצירת קשר",
  "שפה",
  "הערות",
  "סטטוס",
];

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const data = JSON.parse(raw);

    // Honeypot (the browser already drops these; this catches direct POSTs).
    if (data.website && String(data.website).trim() !== "") {
      return jsonResponse_({ ok: true });
    }

    const phoneDigits = String(data.phone || "").replace(/\D/g, "");
    if (!String(data.parentName || "").trim() || phoneDigits.length < 9) {
      return jsonResponse_({ ok: false, error: "missing fields" });
    }

    const cache = CacheService.getScriptCache();

    // Same phone again within 10 minutes (double click, resubmit): already saved.
    const dupKey = "phone:" + phoneDigits;
    if (cache.get(dupKey)) {
      return jsonResponse_({ ok: true });
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const count = Number(cache.get("count") || 0);
      if (count >= MAX_SUBMISSIONS_PER_10_MIN) {
        // The site falls back to WhatsApp, so a real parent can still reach us.
        return jsonResponse_({ ok: false, error: "rate limited" });
      }
      cache.put("count", String(count + 1), 600);

      const lead = {
        parentName: cell_(data.parentName),
        // Leading apostrophe stores it as text, so "050..." keeps its 0.
        phone: "'" + cell_(data.phone).replace(/^'/, ""),
        childAge: cell_(data.childAge),
        startDate: cell_(START_DATE_LABELS[data.startDate] || data.startDate),
        contactPref: cell_(CONTACT_PREF_LABELS[data.contactPref] || data.contactPref),
        language: cell_(LANGUAGE_LABELS[data.language] || data.language),
        notes: cell_(data.notes),
      };

      getOrCreateSheet_().appendRow([
        new Date(),
        lead.parentName,
        lead.phone,
        lead.childAge,
        lead.startDate,
        lead.contactPref,
        lead.language,
        lead.notes,
        "חדש",
      ]);
      cache.put(dupKey, "1", DUPLICATE_WINDOW_SECONDS);
    } finally {
      lock.releaseLock();
    }

    // The lead is saved; an email problem must not make the parent resubmit.
    try {
      sendEmailAlert_(data);
    } catch (mailErr) {
      console.error("Lead saved, but the alert email failed: " + mailErr);
    }

    return jsonResponse_({ ok: true });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

/** Plain-text, length-limited cell value that Sheets will never run as a formula. */
function cell_(value) {
  let s = String(value == null ? "" : value).trim().slice(0, MAX_FIELD_LENGTH);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function getOrCreateSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.setRightToLeft(true);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function sendEmailAlert_(data) {
  const to = NOTIFY_EMAILS || Session.getEffectiveUser().getEmail();
  if (!to) return;

  const cleanPhone = String(data.phone || "").replace(/[^\d+]/g, "");
  const waPhone = cleanPhone.startsWith("0")
    ? "972" + cleanPhone.slice(1)
    : cleanPhone.replace(/^\+/, "");

  const subject = `[${KINDERGARTEN_NAME}] פנייה חדשה מהאתר: ${data.parentName || "ללא שם"}`;
  const body = [
    "פנייה חדשה מאתר הגן:",
    "",
    `שם ההורה: ${data.parentName || "-"}`,
    `טלפון: ${data.phone || "-"}`,
    `גיל הילד/ה: ${data.childAge || "-"}`,
    `מועד כניסה: ${START_DATE_LABELS[data.startDate] || data.startDate || "-"}`,
    `דרך יצירת קשר מועדפת: ${CONTACT_PREF_LABELS[data.contactPref] || data.contactPref || "-"}`,
    `שפת האתר: ${LANGUAGE_LABELS[data.language] || data.language || "-"}`,
    `הערות: ${data.notes || "-"}`,
    "",
    waPhone ? `לוואטסאפ ישיר: https://wa.me/${waPhone}` : "",
    "",
    "הפנייה נשמרה גם בגיליון הלידים.",
  ].join("\n");

  MailApp.sendEmail({ to: to, subject: subject, body: body });
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
