import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Send } from "lucide-react";
import { toast } from "sonner";
import axios from "axios";
import AnalogTimePicker from "../components/AnalogTimePicker";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const BookingForm = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    hall_name: "CITP Hall",
    date: "",
    time_from: "",
    time_to: "",
    purpose: "",
    department: "",
    booking_type: "faculty",
    faculty_name: "",
    other_specification: "",
    mobile: "",
    email: ""
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    
    // Clear other_specification when booking_type changes
    if (name === "booking_type" && value !== "other") {
      setFormData(prev => ({ ...prev, other_specification: "" }));
    }
  };

  const handleTimeChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.time_from) {
      toast.error("Please select a start time.");
      return;
    }
    if (!formData.time_to) {
      toast.error("Please select an end time.");
      return;
    }

    setLoading(true);

    try {
      const response = await axios.post(`${API}/bookings`, formData);
      const bookingRefId = response.data.booking_ref_id;
      
      toast.success(
        <div>
          <p className="font-semibold">Booking submitted successfully!</p>
          <p className="text-sm mt-1">Your Booking ID: <span className="font-bold text-lg">{bookingRefId}</span></p>
          <p className="text-xs mt-1">Use this ID to check your booking status</p>
        </div>,
        { duration: 5000 }
      );
      
      setTimeout(() => {
        navigate("/");
      }, 3000);
    } catch (error) {
      const message = error.response?.data?.detail || "Failed to create booking. Please try again.";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8 pb-96">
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
            Book Seminar Hall
          </h1>
          <p className="text-lg text-slate-600">
            Fill out the form below to request a booking for CITP Hall
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-100 shadow-sm p-8">
          <div className="space-y-6">
            {/* Hall Name - Read Only */}
            <div>
              <label className="text-sm font-medium text-slate-700 mb-2 block">
                Hall Name
              </label>
              <input
                data-testid="hall-name-input"
                type="text"
                value={formData.hall_name}
                readOnly
                className="flex h-10 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 cursor-not-allowed"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="text-sm font-medium text-slate-700 mb-2 block">
                  Date *
                </label>
                <div className="relative">
                  <input
                    data-testid="date-input"
                    type="date"
                    name="date"
                    value={formData.date}
                    onChange={handleChange}
                    min={new Date().toISOString().split('T')[0]}
                    required
                    className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  />
                </div>
              </div>

              <AnalogTimePicker
                value={formData.time_from}
                onChange={(val) => handleTimeChange("time_from", val)}
                label="From *"
                testId="time-from-input"
              />

              <AnalogTimePicker
                value={formData.time_to}
                onChange={(val) => handleTimeChange("time_to", val)}
                label="To *"
                testId="time-to-input"
              />
            </div>

            {/* Faculty Details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="text-sm font-medium text-slate-700 mb-2 block">
                  Booking Type *
                </label>
                <select
                  data-testid="booking-type-select"
                  name="booking_type"
                  value={formData.booking_type}
                  onChange={handleChange}
                  required
                  className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2"
                >
                  <option value="faculty">Faculty</option>
                  <option value="club">Club</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 mb-2 block">
                  {formData.booking_type === "faculty" 
                    ? "Faculty Name *" 
                    : formData.booking_type === "club" 
                    ? "Club Name *" 
                    : "Name *"}
                </label>
                <input
                  data-testid="faculty-name-input"
                  type="text"
                  name="faculty_name"
                  value={formData.faculty_name}
                  onChange={handleChange}
                  required
                  placeholder={
                    formData.booking_type === "faculty" 
                      ? "Enter faculty name" 
                      : formData.booking_type === "club" 
                      ? "Enter club name" 
                      : "Enter name"
                  }
                  className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
            </div>

            {/* Other Specification - Only shown when "Other" is selected */}
            {formData.booking_type === "other" && (
              <div>
                <label className="text-sm font-medium text-slate-700 mb-2 block">
                  Please Specify *
                </label>
                <input
                  data-testid="other-specification-input"
                  type="text"
                  name="other_specification"
                  value={formData.other_specification}
                  onChange={handleChange}
                  required
                  placeholder="Please specify the type of booking"
                  className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
            )}

            {/* Department */}
            <div>
              <label className="text-sm font-medium text-slate-700 mb-2 block">
                Department *
              </label>
              <input
                data-testid="department-input"
                type="text"
                name="department"
                value={formData.department}
                onChange={handleChange}
                required
                placeholder="e.g., Computer Engineering"
                className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>

            {/* Contact Details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="text-sm font-medium text-slate-700 mb-2 block">
                  Mobile Number *
                </label>
                <input
                  data-testid="mobile-input"
                  type="tel"
                  name="mobile"
                  value={formData.mobile}
                  onChange={handleChange}
                  required
                  placeholder="10-digit mobile number"
                  pattern="[0-9]{10}"
                  className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 mb-2 block">
                  Email *
                </label>
                <input
                  data-testid="email-input"
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  placeholder="your.email@aissms.org"
                  className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
            </div>

            {/* Purpose */}
            <div>
              <label className="text-sm font-medium text-slate-700 mb-2 block">
                Purpose of Booking *
              </label>
              <textarea
                data-testid="purpose-textarea"
                name="purpose"
                value={formData.purpose}
                onChange={handleChange}
                required
                rows={4}
                placeholder="Describe the purpose of your booking..."
                className="flex w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
          </div>

          {/* Submit Button */}
          <div className="mt-8 flex gap-4">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-all duration-200 rounded-md font-medium px-6 py-2.5 flex-1"
            >
              Cancel
            </button>
            <button
              data-testid="submit-booking-btn"
              type="submit"
              disabled={loading}
              className="bg-gradient-to-r from-red-800 to-red-600 text-white shadow-lg hover:shadow-red-500/30 hover:scale-[1.02] transition-all duration-200 rounded-md font-medium px-6 py-2.5 flex-1 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading ? (
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
              ) : (
                <>
                  <Send size={18} />
                  <span>Submit Booking Request</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default BookingForm;