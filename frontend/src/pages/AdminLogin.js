import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Lock, Mail, User, ShieldCheck, Sparkles, Building2, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

const AdminLogin = ({ setIsAuthenticated }) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [isRegister, setIsRegister] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    name: ""
  });

  useEffect(() => {
    // If already logged in, redirect straight to dashboard
    const token = localStorage.getItem("admin_token");
    if (token) {
      if (setIsAuthenticated) setIsAuthenticated(true);
      navigate("/admin/dashboard");
    }
  }, [navigate, setIsAuthenticated]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    const payload = {
      email: formData.email.trim().toLowerCase(),
      password: formData.password,
      ...(isRegister ? { name: formData.name.trim() || "Administrator" } : {})
    };

    try {
      const endpoint = isRegister ? `${API}/auth/register` : `${API}/auth/login`;
      const response = await axios.post(endpoint, payload);
      
      if (response.data && response.data.token) {
        localStorage.setItem("admin_token", response.data.token);
        if (response.data.admin) {
          localStorage.setItem("admin_email", response.data.admin.email || payload.email);
          localStorage.setItem("admin_name", response.data.admin.name || "Administrator");
        }
        
        if (setIsAuthenticated) setIsAuthenticated(true);
        toast.success(isRegister ? "Admin registration successful!" : "Welcome back! Login successful.");
        navigate("/admin/dashboard");
      } else {
        toast.error("Unexpected response from server.");
      }
    } catch (error) {
      const message = error.response?.data?.detail || "Authentication failed. Please check your credentials.";
      toast.error(typeof message === "string" ? message : "Invalid email format or password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#101B37] flex flex-col items-center justify-center p-4 sm:p-6 selection:bg-[#C41E24] selection:text-white relative overflow-hidden">
      {/* Background Campus Photo with Gradient Overlay */}
      <div className="absolute inset-0 z-0">
        <img 
          src="https://images.pexels.com/photos/269140/pexels-photo-269140.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940" 
          alt="AISSMS Campus"
          className="w-full h-full object-cover object-center filter brightness-[0.25] contrast-125 scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#101B37]/90 via-[#1B2A55]/85 to-[#101B37]/95" />
        <div className="absolute inset-0 bg-aissms-pattern opacity-20" />
      </div>

      {/* Decorative ambient gradient blobs */}
      <div className="absolute -top-24 -left-24 w-96 h-96 bg-[#C41E24]/20 rounded-full blur-3xl pointer-events-none z-0" />
      <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-[#D4A017]/15 rounded-full blur-3xl pointer-events-none z-0" />

      <div className="relative max-w-md w-full my-8 z-10">
        {/* Back Button */}
        <button
          data-testid="back-to-home-btn"
          onClick={() => navigate("/")}
          className="flex items-center gap-2 text-slate-300 hover:text-white font-semibold text-sm transition-colors mb-6 group"
        >
          <ArrowLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
          <span>Back to Main Portal</span>
        </button>

        {/* Login Card */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl p-8 sm:p-10 relative overflow-hidden">
          {/* Top colored accent line */}
          <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-[#C41E24] via-[#D4A017] to-[#1B2A55]" />

          {/* Logo & Header */}
          <div className="text-center mb-8">
            <div className="inline-block bg-white p-2.5 rounded-2xl border border-slate-100 shadow-sm mb-4">
              <img
                src="/assets/aissms-logo.jpg"
                alt="AISSMS Logo"
                className="h-16 w-auto object-contain mx-auto"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.style.display = "none";
                }}
              />
            </div>
            
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#C41E24] mb-1">
              <ShieldCheck size={14} />
              <span>Administrative Portal</span>
            </div>
            
            <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#1B2A55]">
              {isRegister ? "Register Admin Account" : "Administrator Sign In"}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {isRegister
                ? "Create verified credentials to manage hall bookings"
                : "Authorized access to review and manage venue requests"}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {isRegister && (
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5 block">
                  Full Name *
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                    data-testid="admin-name-input"
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    required={isRegister}
                    placeholder="Prof. / Dr. Full Name"
                    className="w-full h-12 pl-11 pr-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5 block">
                Official College Email *
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input
                  data-testid="admin-email-input"
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  placeholder="admin@aissms-coe.edu.in"
                  className="w-full h-12 pl-11 pr-4 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5 block">
                Password *
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input
                  data-testid="admin-password-input"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  minLength={isRegister ? 8 : undefined}
                  placeholder={isRegister ? "At least 8 characters" : "••••••••••••"}
                  className="w-full h-12 pl-11 pr-11 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              data-testid="admin-submit-btn"
              type="submit"
              disabled={loading}
              className="w-full h-13 py-3.5 rounded-xl bg-[#C41E24] hover:bg-[#8F1418] text-white font-bold text-base shadow-lg hover:shadow-xl hover:scale-[1.02] active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all mt-2"
            >
              {loading ? (
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white" />
              ) : (
                <span>{isRegister ? "Register Account" : "Sign In to Dashboard"}</span>
              )}
            </button>
          </form>

          {/* Toggle Register */}
          <div className="mt-6 pt-5 border-t border-slate-100 text-center space-y-2">
            <button
              data-testid="toggle-register-btn"
              onClick={() => setIsRegister(!isRegister)}
              className="text-xs font-semibold text-[#1B2A55] hover:text-[#C41E24] transition-colors block mx-auto"
            >
              {isRegister ? "Already registered? Sign In" : "First-time setup? Register Admin Account"}
            </button>
            {isRegister && (
              <p className="text-[11px] text-slate-500">
                Open only for initial setup on a fresh database; afterward sign in as an existing admin.
              </p>
            )}
          </div>
        </div>

        {/* Footer note */}
        <p className="text-center text-xs text-slate-400 mt-6 font-light">
          AISSMS College of Engineering &bull; Autonomous Institute &bull; Estd. 1917
        </p>
      </div>
    </div>
  );
};

export default AdminLogin;