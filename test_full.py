import urllib.request, urllib.error, json, os, sys
from datetime import datetime, timedelta
sys.path.insert(0, r'd:\hallbookingapp-main\backend')

BASE = 'http://localhost:8001/api'
PASS = 0
FAIL = 0
WARN = 0

# ── Dynamic test dates (far future, unique per run to avoid DB collisions) ──
_base = datetime.now() + timedelta(days=365 + (datetime.now().second % 30))
D1 = (_base + timedelta(days=0)).strftime('%Y-%m-%d')   # booking 1
D2 = (_base + timedelta(days=1)).strftime('%Y-%m-%d')   # booking 2
D3 = (_base + timedelta(days=2)).strftime('%Y-%m-%d')   # booking 3

def test(name, url, method='GET', data=None, headers=None, expect_fail=False):
    global PASS, FAIL
    try:
        hdrs = {'Content-Type': 'application/json'}
        if headers:
            hdrs.update(headers)
        req = urllib.request.Request(url, method=method,
            data=json.dumps(data).encode() if data else None, headers=hdrs)
        with urllib.request.urlopen(req, timeout=10) as r:
            body = r.read().decode()
            parsed = json.loads(body) if body else {}
            if expect_fail:
                print(f'  [FAIL] {name}: Expected failure but got HTTP {r.status}')
                FAIL += 1
            else:
                print(f'  [PASS] {name}: HTTP {r.status}')
                PASS += 1
            return parsed
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        if e.code == 400 and 'already exists' in body:
            print(f'  [INFO] {name}: Already registered (ok)')
            return None
        if expect_fail:
            print(f'  [PASS] {name}: Correctly got HTTP {e.code} ({body[:80].strip()})')
            PASS += 1
            return None
        print(f'  [FAIL] {name}: HTTP {e.code} - {body[:150]}')
        FAIL += 1
        return None
    except Exception as ex:
        print(f'  [ERROR] {name}: {ex}')
        FAIL += 1
        return None

print('=' * 60)
print('  HALL BOOKING APP - COMPREHENSIVE TEST SUITE')
print('=' * 60)

# ── GROUP 1: Health ─────────────────────────────────────────────
print('\n[1] Backend Health')
result = test('GET /api/', f'{BASE}/')
if result:
    print(f'       Message: {result.get("message")}')

# ── GROUP 2: Auth ────────────────────────────────────────────────
print('\n[2] Admin Authentication')
email = 'diag.admin@aissms-coe.edu.in'
password = 'diag_pass_123'

reg = test('Register new admin', f'{BASE}/auth/register', 'POST',
           {'email': email, 'password': password, 'name': 'Diag Admin'})

login = test('Login with correct creds', f'{BASE}/auth/login', 'POST',
             {'email': email, 'password': password})
token = login.get('token') if login else None
print(f'       JWT token: {"obtained" if token else "MISSING - auth will fail"}')

test('Login with wrong password (expect 401)', f'{BASE}/auth/login', 'POST',
     {'email': email, 'password': 'wrongpassword'}, expect_fail=True)

auth = {'Authorization': f'Bearer {token}'} if token else {}
test('Verify auth token', f'{BASE}/auth/verify', headers=auth)
test('Verify bad token (expect 401)', f'{BASE}/auth/verify',
     headers={'Authorization': 'Bearer invalid_token'}, expect_fail=True)

# ── GROUP 3: Booking CRUD ────────────────────────────────────────
print('\n[3] Booking Creation & Retrieval')
print(f'       Test dates: {D1} / {D2} / {D3}')
booking1 = test('Create booking (faculty)', f'{BASE}/bookings', 'POST', {
    'hall_name': 'CITP Hall', 'date': D1,
    'time_from': '09:00', 'time_to': '11:00',
    'purpose': 'Test lecture diagnostic',
    'department': 'Computer Engineering',
    'booking_type': 'faculty', 'faculty_name': 'Dr. Diagnostic Test',
    'mobile': '9876543210', 'email': 'faculty@aissms-coe.edu.in'
})
b1_id  = booking1.get('id')           if booking1 else None
b1_ref = booking1.get('booking_ref_id') if booking1 else None
print(f'       Booking ID:  {b1_id}')
print(f'       Ref ID:      {b1_ref}')
print(f'       Status:      {booking1.get("status") if booking1 else "N/A"}')

booking2 = test('Create booking (club)', f'{BASE}/bookings', 'POST', {
    'hall_name': 'CITP Hall', 'date': D2,
    'time_from': '14:00', 'time_to': '16:00',
    'purpose': 'Club event',
    'department': 'Mechanical Engineering',
    'booking_type': 'club', 'faculty_name': 'Robotics Club',
    'mobile': '9123456789', 'email': 'club@aissms-coe.edu.in'
})
b2_id = booking2.get('id') if booking2 else None

booking3 = test('Create booking (other type)', f'{BASE}/bookings', 'POST', {
    'hall_name': 'CITP Hall', 'date': D3,
    'time_from': '10:00', 'time_to': '12:00',
    'purpose': 'External seminar',
    'department': 'Civil Engineering',
    'booking_type': 'other', 'faculty_name': 'External Speaker',
    'other_specification': 'Industry expert from Infosys',
    'mobile': '9988776655', 'email': 'ext.speaker@aissms-coe.edu.in'
})
b3_id = booking3.get('id') if booking3 else None

# ── GROUP 4: Conflict Detection ──────────────────────────────────
print('\n[4] Conflict Detection')
test('Exact overlap (expect 400)', f'{BASE}/bookings', 'POST', {
    'hall_name': 'CITP Hall', 'date': D1,
    'time_from': '09:00', 'time_to': '11:00',
    'purpose': 'Exact same slot', 'department': 'EE',
    'booking_type': 'faculty', 'faculty_name': 'Dr. Conflict',
    'mobile': '9000000000', 'email': 'conflict@aissms-coe.edu.in'
}, expect_fail=True)

test('Partial overlap (expect 400)', f'{BASE}/bookings', 'POST', {
    'hall_name': 'CITP Hall', 'date': D1,
    'time_from': '10:00', 'time_to': '12:00',
    'purpose': 'Partial overlap', 'department': 'EE',
    'booking_type': 'faculty', 'faculty_name': 'Dr. Overlap',
    'mobile': '9000000000', 'email': 'overlap@aissms-coe.edu.in'
}, expect_fail=True)

test('Non-overlapping time (expect OK)', f'{BASE}/bookings', 'POST', {
    'hall_name': 'CITP Hall', 'date': D1,
    'time_from': '11:00', 'time_to': '13:00',
    'purpose': 'After first booking', 'department': 'EE',
    'booking_type': 'faculty', 'faculty_name': 'Dr. Non-Overlap',
    'mobile': '9000000001', 'email': 'noc@aissms-coe.edu.in'
})

# ── GROUP 5: Status & Availability ──────────────────────────────
print('\n[5] Status Check & Availability')
if b1_ref:
    res = test(f'Check status by ref ID ({b1_ref})', f'{BASE}/bookings/check/{b1_ref}')
    if res:
        print(f'       Status: {res.get("status")}')

test('Invalid ref ID format (expect 400)', f'{BASE}/bookings/check/ABC', expect_fail=True)
test('Non-existent ref ID (expect 404)',   f'{BASE}/bookings/check/99', expect_fail=True)

avail = test(f'Availability for {D1}', f'{BASE}/bookings/availability?date={D1}')
if avail:
    print(f'       Booked slots on {D1}: {len(avail.get("booked_slots", []))}')

# ── GROUP 6: Admin Actions ───────────────────────────────────────
print('\n[6] Admin Actions (Approve / Reject / Update)')
all_b = test('Get all bookings (admin)', f'{BASE}/bookings', headers=auth)
if all_b:
    print(f'       Total bookings in DB: {len(all_b)}')

if b1_id and auth:
    approved = test('Approve booking 1', f'{BASE}/bookings/{b1_id}/status',
                    'PATCH', {'status': 'approved'}, headers=auth)
    if approved:
        print(f'       Status after approve: {approved.get("status")}')

if b2_id and auth:
    rejected = test('Reject booking 2', f'{BASE}/bookings/{b2_id}/status',
                    'PATCH', {'status': 'rejected'}, headers=auth)
    if rejected:
        print(f'       Status after reject: {rejected.get("status")}')

if b1_id and auth:
    test('Update booking purpose', f'{BASE}/bookings/{b1_id}', 'PUT',
         {'purpose': 'UPDATED: Advanced diagnostics lecture'}, headers=auth)

# ── GROUP 7: Email Config ────────────────────────────────────────
print('\n[7] Email (SMTP) Configuration')
WARN = 0

try:
    from dotenv import load_dotenv
    load_dotenv(r'd:\hallbookingapp-main\backend\.env')
except Exception:
    pass

smtp_user = os.environ.get('SMTP_USER', '')
smtp_pass = os.environ.get('SMTP_PASSWORD', '')
smtp_host = os.environ.get('SMTP_HOST', 'smtp.gmail.com')
smtp_port = os.environ.get('SMTP_PORT', '587')

if smtp_user and smtp_pass:
    print(f'  [PASS] SMTP credentials found: {smtp_user} ({smtp_host}:{smtp_port})')
    PASS += 1
    # Try to connect
    import smtplib
    try:
        with smtplib.SMTP(smtp_host, int(smtp_port), timeout=8) as s:
            s.ehlo()
            s.starttls()
            print(f'  [PASS] SMTP handshake with {smtp_host}:{smtp_port} successful')
            PASS += 1
    except Exception as smtp_err:
        print(f'  [FAIL] SMTP connection failed: {smtp_err}')
        FAIL += 1
else:
    print('  [WARN] SMTP_USER / SMTP_PASSWORD not set in backend/.env')
    print('         Emails are SILENTLY SKIPPED - bookings work but no emails sent')
    print('         To enable: add SMTP_USER=your@gmail.com and SMTP_PASSWORD=app-password')
    WARN += 1

# ── GROUP 8: Cleanup ─────────────────────────────────────────────
print('\n[8] Cleanup Test Data')
for bid, name in [(b1_id, 'Booking 1'), (b2_id, 'Booking 2'), (b3_id, 'Booking 3')]:
    if bid and auth:
        test(f'Delete {name}', f'{BASE}/bookings/{bid}', 'DELETE', headers=auth)

# Also clean non-overlap booking
all_remaining = test('Final booking list', f'{BASE}/bookings', headers=auth)
for b in (all_remaining or []):
    if b.get('purpose', '').startswith('After first') or b.get('purpose','').startswith('External'):
        test(f'Cleanup: {b.get("id","")[:8]}', f'{BASE}/bookings/{b.get("id")}',
             'DELETE', headers=auth)

# ── SUMMARY ─────────────────────────────────────────────────────
print()
print('=' * 60)
print(f'  RESULTS: {PASS} PASSED   {FAIL} FAILED   {WARN} WARNINGS')
print('=' * 60)
if FAIL == 0 and WARN == 0:
    print('  ALL SYSTEMS OPERATIONAL')
elif FAIL == 0:
    print('  App works correctly. Configure SMTP to enable emails.')
else:
    print('  SOME TESTS FAILED - review above output.')
print()
