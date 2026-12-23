import { useState, useRef, useCallback } from "react";
import { Clock } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

/* ── Helpers ─────────────────────────────────────────── */
function getAngle(cx, cy, x, y) {
  const dx = x - cx, dy = y - cy;
  return ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360;
}
function angleToHour(a)   { const h = Math.round(a / 30) % 12; return h === 0 ? 12 : h; }
function angleToMinute(a) { return Math.round(a / 6) % 60; }
function hourToAngle(h)   { return (h % 12) * 30; }
function minuteToAngle(m) { return m * 6; }

function to24Hour(hour, minute, period) {
  let h = parseInt(hour, 10);
  if (period === "AM") { if (h === 12) h = 0; }
  else                 { if (h !== 12) h += 12; }
  return `${String(h).padStart(2,"0")}:${String(minute).padStart(2,"0")}`;
}
function from24Hour(value) {
  if (!value) return { hour: 9, minute: 0, period: "AM" };
  const [h, m] = value.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  let hour = h % 12; if (hour === 0) hour = 12;
  return { hour, minute: m, period };
}

/* position a label on a circle: returns {left, top} as % */
function pos(angleDeg, radiusPx, centerPx) {
  const rad = ((angleDeg - 90) * Math.PI) / 180; // 0° = top
  return {
    left: centerPx + radiusPx * Math.cos(rad),
    top:  centerPx + radiusPx * Math.sin(rad),
  };
}

const HOURS   = [12,1,2,3,4,5,6,7,8,9,10,11];
const MIN5    = [0,5,10,15,20,25,30,35,40,45,50,55];

/* ── Clock Face (HTML-based, no SVG text) ──────────────── */
const ClockFace = ({ hour, minute, mode, onSelectHour, onSelectMinute }) => {
  const faceRef  = useRef(null);
  const SIZE     = 200;   // px – the square container
  const C        = SIZE / 2;
  const R_FACE   = C - 4;        // 96  – face radius
  const R_HOUR   = C - 24;       // 76  – hour number ring
  const R_MIN5   = C - 44;       // 56  – 5-min label ring
  const R_MINDOT = C - 10;       // 90  – per-minute dot ring
  const HAND_H   = C - 44;       // 56  – hour hand length
  const HAND_M   = C - 32;       // 68  – minute hand length

  const handAngle = mode === "hour" ? hourToAngle(hour) : minuteToAngle(minute);
  const handLen   = mode === "hour" ? HAND_H : HAND_M;

  const handleClick = useCallback((e) => {
    const rect  = faceRef.current.getBoundingClientRect();
    const angle = getAngle(C, C, e.clientX - rect.left, e.clientY - rect.top);
    if (mode === "hour") onSelectHour(angleToHour(angle));
    else                 onSelectMinute(angleToMinute(angle));
  }, [mode, onSelectHour, onSelectMinute, C]);

  return (
    <div
      ref={faceRef}
      onClick={handleClick}
      style={{ width: SIZE, height: SIZE, position: "relative", cursor: "pointer", userSelect: "none", flexShrink: 0 }}
    >
      {/* ── Face circle ── */}
      <svg width={SIZE} height={SIZE} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <radialGradient id="fg" cx="50%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fff1f2" stopOpacity="0.9"/>
            <stop offset="100%" stopColor="white" stopOpacity="0"/>
          </radialGradient>
        </defs>
        <circle cx={C} cy={C} r={R_FACE} fill="white" stroke="#fecaca" strokeWidth="2"/>
        <circle cx={C} cy={C} r={R_FACE} fill="url(#fg)"/>

        {/* Per-minute tick dots (minute mode only) */}
        {mode === "minute" && Array.from({ length: 60 }, (_, i) => {
          if (i % 5 === 0) return null;
          const p = pos(i * 6, R_MINDOT, C);
          const sel = i === minute;
          return <circle key={i} cx={p.left} cy={p.top} r={sel ? 3.5 : 1.8}
            fill={sel ? "#C41E24" : "#fecaca"}/>;
        })}

        {/* 12 tick marks at hour positions */}
        {Array.from({ length: 12 }, (_, i) => {
          const a   = i * 30;
          const sin = Math.sin((a * Math.PI) / 180);
          const cos = Math.cos((a * Math.PI) / 180);
          return (
            <line key={i}
              x1={C + (R_FACE - 8) * sin} y1={C - (R_FACE - 8) * cos}
              x2={C + R_FACE * sin}        y2={C - R_FACE * cos}
              stroke="#fca5a5" strokeWidth="2" strokeLinecap="round"
            />
          );
        })}

        {/* Clock hand */}
        <line
          x1={C} y1={C}
          x2={C + handLen * Math.sin((handAngle * Math.PI) / 180)}
          y2={C - handLen * Math.cos((handAngle * Math.PI) / 180)}
          stroke="#C41E24" strokeWidth="3" strokeLinecap="round"
        />

        {/* Hand tip glow */}
        {(() => {
          const hx = C + handLen * Math.sin((handAngle * Math.PI) / 180);
          const hy = C - handLen * Math.cos((handAngle * Math.PI) / 180);
          return <>
            <circle cx={hx} cy={hy} r="6" fill="#C41E24" opacity="0.2"/>
            <circle cx={hx} cy={hy} r="4" fill="#C41E24"/>
          </>;
        })()}

        {/* Center dot */}
        <circle cx={C} cy={C} r="6" fill="#C41E24"/>
        <circle cx={C} cy={C} r="2.5" fill="white"/>
      </svg>

      {/* ── Hour numbers (HTML labels, always visible) ── */}
      {HOURS.map((h, i) => {
        const p   = pos(i * 30, R_HOUR, C);
        const sel = mode === "hour" && h === hour;
        const dim = mode === "minute";
        return (
          <div
            key={h}
            style={{
              position: "absolute",
              left: p.left,
              top:  p.top,
              transform: "translate(-50%, -50%)",
              width: 28,
              height: 28,
              borderRadius: "50%",
              background: sel ? "#C41E24" : "transparent",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: "Inter, sans-serif",
              fontSize: 13,
              fontWeight: sel ? 700 : 600,
              color: sel ? "white" : dim ? "#fca5a5" : "#1B2A55",
              transition: "all 0.15s",
              zIndex: 2,
            }}
          >
            {h}
          </div>
        );
      })}

      {/* ── Minute labels every 5 min (HTML labels, minute mode only) ── */}
      {mode === "minute" && MIN5.map((m) => {
        const p   = pos(m * 6, R_HOUR, C);
        const sel = m === minute;
        return (
          <div
            key={m}
            style={{
              position: "absolute",
              left: p.left,
              top:  p.top,
              transform: "translate(-50%, -50%)",
              width: 28,
              height: 28,
              borderRadius: "50%",
              background: sel ? "#C41E24" : "transparent",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: "Inter, sans-serif",
              fontSize: 11,
              fontWeight: sel ? 700 : 600,
              color: sel ? "white" : "#334155",
              transition: "all 0.15s",
              zIndex: 2,
            }}
          >
            {String(m).padStart(2, "0")}
          </div>
        );
      })}
    </div>
  );
};

/* ── Main Component ──────────────────────────────────── */
const AnalogTimePicker = ({ value, onChange, label, testId }) => {
  const parsed  = from24Hour(value);
  const [hour,   setHour]   = useState(parsed.hour);
  const [minute, setMinute] = useState(parsed.minute);
  const [period, setPeriod] = useState(parsed.period);
  const [mode,   setMode]   = useState("hour");
  const [open,   setOpen]   = useState(false);

  const displayTime = () =>
    `${String(hour).padStart(2,"0")}:${String(minute).padStart(2,"0")} ${period}`;

  const handleSelectHour   = (h) => { setHour(h); setMode("minute"); };
  const handleSelectMinute = (m) => setMinute(m);

  const handleConfirm = () => {
    onChange(to24Hour(hour, minute, period));
    setOpen(false);
    setMode("hour");
  };

  const handleOpenChange = (isOpen) => {
    if (isOpen) {
      const p = from24Hour(value);
      setHour(p.hour); setMinute(p.minute);
      setPeriod(p.period); setMode("hour");
    }
    setOpen(isOpen);
  };

  return (
    <div>
      <label className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2 flex items-center gap-1.5">
        <Clock size={15} className="text-[#C41E24]" />
        {label}
      </label>

      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <button
            type="button"
            data-testid={testId}
            className="flex h-12 w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm shadow-sm hover:border-[#C41E24]/50 focus:outline-none focus:ring-2 focus:ring-[#C41E24] transition-all duration-200"
          >
            <Clock size={16} className="text-[#C41E24] shrink-0" />
            <span className={value ? "text-slate-900 font-semibold" : "text-slate-400"}>
              {value ? displayTime() : "Select time"}
            </span>
          </button>
        </PopoverTrigger>

        <PopoverContent
          className="w-auto p-4 shadow-2xl rounded-2xl border border-slate-200 bg-white"
          align="start"
          side="bottom"
          sideOffset={6}
          avoidCollisions={false}
        >
          {/* ── Time header ── */}
          <div className="flex items-center justify-center gap-1 mb-2">
            <button type="button" onClick={() => setMode("hour")}
              className={`text-3xl font-bold tabular-nums rounded-xl px-2.5 py-1 transition-all ${
                mode === "hour"
                  ? "text-[#C41E24] bg-red-50 ring-1 ring-red-200"
                  : "text-slate-300 hover:text-slate-500"
              }`}
            >
              {String(hour).padStart(2,"0")}
            </button>
            <span className="text-3xl font-bold text-slate-200">:</span>
            <button type="button" onClick={() => setMode("minute")}
              className={`text-3xl font-bold tabular-nums rounded-xl px-2.5 py-1 transition-all ${
                mode === "minute"
                  ? "text-[#C41E24] bg-red-50 ring-1 ring-red-200"
                  : "text-slate-300 hover:text-slate-500"
              }`}
            >
              {String(minute).padStart(2,"0")}
            </button>
            <div className="flex flex-col gap-1 ml-1.5">
              {["AM","PM"].map((p) => (
                <button key={p} type="button" onClick={() => setPeriod(p)}
                  className={`px-2.5 py-0.5 text-xs font-bold rounded-lg transition-all ${
                    period === p ? "bg-[#1B2A55] text-white" : "text-slate-400 hover:bg-slate-100"
                  }`}
                >{p}</button>
              ))}
            </div>
          </div>

          {/* Mode hint */}
          <p className="text-center text-xs text-slate-400 mb-2 font-medium">
            {mode === "hour" ? "Tap a number to set hour" : "Tap to set minute"}
          </p>

          {/* Clock */}
          <ClockFace
            hour={hour} minute={minute} mode={mode}
            onSelectHour={handleSelectHour}
            onSelectMinute={handleSelectMinute}
          />

          {/* Confirm */}
          <button type="button" onClick={handleConfirm}
            className="mt-3 w-full bg-[#C41E24] hover:bg-[#8F1418] text-white font-bold py-2.5 rounded-xl transition-all duration-200 shadow-md hover:shadow-lg"
          >
            Confirm Time
          </button>
        </PopoverContent>
      </Popover>
    </div>
  );
};

export default AnalogTimePicker;
