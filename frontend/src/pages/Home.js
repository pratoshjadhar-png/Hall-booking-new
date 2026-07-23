import { useNavigate } from "react-router-dom";
import { Calendar, Clock, Shield, Building2 } from "lucide-react";
import { motion } from "framer-motion";

const Home = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header/Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
            <img 
              src="https://customer-assets.emergentagent.com/job_citp-booking-sys/artifacts/38auf6m6_aissmscoe-logo.jpg"
              alt="AISSMS College of Engineering Logo"
              className="h-12 sm:h-14 md:h-16 w-auto object-contain"
            />
            <div className="text-center sm:text-left sm:border-l-2 sm:border-slate-200 sm:pl-4">
              <h1 className="font-heading text-lg sm:text-xl md:text-2xl font-bold text-slate-900">
                AISSMS College of Engineering
              </h1>
              <p className="text-xs sm:text-sm text-slate-600">Seminar Hall Booking System</p>
            </div>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <div className="relative overflow-hidden hero-gradient">
        <div className="absolute inset-0 opacity-10">
          <img 
            src="https://images.pexels.com/photos/269140/pexels-photo-269140.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940" 
            alt="Campus"
            className="w-full h-full object-cover"
          />
        </div>
        
        <div className="relative max-w-7xl mx-auto px-6 py-16 md:py-24">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center"
          >
            <h2 className="font-heading text-3xl md:text-5xl font-bold text-white mb-4 tracking-tight">
              Welcome to CITP Hall Booking
            </h2>
            <p className="text-lg md:text-xl text-white/90 mb-8 font-light">
              Book seminar hall efficiently and manage your events seamlessly
            </p>
            
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <button
                data-testid="book-hall-btn"
                onClick={() => navigate("/book")}
                className="bg-white text-primary-800 hover:bg-gray-100 shadow-lg hover:shadow-2xl hover:scale-105 transition-all duration-200 rounded-md font-semibold px-8 py-4 text-lg w-full sm:w-auto"
              >
                Book Seminar Hall
              </button>
              
              <button
                data-testid="view-availability-btn"
                onClick={() => navigate("/availability")}
                className="bg-white/10 backdrop-blur-md text-white border-2 border-white/30 hover:bg-white/20 hover:border-white/50 transition-all duration-200 rounded-md font-semibold px-8 py-4 text-lg w-full sm:w-auto"
              >
                View Availability
              </button>
            </div>
            
            <div className="flex justify-center mt-4">
              <button
                data-testid="check-status-btn"
                onClick={() => navigate("/check-status")}
                className="bg-white/10 backdrop-blur-md text-white border-2 border-white/30 hover:bg-white/20 hover:border-white/50 transition-all duration-200 rounded-md font-semibold px-8 py-3 text-base"
              >
                Check Booking Status
              </button>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Features Section */}
      <div className="max-w-7xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            viewport={{ once: true }}
            className="bg-white rounded-xl border border-slate-100 shadow-sm hover:shadow-lg transition-all duration-300 p-8 text-center"
          >
            <div className="w-16 h-16 bg-gradient-to-br from-red-50 to-red-100 rounded-xl flex items-center justify-center mx-auto mb-6">
              <Calendar className="text-primary-800" size={32} />
            </div>
            <h3 className="font-heading text-2xl font-semibold text-slate-800 mb-3">
              Easy Booking
            </h3>
            <p className="text-base text-slate-600 leading-relaxed">
              Book the CITP seminar hall with a simple form. Select date, time, and provide your details.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            viewport={{ once: true }}
            className="bg-white rounded-xl border border-slate-100 shadow-sm hover:shadow-lg transition-all duration-300 p-8 text-center"
          >
            <div className="w-16 h-16 bg-gradient-to-br from-red-50 to-red-100 rounded-xl flex items-center justify-center mx-auto mb-6">
              <Clock className="text-primary-800" size={32} />
            </div>
            <h3 className="font-heading text-2xl font-semibold text-slate-800 mb-3">
              Real-time Availability
            </h3>
            <p className="text-base text-slate-600 leading-relaxed">
              Check available time slots instantly. No more double bookings or conflicts.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            viewport={{ once: true }}
            className="bg-white rounded-xl border border-slate-100 shadow-sm hover:shadow-lg transition-all duration-300 p-8 text-center"
          >
            <div className="w-16 h-16 bg-gradient-to-br from-red-50 to-red-100 rounded-xl flex items-center justify-center mx-auto mb-6">
              <Shield className="text-primary-800" size={32} />
            </div>
            <h3 className="font-heading text-2xl font-semibold text-slate-800 mb-3">
              Admin Approval
            </h3>
            <p className="text-base text-slate-600 leading-relaxed">
              All bookings require admin approval to ensure proper scheduling and management.
            </p>
          </motion.div>
        </div>
      </div>

      {/* Admin Login Section */}
      <div className="bg-gradient-to-br from-slate-50 to-slate-100 py-16">
        <div className="max-w-3xl mx-auto px-6 text-center">
          <h2 className="font-heading text-3xl font-semibold text-slate-800 mb-4">
            Administrator Access
          </h2>
          <p className="text-lg text-slate-600 mb-8">
            Manage bookings, approve requests, and export reports
          </p>
          <button
            data-testid="admin-login-btn"
            onClick={() => navigate("/admin/login")}
            className="bg-gradient-to-r from-red-800 to-red-600 text-white shadow-lg hover:shadow-red-500/30 hover:scale-105 transition-all duration-200 rounded-md font-medium px-8 py-3"
          >
            Admin Login
          </button>
        </div>
      </div>

      {/* Footer */}
      <footer className="bg-slate-900 text-white py-8">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <p className="text-slate-400">
            © 2024 AISSMS College of Engineering. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Home;