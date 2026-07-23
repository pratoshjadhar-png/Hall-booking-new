#!/usr/bin/env python3

import requests
import sys
import json
from datetime import datetime, timedelta
import uuid

class CollegeBookingAPITester:
    def __init__(self, base_url="https://citp-booking-sys.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_base = f"{base_url}/api"
        self.token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.admin_email = None
        self.created_booking_id = None

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.api_base}/{endpoint}" if endpoint else f"{self.api_base}/"
        default_headers = {'Content-Type': 'application/json'}
        
        if self.token:
            default_headers['Authorization'] = f'Bearer {self.token}'
        
        if headers:
            default_headers.update(headers)

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        print(f"   Method: {method}")
        print(f"   Expected Status: {expected_status}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=default_headers)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=default_headers)
            elif method == 'PATCH':
                response = requests.patch(url, json=data, headers=default_headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=default_headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=default_headers)

            success = response.status_code == expected_status
            
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    resp_json = response.json()
                    print(f"   Response: {json.dumps(resp_json, indent=2)[:200]}...")
                    return True, resp_json
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_msg = response.json()
                    print(f"   Error: {error_msg}")
                except:
                    print(f"   Raw response: {response.text[:200]}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_api_root(self):
        """Test API root endpoint"""
        return self.run_test(
            "API Root",
            "GET",
            "",
            200
        )

    def test_admin_registration(self):
        """Test admin registration"""
        # Generate unique email for testing
        timestamp = datetime.now().strftime("%H%M%S")
        self.admin_email = f"admin_test_{timestamp}@aissms.org"
        
        success, response = self.run_test(
            "Admin Registration",
            "POST",
            "auth/register",
            200,
            data={
                "email": self.admin_email,
                "password": "AdminPass123!",
                "name": f"Test Admin {timestamp}"
            }
        )
        
        if success and 'token' in response:
            self.token = response['token']
            print(f"   Registered admin: {self.admin_email}")
            return True
        return False

    def test_admin_login(self):
        """Test admin login with existing credentials"""
        if not self.admin_email:
            print("❌ No admin email available for login test")
            return False
            
        success, response = self.run_test(
            "Admin Login",
            "POST",
            "auth/login",
            200,
            data={
                "email": self.admin_email,
                "password": "AdminPass123!"
            }
        )
        
        if success and 'token' in response:
            self.token = response['token']
            return True
        return False

    def test_auth_verify(self):
        """Test auth verification"""
        if not self.token:
            print("❌ No token available for verification test")
            return False
            
        success, response = self.run_test(
            "Auth Verification",
            "GET",
            "auth/verify",
            200
        )
        return success

    def test_create_booking(self):
        """Test booking creation"""
        # Use a time further in the future to avoid conflicts
        future_date = (datetime.now() + timedelta(days=7)).strftime("%Y-%m-%d")
        
        booking_data = {
            "hall_name": "CITP Hall",
            "date": future_date,
            "time_from": "14:00",  # Changed to afternoon slot
            "time_to": "16:00",
            "purpose": "Testing seminar for booking system validation",
            "department": "Computer Engineering",
            "faculty_name": "Test Faculty",
            "mobile": "9876543210",
            "email": "test.faculty@aissms.org"
        }
        
        success, response = self.run_test(
            "Create Booking",
            "POST",
            "bookings",
            200,
            data=booking_data
        )
        
        if success and 'id' in response:
            self.created_booking_id = response['id']
            print(f"   Created booking ID: {self.created_booking_id}")
            return True
        return False

    def test_double_booking_prevention(self):
        """Test double booking prevention"""
        if not self.created_booking_id:
            print("❌ No existing booking for conflict test")
            return False
            
        future_date = (datetime.now() + timedelta(days=7)).strftime("%Y-%m-%d")
        
        # Try to create conflicting booking
        conflicting_booking = {
            "hall_name": "CITP Hall",
            "date": future_date,
            "time_from": "15:00",  # Overlaps with existing 14:00-16:00
            "time_to": "17:00",
            "purpose": "Conflicting booking test",
            "department": "Electronics",
            "faculty_name": "Another Faculty",
            "mobile": "9876543211",
            "email": "another.faculty@aissms.org"
        }
        
        success, response = self.run_test(
            "Double Booking Prevention",
            "POST",
            "bookings",
            400,  # Should fail with 400
            data=conflicting_booking
        )
        
        return success  # Success means it properly rejected the conflicting booking

    def test_get_bookings(self):
        """Test get all bookings"""
        return self.run_test(
            "Get All Bookings",
            "GET",
            "bookings",
            200
        )[0]

    def test_get_bookings_filtered(self):
        """Test get bookings with status filter"""
        return self.run_test(
            "Get Pending Bookings",
            "GET",
            "bookings?status=pending",
            200
        )[0]

    def test_get_availability(self):
        """Test availability endpoint"""
        future_date = (datetime.now() + timedelta(days=7)).strftime("%Y-%m-%d")
        
        success, response = self.run_test(
            "Get Availability",
            "GET",
            f"bookings/availability?date={future_date}",
            200
        )
        
        if success:
            print(f"   Available slots data: {len(response.get('booked_slots', []))} booked slots found")
        
        return success

    def test_approve_booking(self):
        """Test booking approval"""
        if not self.created_booking_id or not self.token:
            print("❌ No booking ID or admin token for approval test")
            return False
            
        success, response = self.run_test(
            "Approve Booking",
            "PATCH",
            f"bookings/{self.created_booking_id}/status",
            200,
            data={"status": "approved"}
        )
        
        return success

    def test_reject_booking(self):
        """Test booking rejection by creating new booking first"""
        # Create another booking to reject
        reject_date = (datetime.now() + timedelta(days=8)).strftime("%Y-%m-%d")
        
        booking_data = {
            "hall_name": "CITP Hall",
            "date": reject_date,
            "time_from": "10:00",  # Different time slot
            "time_to": "12:00",
            "purpose": "Test booking for rejection",
            "department": "Mechanical Engineering",
            "faculty_name": "Test Faculty 2",
            "mobile": "9876543211",
            "email": "test.faculty2@aissms.org"
        }
        
        # Create booking
        success, response = self.run_test(
            "Create Booking for Rejection Test",
            "POST",
            "bookings",
            200,
            data=booking_data
        )
        
        if not success:
            return False
            
        reject_booking_id = response['id']
        
        # Now reject it
        success, response = self.run_test(
            "Reject Booking",
            "PATCH",
            f"bookings/{reject_booking_id}/status",
            200,
            data={"status": "rejected"}
        )
        
        return success

    def test_delete_booking(self):
        """Test booking deletion"""
        if not self.created_booking_id or not self.token:
            print("❌ No booking ID or admin token for delete test")
            return False
            
        success, response = self.run_test(
            "Delete Booking",
            "DELETE",
            f"bookings/{self.created_booking_id}",
            200
        )
        
        return success

    def test_export_bookings(self):
        """Test Excel export functionality"""
        if not self.token:
            print("❌ No admin token for export test")
            return False
            
        url = f"{self.api_base}/bookings/export"
        headers = {'Authorization': f'Bearer {self.token}'}
        
        self.tests_run += 1
        print(f"\n🔍 Testing Export Bookings...")
        print(f"   URL: {url}")
        
        try:
            response = requests.get(url, headers=headers)
            
            if response.status_code == 200:
                # Check if it's an Excel file
                content_type = response.headers.get('content-type', '')
                if 'spreadsheet' in content_type or 'excel' in content_type:
                    self.tests_passed += 1
                    print(f"✅ Passed - Excel file downloaded successfully")
                    print(f"   Content-Type: {content_type}")
                    print(f"   File size: {len(response.content)} bytes")
                    return True
                else:
                    print(f"❌ Failed - Wrong content type: {content_type}")
                    return False
            else:
                print(f"❌ Failed - Status: {response.status_code}")
                return False
                
        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False

    def test_unauthorized_access(self):
        """Test that protected endpoints require authentication"""
        # Save current token
        original_token = self.token
        self.token = None
        
        success, response = self.run_test(
            "Unauthorized Access Test",
            "PATCH",
            f"bookings/dummy-id/status",
            401,  # Should fail with 401
            data={"status": "approved"}
        )
        
        # Restore token
        self.token = original_token
        
        return success

    def run_all_tests(self):
        """Run all backend API tests"""
        print("🚀 Starting College Seminar Hall Booking System Backend Tests")
        print("=" * 60)
        
        # Test basic connectivity
        if not self.test_api_root():
            print("❌ API root test failed - Backend might be down")
            return False
            
        # Test admin registration and authentication
        if not self.test_admin_registration():
            print("❌ Admin registration failed - Cannot continue with protected endpoint tests")
            return False
            
        # Test login with existing credentials
        if not self.test_admin_login():
            print("❌ Admin login failed")
            
        # Test auth verification
        if not self.test_auth_verify():
            print("❌ Auth verification failed")
            
        # Test booking creation
        if not self.test_create_booking():
            print("❌ Booking creation failed - Cannot test booking-related features")
            return False
            
        # Test double booking prevention
        self.test_double_booking_prevention()
        
        # Test booking retrieval
        self.test_get_bookings()
        self.test_get_bookings_filtered()
        
        # Test availability
        self.test_get_availability()
        
        # Test booking status updates
        self.test_approve_booking()
        self.test_reject_booking()
        
        # Test export functionality
        self.test_export_bookings()
        
        # Test unauthorized access
        self.test_unauthorized_access()
        
        # Test booking deletion (last since it removes the booking)
        self.test_delete_booking()
        
        return True

def main():
    """Main test runner"""
    tester = CollegeBookingAPITester()
    
    try:
        tester.run_all_tests()
    except KeyboardInterrupt:
        print("\n🛑 Tests interrupted by user")
        return 1
    except Exception as e:
        print(f"\n💥 Test suite crashed: {str(e)}")
        return 1
    finally:
        # Print final results
        print("\n" + "=" * 60)
        print("📊 FINAL TEST RESULTS")
        print("=" * 60)
        print(f"Tests run: {tester.tests_run}")
        print(f"Tests passed: {tester.tests_passed}")
        print(f"Success rate: {(tester.tests_passed/tester.tests_run)*100:.1f}%")
        
        if tester.tests_passed == tester.tests_run:
            print("🎉 All tests passed!")
        else:
            failed_count = tester.tests_run - tester.tests_passed
            print(f"⚠️  {failed_count} test(s) failed")
    
    return 0 if tester.tests_passed == tester.tests_run else 1

if __name__ == "__main__":
    sys.exit(main())