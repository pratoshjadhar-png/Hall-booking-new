"""
Reusable transactional email service supporting Gmail/Custom SMTP and Resend.

Manages all booking lifecycle email notifications:
  - Booking request submitted (PENDING APPROVAL)
  - Booking request approved (APPROVED)
  - Booking request rejected (REJECTED)
"""

from __future__ import annotations

import asyncio
import html
import logging
import os
import smtplib
import time
from datetime import datetime, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr, formatdate, make_msgid
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

import requests
import resend
from dotenv import load_dotenv
from email_validator import EmailNotValidError, validate_email

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env", override=False)

logger = logging.getLogger(__name__)

# Status visual tokens for consistent, accessible email templates
STATUS_STYLES: Dict[str, Dict[str, str]] = {
    "submitted": {
        "badge_text": "PENDING APPROVAL",
        "badge_bg": "#FEF3C7",
        "badge_border": "#F59E0B",
        "badge_color": "#92400E",
        "accent_color": "#D4A017",
        "panel_bg": "#FFFBEB",
        "panel_border": "#FDE68A",
    },
    "approved": {
        "badge_text": "APPROVED",
        "badge_bg": "#DCFCE7",
        "badge_border": "#16A34A",
        "badge_color": "#166534",
        "accent_color": "#1E8E3E",
        "panel_bg": "#F0FDF4",
        "panel_border": "#BBF7D0",
    },
    "rejected": {
        "badge_text": "REJECTED",
        "badge_bg": "#FEE2E2",
        "badge_border": "#DC2626",
        "badge_color": "#991B1B",
        "accent_color": "#C41E24",
        "panel_bg": "#FEF2F2",
        "panel_border": "#FECACA",
    },
}

REQUIRED_BOOKING_FIELDS = (
    "hall_name",
    "date",
    "time_from",
    "time_to",
    "purpose",
    "faculty_name",
)


def get_email_config() -> Dict[str, Any]:
    """Read email provider, SMTP, Resend, and application settings from environment."""
    load_dotenv(ROOT_DIR / ".env", override=False)
    provider = os.environ.get("EMAIL_PROVIDER", "auto").strip().lower() or "auto"
    smtp_user = os.environ.get("SMTP_USER", "").strip()
    smtp_port_raw = os.environ.get("SMTP_PORT", "587").strip() or "587"
    try:
        smtp_port = int(smtp_port_raw)
    except ValueError:
        smtp_port = 587

    return {
        "provider": provider,
        # Google Apps Script HTTPS relay settings (works on free hosts blocking SMTP ports)
        "apps_script_url": os.environ.get("APPS_SCRIPT_URL", "").strip(),
        "apps_script_secret": os.environ.get("APPS_SCRIPT_SECRET", "").strip(),
        # Resend settings
        "api_key": os.environ.get("RESEND_API_KEY", "").strip(),
        "from_email": os.environ.get("BOOKING_FROM_EMAIL", "").strip(),
        # SMTP settings
        "smtp_host": os.environ.get("SMTP_HOST", "smtp.gmail.com").strip(),
        "smtp_port": smtp_port,
        "smtp_user": smtp_user,
        "smtp_password": os.environ.get("SMTP_PASSWORD", "").replace(" ", "").strip(),
        "smtp_from_name": os.environ.get("SMTP_FROM_NAME", "AISSMS Hall Booking").strip(),
        "smtp_from_email": (os.environ.get("SMTP_FROM_EMAIL", "").strip() or smtp_user),
        # App settings
        "app_base_url": os.environ.get("APP_BASE_URL", "http://localhost:3000").strip().rstrip("/"),
        "admin_email": os.environ.get("ADMIN_EMAIL", "").strip(),
    }


def _resolve_provider(config: Dict[str, Any]) -> str:
    """Resolve active email provider ('apps_script', 'smtp', or 'resend')."""
    explicit = config.get("provider", "auto")
    if explicit in ("apps_script", "smtp", "resend"):
        return explicit

    if config.get("apps_script_url") and config.get("apps_script_secret"):
        return "apps_script"
    if config.get("api_key") and config.get("from_email"):
        return "resend"
    if config.get("smtp_user") and config.get("smtp_password"):
        return "smtp"
    if config.get("apps_script_url") or config.get("apps_script_secret"):
        return "apps_script"
    if config.get("api_key"):
        return "resend"
    if config.get("smtp_user") or config.get("smtp_password"):
        return "smtp"
    return "resend"


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _normalize_recipient(raw_email: Optional[str]) -> Tuple[Optional[str], Optional[str]]:
    """Validate recipient email address syntax without external DNS checks."""
    candidate = (raw_email or "").strip()
    if not candidate:
        return None, "Recipient email address is missing."
    try:
        validated = validate_email(candidate, check_deliverability=False)
        return validated.normalized, None
    except EmailNotValidError as exc:
        return None, f"Invalid recipient email address '{candidate}': {exc}"


def _extract_sender_email(from_header: str) -> str:
    """Extract raw email portion from either 'Name <addr>' or 'addr'."""
    if "<" in from_header and ">" in from_header:
        return from_header.split("<", 1)[1].split(">", 1)[0].strip()
    return from_header.strip()


def _validate_apps_script_config(config: Dict[str, Any]) -> Optional[str]:
    url = config.get("apps_script_url", "")
    secret = config.get("apps_script_secret", "")
    if not url:
        return "APPS_SCRIPT_URL is not configured in backend environment."
    if not url.startswith("https://script.google.com/macros/"):
        return "APPS_SCRIPT_URL must start with 'https://script.google.com/macros/'."
    if not secret:
        return "APPS_SCRIPT_SECRET is not configured in backend environment."
    return None


def _validate_resend_config(config: Dict[str, Any]) -> Optional[str]:
    if not config["api_key"]:
        return "RESEND_API_KEY is not configured in backend environment."
    if not config["from_email"]:
        return "BOOKING_FROM_EMAIL is not configured in backend environment."
    sender_addr = _extract_sender_email(config["from_email"])
    try:
        validate_email(sender_addr, check_deliverability=False)
    except EmailNotValidError as exc:
        return f"BOOKING_FROM_EMAIL '{config['from_email']}' is invalid: {exc}"
    return None


def _validate_smtp_config(config: Dict[str, Any]) -> Optional[str]:
    if not config["smtp_host"]:
        return "SMTP_HOST is not configured in backend environment."
    if not config["smtp_user"] or not config["smtp_password"]:
        return "SMTP_USER and SMTP_PASSWORD must be configured in backend environment."
    sender_addr = _extract_sender_email(config["smtp_from_email"])
    try:
        validate_email(sender_addr, check_deliverability=False)
    except EmailNotValidError as exc:
        return f"SMTP_FROM_EMAIL '{config['smtp_from_email']}' is invalid: {exc}"
    return None


def _validate_booking_fields(booking: Dict[str, Any], event_type: str) -> Optional[str]:
    missing = [field for field in REQUIRED_BOOKING_FIELDS if not str(booking.get(field) or "").strip()]
    if event_type == "submitted" and not str(booking.get("department") or "").strip():
        missing.append("department")
    if event_type == "rejected" and not str(booking.get("rejection_reason") or "").strip():
        missing.append("rejection_reason")
    if missing:
        return f"Missing required booking details for email notification: {', '.join(missing)}"
    return None


def _booking_display_id(booking: Dict[str, Any]) -> str:
    ref_id = str(booking.get("booking_ref_id") or "").strip()
    if ref_id:
        return ref_id
    return str(booking.get("id") or "N/A").strip()


def _detail_row(label: str, value: str, highlight_color: Optional[str] = None) -> str:
    safe_label = html.escape(label)
    safe_value = html.escape(value)
    value_style = (
        f"padding:11px 16px;font-size:14px;line-height:1.5;color:{highlight_color};font-weight:700;"
        if highlight_color
        else "padding:11px 16px;font-size:14px;line-height:1.5;color:#111827;font-weight:500;"
    )
    return f"""
    <tr>
      <td style="padding:11px 16px;font-size:13px;line-height:1.5;color:#4B5563;font-weight:600;
                 width:38%;background-color:#F9FAFB;border-bottom:1px solid #E5E7EB;vertical-align:top;">
        {safe_label}
      </td>
      <td style="{value_style}border-bottom:1px solid #E5E7EB;vertical-align:top;">
        {safe_value}
      </td>
    </tr>"""


def _render_email_shell(
    *,
    event_type: str,
    title: str,
    subtitle: str,
    greeting: str,
    intro_html: str,
    rows: list[Tuple[str, str, Optional[str]]],
    closing_html: str,
    tracking_url: str,
    admin_contact: str,
    extra_callout_html: str = "",
) -> str:
    style = STATUS_STYLES[event_type]
    rows_html = "\n".join(_detail_row(label, value, color) for label, value, color in rows)
    safe_title = html.escape(title)
    safe_subtitle = html.escape(subtitle)
    safe_greeting = html.escape(greeting)
    safe_tracking_url = html.escape(tracking_url, quote=True)
    safe_contact = html.escape(admin_contact)

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{safe_title}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F6F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1F2937;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F4F6F9;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
               style="max-width:620px;background-color:#FFFFFF;border-radius:12px;overflow:hidden;
                      border:1px solid #E5E7EB;box-shadow:0 4px 16px rgba(17,24,39,0.06);">

          <!-- Institution Header -->
          <tr>
            <td style="background-color:#1B2A55;padding:26px 32px;text-align:center;border-bottom:4px solid #C41E24;">
              <p style="margin:0 0 4px;color:#FCD34D;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">
                College Seminar Hall Booking System
              </p>
              <h1 style="margin:0;color:#FFFFFF;font-size:20px;line-height:1.35;font-weight:700;">
                AISSMS College of Engineering, Pune
              </h1>
              <p style="margin:6px 0 0;color:#CBD5E1;font-size:12px;">
                Autonomous Institute Affiliated to SPPU &bull; NAAC A+ Accredited
              </p>
            </td>
          </tr>

          <!-- Status Banner -->
          <tr>
            <td style="background-color:{style['panel_bg']};padding:22px 32px;border-bottom:1px solid {style['panel_border']};">
              <div style="margin-bottom:10px;">
                <span style="display:inline-block;padding:5px 12px;border-radius:9999px;font-size:11px;
                             font-weight:700;letter-spacing:0.8px;text-transform:uppercase;
                             background-color:{style['badge_bg']};color:{style['badge_color']};
                             border:1px solid {style['badge_border']};">
                  {style['badge_text']}
                </span>
              </div>
              <h2 style="margin:0;color:#111827;font-size:19px;line-height:1.35;font-weight:700;">
                {safe_title}
              </h2>
              <p style="margin:6px 0 0;color:#4B5563;font-size:14px;line-height:1.5;">
                {safe_subtitle}
              </p>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:28px 32px;">
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#111827;font-weight:600;">
                {safe_greeting}
              </p>
              <div style="margin:0 0 20px;font-size:14px;line-height:1.65;color:#374151;">
                {intro_html}
              </div>

              {extra_callout_html}

              <!-- Booking Details Table -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                     style="border:1px solid #E5E7EB;border-radius:8px;overflow:hidden;border-collapse:separate;border-spacing:0;">
                <tr>
                  <td colspan="2" style="padding:12px 16px;background-color:#1B2A55;color:#FFFFFF;
                                         font-size:13px;font-weight:700;letter-spacing:0.4px;text-transform:uppercase;">
                    Booking Details
                  </td>
                </tr>
                {rows_html}
              </table>

              <div style="margin:22px 0 0;font-size:14px;line-height:1.65;color:#374151;">
                {closing_html}
              </div>

              <!-- Portal Tracking CTA -->
              <div style="margin:24px 0 4px;text-align:center;">
                <a href="{safe_tracking_url}"
                   style="display:inline-block;padding:12px 24px;background-color:#1B2A55;color:#FFFFFF;
                          text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">
                  View Booking Status Online
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#F9FAFB;padding:20px 32px;text-align:center;border-top:1px solid #E5E7EB;">
              <p style="margin:0 0 4px;font-size:13px;font-weight:700;color:#1B2A55;">
                College Seminar Hall Booking System
              </p>
              <p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:#6B7280;">
                AISSMS College of Engineering, 1 Kennedy Road, Near R.T.O., Pune &ndash; 411001
              </p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#6B7280;">
                Administration Contact: {safe_contact}
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def build_email_content(
    booking: Dict[str, Any],
    event_type: str,
    app_base_url: str = "http://localhost:3000",
    admin_email: str = "",
) -> Tuple[str, str, str]:
    """
    Build (subject, html_body, text_body) for one of:
      - 'submitted'
      - 'approved'
      - 'rejected'
    """
    booking_id = _booking_display_id(booking)
    booker_name = str(booking.get("faculty_name") or "Applicant").strip()
    booker_email = str(booking.get("email") or "").strip()
    department = str(booking.get("department") or "N/A").strip()
    hall_name = str(booking.get("hall_name") or "N/A").strip()
    date = str(booking.get("date") or "N/A").strip()
    time_from = str(booking.get("time_from") or "N/A").strip()
    time_to = str(booking.get("time_to") or "N/A").strip()
    purpose = str(booking.get("purpose") or "N/A").strip()
    rejection_reason = str(booking.get("rejection_reason") or "").strip()

    tracking_url = f"{app_base_url.rstrip('/')}/check-status?id={booking_id}"
    admin_contact = admin_email or "principal@aissmscoe.com"

    if event_type == "submitted":
        subject = f"Seminar Hall Booking Request Received – {booking_id}"
        rows = [
            ("Booking ID", booking_id, None),
            ("Name", booker_name, None),
            ("Email", booker_email, None),
            ("Department", department, None),
            ("Seminar Hall", hall_name, None),
            ("Booking Date", date, None),
            ("Start Time", time_from, None),
            ("End Time", time_to, None),
            ("Purpose", purpose, None),
            ("Current Status", "PENDING APPROVAL", "#92400E"),
        ]
        html_body = _render_email_shell(
            event_type="submitted",
            title="Seminar Hall Booking Request Received",
            subtitle=f"Booking Reference ID: {booking_id}",
            greeting=f"Dear {booker_name},",
            intro_html=(
                "<p style=\"margin:0 0 10px;\">Your seminar hall booking request has been successfully submitted.</p>"
                "<p style=\"margin:0;\">Here are your booking details:</p>"
            ),
            rows=rows,
            closing_html=(
                "<p style=\"margin:0 0 10px;\">Your booking request has been received and is awaiting administrator approval.</p>"
                "<p style=\"margin:0 0 10px;\">You will receive another email once your request has been approved or rejected.</p>"
                "<p style=\"margin:0;\">Thank you.<br/><strong>College Seminar Hall Booking System</strong></p>"
            ),
            tracking_url=tracking_url,
            admin_contact=admin_contact,
        )
        text_body = (
            f"Dear {booker_name},\n\n"
            "Your seminar hall booking request has been successfully submitted.\n\n"
            "Here are your booking details:\n"
            f"- Booking ID: {booking_id}\n"
            f"- Name: {booker_name}\n"
            f"- Email: {booker_email}\n"
            f"- Department: {department}\n"
            f"- Seminar Hall: {hall_name}\n"
            f"- Booking Date: {date}\n"
            f"- Start Time: {time_from}\n"
            f"- End Time: {time_to}\n"
            f"- Purpose: {purpose}\n"
            "- Current Status: PENDING APPROVAL\n\n"
            "Your booking request has been received and is awaiting administrator approval.\n"
            "You will receive another email once your request has been approved or rejected.\n\n"
            f"Track your booking status: {tracking_url}\n\n"
            "Thank you.\n"
            "College Seminar Hall Booking System\n"
        )
        return subject, html_body, text_body

    if event_type == "approved":
        subject = f"Seminar Hall Booking Approved – {booking_id}"
        rows = [
            ("Booking ID", booking_id, None),
            ("Name", booker_name, None),
            ("Seminar Hall", hall_name, None),
            ("Booking Date", date, None),
            ("Start Time", time_from, None),
            ("End Time", time_to, None),
            ("Purpose", purpose, None),
            ("Booking Status", "APPROVED", "#166534"),
        ]
        html_body = _render_email_shell(
            event_type="approved",
            title="Seminar Hall Booking Approved",
            subtitle=f"Booking Reference ID: {booking_id}",
            greeting=f"Dear {booker_name},",
            intro_html=(
                "<p style=\"margin:0 0 10px;\">Great news! Your seminar hall booking request has been <strong>APPROVED</strong>.</p>"
                "<p style=\"margin:0;\">Your seminar hall is successfully confirmed for the following details:</p>"
            ),
            rows=rows,
            closing_html=(
                "<p style=\"margin:0 0 10px;\">Please ensure that you follow the college's seminar hall rules and regulations.</p>"
                "<p style=\"margin:0;\">Thank you for using the <strong>College Seminar Hall Booking System</strong>.</p>"
            ),
            tracking_url=tracking_url,
            admin_contact=admin_contact,
        )
        text_body = (
            f"Dear {booker_name},\n\n"
            "Great news! Your seminar hall booking request has been APPROVED.\n\n"
            "Your seminar hall is successfully confirmed for the following details:\n"
            f"- Booking ID: {booking_id}\n"
            f"- Name: {booker_name}\n"
            f"- Seminar Hall: {hall_name}\n"
            f"- Booking Date: {date}\n"
            f"- Start Time: {time_from}\n"
            f"- End Time: {time_to}\n"
            f"- Purpose: {purpose}\n"
            "- Booking Status: APPROVED\n\n"
            "Please ensure that you follow the college's seminar hall rules and regulations.\n\n"
            f"View your booking: {tracking_url}\n\n"
            "Thank you for using the College Seminar Hall Booking System.\n"
        )
        return subject, html_body, text_body

    if event_type == "rejected":
        subject = f"Seminar Hall Booking Request Rejected – {booking_id}"
        rows = [
            ("Booking ID", booking_id, None),
            ("Seminar Hall", hall_name, None),
            ("Booking Date", date, None),
            ("Start Time", time_from, None),
            ("End Time", time_to, None),
            ("Purpose", purpose, None),
            ("Booking Status", "REJECTED", "#991B1B"),
            ("Reason for Rejection", rejection_reason, "#991B1B"),
        ]
        safe_reason = html.escape(rejection_reason)
        reason_callout = (
            "<div style=\"margin:0 0 18px;padding:14px 16px;background-color:#FEF2F2;"
            "border-left:4px solid #DC2626;border-radius:6px;\">"
            "<p style=\"margin:0 0 4px;font-size:12px;font-weight:700;text-transform:uppercase;"
            "letter-spacing:0.6px;color:#991B1B;\">Reason for Rejection</p>"
            f"<p style=\"margin:0;font-size:14px;line-height:1.55;color:#7F1D1D;\">{safe_reason}</p>"
            "</div>"
        )
        html_body = _render_email_shell(
            event_type="rejected",
            title="Seminar Hall Booking Request Rejected",
            subtitle=f"Booking Reference ID: {booking_id}",
            greeting=f"Dear {booker_name},",
            intro_html=(
                "<p style=\"margin:0 0 10px;\">We regret to inform you that your seminar hall booking request has been <strong>REJECTED</strong>.</p>"
                "<p style=\"margin:0;\">Here are your booking details:</p>"
            ),
            extra_callout_html=reason_callout,
            rows=rows,
            closing_html=(
                "<p style=\"margin:0 0 10px;\">For further information, please contact the college administration.</p>"
                "<p style=\"margin:0;\">Thank you.<br/><strong>College Seminar Hall Booking System</strong></p>"
            ),
            tracking_url=tracking_url,
            admin_contact=admin_contact,
        )
        text_body = (
            f"Dear {booker_name},\n\n"
            "We regret to inform you that your seminar hall booking request has been REJECTED.\n\n"
            "Here are your booking details:\n"
            f"- Booking ID: {booking_id}\n"
            f"- Seminar Hall: {hall_name}\n"
            f"- Booking Date: {date}\n"
            f"- Start Time: {time_from}\n"
            f"- End Time: {time_to}\n"
            f"- Purpose: {purpose}\n"
            "- Booking Status: REJECTED\n"
            f"- Reason for Rejection: {rejection_reason}\n\n"
            "For further information, please contact the college administration.\n\n"
            f"View booking details: {tracking_url}\n\n"
            "Thank you.\n"
            "College Seminar Hall Booking System\n"
        )
        return subject, html_body, text_body

    raise ValueError(f"Unsupported notification event type: {event_type}")


def _send_via_resend_sync(
    *,
    config: Dict[str, Any],
    booking: Dict[str, Any],
    event_type: str,
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    attempt: int,
    attempt_ts: str,
) -> Dict[str, Any]:
    config_err = _validate_resend_config(config)
    if config_err:
        logger.warning("Resend email skipped for booking %s (%s): %s", booking.get("id"), event_type, config_err)
        return {
            "type": event_type,
            "status": "failed",
            "recipient": to_email,
            "subject": subject,
            "provider": "resend",
            "provider_id": None,
            "attempts": attempt,
            "sent_at": None,
            "last_attempt_at": attempt_ts,
            "error": config_err,
        }

    params: resend.Emails.SendParams = {
        "from": config["from_email"],
        "to": [to_email],
        "subject": subject,
        "html": html_body,
        "text": text_body,
    }
    if config["admin_email"]:
        reply_to_addr, reply_err = _normalize_recipient(config["admin_email"])
        if reply_to_addr and not reply_err:
            params["reply_to"] = reply_to_addr

    booking_uid = str(booking.get("id") or _booking_display_id(booking))
    options: resend.Emails.SendOptions = {
        "idempotency_key": f"hallbooking-{booking_uid}-{event_type}-attempt-{attempt}"
    }

    try:
        resend.api_key = config["api_key"]
        response = resend.Emails.send(params, options=options)
        provider_id = response.get("id") if isinstance(response, dict) else getattr(response, "id", None)
        logger.info(
            "Resend email sent (%s) to %s for booking %s (provider_id=%s)",
            event_type,
            to_email,
            booking_uid,
            provider_id,
        )
        return {
            "type": event_type,
            "status": "sent",
            "recipient": to_email,
            "subject": subject,
            "provider": "resend",
            "provider_id": provider_id,
            "attempts": attempt,
            "sent_at": _utc_now_iso(),
            "last_attempt_at": attempt_ts,
            "error": None,
        }
    except Exception as exc:
        err_msg = str(exc)
        logger.error(
            "Resend email failed (%s) for booking %s to %s: %s",
            event_type,
            booking_uid,
            to_email,
            err_msg,
        )
        return {
            "type": event_type,
            "status": "failed",
            "recipient": to_email,
            "subject": subject,
            "provider": "resend",
            "provider_id": None,
            "attempts": attempt,
            "sent_at": None,
            "last_attempt_at": attempt_ts,
            "error": err_msg,
        }


def _send_via_smtp_sync(
    *,
    config: Dict[str, Any],
    booking: Dict[str, Any],
    event_type: str,
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    attempt: int,
    attempt_ts: str,
) -> Dict[str, Any]:
    config_err = _validate_smtp_config(config)
    if config_err:
        logger.warning("SMTP email skipped for booking %s (%s): %s", booking.get("id"), event_type, config_err)
        return {
            "type": event_type,
            "status": "failed",
            "recipient": to_email,
            "subject": subject,
            "provider": "smtp",
            "provider_id": None,
            "attempts": attempt,
            "sent_at": None,
            "last_attempt_at": attempt_ts,
            "error": config_err,
        }

    from_email = _extract_sender_email(config["smtp_from_email"])
    domain_part = from_email.split("@", 1)[1] if "@" in from_email else "localhost"
    message_id = make_msgid(domain=domain_part)

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = formataddr((config["smtp_from_name"], from_email))
    msg["To"] = to_email
    msg["Date"] = formatdate(localtime=True)
    msg["Message-ID"] = message_id
    msg["Auto-Submitted"] = "auto-generated"
    msg["X-Auto-Response-Suppress"] = "All"

    if config["admin_email"]:
        reply_to_addr, reply_err = _normalize_recipient(config["admin_email"])
        if reply_to_addr and not reply_err:
            msg["Reply-To"] = reply_to_addr

    msg.attach(MIMEText(text_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    raw_message = msg.as_string()
    booking_uid = str(booking.get("id") or _booking_display_id(booking))
    max_transient_attempts = 3
    last_exc: Optional[Exception] = None

    for try_num in range(1, max_transient_attempts + 1):
        try:
            if config["smtp_port"] == 465:
                with smtplib.SMTP_SSL(config["smtp_host"], config["smtp_port"], timeout=10) as server:
                    server.ehlo()
                    server.login(config["smtp_user"], config["smtp_password"])
                    refused = server.sendmail(from_email, [to_email], raw_message)
            else:
                with smtplib.SMTP(config["smtp_host"], config["smtp_port"], timeout=10) as server:
                    server.ehlo()
                    server.starttls()
                    server.ehlo()
                    server.login(config["smtp_user"], config["smtp_password"])
                    refused = server.sendmail(from_email, [to_email], raw_message)

            if refused:
                raise RuntimeError(f"SMTP server refused recipient(s): {refused}")

            logger.info(
                "SMTP email sent (%s) to %s for booking %s (message_id=%s, try=%d)",
                event_type,
                to_email,
                booking_uid,
                message_id,
                try_num,
            )
            return {
                "type": event_type,
                "status": "sent",
                "recipient": to_email,
                "subject": subject,
                "provider": "smtp",
                "provider_id": message_id,
                "attempts": attempt,
                "sent_at": _utc_now_iso(),
                "last_attempt_at": attempt_ts,
                "error": None,
            }
        except (smtplib.SMTPAuthenticationError, smtplib.SMTPRecipientsRefused, smtplib.SMTPSenderRefused) as exc:
            last_exc = exc
            logger.error(
                "SMTP permanent failure (%s) for booking %s to %s: %s",
                event_type,
                booking_uid,
                to_email,
                exc,
            )
            break
        except smtplib.SMTPResponseException as exc:
            last_exc = exc
            # Only retry temporary 4xx SMTP responses (e.g., 421, 450, 451, 452)
            if 400 <= exc.smtp_code < 500 and try_num < max_transient_attempts:
                delay = 0.5 * try_num
                logger.warning(
                    "SMTP temporary error %s (%s) for booking %s; retrying in %.1fs (try %d/%d)",
                    exc.smtp_code,
                    event_type,
                    booking_uid,
                    delay,
                    try_num,
                    max_transient_attempts,
                )
                time.sleep(delay)
                continue
            break
        except (smtplib.SMTPServerDisconnected, smtplib.SMTPConnectError, TimeoutError, OSError) as exc:
            last_exc = exc
            if try_num < max_transient_attempts:
                delay = 0.5 * try_num
                logger.warning(
                    "SMTP transient connection error (%s) for booking %s: %s; retrying in %.1fs (try %d/%d)",
                    event_type,
                    booking_uid,
                    exc,
                    delay,
                    try_num,
                    max_transient_attempts,
                )
                time.sleep(delay)
                continue
            break
        except Exception as exc:
            last_exc = exc
            break

    err_msg = str(last_exc) if last_exc else "Unknown SMTP error"
    logger.error(
        "SMTP email failed (%s) for booking %s to %s: %s",
        event_type,
        booking_uid,
        to_email,
        err_msg,
    )
    return {
        "type": event_type,
        "status": "failed",
        "recipient": to_email,
        "subject": subject,
        "provider": "smtp",
        "provider_id": None,
        "attempts": attempt,
        "sent_at": None,
        "last_attempt_at": attempt_ts,
        "error": err_msg,
    }


def _send_via_apps_script_sync(
    *,
    config: Dict[str, Any],
    booking: Dict[str, Any],
    event_type: str,
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    attempt: int,
    attempt_ts: str,
) -> Dict[str, Any]:
    """Send email through a Google Apps Script HTTPS Web App (port 443)."""
    config_err = _validate_apps_script_config(config)
    if config_err:
        logger.warning(
            "Apps Script email skipped for booking %s (%s): %s",
            booking.get("id"),
            event_type,
            config_err,
        )
        return {
            "type": event_type,
            "status": "failed",
            "recipient": to_email,
            "subject": subject,
            "provider": "apps_script",
            "provider_id": None,
            "attempts": attempt,
            "sent_at": None,
            "last_attempt_at": attempt_ts,
            "error": config_err,
        }

    payload: Dict[str, Any] = {
        "secret": config["apps_script_secret"],
        "to": to_email,
        "subject": subject,
        "html": html_body,
        "text": text_body,
        "from_name": config["smtp_from_name"] or "AISSMS Hall Booking",
    }
    if config["admin_email"]:
        reply_to_addr, reply_err = _normalize_recipient(config["admin_email"])
        if reply_to_addr and not reply_err:
            payload["reply_to"] = reply_to_addr

    booking_uid = str(booking.get("id") or _booking_display_id(booking))
    max_transient_attempts = 3
    last_err = "Unknown Google Apps Script error"

    for try_num in range(1, max_transient_attempts + 1):
        try:
            resp = requests.post(
                config["apps_script_url"],
                json=payload,
                timeout=15,
                allow_redirects=True,
            )
            if 500 <= resp.status_code < 600 and try_num < max_transient_attempts:
                delay = 0.5 * try_num
                logger.warning(
                    "Apps Script HTTP %s (%s) for booking %s; retrying in %.1fs (try %d/%d)",
                    resp.status_code,
                    event_type,
                    booking_uid,
                    delay,
                    try_num,
                    max_transient_attempts,
                )
                time.sleep(delay)
                continue

            if resp.status_code != 200:
                last_err = f"Google Apps Script returned HTTP {resp.status_code}"
                break

            content_type = (resp.headers.get("content-type") or "").lower()
            if "application/json" not in content_type:
                last_err = (
                    "Google Apps Script returned a non-JSON response. "
                    "Verify the Web App is deployed with 'Who has access: Anyone'."
                )
                break

            data = resp.json()
            if not isinstance(data, dict) or not data.get("ok"):
                last_err = (
                    str(data.get("error"))
                    if isinstance(data, dict) and data.get("error")
                    else "Google Apps Script rejected the email request."
                )
                break

            provider_id = str(data.get("id") or "") or None
            logger.info(
                "Apps Script email sent (%s) to %s for booking %s (id=%s, try=%d)",
                event_type,
                to_email,
                booking_uid,
                provider_id,
                try_num,
            )
            return {
                "type": event_type,
                "status": "sent",
                "recipient": to_email,
                "subject": subject,
                "provider": "apps_script",
                "provider_id": provider_id,
                "attempts": attempt,
                "sent_at": _utc_now_iso(),
                "last_attempt_at": attempt_ts,
                "error": None,
            }
        except (requests.ConnectionError, requests.Timeout) as exc:
            last_err = str(exc)
            if try_num < max_transient_attempts:
                delay = 0.5 * try_num
                logger.warning(
                    "Apps Script transient network error (%s) for booking %s: %s; retrying in %.1fs (try %d/%d)",
                    event_type,
                    booking_uid,
                    exc,
                    delay,
                    try_num,
                    max_transient_attempts,
                )
                time.sleep(delay)
                continue
            break
        except Exception as exc:
            last_err = str(exc)
            break

    logger.error(
        "Apps Script email failed (%s) for booking %s to %s: %s",
        event_type,
        booking_uid,
        to_email,
        last_err,
    )
    return {
        "type": event_type,
        "status": "failed",
        "recipient": to_email,
        "subject": subject,
        "provider": "apps_script",
        "provider_id": None,
        "attempts": attempt,
        "sent_at": None,
        "last_attempt_at": attempt_ts,
        "error": last_err,
    }


def _dispatch_email_sync(
    *,
    booking: Dict[str, Any],
    event_type: str,
    attempt: int = 1,
) -> Dict[str, Any]:
    """Validate booking/recipient and dispatch through the configured provider."""
    attempt_ts = _utc_now_iso()
    config = get_email_config()
    provider = _resolve_provider(config)

    to_email, email_err = _normalize_recipient(booking.get("email"))
    if email_err or not to_email:
        logger.error("Email validation failed for booking %s (%s): %s", booking.get("id"), event_type, email_err)
        return {
            "type": event_type,
            "status": "failed",
            "recipient": booking.get("email") or "",
            "subject": "",
            "provider": provider,
            "provider_id": None,
            "attempts": attempt,
            "sent_at": None,
            "last_attempt_at": attempt_ts,
            "error": email_err or "Invalid email address.",
        }

    booking_err = _validate_booking_fields(booking, event_type)
    if booking_err:
        logger.error("Booking validation failed for email (%s, booking=%s): %s", event_type, booking.get("id"), booking_err)
        return {
            "type": event_type,
            "status": "failed",
            "recipient": to_email,
            "subject": "",
            "provider": provider,
            "provider_id": None,
            "attempts": attempt,
            "sent_at": None,
            "last_attempt_at": attempt_ts,
            "error": booking_err,
        }

    subject, html_body, text_body = build_email_content(
        booking=booking,
        event_type=event_type,
        app_base_url=config["app_base_url"],
        admin_email=config["admin_email"] or config["smtp_from_email"],
    )

    if provider == "apps_script":
        return _send_via_apps_script_sync(
            config=config,
            booking=booking,
            event_type=event_type,
            to_email=to_email,
            subject=subject,
            html_body=html_body,
            text_body=text_body,
            attempt=attempt,
            attempt_ts=attempt_ts,
        )

    if provider == "smtp":
        return _send_via_smtp_sync(
            config=config,
            booking=booking,
            event_type=event_type,
            to_email=to_email,
            subject=subject,
            html_body=html_body,
            text_body=text_body,
            attempt=attempt,
            attempt_ts=attempt_ts,
        )

    return _send_via_resend_sync(
        config=config,
        booking=booking,
        event_type=event_type,
        to_email=to_email,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
        attempt=attempt,
        attempt_ts=attempt_ts,
    )


async def send_booking_notification(
    booking: Dict[str, Any],
    event_type: str,
    attempt: int = 1,
) -> Dict[str, Any]:
    """Send a booking notification email ('submitted', 'approved', or 'rejected') off the event loop."""
    return await asyncio.to_thread(
        _dispatch_email_sync,
        booking=booking,
        event_type=event_type,
        attempt=attempt,
    )


async def send_booking_confirmation(booking: Dict[str, Any], attempt: int = 1) -> Dict[str, Any]:
    """Send the initial booking submission confirmation email."""
    return await send_booking_notification(booking, "submitted", attempt=attempt)


async def send_booking_status_update(
    booking: Dict[str, Any],
    status: str,
    attempt: int = 1,
) -> Dict[str, Any]:
    """Send an approval or rejection email matching the normalized status."""
    normalized = status.strip().lower()
    if normalized not in ("approved", "rejected"):
        raise ValueError(f"Unsupported booking status for email notification: {status}")
    return await send_booking_notification(booking, normalized, attempt=attempt)
