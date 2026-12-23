/**
 * Google Apps Script HTTPS Email Relay for AISSMS Seminar Hall Booking System.
 *
 * Allows free cloud hosts that block outbound SMTP ports (25/465/587) to send
 * real transactional emails directly from your Gmail account over HTTPS (port 443).
 *
 * Setup:
 * 1. Sign in to https://script.google.com using hallbookingaissms@gmail.com
 * 2. Click "New project", delete the starter code, and paste this entire file.
 * 3. Replace SECRET below with a strong random secret (matching APPS_SCRIPT_SECRET on Render).
 *    Tip: Generate one with: python -c "import secrets; print(secrets.token_urlsafe(32))"
 * 4. Click "Deploy" -> "New deployment":
 *    - Select type: "Web app"
 *    - Execute as: "Me"
 *    - Who has access: "Anyone"
 * 5. Click "Deploy", approve the Gmail permission prompt, and copy the Web app URL
 *    (https://script.google.com/macros/s/.../exec) into Render's APPS_SCRIPT_URL env var.
 */

const SECRET = "REPLACE_WITH_YOUR_APPS_SCRIPT_SECRET";

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doGet() {
  return jsonResponse({ ok: true, service: "AISSMS Hall Booking Email Relay" });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: "Empty request body" });
    }

    const data = JSON.parse(e.postData.contents);
    if (!SECRET || SECRET === "REPLACE_WITH_YOUR_APPS_SCRIPT_SECRET") {
      return jsonResponse({ ok: false, error: "Relay secret is not configured" });
    }

    if (data.secret !== SECRET) {
      return jsonResponse({ ok: false, error: "Invalid secret" });
    }

    const to = String(data.to || "").trim();
    const subject = String(data.subject || "").trim();
    const htmlBody = String(data.html || "");
    const textBody = String(data.text || "");
    const fromName = String(data.from_name || "AISSMS Hall Booking").trim();
    const replyTo = String(data.reply_to || "").trim();

    if (!to || !subject) {
      return jsonResponse({ ok: false, error: "Missing 'to' or 'subject'" });
    }

    const options = {
      to: to,
      subject: subject,
      body: textBody || subject,
      htmlBody: htmlBody || undefined,
      name: fromName,
    };
    if (replyTo) {
      options.replyTo = replyTo;
    }

    MailApp.sendEmail(options);
    return jsonResponse({ ok: true, id: Utilities.getUuid() });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
