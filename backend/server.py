from collections import defaultdict
from contextlib import asynccontextmanager
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Header, Body, Request
from fastapi.responses import JSONResponse, StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ReturnDocument
import os
import re
import time
import uuid
import logging
import certifi
from pathlib import Path
from pydantic import BaseModel, ConfigDict, EmailStr, field_validator, model_validator
from typing import Any, Dict, List, Optional
from datetime import datetime, timedelta, timezone
import bcrypt
import jwt
from io import BytesIO
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

# Load .env BEFORE importing email_service without clobbering runtime env vars
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env", override=False)

from email_service import (
    _resolve_provider,
    get_email_config,
    send_booking_confirmation,
    send_booking_notification,
    send_booking_status_update,
)

# MongoDB connection
mongo_url = os.environ["MONGO_URL"]
use_tls = (
    mongo_url.startswith("mongodb+srv://")
    or "ssl=true" in mongo_url.lower()
    or "tls=true" in mongo_url.lower()
)
client_kwargs: Dict[str, Any] = {"serverSelectionTimeoutMS": 5000}
if use_tls:
    client_kwargs["tlsCAFile"] = certifi.where()

client = AsyncIOMotorClient(mongo_url, **client_kwargs)
db = client[os.environ["DB_NAME"]]

# JWT and Password
_DEFAULT_JWT_SECRET = "your-secret-key-change-in-production"
JWT_SECRET = os.environ.get("JWT_SECRET", _DEFAULT_JWT_SECRET)
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = int(os.environ.get("JWT_EXPIRE_HOURS", "24"))
IST_TZ = timezone(timedelta(hours=5, minutes=30))

# Configure logging early so startup checks log properly
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)

# Lightweight in-memory sliding-window rate limiter for sensitive endpoints
_RATE_LIMIT_BUCKETS: Dict[str, List[float]] = defaultdict(list)

# Create the main app with lifespan handler to ensure indexes and close MongoDB cleanly
@asynccontextmanager
async def lifespan(_app: FastAPI):
    if JWT_SECRET == _DEFAULT_JWT_SECRET or len(JWT_SECRET) < 16:
        logger.warning(
            "JWT_SECRET is using a weak or default value. Set a strong random JWT_SECRET in production."
        )
    try:
        await db.admins.create_index("email", unique=True)
        await db.bookings.create_index("id", unique=True)
        await db.bookings.create_index([("hall_name", 1), ("date", 1), ("status", 1)])
        await db.bookings.create_index([("booking_ref_id", 1), ("created_at", -1)])
        await db.bookings.create_index([("created_at", -1)])
    except Exception as exc:
        logger.warning("Skipping index initialization during startup: %s", exc)
    yield
    client.close()


app = FastAPI(lifespan=lifespan)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception):
    logger.exception("Unhandled server exception: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error. Please try again later."},
    )


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

ACTIVE_BOOKING_STATUSES = ["pending", "approved", "PENDING", "APPROVED"]
APPROVED_BOOKING_STATUSES = ["approved", "APPROVED"]


# Models
class AdminCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if len(value) < 8:
            raise ValueError("Password must be at least 8 characters long")
        return value

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        text = value.strip()
        if not text:
            raise ValueError("name is required and cannot be empty")
        if len(text) > 120:
            raise ValueError("name must be 120 characters or fewer")
        return text


class AdminLogin(BaseModel):
    email: EmailStr
    password: str


class AdminResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    email: str
    name: str


class BookingCreate(BaseModel):
    hall_name: str
    date: str  # YYYY-MM-DD format
    time_from: str  # HH:MM format
    time_to: str  # HH:MM format
    purpose: str
    department: str
    booking_type: str  # "faculty", "club", or "other"
    faculty_name: str
    other_specification: Optional[str] = None
    mobile: str
    email: EmailStr

    @field_validator(
        "hall_name",
        "purpose",
        "department",
        "faculty_name",
        mode="before",
    )
    @classmethod
    def require_non_empty(cls, value: Any, info) -> str:
        text = str(value or "").strip()
        if not text:
            raise ValueError(f"{info.field_name} is required and cannot be empty")
        max_lengths = {
            "hall_name": 100,
            "purpose": 1000,
            "department": 120,
            "faculty_name": 120,
        }
        max_len = max_lengths.get(info.field_name, 500)
        if len(text) > max_len:
            raise ValueError(f"{info.field_name} must be {max_len} characters or fewer")
        return text

    @field_validator("date")
    @classmethod
    def validate_date(cls, value: str) -> str:
        text = value.strip()
        try:
            parsed = datetime.strptime(text, "%Y-%m-%d").date()
        except ValueError as exc:
            raise ValueError("date must be in YYYY-MM-DD format") from exc
        if parsed < datetime.now(IST_TZ).date():
            raise ValueError("Booking date cannot be in the past")
        return text

    @field_validator("time_from", "time_to")
    @classmethod
    def validate_time(cls, value: str, info) -> str:
        text = value.strip()
        if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", text):
            raise ValueError(f"{info.field_name} must be in HH:MM 24-hour format")
        return text

    @field_validator("booking_type")
    @classmethod
    def validate_booking_type(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in {"faculty", "club", "other"}:
            raise ValueError("booking_type must be one of: faculty, club, other")
        return normalized

    @field_validator("mobile")
    @classmethod
    def validate_mobile(cls, value: str) -> str:
        raw = value.strip()
        digits = re.sub(r"[\s\-\+\(\)]", "", raw)
        if not re.fullmatch(r"\d{10,15}", digits):
            raise ValueError("mobile must be a valid 10 to 15 digit phone number")
        return raw

    @field_validator("other_specification", mode="before")
    @classmethod
    def strip_optional_spec(cls, value: Any) -> Optional[str]:
        if value is None:
            return None
        text = str(value).strip()
        if len(text) > 250:
            raise ValueError("other_specification must be 250 characters or fewer")
        return text or None

    @model_validator(mode="after")
    def validate_time_range(self) -> "BookingCreate":
        if self.time_from >= self.time_to:
            raise ValueError("time_to must be later than time_from")
        return self


class BookingResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    booking_ref_id: str  # 2-digit reference ID
    hall_name: str
    date: str
    time_from: str
    time_to: str
    purpose: str
    department: str
    booking_type: str = "faculty"  # Default to faculty for backward compatibility
    faculty_name: str
    other_specification: Optional[str] = None
    mobile: Optional[str] = None
    email: Optional[str] = None
    status: str
    created_at: str
    rejection_reason: Optional[str] = None
    approved_at: Optional[str] = None
    approved_by: Optional[Dict[str, Optional[str]]] = None
    rejected_at: Optional[str] = None
    rejected_by: Optional[Dict[str, Optional[str]]] = None
    email_notifications: Optional[Dict[str, Any]] = None
    last_email_status: Optional[str] = None
    last_email_type: Optional[str] = None
    last_email_error: Optional[str] = None
    last_email_at: Optional[str] = None


class BookingStatusUpdate(BaseModel):
    status: str  # "approved" or "rejected" (case-insensitive)
    rejection_reason: Optional[str] = None

    @field_validator("rejection_reason", mode="before")
    @classmethod
    def validate_rejection_reason(cls, value: Any) -> Optional[str]:
        if value is None:
            return None
        text = str(value).strip()
        if len(text) > 500:
            raise ValueError("rejection_reason must be 500 characters or fewer")
        return text or None


class EmailRetryRequest(BaseModel):
    notification_type: Optional[str] = None  # "submitted" | "approved" | "rejected"


class BookingUpdate(BaseModel):
    hall_name: Optional[str] = None
    date: Optional[str] = None
    time_from: Optional[str] = None
    time_to: Optional[str] = None
    purpose: Optional[str] = None
    department: Optional[str] = None
    booking_type: Optional[str] = None
    faculty_name: Optional[str] = None
    other_specification: Optional[str] = None
    mobile: Optional[str] = None
    email: Optional[EmailStr] = None

    @field_validator("hall_name", "purpose", "department", "faculty_name", mode="before")
    @classmethod
    def validate_non_empty_if_provided(cls, value: Any, info) -> Optional[str]:
        if value is None:
            return None
        text = str(value).strip()
        if not text:
            raise ValueError(f"{info.field_name} cannot be empty")
        max_lengths = {
            "hall_name": 100,
            "purpose": 1000,
            "department": 120,
            "faculty_name": 120,
        }
        max_len = max_lengths.get(info.field_name, 500)
        if len(text) > max_len:
            raise ValueError(f"{info.field_name} must be {max_len} characters or fewer")
        return text

    @field_validator("date")
    @classmethod
    def validate_optional_date(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        text = value.strip()
        try:
            datetime.strptime(text, "%Y-%m-%d").date()
        except ValueError as exc:
            raise ValueError("date must be in YYYY-MM-DD format") from exc
        return text

    @field_validator("time_from", "time_to")
    @classmethod
    def validate_optional_time(cls, value: Optional[str], info) -> Optional[str]:
        if value is None:
            return None
        text = value.strip()
        if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", text):
            raise ValueError(f"{info.field_name} must be in HH:MM 24-hour format")
        return text

    @field_validator("booking_type")
    @classmethod
    def validate_optional_booking_type(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        normalized = value.strip().lower()
        if normalized not in {"faculty", "club", "other"}:
            raise ValueError("booking_type must be one of: faculty, club, other")
        return normalized

    @field_validator("mobile")
    @classmethod
    def validate_optional_mobile(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        raw = value.strip()
        digits = re.sub(r"[\s\-\+\(\)]", "", raw)
        if not re.fullmatch(r"\d{10,15}", digits):
            raise ValueError("mobile must be a valid 10 to 15 digit phone number")
        return raw

    @field_validator("other_specification", mode="before")
    @classmethod
    def validate_optional_spec(cls, value: Any) -> Optional[str]:
        if value is None:
            return None
        text = str(value).strip()
        if len(text) > 250:
            raise ValueError("other_specification must be 250 characters or fewer")
        return text or None


# Auth Helpers
def verify_password(plain_password, hashed_password):
    return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))


def get_password_hash(password):
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def create_access_token(data: dict):
    now = datetime.now(timezone.utc)
    payload = {
        **data,
        "iat": now,
        "exp": now + timedelta(hours=JWT_EXPIRE_HOURS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _enforce_rate_limit(request: Request, bucket: str, limit: int, window_seconds: int = 300) -> None:
    if os.environ.get("DISABLE_RATE_LIMIT", "").strip().lower() == "true":
        return
    now = time.monotonic()
    key = f"{bucket}:{_client_ip(request)}"
    recent = [ts for ts in _RATE_LIMIT_BUCKETS[key] if now - ts < window_seconds]
    if len(recent) >= limit:
        _RATE_LIMIT_BUCKETS[key] = recent
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Please wait a few minutes and try again.",
        )
    recent.append(now)
    _RATE_LIMIT_BUCKETS[key] = recent


def verify_token(token: str):
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload
    except Exception:
        return None


async def get_current_admin(authorization: str = Header(None, alias="Authorization")):
    if not authorization:
        raise HTTPException(status_code=401, detail="Authorization header missing")

    try:
        token = authorization.replace("Bearer ", "")
        payload = verify_token(token)
        if not payload:
            raise HTTPException(status_code=401, detail="Invalid token")

        email = payload.get("email")
        admin = await db.admins.find_one({"email": email}, {"_id": 0})
        if not admin:
            raise HTTPException(status_code=401, detail="Admin not found")

        return admin
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=401, detail="Unauthorized")


async def get_optional_admin(authorization: Optional[str] = Header(None, alias="Authorization")):
    """Return the authenticated admin record if a valid Bearer token is provided, else None."""
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.replace("Bearer ", "", 1).strip()
    if not token:
        return None
    payload = verify_token(token)
    if not payload:
        return None
    email = payload.get("email")
    if not email:
        return None
    return await db.admins.find_one({"email": email}, {"_id": 0})


def _mask_email(email: Optional[str]) -> Optional[str]:
    if not email or "@" not in email:
        return None
    local, domain = email.split("@", 1)
    prefix = local[0] if local else "*"
    return f"{prefix}***@{domain}"


def _mask_mobile(mobile: Optional[str]) -> Optional[str]:
    if not mobile:
        return None
    digits = str(mobile).strip()
    if len(digits) <= 4:
        return "*" * len(digits)
    return ("*" * (len(digits) - 4)) + digits[-4:]


def _redact_booking_for_public(doc: Dict[str, Any]) -> Dict[str, Any]:
    """Strip personal contact details and admin/email metadata for unauthenticated list responses."""
    public_doc = dict(doc)
    for field in (
        "email",
        "mobile",
        "rejection_reason",
        "approved_by",
        "rejected_by",
        "email_notifications",
        "last_email_status",
        "last_email_type",
        "last_email_error",
        "last_email_at",
    ):
        public_doc[field] = None
    return public_doc


def _redact_booking_for_status_check(doc: Dict[str, Any]) -> Dict[str, Any]:
    """Mask contact info and hide internal audit/email logs on public status lookup."""
    safe_doc = dict(doc)
    safe_doc["email"] = _mask_email(doc.get("email"))
    safe_doc["mobile"] = _mask_mobile(doc.get("mobile"))
    for field in (
        "approved_by",
        "rejected_by",
        "email_notifications",
        "last_email_status",
        "last_email_type",
        "last_email_error",
        "last_email_at",
    ):
        safe_doc[field] = None
    return safe_doc


def _sanitize_excel_cell(value: Any) -> Any:
    """Neutralize Excel formula injection prefixes on user-supplied text values."""
    if not isinstance(value, str):
        return value
    if value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value


def _validate_date_query(date_str: str) -> str:
    text = date_str.strip()
    try:
        datetime.strptime(text, "%Y-%m-%d").date()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="date must be in YYYY-MM-DD format") from exc
    return text


def _email_tracking_patch(notification_type: str, delivery: Dict[str, Any]) -> Dict[str, Any]:
    return {
        f"email_notifications.{notification_type}": delivery,
        "last_email_status": delivery.get("status"),
        "last_email_type": notification_type,
        "last_email_error": delivery.get("error"),
        "last_email_at": delivery.get("sent_at") or delivery.get("last_attempt_at"),
    }


# Routes
@api_router.get("/")
async def root():
    return {"message": "AISSMS CoE Seminar Hall Booking API"}


@api_router.get("/health")
async def health_check():
    """Readiness check verifying MongoDB connectivity and active email provider."""
    cfg = get_email_config()
    provider = _resolve_provider(cfg)
    try:
        await db.command("ping")
        return {
            "status": "ok",
            "database": "connected",
            "email_provider": provider,
        }
    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Database connection unavailable",
        )


# Admin Auth Routes
@api_router.post("/auth/register")
async def register_admin(
    request: Request,
    admin: AdminCreate,
    authorization: Optional[str] = Header(None, alias="Authorization"),
):
    _enforce_rate_limit(request, "auth_register", limit=15, window_seconds=300)
    normalized_email = str(admin.email).strip().lower()
    allow_open = os.environ.get("ALLOW_ADMIN_REGISTRATION", "false").strip().lower() == "true"
    admin_count = await db.admins.count_documents({})

    # Allow first-time bootstrap on an empty database; afterward require an existing admin
    # unless ALLOW_ADMIN_REGISTRATION=true is explicitly enabled.
    if admin_count > 0 and not allow_open:
        caller = await get_optional_admin(authorization)
        if not caller:
            raise HTTPException(
                status_code=403,
                detail="Admin registration is closed. Sign in as an existing administrator to create another account.",
            )

    existing = await db.admins.find_one({"email": normalized_email})
    if existing:
        raise HTTPException(status_code=400, detail="Admin already exists")

    hashed_password = get_password_hash(admin.password)
    admin_doc = {
        "email": normalized_email,
        "password": hashed_password,
        "name": admin.name,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    await db.admins.insert_one(admin_doc)

    token = create_access_token({"email": normalized_email, "name": admin.name})
    return {"token": token, "admin": {"email": normalized_email, "name": admin.name}}


@api_router.post("/auth/login")
async def login_admin(request: Request, credentials: AdminLogin):
    _enforce_rate_limit(request, "auth_login", limit=20, window_seconds=300)
    normalized_email = str(credentials.email).strip().lower()
    admin = await db.admins.find_one({"email": normalized_email}, {"_id": 0})
    if not admin:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    if not verify_password(credentials.password, admin["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token({"email": admin["email"], "name": admin["name"]})
    return {"token": token, "admin": {"email": admin["email"], "name": admin["name"]}}


@api_router.get("/auth/verify")
async def verify_auth(admin=Depends(get_current_admin)):
    return {"admin": {"email": admin["email"], "name": admin["name"]}}


# Booking Routes
@api_router.post("/bookings", response_model=BookingResponse)
async def create_booking(request: Request, booking: BookingCreate):
    _enforce_rate_limit(request, "create_booking", limit=25, window_seconds=300)
    # Check for conflicts with active (pending or approved) bookings
    conflicts = await db.bookings.find_one({
        "hall_name": booking.hall_name,
        "date": booking.date,
        "time_from": {"$lt": booking.time_to},
        "time_to": {"$gt": booking.time_from},
        "status": {"$in": ACTIVE_BOOKING_STATUSES},
    })

    if conflicts:
        raise HTTPException(status_code=400, detail="Time slot already booked")

    # Generate unique 2-digit booking reference ID for today without colliding after deletions
    today = datetime.now(timezone.utc).date().isoformat()
    today_docs = await db.bookings.find(
        {"created_at": {"$regex": f"^{today}"}},
        {"_id": 0, "booking_ref_id": 1},
    ).to_list(200)
    used_refs = {str(d.get("booking_ref_id") or "") for d in today_docs}
    candidate_num = (len(today_docs) + 1) % 100
    booking_ref_id = str(candidate_num).zfill(2)
    for _ in range(100):
        if booking_ref_id not in used_refs:
            break
        candidate_num = (candidate_num + 1) % 100
        booking_ref_id = str(candidate_num).zfill(2)

    booking_id = str(uuid.uuid4())
    booking_doc: Dict[str, Any] = {
        "id": booking_id,
        "booking_ref_id": booking_ref_id,
        **booking.model_dump(),
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "rejection_reason": None,
        "approved_at": None,
        "approved_by": None,
        "rejected_at": None,
        "rejected_by": None,
        "email_notifications": {},
        "last_email_status": None,
        "last_email_type": None,
        "last_email_error": None,
        "last_email_at": None,
    }

    # Save booking FIRST so email failure can never create duplicates
    created_at_iso = booking_doc["created_at"]
    await db.bookings.insert_one(booking_doc)

    # Race-condition safeguard: verify no earlier overlapping active booking won concurrently
    race_conflict = await db.bookings.find_one(
        {
            "id": {"$ne": booking_id},
            "hall_name": booking.hall_name,
            "date": booking.date,
            "time_from": {"$lt": booking.time_to},
            "time_to": {"$gt": booking.time_from},
            "status": {"$in": ACTIVE_BOOKING_STATUSES},
            "$or": [
                {"created_at": {"$lt": created_at_iso}},
                {"created_at": created_at_iso, "id": {"$lt": booking_id}},
            ],
        },
        {"_id": 0, "id": 1},
    )
    if race_conflict:
        await db.bookings.delete_one({"id": booking_id})
        raise HTTPException(status_code=409, detail="Time slot already booked")

    # Dispatch submission email after DB write and persist delivery metadata
    delivery = await send_booking_confirmation(booking_doc, attempt=1)
    updated_doc = await db.bookings.find_one_and_update(
        {"id": booking_id},
        {"$set": _email_tracking_patch("submitted", delivery)},
        return_document=ReturnDocument.AFTER,
        projection={"_id": 0},
    )

    return BookingResponse(**(updated_doc or booking_doc))


@api_router.get("/bookings", response_model=List[BookingResponse])
async def get_bookings(
    status: Optional[str] = None,
    date: Optional[str] = None,
    authorization: Optional[str] = Header(None, alias="Authorization"),
):
    query: Dict[str, Any] = {}
    if status:
        normalized = status.strip().lower()
        query["status"] = {"$in": [normalized, normalized.upper()]}
    if date:
        query["date"] = _validate_date_query(date)

    bookings = await db.bookings.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    admin = await get_optional_admin(authorization)
    if admin:
        return [BookingResponse(**b) for b in bookings]
    return [BookingResponse(**_redact_booking_for_public(b)) for b in bookings]


@api_router.get("/bookings/check/{ref_id}", response_model=BookingResponse)
async def check_booking_status(
    ref_id: str,
    authorization: Optional[str] = Header(None, alias="Authorization"),
):
    if len(ref_id) != 2 or not ref_id.isdigit():
        raise HTTPException(status_code=400, detail="Invalid booking reference ID. Must be 2 digits.")

    booking = await db.bookings.find_one(
        {"booking_ref_id": ref_id},
        {"_id": 0},
        sort=[("created_at", -1)],
    )

    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found with this reference ID")

    admin = await get_optional_admin(authorization)
    if admin:
        return BookingResponse(**booking)
    return BookingResponse(**_redact_booking_for_status_check(booking))


@api_router.get("/bookings/availability")
async def get_availability(date: str):
    valid_date = _validate_date_query(date)
    bookings = await db.bookings.find(
        {"date": valid_date, "status": {"$in": ACTIVE_BOOKING_STATUSES}},
        {"_id": 0, "time_from": 1, "time_to": 1, "status": 1},
    ).to_list(100)

    return {"date": valid_date, "booked_slots": bookings}


@api_router.patch("/bookings/{booking_id}/status", response_model=BookingResponse)
async def update_booking_status(
    booking_id: str,
    status_update: BookingStatusUpdate,
    admin=Depends(get_current_admin),
):
    target_status = status_update.status.strip().lower()
    if target_status not in ("approved", "rejected"):
        raise HTTPException(status_code=400, detail="Invalid status. Must be approved or rejected.")

    rejection_reason = (status_update.rejection_reason or "").strip() or None
    if target_status == "rejected" and not rejection_reason:
        raise HTTPException(
            status_code=400,
            detail="Rejection reason is required when rejecting a booking.",
        )

    existing = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Booking not found")

    current_status = str(existing.get("status") or "").strip().lower()
    if current_status == target_status:
        raise HTTPException(
            status_code=409,
            detail=f"Booking is already {target_status}. Duplicate action blocked.",
        )

    # Check conflicts against existing APPROVED bookings before approving
    if target_status == "approved":
        conflict = await db.bookings.find_one(
            {
                "id": {"$ne": booking_id},
                "hall_name": existing["hall_name"],
                "date": existing["date"],
                "status": {"$in": APPROVED_BOOKING_STATUSES},
                "time_from": {"$lt": existing["time_to"]},
                "time_to": {"$gt": existing["time_from"]},
            },
            {"_id": 0},
        )
        if conflict:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Cannot approve: conflicts with existing approved booking "
                    f"#{conflict.get('booking_ref_id', '')} "
                    f"({conflict.get('time_from')} - {conflict.get('time_to')})."
                ),
            )

    now_iso = datetime.now(timezone.utc).isoformat()
    admin_meta = {"email": admin.get("email"), "name": admin.get("name")}

    update_fields: Dict[str, Any] = {"status": target_status}
    if target_status == "approved":
        update_fields.update({
            "approved_at": now_iso,
            "approved_by": admin_meta,
            "rejected_at": None,
            "rejected_by": None,
            "rejection_reason": None,
        })
    else:
        update_fields.update({
            "rejected_at": now_iso,
            "rejected_by": admin_meta,
            "rejection_reason": rejection_reason,
            "approved_at": None,
            "approved_by": None,
        })

    # Atomic optimistic lock on exact current DB status prevents duplicate emails on concurrent clicks
    updated_booking = await db.bookings.find_one_and_update(
        {"id": booking_id, "status": existing["status"]},
        {"$set": update_fields},
        return_document=ReturnDocument.AFTER,
        projection={"_id": 0},
    )
    if not updated_booking:
        raise HTTPException(
            status_code=409,
            detail="Booking status changed concurrently. Please refresh and try again.",
        )

    # Post-update race safeguard for concurrent approvals on standalone or replica MongoDB
    if target_status == "approved":
        race_conflict = await db.bookings.find_one(
            {
                "id": {"$ne": booking_id},
                "hall_name": existing["hall_name"],
                "date": existing["date"],
                "status": {"$in": APPROVED_BOOKING_STATUSES},
                "time_from": {"$lt": existing["time_to"]},
                "time_to": {"$gt": existing["time_from"]},
                "$or": [
                    {"approved_at": {"$lt": now_iso}},
                    {"approved_at": now_iso, "id": {"$lt": booking_id}},
                ],
            },
            {"_id": 0, "booking_ref_id": 1, "time_from": 1, "time_to": 1},
        )
        if race_conflict:
            await db.bookings.update_one(
                {"id": booking_id},
                {
                    "$set": {
                        "status": existing["status"],
                        "approved_at": existing.get("approved_at"),
                        "approved_by": existing.get("approved_by"),
                        "rejected_at": existing.get("rejected_at"),
                        "rejected_by": existing.get("rejected_by"),
                        "rejection_reason": existing.get("rejection_reason"),
                    }
                },
            )
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Cannot approve: conflicts with existing approved booking "
                    f"#{race_conflict.get('booking_ref_id', '')} "
                    f"({race_conflict.get('time_from')} - {race_conflict.get('time_to')})."
                ),
            )

    existing_notifications = existing.get("email_notifications") or {}
    prev_attempts = int((existing_notifications.get(target_status) or {}).get("attempts") or 0)

    # Send notification only after successful status persistence
    delivery = await send_booking_status_update(
        updated_booking,
        target_status,
        attempt=prev_attempts + 1,
    )

    final_booking = await db.bookings.find_one_and_update(
        {"id": booking_id},
        {"$set": _email_tracking_patch(target_status, delivery)},
        return_document=ReturnDocument.AFTER,
        projection={"_id": 0},
    )

    return BookingResponse(**(final_booking or updated_booking))


@api_router.post("/bookings/{booking_id}/retry-email", response_model=BookingResponse)
async def retry_booking_email(
    booking_id: str,
    retry_req: Optional[EmailRetryRequest] = Body(default=None),
    admin=Depends(get_current_admin),
):
    booking = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    current_status = str(booking.get("status") or "pending").strip().lower()
    notifications = booking.get("email_notifications") or {}

    if retry_req and retry_req.notification_type:
        event_type = retry_req.notification_type.strip().lower()
    else:
        last_type = str(booking.get("last_email_type") or "").strip().lower()
        if last_type in ("submitted", "approved", "rejected") and (
            notifications.get(last_type, {}).get("status") == "failed"
        ):
            event_type = last_type
        else:
            event_type = "submitted" if current_status == "pending" else current_status

    if event_type not in ("submitted", "approved", "rejected"):
        raise HTTPException(status_code=400, detail="Invalid notification_type")

    if event_type == "approved" and current_status != "approved":
        raise HTTPException(status_code=400, detail="Cannot send approved email when booking is not approved.")
    if event_type == "rejected" and current_status != "rejected":
        raise HTTPException(status_code=400, detail="Cannot send rejected email when booking is not rejected.")

    existing_record = notifications.get(event_type) or {}
    if existing_record.get("status") == "sent":
        raise HTTPException(
            status_code=409,
            detail=f"The '{event_type}' email notification has already been sent.",
        )

    attempt = int(existing_record.get("attempts") or 0) + 1
    delivery = await send_booking_notification(booking, event_type, attempt=attempt)

    updated = await db.bookings.find_one_and_update(
        {"id": booking_id},
        {"$set": _email_tracking_patch(event_type, delivery)},
        return_document=ReturnDocument.AFTER,
        projection={"_id": 0},
    )

    return BookingResponse(**(updated or booking))


@api_router.put("/bookings/{booking_id}", response_model=BookingResponse)
async def update_booking(
    booking_id: str,
    booking_update: BookingUpdate,
    admin=Depends(get_current_admin),
):
    update_data = {k: v for k, v in booking_update.model_dump().items() if v is not None}

    if not update_data:
        raise HTTPException(status_code=400, detail="No fields to update")

    existing = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Booking not found")

    new_hall = update_data.get("hall_name", existing.get("hall_name"))
    new_date = update_data.get("date", existing.get("date"))
    new_time_from = update_data.get("time_from", existing.get("time_from"))
    new_time_to = update_data.get("time_to", existing.get("time_to"))
    if new_time_from and new_time_to and new_time_from >= new_time_to:
        raise HTTPException(status_code=400, detail="time_to must be later than time_from")

    slot_changed = any(k in update_data for k in ("hall_name", "date", "time_from", "time_to"))
    existing_active = str(existing.get("status") or "").strip().lower() in ("pending", "approved")
    if slot_changed and existing_active:
        conflict = await db.bookings.find_one(
            {
                "id": {"$ne": booking_id},
                "hall_name": new_hall,
                "date": new_date,
                "status": {"$in": ACTIVE_BOOKING_STATUSES},
                "time_from": {"$lt": new_time_to},
                "time_to": {"$gt": new_time_from},
            },
            {"_id": 0, "booking_ref_id": 1},
        )
        if conflict:
            raise HTTPException(
                status_code=409,
                detail=f"Updated time slot conflicts with booking #{conflict.get('booking_ref_id', '')}.",
            )

    await db.bookings.update_one(
        {"id": booking_id},
        {"$set": update_data},
    )

    booking = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
    return BookingResponse(**booking)


@api_router.delete("/bookings/{booking_id}")
async def delete_booking(booking_id: str, admin=Depends(get_current_admin)):
    result = await db.bookings.delete_one({"id": booking_id})

    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Booking not found")

    return {"message": "Booking deleted successfully"}


@api_router.get("/bookings/export")
async def export_bookings(admin=Depends(get_current_admin)):
    bookings = await db.bookings.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)

    wb = Workbook()
    ws = wb.active
    ws.title = "Bookings"

    headers = [
        "ID",
        "Hall Name",
        "Date",
        "Time From",
        "Time To",
        "Booking Type",
        "Faculty/Club/Name",
        "Other Specification",
        "Department",
        "Purpose",
        "Email",
        "Mobile",
        "Status",
        "Created At",
        "Rejection Reason",
        "Email Status",
    ]

    header_font = Font(bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color="991B1B", end_color="991B1B", fill_type="solid")
    header_alignment = Alignment(horizontal="center", vertical="center")

    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_alignment

    for row, booking in enumerate(bookings, 2):
        values = [
            booking.get("id", ""),
            booking.get("hall_name", ""),
            booking.get("date", ""),
            booking.get("time_from", ""),
            booking.get("time_to", ""),
            booking.get("booking_type", ""),
            booking.get("faculty_name", ""),
            booking.get("other_specification", ""),
            booking.get("department", ""),
            booking.get("purpose", ""),
            booking.get("email", ""),
            booking.get("mobile", ""),
            booking.get("status", ""),
            booking.get("created_at", ""),
            booking.get("rejection_reason", "") or "",
            booking.get("last_email_status", "") or "",
        ]
        for col, val in enumerate(values, 1):
            ws.cell(row=row, column=col, value=_sanitize_excel_cell(val))

    for col in range(1, len(headers) + 1):
        ws.column_dimensions[get_column_letter(col)].width = 18

    excel_file = BytesIO()
    wb.save(excel_file)
    excel_file.seek(0)

    return StreamingResponse(
        excel_file,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=bookings.xlsx"},
    )


# Include the router in the main app
app.include_router(api_router)

cors_origins = [
    origin.strip()
    for origin in os.environ.get("CORS_ORIGINS", "*").split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_credentials=(cors_origins != ["*"]),
    allow_origins=cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
