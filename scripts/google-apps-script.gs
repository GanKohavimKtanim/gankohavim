/**
 * Google Apps Script — Kindergarten Lead Form -> Google Sheets + Email Alert
 *
 * Setup:
 * 1. Create a Google Sheet named "Kindergarten Leads".
 * 2. Open Extensions -> Apps Script, paste this entire file, and set NOTIFY_EMAILS.
 * 3. Click Deploy -> New deployment -> Web app:
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 4. Copy the Web App URL into content/site.json -> form.appsScriptUrl (and set demoMode: false).
 */

const SHEET_NAME = "Leads";
const NOTIFY_EMAILS = "mom-kindergarten@example.com"; // Comma-separated if multiple recipients
const KINDERGARTEN_NAME = "Kindergarten Website";

const HEADERS = [
  "Timestamp",
  "Parent Name",
  "Phone",
  "Child Age",
  "Desired Start",
  "Contact Pref",
  "Language",
  "Notes",
  "Status",
];

function getOrCreateSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    const data = JSON.parse(raw);

    // Basic spam guard
    if (data.website && String(data.website).trim() !== "") {
      return jsonResponse_({ ok: true });
    }

    const sheet = getOrCreateSheet_();
    const now = new Date();
    const row = [
      now,
      (data.parentName || "").trim(),
      (data.phone || "").trim(),
      (data.childAge || "").trim(),
      (data.startDate || "").trim(),
      (data.contactPref || "").trim(),
      (data.language || "he").trim(),
      (data.notes || "").trim(),
      "New",
    ];

    sheet.appendRow(row);
    sendEmailAlert_(data);

    return jsonResponse_({ ok: true });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function sendEmailAlert_(data) {
  if (!NOTIFY_EMAILS || NOTIFY_EMAILS.includes("example.com")) return;

  const cleanPhone = String(data.phone || "").replace(/[^\d+]/g, "");
  const waPhone = cleanPhone.startsWith("0")
    ? "972" + cleanPhone.slice(1)
    : cleanPhone.replace(/^\+/, "");

  const subject = `[${KINDERGARTEN_NAME}] New parent inquiry: ${data.parentName || "Unknown"}`;
  const body = [
    "New inquiry from the kindergarten landing page:",
    "",
    `Parent Name: ${data.parentName || "-"}`,
    `Phone: ${data.phone || "-"}`,
    `Child's Age: ${data.childAge || "-"}`,
    `Desired Start: ${data.startDate || "-"}`,
    `Preferred Contact: ${data.contactPref || "-"}`,
    `Language: ${data.language || "-"}`,
    `Notes: ${data.notes || "-"}`,
    "",
    waPhone ? `Quick WhatsApp: https://wa.me/${waPhone}` : "",
    "",
    "This lead has also been saved to your Google Sheet.",
  ].join("\n");

  MailApp.sendEmail({
    to: NOTIFY_EMAILS,
    subject: subject,
    body: body,
  });
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
