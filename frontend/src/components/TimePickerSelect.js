import { useState, useEffect } from "react";
import { Clock, ChevronDown } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";

/**
 * Converts 12-hour parts to a 24-hour "HH:MM" string for the backend.
 */
function to24Hour(hour, minute, period) {
  let h = parseInt(hour, 10);
  if (period === "AM") {
    if (h === 12) h = 0;
  } else {
    if (h !== 12) h += 12;
  }
  return `${String(h).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/**
 * Parses a 24-hour "HH:MM" string back to 12-hour parts.
 */
function from24Hour(value) {
  if (!value) return { hour: "09", minute: "00", period: "AM" };
  const [h, m] = value.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  let hour = h % 12;
  if (hour === 0) hour = 12;
  return {
    hour: String(hour).padStart(2, "0"),
    minute: String(m).padStart(2, "0"),
    period,
  };
}

const HOURS = Array.from({ length: 12 }, (_, i) =>
  String(i + 1).padStart(2, "0")
);
const MINUTES = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0")
);

const TimePickerSelect = ({ value, onChange, label, testId }) => {
  const parsed = from24Hour(value);
  const [hour, setHour] = useState(parsed.hour);
  const [minute, setMinute] = useState(parsed.minute);
  const [period, setPeriod] = useState(parsed.period);

  // Sync internal state if external value changes
  useEffect(() => {
    const p = from24Hour(value);
    setHour(p.hour);
    setMinute(p.minute);
    setPeriod(p.period);
  }, [value]);

  const emit = (h, m, p) => {
    onChange(to24Hour(h, m, p));
  };

  const handleHour = (h) => {
    setHour(h);
    emit(h, minute, period);
  };

  const handleMinute = (m) => {
    setMinute(m);
    emit(hour, m, period);
  };

  const handlePeriod = (p) => {
    setPeriod(p);
    emit(hour, minute, p);
  };

  return (
    <div>
      <label className="text-sm font-medium text-slate-700 mb-2 flex items-center gap-1.5">
        <Clock size={15} className="text-red-700" />
        {label}
      </label>

      <div
        className="flex items-center h-10 w-full rounded-md border border-slate-200 bg-white focus-within:ring-2 focus-within:ring-red-600 focus-within:ring-offset-2 overflow-hidden"
        data-testid={testId}
      >
        {/* Hour */}
        <Select value={hour} onValueChange={handleHour}>
          <SelectTrigger
            className="flex-1 h-full border-0 border-r border-slate-200 rounded-none shadow-none focus:ring-0 focus:ring-offset-0 text-sm font-medium text-slate-800 px-2"
            aria-label="Hour"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-48">
            {HOURS.map((h) => (
              <SelectItem key={h} value={h} className="text-sm">
                {h}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Separator */}
        <span className="text-slate-400 font-semibold text-sm px-0.5 select-none">
          :
        </span>

        {/* Minute */}
        <Select value={minute} onValueChange={handleMinute}>
          <SelectTrigger
            className="flex-1 h-full border-0 border-r border-slate-200 rounded-none shadow-none focus:ring-0 focus:ring-offset-0 text-sm font-medium text-slate-800 px-2"
            aria-label="Minute"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-48">
            {MINUTES.map((m) => (
              <SelectItem key={m} value={m} className="text-sm">
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* AM / PM pill toggle */}
        <div className="flex items-center gap-0 px-1.5">
          <button
            type="button"
            onClick={() => handlePeriod("AM")}
            className={`px-2 py-1 text-xs font-semibold rounded-l-md transition-all duration-150 ${
              period === "AM"
                ? "bg-red-700 text-white shadow-sm"
                : "bg-slate-100 text-slate-500 hover:bg-slate-200"
            }`}
          >
            AM
          </button>
          <button
            type="button"
            onClick={() => handlePeriod("PM")}
            className={`px-2 py-1 text-xs font-semibold rounded-r-md transition-all duration-150 ${
              period === "PM"
                ? "bg-red-700 text-white shadow-sm"
                : "bg-slate-100 text-slate-500 hover:bg-slate-200"
            }`}
          >
            PM
          </button>
        </div>
      </div>
    </div>
  );
};

export default TimePickerSelect;
