"""
Automated test suite for Resend transactional email notifications,
booking status workflows, conflict protection, and error handling.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Any, Dict, List
from unittest.mock import patch

import pytest
import resend
from fastapi.testclient import TestClient
from pymongo import MongoClient

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

TEST_MONGO_URL = os.environ.get("TEST_MONGO_URL", "mongodb://localhost:27017")
TEST_DB_NAME = "hallbooking_email_test"

# Ensure backend uses the isolated test database and clean Resend settings before import
os.environ["MONGO_URL"] = TEST_MONGO_URL
os.environ["DB_NAME"] = TEST_DB_NAME
os.environ["JWT_SECRET"] = "test-jwt-secret-key-with-at-least-32-bytes-length"
os.environ["RESEND_API_KEY"] = "re_test_mock_key_12345"
os.environ["BOOKING_FROM_EMAIL"] = "AISSMS Hall Booking <bookings@aissmscoe.edu.in>"
os.environ["APP_BASE_URL"] = "http://localhost:3000"
os.environ["ADMIN_EMAIL"] = "admin@aissmscoe.edu.in"

import server  # noqa: E402
import email_service  # noqa: E402


class FakeResendRecorder:
    """In-memory mock replacement for resend.Emails.send."""

    def __init__(self) -> None:
        self.calls: List[Dict[str, Any]] = []
        self.should_fail: bool = False
        self.failure_exc: Exception = RuntimeError("Resend upstream 503 service unavailable")

    def __call__(self, params: Dict[str, Any], options: Dict[str, Any] | None = None) -> Dict[str, Any]:
        if self.should_fail:
            raise self.failure_exc
        call_index = len(self.calls) + 1
        self.calls.append({"params": params, "options": options})
        return {"id": f"re_msg_{call_index:04d}"}


@pytest.fixture(autouse=True)
def reset_test_db_and_env(monkeypatch):
    """Isolate MongoDB test database and configure mock Resend environment per test."""
    monkeypatch.setenv("EMAIL_PROVIDER", "resend")
    monkeypatch.setenv("RESEND_API_KEY", "re_test_mock_key_12345")
    monkeypatch.setenv("BOOKING_FROM_EMAIL", "AISSMS Hall Booking <bookings@aissmscoe.edu.in>")
    monkeypatch.setenv("APP_BASE_URL", "http://localhost:3000")
    monkeypatch.setenv("ADMIN_EMAIL", "admin@aissmscoe.edu.in")

    sync_client = MongoClient(TEST_MONGO_URL, serverSelectionTimeoutMS=5000)
    sync_client.drop_database(TEST_DB_NAME)
    server._RATE_LIMIT_BUCKETS.clear()

    yield sync_client[TEST_DB_NAME]

    sync_client.drop_database(TEST_DB_NAME)
    sync_client.close()


@pytest.fixture()
def client():
    """Provide FastAPI TestClient with Motor bound to the client's portal loop."""
    from motor.motor_asyncio import AsyncIOMotorClient

    server.client = AsyncIOMotorClient(TEST_MONGO_URL, serverSelectionTimeoutMS=5000)
    server.db = server.client[TEST_DB_NAME]
    with TestClient(server.app) as test_client:
        yield test_client


@pytest.fixture()
def admin_headers(client: TestClient) -> Dict[str, str]:
    resp = client.post(
        "/api/auth/register",
        json={
            "email": "admin.tester@aissmscoe.edu.in",
            "password": "StrongPassword!123",
            "name": "Hall Administrator",
        },
    )
    assert resp.status_code == 200, resp.text
    token = resp.json()["token"]
    return {"Authorization": f"Bearer {token}"}


def _sample_booking_payload(**overrides: Any) -> Dict[str, Any]:
    payload: Dict[str, Any] = {
        "hall_name": "CITP Hall",
        "date": "2026-12-28",
        "time_from": "10:00",
        "time_to": "12:00",
        "purpose": "AI & Robotics Guest Lecture",
        "department": "Computer Engineering",
        "booking_type": "faculty",
        "faculty_name": "Dr. Ananya Deshmukh",
        "mobile": "9876543210",
        "email": "ananya.deshmukh@aissmscoe.edu.in",
    }
    payload.update(overrides)
    return payload


def test_1_booking_submission_sends_confirmation_email(client: TestClient, reset_test_db_and_env):
    recorder = FakeResendRecorder()
    with patch.object(resend.Emails, "send", side_effect=recorder):
        resp = client.post("/api/bookings", json=_sample_booking_payload())

    assert resp.status_code == 200, resp.text
    data = resp.json()
    ref_id = data["booking_ref_id"]

    assert data["status"] == "pending"
    assert data["last_email_status"] == "sent"
    assert data["last_email_type"] == "submitted"
    assert data["email_notifications"]["submitted"]["status"] == "sent"
    assert data["email_notifications"]["submitted"]["provider"] == "resend"
    assert data["email_notifications"]["submitted"]["provider_id"] == "re_msg_0001"

    assert len(recorder.calls) == 1
    sent_params = recorder.calls[0]["params"]
    assert sent_params["to"] == ["ananya.deshmukh@aissmscoe.edu.in"]
    assert sent_params["subject"] == f"Seminar Hall Booking Request Received - {ref_id}"

    for expected_snippet in (
        "Dear Dr. Ananya Deshmukh,",
        "Your seminar hall booking request has been successfully submitted.",
        ref_id,
        "ananya.deshmukh@aissmscoe.edu.in",
        "Computer Engineering",
        "CITP Hall",
        "2026-12-28",
        "10:00",
        "12:00",
        "AI & Robotics Guest Lecture",
        "PENDING APPROVAL",
        f"http://localhost:3000/check-status?id={ref_id}",
        "College Seminar Hall Booking System",
    ):
        assert expected_snippet in sent_params["text"]

    assert "PENDING APPROVAL" in sent_params["html"]
    assert "AISSMS College of Engineering" in sent_params["html"]
    assert reset_test_db_and_env.bookings.count_documents({"id": data["id"]}) == 1


def test_2_admin_approval_sends_approval_email_and_records_audit(
    client: TestClient,
    admin_headers: Dict[str, str],
):
    recorder = FakeResendRecorder()
    with patch.object(resend.Emails, "send", side_effect=recorder):
        created = client.post("/api/bookings", json=_sample_booking_payload()).json()
        booking_id = created["id"]
        ref_id = created["booking_ref_id"]

        approve_resp = client.patch(
            f"/api/bookings/{booking_id}/status",
            json={"status": "APPROVED"},
            headers=admin_headers,
        )

    assert approve_resp.status_code == 200, approve_resp.text
    approved = approve_resp.json()
    assert approved["status"] == "approved"
    assert approved["approved_at"] is not None
    assert approved["approved_by"] == {
        "email": "admin.tester@aissmscoe.edu.in",
        "name": "Hall Administrator",
    }
    assert approved["last_email_status"] == "sent"
    assert approved["last_email_type"] == "approved"
    assert approved["email_notifications"]["approved"]["status"] == "sent"

    assert len(recorder.calls) == 2
    sent_params = recorder.calls[1]["params"]
    assert sent_params["subject"] == f"Seminar Hall Booking Approved - {ref_id}"
    for expected_snippet in (
        "Dear Dr. Ananya Deshmukh,",
        "Great news! Your seminar hall booking request has been APPROVED.",
        ref_id,
        "CITP Hall",
        "2026-12-28",
        "10:00",
        "12:00",
        "AI & Robotics Guest Lecture",
        "APPROVED",
    ):
        assert expected_snippet in sent_params["text"]
    assert "APPROVED" in sent_params["html"]


def test_3_admin_rejection_requires_reason_and_sends_rejection_email(
    client: TestClient,
    admin_headers: Dict[str, str],
):
    recorder = FakeResendRecorder()
    with patch.object(resend.Emails, "send", side_effect=recorder):
        created = client.post("/api/bookings", json=_sample_booking_payload()).json()
        booking_id = created["id"]
        ref_id = created["booking_ref_id"]

        # Reject without reason must fail with 400 and send no email
        missing_reason_resp = client.patch(
            f"/api/bookings/{booking_id}/status",
            json={"status": "rejected", "rejection_reason": "   "},
            headers=admin_headers,
        )
        assert missing_reason_resp.status_code == 400
        assert len(recorder.calls) == 1

        reason = "Hall reserved for NAAC Peer Team visit."
        reject_resp = client.patch(
            f"/api/bookings/{booking_id}/status",
            json={"status": "REJECTED", "rejection_reason": reason},
            headers=admin_headers,
        )

    assert reject_resp.status_code == 200, reject_resp.text
    rejected = reject_resp.json()
    assert rejected["status"] == "rejected"
    assert rejected["rejection_reason"] == reason
    assert rejected["rejected_at"] is not None
    assert rejected["rejected_by"] == {
        "email": "admin.tester@aissmscoe.edu.in",
        "name": "Hall Administrator",
    }
    assert rejected["last_email_status"] == "sent"
    assert rejected["last_email_type"] == "rejected"

    assert len(recorder.calls) == 2
    sent_params = recorder.calls[1]["params"]
    assert sent_params["subject"] == f"Seminar Hall Booking Request Rejected - {ref_id}"
    for expected_snippet in (
        "Dear Dr. Ananya Deshmukh,",
        "We regret to inform you that your seminar hall booking request has been REJECTED.",
        ref_id,
        "CITP Hall",
        "2026-12-28",
        "10:00",
        "12:00",
        "AI & Robotics Guest Lecture",
        "REJECTED",
        reason,
    ):
        assert expected_snippet in sent_params["text"]
    assert reason in sent_params["html"]


def test_4_invalid_email_and_missing_booking_details(client: TestClient, reset_test_db_and_env):
    recorder = FakeResendRecorder()
    with patch.object(resend.Emails, "send", side_effect=recorder):
        bad_email_resp = client.post(
            "/api/bookings",
            json=_sample_booking_payload(email="invalid-email-format"),
        )
        assert bad_email_resp.status_code == 422

        blank_purpose_resp = client.post(
            "/api/bookings",
            json=_sample_booking_payload(purpose="   "),
        )
        assert blank_purpose_resp.status_code == 422

        bad_time_resp = client.post(
            "/api/bookings",
            json=_sample_booking_payload(time_from="15:00", time_to="13:00"),
        )
        assert bad_time_resp.status_code == 422

        bad_mobile_resp = client.post(
            "/api/bookings",
            json=_sample_booking_payload(mobile="123"),
        )
        assert bad_mobile_resp.status_code == 422

    assert len(recorder.calls) == 0
    assert reset_test_db_and_env.bookings.count_documents({}) == 0

    # Also verify email_service gracefully handles invalid email / missing details directly
    invalid_delivery = email_service._dispatch_email_sync(
        booking={"id": "x1", "email": "not-an-email", "hall_name": "CITP Hall"},
        event_type="submitted",
    )
    assert invalid_delivery["status"] == "failed"
    assert "Invalid recipient email" in invalid_delivery["error"]

    missing_fields_delivery = email_service._dispatch_email_sync(
        booking={"id": "x2", "email": "valid@example.com"},
        event_type="submitted",
    )
    assert missing_fields_delivery["status"] == "failed"
    assert "Missing required booking details" in missing_fields_delivery["error"]


def test_5_email_failure_does_not_duplicate_and_supports_retry(
    client: TestClient,
    admin_headers: Dict[str, str],
    reset_test_db_and_env,
):
    recorder = FakeResendRecorder()
    recorder.should_fail = True

    with patch.object(resend.Emails, "send", side_effect=recorder):
        create_resp = client.post("/api/bookings", json=_sample_booking_payload())
        assert create_resp.status_code == 200, create_resp.text
        created = create_resp.json()
        booking_id = created["id"]

        assert created["last_email_status"] == "failed"
        assert "503" in created["last_email_error"]
        assert reset_test_db_and_env.bookings.count_documents({}) == 1

        # Approval also persists even if Resend fails
        approve_resp = client.patch(
            f"/api/bookings/{booking_id}/status",
            json={"status": "approved"},
            headers=admin_headers,
        )
        assert approve_resp.status_code == 200, approve_resp.text
        approved = approve_resp.json()
        assert approved["status"] == "approved"
        assert approved["last_email_status"] == "failed"
        assert approved["email_notifications"]["approved"]["attempts"] == 1

        # Recover Resend and retry email without repeating booking action
        recorder.should_fail = False
        retry_resp = client.post(
            f"/api/bookings/{booking_id}/retry-email",
            json={"notification_type": "approved"},
            headers=admin_headers,
        )
        assert retry_resp.status_code == 200, retry_resp.text
        retried = retry_resp.json()
        assert retried["last_email_status"] == "sent"
        assert retried["email_notifications"]["approved"]["status"] == "sent"
        assert retried["email_notifications"]["approved"]["attempts"] == 2
        assert len(recorder.calls) == 1

        # Duplicate retry after successful send is blocked
        duplicate_retry = client.post(
            f"/api/bookings/{booking_id}/retry-email",
            json={"notification_type": "approved"},
            headers=admin_headers,
        )
        assert duplicate_retry.status_code == 409
        assert len(recorder.calls) == 1


def test_6_duplicate_approval_and_rejection_clicks_blocked(
    client: TestClient,
    admin_headers: Dict[str, str],
):
    recorder = FakeResendRecorder()
    with patch.object(resend.Emails, "send", side_effect=recorder):
        b1 = client.post("/api/bookings", json=_sample_booking_payload(date="2026-12-29")).json()
        b2 = client.post("/api/bookings", json=_sample_booking_payload(date="2026-12-30")).json()

        first_approve = client.patch(
            f"/api/bookings/{b1['id']}/status",
            json={"status": "approved"},
            headers=admin_headers,
        )
        assert first_approve.status_code == 200

        second_approve = client.patch(
            f"/api/bookings/{b1['id']}/status",
            json={"status": "approved"},
            headers=admin_headers,
        )
        assert second_approve.status_code == 409

        first_reject = client.patch(
            f"/api/bookings/{b2['id']}/status",
            json={"status": "rejected", "rejection_reason": "Maintenance"},
            headers=admin_headers,
        )
        assert first_reject.status_code == 200

        second_reject = client.patch(
            f"/api/bookings/{b2['id']}/status",
            json={"status": "rejected", "rejection_reason": "Maintenance"},
            headers=admin_headers,
        )
        assert second_reject.status_code == 409

    # Exactly 2 creations + 1 approval + 1 rejection = 4 total emails
    assert len(recorder.calls) == 4


def test_7_unauthorized_admin_actions_blocked(
    client: TestClient,
    admin_headers: Dict[str, str],
):
    recorder = FakeResendRecorder()
    with patch.object(resend.Emails, "send", side_effect=recorder):
        created = client.post("/api/bookings", json=_sample_booking_payload()).json()
        booking_id = created["id"]

        unauth_approve = client.patch(
            f"/api/bookings/{booking_id}/status",
            json={"status": "approved"},
        )
        assert unauth_approve.status_code == 401

        bad_token_reject = client.patch(
            f"/api/bookings/{booking_id}/status",
            json={"status": "rejected", "rejection_reason": "No auth"},
            headers={"Authorization": "Bearer forged.token.value"},
        )
        assert bad_token_reject.status_code == 401

        unauth_retry = client.post(f"/api/bookings/{booking_id}/retry-email")
        assert unauth_retry.status_code == 401

    assert len(recorder.calls) == 1


def test_8_conflicting_approved_booking_prevents_approval(
    client: TestClient,
    admin_headers: Dict[str, str],
    reset_test_db_and_env,
):
    recorder = FakeResendRecorder()
    with patch.object(resend.Emails, "send", side_effect=recorder):
        first = client.post(
            "/api/bookings",
            json=_sample_booking_payload(date="2026-12-31", time_from="10:00", time_to="12:00"),
        ).json()
        assert (
            client.patch(
                f"/api/bookings/{first['id']}/status",
                json={"status": "approved"},
                headers=admin_headers,
            ).status_code
            == 200
        )

        # Simulate a pre-existing overlapping pending request in DB
        conflict_id = "conflict-pending-uuid-001"
        reset_test_db_and_env.bookings.insert_one({
            "id": conflict_id,
            "booking_ref_id": "88",
            "hall_name": "CITP Hall",
            "date": "2026-12-31",
            "time_from": "11:00",
            "time_to": "13:00",
            "purpose": "Overlapping Event",
            "department": "IT",
            "booking_type": "faculty",
            "faculty_name": "Prof. Overlap",
            "other_specification": None,
            "mobile": "9876500000",
            "email": "overlap@aissmscoe.edu.in",
            "status": "pending",
            "created_at": "2026-12-23T00:00:00+00:00",
        })

        conflict_approve = client.patch(
            f"/api/bookings/{conflict_id}/status",
            json={"status": "approved"},
            headers=admin_headers,
        )
        assert conflict_approve.status_code == 409
        assert "conflicts with existing approved booking" in conflict_approve.json()["detail"].lower()

    # Only initial creation + first approval sent
    assert len(recorder.calls) == 2


def test_9_html_escaping_and_missing_resend_config(
    client: TestClient,
    admin_headers: Dict[str, str],
    monkeypatch,
):
    monkeypatch.setenv("RESEND_API_KEY", "")
    resp = client.post(
        "/api/bookings",
        json=_sample_booking_payload(
            purpose="Workshop <script>alert('xss')</script> & Demo",
        ),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["last_email_status"] == "failed"
    assert "RESEND_API_KEY" in data["last_email_error"]

    subject, html_body, _text_body = email_service.build_email_content(
        booking={
            **data,
            "rejection_reason": "<img src=x onerror=alert(1)>",
        },
        event_type="rejected",
        app_base_url="http://localhost:3000",
        admin_email="admin@aissmscoe.edu.in",
    )
    assert data["booking_ref_id"] in subject
    assert "<script>" not in html_body
    assert "&lt;script&gt;alert(&#x27;xss&#x27;)&lt;/script&gt;" in html_body
    assert "<img src=x" not in html_body
    assert "&lt;img src=x onerror=alert(1)&gt;" in html_body


def test_10_resend_sdk_error_auto_retry_and_status_filters(
    client: TestClient,
    admin_headers: Dict[str, str],
):
    sdk_err = resend.exceptions.ResendError(
        code=403,
        message="Domain not verified in Resend",
        error_type="validation_error",
        suggested_action="Verify your sending domain.",
    )
    with patch.object(resend.Emails, "send", side_effect=sdk_err):
        create_resp = client.post("/api/bookings", json=_sample_booking_payload(date="2027-01-05"))
        assert create_resp.status_code == 200
        created = create_resp.json()
        assert created["last_email_status"] == "failed"
        assert "Domain not verified" in created["last_email_error"]

    # Case-insensitive status query works
    pending_list = client.get("/api/bookings?status=PENDING").json()
    assert len(pending_list) == 1
    assert pending_list[0]["id"] == created["id"]

    # Auto-detect failed notification when retry body is omitted
    recorder = FakeResendRecorder()
    with patch.object(resend.Emails, "send", side_effect=recorder):
        retry_resp = client.post(
            f"/api/bookings/{created['id']}/retry-email",
            headers=admin_headers,
        )
        assert retry_resp.status_code == 200
        retried = retry_resp.json()
        assert retried["last_email_status"] == "sent"
        assert retried["email_notifications"]["submitted"]["attempts"] == 2
        assert len(recorder.calls) == 1

    # Edge cases: non-existent booking and invalid status
    assert (
        client.patch(
            "/api/bookings/does-not-exist/status",
            json={"status": "approved"},
            headers=admin_headers,
        ).status_code
        == 404
    )
    assert (
        client.patch(
            f"/api/bookings/{created['id']}/status",
            json={"status": "invalid_status"},
            headers=admin_headers,
        ).status_code
        == 400
    )


def test_11_smtp_provider_submission_approval_rejection_and_retry(
    client: TestClient,
    admin_headers: Dict[str, str],
    monkeypatch,
):
    monkeypatch.setenv("EMAIL_PROVIDER", "auto")
    monkeypatch.setenv("RESEND_API_KEY", "")
    monkeypatch.setenv("BOOKING_FROM_EMAIL", "")
    monkeypatch.setenv("SMTP_HOST", "smtp.gmail.com")
    monkeypatch.setenv("SMTP_PORT", "587")
    monkeypatch.setenv("SMTP_USER", "hallbookingaissms@gmail.com")
    monkeypatch.setenv("SMTP_PASSWORD", "testapppassword12")
    monkeypatch.setenv("SMTP_FROM_NAME", "AISSMS Hall Booking")
    monkeypatch.setenv("SMTP_FROM_EMAIL", "hallbookingaissms@gmail.com")

    sent_messages: List[Dict[str, Any]] = []
    fail_mode = {"fail": False}

    class FakeSMTP:
        def __init__(self, host, port, timeout=15):
            self.host = host
            self.port = port

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def ehlo(self):
            pass

        def starttls(self):
            pass

        def login(self, user, password):
            assert user == "hallbookingaissms@gmail.com"
            assert password == "testapppassword12"

        def sendmail(self, from_addr, to_addrs, raw_msg):
            if fail_mode["fail"]:
                raise RuntimeError("Simulated SMTP temporary error")
            sent_messages.append({"from": from_addr, "to": to_addrs, "raw": raw_msg})

    with patch("email_service.smtplib.SMTP", FakeSMTP):
        created = client.post("/api/bookings", json=_sample_booking_payload(date="2027-02-01")).json()
        assert created["last_email_status"] == "sent"
        assert created["email_notifications"]["submitted"]["provider"] == "smtp"

        fail_mode["fail"] = True
        approved = client.patch(
            f"/api/bookings/{created['id']}/status",
            json={"status": "approved"},
            headers=admin_headers,
        ).json()
        assert approved["status"] == "approved"
        assert approved["last_email_status"] == "failed"
        assert approved["email_notifications"]["approved"]["provider"] == "smtp"

        fail_mode["fail"] = False
        retried = client.post(
            f"/api/bookings/{created['id']}/retry-email",
            headers=admin_headers,
        ).json()
        assert retried["last_email_status"] == "sent"
        assert retried["email_notifications"]["approved"]["attempts"] == 2

    assert len(sent_messages) == 2
    assert sent_messages[0]["to"] == ["ananya.deshmukh@aissmscoe.edu.in"]
    assert sent_messages[1]["to"] == ["ananya.deshmukh@aissmscoe.edu.in"]
    assert "Date:" in sent_messages[0]["raw"]
    assert "Auto-Submitted: auto-generated" in sent_messages[0]["raw"]


def test_12_smtp_transient_retry_permanent_fail_and_refused(monkeypatch):
    import smtplib

    monkeypatch.setenv("EMAIL_PROVIDER", "smtp")
    monkeypatch.setenv("SMTP_HOST", "smtp.gmail.com")
    monkeypatch.setenv("SMTP_PORT", "587")
    monkeypatch.setenv("SMTP_USER", "hallbookingaissms@gmail.com")
    monkeypatch.setenv("SMTP_PASSWORD", "testapppassword12")
    monkeypatch.setenv("SMTP_FROM_NAME", "AISSMS Hall Booking")
    monkeypatch.setenv("SMTP_FROM_EMAIL", "hallbookingaissms@gmail.com")

    sample = _sample_booking_payload(id="smtp-audit-01", booking_ref_id="77")

    # 1. Transient disconnect retries automatically and succeeds on try 2
    attempts = {"count": 0}

    class TransientSMTP:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def ehlo(self):
            pass

        def starttls(self):
            pass

        def login(self, user, password):
            pass

        def sendmail(self, from_addr, to_addrs, raw_msg):
            attempts["count"] += 1
            if attempts["count"] == 1:
                raise smtplib.SMTPServerDisconnected("Connection unexpectedly closed")
            return {}

    with patch("email_service.smtplib.SMTP", TransientSMTP), patch("email_service.time.sleep"):
        res = email_service._dispatch_email_sync(booking=sample, event_type="submitted")
    assert res["status"] == "sent"
    assert attempts["count"] == 2

    # 2. Permanent auth error fails immediately without retries
    auth_attempts = {"count": 0}

    class AuthFailSMTP(TransientSMTP):
        def login(self, user, password):
            auth_attempts["count"] += 1
            raise smtplib.SMTPAuthenticationError(535, b"Bad credentials")

    with patch("email_service.smtplib.SMTP", AuthFailSMTP), patch("email_service.time.sleep"):
        res = email_service._dispatch_email_sync(booking=sample, event_type="submitted")
    assert res["status"] == "failed"
    assert auth_attempts["count"] == 1
    assert "Bad credentials" in res["error"]

    # 3. Non-empty refused dict from sendmail() is treated as failed
    class RefusedSMTP(TransientSMTP):
        def sendmail(self, from_addr, to_addrs, raw_msg):
            return {to_addrs[0]: (550, b"Mailbox unavailable")}

    with patch("email_service.smtplib.SMTP", RefusedSMTP), patch("email_service.time.sleep"):
        res = email_service._dispatch_email_sync(booking=sample, event_type="submitted")
    assert res["status"] == "failed"
    assert "refused recipient" in res["error"].lower()


def test_13_health_register_lockdown_and_bookings_privacy(
    client: TestClient,
    admin_headers: Dict[str, str],
):
    # Health endpoint reports connected DB and active provider
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert health.json()["database"] == "connected"

    # Unauthenticated second admin registration is blocked after bootstrap
    blocked_reg = client.post(
        "/api/auth/register",
        json={
            "email": "intruder@example.com",
            "password": "StrongPassword!123",
            "name": "Intruder",
        },
    )
    assert blocked_reg.status_code == 403

    # Existing authenticated admin CAN register another admin (and short password rejected)
    short_pw = client.post(
        "/api/auth/register",
        json={
            "email": "second@aissmscoe.edu.in",
            "password": "short",
            "name": "Second Admin",
        },
        headers=admin_headers,
    )
    assert short_pw.status_code == 422

    allowed_reg = client.post(
        "/api/auth/register",
        json={
            "email": "second@aissmscoe.edu.in",
            "password": "StrongPassword!456",
            "name": "Second Admin",
        },
        headers=admin_headers,
    )
    assert allowed_reg.status_code == 200

    # Create booking and verify GET /api/bookings redacts PII publicly
    with patch.object(resend.Emails, "send", side_effect=FakeResendRecorder()):
        created = client.post("/api/bookings", json=_sample_booking_payload(date="2027-03-01")).json()

    public_list = client.get("/api/bookings").json()
    assert len(public_list) == 1
    assert public_list[0]["id"] == created["id"]
    assert public_list[0]["email"] is None
    assert public_list[0]["mobile"] is None
    assert public_list[0]["email_notifications"] is None
    assert public_list[0]["purpose"] == created["purpose"]

    # Authenticated admin receives full booking details & email audit metadata
    admin_list = client.get("/api/bookings", headers=admin_headers).json()
    assert len(admin_list) == 1
    assert admin_list[0]["email"] == "ananya.deshmukh@aissmscoe.edu.in"
    assert admin_list[0]["mobile"] == "9876543210"
    assert admin_list[0]["email_notifications"]["submitted"]["status"] == "sent"


def test_14_apps_script_provider_send_errors_retry_and_validation(
    client: TestClient,
    admin_headers: Dict[str, str],
    monkeypatch,
):
    import requests as req_lib

    relay_url = "https://script.google.com/macros/s/AKfycbTestDeploy123/exec"
    monkeypatch.setenv("EMAIL_PROVIDER", "auto")
    monkeypatch.setenv("RESEND_API_KEY", "")
    monkeypatch.setenv("BOOKING_FROM_EMAIL", "")
    monkeypatch.setenv("SMTP_USER", "")
    monkeypatch.setenv("SMTP_PASSWORD", "")
    monkeypatch.setenv("APPS_SCRIPT_URL", relay_url)
    monkeypatch.setenv("APPS_SCRIPT_SECRET", "super-secret-relay-key")

    captured: List[Dict[str, Any]] = []

    class FakeResp:
        def __init__(self, status_code: int, body: Any, content_type: str = "application/json; charset=utf-8"):
            self.status_code = status_code
            self._body = body
            self.headers = {"content-type": content_type}

        def json(self):
            return self._body

    # 1. Invalid URL rejected safely without making HTTP call
    monkeypatch.setenv("APPS_SCRIPT_URL", "http://evil.example.com/hook")
    bad_cfg = email_service._dispatch_email_sync(
        booking=_sample_booking_payload(id="as-bad-1", booking_ref_id="51"),
        event_type="submitted",
    )
    assert bad_cfg["status"] == "failed"
    assert bad_cfg["provider"] == "apps_script"
    assert "script.google.com" in bad_cfg["error"]
    monkeypatch.setenv("APPS_SCRIPT_URL", relay_url)

    # 2. Successful booking send via auto-resolved apps_script
    def fake_ok(url, json=None, timeout=15, allow_redirects=True):
        captured.append({"url": url, "json": json, "timeout": timeout, "allow_redirects": allow_redirects})
        return FakeResp(200, {"ok": True, "id": "gas-uuid-001"})

    with patch("email_service.requests.post", side_effect=fake_ok):
        created = client.post("/api/bookings", json=_sample_booking_payload(date="2027-04-01")).json()
    assert created["last_email_status"] == "sent"
    assert created["email_notifications"]["submitted"]["provider"] == "apps_script"
    assert created["email_notifications"]["submitted"]["provider_id"] == "gas-uuid-001"
    assert len(captured) == 1
    assert captured[0]["url"] == relay_url
    assert captured[0]["json"]["secret"] == "super-secret-relay-key"
    assert captured[0]["json"]["to"] == "ananya.deshmukh@aissmscoe.edu.in"
    assert captured[0]["allow_redirects"] is True

    # 3. Non-JSON HTML response (e.g. forgot 'Who has access: Anyone') gives clear hint
    with patch(
        "email_service.requests.post",
        return_value=FakeResp(200, "<html>login</html>", content_type="text/html; charset=utf-8"),
    ):
        approved = client.patch(
            f"/api/bookings/{created['id']}/status",
            json={"status": "approved"},
            headers=admin_headers,
        ).json()
    assert approved["status"] == "approved"
    assert approved["last_email_status"] == "failed"
    assert "Anyone" in approved["last_email_error"]

    # 4. Retry succeeds after transient ConnectionError
    calls = {"n": 0}

    def fake_flaky(url, json=None, timeout=15, allow_redirects=True):
        calls["n"] += 1
        if calls["n"] == 1:
            raise req_lib.ConnectionError("temporary reset")
        return FakeResp(200, {"ok": True, "id": "gas-uuid-002"})

    with patch("email_service.requests.post", side_effect=fake_flaky), patch("email_service.time.sleep"):
        retried = client.post(
            f"/api/bookings/{created['id']}/retry-email",
            headers=admin_headers,
        ).json()
    assert retried["last_email_status"] == "sent"
    assert retried["email_notifications"]["approved"]["attempts"] == 2
    assert calls["n"] == 2

    # 5. Relay returning ok=false surfaces the error message
    with patch(
        "email_service.requests.post",
        return_value=FakeResp(200, {"ok": False, "error": "Invalid secret"}),
    ):
        bad_secret = email_service._dispatch_email_sync(
            booking=_sample_booking_payload(id="as-bad-2", booking_ref_id="52"),
            event_type="submitted",
        )
    assert bad_secret["status"] == "failed"
    assert "Invalid secret" in bad_secret["error"]


def test_15_past_date_rejected_jwt_expiry_status_masking_and_rate_limit(
    client: TestClient,
    admin_headers: Dict[str, str],
):
    from datetime import datetime, timedelta, timezone
    import jwt as pyjwt

    # 1. Past-date booking is rejected with 422
    past_resp = client.post(
        "/api/bookings",
        json=_sample_booking_payload(date="2020-01-01"),
    )
    assert past_resp.status_code == 422

    # 2. Expired JWT token is rejected with 401
    expired_token = pyjwt.encode(
        {
            "email": "admin.tester@aissmscoe.edu.in",
            "name": "Hall Administrator",
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        server.JWT_SECRET,
        algorithm=server.JWT_ALGORITHM,
    )
    exp_resp = client.get(
        "/api/auth/verify",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert exp_resp.status_code == 401

    # 3. Public status check masks PII while preserving rejection_reason
    with patch.object(resend.Emails, "send", side_effect=FakeResendRecorder()):
        created = client.post("/api/bookings", json=_sample_booking_payload(date="2027-05-01")).json()
        ref_id = created["booking_ref_id"]

    public_check = client.get(f"/api/bookings/check/{ref_id}")
    assert public_check.status_code == 200
    pub = public_check.json()
    assert pub["email"] == "a***@aissmscoe.edu.in"
    assert pub["mobile"] == "******3210"
    assert pub["email_notifications"] is None

    admin_check = client.get(f"/api/bookings/check/{ref_id}", headers=admin_headers)
    assert admin_check.status_code == 200
    assert admin_check.json()["email"] == "ananya.deshmukh@aissmscoe.edu.in"

    # 4. Login rate limiter blocks excessive brute-force attempts with 429
    for _ in range(20):
        r = client.post(
            "/api/auth/login",
            json={"email": "admin.tester@aissmscoe.edu.in", "password": "wrong-password"},
        )
        assert r.status_code == 401
    limited = client.post(
        "/api/auth/login",
        json={"email": "admin.tester@aissmscoe.edu.in", "password": "wrong-password"},
    )
    assert limited.status_code == 429


def test_16_reply_to_omitted_when_same_as_sender_and_clean_html():
    assert (
        email_service._optional_reply_to(
            {"admin_email": "hallbookingaissms@gmail.com"},
            "HALLBOOKINGAISSMS@gmail.com",
        )
        is None
    )
    assert (
        email_service._optional_reply_to(
            {"admin_email": "principal@aissmscoe.com"},
            "hallbookingaissms@gmail.com",
        )
        == "principal@aissmscoe.com"
    )
    assert email_service._optional_reply_to({"admin_email": "bad-email"}, "a@b.com") is None

    sample = _sample_booking_payload(id="html-clean-01", booking_ref_id="42")
    _subj, html_body, text_body = email_service.build_email_content(
        booking=sample,
        event_type="submitted",
        app_base_url="https://aissmshallbooking.vercel.app",
        admin_email="hallbookingaissms@gmail.com",
    )
    assert "box-shadow" not in html_body
    assert "https://aissmshallbooking.vercel.app/check-status?id=42" in html_body
    assert "https://aissmshallbooking.vercel.app/check-status?id=42" in text_body
    assert "View Booking Status Online" not in html_body


def test_17_update_validation_conflicts_date_query_and_security_headers(
    client: TestClient,
    admin_headers: Dict[str, str],
):
    # 1. Security headers present on API responses
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.headers.get("x-content-type-options") == "nosniff"
    assert health.headers.get("x-frame-options") == "DENY"
    assert health.headers.get("referrer-policy") == "strict-origin-when-cross-origin"

    # 2. Invalid date query parameter rejected with 400
    assert client.get("/api/bookings/availability?date=not-a-date").status_code == 400
    assert client.get("/api/bookings?date=2027/01/01").status_code == 400

    # 3. Excessively long fields rejected with 422
    assert client.post("/api/bookings", json=_sample_booking_payload(purpose="A" * 1001)).status_code == 422
    assert client.post("/api/bookings", json=_sample_booking_payload(faculty_name="B" * 121)).status_code == 422

    # 4. PUT /api/bookings/{id} validates fields and prevents conflicting time updates
    with patch.object(resend.Emails, "send", side_effect=FakeResendRecorder()):
        b1 = client.post(
            "/api/bookings",
            json=_sample_booking_payload(date="2027-06-10", time_from="09:00", time_to="11:00"),
        ).json()
        b2 = client.post(
            "/api/bookings",
            json=_sample_booking_payload(date="2027-06-10", time_from="13:00", time_to="15:00"),
        ).json()

    assert (
        client.put(
            f"/api/bookings/{b2['id']}",
            json={"purpose": "   "},
            headers=admin_headers,
        ).status_code
        == 422
    )
    assert (
        client.put(
            f"/api/bookings/{b2['id']}",
            json={"date": "bad-date"},
            headers=admin_headers,
        ).status_code
        == 422
    )
    # Conflict with b1 must return 409
    conflict_put = client.put(
        f"/api/bookings/{b2['id']}",
        json={"time_from": "10:00", "time_to": "12:00"},
        headers=admin_headers,
    )
    assert conflict_put.status_code == 409
    assert "conflicts" in conflict_put.json()["detail"].lower()

    # Non-conflicting adjacent slot update succeeds
    ok_put = client.put(
        f"/api/bookings/{b2['id']}",
        json={"time_from": "11:00", "time_to": "13:00", "purpose": "Updated Adjacent Session"},
        headers=admin_headers,
    )
    assert ok_put.status_code == 200
    assert ok_put.json()["time_from"] == "11:00"
    assert ok_put.json()["purpose"] == "Updated Adjacent Session"

    # Unauthenticated export blocked, authenticated export neutralizes Excel formula injection
    assert client.get("/api/bookings/export").status_code == 401
    assert (
        client.put(
            f"/api/bookings/{b1['id']}",
            json={"purpose": "=SUM(A1:A2)"},
            headers=admin_headers,
        ).status_code
        == 200
    )
    export_resp = client.get("/api/bookings/export", headers=admin_headers)
    assert export_resp.status_code == 200
    from io import BytesIO
    from openpyxl import load_workbook

    wb = load_workbook(BytesIO(export_resp.content))
    ws = wb.active
    purposes = [ws.cell(row=r, column=10).value for r in range(2, ws.max_row + 1)]
    assert "'=SUM(A1:A2)" in purposes


def test_18_resend_transient_retry_reuses_same_idempotency_key():
    calls: List[Dict[str, Any]] = []

    def flaky_send(params, options=None):
        calls.append({"params": params, "options": options})
        if len(calls) == 1:
            raise ConnectionError("temporary network blip")
        return {"id": "re_retry_ok_001"}

    sample = _sample_booking_payload(id="resend-idem-01", booking_ref_id="64")
    with patch.object(resend.Emails, "send", side_effect=flaky_send), patch("email_service.time.sleep"):
        res = email_service._dispatch_email_sync(booking=sample, event_type="submitted", attempt=1)

    assert res["status"] == "sent"
    assert res["provider_id"] == "re_retry_ok_001"
    assert len(calls) == 2
    assert calls[0]["options"]["idempotency_key"] == calls[1]["options"]["idempotency_key"]
    assert "hallbooking-resend-idem-01-submitted-attempt-1" == calls[0]["options"]["idempotency_key"]





