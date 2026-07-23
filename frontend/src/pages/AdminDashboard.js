import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  LogOut,
  Download,
  CheckCircle,
  XCircle,
  Edit2,
  Trash2,
  Calendar,
  Clock,
  User,
  Mail,
  Phone,
  Building2,
  FileText,
  Printer
} from "lucide-react";
import { toast } from "sonner";
import axios from "axios";
import { format } from "date-fns";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const AdminDashboard = ({ setIsAuthenticated }) => {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);

  const adminName = localStorage.getItem('admin_name');
  const token = localStorage.getItem('admin_token');

  useEffect(() => {
    fetchBookings();
  }, [filter]);

  const fetchBookings = async () => {
    setLoading(true);
    try {
      const url = filter === "all" ? `${API}/bookings` : `${API}/bookings?status=${filter}`;
      const response = await axios.get(url);
      setBookings(response.data);
    } catch (error) {
      toast.error("Failed to fetch bookings");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async (bookingId, status) => {
    try {
      await axios.patch(
        `${API}/bookings/${bookingId}/status`,
        { status },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success(`Booking ${status} successfully`);
      fetchBookings();
    } catch (error) {
      toast.error(`Failed to ${status} booking`);
      console.error(error);
    }
  };

  const handleDelete = async (bookingId) => {
    if (!window.confirm("Are you sure you want to delete this booking?")) {
      return;
    }

    try {
      await axios.delete(`${API}/bookings/${bookingId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success("Booking deleted successfully");
      fetchBookings();
    } catch (error) {
      toast.error("Failed to delete booking");
      console.error(error);
    }
  };

  const handleExport = async () => {
    try {
      const response = await axios.get(`${API}/bookings/export`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob'
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `bookings_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();

      toast.success("Bookings exported successfully");
    } catch (error) {
      toast.error("Failed to export bookings");
      console.error(error);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_email');
    localStorage.removeItem('admin_name');
    setIsAuthenticated(false);
    toast.success("Logged out successfully");
    navigate("/admin/login");
  };

  const handlePrint = (booking) => {
    const statusColor = {
      approved: "#166534",
      rejected: "#991B1B",
      pending: "#92400e"
    }[booking.status] || "#374151";
    const statusBg = {
      approved: "#f0fdf4",
      rejected: "#fef2f2",
      pending: "#fffbeb"
    }[booking.status] || "#f9fafb";
    const statusLabel = booking.status.charAt(0).toUpperCase() + booking.status.slice(1);

    const printWindow = window.open("", "_blank");
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8" />
        <title>Booking Slip – Ref #${booking.booking_ref_id}</title>
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body { font-family: 'Segoe UI', Arial, sans-serif; background: #f4f6f9; padding: 32px; }
          .card { background: #fff; border-radius: 12px; max-width: 800px; margin: 0 auto;
                  box-shadow: 0 4px 20px rgba(0,0,0,0.10); overflow: hidden; }
          .header { background: #fff; border-bottom: 2px solid #991B1B; padding: 36px 44px; text-align: center; }
          .header h1 { color: #000; font-size: 38px; font-weight: 800; letter-spacing: 0.5px; white-space: nowrap; }
          .header p { color: #666; font-size: 18px; margin-top: 8px; font-weight: 500; }
          .ref-box { text-align: center; padding: 24px 36px 16px; }
          .ref-label { font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 1px; font-weight: 600; }
          .ref-code { display: inline-block; background: #991B1B; color: #fff;
                      font-size: 38px; font-weight: 800; border-radius: 10px;
                      padding: 10px 36px; letter-spacing: 6px; margin: 8px 0; }
          .status-banner { margin: 0 36px 20px; border-radius: 8px; padding: 12px 18px;
                           background: ${statusBg}; text-align: center;
                           border: 1px solid ${statusColor}40; }
          .status-banner span { color: ${statusColor}; font-weight: 700; font-size: 15px; }
          .details { padding: 0 36px 28px; }
          table { width: 100%; border-collapse: collapse; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; }
          th { background: #f9fafb; padding: 10px 16px; text-align: left; font-size: 12px; color: #374151;
               font-weight: 700; border-bottom: 1px solid #e5e7eb; }
          td.label { width: 38%; background: #f9fafb; padding: 10px 16px; font-size: 13px;
                     color: #6b7280; font-weight: 600; border-bottom: 1px solid #e5e7eb; }
          td.value { padding: 10px 16px; font-size: 13px; color: #111827; border-bottom: 1px solid #e5e7eb; }
          .footer { background: #f9fafb; border-top: 1px solid #e5e7eb; padding: 16px 36px;
                    text-align: center; font-size: 11px; color: #9ca3af; }
          @media print {
            body { background: #fff; padding: 0; }
            .card { box-shadow: none; }
          }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="header">
            <h1>AISSMS College of Engineering</h1>
            <p>Seminar Hall Booking System – Official Booking Slip</p>
          </div>
          <div class="ref-box">
            <div class="ref-label">Booking Reference Code</div>
            <div class="ref-code">${booking.booking_ref_id}</div>
          </div>
          <div class="status-banner">
            <span>Status: ${statusLabel}</span>
          </div>
          <div class="details">
            <table>
              <tr><th colspan="2">📋 Booking Details</th></tr>
              <tr><td class="label">Hall</td><td class="value">${booking.hall_name}</td></tr>
              <tr><td class="label">Date</td><td class="value">${booking.date}</td></tr>
              <tr><td class="label">Time</td><td class="value">${booking.time_from} – ${booking.time_to}</td></tr>
              <tr><td class="label">Purpose</td><td class="value">${booking.purpose}</td></tr>
              <tr><td class="label">Department</td><td class="value">${booking.department}</td></tr>
              <tr><td class="label">Booking Type</td><td class="value">${booking.booking_type.charAt(0).toUpperCase() + booking.booking_type.slice(1)}</td></tr>
              <tr><td class="label">Faculty / Organiser</td><td class="value">${booking.faculty_name}</td></tr>
              ${booking.other_specification ? `<tr><td class="label">Specification</td><td class="value">${booking.other_specification}</td></tr>` : ''}
              <tr><td class="label">Email</td><td class="value">${booking.email}</td></tr>
              <tr><td class="label">Mobile</td><td class="value">${booking.mobile}</td></tr>
              <tr><td class="label">Submitted On</td><td class="value">${new Date(booking.created_at).toLocaleString()}</td></tr>
            </table>
          </div>
          <div class="footer">
            AISSMS College of Engineering, Pune &nbsp;|&nbsp; Printed on ${new Date().toLocaleString()}<br/>
            This is an official booking slip. Please retain for your records.
          </div>
        </div>
        <script>window.onload = function() { window.print(); }<\/script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  const getStatusBadge = (status) => {
    const styles = {
      pending: "bg-yellow-100 text-yellow-700 border-yellow-200",
      approved: "bg-green-100 text-green-700 border-green-200",
      rejected: "bg-red-100 text-red-700 border-red-200"
    };

    return (
      <span className={`px-3 py-1 rounded-full text-xs font-medium border ${styles[status]}`}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  const stats = {
    total: bookings.length,
    pending: bookings.filter(b => b.status === "pending").length,
    approved: bookings.filter(b => b.status === "approved").length,
    rejected: bookings.filter(b => b.status === "rejected").length
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-red-800 to-red-600 rounded-xl flex items-center justify-center">
                <Building2 className="text-white" size={24} />
              </div>
              <div>
                <h1 className="font-heading text-2xl font-bold text-slate-900">
                  Admin Dashboard
                </h1>
                <p className="text-sm text-slate-600">Welcome, {adminName}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                data-testid="export-btn"
                onClick={handleExport}
                className="bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-all duration-200 rounded-md font-medium px-4 py-2 flex items-center gap-2"
              >
                <Download size={18} />
                <span className="hidden sm:inline">Export</span>
              </button>
              <button
                data-testid="logout-btn"
                onClick={handleLogout}
                className="bg-gradient-to-r from-red-800 to-red-600 text-white shadow-lg hover:shadow-red-500/30 hover:scale-[1.02] transition-all duration-200 rounded-md font-medium px-4 py-2 flex items-center gap-2"
              >
                <LogOut size={18} />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-6">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-slate-600">Total Bookings</h3>
              <Calendar className="text-slate-400" size={20} />
            </div>
            <p className="text-3xl font-bold text-slate-900">{stats.total}</p>
          </div>

          <div className="bg-gradient-to-br from-yellow-50 to-yellow-100 rounded-xl border border-yellow-200 shadow-sm p-6">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-yellow-700">Pending</h3>
              <Clock className="text-yellow-600" size={20} />
            </div>
            <p className="text-3xl font-bold text-yellow-900">{stats.pending}</p>
          </div>

          <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-xl border border-green-200 shadow-sm p-6">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-green-700">Approved</h3>
              <CheckCircle className="text-green-600" size={20} />
            </div>
            <p className="text-3xl font-bold text-green-900">{stats.approved}</p>
          </div>

          <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-xl border border-red-200 shadow-sm p-6">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-red-700">Rejected</h3>
              <XCircle className="text-red-600" size={20} />
            </div>
            <p className="text-3xl font-bold text-red-900">{stats.rejected}</p>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-6 mb-8">
          <div className="flex flex-wrap gap-3">
            {["all", "pending", "approved", "rejected"].map((status) => (
              <button
                key={status}
                data-testid={`filter-${status}-btn`}
                onClick={() => setFilter(status)}
                className={`px-4 py-2 rounded-md font-medium transition-all duration-200 ${filter === status
                  ? "bg-gradient-to-r from-red-800 to-red-600 text-white shadow-md"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
              >
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Bookings Table */}
        <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100">
            <h2 className="font-heading text-2xl font-semibold text-slate-900">
              Bookings ({bookings.length})
            </h2>
          </div>

          {loading ? (
            <div className="flex justify-center items-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-800"></div>
            </div>
          ) : bookings.length === 0 ? (
            <div className="text-center py-12">
              <Calendar className="mx-auto mb-4 text-slate-300" size={48} />
              <p className="text-slate-500">No bookings found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="text-left px-6 py-4 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                      Date & Time
                    </th>
                    <th className="text-left px-6 py-4 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                      Faculty
                    </th>
                    <th className="text-left px-6 py-4 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                      Department
                    </th>
                    <th className="text-left px-6 py-4 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                      Purpose
                    </th>
                    <th className="text-left px-6 py-4 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="text-left px-6 py-4 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bookings.map((booking) => (
                    <tr
                      key={booking.id}
                      data-testid={`booking-row-${booking.id}`}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 text-sm">
                          <Calendar size={16} className="text-slate-400" />
                          <div>
                            <div className="font-medium text-slate-900">{booking.date}</div>
                            <div className="text-slate-500 text-xs">
                              {booking.time_from} - {booking.time_to}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm">
                          <div className="font-medium text-slate-900">
                            {booking.booking_type === "faculty"
                              ? `Faculty: ${booking.faculty_name}`
                              : booking.booking_type === "club"
                                ? `Club: ${booking.faculty_name}`
                                : booking.faculty_name}
                          </div>
                          {booking.booking_type === "other" && booking.other_specification && (
                            <div className="text-slate-500 text-xs">
                              ({booking.other_specification})
                            </div>
                          )}
                          <div className="text-slate-500 text-xs flex items-center gap-1">
                            <Mail size={12} />
                            {booking.email}
                          </div>
                          <div className="text-slate-500 text-xs flex items-center gap-1">
                            <Phone size={12} />
                            {booking.mobile}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-900">
                        {booking.department}
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600 max-w-xs truncate">
                        {booking.purpose}
                      </td>
                      <td className="px-6 py-4">
                        {getStatusBadge(booking.status)}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          {booking.status === "pending" && (
                            <>
                              <button
                                data-testid={`approve-btn-${booking.id}`}
                                onClick={() => handleStatusUpdate(booking.id, "approved")}
                                className="p-2 text-green-600 hover:bg-green-50 rounded-md transition-colors"
                                title="Approve"
                              >
                                <CheckCircle size={18} />
                              </button>
                              <button
                                data-testid={`reject-btn-${booking.id}`}
                                onClick={() => handleStatusUpdate(booking.id, "rejected")}
                                className="p-2 text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                title="Reject"
                              >
                                <XCircle size={18} />
                              </button>
                            </>
                          )}
                          <button
                            data-testid={`print-btn-${booking.id}`}
                            onClick={() => handlePrint(booking)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                            title="Print Booking Slip"
                          >
                            <Printer size={18} />
                          </button>
                          <button
                            data-testid={`delete-btn-${booking.id}`}
                            onClick={() => handleDelete(booking.id)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-md transition-colors"
                            title="Delete"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
