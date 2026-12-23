# AISSMS College of Engineering — Seminar Hall Booking System

Full-stack Seminar Hall Booking Management application with React + Tailwind CSS frontend, FastAPI + MongoDB backend, JWT admin authentication, and automated transactional email notifications powered by **Resend**.

---

## Automated Email Notification Workflow (Resend)

All email sending is handled securely on the backend in `backend/email_service.py`:

1. **Booking Request Submitted (`PENDING APPROVAL`)**
   - Triggered automatically after a valid booking is saved to MongoDB (`POST /api/bookings`).
   - Subject: `Seminar Hall Booking Request Received – <Booking ID>`
2. **Booking Request Approved (`APPROVED`)**
   - Triggered when an authenticated administrator approves a booking (`PATCH /api/bookings/<id>/status`).
   - Performs an approved-booking time-slot conflict check and records `approved_at` and `approved_by`.
   - Subject: `Seminar Hall Booking Approved – <Booking ID>`
3. **Booking Request Rejected (`REJECTED`)**
   - Triggered when an authenticated administrator rejects a booking with a mandatory rejection reason (`PATCH /api/bookings/<id>/status`).
   - Saves `rejection_reason`, `rejected_at`, and `rejected_by`.
   - Subject: `Seminar Hall Booking Request Rejected – <Booking ID>`

### Delivery Tracking & Retry Support
- Every email attempt logs `status` (`sent` / `failed`), `recipient`, `provider_id`, `attempts`, timestamps, and `error` inside `email_notifications` on the booking record.
- Failed emails never fail or duplicate the underlying booking.
- Administrators can inspect failed deliveries and trigger `POST /api/bookings/<id>/retry-email` directly from the Admin Dashboard.

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and configure:

```env
MONGO_URL=mongodb://localhost:27017
DB_NAME=hallbooking
JWT_SECRET=replace-with-a-strong-random-secret
CORS_ORIGINS=http://localhost:3000

RESEND_API_KEY=re_your_resend_api_key_here
BOOKING_FROM_EMAIL="AISSMS Seminar Hall Booking <bookings@yourdomain.com>"
APP_BASE_URL=http://localhost:3000
ADMIN_EMAIL=admin@yourdomain.com
```

---

## Setting Up Resend & Verifying Your Sending Domain

1. **Create a Resend Account & API Key**
   - Sign in to [Resend](https://resend.com) and go to **API Keys → Create API Key**.
   - Grant **Sending access** (recommended: scoped to your verified domain) and copy the `re_...` key into `RESEND_API_KEY` in `backend/.env`.
   - Note: For quick local sandbox testing before verifying a custom domain, Resend only allows sending from `onboarding@resend.dev` to your own Resend account email address. Production sending to students/faculty requires a verified domain.

2. **Add & Verify Your Sending Domain in Resend**
   - In the Resend dashboard, open **Domains → Add Domain** and enter your domain or subdomain (e.g. `mail.aissmscoe.com` or `aissmscoe.com`; a dedicated subdomain like `bookings.yourdomain.com` isolates reputation cleanly).
   - Resend will generate DNS records to add at your DNS provider (Cloudflare, Route 53, GoDaddy, Namecheap, etc.):
     - **DKIM (`TXT` record):** e.g. `resend._domainkey.<subdomain>` with the public key value provided by Resend (authenticates email signatures).
     - **SPF (`TXT` & `MX` records on the bounce subdomain, e.g. `send.<subdomain>`):** authorizes Amazon SES / Resend mail servers to send on your domain's behalf.
     - **DMARC (`TXT` record, optional/recommended):** `_dmarc.<yourdomain>` (e.g. `v=DMARC1; p=none;`) to improve inbox deliverability.
   - Click **Verify DNS Records** in Resend once DNS propagation completes.
   - Set `BOOKING_FROM_EMAIL` in `backend/.env` to an address on that verified domain, e.g.:
     ```env
     BOOKING_FROM_EMAIL="AISSMS Seminar Hall Booking <bookings@yourdomain.com>"
     ```

3. **Restart the Backend**
   - After editing `backend/.env`, restart Uvicorn (`backend/server.py`) so the new settings take effect.

---

## Running Tests

Run the automated backend & Resend workflow test suite (isolated test database `hallbooking_email_test`, mocked `resend.Emails.send`):

```bash
python -m pytest tests/test_email_notifications.py -v
```

---

## Production Deployment

This repository includes ready-to-use deployment configs:
- **Backend (Render Blueprint):** `render.yaml` (`plan: free`, `rootDir: backend`, minimal `backend/requirements.txt`, Python `3.12.8`, health check `/api/`).
  - Note: Render's **Free** tier blocks outbound SMTP ports (`25`/`465`/`587`). Use `EMAIL_PROVIDER=apps_script` with `backend/google_apps_script.js` (free, sends via Gmail over HTTPS port `443` with no custom domain required), or `EMAIL_PROVIDER=resend` if you verify a custom domain.
- **Frontend (Vercel):** `frontend/vercel.json` (SPA rewrites, security headers, immutable cache for `/assets/`) and `frontend/.npmrc` (`legacy-peer-deps=true`).
- **Database (MongoDB Atlas):** Create an M0 cluster, copy the `mongodb+srv://...` string into `MONGO_URL`, and allow network access (`0.0.0.0/0`).

### Security Behavior in Production
- `POST /api/auth/register` allows creating the **first** administrator on an empty database, then automatically locks down so only authenticated admins (or `ALLOW_ADMIN_REGISTRATION=true`) can add more accounts.
- `GET /api/bookings` redacts email, mobile number, rejection reason, and email logs for unauthenticated calendar requests; authenticated admins receive the full records.
- `GET /api/health` verifies live MongoDB connectivity and reports the active email provider.
