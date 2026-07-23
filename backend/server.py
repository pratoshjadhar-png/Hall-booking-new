from fastapi import FastAPI, APIRouter, HTTPException, Depends, Header
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import asyncio
import logging
# certifi removed – not needed for local MongoDB without TLS
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional
from datetime import datetime, timezone
import bcrypt
import jwt
from io import BytesIO
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment

# Load .env BEFORE importing email_service so SMTP vars are set at module-load time
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from email_service import send_booking_confirmation, send_booking_status_update

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
# Use plain (non-TLS) connection for local MongoDB; add a short
# serverSelectionTimeoutMS so startup/connection errors surface fast.
client = AsyncIOMotorClient(mongo_url, serverSelectionTimeoutMS=5000)
db = client[os.environ['DB_NAME']]

# JWT and Password
JWT_SECRET = os.environ.get('JWT_SECRET', 'your-secret-key-change-in-production')
JWT_ALGORITHM = 'HS256'


# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Models
class AdminCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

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
    mobile: str
    email: str
    status: str
    created_at: str

class BookingStatusUpdate(BaseModel):
    status: str  # "approved" or "rejected"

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

# Auth Helpers
def verify_password(plain_password, hashed_password):
    return bcrypt.checkpw(plain_password.encode('utf-8'), hashed_password.encode('utf-8'))

def get_password_hash(password):
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def create_access_token(data: dict):
    return jwt.encode(data, JWT_SECRET, algorithm=JWT_ALGORITHM)

def verify_token(token: str):
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload
    except:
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
    except Exception as e:
        raise HTTPException(status_code=401, detail="Unauthorized")

# Routes
@api_router.get("/")
async def root():
    return {"message": "AISSMS CoE Seminar Hall Booking API"}

# Admin Auth Routes
@api_router.post("/auth/register")
async def register_admin(admin: AdminCreate):
    # Check if admin exists
    existing = await db.admins.find_one({"email": admin.email})
    if existing:
        raise HTTPException(status_code=400, detail="Admin already exists")
    
    hashed_password = get_password_hash(admin.password)
    admin_doc = {
        "email": admin.email,
        "password": hashed_password,
        "name": admin.name,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.admins.insert_one(admin_doc)
    
    token = create_access_token({"email": admin.email, "name": admin.name})
    return {"token": token, "admin": {"email": admin.email, "name": admin.name}}

@api_router.post("/auth/login")
async def login_admin(credentials: AdminLogin):
    admin = await db.admins.find_one({"email": credentials.email}, {"_id": 0})
    if not admin:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not verify_password(credentials.password, admin["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_access_token({"email": admin["email"], "name": admin["name"]})
    return {"token": token, "admin": {"email": admin["email"], "name": admin["name"]}}

@api_router.get("/auth/verify")
async def verify_auth(admin = Depends(get_current_admin)):
    return {"admin": {"email": admin["email"], "name": admin["name"]}}

# Booking Routes
@api_router.post("/bookings", response_model=BookingResponse)
async def create_booking(booking: BookingCreate):
    # Check for conflicts
    conflicts = await db.bookings.find_one({
        "hall_name": booking.hall_name,
        "date": booking.date,
        "$or": [
            {
                "time_from": {"$lt": booking.time_to},
                "time_to": {"$gt": booking.time_from}
            }
        ],
        "status": {"$in": ["pending", "approved"]}
    })
    
    if conflicts:
        raise HTTPException(status_code=400, detail="Time slot already booked")
    
    # Generate unique 2-digit booking reference ID
    # Get the count of bookings for today to generate sequential ID
    today = datetime.now(timezone.utc).date().isoformat()
    count = await db.bookings.count_documents({
        "created_at": {"$regex": f"^{today}"}
    })
    booking_ref_id = str((count + 1) % 100).zfill(2)  # 01, 02, ..., 99, then cycles
    
    # Generate unique ID
    import uuid
    booking_id = str(uuid.uuid4())
    
    booking_doc = {
        "id": booking_id,
        "booking_ref_id": booking_ref_id,
        **booking.model_dump(),
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.bookings.insert_one(booking_doc)

    # Send confirmation email (non-blocking — won't fail the booking if email fails)
    asyncio.create_task(send_booking_confirmation(booking_doc))

    return BookingResponse(**booking_doc)

@api_router.get("/bookings", response_model=List[BookingResponse])
async def get_bookings(status: Optional[str] = None, date: Optional[str] = None):
    query = {}
    if status:
        query["status"] = status
    if date:
        query["date"] = date
    
    bookings = await db.bookings.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return [BookingResponse(**b) for b in bookings]

@api_router.get("/bookings/check/{ref_id}")
async def check_booking_status(ref_id: str):
    if len(ref_id) != 2 or not ref_id.isdigit():
        raise HTTPException(status_code=400, detail="Invalid booking reference ID. Must be 2 digits.")
    
    booking = await db.bookings.find_one({"booking_ref_id": ref_id}, {"_id": 0})
    
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found with this reference ID")
    
    return BookingResponse(**booking)

@api_router.get("/bookings/availability")
async def get_availability(date: str):
    bookings = await db.bookings.find(
        {"date": date, "status": {"$in": ["pending", "approved"]}},
        {"_id": 0, "time_from": 1, "time_to": 1, "status": 1}
    ).to_list(100)
    
    return {"date": date, "booked_slots": bookings}

@api_router.patch("/bookings/{booking_id}/status")
async def update_booking_status(booking_id: str, status_update: BookingStatusUpdate, admin = Depends(get_current_admin)):
    if status_update.status not in ["approved", "rejected"]:
        raise HTTPException(status_code=400, detail="Invalid status")
    
    result = await db.bookings.update_one(
        {"id": booking_id},
        {"$set": {"status": status_update.status}}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    booking = await db.bookings.find_one({"id": booking_id}, {"_id": 0})

    # Send approval / rejection email (non-blocking — won't fail the response if email fails)
    asyncio.create_task(send_booking_status_update(booking, status_update.status))

    return BookingResponse(**booking)

@api_router.put("/bookings/{booking_id}")
async def update_booking(booking_id: str, booking_update: BookingUpdate, admin = Depends(get_current_admin)):
    update_data = {k: v for k, v in booking_update.model_dump().items() if v is not None}
    
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields to update")
    
    result = await db.bookings.update_one(
        {"id": booking_id},
        {"$set": update_data}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    booking = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
    return BookingResponse(**booking)

@api_router.delete("/bookings/{booking_id}")
async def delete_booking(booking_id: str, admin = Depends(get_current_admin)):
    result = await db.bookings.delete_one({"id": booking_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    return {"message": "Booking deleted successfully"}

@api_router.get("/bookings/export")
async def export_bookings(admin = Depends(get_current_admin)):
    bookings = await db.bookings.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    
    # Create Excel workbook
    wb = Workbook()
    ws = wb.active
    ws.title = "Bookings"
    
    # Headers
    headers = ["ID", "Hall Name", "Date", "Time From", "Time To", "Booking Type", "Faculty/Club/Name", 
               "Other Specification", "Department", "Purpose", "Email", "Mobile", "Status", "Created At"]
    
    # Style headers
    header_font = Font(bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color="991B1B", end_color="991B1B", fill_type="solid")
    header_alignment = Alignment(horizontal="center", vertical="center")
    
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_alignment
    
    # Data rows
    for row, booking in enumerate(bookings, 2):
        ws.cell(row=row, column=1, value=booking.get("id", ""))
        ws.cell(row=row, column=2, value=booking.get("hall_name", ""))
        ws.cell(row=row, column=3, value=booking.get("date", ""))
        ws.cell(row=row, column=4, value=booking.get("time_from", ""))
        ws.cell(row=row, column=5, value=booking.get("time_to", ""))
        ws.cell(row=row, column=6, value=booking.get("booking_type", ""))
        ws.cell(row=row, column=7, value=booking.get("faculty_name", ""))
        ws.cell(row=row, column=8, value=booking.get("other_specification", ""))
        ws.cell(row=row, column=9, value=booking.get("department", ""))
        ws.cell(row=row, column=10, value=booking.get("purpose", ""))
        ws.cell(row=row, column=11, value=booking.get("email", ""))
        ws.cell(row=row, column=12, value=booking.get("mobile", ""))
        ws.cell(row=row, column=13, value=booking.get("status", ""))
        ws.cell(row=row, column=14, value=booking.get("created_at", ""))
    
    # Adjust column widths
    for col in range(1, len(headers) + 1):
        ws.column_dimensions[chr(64 + col)].width = 15
    
    # Save to BytesIO
    excel_file = BytesIO()
    wb.save(excel_file)
    excel_file.seek(0)
    
    return StreamingResponse(
        excel_file,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=bookings.xlsx"}
    )

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()