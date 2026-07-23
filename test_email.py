import os, smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from dotenv import load_dotenv

load_dotenv(r'd:\hallbookingapp-main\backend\.env')

SMTP_HOST = os.environ.get('SMTP_HOST', 'smtp.gmail.com')
SMTP_PORT = int(os.environ.get('SMTP_PORT', 587))
SMTP_USER = os.environ.get('SMTP_USER', '')
SMTP_PASSWORD = os.environ.get('SMTP_PASSWORD', '')
SMTP_FROM_NAME = os.environ.get('SMTP_FROM_NAME', 'AISSMS Hall Booking')

print('SMTP Config:')
print(f'  Host:     {SMTP_HOST}:{SMTP_PORT}')
print(f'  User:     {SMTP_USER}')
print(f'  Password: {"*" * len(SMTP_PASSWORD)} ({len(SMTP_PASSWORD)} chars)')
print()

if not SMTP_USER or not SMTP_PASSWORD:
    print('[FAIL] SMTP credentials missing!')
    exit(1)

# Send test email to the same Gmail address
TO = SMTP_USER

msg = MIMEMultipart('alternative')
msg['Subject'] = '[AISSMS] Email Test - Booking System Working!'
msg['From']    = f'{SMTP_FROM_NAME} <{SMTP_USER}>'
msg['To']      = TO

html = """
<html><body style="font-family:Arial,sans-serif;padding:20px;">
  <div style="background:#991B1B;color:white;padding:20px;border-radius:8px;text-align:center;">
    <h2>🎓 AISSMS Hall Booking</h2>
    <p>Email system is working correctly!</p>
  </div>
  <div style="padding:20px;background:#f9fafb;margin-top:10px;border-radius:8px;">
    <p>This is a test email confirming your SMTP configuration is correct.</p>
    <p>Booking confirmation and approval emails will now be sent automatically.</p>
    <p style="color:#991B1B;font-weight:bold;">✅ Email System: ACTIVE</p>
  </div>
</body></html>
"""
plain = "AISSMS Hall Booking - Email test successful. SMTP is configured correctly."
msg.attach(MIMEText(plain, 'plain'))
msg.attach(MIMEText(html, 'html'))

print(f'Connecting to {SMTP_HOST}:{SMTP_PORT} ...')
try:
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
        server.set_debuglevel(0)
        server.ehlo()
        server.starttls()
        server.ehlo()
        print('Logging in ...')
        server.login(SMTP_USER, SMTP_PASSWORD)
        print(f'Sending test email to {TO} ...')
        server.sendmail(SMTP_USER, TO, msg.as_string())
    print()
    print('[PASS] Test email sent successfully!')
    print(f'       Check inbox of: {TO}')
except smtplib.SMTPAuthenticationError as e:
    print(f'[FAIL] Authentication failed: {e}')
    print('       Make sure SMTP_PASSWORD is the App Password, not your Gmail login password.')
    print('       Generate at: https://myaccount.google.com/apppasswords')
except smtplib.SMTPException as e:
    print(f'[FAIL] SMTP error: {e}')
except Exception as e:
    print(f'[FAIL] Connection error: {e}')
