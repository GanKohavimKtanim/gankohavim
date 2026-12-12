# Connecting the Signup Form to Google Sheets (5-Minute Setup)

1. **Create the Google Sheet**
   - Go to [sheets.google.com](https://sheets.google.com) and create a new spreadsheet named **Kindergarten Leads**.
2. **Add the Apps Script**
   - In the spreadsheet menu, click **Extensions → Apps Script**.
   - Delete any default code and paste the full contents of [`scripts/google-apps-script.gs`](../scripts/google-apps-script.gs).
   - Update `NOTIFY_EMAILS` (your mom's email, or `"mom@...,you@..."`) and `KINDERGARTEN_NAME`.
   - Click **Save** (💾).
3. **Deploy as a Web App**
   - Click **Deploy → New deployment**.
   - Click the gear icon next to *Select type* and choose **Web app**.
   - Set:
     - **Execute as:** `Me`
     - **Who has access:** `Anyone`
   - Click **Deploy** and approve permissions when prompted.
   - Copy the **Web app URL** (looks like `https://script.google.com/macros/s/.../exec`).
4. **Connect to the Website**
   - Open [`content/site.json`](../content/site.json).
   - Paste the URL into `"form.appsScriptUrl"` and set `"demoMode": false`.
   - Run `python3 build.py` to rebuild `dist/`.
5. **Optional CRM Upgrade in Google Sheets**
   - Select Column **I** (`Status`), go to **Data → Data validation**, and add a dropdown with:
     - `New` (Blue), `Contacted` (Yellow), `Visit Scheduled` (Orange), `Enrolled` (Green), `Not Relevant` (Gray).
