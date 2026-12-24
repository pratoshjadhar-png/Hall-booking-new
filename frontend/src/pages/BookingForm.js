import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Send,
  Calendar,
  Clock,
  User,
  Building2,
  Phone,
  Mail,
  FileText,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Printer,
  CalendarPlus,
  ShieldAlert,
  Info,
  MapPin,
  Users
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import AnalogTimePicker from "@/components/AnalogTimePicker";
import { HALLS } from "@/lib/hallsData";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

const PRESET_SLOTS = [
  { label: "Morning 1", from: "09:00", to: "11:00" },
  { label: "Morning 2", from: "11:00", to: "13:00" },
  { label: "Afternoon", from: "14:00", to: "16:00" },
  { label: "Evening", from: "16:00", to: "18:00" },
];

const DEPARTMENTS = [
  "Computer Engineering",
  "Information Technology",
  "Mechanical Engineering",
  "Civil Engineering",
  "Electrical Engineering",
  "Electronics & Telecommunication",
  "Chemical Engineering",
  "First Year Engineering (DESH)",
  "Training & Placement Cell",
  "Student Affairs & Sports",
  "Other / External"
];

const getLocalTodayDate = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const BookingForm = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [loading, setLoading] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(null);

  const initialDate = searchParams.get("date") || "";

  const [formData, setFormData] = useState({
    hall_name: "CITP Hall",
    date: initialDate,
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

  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (initialDate) setFormData(prev => ({ ...prev, date: initialDate }));
  }, [initialDate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));

    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: "" }));
    }

    if (name === "booking_type" && value !== "other") {
      setFormData(prev => ({ ...prev, other_specification: "" }));
    }
  };

  const applyPresetSlot = (from, to) => {
    setFormData(prev => ({ ...prev, time_from: from, time_to: to }));
    setErrors(prev => ({ ...prev, time_from: "", time_to: "" }));
    toast.info(`Applied slot: ${from} – ${to}`);
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.hall_name) newErrors.hall_name = "Please select a seminar hall.";
    if (!formData.date) {
      newErrors.date = "Please select a booking date.";
    } else if (formData.date < getLocalTodayDate()) {
      newErrors.date = "Booking date cannot be in the past.";
    }
    if (!formData.time_from) newErrors.time_from = "Start time is required.";
    if (!formData.time_to) newErrors.time_to = "End time is required.";
    if (formData.time_from && formData.time_to && formData.time_from >= formData.time_to) {
      newErrors.time_to = "End time must be later than start time.";
    }

    if (!formData.booking_type) newErrors.booking_type = "Select booking category.";
    if (!formData.faculty_name.trim()) {
      newErrors.faculty_name = formData.booking_type === "faculty"
        ? "Faculty name is required."
        : formData.booking_type === "club"
        ? "Club / Society name is required."
        : "Applicant name is required.";
    }
    if (formData.booking_type === "other" && !formData.other_specification.trim()) {
      newErrors.other_specification = "Please specify the booking details.";
    }
    if (!formData.department.trim()) newErrors.department = "Department is required.";

    if (!formData.mobile.trim()) {
      newErrors.mobile = "Mobile number is required.";
    } else if (!/^\d{10}$/.test(formData.mobile.trim())) {
      newErrors.mobile = "Please enter a valid 10-digit mobile number.";
    }

    if (!formData.email.trim()) {
      newErrors.email = "Email address is required.";
    } else if (!/\S+@\S+\.\S+/.test(formData.email.trim())) {
      newErrors.email = "Please enter a valid email address.";
    }

    if (!formData.purpose.trim()) {
      newErrors.purpose = "Please describe the purpose of booking.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (loading) return;

    if (!validateForm()) {
      toast.error("Please fill in all required fields marked in red.");
      return;
    }

    setLoading(true);

    try {
      const payload = {
        ...formData,
        faculty_name: formData.faculty_name.trim(),
        department: formData.department.trim(),
        purpose: formData.purpose.trim(),
        other_specification: formData.other_specification.trim(),
        mobile: formData.mobile.trim(),
        email: formData.email.trim(),
      };
      const response = await axios.post(`${API}/bookings`, payload, { timeout: 20000 });
      setBookingSuccess(response.data);
      if (response.data.last_email_status === "failed") {
        toast.warning("Booking saved, but confirmation email could not be sent right now.");
      } else {
        toast.success("Booking request submitted and confirmation email sent!");
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      const message = error.response?.data?.detail || "Failed to create booking. Time slot may already be booked.";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => window.print();

  const createGoogleCalendarUrl = (booking) => {
    const title = encodeURIComponent(`[AISSMS Hall] ${booking.hall_name} - ${booking.purpose}`);
    const details = encodeURIComponent(
      `Official Booking Ref ID: ${booking.booking_ref_id}\nDepartment: ${booking.department}\nOrganizer: ${booking.faculty_name}`
    );
    const location = encodeURIComponent(`AISSMS College of Engineering, Pune - ${booking.hall_name}`);
    
    const cleanDate = booking.date.replace(/-/g, "");
    const cleanFrom = booking.time_from.replace(/:/g, "") + "00";
    const cleanTo = booking.time_to.replace(/:/g, "") + "00";
    const dates = `${cleanDate}T${cleanFrom}/${cleanDate}T${cleanTo}`;

    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${dates}&details=${details}&location=${location}`;
  };

  const currentHallMeta = HALLS.find(h => h.name === formData.hall_name) || HALLS[0];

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
        </div>

        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 border border-white/20 backdrop-blur-md mb-3">
            <Sparkles size={14} className="text-[#D4A017]" />
            <span className="text-xs font-semibold tracking-wide text-amber-200">
              AISSMS COE • Online Hall Reservation
            </span>
          </div>
          <h1 className="font-heading text-3xl sm:text-4xl font-extrabold text-white">
            Book a Seminar Hall
          </h1>
          <p className="text-slate-200 text-sm sm:text-base mt-2 max-w-xl mx-auto font-light">
            Fill out the official reservation form below. All bookings are validated in real-time against current schedules.
          </p>
        </div>
      </div>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 sm:-mt-8 mb-14 flex-1 w-full z-20">
        {bookingSuccess ? (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl p-8 sm:p-12 text-center animate-in zoom-in-95 duration-300">
            <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-6 border-2 border-[#1E8E3E]/30">
              <CheckCircle2 size={44} className="text-[#1E8E3E]" />
            </div>

            <span className="inline-block px-3 py-1 rounded-full bg-green-100 text-[#1E8E3E] text-xs font-bold uppercase tracking-wider">
              Request Received Successfully
            </span>

            <h1 className="font-heading text-3xl sm:text-4xl font-extrabold text-[#1B2A55] mt-3">
              Booking Request Submitted!
            </h1>
            <p className="text-slate-600 text-sm sm:text-base mt-2 max-w-lg mx-auto">
              Your reservation request for <strong>{bookingSuccess.hall_name}</strong> has been logged and is pending administrative approval.
            </p>

            <div className="my-8 p-6 rounded-2xl bg-[#FDF8F2] border-2 border-[#1B2A55]/20 max-w-md mx-auto shadow-inner">
              <span className="text-xs font-bold uppercase tracking-widest text-slate-500">
                Your 2-Digit Booking ID
              </span>
              <div className="text-5xl sm:text-6xl font-extrabold text-[#C41E24] my-2 tracking-widest font-mono">
                {bookingSuccess.booking_ref_id}
              </div>
              <p className="text-xs text-slate-500">
                Save this reference ID to track live approval status.
              </p>
            </div>

            {/* Email dispatch reassurance alert */}
            {bookingSuccess.last_email_status === "failed" ? (
              <div
                data-testid="booking-email-warning"
                className="max-w-md mx-auto mb-8 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start justify-center gap-2 text-left"
              >
                <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Your booking was saved (Ref <strong>#{bookingSuccess.booking_ref_id}</strong>), but the confirmation email to <strong>{bookingSuccess.email}</strong> could not be delivered right now. Please save your reference ID or contact the administrator to retry email delivery.
                </span>
              </div>
            ) : (
              <div
                data-testid="booking-email-sent"
                className="max-w-md mx-auto mb-8 p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-center justify-center gap-2"
              >
                <Mail size={16} className="text-[#1B2A55] shrink-0" />
                <span>
                  Confirmation details &amp; your reference code were sent to <strong>{bookingSuccess.email}</strong>
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-2xl mx-auto text-left mb-8 bg-slate-50 p-5 rounded-2xl border border-slate-200">
              <div>
                <span className="text-xs text-slate-500 block font-medium">Date</span>
                <span className="text-sm font-bold text-slate-900">{bookingSuccess.date}</span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block font-medium">Timing</span>
                <span className="text-sm font-bold text-slate-900">{bookingSuccess.time_from} - {bookingSuccess.time_to}</span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block font-medium">Department</span>
                <span className="text-sm font-bold text-slate-900 truncate block">{bookingSuccess.department}</span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block font-medium">Organizer</span>
                <span className="text-sm font-bold text-slate-900 truncate block">{bookingSuccess.faculty_name}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4">
              <a href={createGoogleCalendarUrl(bookingSuccess)} target="_blank" rel="noreferrer" className="px-6 py-3 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-sm shadow-sm flex items-center gap-2 transition-all">
                <CalendarPlus size={16} className="text-[#D4A017]" />
                <span>Add to Calendar</span>
              </a>
              <button onClick={handlePrint} className="px-6 py-3 rounded-xl bg-[#1B2A55] hover:bg-[#101B37] text-white font-semibold text-sm shadow-md flex items-center gap-2 transition-all">
                <Printer size={16} />
                <span>Print Slip</span>
              </button>
              <button onClick={() => navigate("/check-status")} className="px-6 py-3 rounded-xl bg-[#C41E24] hover:bg-[#8F1418] text-white font-semibold text-sm shadow-md flex items-center gap-2 transition-all">
                <CheckCircle2 size={16} />
                <span>Track Status</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl p-6 sm:p-10">
            <form onSubmit={handleSubmit} className="space-y-8">
                <div className="space-y-5 pb-8 border-b border-slate-200">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-red-100 text-[#C41E24] flex items-center justify-center font-bold text-sm">1</div>
                  <div>
                    <h2 className="font-heading text-lg font-bold text-[#1B2A55]">Venue, Date & Timing</h2>
                    <p className="text-xs text-slate-500">CITP Hall is the only bookable venue — select your event date and time below.</p>
                  </div>
                </div>

                {/* Fixed CITP Hall Display — no dropdown needed */}
                <div className="p-4 rounded-2xl bg-[#1B2A55]/5 border border-[#1B2A55]/20 flex items-center gap-4">
                  <img src={currentHallMeta.image} alt={currentHallMeta.name} className="w-20 h-20 rounded-xl object-cover shrink-0 border border-slate-200 shadow-sm" />
                  <div className="flex-1 text-xs space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-base text-[#1B2A55]">{currentHallMeta.name}</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#C41E24] text-white text-[10px] font-bold uppercase tracking-wider">Only Venue</span>
                    </div>
                    <p className="text-slate-500">{currentHallMeta.subtitle}</p>
                    <div className="flex flex-wrap items-center gap-3 text-slate-700 font-semibold pt-1">
                      <span className="flex items-center gap-1">👥 {currentHallMeta.capacity} Seats</span>
                      <span className="text-slate-300">|</span>
                      <span className="flex items-center gap-1">🏢 {currentHallMeta.floor}, Main Building</span>
                      <span className="text-slate-300">|</span>
                      <span className="flex items-center gap-1 text-[#1E8E3E]">✅ Available for Booking</span>
                    </div>
                  </div>
                </div>
                {/* hidden input to keep hall_name in formData */}
                <input type="hidden" name="hall_name" value="CITP Hall" />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="booking-date" className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5 block">Event Date *</label>
                    <input id="booking-date" data-testid="date-input" type="date" name="date" value={formData.date} onChange={handleChange} min={getLocalTodayDate()} aria-invalid={!!errors.date} className={`w-full h-12 px-3 rounded-xl border ${errors.date ? "border-red-500 bg-red-50/50" : "border-slate-200"} text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]`} />
                    {errors.date && <p role="alert" className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium"><ShieldAlert size={13} /> {errors.date}</p>}
                  </div>
                  <div>
                    <label htmlFor="booking-time-from" className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5 block">From (Start Time) *</label>
                    <input id="booking-time-from" data-testid="time-from-input" type="time" name="time_from" value={formData.time_from} onChange={handleChange} aria-invalid={!!errors.time_from} className={`w-full h-12 px-3 rounded-xl border ${errors.time_from ? "border-red-500 bg-red-50/50" : "border-slate-200"} text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]`} />
                    {errors.time_from && <p role="alert" className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium"><ShieldAlert size={13} /> {errors.time_from}</p>}
                  </div>
                  <div>
                    <label htmlFor="booking-time-to" className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5 block">To (End Time) *</label>
                    <input id="booking-time-to" data-testid="time-to-input" type="time" name="time_to" value={formData.time_to} onChange={handleChange} aria-invalid={!!errors.time_to} className={`w-full h-12 px-3 rounded-xl border ${errors.time_to ? "border-red-500 bg-red-50/50" : "border-slate-200"} text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]`} />
                    {errors.time_to && <p role="alert" className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium"><ShieldAlert size={13} /> {errors.time_to}</p>}
                  </div>
                </div>

                <div>
                  <span className="text-xs font-semibold text-slate-500 block mb-2">Quick Preset Slots:</span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {PRESET_SLOTS.map((slot, idx) => (
                      <button key={idx} type="button" onClick={() => applyPresetSlot(slot.from, slot.to)} className={`p-2.5 rounded-xl border text-xs font-medium transition-all text-center ${formData.time_from === slot.from && formData.time_to === slot.to ? "border-[#C41E24] bg-[#C41E24]/10 text-[#C41E24] font-bold shadow-sm" : "border-slate-200 hover:border-slate-300 text-slate-700 bg-white hover:bg-slate-50"}`}>
                        <span className="block font-semibold text-[11px] text-slate-500">{slot.label}</span>
                        <span>{slot.from} - {slot.to}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-5 pb-8 border-b border-slate-200">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-red-100 text-[#C41E24] flex items-center justify-center font-bold text-sm">2</div>
                  <div>
                    <h2 className="font-heading text-lg font-bold text-[#1B2A55]">Organizer & Department Information</h2>
                    <p className="text-xs text-slate-500">Who is organizing this event and under which department?</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="booking-type" className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5 block">Booking Category *</label>
                    <select id="booking-type" data-testid="booking-type-select" name="booking_type" value={formData.booking_type} onChange={handleChange} className="w-full h-12 px-4 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]">
                      <option value="faculty">Faculty Member / Academic</option>
                      <option value="club">Student Club / Professional Chapter</option>
                      <option value="other">External / Other Special Event</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="faculty-name" className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5 block">
                      {formData.booking_type === "faculty" ? "Faculty Name *" : formData.booking_type === "club" ? "Club / Society Name *" : "Applicant Name *"}
                    </label>
                    <input id="faculty-name" data-testid="faculty-name-input" type="text" name="faculty_name" maxLength={120} value={formData.faculty_name} onChange={handleChange} aria-invalid={!!errors.faculty_name} className={`w-full h-12 px-4 rounded-xl border ${errors.faculty_name ? "border-red-500 bg-red-50/50" : "border-slate-200"} text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]`} />
                    {errors.faculty_name && <p role="alert" className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium"><ShieldAlert size={13} /> {errors.faculty_name}</p>}
                  </div>
                </div>

                {formData.booking_type === "other" && (
                  <div>
                    <label htmlFor="other-specification" className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5 block">Please Specify Event Details *</label>
                    <input id="other-specification" data-testid="other-specification-input" type="text" name="other_specification" maxLength={250} value={formData.other_specification} onChange={handleChange} aria-invalid={!!errors.other_specification} className={`w-full h-12 px-4 rounded-xl border ${errors.other_specification ? "border-red-500 bg-red-50/50" : "border-slate-200"} text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]`} />
                    {errors.other_specification && <p role="alert" className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium"><ShieldAlert size={13} /> {errors.other_specification}</p>}
                  </div>
                )}

                <div>
                  <label htmlFor="department" className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5 block">Academic Department / Cell *</label>
                  <input id="department" data-testid="department-input" list="departments-list" type="text" name="department" maxLength={120} value={formData.department} onChange={handleChange} aria-invalid={!!errors.department} className={`w-full h-12 px-4 rounded-xl border ${errors.department ? "border-red-500 bg-red-50/50" : "border-slate-200"} text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]`} />
                  <datalist id="departments-list">{DEPARTMENTS.map(d => <option key={d} value={d} />)}</datalist>
                  {errors.department && <p role="alert" className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium"><ShieldAlert size={13} /> {errors.department}</p>}
                </div>
              </div>

              <div className="space-y-5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-red-100 text-[#C41E24] flex items-center justify-center font-bold text-sm">3</div>
                  <div>
                    <h2 className="font-heading text-lg font-bold text-[#1B2A55]">Contact Details & Purpose</h2>
                    <p className="text-xs text-slate-500">We send the official booking slip and status updates to these contacts.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="booking-mobile" className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5 block">Mobile Number *</label>
                    <input id="booking-mobile" data-testid="mobile-input" type="tel" name="mobile" value={formData.mobile} onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 10); setFormData(prev => ({ ...prev, mobile: v })); }} aria-invalid={!!errors.mobile} className={`w-full h-12 px-4 rounded-xl border ${errors.mobile ? "border-red-500 bg-red-50/50" : "border-slate-200"} text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]`} />
                    {errors.mobile && <p role="alert" className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium"><ShieldAlert size={13} /> {errors.mobile}</p>}
                  </div>
                  <div>
                    <label htmlFor="booking-email" className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5 block">Email Address *</label>
                    <input id="booking-email" data-testid="email-input" type="email" name="email" value={formData.email} onChange={handleChange} placeholder="e.g. name@gmail.com" autoComplete="email" aria-invalid={!!errors.email} className={`w-full h-12 px-4 rounded-xl border ${errors.email ? "border-red-500 bg-red-50/50" : "border-slate-200"} text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]`} />
                    <p className="text-[11px] text-slate-500 mt-1">Double-check spelling — confirmation &amp; approval emails are sent here.</p>
                    {errors.email && <p role="alert" className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium"><ShieldAlert size={13} /> {errors.email}</p>}
                  </div>
                </div>

                <div>
                  <label htmlFor="booking-purpose" className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5 block">Detailed Purpose of Booking *</label>
                  <textarea id="booking-purpose" data-testid="purpose-textarea" name="purpose" rows={4} maxLength={1000} value={formData.purpose} onChange={handleChange} aria-invalid={!!errors.purpose} className={`w-full p-4 rounded-xl border ${errors.purpose ? "border-red-500 bg-red-50/50" : "border-slate-200"} text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]`} />
                  {errors.purpose && <p role="alert" className="text-xs text-red-600 mt-1 flex items-center gap-1 font-medium"><ShieldAlert size={13} /> {errors.purpose}</p>}
                </div>
              </div>

              <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <button type="button" onClick={() => navigate("/")} className="w-full sm:w-auto px-6 py-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-all">Cancel</button>
                <button data-testid="submit-booking-btn" type="submit" disabled={loading} className="w-full sm:w-auto px-10 py-4 rounded-xl bg-[#C41E24] hover:bg-[#8F1418] text-white font-bold text-base shadow-xl shadow-red-900/30 hover:shadow-2xl hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2.5 transition-all">
                  {loading ? <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white" /> : <><Send size={18} /><span>Submit Booking Request</span></>}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default BookingForm;