import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Search, CheckCircle, XCircle, Clock } from "lucide-react";
import { toast } from "sonner";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const CheckBookingStatus = () => {
  const navigate = useNavigate();
  const [bookingId, setBookingId] = useState("");
  const [loading, setLoading] = useState(false);
  const [booking, setBooking] = useState(null);

  const handleSearch = async (e) => {
    e.preventDefault();
    
    if (bookingId.length !== 2) {
      toast.error("Please enter a valid 2-digit booking ID");
      return;
    }

    setLoading(true);
    setBooking(null);

    try {
      const response = await axios.get(`${API}/bookings/check/${bookingId}`);
      setBooking(response.data);
    } catch (error) {
      if (error.response?.status === 404) {
        toast.error("No booking found with this ID");
      } else {
        toast.error("Failed to fetch booking details");
      }
    } finally {
      setLoading(false);
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case "approved":
        return <CheckCircle className="text-green-600" size={48} />;
      case "rejected":
        return <XCircle className="text-red-600" size={48} />;
      default:
        return <Clock className="text-yellow-600" size={48} />;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "approved":
        return "bg-green-100 text-green-700 border-green-200";
      case "rejected":
        return "bg-red-100 text-red-700 border-red-200";
      default:
        return "bg-yellow-100 text-yellow-700 border-yellow-200";
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <button
            data-testid="back-to-home-btn"
            onClick={() => navigate("/")}
            className="flex items-center gap-2 text-slate-600 hover:text-primary-800 transition-colors mb-6"
          >
            <ArrowLeft size={20} />
            <span className="font-medium">Back to Home</span>
          </button>
          
          <h1 className="font-heading text-4xl md:text-5xl font-bold text-slate-900 mb-2">
            Check Booking Status
          </h1>
          <p className="text-lg text-slate-600">
            Enter your 2-digit booking ID to check your booking status
          </p>
        </div>

        {/* Search Form */}
        <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-8 mb-8">
          <form onSubmit={handleSearch} className="flex gap-4">
            <div className="flex-1">
              <label className="text-sm font-medium text-slate-700 mb-2 block">
                Booking ID (2 digits)
              </label>
              <input
                data-testid="booking-id-input"
                type="text"
                value={bookingId}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, "").slice(0, 2);
                  setBookingId(value);
                }}
                placeholder="Enter 2-digit ID (e.g., 01, 23)"
                maxLength={2}
                required
                className="flex h-12 w-full rounded-md border border-slate-200 bg-white px-4 py-2 text-lg text-center font-bold ring-offset-white placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2"
              />
            </div>
            <div className="flex items-end">
              <button
                data-testid="search-booking-btn"
                type="submit"
                disabled={loading || bookingId.length !== 2}
                className="bg-gradient-to-r from-red-800 to-red-600 text-white shadow-lg hover:shadow-red-500/30 hover:scale-[1.02] transition-all duration-200 rounded-md font-medium px-8 py-3 h-12 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {loading ? (
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                ) : (
                  <>
                    <Search size={20} />
                    <span>Search</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Booking Details */}
        {booking && (
          <div className="bg-white rounded-xl border border-slate-100 shadow-lg p-8">
            {/* Status Header */}
            <div className="text-center mb-8 pb-8 border-b border-slate-200">
              <div className="flex justify-center mb-4">
                {getStatusIcon(booking.status)}
              </div>
              <h2 className="font-heading text-3xl font-bold text-slate-900 mb-3">
                Booking #{booking.booking_ref_id}
              </h2>
              <span className={`inline-block px-6 py-2 rounded-full text-base font-semibold border-2 ${getStatusColor(booking.status)}`}>
                {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
              </span>
            </div>

            {/* Booking Information */}
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                    Hall Name
                  </label>
                  <p className="text-lg font-semibold text-slate-900 mt-1">
                    {booking.hall_name}
                  </p>
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                    Date
                  </label>
                  <p className="text-lg font-semibold text-slate-900 mt-1">
                    {new Date(booking.date).toLocaleDateString('en-US', { 
                      weekday: 'long', 
                      year: 'numeric', 
                      month: 'long', 
                      day: 'numeric' 
                    })}
                  </p>
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                    Time
                  </label>
                  <p className="text-lg font-semibold text-slate-900 mt-1">
                    {booking.time_from} - {booking.time_to}
                  </p>
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                    Booking Type
                  </label>
                  <p className="text-lg font-semibold text-slate-900 mt-1">
                    {booking.booking_type === "faculty" 
                      ? "Faculty" 
                      : booking.booking_type === "club" 
                      ? "Club" 
                      : "Other"}
                  </p>
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                    {booking.booking_type === "faculty" 
                      ? "Faculty Name" 
                      : booking.booking_type === "club" 
                      ? "Club Name" 
                      : "Name"}
                  </label>
                  <p className="text-lg font-semibold text-slate-900 mt-1">
                    {booking.faculty_name}
                  </p>
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                    Department
                  </label>
                  <p className="text-lg font-semibold text-slate-900 mt-1">
                    {booking.department}
                  </p>
                </div>
              </div>

              {booking.other_specification && (
                <div>
                  <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                    Specification
                  </label>
                  <p className="text-lg font-semibold text-slate-900 mt-1">
                    {booking.other_specification}
                  </p>
                </div>
              )}

              <div>
                <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                  Purpose
                </label>
                <p className="text-base text-slate-700 mt-1">
                  {booking.purpose}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                    Email
                  </label>
                  <p className="text-base text-slate-700 mt-1">
                    {booking.email}
                  </p>
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-500 uppercase tracking-wide">
                    Mobile
                  </label>
                  <p className="text-base text-slate-700 mt-1">
                    {booking.mobile}
                  </p>
                </div>
              </div>
            </div>

            {/* Status Message */}
            <div className={`mt-8 p-4 rounded-lg ${
              booking.status === "approved" 
                ? "bg-green-50 border border-green-200" 
                : booking.status === "rejected"
                ? "bg-red-50 border border-red-200"
                : "bg-yellow-50 border border-yellow-200"
            }`}>
              <p className={`text-sm font-medium ${
                booking.status === "approved" 
                  ? "text-green-800" 
                  : booking.status === "rejected"
                  ? "text-red-800"
                  : "text-yellow-800"
              }`}>
                {booking.status === "approved" 
                  ? "✓ Your booking has been approved! You can use the seminar hall at the scheduled time." 
                  : booking.status === "rejected"
                  ? "✗ Your booking has been rejected. Please contact the admin for more details."
                  : "⏳ Your booking is pending approval. You will be notified once the admin reviews your request."}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CheckBookingStatus;
