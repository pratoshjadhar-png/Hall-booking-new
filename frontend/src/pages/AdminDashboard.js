import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  LogOut,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  Trash2,
  Calendar,
  Mail,
  Printer,
  Search,
  BarChart3,
  ExternalLink,
  Eye,
  RefreshCw,
  AlertTriangle,
  CheckCheck
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";
import { format } from "date-fns";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell
} from "recharts";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

const REJECTION_PRESETS = [
  "Hall already reserved for an institutional / academic program",
  "Maintenance or technical inspection scheduled during requested slot",
  "Incomplete or unclear event details provided",
  "Requested timing conflicts with college examination / timetable",
];

const normalizeStatus = (status) => String(status || "pending").trim().toLowerCase();

const escapeHtml = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const formatDateTime = (iso) => {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
};

const AdminDashboard = ({ setIsAuthenticated }) => {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedHallFilter, setSelectedHallFilter] = useState("all");

  // Review modal & rejection workflow state
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [modalRejectOpen, setModalRejectOpen] = useState(false);
  const [modalRejectionReason, setModalRejectionReason] = useState("");
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectError, setRejectError] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [retryingEmailKey, setRetryingEmailKey] = useState(null);

  const adminName = localStorage.getItem("admin_name") || "Administrator";
  const token = localStorage.getItem("admin_token");

  const syncBookingInState = useCallback((updated) => {
    if (!updated) return;
    setBookings((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setSelectedBooking((prev) =>
      prev && prev.id === updated.id ? updated : prev
    );
  }, []);

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    try {
      const url = filter === "all" ? `${API}/bookings` : `${API}/bookings?status=${filter}`;
      const response = await axios.get(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      setBookings(response.data);
      setSelectedBooking((prev) => {
        if (!prev) return null;
        return response.data.find((b) => b.id === prev.id) || prev;
      });
    } catch (error) {
      if (error.response?.status === 401) {
        localStorage.removeItem("admin_token");
        localStorage.removeItem("admin_email");
        localStorage.removeItem("admin_name");
        if (setIsAuthenticated) setIsAuthenticated(false);
        toast.error("Session expired. Please sign in again.");
        navigate("/admin/login");
        return;
      }
      toast.error("Failed to fetch bookings");
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [filter, token, navigate, setIsAuthenticated]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const handleApprove = async (booking) => {
    if (actionLoadingId) return;
    setActionLoadingId(booking.id);
    try {
      const response = await axios.patch(
        `${API}/bookings/${booking.id}/status`,
        { status: "approved" },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const updated = response.data;
      syncBookingInState(updated);
      if (updated.last_email_status === "failed") {
        toast.warning(
          "Booking approved, but confirmation email failed to send. You can retry from the dashboard."
        );
      } else {
        toast.success("Booking approved and confirmation email sent!");
      }
      fetchBookings();
    } catch (error) {
      const detail = error.response?.data?.detail || "Failed to approve booking";
      toast.error(detail);
      console.error(error);
    } finally {
      setActionLoadingId(null);
    }
  };

  const openRejectDialog = (booking) => {
    setRejectTarget(booking);
    setRejectionReason("");
    setRejectError("");
  };

  const submitRejection = async (bookingId, reasonText) => {
    const cleaned = (reasonText || "").trim();
    if (!cleaned) {
      setRejectError("Please enter a reason for rejection.");
      return false;
    }

    if (actionLoadingId) return false;
    setActionLoadingId(bookingId);
    setRejectError("");

    try {
      const response = await axios.patch(
        `${API}/bookings/${bookingId}/status`,
        { status: "rejected", rejection_reason: cleaned },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const updated = response.data;
      syncBookingInState(updated);
      if (updated.last_email_status === "failed") {
        toast.warning(
          "Booking rejected, but rejection email failed to send. You can retry from the dashboard."
        );
      } else {
        toast.success("Booking rejected and notification email sent.");
      }
      setRejectTarget(null);
      setRejectionReason("");
      setModalRejectOpen(false);
      setModalRejectionReason("");
      fetchBookings();
      return true;
    } catch (error) {
      const detail = error.response?.data?.detail || "Failed to reject booking";
      setRejectError(detail);
      toast.error(detail);
      console.error(error);
      return false;
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    await submitRejection(rejectTarget.id, rejectionReason);
  };

  const handleRetryEmail = async (booking, notificationType = null) => {
    const retryKey = `${booking.id}:${notificationType || "auto"}`;
    if (retryingEmailKey) return;
    setRetryingEmailKey(retryKey);

    try {
      const payload = notificationType ? { notification_type: notificationType } : {};
      const response = await axios.post(
        `${API}/bookings/${booking.id}/retry-email`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const updated = response.data;
      syncBookingInState(updated);
      if (updated.last_email_status === "sent") {
        toast.success(`Email sent successfully to ${updated.email}!`);
      } else {
        toast.error(updated.last_email_error || "Email retry failed.");
      }
      fetchBookings();
    } catch (error) {
      const detail = error.response?.data?.detail || "Failed to retry email notification";
      toast.error(detail);
      console.error(error);
    } finally {
      setRetryingEmailKey(null);
    }
  };

  const handleDelete = async (bookingId) => {
    if (!window.confirm("Are you sure you want to permanently delete this booking record?")) {
      return;
    }

    try {
      await axios.delete(`${API}/bookings/${bookingId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (selectedBooking?.id === bookingId) {
        setSelectedBooking(null);
      }
      toast.success("Booking record deleted successfully");
      fetchBookings();
    } catch (error) {
      if (error.response?.status === 401) {
        localStorage.removeItem("admin_token");
        localStorage.removeItem("admin_email");
        localStorage.removeItem("admin_name");
        if (setIsAuthenticated) setIsAuthenticated(false);
        toast.error("Session expired. Please sign in again.");
        navigate("/admin/login");
        return;
      }
      toast.error(error.response?.data?.detail || "Failed to delete booking");
      console.error(error);
    }
  };

  const handleExport = async () => {
    try {
      const response = await axios.get(`${API}/bookings/export`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: "blob",
        timeout: 20000,
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `aissms_bookings_${format(new Date(), "yyyy-MM-dd")}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success("Excel report exported successfully");
    } catch (error) {
      if (error.response?.status === 401) {
        localStorage.removeItem("admin_token");
        localStorage.removeItem("admin_email");
        localStorage.removeItem("admin_name");
        if (setIsAuthenticated) setIsAuthenticated(false);
        toast.error("Session expired. Please sign in again.");
        navigate("/admin/login");
        return;
      }
      toast.error("Failed to export bookings");
      console.error(error);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("admin_token");
    localStorage.removeItem("admin_email");
    localStorage.removeItem("admin_name");
    setIsAuthenticated(false);
    toast.success("Logged out successfully");
    navigate("/admin/login");
  };

  const handlePrint = (booking) => {
    const normalized = normalizeStatus(booking.status);
    const statusColor = {
      approved: "#1E8E3E",
      rejected: "#C41E24",
      pending: "#D4A017"
    }[normalized] || "#1B2A55";

    const statusBg = {
      approved: "#f0fdf4",
      rejected: "#fef2f2",
      pending: "#fdf8f2"
    }[normalized] || "#f9fafb";

    const statusLabel = normalized.toUpperCase();
    const reviewerInfo =
      normalized === "approved" && booking.approved_by
        ? `${escapeHtml(booking.approved_by.name || booking.approved_by.email)} (${formatDateTime(booking.approved_at)})`
        : normalized === "rejected" && booking.rejected_by
        ? `${escapeHtml(booking.rejected_by.name || booking.rejected_by.email)} (${formatDateTime(booking.rejected_at)})`
        : "";

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("Popup blocked. Please allow popups for this site to print the booking slip.");
      return;
    }
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8" />
        <title>AISSMS COE – Official Booking Slip #${escapeHtml(booking.booking_ref_id)}</title>
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body { font-family: 'Segoe UI', Arial, sans-serif; background: #f4f6f9; padding: 32px; color: #111827; }
          .card { background: #fff; border-radius: 12px; max-width: 820px; margin: 0 auto;
                  box-shadow: 0 4px 20px rgba(0,0,0,0.10); overflow: hidden; border: 1px solid #e5e7eb; }
          .header { background: #fff; border-bottom: 3px solid #C41E24; padding: 30px 40px; text-align: center; }
          .header h1 { color: #C41E24; font-size: 26px; font-weight: 800; letter-spacing: 0.5px; }
          .header h2 { color: #1B2A55; font-size: 16px; font-weight: 700; margin-top: 4px; }
          .header p { color: #6b7280; font-size: 12px; margin-top: 6px; }
          .ref-box { text-align: center; padding: 20px 40px 10px; }
          .ref-label { font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 1.5px; font-weight: 700; }
          .ref-code { display: inline-block; background: #C41E24; color: #fff;
                      font-size: 36px; font-weight: 800; border-radius: 10px;
                      padding: 8px 36px; letter-spacing: 8px; margin: 8px 0; font-family: monospace; }
          .status-banner { margin: 0 40px 16px; border-radius: 8px; padding: 10px 16px;
                           background: ${statusBg}; text-align: center;
                           border: 1px solid ${statusColor}50; }
          .status-banner span { color: ${statusColor}; font-weight: 700; font-size: 14px; }
          .details { padding: 0 40px 24px; }
          table { width: 100%; border-collapse: collapse; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; }
          th { background: #1B2A55; color: #fff; padding: 10px 16px; text-align: left; font-size: 12px;
               font-weight: 700; }
          td.label { width: 35%; background: #f9fafb; padding: 9px 16px; font-size: 12px;
                     color: #4b5563; font-weight: 600; border-bottom: 1px solid #e5e7eb; }
          td.value { padding: 9px 16px; font-size: 12px; color: #111827; border-bottom: 1px solid #e5e7eb; font-weight: 500; }
          .sign-area { margin: 24px 40px 20px; display: flex; justify-content: space-between; padding-top: 30px; }
          .sign-box { text-align: center; width: 200px; border-top: 1px dashed #9ca3af; padding-top: 6px; font-size: 11px; color: #4b5563; }
          .footer { background: #f9fafb; border-top: 1px solid #e5e7eb; padding: 14px 40px;
                    text-align: center; font-size: 11px; color: #9ca3af; }
          @media print {
            body { background: #fff; padding: 0; }
            .card { box-shadow: none; border: none; }
          }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="header">
            <h1>ALL INDIA SHRI SHIVAJI MEMORIAL SOCIETY</h1>
            <h2>COLLEGE OF ENGINEERING, PUNE</h2>
            <p>1, Kennedy Road, Near R.T.O., Pune - 411 001 | Autonomous Institute Affiliated to SPPU (Estd. 1917)</p>
            <p style="color: #C41E24; font-weight: 700; margin-top: 6px;">SEMINAR HALL BOOKING CONFIRMATION SLIP</p>
          </div>
          <div class="ref-box">
            <div class="ref-label">Booking Reference Code</div>
            <div class="ref-code">${escapeHtml(booking.booking_ref_id)}</div>
          </div>
          <div class="status-banner">
            <span>Status: ${escapeHtml(statusLabel)}</span>
          </div>
          <div class="details">
            <table>
              <tr><th colspan="2">Event & Reservation Particulars</th></tr>
              <tr><td class="label">Seminar Hall</td><td class="value"><strong>${escapeHtml(booking.hall_name)}</strong></td></tr>
              <tr><td class="label">Date of Event</td><td class="value"><strong>${escapeHtml(booking.date)}</strong></td></tr>
              <tr><td class="label">Time Duration</td><td class="value">${escapeHtml(booking.time_from)} – ${escapeHtml(booking.time_to)}</td></tr>
              <tr><td class="label">Event Purpose</td><td class="value">${escapeHtml(booking.purpose)}</td></tr>
              <tr><td class="label">Department / Cell</td><td class="value">${escapeHtml(booking.department)}</td></tr>
              <tr><td class="label">Booking Category</td><td class="value">${escapeHtml(String(booking.booking_type || "").toUpperCase())}</td></tr>
              <tr><td class="label">Faculty / In-Charge</td><td class="value">${escapeHtml(booking.faculty_name)}</td></tr>
              ${booking.other_specification ? `<tr><td class="label">Specification</td><td class="value">${escapeHtml(booking.other_specification)}</td></tr>` : ""}
              <tr><td class="label">Official Email</td><td class="value">${escapeHtml(booking.email)}</td></tr>
              <tr><td class="label">Contact Mobile</td><td class="value">${escapeHtml(booking.mobile)}</td></tr>
              ${booking.rejection_reason ? `<tr><td class="label">Reason for Rejection</td><td class="value" style="color:#991B1B;">${escapeHtml(booking.rejection_reason)}</td></tr>` : ""}
              ${reviewerInfo ? `<tr><td class="label">Reviewed By</td><td class="value">${reviewerInfo}</td></tr>` : ""}
              <tr><td class="label">Generated Timestamp</td><td class="value">${escapeHtml(new Date(booking.created_at).toLocaleString())}</td></tr>
            </table>
          </div>
          <div class="sign-area">
            <div class="sign-box">Applicant / Organizer</div>
            <div class="sign-box">Hall In-Charge</div>
            <div class="sign-box">Principal / Dean</div>
          </div>
          <div class="footer">
            AISSMS College of Engineering, Pune &bull; Printed on ${escapeHtml(new Date().toLocaleString())}<br/>
            This is an official system-generated reservation slip.
          </div>
        </div>
        <script>window.onload = function() { window.print(); }<\/script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  const getStatusBadge = (status) => {
    switch (normalizeStatus(status)) {
      case "approved":
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-[#1E8E3E]/10 text-[#1E8E3E] border border-[#1E8E3E]/30">
            APPROVED
          </span>
        );
      case "rejected":
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-700 border border-red-200">
            REJECTED
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
            PENDING
          </span>
        );
    }
  };

  const getEmailBadge = (booking) => {
    if (!booking.last_email_status) return null;
    if (booking.last_email_status === "sent") {
      return (
        <span
          className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full"
          title={`Sent (${booking.last_email_type || "notification"}) at ${formatDateTime(booking.last_email_at)}`}
        >
          <CheckCheck size={11} />
          <span>Email Sent</span>
        </span>
      );
    }
    if (booking.last_email_status === "failed") {
      const isRetrying = retryingEmailKey?.startsWith(`${booking.id}:`);
      return (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span
            data-testid={`email-failed-badge-${booking.id}`}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full"
            title={booking.last_email_error || "Email delivery failed"}
          >
            <AlertTriangle size={11} />
            <span>Email Failed</span>
          </span>
          <button
            type="button"
            data-testid={`retry-email-btn-${booking.id}`}
            disabled={!!retryingEmailKey}
            onClick={(e) => {
              e.stopPropagation();
              handleRetryEmail(booking);
            }}
            className="inline-flex items-center gap-1 text-[10px] font-bold text-[#1B2A55] bg-slate-100 hover:bg-slate-200 border border-slate-300 px-2 py-0.5 rounded-full transition-colors disabled:opacity-50"
          >
            <RefreshCw size={10} className={isRetrying ? "animate-spin" : ""} />
            <span>{isRetrying ? "Retrying..." : "Retry"}</span>
          </button>
        </div>
      );
    }
    return null;
  };

  const stats = useMemo(() => {
    return {
      total: bookings.length,
      pending: bookings.filter((b) => normalizeStatus(b.status) === "pending").length,
      approved: bookings.filter((b) => normalizeStatus(b.status) === "approved").length,
      rejected: bookings.filter((b) => normalizeStatus(b.status) === "rejected").length,
      failedEmails: bookings.filter((b) => b.last_email_status === "failed").length,
    };
  }, [bookings]);

  const statusChartData = useMemo(() => {
    return [
      { name: "Approved", value: stats.approved, color: "#1E8E3E" },
      { name: "Pending", value: stats.pending, color: "#D4A017" },
      { name: "Rejected", value: stats.rejected, color: "#C41E24" },
    ];
  }, [stats]);

  const hallChartData = useMemo(() => {
    const counts = {};
    bookings.forEach((b) => {
      counts[b.hall_name] = (counts[b.hall_name] || 0) + 1;
    });
    return Object.keys(counts).map((name) => ({
      name: name.replace(" Seminar Hall", "").replace(" Hall", ""),
      bookings: counts[name],
    }));
  }, [bookings]);

  const availableHalls = useMemo(() => {
    const unique = new Set(["CITP Hall"]);
    bookings.forEach((b) => {
      if (b.hall_name) unique.add(b.hall_name);
    });
    return Array.from(unique);
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return bookings.filter((b) => {
      const matchSearch =
        q === "" ||
        (b.faculty_name || "").toLowerCase().includes(q) ||
        (b.department || "").toLowerCase().includes(q) ||
        (b.purpose || "").toLowerCase().includes(q) ||
        String(b.booking_ref_id || "").includes(searchQuery) ||
        (b.hall_name || "").toLowerCase().includes(q);

      const matchHall =
        selectedHallFilter === "all" || b.hall_name === selectedHallFilter;

      return matchSearch && matchHall;
    });
  }, [bookings, searchQuery, selectedHallFilter]);

  return (
    <div className="min-h-screen bg-[#FDF8F2] flex flex-col selection:bg-[#C41E24] selection:text-white">
      {/* ── Admin Top Header ── */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-1.5 rounded-xl bg-white border border-slate-200 shadow-sm">
              <img
                src="/assets/aissms-logo.jpg"
                alt="AISSMS Logo"
                className="h-10 w-auto object-contain"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.style.display = "none";
                }}
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-heading text-lg sm:text-xl font-bold text-[#1B2A55] leading-tight">
                  Admin Dashboard
                </h1>
                <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#1E8E3E]/10 text-[#1E8E3E]">
                  Live
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                Signed in as <span className="font-bold text-slate-800">{adminName}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => navigate("/")}
              className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-slate-600 hover:text-[#1B2A55] hover:bg-slate-50 text-xs font-semibold transition-colors"
            >
              <ExternalLink size={14} />
              <span>Public Portal</span>
            </button>

            <button
              data-testid="export-btn"
              onClick={handleExport}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold shadow-sm transition-all"
            >
              <Download size={15} className="text-[#1E8E3E]" />
              <span className="hidden sm:inline">Export Excel</span>
            </button>

            <button
              data-testid="logout-btn"
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C41E24] hover:bg-[#8F1418] text-white text-xs font-semibold shadow-sm hover:shadow-md transition-all"
            >
              <LogOut size={15} />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* ── Main Dashboard Body ── */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8">
        {/* ── Stats Metric Cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider mb-2">
              <span>Total Requests</span>
              <Calendar size={18} className="text-slate-400" />
            </div>
            <p className="font-heading text-3xl sm:text-4xl font-extrabold text-[#1B2A55]">
              {stats.total}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">All historical bookings</p>
          </div>

          <div className="bg-white rounded-2xl border border-amber-200 bg-gradient-to-br from-white to-amber-50/40 p-5 sm:p-6 shadow-sm">
            <div className="flex items-center justify-between text-amber-800 text-xs font-bold uppercase tracking-wider mb-2">
              <span>Pending Review</span>
              <Clock size={18} className="text-[#D4A017]" />
            </div>
            <p className="font-heading text-3xl sm:text-4xl font-extrabold text-[#D4A017]">
              {stats.pending}
            </p>
            <p className="text-[11px] text-amber-700 font-medium mt-1">Action required</p>
          </div>

          <div className="bg-white rounded-2xl border border-green-200 bg-gradient-to-br from-white to-green-50/40 p-5 sm:p-6 shadow-sm">
            <div className="flex items-center justify-between text-green-800 text-xs font-bold uppercase tracking-wider mb-2">
              <span>Approved</span>
              <CheckCircle2 size={18} className="text-[#1E8E3E]" />
            </div>
            <p className="font-heading text-3xl sm:text-4xl font-extrabold text-[#1E8E3E]">
              {stats.approved}
            </p>
            <p className="text-[11px] text-green-700 font-medium mt-1">Confirmed reservations</p>
          </div>

          <div className="bg-white rounded-2xl border border-red-200 bg-gradient-to-br from-white to-red-50/40 p-5 sm:p-6 shadow-sm">
            <div className="flex items-center justify-between text-red-800 text-xs font-bold uppercase tracking-wider mb-2">
              <span>Rejected</span>
              <XCircle size={18} className="text-[#C41E24]" />
            </div>
            <p className="font-heading text-3xl sm:text-4xl font-extrabold text-[#C41E24]">
              {stats.rejected}
            </p>
            <p className="text-[11px] text-red-700 font-medium mt-1">Declined requests</p>
          </div>
        </div>

        {/* ── Failed Email Alert Banner ── */}
        {stats.failedEmails > 0 && (
          <div
            data-testid="failed-emails-alert"
            className="bg-red-50 border border-red-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3 text-red-900 shadow-sm"
          >
            <AlertTriangle size={20} className="text-[#C41E24] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm">
              <p className="font-bold">
                {stats.failedEmails} booking notification{" "}
                {stats.failedEmails === 1 ? "email has" : "emails have"} failed to deliver.
              </p>
              <p className="text-red-700 mt-0.5">
                Check your email settings (SMTP or Resend) in the backend configuration, then click{" "}
                <strong>Retry</strong> on the affected booking row or inside its details modal.
              </p>
            </div>
          </div>
        )}

        {/* ── Visual Analytics Section (Charts) ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Hall Occupancy Distribution Bar Chart */}
          <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <BarChart3 size={18} className="text-[#1B2A55]" />
                <h3 className="font-heading text-base font-bold text-[#1B2A55]">
                  Venue Utilization
                </h3>
              </div>
              <span className="text-xs text-slate-500 font-medium">All Time</span>
            </div>

            <div className="h-56 w-full">
              {hallChartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  No booking data to display
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hallChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#475569" }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid #e2e8f0",
                        boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                        fontSize: "12px"
                      }}
                    />
                    <Bar dataKey="bookings" fill="#1B2A55" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Status Breakdown Donut Chart */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-100">
              <h3 className="font-heading text-base font-bold text-[#1B2A55]">
                Status Breakdown
              </h3>
              <span className="text-xs text-slate-500 font-medium">Overview</span>
            </div>

            <div className="h-44 w-full flex items-center justify-center">
              {stats.total === 0 ? (
                <span className="text-xs text-slate-400">No data available</span>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={65}
                      paddingAngle={4}
                    >
                      {statusChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid #e2e8f0",
                        fontSize: "12px"
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="flex items-center justify-center gap-4 text-xs pt-2 border-t border-slate-100">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1E8E3E]" />
                <span className="text-slate-600">Approved ({stats.approved})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D4A017]" />
                <span className="text-slate-600">Pending ({stats.pending})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C41E24]" />
                <span className="text-slate-600">Rejected ({stats.rejected})</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Filters & Search Control Bar ── */}
        <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            {/* Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              {[
                { key: "all", label: "All Bookings" },
                { key: "pending", label: "Pending Review" },
                { key: "approved", label: "Approved" },
                { key: "rejected", label: "Rejected" },
              ].map((item) => (
                <button
                  key={item.key}
                  data-testid={`filter-${item.key}-btn`}
                  onClick={() => setFilter(item.key)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                    filter === item.key
                      ? "bg-[#1B2A55] text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Hall filter & search */}
            <div className="flex items-center gap-3 w-full md:w-auto">
              <div className="relative flex-1 md:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search organizer, dept, ID..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#C41E24]"
                />
              </div>

              <select
                value={selectedHallFilter}
                onChange={(e) => setSelectedHallFilter(e.target.value)}
                className="h-10 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#C41E24]"
              >
                <option value="all">All Halls</option>
                {availableHalls.map((hall) => (
                  <option key={hall} value={hall}>
                    {hall}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* ── Bookings Data Table ── */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-md overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="font-heading text-lg sm:text-xl font-bold text-[#1B2A55]">
                Reservation Records ({filteredBookings.length})
              </h2>
              <p className="text-xs text-slate-500">
                Click any booking to inspect details, or use Approve / Reject to update status and send email notifications.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-20 flex items-center justify-center">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#C41E24]" />
            </div>
          ) : filteredBookings.length === 0 ? (
            <div className="py-16 text-center">
              <Calendar className="mx-auto text-slate-300 mb-3" size={44} />
              <p className="text-sm font-semibold text-slate-700">No booking requests found</p>
              <p className="text-xs text-slate-400 mt-1">Try resetting the status filter or search term</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#1B2A55] text-white text-[11px] font-bold uppercase tracking-wider">
                    <th className="py-3.5 px-5">Ref ID & Hall</th>
                    <th className="py-3.5 px-5">Date & Timing</th>
                    <th className="py-3.5 px-5">Organizer & Dept</th>
                    <th className="py-3.5 px-5">Purpose</th>
                    <th className="py-3.5 px-5">Status & Email</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredBookings.map((b) => {
                    const statusLower = normalizeStatus(b.status);
                    const isUpdating = actionLoadingId === b.id;
                    return (
                      <tr
                        key={b.id}
                        data-testid={`booking-row-${b.id}`}
                        onClick={() => {
                          setSelectedBooking(b);
                          setModalRejectOpen(false);
                          setModalRejectionReason("");
                          setRejectError("");
                        }}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        {/* ID & Hall */}
                        <td className="py-4 px-5">
                          <span className="inline-block px-2 py-0.5 rounded font-mono font-bold text-xs bg-slate-100 text-slate-800 border border-slate-200">
                            #{b.booking_ref_id}
                          </span>
                          <p className="font-bold text-sm text-[#1B2A55] mt-1">{b.hall_name}</p>
                        </td>

                        {/* Date & Time */}
                        <td className="py-4 px-5">
                          <span className="font-semibold text-slate-900 block">{b.date}</span>
                          <span className="text-slate-500 font-medium flex items-center gap-1 mt-0.5">
                            <Clock size={12} className="text-[#C41E24]" />
                            <span>{b.time_from} – {b.time_to}</span>
                          </span>
                        </td>

                        {/* Faculty & Dept */}
                        <td className="py-4 px-5">
                          <span className="font-semibold text-slate-900 block">
                            {b.faculty_name}
                          </span>
                          <span className="text-slate-500 block">{b.department}</span>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1">
                            <span>{b.mobile}</span>
                            <span>•</span>
                            <span className="truncate max-w-[140px]">{b.email}</span>
                          </div>
                        </td>

                        {/* Purpose */}
                        <td className="py-4 px-5 max-w-xs">
                          <p className="text-slate-700 line-clamp-2 leading-relaxed">{b.purpose}</p>
                          {b.other_specification && (
                            <span className="text-[10px] text-amber-700 font-medium block mt-0.5">
                              Note: {b.other_specification}
                            </span>
                          )}
                          {b.rejection_reason && (
                            <span className="text-[10px] text-red-700 font-medium block mt-1 line-clamp-1">
                              Rejection: {b.rejection_reason}
                            </span>
                          )}
                        </td>

                        {/* Status & Email delivery */}
                        <td className="py-4 px-5">
                          <div>{getStatusBadge(b.status)}</div>
                          {getEmailBadge(b)}
                        </td>

                        {/* Actions */}
                        <td
                          className="py-4 px-5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              data-testid={`view-btn-${b.id}`}
                              aria-label={`View booking ${b.booking_ref_id}`}
                              onClick={() => {
                                setSelectedBooking(b);
                                setModalRejectOpen(false);
                                setModalRejectionReason("");
                                setRejectError("");
                              }}
                              className="p-2 rounded-lg bg-slate-100 text-[#1B2A55] hover:bg-slate-200 transition-colors"
                              title="View Booking Details"
                            >
                              <Eye size={16} />
                            </button>

                            {statusLower === "pending" && (
                              <>
                                <button
                                  data-testid={`approve-btn-${b.id}`}
                                  aria-label={`Approve booking ${b.booking_ref_id}`}
                                  disabled={isUpdating}
                                  onClick={() => handleApprove(b)}
                                  className="p-2 rounded-lg bg-green-50 text-[#1E8E3E] hover:bg-green-100 transition-colors disabled:opacity-50"
                                  title="Approve Request"
                                >
                                  <CheckCircle2 size={16} />
                                </button>
                                <button
                                  data-testid={`reject-btn-${b.id}`}
                                  aria-label={`Reject booking ${b.booking_ref_id}`}
                                  disabled={isUpdating}
                                  onClick={() => openRejectDialog(b)}
                                  className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors disabled:opacity-50"
                                  title="Reject Request"
                                >
                                  <XCircle size={16} />
                                </button>
                              </>
                            )}

                            <button
                              data-testid={`print-btn-${b.id}`}
                              aria-label={`Print slip for booking ${b.booking_ref_id}`}
                              onClick={() => handlePrint(b)}
                              className="p-2 rounded-lg bg-slate-100 text-[#1B2A55] hover:bg-slate-200 transition-colors"
                              title="Print Official Slip"
                            >
                              <Printer size={16} />
                            </button>

                            <button
                              data-testid={`delete-btn-${b.id}`}
                              aria-label={`Delete booking ${b.booking_ref_id}`}
                              onClick={() => handleDelete(b.id)}
                              className="p-2 rounded-lg bg-slate-100 text-red-600 hover:bg-red-50 transition-colors"
                              title="Delete Record"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* ── Booking Details & Review Dialog ── */}
      <Dialog
        open={!!selectedBooking}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedBooking(null);
            setModalRejectOpen(false);
            setModalRejectionReason("");
            setRejectError("");
          }
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-white">
          {selectedBooking && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                  <div>
                    <span className="text-xs font-mono font-bold text-[#C41E24] uppercase tracking-wider">
                      Booking Ref #{selectedBooking.booking_ref_id}
                    </span>
                    <DialogTitle className="text-xl font-bold text-[#1B2A55] mt-0.5">
                      {selectedBooking.hall_name}
                    </DialogTitle>
                  </div>
                  {getStatusBadge(selectedBooking.status)}
                </div>
                <DialogDescription className="text-xs text-slate-500">
                  Submitted on {formatDateTime(selectedBooking.created_at)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5 py-2 text-sm">
                {/* Booking Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#FDF8F2] p-4 rounded-xl border border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-500 font-semibold block">Applicant / Organizer</span>
                    <span className="text-slate-900 font-bold">
                      {selectedBooking.faculty_name} ({String(selectedBooking.booking_type || "faculty").toUpperCase()})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-semibold block">Department / Cell</span>
                    <span className="text-slate-900 font-bold">{selectedBooking.department}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-semibold block">Booking Date</span>
                    <span className="text-slate-900 font-bold">{selectedBooking.date}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-semibold block">Time Slot</span>
                    <span className="text-slate-900 font-bold">
                      {selectedBooking.time_from} – {selectedBooking.time_to}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-semibold block">Email Address</span>
                    <span className="text-slate-900 font-semibold break-all">{selectedBooking.email}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-semibold block">Mobile Number</span>
                    <span className="text-slate-900 font-semibold">{selectedBooking.mobile}</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500 font-semibold block">Event Purpose</span>
                    <p className="text-slate-900 mt-0.5 leading-relaxed">{selectedBooking.purpose}</p>
                  </div>
                  {selectedBooking.other_specification && (
                    <div className="sm:col-span-2">
                      <span className="text-slate-500 font-semibold block">Specification</span>
                      <p className="text-slate-900 mt-0.5">{selectedBooking.other_specification}</p>
                    </div>
                  )}
                </div>

                {/* Approval / Rejection Audit Box */}
                {normalizeStatus(selectedBooking.status) === "approved" && (
                  <div className="p-3.5 rounded-xl bg-green-50 border border-green-200 text-xs text-green-900">
                    <p className="font-bold">Approved</p>
                    <p className="mt-0.5">
                      Reviewed by{" "}
                      <strong>
                        {selectedBooking.approved_by?.name || selectedBooking.approved_by?.email || "Administrator"}
                      </strong>{" "}
                      on {formatDateTime(selectedBooking.approved_at)}
                    </p>
                  </div>
                )}

                {normalizeStatus(selectedBooking.status) === "rejected" && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
                    <p className="font-bold">Rejected</p>
                    {selectedBooking.rejection_reason && (
                      <p>
                        <strong>Reason:</strong> {selectedBooking.rejection_reason}
                      </p>
                    )}
                    <p className="text-red-700">
                      Reviewed by{" "}
                      <strong>
                        {selectedBooking.rejected_by?.name || selectedBooking.rejected_by?.email || "Administrator"}
                      </strong>{" "}
                      on {formatDateTime(selectedBooking.rejected_at)}
                    </p>
                  </div>
                )}

                {/* Email Notification History */}
                <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#1B2A55] flex items-center gap-1.5">
                      <Mail size={14} />
                      <span>Email Notifications</span>
                    </h4>
                  </div>

                  {!selectedBooking.email_notifications ||
                  Object.keys(selectedBooking.email_notifications).length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No email notification records logged for this booking yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {Object.entries(selectedBooking.email_notifications).map(([key, info]) => {
                        const isFailed = info?.status === "failed";
                        const retryKey = `${selectedBooking.id}:${key}`;
                        return (
                          <div
                            key={key}
                            className={`p-2.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                              isFailed
                                ? "bg-red-50 border-red-200 text-red-900"
                                : "bg-slate-50 border-slate-200 text-slate-700"
                            }`}
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold uppercase">{key}</span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                    isFailed
                                      ? "bg-red-200 text-red-900"
                                      : "bg-emerald-100 text-emerald-800"
                                  }`}
                                >
                                  {info?.status || "unknown"}
                                </span>
                                {info?.provider && (
                                  <span className="text-[10px] font-semibold uppercase text-slate-500">
                                    via {info.provider}
                                  </span>
                                )}
                                <span className="text-[11px] text-slate-500">
                                  Attempts: {info?.attempts || 1}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                To: {info?.recipient || selectedBooking.email} &bull;{" "}
                                {formatDateTime(info?.sent_at || info?.last_attempt_at)}
                              </p>
                              {isFailed && info?.error && (
                                <p className="text-[11px] text-red-700 font-medium mt-1">
                                  Error: {info.error}
                                </p>
                              )}
                            </div>

                            {isFailed && (
                              <button
                                type="button"
                                data-testid={`modal-retry-email-${key}`}
                                disabled={!!retryingEmailKey}
                                onClick={() => handleRetryEmail(selectedBooking, key)}
                                className="px-3 py-1.5 rounded-lg bg-[#1B2A55] hover:bg-[#101B37] text-white text-xs font-semibold flex items-center gap-1.5 self-start sm:self-center shrink-0 disabled:opacity-50"
                              >
                                <RefreshCw
                                  size={12}
                                  className={retryingEmailKey === retryKey ? "animate-spin" : ""}
                                />
                                <span>Retry Email</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Inline Rejection Reason Input inside Details Modal */}
                {normalizeStatus(selectedBooking.status) === "pending" && modalRejectOpen && (
                  <div className="p-4 rounded-xl bg-red-50/70 border border-red-200 space-y-3">
                    <label className="text-xs font-bold uppercase tracking-wider text-red-900 block">
                      Reason for Rejection *
                    </label>
                    <textarea
                      data-testid="modal-rejection-reason-input"
                      rows={3}
                      maxLength={500}
                      value={modalRejectionReason}
                      onChange={(e) => {
                        setModalRejectionReason(e.target.value);
                        if (rejectError) setRejectError("");
                      }}
                      placeholder="Enter clear reason for rejecting this booking request (sent to booker)..."
                      className="w-full rounded-xl border border-red-300 bg-white p-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {REJECTION_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setModalRejectionReason(preset)}
                          className="text-[10px] px-2.5 py-1 rounded-full bg-white border border-red-200 text-red-800 hover:bg-red-100 transition-colors"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    {rejectError && (
                      <p className="text-xs font-semibold text-red-700">{rejectError}</p>
                    )}
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setModalRejectOpen(false);
                          setRejectError("");
                        }}
                        className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        data-testid="modal-confirm-reject-btn"
                        disabled={actionLoadingId === selectedBooking.id}
                        onClick={() => submitRejection(selectedBooking.id, modalRejectionReason)}
                        className="px-4 py-2 rounded-lg bg-[#C41E24] hover:bg-[#8F1418] text-white text-xs font-bold disabled:opacity-50"
                      >
                        {actionLoadingId === selectedBooking.id
                          ? "Rejecting..."
                          : "Confirm Rejection & Send Email"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter className="gap-2 sm:gap-2">
                {normalizeStatus(selectedBooking.status) === "pending" && !modalRejectOpen && (
                  <>
                    <button
                      type="button"
                      data-testid="modal-reject-btn"
                      disabled={actionLoadingId === selectedBooking.id}
                      onClick={() => {
                        setModalRejectOpen(true);
                        setRejectError("");
                      }}
                      className="px-4 py-2.5 rounded-xl border border-red-300 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <XCircle size={15} />
                      <span>Reject Request</span>
                    </button>
                    <button
                      type="button"
                      data-testid="modal-approve-btn"
                      disabled={actionLoadingId === selectedBooking.id}
                      onClick={() => handleApprove(selectedBooking)}
                      className="px-5 py-2.5 rounded-xl bg-[#1E8E3E] hover:bg-green-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50"
                    >
                      <CheckCircle2 size={15} />
                      <span>
                        {actionLoadingId === selectedBooking.id
                          ? "Approving..."
                          : "Approve & Send Email"}
                      </span>
                    </button>
                  </>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Reject Booking Reason Dialog (from table row action) ── */}
      <Dialog
        open={!!rejectTarget}
        onOpenChange={(open) => {
          if (!open) {
            setRejectTarget(null);
            setRejectionReason("");
            setRejectError("");
          }
        }}
      >
        <DialogContent className="max-w-lg bg-white">
          {rejectTarget && (
            <form onSubmit={handleRejectSubmit} className="space-y-4">
              <DialogHeader>
                <DialogTitle className="text-lg font-bold text-[#1B2A55]">
                  Reject Booking #{rejectTarget.booking_ref_id}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-600">
                  {rejectTarget.hall_name} &bull; {rejectTarget.date} ({rejectTarget.time_from} –{" "}
                  {rejectTarget.time_to}) &bull; {rejectTarget.faculty_name}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block">
                  Reason for Rejection *
                </label>
                <textarea
                  data-testid="rejection-reason-input"
                  rows={3}
                  maxLength={500}
                  value={rejectionReason}
                  onChange={(e) => {
                    setRejectionReason(e.target.value);
                    if (rejectError) setRejectError("");
                  }}
                  placeholder="Enter reason for rejecting this booking request (included in rejection email)..."
                  required
                  className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C41E24]"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {REJECTION_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setRejectionReason(preset);
                        setRejectError("");
                      }}
                      className="text-[10px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                {rejectError && (
                  <p className="text-xs font-semibold text-red-600">{rejectError}</p>
                )}
              </div>

              <DialogFooter className="gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRejectTarget(null);
                    setRejectionReason("");
                    setRejectError("");
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="confirm-reject-btn"
                  disabled={actionLoadingId === rejectTarget.id}
                  className="px-5 py-2 rounded-xl bg-[#C41E24] hover:bg-[#8F1418] text-white text-xs font-bold shadow-sm disabled:opacity-50"
                >
                  {actionLoadingId === rejectTarget.id
                    ? "Rejecting..."
                    : "Reject & Send Email"}
                </button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Admin Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500">
        AISSMS College of Engineering &bull; Autonomous Institute &bull; Administrative Portal &bull; Estd. 1917
      </footer>
    </div>
  );
};

export default AdminDashboard;
