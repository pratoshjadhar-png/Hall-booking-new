import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Calendar, CheckCircle2, ShieldCheck, Menu, X, PlusCircle, Building2, Sparkles } from "lucide-react";

const Navbar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 15) {
        setIsScrolled(true);
      } else {
        setIsScrolled(false);
      }
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("admin_token");
    setIsAdmin(!!token);
  }, [location]);

  const navItems = [
    { label: "Home", path: "/", icon: Building2 },
    { label: "Book a Hall", path: "/book", icon: PlusCircle },
    { label: "Check Availability", path: "/availability", icon: Calendar },
    { label: "My Bookings", path: "/check-status", icon: CheckCircle2 },
  ];

  const isActive = (path) => {
    if (path === "/" && location.pathname === "/") return true;
    if (path !== "/" && location.pathname.startsWith(path)) return true;
    return false;
  };

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-300 ${
        isScrolled
          ? "bg-white/95 backdrop-blur-md shadow-md py-2.5 border-b border-slate-200"
          : "bg-white border-b border-slate-200 py-3.5"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 xl:gap-5">
          {/* Brand Logo */}
          <div
            onClick={() => navigate("/")}
            className="flex-1 min-w-0 flex items-center cursor-pointer group select-none"
          >
            <img
              src="/assets/aissms-logo.jpg"
              alt="AISSMS College of Engineering Logo"
              className={`w-auto max-w-full object-contain object-left transition-all duration-300 ${
                isScrolled
                  ? "h-10 sm:h-12 md:h-14 lg:h-14 xl:h-16"
                  : "h-12 sm:h-14 md:h-16 lg:h-[68px] xl:h-20"
              }`}
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = "https://customer-assets.emergentagent.com/job_citp-booking-sys/artifacts/38auf6m6_aissmscoe-logo.jpg";
              }}
            />
          </div>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex shrink-0 items-center gap-1 xl:gap-1.5 bg-[#FDF8F2] p-1.5 rounded-full border border-[#1B2A55]/10 shadow-inner">
            {navItems.map((item) => {
              const active = isActive(item.path);
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className={`flex items-center gap-1.5 xl:gap-2 px-3 xl:px-4 py-2 rounded-full text-xs xl:text-sm font-medium whitespace-nowrap transition-all duration-200 ${
                    active
                      ? "bg-[#1B2A55] text-white shadow-sm font-semibold"
                      : "text-slate-700 hover:text-[#C41E24] hover:bg-white/80"
                  }`}
                >
                  <Icon size={15} className={`shrink-0 ${active ? "text-[#D4A017]" : "text-slate-400"}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Action / Admin Access */}
          <div className="hidden md:flex shrink-0 items-center gap-2 xl:gap-3">
            {isAdmin ? (
              <button
                onClick={() => navigate("/admin/dashboard")}
                className="flex items-center gap-1.5 xl:gap-2 px-3.5 xl:px-4 py-2 rounded-lg bg-[#1B2A55] text-white hover:bg-[#101B37] text-xs xl:text-sm font-semibold whitespace-nowrap shadow-sm transition-all"
              >
                <ShieldCheck size={16} className="text-[#D4A017] shrink-0" />
                <span>Admin Panel</span>
              </button>
            ) : (
              <button
                data-testid="admin-login-nav-btn"
                onClick={() => navigate("/admin/login")}
                className="flex items-center gap-1.5 px-3 xl:px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 hover:text-[#1B2A55] hover:border-[#1B2A55]/40 hover:bg-slate-50 text-xs font-semibold uppercase tracking-wider whitespace-nowrap transition-all"
              >
                <ShieldCheck size={15} className="text-[#1B2A55] shrink-0" />
                <span>Admin Login</span>
              </button>
            )}

            {location.pathname !== "/book" && (
              <button
                data-testid="nav-book-cta-btn"
                onClick={() => navigate("/book")}
                className="flex items-center gap-1.5 xl:gap-2 px-4 xl:px-5 py-2.5 rounded-lg bg-[#C41E24] hover:bg-[#8F1418] text-white text-xs xl:text-sm font-semibold whitespace-nowrap shadow-md hover:shadow-lg hover:scale-105 active:scale-95 transition-all"
              >
                <Sparkles size={16} className="text-[#D4A017] shrink-0" />
                <span>Book a Hall</span>
              </button>
            )}
          </div>

          {/* Mobile Hamburger Toggle */}
          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            {location.pathname !== "/book" && (
              <button
                onClick={() => navigate("/book")}
                className="px-3 py-1.5 rounded-lg bg-[#C41E24] text-white text-xs font-semibold"
              >
                Book
              </button>
            )}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle menu"
              className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors"
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden pt-4 pb-3 border-t border-slate-200 mt-3 animate-in slide-in-from-top-2 duration-200">
            <div className="flex flex-col gap-2">
              {navItems.map((item) => {
                const active = isActive(item.path);
                const Icon = item.icon;
                return (
                  <button
                    key={item.path}
                    onClick={() => {
                      navigate(item.path);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? "bg-[#1B2A55] text-white font-semibold"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Icon size={18} className={active ? "text-[#D4A017]" : "text-slate-400"} />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <div className="pt-2 border-t border-slate-100 mt-1 flex flex-col gap-2">
                <button
                  onClick={() => {
                    navigate(isAdmin ? "/admin/dashboard" : "/admin/login");
                    setMobileMenuOpen(false);
                  }}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 text-slate-700 text-sm font-semibold"
                >
                  <ShieldCheck size={16} />
                  <span>{isAdmin ? "Admin Dashboard" : "Administrator Login"}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};

export default Navbar;
