import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Clock, User, Building2 } from "lucide-react";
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
  parseISO
} from "date-fns";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const AvailabilityCalendar = () => {
  const navigate = useNavigate();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [allBookings, setAllBookings] = useState([]);
  const [selectedDateBookings, setSelectedDateBookings] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchAllBookings();
  }, [currentMonth]);

  useEffect(() => {
    filterBookingsForSelectedDate();
  }, [selectedDate, allBookings]);

  const fetchAllBookings = async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${API}/bookings`);
      setAllBookings(response.data);
    } catch (error) {
      console.error("Error fetching bookings:", error);
    } finally {
      setLoading(false);
    }
  };

  const filterBookingsForSelectedDate = () => {
    const dateStr = format(selectedDate, "yyyy-MM-dd");
    const filtered = allBookings.filter(booking => booking.date === dateStr);
    setSelectedDateBookings(filtered);
  };

  const isDateBooked = (date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return allBookings.some(booking => 
      booking.date === dateStr && 
      (booking.status === "approved" || booking.status === "pending")
    );
  };

  const renderCalendarDays = () => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 0 });
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 0 });

    const rows = [];
    let days = [];
    let day = startDate;

    while (day <= endDate) {
      for (let i = 0; i < 7; i++) {
        const currentDay = day;
        const isCurrentMonth = isSameMonth(day, monthStart);
        const isSelected = isSameDay(day, selectedDate);
        const isBooked = isDateBooked(day);
        const isPast = day < new Date().setHours(0, 0, 0, 0);
        
        days.push(
          <button
            key={day}
            data-testid={`calendar-day-${format(day, "yyyy-MM-dd")}`}
            onClick={() => !isPast && setSelectedDate(currentDay)}
            disabled={isPast}
            className={`
              aspect-square p-2 text-center font-medium transition-all duration-200
              ${!isCurrentMonth ? "text-slate-300" : ""}
              ${isPast ? "text-slate-300 cursor-not-allowed" : ""}
              ${isSelected && !isPast
                ? "bg-blue-600 text-white rounded-lg shadow-lg scale-105"
                : isBooked && !isPast
                ? "bg-red-500 text-white rounded-lg"
                : !isPast && isCurrentMonth
                ? "text-slate-700 hover:bg-slate-100 rounded-lg"
                : ""}
            `}
          >
            {format(day, "d")}
          </button>
        );
        day = addDays(day, 1);
      }
      rows.push(
        <div key={day} className="grid grid-cols-7 gap-1">
          {days}
        </div>
      );
      days = [];
    }
    return rows;
  };

  const getStatusBadge = (status) => {
    const styles = {
      pending: "bg-yellow-100 text-yellow-700 border-yellow-200",
      approved: "bg-blue-600 text-white",
      rejected: "bg-red-100 text-red-700 border-red-200"
    };
    
    return (
      <span className={`px-3 py-1 rounded-full text-xs font-medium ${styles[status]}`}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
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
          
          <h1 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mb-2">
            Select Date
          </h1>
          <p className="text-base text-slate-600">
            Check CITP Hall availability and view bookings
          </p>
        </div>

        {/* Calendar Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-6 md:p-8 mb-8">
          {/* Month Navigation */}
          <div className="flex items-center justify-between mb-8">
            <button
              data-testid="prev-month-btn"
              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
              className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <ChevronLeft size={24} className="text-slate-600" />
            </button>
            
            <h2 className="font-heading text-2xl md:text-3xl font-bold text-slate-900">
              {format(currentMonth, "MMMM yyyy")}
            </h2>
            
            <button
              data-testid="next-month-btn"
              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
              className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <ChevronRight size={24} className="text-slate-600" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 mb-2">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
              <div
                key={day}
                className="aspect-square flex items-center justify-center text-sm font-medium text-slate-500"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          {loading ? (
            <div className="flex justify-center items-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-800"></div>
            </div>
          ) : (
            <div className="space-y-1">{renderCalendarDays()}</div>
          )}

          {/* Legend */}
          <div className="mt-8 pt-6 border-t border-slate-200">
            <div className="flex flex-wrap gap-6 justify-center">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-blue-600 rounded-lg"></div>
                <span className="text-sm font-medium text-slate-700">Selected Date</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-red-500 rounded-lg"></div>
                <span className="text-sm font-medium text-slate-700">Booked</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-white border-2 border-slate-300 rounded-lg"></div>
                <span className="text-sm font-medium text-slate-700">Available</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bookings Section */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-6 md:p-8">
          <h2 className="font-heading text-2xl md:text-3xl font-bold text-slate-900 mb-6">
            Bookings for {format(selectedDate, "MMMM do, yyyy")}
          </h2>

          {selectedDateBookings.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-4">
                <Clock className="text-green-600" size={32} />
              </div>
              <p className="text-slate-600 text-lg">No bookings for this date</p>
              <p className="text-slate-500 text-sm mt-2">The hall is available for booking</p>
            </div>
          ) : (
            <div className="space-y-4">
              {selectedDateBookings.map((booking) => (
                <div
                  key={booking.id}
                  data-testid={`booking-card-${booking.id}`}
                  className="booking-card bg-slate-50 rounded-xl p-6 border border-slate-200"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-start justify-between mb-3">
                        <h3 className="font-heading text-xl font-semibold text-slate-900">
                          {booking.purpose}
                        </h3>
                        {getStatusBadge(booking.status)}
                      </div>
                      
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-slate-600">
                          <Building2 size={16} />
                          <span className="text-sm font-medium">{booking.department}</span>
                        </div>
                        
                        <div className="flex items-center gap-2 text-slate-600">
                          <User size={16} />
                          <span className="text-sm">
                            {booking.booking_type === "faculty" 
                              ? `Faculty: ${booking.faculty_name}` 
                              : booking.booking_type === "club" 
                              ? `Club: ${booking.faculty_name}` 
                              : `${booking.faculty_name}${booking.other_specification ? ` (${booking.other_specification})` : ""}`}
                          </span>
                        </div>
                        
                        <div className="flex items-center gap-2 text-slate-600">
                          <Clock size={16} />
                          <span className="text-sm font-medium">
                            {booking.time_from} - {booking.time_to}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AvailabilityCalendar;