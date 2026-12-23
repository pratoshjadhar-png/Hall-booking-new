import { useNavigate } from "react-router-dom";
import { MapPin, Phone, Mail, Globe, Award, Shield, ChevronRight, Clock, Building } from "lucide-react";

const Footer = () => {
  const navigate = useNavigate();

  return (
    <footer className="bg-[#1B2A55] text-white border-t-4 border-[#C41E24] relative overflow-hidden">
      {/* Subtle background crest / watermark styling */}
      <div className="absolute right-0 bottom-0 opacity-5 pointer-events-none translate-x-12 translate-y-12">
        <img
          src="/assets/aissms-logo.jpg"
          alt="Watermark"
          className="w-96 h-96 object-contain"
        />
      </div>

      {/* Top Banner / Accreditation Strip */}
      <div className="bg-[#101B37] border-b border-white/10 py-4">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <Award size={16} className="text-[#D4A017]" />
              <span className="font-semibold text-white">NAAC "A+" Grade Accredited</span>
              <span className="text-slate-500">•</span>
              <span>Autonomous Institute Affiliated to SPPU</span>
            </div>
            <div className="flex items-center gap-2">
              <Shield size={16} className="text-[#D4A017]" />
              <span>NBA Accredited (7 UG Programmes)</span>
              <span className="text-slate-500">•</span>
              <span className="font-devanagari text-white font-medium">सत्याला मरण नाही &bull; ज्ञानम् सकलजनहिताय</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-12">
          {/* Col 1: Brand & Heritage */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="bg-white rounded-lg p-1.5 shadow-md">
                <img
                  src="/assets/aissms-logo.jpg"
                  alt="AISSMS Logo"
                  className="h-12 w-auto object-contain"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = "https://customer-assets.emergentagent.com/job_citp-booking-sys/artifacts/38auf6m6_aissmscoe-logo.jpg";
                  }}
                />
              </div>
              <div>
                <h3 className="font-bold text-base text-white tracking-tight">AISSMS COE</h3>
                <p className="text-xs text-[#D4A017] font-semibold">Established 1917</p>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              All India Shri Shivaji Memorial Society's College of Engineering is a premier institute of technical education in Pune, fostering academic excellence and social commitment for over a century.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs text-amber-300 font-medium">
              <span>🏛️ Heritage & Excellence Since 1917</span>
            </div>
          </div>

          {/* Col 2: Quick Navigation */}
          <div>
            <h4 className="font-heading font-semibold text-sm text-white uppercase tracking-wider mb-4 border-l-2 border-[#C41E24] pl-2.5">
              Portal Services
            </h4>
            <ul className="space-y-2.5 text-xs text-slate-300">
              <li>
                <button
                  onClick={() => navigate("/book")}
                  className="hover:text-[#D4A017] transition-colors flex items-center gap-1.5"
                >
                  <ChevronRight size={13} className="text-[#C41E24]" />
                  <span>Book Seminar Hall</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigate("/availability")}
                  className="hover:text-[#D4A017] transition-colors flex items-center gap-1.5"
                >
                  <ChevronRight size={13} className="text-[#C41E24]" />
                  <span>Check Hall Availability</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigate("/check-status")}
                  className="hover:text-[#D4A017] transition-colors flex items-center gap-1.5"
                >
                  <ChevronRight size={13} className="text-[#C41E24]" />
                  <span>Track Booking Status</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => navigate("/admin/login")}
                  className="hover:text-[#D4A017] transition-colors flex items-center gap-1.5"
                >
                  <ChevronRight size={13} className="text-[#C41E24]" />
                  <span>Administrator Login</span>
                </button>
              </li>
            </ul>
          </div>

          {/* Col 3: Hall Venue */}
          <div>
            <h4 className="font-heading font-semibold text-sm text-white uppercase tracking-wider mb-4 border-l-2 border-[#C41E24] pl-2.5">
              Bookable Venue
            </h4>
            <ul className="space-y-2 text-xs text-slate-300">
              <li className="flex items-start gap-2">
                <Building size={14} className="text-[#D4A017] mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-white">CITP Hall</p>
                  <p className="text-[11px] text-slate-400">3rd Floor, Main Building (180 cap)</p>
                  <p className="text-[11px] text-[#1E8E3E] font-medium mt-0.5">✅ Available for Booking</p>
                </div>
              </li>
            </ul>
          </div>

          {/* Col 4: Contact & Address */}
          <div>
            <h4 className="font-heading font-semibold text-sm text-white uppercase tracking-wider mb-4 border-l-2 border-[#C41E24] pl-2.5">
              Campus Location
            </h4>
            <div className="space-y-2.5 text-xs text-slate-300">
              <div className="flex items-start gap-2.5">
                <MapPin size={15} className="text-[#C41E24] mt-0.5 shrink-0" />
                <span>
                  1, Kennedy Road, Near R.T.O., Sangamvadi, Pune - 411 001, Maharashtra, India.
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone size={14} className="text-[#D4A017] shrink-0" />
                <span>+91-020-26058587 / 26057660</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail size={14} className="text-[#D4A017] shrink-0" />
                <span>principal@aissmscoe.com</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Globe size={14} className="text-[#D4A017] shrink-0" />
                <a
                  href="https://aissmscoe.com"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#D4A017] underline transition-colors"
                >
                  www.aissmscoe.com
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>
            &copy; {new Date().getFullYear()} AISSMS College of Engineering. All rights reserved.
          </p>
          <div className="flex items-center gap-4 text-[11px]">
            <span>Autonomous Institute Affiliated to SPPU</span>
            <span>•</span>
            <span className="font-devanagari text-slate-300">ज्ञानम् सकलजनहिताय</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
