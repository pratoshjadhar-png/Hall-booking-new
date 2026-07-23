import os
import smtplib
import asyncio
import logging
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from datetime import datetime

logger = logging.getLogger(__name__)

# SMTP config — read from environment
SMTP_HOST = os.environ.get("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.environ.get("SMTP_PORT", 587))
SMTP_USER = os.environ.get("SMTP_USER", "")
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")
SMTP_FROM_NAME = os.environ.get("SMTP_FROM_NAME", "AISSMS Hall Booking")


def _build_confirmation_html(booking: dict) -> str:
    """Build a nicely formatted HTML email body for booking confirmation."""
    booking_ref = booking.get("booking_ref_id", "N/A")
    hall_name   = booking.get("hall_name", "N/A")
    date        = booking.get("date", "N/A")
    time_from   = booking.get("time_from", "N/A")
    time_to     = booking.get("time_to", "N/A")
    purpose     = booking.get("purpose", "N/A")
    department  = booking.get("department", "N/A")
    faculty     = booking.get("faculty_name", "N/A")
    mobile      = booking.get("mobile", "N/A")
    created_at  = booking.get("created_at", "")

    # Format timestamp nicely
    try:
        dt = datetime.fromisoformat(created_at)
        created_str = dt.strftime("%d %B %Y, %I:%M %p UTC")
    except Exception:
        created_str = created_at

    return f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Booking Confirmation</title>
</head>
<body style="margin:0;padding:0;background:#f4f6f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f9;padding:30px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0"
               style="background:#ffffff;border-radius:10px;overflow:hidden;
                      box-shadow:0 4px 20px rgba(0,0,0,0.08);">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#991B1B,#b91c1c);
                       padding:32px 40px;text-align:center;">
              <h1 style="margin:0;color:#ffffff;font-size:24px;font-weight:700;
                         letter-spacing:0.5px;">
                🎓 AISSMS College of Engineering
              </h1>
              <p style="margin:8px 0 0;color:#fca5a5;font-size:14px;">
                Seminar Hall Booking System
              </p>
            </td>
          </tr>

          <!-- Booking Confirmed Banner -->
          <tr>
            <td style="background:#fef2f2;padding:20px 40px;text-align:center;
                       border-bottom:2px solid #fecaca;">
              <p style="margin:0;font-size:16px;color:#991B1B;font-weight:600;">
                ✅ Booking Request Received!
              </p>
              <p style="margin:6px 0 0;font-size:13px;color:#6b7280;">
                Your request is pending admin approval.
              </p>
            </td>
          </tr>

          <!-- Reference Code Spotlight -->
          <tr>
            <td style="padding:30px 40px;text-align:center;">
              <p style="margin:0 0 6px;font-size:13px;color:#6b7280;text-transform:uppercase;
                        letter-spacing:1px;font-weight:600;">
                Your Booking Reference Code
              </p>
              <div style="display:inline-block;background:#991B1B;color:#ffffff;
                          font-size:42px;font-weight:800;border-radius:12px;
                          padding:14px 40px;letter-spacing:6px;margin:8px 0;">
                {booking_ref}
              </div>
              <p style="margin:10px 0 0;font-size:12px;color:#9ca3af;">
                Use this code to check your booking status on our portal.
              </p>
            </td>
          </tr>

          <!-- Booking Details Table -->
          <tr>
            <td style="padding:0 40px 30px;">
              <table width="100%" cellpadding="0" cellspacing="0"
                     style="border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
                <tr style="background:#f9fafb;">
                  <td colspan="2" style="padding:12px 18px;font-weight:700;font-size:14px;
                                         color:#374151;border-bottom:1px solid #e5e7eb;">
                    📋 Booking Details
                  </td>
                </tr>
                {_detail_row("Hall", hall_name)}
                {_detail_row("Date", date)}
                {_detail_row("Time", f"{time_from} – {time_to}")}
                {_detail_row("Purpose", purpose)}
                {_detail_row("Department", department)}
                {_detail_row("Faculty / Organiser", faculty)}
                {_detail_row("Mobile", mobile)}
                {_detail_row("Submitted On", created_str)}
                {_detail_row("Status", "⏳ Pending Approval")}
              </table>
            </td>
          </tr>

          <!-- Note -->
          <tr>
            <td style="padding:0 40px 30px;">
              <div style="background:#fffbeb;border-left:4px solid #f59e0b;
                          border-radius:4px;padding:14px 18px;">
                <p style="margin:0;font-size:13px;color:#92400e;line-height:1.6;">
                  <strong>Note:</strong> Your booking is currently
                  <strong>pending approval</strong> by the admin.
                  You will be notified once a decision is made.
                  Please save your reference code <strong>{booking_ref}</strong>
                  to track your booking.
                </p>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#f9fafb;padding:20px 40px;text-align:center;
                       border-top:1px solid #e5e7eb;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">
                AISSMS College of Engineering, Pune — Seminar Hall Booking Portal<br/>
                This is an automated email. Please do not reply.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""


def _detail_row(label: str, value: str) -> str:
    return f"""
    <tr style="border-bottom:1px solid #e5e7eb;">
      <td style="padding:10px 18px;font-size:13px;color:#6b7280;
                 font-weight:600;width:40%;background:#f9fafb;">
        {label}
      </td>
      <td style="padding:10px 18px;font-size:13px;color:#111827;">
        {value}
      </td>
    </tr>"""


def _send_email_sync(to_email: str, booking: dict):
    """Blocking SMTP send — called in a thread pool."""
    if not SMTP_USER or not SMTP_PASSWORD:
        logger.warning("SMTP credentials not configured — skipping confirmation email.")
        return

    msg = MIMEMultipart("alternative")
    msg["Subject"] = (
        f"[AISSMS] Booking Confirmation — Ref #{booking.get('booking_ref_id', 'N/A')} "
        f"| {booking.get('hall_name', '')} on {booking.get('date', '')}"
    )
    msg["From"]    = f"{SMTP_FROM_NAME} <{SMTP_USER}>"
    msg["To"]      = to_email

    # Plain-text fallback
    plain = (
        f"Dear {booking.get('faculty_name', 'Applicant')},\n\n"
        f"Your hall booking request has been received.\n\n"
        f"Booking Reference Code: {booking.get('booking_ref_id', 'N/A')}\n"
        f"Hall: {booking.get('hall_name', '')}\n"
        f"Date: {booking.get('date', '')}\n"
        f"Time: {booking.get('time_from', '')} - {booking.get('time_to', '')}\n"
        f"Status: Pending Approval\n\n"
        f"Please save your reference code to track your booking status.\n\n"
        f"— AISSMS Hall Booking System"
    )
    msg.attach(MIMEText(plain, "plain"))
    msg.attach(MIMEText(_build_confirmation_html(booking), "html"))

    try:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.sendmail(SMTP_USER, to_email, msg.as_string())
        logger.info(f"Booking confirmation email sent to {to_email}")
    except Exception as exc:
        logger.error(f"Failed to send booking confirmation email to {to_email}: {exc}")


async def send_booking_confirmation(booking: dict):
    """
    Async wrapper — runs the blocking SMTP operation in a thread pool
    so it never blocks FastAPI's event loop.
    """
    to_email = booking.get("email")
    if not to_email:
        logger.warning("No email address on booking — skipping confirmation email.")
        return

    loop = asyncio.get_event_loop()
    await loop.run_in_executor(None, _send_email_sync, to_email, booking)


def _build_status_html(booking: dict, status: str) -> str:
    """Build a styled HTML email for approval / rejection notification."""
    booking_ref = booking.get("booking_ref_id", "N/A")
    hall_name   = booking.get("hall_name", "N/A")
    date        = booking.get("date", "N/A")
    time_from   = booking.get("time_from", "N/A")
    time_to     = booking.get("time_to", "N/A")
    purpose     = booking.get("purpose", "N/A")
    department  = booking.get("department", "N/A")
    faculty     = booking.get("faculty_name", "N/A")

    is_approved = status == "approved"
    banner_bg   = "#f0fdf4" if is_approved else "#fef2f2"
    banner_border = "#bbf7d0" if is_approved else "#fecaca"
    banner_color  = "#166534" if is_approved else "#991B1B"
    status_icon   = "✅" if is_approved else "❌"
    status_label  = "Approved" if is_approved else "Rejected"
    status_msg    = (
        "Your booking has been <strong>approved</strong>! The hall is confirmed for your event."
        if is_approved else
        "Unfortunately, your booking has been <strong>rejected</strong> by the admin. "
        "Please contact the admin for more details or submit a new request."
    )

    return f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Booking {status_label}</title>
</head>
<body style="margin:0;padding:0;background:#f4f6f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f9;padding:30px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0"
               style="background:#ffffff;border-radius:10px;overflow:hidden;
                      box-shadow:0 4px 20px rgba(0,0,0,0.08);">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#991B1B,#b91c1c);
                       padding:32px 40px;text-align:center;">
              <h1 style="margin:0;color:#ffffff;font-size:24px;font-weight:700;
                         letter-spacing:0.5px;">
                🎓 AISSMS College of Engineering
              </h1>
              <p style="margin:8px 0 0;color:#fca5a5;font-size:14px;">
                Seminar Hall Booking System
              </p>
            </td>
          </tr>

          <!-- Status Banner -->
          <tr>
            <td style="background:{banner_bg};padding:20px 40px;text-align:center;
                       border-bottom:2px solid {banner_border};">
              <p style="margin:0;font-size:22px;color:{banner_color};font-weight:700;">
                {status_icon} Booking {status_label}!
              </p>
              <p style="margin:8px 0 0;font-size:13px;color:#6b7280;line-height:1.6;">
                {status_msg}
              </p>
            </td>
          </tr>

          <!-- Reference Code -->
          <tr>
            <td style="padding:30px 40px;text-align:center;">
              <p style="margin:0 0 6px;font-size:13px;color:#6b7280;text-transform:uppercase;
                        letter-spacing:1px;font-weight:600;">
                Booking Reference Code
              </p>
              <div style="display:inline-block;background:#991B1B;color:#ffffff;
                          font-size:42px;font-weight:800;border-radius:12px;
                          padding:14px 40px;letter-spacing:6px;margin:8px 0;">
                {booking_ref}
              </div>
            </td>
          </tr>

          <!-- Booking Details -->
          <tr>
            <td style="padding:0 40px 30px;">
              <table width="100%" cellpadding="0" cellspacing="0"
                     style="border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
                <tr style="background:#f9fafb;">
                  <td colspan="2" style="padding:12px 18px;font-weight:700;font-size:14px;
                                         color:#374151;border-bottom:1px solid #e5e7eb;">
                    📋 Booking Details
                  </td>
                </tr>
                {_detail_row("Hall", hall_name)}
                {_detail_row("Date", date)}
                {_detail_row("Time", f"{time_from} – {time_to}")}
                {_detail_row("Purpose", purpose)}
                {_detail_row("Department", department)}
                {_detail_row("Faculty / Organiser", faculty)}
                {_detail_row("Status", f"{status_icon} {status_label}")}
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#f9fafb;padding:20px 40px;text-align:center;
                       border-top:1px solid #e5e7eb;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">
                AISSMS College of Engineering, Pune — Seminar Hall Booking Portal<br/>
                This is an automated email. Please do not reply.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""


def _send_status_email_sync(to_email: str, booking: dict, status: str):
    """Blocking SMTP send for status update — called in a thread pool."""
    if not SMTP_USER or not SMTP_PASSWORD:
        logger.warning("SMTP credentials not configured — skipping status email.")
        return

    is_approved = status == "approved"
    status_label = "Approved" if is_approved else "Rejected"

    msg = MIMEMultipart("alternative")
    msg["Subject"] = (
        f"[AISSMS] Booking {status_label} — Ref #{booking.get('booking_ref_id', 'N/A')} "
        f"| {booking.get('hall_name', '')} on {booking.get('date', '')}"
    )
    msg["From"] = f"{SMTP_FROM_NAME} <{SMTP_USER}>"
    msg["To"]   = to_email

    plain = (
        f"Dear {booking.get('faculty_name', 'Applicant')},\n\n"
        f"Your booking request (Ref #{booking.get('booking_ref_id', 'N/A')}) has been "
        f"{status_label.lower()} by the admin.\n\n"
        f"Hall: {booking.get('hall_name', '')}\n"
        f"Date: {booking.get('date', '')}\n"
        f"Time: {booking.get('time_from', '')} - {booking.get('time_to', '')}\n\n"
        f"— AISSMS Hall Booking System"
    )
    msg.attach(MIMEText(plain, "plain"))
    msg.attach(MIMEText(_build_status_html(booking, status), "html"))

    try:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.sendmail(SMTP_USER, to_email, msg.as_string())
        logger.info(f"Status update email ({status_label}) sent to {to_email}")
    except Exception as exc:
        logger.error(f"Failed to send status email to {to_email}: {exc}")


async def send_booking_status_update(booking: dict, status: str):
    """
    Async wrapper — sends an approved/rejected notification email.
    Called after admin updates a booking status.
    """
    to_email = booking.get("email")
    if not to_email:
        logger.warning("No email address on booking — skipping status email.")
        return

    loop = asyncio.get_event_loop()
    await loop.run_in_executor(None, _send_status_email_sync, to_email, booking, status)
