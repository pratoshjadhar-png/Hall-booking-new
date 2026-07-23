import urllib.request, urllib.error, json

BASE = 'http://localhost:8001/api'

def req(name, url, method='GET', data=None, headers=None, expect_fail=False):
    hdrs = {'Content-Type': 'application/json'}
    if headers:
        hdrs.update(headers)
    try:
        r = urllib.request.Request(url, method=method,
            data=json.dumps(data).encode() if data else None, headers=hdrs)
        with urllib.request.urlopen(r, timeout=10) as resp:
            body = json.loads(resp.read().decode())
            tag = 'FAIL' if expect_fail else 'PASS'
            print('  [' + tag + '] ' + name + ': HTTP ' + str(resp.status))
            return body
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        tag = 'PASS' if expect_fail else 'FAIL'
        print('  [' + tag + '] ' + name + ': HTTP ' + str(e.code) + ' ' + body[:80])
        return None
    except Exception as ex:
        print('  [ERR] ' + name + ': ' + str(ex))
        return None

print()
print('[Test] Admin Auth + Approve/Reject')

reg = req('Register admin', BASE + '/auth/register', 'POST',
          {'email': 'admin@aissms.edu', 'password': 'admin123', 'name': 'Test Admin'})

login = req('Login admin', BASE + '/auth/login', 'POST',
            {'email': 'admin@aissms.edu', 'password': 'admin123'})
token = login.get('token') if login else None
auth = {'Authorization': 'Bearer ' + token} if token else {}
print('  Token obtained: ' + str(bool(token)))

req('Verify auth', BASE + '/auth/verify', headers=auth)

# Create booking
b1 = req('Create booking (to approve)', BASE + '/bookings', 'POST', {
    'hall_name': 'CITP Hall', 'date': '2026-05-01',
    'time_from': '09:00', 'time_to': '10:00',
    'purpose': 'Admin approve test', 'department': 'CE',
    'booking_type': 'faculty', 'faculty_name': 'Dr. Admin Test',
    'mobile': '9876543210', 'email': 'admin@aissms.edu'
})

b2 = req('Create booking (to reject)', BASE + '/bookings', 'POST', {
    'hall_name': 'CITP Hall', 'date': '2026-05-02',
    'time_from': '09:00', 'time_to': '10:00',
    'purpose': 'Admin reject test', 'department': 'ME',
    'booking_type': 'club', 'faculty_name': 'Robotics Club',
    'mobile': '9123456789', 'email': 'club@aissms.edu'
})

if b1 and auth:
    approved = req('Approve booking', BASE + '/bookings/' + b1['id'] + '/status',
                   'PATCH', {'status': 'approved'}, headers=auth)
    if approved:
        print('  Status after approve: ' + str(approved.get('status')))

if b2 and auth:
    rejected = req('Reject booking', BASE + '/bookings/' + b2['id'] + '/status',
                   'PATCH', {'status': 'rejected'}, headers=auth)
    if rejected:
        print('  Status after reject: ' + str(rejected.get('status')))

# Update
if b1 and auth:
    req('Update booking', BASE + '/bookings/' + b1['id'], 'PUT',
        {'purpose': 'UPDATED purpose'}, headers=auth)

# Export
req('Export bookings (xlsx)', BASE + '/bookings/export', headers=auth)

# Cleanup
if b1 and auth:
    req('Delete booking 1', BASE + '/bookings/' + b1['id'], 'DELETE', headers=auth)
if b2 and auth:
    req('Delete booking 2', BASE + '/bookings/' + b2['id'], 'DELETE', headers=auth)

print()
print('All admin tests DONE')
