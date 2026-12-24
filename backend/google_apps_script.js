/**
 * Google Apps Script HTTPS Email Relay for AISSMS Seminar Hall Booking System.
 *
 * Uses GmailApp.sendEmail() over HTTPS (port 443) so free cloud hosts that block
 * outbound SMTP ports (25/465/587) can send real emails directly through Gmail
 * with better inbox placement than the legacy MailApp mailer.
 *
 * Setup:
 * 1. Sign in to https://script.google.com using hallbookingaissms@gmail.com
 * 2. Open your relay project (or click "New project") and paste this entire file.
 * 3. Replace SECRET below with a strong random secret (matching APPS_SCRIPT_SECRET on Render).
 *    Tip: Generate one with: python -c "import secrets; print(secrets.token_urlsafe(32))"
 * 4. Click "Deploy" -> "Manage deployments" -> Edit (pencil) -> Version: "New version" -> "Deploy"
 *    (or "New deployment" for first-time setup with Type: "Web app", Execute as: "Me", Access: "Anyone").
 * 5. Approve the Gmail permission prompt when asked (required when switching from MailApp to GmailApp).
 * 6. Keep the Web app URL (https://script.google.com/macros/s/.../exec) in Render's APPS_SCRIPT_URL.
 */

const SECRET = "REPLACE_WITH_YOUR_APPS_SCRIPT_SECRET";

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doGet() {
  return jsonResponse({ ok: true, service: "AISSMS Hall Booking Email Relay", mailer: "gmail" });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: "Empty request body" });
    }

    const data = JSON.parse(e.postData.contents);
    if (!SECRET || SECRET.indexOf("REPLACE_WITH_") === 0) {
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
      name: fromName,
    };
    if (htmlBody) {
      options.htmlBody = htmlBody;
    }

    // Omit redundant Reply-To when it matches the active sender Gmail address
    if (replyTo) {
      try {
        const senderEmail = String(Session.getActiveUser().getEmail() || "").trim().toLowerCase();
        if (!senderEmail || replyTo.toLowerCase() !== senderEmail) {
          options.replyTo = replyTo;
        }
      } catch (_err) {
        options.replyTo = replyTo;
      }
    }

    GmailApp.sendEmail(to, subject, textBody || subject, options);
    return jsonResponse({ ok: true, id: Utilities.getUuid() });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
