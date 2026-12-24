import { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Printer,
  Calendar,
  Building2,
  User,
  Mail,
  Phone,
  ArrowRight,
  ShieldCheck,
  CalendarPlus,
  HelpCircle
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

const CheckBookingStatus = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialId = searchParams.get("id") || "";

  const [bookingId, setBookingId] = useState(initialId);
  const [loading, setLoading] = useState(false);
  const [booking, setBooking] = useState(null);

  const fetchStatus = useCallback(async (idToSearch) => {
    const id = String(idToSearch || "").trim();
    if (!/^\d{2}$/.test(id)) {
      toast.error("Please enter a valid 2-digit booking ID");
      return;
    }

    setLoading(true);
    setBooking(null);

    try {
      const response = await axios.get(`${API}/bookings/check/${id}`, { timeout: 15000 });
      setBooking(response.data);
    } catch (error) {
      if (error.response?.status === 404) {
        toast.error("No booking found with Reference ID: " + id);
      } else {
        toast.error("Failed to fetch booking details");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialId && /^\d{2}$/.test(initialId)) {
      setBookingId(initialId);
      fetchStatus(initialId);
    }
  }, [initialId, fetchStatus]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchStatus(bookingId);
  };

  const normalizedStatus = (status) => String(status || "pending").toLowerCase();

  const getStatusStage = (status) => {
    const s = normalizedStatus(status);
    if (s === "approved") return 3;
    if (s === "rejected") return 3;
    return 2; // pending review
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="min-h-screen bg-[#FDF8F2] flex flex-col selection:bg-[#C41E24] selection:text-white">
      <Navbar />

      {/* ── Campus Background Hero Header ── */}
      <div className="relative overflow-hidden bg-[#101B37] text-white py-12 sm:py-16">
        <div className="absolute inset-0 z-0">
          <img 
            src="https://images.pexels.com/photos/269140/pexels-photo-269140.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940" 
            alt="AISSMS Campus"
            className="w-full h-full object-cover object-center filter brightness-[0.3] contrast-125 scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#101B37]/90 via-[#1B2A55]/85 to-[#101B37]/95" />
          <div className="absolute inset-0 bg-aissms-pattern opacity-20" />
        </div>

        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 border border-white/20 backdrop-blur-md mb-3">
            <ShieldCheck size={14} className="text-[#D4A017]" />
            <span className="text-xs font-semibold tracking-wide text-amber-200">
              Official Status Tracker
            </span>
          </div>
          <h1 className="font-heading text-3xl sm:text-4xl font-extrabold text-white">
            Track Booking Status
          </h1>
          <p className="text-slate-200 text-sm sm:text-base mt-2 max-w-xl mx-auto font-light">
            Enter your 2-digit Reference Code below to retrieve live administrative verification and print your official slip.
          </p>
        </div>
      </div>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 sm:-mt-8 mb-14 flex-1 w-full z-20">

        {/* ── Search Card ── */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-md p-6 sm:p-8 mb-8">
          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row items-center gap-4">
            <div className="flex-1 w-full">
              <label htmlFor="booking-ref-id-input" className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 block">
                Booking Reference ID (2 Digits)
              </label>
              <div className="relative">
                <input
                  id="booking-ref-id-input"
                  data-testid="booking-id-input"
                  type="text"
                  value={bookingId}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, "").slice(0, 2);
                    setBookingId(value);
                  }}
                  placeholder="e.g. 01, 23"
                  maxLength={2}
                  required
                  className="w-full h-14 px-5 rounded-2xl border-2 border-slate-200 bg-[#FDF8F2] text-2xl font-mono font-bold tracking-widest text-center text-[#1B2A55] focus:outline-none focus:border-[#C41E24] focus:ring-2 focus:ring-[#C41E24]/20 transition-all"
                />
              </div>
            </div>

            <div className="sm:self-end w-full sm:w-auto">
              <button
                data-testid="search-booking-btn"
                type="submit"
                disabled={loading || bookingId.length !== 2}
                className="w-full sm:w-auto h-14 px-8 rounded-2xl bg-[#C41E24] hover:bg-[#8F1418] text-white font-bold text-base shadow-md hover:shadow-xl hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2.5 transition-all"
              >
                {loading ? (
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white" />
                ) : (
                  <>
                    <Search size={18} />
                    <span>Check Status</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* ── Booking Details View ── */}
        {booking && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden animate-in fade-in-50 zoom-in-95 duration-300">
            {/* Status Header Banner */}
            <div
              className={`p-6 sm:p-8 text-center border-b ${
                normalizedStatus(booking.status) === "approved"
                  ? "bg-green-50/70 border-green-100"
                  : normalizedStatus(booking.status) === "rejected"
                  ? "bg-red-50/70 border-red-100"
                  : "bg-amber-50/70 border-amber-100"
              }`}
            >
              <div className="inline-flex items-center justify-center mb-3">
                {normalizedStatus(booking.status) === "approved" ? (
                  <div className="w-16 h-16 rounded-2xl bg-green-100 flex items-center justify-center text-[#1E8E3E] shadow-sm">
                    <CheckCircle2 size={36} />
                  </div>
                ) : normalizedStatus(booking.status) === "rejected" ? (
                  <div className="w-16 h-16 rounded-2xl bg-red-100 flex items-center justify-center text-red-600 shadow-sm">
                    <XCircle size={36} />
                  </div>
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-700 shadow-sm">
                    <Clock size={36} />
                  </div>
                )}
              </div>

              <span className="text-xs font-bold uppercase tracking-widest text-slate-500 block">
                Booking Reference Code
              </span>
              <h2 className="font-heading text-4xl sm:text-5xl font-extrabold text-[#1B2A55] my-1 font-mono">
                #{booking.booking_ref_id}
              </h2>

              <div className="mt-3">
                <span
                  className={`inline-block px-5 py-1.5 rounded-full text-sm font-bold border ${
                    normalizedStatus(booking.status) === "approved"
                      ? "bg-[#1E8E3E] text-white border-green-700"
                      : normalizedStatus(booking.status) === "rejected"
                      ? "bg-red-600 text-white border-red-700"
                      : "bg-[#D4A017] text-white border-amber-600"
                  }`}
                >
                  {normalizedStatus(booking.status) === "approved"
                    ? "✓ Booking Approved"
                    : normalizedStatus(booking.status) === "rejected"
                    ? "✗ Booking Rejected"
                    : "⏳ Pending Administrative Approval"}
                </span>
              </div>
            </div>

            {/* ── Visual Lifecycle Stepper ── */}
            <div className="p-6 sm:p-8 bg-[#FDF8F2] border-b border-slate-200">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-4">
                Application Lifecycle
              </span>
              
              <div className="grid grid-cols-3 gap-2 relative">
                {/* Step 1 */}
                <div className="text-center">
                  <div className="w-8 h-8 rounded-full bg-[#1E8E3E] text-white text-xs font-bold flex items-center justify-center mx-auto mb-1.5 shadow-sm">
                    ✓
                  </div>
                  <span className="text-xs font-bold text-slate-900 block">Submitted</span>
                  <span className="text-[10px] text-slate-500">Form Received</span>
                </div>

                {/* Step 2 */}
                <div className="text-center">
                  <div
                    className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center mx-auto mb-1.5 shadow-sm ${
                      normalizedStatus(booking.status) === "pending"
                        ? "bg-[#D4A017] text-white animate-pulse"
                        : "bg-[#1E8E3E] text-white"
                    }`}
                  >
                    {normalizedStatus(booking.status) === "pending" ? "2" : "✓"}
                  </div>
                  <span className="text-xs font-bold text-slate-900 block">Admin Review</span>
                  <span className="text-[10px] text-slate-500">Verification</span>
                </div>

                {/* Step 3 */}
                <div className="text-center">
                  <div
                    className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center mx-auto mb-1.5 shadow-sm ${
                      normalizedStatus(booking.status) === "approved"
                        ? "bg-[#1E8E3E] text-white"
                        : normalizedStatus(booking.status) === "rejected"
                        ? "bg-red-600 text-white"
                        : "bg-slate-200 text-slate-400"
                    }`}
                  >
                    {normalizedStatus(booking.status) === "approved"
                      ? "✓"
                      : normalizedStatus(booking.status) === "rejected"
                      ? "✗"
                      : "3"}
                  </div>
                  <span className="text-xs font-bold text-slate-900 block">
                    {normalizedStatus(booking.status) === "rejected" ? "Rejected" : "Decision"}
                  </span>
                  <span className="text-[10px] text-slate-500">Official Confirmation</span>
                </div>
              </div>
            </div>

            {/* Detailed Info Grid */}
            <div className="p-6 sm:p-8 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                    Seminar Hall
                  </span>
                  <p className="text-base font-bold text-[#1B2A55] mt-0.5 flex items-center gap-1.5">
                    <Building2 size={16} className="text-[#C41E24]" />
                    <span>{booking.hall_name}</span>
                  </p>
                </div>

                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                    Scheduled Date & Time
                  </span>
                  <p className="text-base font-bold text-[#1B2A55] mt-0.5 flex items-center gap-1.5">
                    <Calendar size={16} className="text-[#D4A017]" />
                    <span>
                      {booking.date} ({booking.time_from} – {booking.time_to})
                    </span>
                  </p>
                </div>

                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                    Faculty / Applicant Name
                  </span>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5 flex items-center gap-1.5">
                    <User size={15} className="text-slate-400" />
                    <span>
                      {booking.faculty_name} ({booking.booking_type})
                    </span>
                  </p>
                </div>

                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                    Department / Cell
                  </span>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {booking.department}
                  </p>
                </div>

                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                    Contact Email
                  </span>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5 flex items-center gap-1.5">
                    <Mail size={14} className="text-slate-400" />
                    <span>{booking.email || "—"}</span>
                  </p>
                </div>

                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                    Mobile Number
                  </span>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5 flex items-center gap-1.5">
                    <Phone size={14} className="text-slate-400" />
                    <span>{booking.mobile || "—"}</span>
                  </p>
                </div>
              </div>

              {booking.other_specification && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <span className="font-bold text-slate-700">Special Category Specification: </span>
                  <span className="text-slate-600">{booking.other_specification}</span>
                </div>
              )}

              {normalizedStatus(booking.status) === "rejected" && booking.rejection_reason && (
                <div
                  data-testid="booking-rejection-reason"
                  className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs space-y-1"
                >
                  <span className="font-bold uppercase tracking-wider text-red-800 block">
                    Reason for Rejection
                  </span>
                  <p className="text-sm text-red-900 leading-relaxed">{booking.rejection_reason}</p>
                </div>
              )}

              <div className="pt-4 border-t border-slate-100">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Purpose of Booking
                </span>
                <p className="text-sm text-slate-700 bg-[#FDF8F2] p-4 rounded-xl border border-slate-200 leading-relaxed">
                  {booking.purpose}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                <button
                  onClick={handlePrint}
                  className="px-6 py-3 rounded-xl bg-[#1B2A55] hover:bg-[#101B37] text-white font-semibold text-sm shadow-md flex items-center gap-2 transition-all"
                >
                  <Printer size={16} />
                  <span>Print Official Booking Slip</span>
                </button>

                <button
                  onClick={() => navigate("/book")}
                  className="px-6 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-sm flex items-center gap-2 transition-colors ml-auto"
                >
                  <span>New Booking Request</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default CheckBookingStatus;
