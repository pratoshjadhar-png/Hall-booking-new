import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  User,
  Building2,
  CalendarX,
  Plus,
  Calendar as CalendarIcon,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  MapPin,
  Flame
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameMonth,
  isSameDay,
  isBefore,
  startOfDay
} from "date-fns";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { HALLS } from "@/lib/hallsData";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

const AvailabilityCalendar = () => {
  const navigate = useNavigate();
  const [selectedHall, setSelectedHall] = useState("CITP Hall");
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [allBookings, setAllBookings] = useState([]);
  const [selectedDateBookings, setSelectedDateBookings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState("");

  const fetchAllBookings = useCallback(async () => {
    setLoading(true);
    setFetchError("");
    try {
      const response = await axios.get(`${API}/bookings`, { timeout: 15000 });
      setAllBookings(response.data);
    } catch (error) {
      console.error("Error fetching bookings:", error);
      setFetchError("Unable to load live schedule right now. Please try again.");
      toast.error("Failed to load hall availability.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllBookings();
  }, [fetchAllBookings]);

  const filterBookingsForSelectedDate = useCallback(() => {
    const dateStr = format(selectedDate, "yyyy-MM-dd");
    const filtered = allBookings.filter(
      (booking) =>
        booking.date === dateStr &&
        (!selectedHall || booking.hall_name === selectedHall || selectedHall === "all")
    );
    setSelectedDateBookings(filtered);
  }, [selectedDate, allBookings, selectedHall]);

  useEffect(() => {
    filterBookingsForSelectedDate();
  }, [filterBookingsForSelectedDate]);

  const isDateBooked = (date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return allBookings.some(
      (booking) =>
        booking.date === dateStr &&
        ["approved", "pending"].includes(String(booking.status || "").toLowerCase()) &&
        (!selectedHall || booking.hall_name === selectedHall || selectedHall === "all")
    );
  };

  const getBookingsCountForDate = (date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return allBookings.filter(
      (b) =>
        b.date === dateStr &&
        ["approved", "pending"].includes(String(b.status || "").toLowerCase()) &&
        (!selectedHall || b.hall_name === selectedHall || selectedHall === "all")
    ).length;
  };

  const renderCalendarDays = () => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 0 });
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 0 });

    const rows = [];
    let days = [];
    let day = startDate;

    const todayStart = startOfDay(new Date());

    while (day <= endDate) {
      for (let i = 0; i < 7; i++) {
        const currentDay = day;
        const isCurrentMonth = isSameMonth(day, monthStart);
        const isSelected = isSameDay(day, selectedDate);
        const isBooked = isDateBooked(day);
        const isPast = isBefore(startOfDay(day), todayStart);
        const isToday = isSameDay(day, new Date());
        const count = getBookingsCountForDate(day);

        days.push(
          <button
            key={day.toISOString()}
            data-testid={`calendar-day-${format(day, "yyyy-MM-dd")}`}
            onClick={() => !isPast && setSelectedDate(new Date(currentDay))}
            disabled={isPast && !isToday}
            className={[
              "relative aspect-square p-1 flex flex-col items-center justify-center text-xs sm:text-sm font-medium rounded-xl transition-all duration-200 focus:outline-none",
              !isCurrentMonth ? "opacity-30 text-slate-400" : "",
              isPast && !isToday ? "text-slate-300 cursor-not-allowed bg-slate-50/50" : "",
              isSelected
                ? "bg-[#C41E24] text-white shadow-md font-bold scale-105 z-10"
                : isToday && !isSelected
                ? "bg-[#1B2A55]/10 text-[#1B2A55] font-extrabold border border-[#1B2A55]/30"
                : isBooked && !isPast && isCurrentMonth
                ? "bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100 font-semibold"
                : !isPast && isCurrentMonth
                ? "text-slate-700 hover:bg-slate-100 hover:scale-105"
                : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <span>{format(day, "d")}</span>
            {!isPast && isCurrentMonth && count > 0 && !isSelected && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#C41E24] mt-0.5" />
            )}
          </button>
        );
        day = addDays(day, 1);
      }
      rows.push(
        <div key={day.toISOString()} className="grid grid-cols-7 gap-1.5">
          {days}
        </div>
      );
      days = [];
    }
    return rows;
  };

  const getStatusBadge = (status) => {
    switch (String(status || "").toLowerCase()) {
      case "approved":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#1E8E3E]/10 text-[#1E8E3E] border border-[#1E8E3E]/30">
            Approved
          </span>
        );
      case "rejected":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700 border border-red-200">
            Rejected
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
            Pending Review
          </span>
        );
    }
  };

  const activeHallData = HALLS.find((h) => h.name === selectedHall) || HALLS[0];

  return (
    <div className="min-h-screen bg-[#FDF8F2] flex flex-col selection:bg-[#C41E24] selection:text-white">
      <Navbar />

      {/* ── Campus Background Hero Header ── */}
      <div className="relative overflow-hidden bg-[#101B37] text-white py-10 sm:py-14">
        <div className="absolute inset-0 z-0">
          <img 
            src="https://images.pexels.com/photos/269140/pexels-photo-269140.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940" 
            alt="AISSMS Campus"
            className="w-full h-full object-cover object-center filter brightness-[0.3] contrast-125 scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#101B37]/90 via-[#1B2A55]/85 to-[#101B37]/95" />
          <div className="absolute inset-0 bg-aissms-pattern opacity-20" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/20 backdrop-blur-md mb-2">
              <CalendarIcon size={14} className="text-[#D4A017]" />
              <span className="text-xs font-semibold tracking-wide text-amber-200">
                Real-Time Schedule Matrix
              </span>
            </div>
            <h1 className="font-heading text-3xl sm:text-4xl font-extrabold text-white">
              Seminar Hall Availability
            </h1>
            <p className="text-slate-200 text-sm sm:text-base mt-1 font-light max-w-xl">
              Browse the live booking schedule for CITP Hall (3rd Floor). Select any date to view existing reservations and request your time slot.
            </p>
          </div>

          <button
            data-testid="new-booking-btn"
            onClick={() => navigate(`/book?hall=${encodeURIComponent(selectedHall)}&date=${format(selectedDate, "yyyy-MM-dd")}`)}
            className="flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#C41E24] hover:bg-[#8F1418] text-white font-bold text-sm shadow-xl hover:shadow-2xl hover:scale-105 active:scale-95 transition-all self-start md:self-auto"
          >
            <Plus size={18} />
            <span>Book Selected Hall</span>
          </button>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 sm:-mt-8 mb-14 flex-1 w-full z-20">
        {/* ── CITP Hall Info Banner (only one venue) ── */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xl mb-8 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-4 flex-1">
            <div className="w-12 h-12 rounded-2xl bg-[#1B2A55] flex items-center justify-center shrink-0 shadow-md">
              <Building2 size={22} className="text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base text-[#1B2A55]">CITP Hall</span>
                <span className="px-2 py-0.5 rounded-full bg-[#C41E24] text-white text-[10px] font-bold uppercase tracking-wider">Only Venue</span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">Main Building • 3rd Floor &bull; 180 seats &bull; Central Training & Placement Hall</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#1E8E3E] font-semibold">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1E8E3E] animate-ping shrink-0" />
            Live Schedule Tracking Active
          </div>
        </div>

        {/* ── Two Column Calendar Layout ── */}
        {fetchError && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{fetchError}</span>
            </span>
            <button
              type="button"
              onClick={fetchAllBookings}
              className="px-3 py-1.5 rounded-lg bg-[#C41E24] text-white text-xs font-semibold hover:bg-[#8F1418]"
            >
              Retry
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Interactive Calendar (7 Cols) */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 shadow-md p-6 sm:p-8">
            {/* Month Header Navigation */}
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100">
              <div>
                <h2 className="font-heading text-xl sm:text-2xl font-bold text-[#1B2A55]">
                  {format(currentMonth, "MMMM yyyy")}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing schedule for <strong>{selectedHall}</strong>
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  data-testid="prev-month-btn"
                  onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                  className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors"
                  aria-label="Previous Month"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  onClick={() => {
                    const now = new Date();
                    setCurrentMonth(now);
                    setSelectedDate(now);
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Today
                </button>
                <button
                  data-testid="next-month-btn"
                  onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                  className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors"
                  aria-label="Next Month"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>

            {/* Weekdays */}
            <div className="grid grid-cols-7 gap-1.5 mb-3 text-center">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day, idx) => (
                <span
                  key={day}
                  className={`text-xs font-bold uppercase tracking-wider py-1 ${
                    idx === 0 || idx === 6 ? "text-[#C41E24]" : "text-slate-500"
                  }`}
                >
                  {day}
                </span>
              ))}
            </div>

            {/* Days Grid */}
            {loading ? (
              <div className="py-24 flex items-center justify-center">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#C41E24]" />
              </div>
            ) : (
              <div className="space-y-1.5">{renderCalendarDays()}</div>
            )}

            {/* Legend */}
            <div className="mt-8 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-600">
              <div className="flex items-center gap-1.5">
                <div className="w-4 h-4 rounded-md bg-[#C41E24]" />
                <span className="font-semibold">Selected</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-4 h-4 rounded-md bg-amber-100 border border-amber-300" />
                <span>Has Bookings</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-4 h-4 rounded-md bg-slate-100 border border-slate-200" />
                <span>Available</span>
              </div>
            </div>
          </div>

          {/* Right: Selected Date Schedule & Scarcity Cue (5 Cols) */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            {/* Selected Date Card */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-md p-6 sm:p-8 flex-1 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2 pb-4 border-b border-slate-100">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Day Schedule
                    </span>
                    <h3 className="font-heading text-xl font-bold text-[#1B2A55] mt-0.5">
                      {format(selectedDate, "EEEE, MMMM d, yyyy")}
                    </h3>
                  </div>

                  {/* Scarcity / Loss Aversion badge */}
                  {selectedDateBookings.length === 0 ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-[#1E8E3E]/10 text-[#1E8E3E]">
                      <CheckCircle2 size={13} />
                      <span>All Slots Open</span>
                    </span>
                  ) : selectedDateBookings.length >= 3 ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-red-100 text-red-700">
                      <Flame size={13} />
                      <span>High Demand</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-[#D4A017]/15 text-[#8a680e]">
                      <Clock size={13} />
                      <span>Limited Slots Open</span>
                    </span>
                  )}
                </div>

                {/* Venue Details mini banner */}
                <div className="mt-4 p-3.5 rounded-xl bg-[#FDF8F2] border border-slate-200 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-900">{selectedHall}</span>
                    <p className="text-slate-500">{activeHallData.building}</p>
                  </div>
                  <span className="font-semibold text-slate-700">Capacity: {activeHallData.capacity}</span>
                </div>

                {/* Slots / Bookings List */}
                <div className="mt-6 space-y-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                    Scheduled Events ({selectedDateBookings.length})
                  </span>

                  {selectedDateBookings.length === 0 ? (
                    <div className="text-center py-10 px-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                      <CalendarX size={40} className="text-slate-300 mx-auto mb-2" />
                      <p className="text-sm font-semibold text-slate-700">No bookings for this date.</p>
                      <p className="text-xs text-slate-500 mt-1">
                        The entire day is open for reservation.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                      {selectedDateBookings.map((b) => (
                        <div
                          key={b.id}
                          data-testid={`booking-card-${b.id}`}
                          className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 hover:border-[#1B2A55]/30 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="font-bold text-sm text-[#1B2A55] leading-snug">
                              {b.purpose}
                            </h4>
                            {getStatusBadge(b.status)}
                          </div>
                          
                          <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                            <div className="flex items-center gap-1.5">
                              <Clock size={13} className="text-[#C41E24]" />
                              <span className="font-semibold">{b.time_from} – {b.time_to}</span>
                            </div>
                            <div className="flex items-center gap-1.5 truncate">
                              <Building2 size={13} className="text-slate-400 shrink-0" />
                              <span className="truncate">{b.department}</span>
                            </div>
                            <div className="flex items-center gap-1.5 truncate col-span-2">
                              <User size={13} className="text-slate-400 shrink-0" />
                              <span className="truncate">{b.faculty_name} ({b.booking_type})</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Quick Book CTA */}
              <div className="mt-8 pt-4 border-t border-slate-100">
                <button
                  data-testid="book-this-date-btn"
                  onClick={() =>
                    navigate(
                      `/book?hall=${encodeURIComponent(selectedHall)}&date=${format(
                        selectedDate,
                        "yyyy-MM-dd"
                      )}`
                    )
                  }
                  className="w-full py-3.5 px-4 rounded-xl bg-[#C41E24] hover:bg-[#8F1418] text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2"
                >
                  <Plus size={16} />
                  <span>Book this Date ({format(selectedDate, "MMM d")})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default AvailabilityCalendar;