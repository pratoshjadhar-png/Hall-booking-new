import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Calendar,
  Clock,
  Shield,
  Building2,
  Users,
  CheckCircle2,
  Tv,
  Wind,
  Mic,
  Wifi,
  Sparkles,
  ChevronRight,
  ArrowRight,
  Filter,
  MapPin
} from "lucide-react";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { HALLS } from "@/lib/hallsData";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

const Home = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState({ totalBookings: 24, todaySlots: 3 });

  useEffect(() => {
    // Fetch today's bookings count for social proof
    const fetchQuickStats = async () => {
      try {
        const todayStr = new Date().toISOString().split("T")[0];
        const res = await axios.get(`${API}/bookings/availability?date=${todayStr}`);
        if (res.data && res.data.booked_slots) {
          setStats(prev => ({
            ...prev,
            todaySlots: Math.max(1, 4 - res.data.booked_slots.length)
          }));
        }
      } catch (e) {
        // Fallback gracefully
      }
    };
    fetchQuickStats();
  }, []);

  return (
    <div className="min-h-screen bg-[#FDF8F2] flex flex-col selection:bg-[#C41E24] selection:text-white">
      {/* ── Top Navigation ── */}
      <Navbar />

      {/* ── Hero Section ── */}
      <section className="relative overflow-hidden bg-[#101B37] text-white py-16 sm:py-20 lg:py-28">
        {/* Campus Photo Background with Gradient Overlay */}
        <div className="absolute inset-0 z-0">
          <img 
            src="https://images.pexels.com/photos/269140/pexels-photo-269140.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940" 
            alt="AISSMS Campus"
            className="w-full h-full object-cover object-center filter brightness-[0.35] contrast-125 scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#101B37]/90 via-[#1B2A55]/85 to-[#101B37]/95" />
          <div className="absolute inset-0 bg-aissms-pattern opacity-20" />
        </div>
        
        {/* Decorative ambient gradient blobs */}
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-[#C41E24]/20 rounded-full blur-3xl pointer-events-none z-0" />
        <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-[#D4A017]/15 rounded-full blur-3xl pointer-events-none z-0" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 z-10">
          <div className="max-w-3xl mx-auto text-center">
            {/* Heritage Badge */}
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 backdrop-blur-md mb-6 shadow-sm"
            >
              <span className="w-2 h-2 rounded-full bg-[#D4A017] animate-ping" />
              <span className="text-xs sm:text-sm font-semibold tracking-wide text-amber-200">
                AISSMS College of Engineering • Estd. 1917
              </span>
            </motion.div>

            {/* Main Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="font-heading text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.15]"
            >
              Seminar Hall Booking <br className="hidden sm:inline" />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 via-amber-200 to-white">
                Made Seamless & Fast
              </span>
            </motion.h1>

            {/* Subtitle & Sanskrit motto */}
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="mt-5 space-y-2"
            >
              <p className="font-devanagari text-base sm:text-lg text-amber-300 font-medium tracking-wide">
                ॥ ज्ञानम् सकलजनहिताय ॥
              </p>
              <p className="text-base sm:text-lg text-slate-200 font-light max-w-2xl mx-auto leading-relaxed">
                Reserve CITP Hall, Auditoriums, and departmental seminar halls for lectures, workshops, club events, and guest seminars with real-time schedule tracking.
              </p>
            </motion.div>

            {/* Primary CTAs with Von Restorff Isolation Effect */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="mt-8 sm:mt-10 flex flex-col sm:flex-row items-center justify-center gap-4"
            >
              <button
                data-testid="book-hall-btn"
                onClick={() => navigate("/book")}
                className="w-full sm:w-auto px-8 py-4 rounded-xl bg-[#C41E24] hover:bg-[#8F1418] text-white font-bold text-base sm:text-lg shadow-xl shadow-red-900/40 hover:shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-3 border border-red-400/30 group"
              >
                <Sparkles size={20} className="text-[#D4A017] group-hover:rotate-12 transition-transform" />
                <span>Book Seminar Hall</span>
                <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                data-testid="view-availability-btn"
                onClick={() => navigate("/availability")}
                className="w-full sm:w-auto px-7 py-4 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-base backdrop-blur-md border border-white/30 hover:border-white/50 transition-all flex items-center justify-center gap-2"
              >
                <Calendar size={18} className="text-[#D4A017]" />
                <span>Check Live Availability</span>
              </button>
            </motion.div>

            {/* Quick Track Booking link */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.4 }}
              className="mt-6"
            >
              <button
                data-testid="check-status-btn"
                onClick={() => navigate("/check-status")}
                className="text-xs sm:text-sm text-slate-300 hover:text-white underline underline-offset-4 flex items-center justify-center gap-1.5 mx-auto transition-colors"
              >
                <CheckCircle2 size={15} className="text-[#1E8E3E]" />
                <span>Already have a 2-digit reference code? Track booking status</span>
              </button>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ── Heritage & Trust Stats Strip ── */}
      <section className="bg-white border-y border-slate-200 shadow-sm relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center divide-y md:divide-y-0 md:divide-x divide-slate-100">
            <div className="pt-2 md:pt-0">
              <div className="font-heading text-2xl sm:text-3xl font-extrabold text-[#C41E24]">1917</div>
              <p className="text-xs text-slate-500 font-medium uppercase tracking-wider mt-0.5">Heritage & Legacy</p>
            </div>
            <div className="pt-2 md:pt-0">
              <div className="font-heading text-2xl sm:text-3xl font-extrabold text-[#1B2A55]">NAAC A+</div>
              <p className="text-xs text-slate-500 font-medium uppercase tracking-wider mt-0.5">Accredited Excellence</p>
            </div>
            <div className="pt-2 md:pt-0">
              <div className="font-heading text-2xl sm:text-3xl font-extrabold text-[#1E8E3E]">CITP Hall</div>
              <p className="text-xs text-slate-500 font-medium uppercase tracking-wider mt-0.5">3rd Floor &bull; Main Bldg</p>
            </div>
            <div className="pt-2 md:pt-0">
              <div className="font-heading text-2xl sm:text-3xl font-extrabold text-[#D4A017]">&lt; 24h</div>
              <p className="text-xs text-slate-500 font-medium uppercase tracking-wider mt-0.5">Turnaround & Slip</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Hall Showcase & Booking Catalog ── */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 flex-1">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#C41E24]/10 text-[#C41E24] text-xs font-bold uppercase tracking-wider mb-2">
            <Building2 size={14} />
            <span>Campus Venue</span>
          </div>
          <h2 className="font-heading text-2xl sm:text-3xl lg:text-4xl font-bold text-[#1B2A55]">
            CITP Seminar Hall (3rd Floor)
          </h2>
          <p className="text-sm sm:text-base text-slate-600 mt-1">
            Central Institute-Training & Placement Hall located on the 3rd Floor, Main Building, fully equipped with high-definition audio-visual projection and acoustic setup.
          </p>
        </div>

        {/* Halls Grid */}
        <div className="max-w-3xl mx-auto">
          {HALLS.map((hall, idx) => (
            <motion.div
              key={hall.id}
              initial={{ opacity: 0, y: 25 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              whileHover={{ y: -8, transition: { duration: 0.25, ease: "easeOut" } }}
              transition={{ duration: 0.4, delay: idx * 0.1 }}
              className="bg-white rounded-3xl border border-slate-200 shadow-md hover:shadow-2xl transition-shadow duration-300 overflow-hidden flex flex-col group"
            >
              {/* Image & Badges */}
              <div className="relative h-56 sm:h-64 overflow-hidden bg-slate-100">
                <img
                  src={hall.image}
                  alt={hall.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                
                {/* Top badges */}
                <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
                  <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-white/90 text-[#1B2A55] backdrop-blur-md shadow-sm">
                    {hall.type}
                  </span>
                  
                  {hall.isPopular && (
                    <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-[#C41E24] text-white shadow-sm animate-pulse">
                      ★ Featured
                    </span>
                  )}
                </div>

                {/* Bottom title on image */}
                <div className="absolute bottom-4 left-4 right-4">
                  <h3 className="font-heading text-xl sm:text-2xl font-bold text-white leading-tight">
                    {hall.name}
                  </h3>
                  <p className="text-xs text-slate-200 mt-0.5 flex items-center gap-1.5 font-light">
                    <MapPin size={13} className="text-[#D4A017]" />
                    <span>{hall.building} &bull; {hall.floor}</span>
                  </p>
                </div>
              </div>

              {/* Hall Body */}
              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  {/* Capacity & Availability Strip */}
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-slate-100 text-[#1B2A55]">
                        <Users size={18} />
                      </div>
                      <div>
                        <span className="text-xs text-slate-500 font-medium">Capacity</span>
                        <p className="text-sm font-bold text-slate-900">{hall.capacity} Attendees</p>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-xs text-slate-500 font-medium">Availability</span>
                      <div className="flex items-center gap-1.5 justify-end">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#1E8E3E] animate-ping" />
                        <span className="text-xs font-bold text-[#1E8E3E]">Slots Open</span>
                      </div>
                    </div>
                  </div>

                  {/* Amenity Chips (Recognition over Recall) */}
                  <div className="mt-4">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2">
                      Equipped Facilities
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {hall.amenities.map((amenity, aIdx) => (
                        <span
                          key={aIdx}
                          className="px-2.5 py-1 rounded-lg bg-[#FDF8F2] border border-slate-200/80 text-slate-700 text-xs font-medium flex items-center gap-1 hover:border-[#C41E24]/40 transition-colors"
                        >
                          <CheckCircle2 size={12} className="text-[#1E8E3E]" />
                          <span>{amenity.name}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Card Action */}
                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center gap-3">
                  <button
                    onClick={() => navigate(`/book?hall=${encodeURIComponent(hall.name)}`)}
                    className="flex-1 py-3 px-4 rounded-xl bg-[#1B2A55] hover:bg-[#C41E24] text-white font-semibold text-sm shadow-md hover:shadow-lg active:scale-98 transition-all duration-200 flex items-center justify-center gap-2 group/btn"
                  >
                    <span>Book {hall.name}</span>
                    <ChevronRight size={16} className="group-hover/btn:translate-x-1 transition-transform" />
                  </button>
                  <button
                    onClick={() => navigate(`/availability`)}
                    className="py-3 px-4 rounded-xl border border-slate-200 hover:border-slate-300 text-slate-700 hover:bg-slate-50 font-medium text-sm transition-colors"
                  >
                    View Slots
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── How It Works (Zeigarnik Principle) ── */}
      <section className="bg-white border-y border-slate-200 py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="font-heading text-2xl sm:text-3xl font-bold text-[#1B2A55]">
              How the Booking Process Works
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Transparent, automated, and streamlined in 3 simple steps.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            <div className="bg-[#FDF8F2] rounded-2xl p-8 border border-slate-200 text-center relative">
              <div className="w-14 h-14 rounded-2xl bg-[#1B2A55] text-white font-heading font-bold text-xl flex items-center justify-center mx-auto mb-5 shadow-md">
                1
              </div>
              <h3 className="font-heading text-lg font-bold text-[#1B2A55] mb-2">
                Choose Hall & Slot
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Select your preferred seminar hall, date, and time slot. Real-time conflict checks prevent double booking.
              </p>
            </div>

            <div className="bg-[#FDF8F2] rounded-2xl p-8 border border-slate-200 text-center relative">
              <div className="w-14 h-14 rounded-2xl bg-[#C41E24] text-white font-heading font-bold text-xl flex items-center justify-center mx-auto mb-5 shadow-md">
                2
              </div>
              <h3 className="font-heading text-lg font-bold text-[#1B2A55] mb-2">
                Submit Request & Get ID
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Provide faculty/organizer details. Receive an instant 2-digit Reference Code and email notification.
              </p>
            </div>

            <div className="bg-[#FDF8F2] rounded-2xl p-8 border border-slate-200 text-center relative">
              <div className="w-14 h-14 rounded-2xl bg-[#1E8E3E] text-white font-heading font-bold text-xl flex items-center justify-center mx-auto mb-5 shadow-md">
                3
              </div>
              <h3 className="font-heading text-lg font-bold text-[#1B2A55] mb-2">
                Admin Review & Slip
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Once reviewed by administration, download and print your official college booking slip for event execution.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Administrator Access Banner ── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-gradient-to-r from-[#1B2A55] to-[#101B37] rounded-3xl p-8 sm:p-12 text-white shadow-xl flex flex-col md:flex-row items-center justify-between gap-6 border border-white/10">
          <div className="max-w-xl text-center md:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-amber-300 mb-3">
              <Shield size={14} />
              <span>Institute Administration</span>
            </div>
            <h3 className="font-heading text-2xl sm:text-3xl font-bold">
              Are you an Event Coordinator or Hall In-Charge?
            </h3>
            <p className="text-sm text-slate-300 mt-2">
              Log in to review pending bookings, approve requests, monitor schedule conflicts, and export Excel reports.
            </p>
          </div>
          
          <button
            data-testid="admin-login-btn"
            onClick={() => navigate("/admin/login")}
            className="px-8 py-4 rounded-xl bg-white hover:bg-slate-100 text-[#1B2A55] font-bold text-base shadow-lg hover:scale-105 active:scale-95 transition-all whitespace-nowrap"
          >
            Access Admin Dashboard
          </button>
        </div>
      </section>

      {/* ── Global Footer ── */}
      <Footer />
    </div>
  );
};

export default Home;