/**
 * @OnlyCurrentDoc
 *
 * Google Apps Script: kindergarten lead form -> Google Sheet + email alert.
 *
 * Setup (step-by-step in Hebrew: docs/google-sheets-setup.md):
 * 1. Create a Google Sheet, then Extensions -> Apps Script, paste this file.
 * 2. Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 * 3. Put the /exec URL in content/site.json -> form.appsScriptUrl and rebuild.
 *
 * When updating this code later, use Deploy -> Manage deployments -> Edit ->
 * Version: New version, so the /exec URL stays the same.
 *
 * @OnlyCurrentDoc (above) limits the script to the Sheet it is bound to, so the
 * owner grants access to this one spreadsheet, not to all of their Drive.
 *
 * The website treats any reply other than {ok:true} (and any timeout) as a
 * failure and shows the parent a prefilled WhatsApp button instead. So every
 * limit below fails over to WhatsApp: a flood can fill the limits, but a real
 * parent can always still reach the kindergarten.
 */

const SHEET_NAME = "לידים";
// Comma-separated. Empty = send alerts to the Google account that deployed the script.
const NOTIFY_EMAILS = "";
const KINDERGARTEN_NAME = "גן כוכבים קטנים";
const TIME_ZONE = "Asia/Jerusalem";

// Keep in sync with START_DATE_CODES / CONTACT_PREF_CODES in build.py.
// Only these codes are accepted; any other non-empty value is stored as OTHER_LABEL.
const START_DATE_LABELS = {
  now: "מיידי / בחודשים הקרובים",
  sep2027: "ספטמבר 2027 (2027-2028)",
  flexible: "גמיש / מתעניינים לעתיד",
};
const CONTACT_PREF_LABELS = { whatsapp: "וואטסאפ", phone: "שיחת טלפון" };
const LANGUAGE_LABELS = { he: "עברית", en: "אנגלית", ru: "רוסית" };
const OTHER_LABEL = "אחר";

// Abuse guards for the public /exec URL (Apps Script cannot see visitor IPs).
// Per phone: stops one number being used to flood the Sheet. The window is
// 6 hours because that is the longest time CacheService keeps a value.
const MAX_PER_PHONE_PER_6_HOURS = 5;
// Global: far above any real day of inquiries, so these only trip during a
// flood (and then the site falls back to WhatsApp, see above).
const MAX_SUBMISSIONS_PER_HOUR = 60;
const MAX_SUBMISSIONS_PER_DAY = 300;
// An identical submission again within 10 minutes (double click, resubmit) is
// treated as already saved. It must match the whole form, not just the phone,
// so nobody can "pre-submit" a parent's number and make their real one vanish.
const DUPLICATE_WINDOW_SECONDS = 600;

// MailApp allows about 100 recipients a day on a consumer Gmail account (more
// on Workspace). Alert emails stop at this cap; leads are still saved, and one
// "cap reached" notice is sent per day. Each address in NOTIFY_EMAILS counts.
const MAX_ALERT_EMAILS_PER_DAY = 80;

const MAX_FIELD_LENGTH = 1000;
const MAX_NAME_LENGTH = 100;
const MAX_AGE_LENGTH = 50;
const MAX_SUBJECT_NAME_LENGTH = 40;
const MAX_POLICY_VERSION_LENGTH = 40;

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
  // Added later; older sheets get these two headers automatically.
  "הסכמה למדיניות הפרטיות",
  "גרסת מדיניות",
];

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    let data;
    try {
      data = JSON.parse(raw);
    } catch (parseErr) {
      return jsonResponse_({ ok: false, error: "invalid" });
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return jsonResponse_({ ok: false, error: "invalid" });
    }

    // Honeypot (the browser already drops these; this catches direct POSTs).
    if (data.website && String(data.website).trim() !== "") {
      return jsonResponse_({ ok: true });
    }

    const lead = buildLead_(data);
    if (!lead) {
      return jsonResponse_({ ok: false, error: "invalid" });
    }

    const cache = CacheService.getScriptCache();
    const now = Date.now();
    const dupKey = "dup:" + fingerprint_(lead);
    const phoneKey = "pp:" + lead.phoneDigits + ":" + Math.floor(now / 21600000);
    const hourKey = "gh:" + Math.floor(now / 3600000);

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) {
      console.error("Script lock not acquired within 10 s");
      return jsonResponse_({ ok: false, error: "busy" });
    }
    let mailPlan;
    try {
      // Identical form again within 10 minutes: it is already saved.
      if (cache.get(dupKey)) {
        return jsonResponse_({ ok: true });
      }

      const phoneCount = Number(cache.get(phoneKey) || 0);
      const hourCount = Number(cache.get(hourKey) || 0);
      const day = dayState_();
      if (
        phoneCount >= MAX_PER_PHONE_PER_6_HOURS ||
        hourCount >= MAX_SUBMISSIONS_PER_HOUR ||
        day.leads >= MAX_SUBMISSIONS_PER_DAY
      ) {
        // The site falls back to WhatsApp, so a real parent can still reach us.
        console.error(
          "Rate limited: phone=" + phoneCount + " hour=" + hourCount + " day=" + day.leads
        );
        return jsonResponse_({ ok: false, error: "rate_limited" });
      }

      getOrCreateSheet_().appendRow([
        new Date(),
        lead.parentName,
        // Leading apostrophe stores it as text, so "050..." keeps its 0.
        // phone_() leaves only digits and an optional leading "+", so the
        // value is a plain number even in an exported CSV.
        "'" + lead.phone,
        lead.childAge,
        lead.startDate,
        lead.contactPref,
        lead.language,
        lead.notes,
        "חדש",
        lead.consent,
        lead.policyVersion,
      ]);

      cache.put(dupKey, "1", DUPLICATE_WINDOW_SECONDS);
      cache.put(phoneKey, String(phoneCount + 1), 21600);
      cache.put(hourKey, String(hourCount + 1), 3600);
      day.leads += 1;
      mailPlan = planMail_(day);
      saveDayState_(day);
    } finally {
      lock.releaseLock();
    }

    // The lead is saved; an email problem must not make the parent resubmit.
    try {
      if (mailPlan.action === "lead") sendEmailAlert_(mailPlan.to, lead);
      else if (mailPlan.action === "notice") sendCapNotice_(mailPlan.to);
    } catch (mailErr) {
      console.error("Lead saved, but the alert email failed: " + mailErr);
    }

    return jsonResponse_({ ok: true });
  } catch (err) {
    // Details stay in the Apps Script log (Executions); callers get a generic code.
    console.error("doPost failed: " + (err && err.stack ? err.stack : err));
    return jsonResponse_({ ok: false, error: "error" });
  }
}

/**
 * Validates and sanitizes the request. Returns null if a required field is
 * missing. Every value used in the Sheet or in the email comes from here.
 */
function buildLead_(data) {
  const parentName = cell_(data.parentName, MAX_NAME_LENGTH, false);
  const phone = phone_(data.phone);
  const phoneDigits = phone.replace(/\D/g, "");
  if (!parentName || phoneDigits.length < 9 || phoneDigits.length > 15) return null;

  const policyVersion = clean_(data.policyVersion, MAX_POLICY_VERSION_LENGTH, false);
  let policy = "";
  if (/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(policyVersion)) policy = policyVersion;
  else if (policyVersion) policy = OTHER_LABEL;

  return {
    parentName: parentName,
    phone: phone,
    phoneDigits: phoneDigits,
    childAge: cell_(data.childAge, MAX_AGE_LENGTH, false),
    startDate: label_(START_DATE_LABELS, data.startDate),
    contactPref: label_(CONTACT_PREF_LABELS, data.contactPref),
    language: label_(LANGUAGE_LABELS, data.language),
    notes: cell_(data.notes, MAX_FIELD_LENGTH, true),
    // Only a real JSON true counts as consent ("true", 1 or "yes" do not).
    consent: data.consent === true,
    // Expected to look like "2026-12-12" or "v2"; anything else is not stored as sent.
    policyVersion: policy,
  };
}

/** Hebrew label for a known code, "" if empty, OTHER_LABEL for anything else. */
function label_(labels, code) {
  const s = clean_(code, 40, false);
  if (!s) return "";
  return Object.prototype.hasOwnProperty.call(labels, s) ? labels[s] : OTHER_LABEL;
}

/** Phone as "+digits" or "digits" only, so it can never be read as a formula. */
function phone_(value) {
  const s = clean_(value, 40, false);
  const digits = s.replace(/\D/g, "").slice(0, 20);
  return (s.charAt(0) === "+" ? "+" : "") + digits;
}

/**
 * Plain text: drops control and bidi-control characters (they could fake
 * line breaks or reorder text in the email), keeps line breaks only in
 * multi-line fields, then trims and limits the length.
 */
function clean_(value, maxLength, multiline) {
  if (value == null || typeof value === "object") return "";
  let s = String(value)
    .replace(/\r\n?|[\u2028\u2029]/g, "\n")
    // C0/C1 controls except \n, ALM/LRM/RLM, bidi embeddings, overrides and isolates.
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "");
  s = multiline ? s.replace(/[ \t]*\n[ \t]*/g, "\n").replace(/\n{3,}/g, "\n\n") : s.replace(/\s+/g, " ");
  return s.trim().slice(0, maxLength || MAX_FIELD_LENGTH).trim();
}

/**
 * Sanitized cell value that Sheets, Excel and LibreOffice will never run as a
 * formula, both in the Sheet and after File -> Download -> CSV/XLSX.
 *
 * Why not a leading apostrophe: in Sheets "'" is only a display prefix. It is
 * not part of the stored value, so it disappears on export, and a cell like
 * "=HYPERLINK(...)" would become a live formula when the CSV is opened.
 * Instead, a value that starts with a formula trigger (= + - @ or their
 * full-width forms; tab, CR and other controls are already removed by
 * clean_()) gets a visible right single quote (U+2019) in front. That
 * character is real text, survives every export, and no spreadsheet treats
 * it as a formula or trims it like whitespace.
 */
function cell_(value, maxLength, multiline) {
  const s = clean_(value, maxLength, multiline);
  return /^[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/.test(s) ? "\u2019" + s : s;
}

/** Short hash of the whole sanitized form, for duplicate detection. */
function fingerprint_(lead) {
  const text = [
    lead.phoneDigits,
    lead.parentName,
    lead.childAge,
    lead.startDate,
    lead.contactPref,
    lead.notes,
  ].join("\u0001");
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    text,
    Utilities.Charset.UTF_8
  );
  return Utilities.base64EncodeWebSafe(bytes).slice(0, 32);
}

/**
 * Per-day counters in Script Properties (CacheService can drop values early,
 * so it is not used for the daily caps). One key, reset when the date changes.
 * Call only while holding the script lock.
 */
function dayState_() {
  const today = Utilities.formatDate(new Date(), TIME_ZONE, "yyyy-MM-dd");
  let state = null;
  try {
    state = JSON.parse(PropertiesService.getScriptProperties().getProperty("day") || "null");
  } catch (err) {
    state = null;
  }
  if (!state || state.day !== today) {
    state = { day: today, leads: 0, mails: 0, noticed: false };
  }
  return state;
}

function saveDayState_(state) {
  PropertiesService.getScriptProperties().setProperty("day", JSON.stringify(state));
}

/**
 * Decides whether this lead gets an alert email, the single daily "cap
 * reached" notice, or nothing, and reserves the quota (call under the lock).
 */
function planMail_(day) {
  const to = String(NOTIFY_EMAILS || Session.getEffectiveUser().getEmail() || "")
    .split(",")
    .map(function (s) {
      return s.trim();
    })
    .filter(Boolean)
    .join(",");
  if (!to) return { action: "none" };
  const recipients = to.split(",").length;

  let remaining = Infinity;
  try {
    remaining = MailApp.getRemainingDailyQuota();
  } catch (err) {
    console.error("Could not read the mail quota: " + err);
  }

  // Each alert leaves enough quota for the notice that may follow it.
  if (day.mails + recipients <= MAX_ALERT_EMAILS_PER_DAY && remaining >= 2 * recipients) {
    day.mails += recipients;
    return { action: "lead", to: to };
  }
  if (!day.noticed && remaining >= recipients) {
    day.noticed = true;
    return { action: "notice", to: to };
  }
  return { action: "none" };
}

function sendEmailAlert_(to, lead) {
  // WhatsApp link from the digits only; local "05..." numbers become 972...
  const waPhone =
    lead.phoneDigits.charAt(0) === "0" ? "972" + lead.phoneDigits.slice(1) : lead.phoneDigits;

  let shortName = lead.parentName;
  if (shortName.length > MAX_SUBJECT_NAME_LENGTH) {
    shortName = shortName.slice(0, MAX_SUBJECT_NAME_LENGTH - 1) + "…";
  }
  const subject = `[${KINDERGARTEN_NAME}] פנייה חדשה מהאתר: ${shortName || "ללא שם"}`;
  const policy = lead.policyVersion ? ` (גרסה ${lead.policyVersion})` : "";
  const body = [
    "פנייה חדשה מאתר הגן:",
    "",
    `שם ההורה: ${lead.parentName || "-"}`,
    `טלפון: ${lead.phone || "-"}`,
    `גיל הילד/ה: ${lead.childAge || "-"}`,
    `מועד כניסה: ${lead.startDate || "-"}`,
    `דרך יצירת קשר מועדפת: ${lead.contactPref || "-"}`,
    `שפת האתר: ${lead.language || "-"}`,
    `הערות: ${lead.notes || "-"}`,
    `הסכמה למדיניות הפרטיות: ${lead.consent ? "כן" : "לא"}${policy}`,
    "",
    waPhone ? `לוואטסאפ ישיר: https://wa.me/${waPhone}` : "",
    "",
    "הפנייה נשמרה גם בגיליון הלידים.",
  ].join("\n");

  MailApp.sendEmail({ to: to, subject: subject, body: body });
}

function sendCapNotice_(to) {
  MailApp.sendEmail({
    to: to,
    subject: `[${KINDERGARTEN_NAME}] הגעתם למכסת מיילי ההתראה להיום`,
    body: [
      "היום הגיעו מהאתר יותר פניות ממספר מיילי ההתראה שאפשר לשלוח ביום.",
      "",
      "הפניות הבאות ממשיכות להישמר בגיליון הלידים, אבל עד מחר לא יישלח עליהן מייל.",
      "כדאי לפתוח את הגיליון ולבדוק את הפניות החדשות.",
      "",
      "אם רוב הפניות נראות לא אמיתיות (ספאם), אפשר למחוק אותן מהגיליון.",
    ].join("\n"),
  });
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
  } else if (sheet.getLastColumn() < HEADERS.length) {
    // A sheet made by an older version of this script: add the new headers.
    const first = sheet.getLastColumn() + 1;
    sheet
      .getRange(1, first, 1, HEADERS.length - first + 1)
      .setValues([HEADERS.slice(first - 1)])
      .setFontWeight("bold");
  }
  return sheet;
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
