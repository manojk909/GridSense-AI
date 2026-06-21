"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Gauge,
  Map as MapIcon,
  MessageSquare,
  PlayCircle,
  Route,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Video,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { CityMap } from "@/components/city-map";
import { CctvCommandCenter } from "@/components/cctv-command-center";
import type {
  CctvPayload,
  CopilotResponse,
  HotspotsPayload,
  RiskCategory,
  RiskEvent,
  SimulationResult,
  SummaryPayload,
} from "@/lib/types";

type EventsPayload = {
  total: number;
  returned: number;
  events: RiskEvent[];
};

type ViewId = "command" | "simulation" | "map" | "copilot";

const VIEWS: Array<{ id: ViewId; label: string; icon: typeof Activity }> = [
  { id: "command", label: "Command Center", icon: Gauge },
  { id: "simulation", label: "Simulation", icon: SlidersHorizontal },
  { id: "map", label: "Operations Map", icon: MapIcon },
  { id: "copilot", label: "AI Copilot", icon: MessageSquare },
];

const RISK_COLORS: Record<RiskCategory, string> = {
  Critical: "#dc2626",
  High: "#ea580c",
  Medium: "#d97706",
  Low: "#16a34a",
};

const TOOLTIP_STYLE = {
  backgroundColor: "#ffffff",
  border: "1px solid #dbe3ef",
  borderRadius: 10,
  color: "#0f172a",
  boxShadow: "0 18px 45px rgba(15, 23, 42, 0.12)",
};

const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0 },
};

const viewMotion = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.22, ease: "easeOut" },
} as const;

function labelize(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function compactNumber(value: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(value);
}

function CountUpValue({ value }: { value: string | number }) {
  const numeric = typeof value === "number";
  const motionValue = useMotionValue(0);
  const spring = useSpring(motionValue, { stiffness: 90, damping: 18 });
  const rounded = useTransform(spring, (latest) => compactNumber(Math.round(latest * 10) / 10));

  useEffect(() => {
    if (numeric) {
      motionValue.set(Number(value));
    }
  }, [motionValue, numeric, value]);

  if (!numeric) {
    return <>{value}</>;
  }

  return <motion.span>{rounded}</motion.span>;
}

function riskClass(risk: RiskCategory) {
  if (risk === "Critical") {
    return "border-red-200 bg-red-50 text-red-700";
  }
  if (risk === "High") {
    return "border-orange-200 bg-orange-50 text-orange-700";
  }
  if (risk === "Medium") {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }
  return "border-emerald-200 bg-emerald-50 text-emerald-700";
}

function riskBackground(risk: RiskCategory) {
  if (risk === "Critical") {
    return "from-red-50 via-white to-white border-red-100";
  }
  if (risk === "High") {
    return "from-orange-50 via-white to-white border-orange-100";
  }
  if (risk === "Medium") {
    return "from-amber-50 via-white to-white border-amber-100";
  }
  return "from-emerald-50 via-white to-white border-emerald-100";
}

function Panel({
  title,
  kicker,
  children,
  action,
  className = "",
}: {
  title: string;
  kicker?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <motion.section
      variants={fadeUp}
      initial="hidden"
      animate="visible"
      transition={{ duration: 0.32, ease: "easeOut" }}
      className={`min-w-0 rounded-xl border border-slate-200 bg-white p-6 shadow-[0_14px_38px_rgba(15,23,42,0.06)] ${className}`}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          {kicker ? <div className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-sky-700">{kicker}</div> : null}
          <h2 className="text-xl font-semibold text-slate-950">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </motion.section>
  );
}

function MetricCard({
  label,
  value,
  icon: Icon,
  tone = "text-sky-600",
}: {
  label: string;
  value: string | number;
  icon: typeof Activity;
  tone?: string;
}) {
  return (
    <motion.div
      variants={fadeUp}
      initial="hidden"
      animate="visible"
      whileHover={{ y: -2 }}
      transition={{ duration: 0.26, ease: "easeOut" }}
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_10px_28px_rgba(15,23,42,0.055)]"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">{label}</span>
        <Icon className={tone} size={18} />
      </div>
      <div className="mt-3 text-3xl font-semibold text-slate-950"><CountUpValue value={value} /></div>
    </motion.div>
  );
}

function RiskBadge({ risk }: { risk: RiskCategory }) {
  return <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-bold ${riskClass(risk)}`}>{risk}</span>;
}

function RiskGauge({ event }: { event: RiskEvent }) {
  const score = Math.max(0, Math.min(100, event.traffic_impact_score));
  const circumference = 2 * Math.PI * 52;
  const dashOffset = circumference - (score / 100) * circumference;
  const color = RISK_COLORS[event.risk_category];

  return (
    <div className="grid place-items-center">
      <div className="relative h-44 w-44">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle cx="70" cy="70" r="52" fill="none" stroke="#e2e8f0" strokeWidth="14" />
          <motion.circle
            cx="70"
            cy="70"
            r="52"
            fill="none"
            stroke={color}
            strokeLinecap="round"
            strokeWidth="14"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 0.9, ease: "easeOut" }}
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-4xl font-semibold text-slate-950">{score}</div>
            <div className="mt-1 text-xs font-bold uppercase tracking-[0.16em] text-slate-500">TIS</div>
          </div>
        </div>
      </div>
      <div className="mt-2 text-center">
        <RiskBadge risk={event.risk_category} />
        <div className="mt-2 text-sm text-slate-500">{event.impact_forecast.impact_class}</div>
      </div>
    </div>
  );
}

function ScoreBreakdown({ event }: { event: RiskEvent }) {
  return (
    <div className="space-y-3">
      {event.score_components.slice(0, 8).map((component) => (
        <div key={component.name}>
          <div className="mb-1 flex items-center justify-between gap-3 text-xs">
            <span className="text-slate-500">{component.name}</span>
            <span className="font-semibold text-slate-900">{component.contribution}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div
              className="h-2 rounded-full bg-sky-600 transition-all duration-700"
              style={{ width: `${Math.min(100, (component.contribution / 15) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group rounded-lg border border-slate-200 bg-white p-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-slate-950">
        {title}
        <ChevronRight className="text-slate-400 transition group-open:rotate-90" size={18} />
      </summary>
      <div className="mt-4 text-sm leading-6 text-slate-600">{children}</div>
    </details>
  );
}

function SelectControl({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold normal-case tracking-normal text-slate-900 outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option === "all" ? "All" : labelize(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

function ResponseMetric({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  icon: typeof Activity;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
        {label}
        <Icon className="text-sky-600" size={16} />
      </div>
      <div className="mt-2 text-3xl font-semibold text-slate-950">{value}</div>
    </div>
  );
}

function SecondarySignals({ metrics }: { metrics: SummaryPayload["metrics"] }) {
  const signals = [
    { label: "Average TIS", value: metrics.average_tis, icon: Gauge },
    { label: "Congestion Pressure", value: metrics.average_congestion_pressure, icon: BarChart3 },
    { label: "CCTV Watch", value: `${metrics.cctv_attention_feeds}/${metrics.cctv_cameras}`, icon: Video },
    { label: "Forecast Confidence", value: `${metrics.average_forecast_confidence}%`, icon: CheckCircle2 },
  ];

  return (
    <motion.section
      variants={fadeUp}
      initial="hidden"
      animate="visible"
      transition={{ duration: 0.32, ease: "easeOut", delay: 0.06 }}
      className="mb-8 rounded-xl border border-slate-200 bg-white/78 px-4 py-3 shadow-[0_8px_24px_rgba(15,23,42,0.045)]"
    >
      <div className="grid gap-2 md:grid-cols-4">
        {signals.map((signal) => {
          const Icon = signal.icon;
          return (
            <div key={signal.label} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
              <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.13em] text-slate-500">
                <Icon size={14} className="text-sky-600" />
                {signal.label}
              </span>
              <span className="text-sm font-semibold text-slate-900">{signal.value}</span>
            </div>
          );
        })}
      </div>
    </motion.section>
  );
}

function RecommendationPlan({
  event,
  cctv,
  onLaunchSimulation,
}: {
  event: RiskEvent;
  cctv: CctvPayload | null;
  onLaunchSimulation: () => void;
}) {
  const primaryDiversion = event.diversion_plan.candidate_routes[0];
  const secondaryDiversion = event.diversion_plan.candidate_routes[1];
  const cctvCamera = cctv?.cameras[0];
  const expectedImprovement = Math.max(8, Math.min(38, (primaryDiversion?.expected_risk_reduction || 12) + event.recommendation.barricades * 2));

  return (
    <Panel
      title="Recommended Response Plan"
      kicker="What traffic police should do right now"
      className={`bg-gradient-to-br ${riskBackground(event.risk_category)}`}
      action={<RiskBadge risk={event.risk_category} />}
    >
      <div className="grid min-w-0 gap-6 xl:grid-cols-[0.78fr_1.22fr]">
        <div className="rounded-lg border border-slate-200 bg-white/80 p-5">
          <RiskGauge event={event} />
          <div className="mt-5 grid gap-3 text-sm">
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Event</div>
              <div className="mt-1 font-semibold text-slate-950">{event.id} - {labelize(event.event_cause)}</div>
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Location</div>
              <div className="mt-1 leading-6 text-slate-600">{event.address}</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Attendance</div>
                <div className="mt-1 font-semibold text-slate-950">{event.attendance_model.attendance_band}</div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Impact Window</div>
                <div className="mt-1 font-semibold text-slate-950">P75 {event.impact_forecast.estimated_impact_window_hours.p75}h</div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid content-start gap-4">
          <div className="grid gap-3 md:grid-cols-3">
            <ResponseMetric label="Officers" value={event.recommendation.officers} icon={Users} />
            <ResponseMetric label="Barricades" value={event.recommendation.barricades} icon={ShieldCheck} />
            <ResponseMetric label="Patrol Units" value={event.recommendation.patrol_units} icon={Route} />
          </div>

          <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-950"><Route size={17} className="text-sky-600" /> Diversion Plan</div>
              <div className="mt-3 grid gap-3 text-sm">
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Avoid</div>
                  <div className="mt-1 font-semibold text-slate-950">{event.diversion_plan.avoid}</div>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Primary Corridor</div>
                  <div className="mt-1 font-semibold text-slate-950">{primaryDiversion?.corridor || "Field validation required"}</div>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Secondary Corridor</div>
                  <div className="mt-1 font-semibold text-slate-950">{secondaryDiversion?.corridor || "No lower-risk candidate"}</div>
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-950 text-white">
              <div className="relative min-h-[230px] bg-cover bg-center" style={{ backgroundImage: 'url("/demo-cctv-road.png")' }}>
                <div className="absolute inset-0 bg-slate-950/25" />
                <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="rounded bg-red-500 px-2 py-1 text-white">LIVE</span>
                  <span className="rounded bg-slate-950/80 px-2 py-1">{cctvCamera?.id || "CCTV"}</span>
                </div>
                <div className="absolute bottom-4 left-4 right-4 rounded-lg border border-white/20 bg-slate-950/78 p-3 backdrop-blur">
                  <div className="text-xs font-bold uppercase tracking-[0.14em] text-sky-200">Visual Confirmation</div>
                  <div className="mt-1 text-sm leading-5 text-white">{cctvCamera?.analytics.visual_confirmation || "CCTV feed loading for selected event."}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Expected Improvement</div>
              <div className="mt-1 text-3xl font-semibold text-emerald-700">{expectedImprovement}%</div>
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Reserve Officers</div>
              <div className="mt-1 text-3xl font-semibold text-slate-950">{event.recommendation.reserve_officers || 0}</div>
            </div>
            <div className="flex items-end">
              <button
                onClick={onLaunchSimulation}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-slate-800"
              >
                <PlayCircle size={17} />
                Launch Simulation
              </button>
            </div>
          </div>
        </div>
      </div>
    </Panel>
  );
}

function InterventionComparison({ event }: { event: RiskEvent }) {
  const base = event.traffic_impact_score;
  const plans = [
    { name: "No Intervention", score: Math.min(100, Math.round((base + 12) * 10) / 10), officers: 0, barricades: 0, improvement: 0 },
    { name: "Diversion Only", score: Math.max(0, Math.round((base - 8) * 10) / 10), officers: Math.max(2, event.recommendation.officers - 4), barricades: 0, improvement: 12 },
    { name: "Diversion + Barricades", score: Math.max(0, Math.round((base - 15) * 10) / 10), officers: Math.max(3, event.recommendation.officers - 2), barricades: event.recommendation.barricades, improvement: 24 },
    { name: "Full Intervention", score: Math.max(0, Math.round((base - 23) * 10) / 10), officers: event.recommendation.officers, barricades: event.recommendation.barricades, improvement: 36 },
  ];

  return (
    <Panel title="Intervention Comparison" kicker="Before vs after operations view">
      <div className="grid gap-3 lg:grid-cols-4">
        {plans.map((plan) => {
          const best = plan.name === "Full Intervention";
          return (
            <div key={plan.name} className={`rounded-lg border p-4 transition duration-300 ${best ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="font-semibold text-slate-950">{plan.name}</div>
                {best ? <span className="rounded-full bg-emerald-600 px-2 py-1 text-xs font-bold text-white">Best</span> : null}
              </div>
              <div className="mt-4 text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Projected TIS</div>
              <div className="mt-1 text-4xl font-semibold text-slate-950">{plan.score}</div>
              <div className="mt-4 h-2 rounded-full bg-white">
                <div className="h-2 rounded-full bg-sky-600" style={{ width: `${Math.max(8, 100 - plan.score)}%` }} />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs text-slate-600">
                <span className="rounded bg-white py-2">{plan.officers} officers</span>
                <span className="rounded bg-white py-2">{plan.barricades} barricades</span>
                <span className="rounded bg-white py-2">{plan.improvement}% gain</span>
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function EventFeed({
  events,
  selectedEventId,
  onOpenCctv,
}: {
  events: RiskEvent[];
  selectedEventId: string;
  onOpenCctv: (eventId: string) => void;
}) {
  return (
    <div className="grid gap-3">
      {events.slice(0, 9).map((event) => (
        <button
          key={event.id}
          onClick={() => onOpenCctv(event.id)}
          className={`rounded-lg border p-3 text-left transition hover:-translate-y-0.5 ${
            selectedEventId === event.id ? "border-sky-300 bg-sky-50" : "border-slate-200 bg-white hover:border-sky-200"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-semibold text-slate-950">{event.id}</div>
              <div className="mt-1 text-xs leading-5 text-slate-500">{labelize(event.event_cause)} - {event.corridor}</div>
            </div>
            <RiskBadge risk={event.risk_category} />
          </div>
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="font-semibold text-sky-700">TIS {event.traffic_impact_score}</span>
            <span className="text-slate-500">{event.recommendation.officers} officers</span>
          </div>
          <div className="mt-3 inline-flex rounded-full bg-slate-950 px-3 py-1 text-xs font-bold text-white">Open live CCTV</div>
        </button>
      ))}
    </div>
  );
}

export function OperationsDashboard() {
  const [activeView, setActiveView] = useState<ViewId>("command");
  const cctvSectionRef = useRef<HTMLDivElement | null>(null);
  const [summary, setSummary] = useState<SummaryPayload | null>(null);
  const [events, setEvents] = useState<RiskEvent[]>([]);
  const [hotspots, setHotspots] = useState<HotspotsPayload | null>(null);
  const [cctv, setCctv] = useState<CctvPayload | null>(null);
  const [riskFilter, setRiskFilter] = useState<string>("all");
  const [zoneFilter, setZoneFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [selectedEventId, setSelectedEventId] = useState<string>("");
  const [selectedCameraId, setSelectedCameraId] = useState<string>("");
  const [simDuration, setSimDuration] = useState(2);
  const [simPriority, setSimPriority] = useState("High");
  const [simClosure, setSimClosure] = useState(false);
  const [simCause, setSimCause] = useState("vehicle_breakdown");
  const [simulationResult, setSimulationResult] = useState<SimulationResult | null>(null);
  const [copilotQuestion, setCopilotQuestion] = useState("Show CCTV camera status and visual confirmation.");
  const [copilotResponse, setCopilotResponse] = useState<CopilotResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      const [summaryResponse, eventsResponse, hotspotsResponse] = await Promise.all([
        fetch("/api/summary"),
        fetch("/api/events?limit=1200"),
        fetch("/api/hotspots"),
      ]);
      const nextSummary = (await summaryResponse.json()) as SummaryPayload;
      const nextEvents = (await eventsResponse.json()) as EventsPayload;
      const nextHotspots = (await hotspotsResponse.json()) as HotspotsPayload;
      setSummary(nextSummary);
      setEvents(nextEvents.events);
      setHotspots(nextHotspots);
      setSelectedEventId(nextSummary.top_risk_events[0]?.id || nextEvents.events[0]?.id || "");
      setLoading(false);
    }
    loadData().catch(() => setLoading(false));
  }, []);

  const selectedEvent = useMemo(() => {
    return events.find((event) => event.id === selectedEventId) || summary?.top_risk_events[0] || events[0];
  }, [events, selectedEventId, summary]);

  useEffect(() => {
    if (!selectedEvent) {
      return;
    }
    setSimDuration(Math.min(72, Math.max(0, Math.round(selectedEvent.event_duration_hours * 10) / 10)));
    setSimPriority(selectedEvent.priority);
    setSimClosure(selectedEvent.requires_road_closure);
    setSimCause(selectedEvent.event_cause);
    setSimulationResult(null);
  }, [selectedEvent?.id]);

  useEffect(() => {
    if (!selectedEventId) {
      return;
    }
    async function loadCctv() {
      const response = await fetch(`/api/cctv?eventId=${encodeURIComponent(selectedEventId)}`);
      const nextCctv = (await response.json()) as CctvPayload;
      setCctv(nextCctv);
      setSelectedCameraId(nextCctv.cameras[0]?.id || nextCctv.camera_wall[0]?.id || "");
    }
    loadCctv().catch(() => setCctv(null));
  }, [selectedEventId]);

  const zones = useMemo(() => ["all", ...(summary?.top_zones.map((zone) => zone.name) || [])], [summary]);
  const causes = useMemo(
    () => ["vehicle_breakdown", "construction", "accident", "water_logging", "public_event", "procession", "vip_movement", "protest", "pot_holes", "others"],
    [],
  );
  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      const riskOk = riskFilter === "all" || event.risk_category === riskFilter;
      const zoneOk = zoneFilter === "all" || event.zone === zoneFilter;
      const queryOk = !query || [event.id, event.event_cause, event.corridor, event.zone, event.police_station, event.address]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase());
      return riskOk && zoneOk && queryOk;
    });
  }, [events, query, riskFilter, zoneFilter]);

  async function runSimulation() {
    if (!selectedEvent) {
      return;
    }
    const response = await fetch("/api/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventId: selectedEvent.id,
        eventCause: simCause,
        requiresRoadClosure: simClosure,
        priority: simPriority,
        durationHours: simDuration,
        corridor: selectedEvent.corridor,
        zone: selectedEvent.zone,
        junction: selectedEvent.junction,
        policeStation: selectedEvent.police_station,
        startHour: selectedEvent.start_hour,
        startDay: selectedEvent.start_day,
        clusterRisk: selectedEvent.cluster_risk,
      }),
    });
    setSimulationResult((await response.json()) as SimulationResult);
  }

  async function askCopilot(question = copilotQuestion) {
    setCopilotQuestion(question);
    const response = await fetch("/api/copilot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
    setCopilotResponse((await response.json()) as CopilotResponse);
  }

  function openCctvForEvent(eventId: string) {
    setSelectedEventId(eventId);
    setActiveView("map");
    window.setTimeout(() => {
      cctvSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 180);
  }

  if (loading || !summary || !hotspots) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-950">
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm">Loading GridSense AI command center...</div>
      </main>
    );
  }

  const metrics = summary.metrics;
  const mapEvents = filteredEvents.slice(0, 800);
  const displayEvent = selectedEvent || summary.top_risk_events[0];
  const primaryCamera = cctv?.cameras[0];

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#f5f7fb] px-4 py-5 text-slate-950 md:px-6">
      <div className="mx-auto w-full min-w-0 max-w-[1500px]">
        <header className="mb-5 rounded-xl border border-slate-200 bg-white p-5 shadow-[0_18px_55px_rgba(15,23,42,0.08)]">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <div className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-sky-700">Bengaluru Traffic Police ASTraM</div>
              <h1 className="text-3xl font-semibold tracking-normal text-slate-950 md:text-5xl">Traffic Operations Copilot</h1>
              <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600 md:text-base">
                Current operational status, recommended response plan, simulation, CCTV verification, and map intelligence in one command-center workflow.
              </p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <div className="flex items-center gap-2 font-semibold"><AlertTriangle size={16} /> Honest risk model</div>
              <p className="mt-2 max-w-xl leading-5">{summary.honesty_notice}</p>
            </div>
          </div>
          <nav className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {VIEWS.map((view) => {
              const Icon = view.icon;
              const active = activeView === view.id;
              return (
                <button
                  key={view.id}
                  onClick={() => setActiveView(view.id)}
                  className={`flex h-12 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-bold transition duration-300 ${
                    active
                      ? "border-slate-950 bg-slate-950 text-white shadow-[0_12px_30px_rgba(15,23,42,0.22)]"
                      : "border-slate-200 bg-white text-slate-600 hover:-translate-y-0.5 hover:border-sky-200 hover:text-slate-950"
                  }`}
                >
                  <Icon size={17} />
                  {view.label}
                </button>
              );
            })}
          </nav>
        </header>

        <section className="mb-3 grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Active Events" value={metrics.active_events} icon={Clock3} tone="text-emerald-600" />
          <MetricCard label="High Risk" value={metrics.high_risk_events} icon={AlertTriangle} tone="text-orange-600" />
          <MetricCard label="Critical" value={metrics.critical_events} icon={ShieldCheck} tone="text-red-600" />
          <MetricCard label="Road Closures" value={metrics.road_closures} icon={Route} tone="text-amber-600" />
        </section>
        <SecondarySignals metrics={metrics} />

        <AnimatePresence mode="wait">
        {activeView === "command" ? (
          <motion.div key="command" {...viewMotion} className="grid min-w-0 gap-7">
            <RecommendationPlan event={displayEvent} cctv={cctv} onLaunchSimulation={() => setActiveView("simulation")} />

            <div className="grid min-w-0 gap-5 xl:grid-cols-[0.8fr_1.2fr]">
              <Panel title="Decision Workflow" kicker="15-second judging story">
                <div className="grid gap-3">
                  {["Problem detected", "Risk assessed", "Resources assigned", "Diversion planned", "Improvement simulated"].map((step, index) => (
                    <div key={step} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-950 text-xs font-bold text-white">{index + 1}</span>
                      <span className="font-semibold text-slate-900">{step}</span>
                    </div>
                  ))}
                </div>
              </Panel>

              <InterventionComparison event={displayEvent} />
            </div>

            <div className="grid min-w-0 gap-5 xl:grid-cols-[0.9fr_1.1fr]">
              <Panel title="Why This Plan?" kicker="Explainability hidden by default">
                <div className="grid gap-3">
                  <DetailSection title="Why this risk score?">
                    <ScoreBreakdown event={displayEvent} />
                    <div className="mt-4 grid gap-2">
                      {displayEvent.explanation.map((item) => <div key={item} className="rounded-lg bg-slate-50 p-3">{item}</div>)}
                    </div>
                  </DetailSection>
                  <DetailSection title="Why these officers and barricades?">
                    Allocation score {displayEvent.recommendation.resource_allocation?.allocation_score}. The plan uses TIS, road closure status, attendance pressure, event duration, hotspot risk, reserve officers, and shift blocks.
                  </DetailSection>
                  <DetailSection title="Why this diversion?">
                    {displayEvent.diversion_plan.operator_instruction} Plan quality is {displayEvent.diversion_plan.plan_quality_score}/100 and candidates are ranked only from the provided ASTraM dataset.
                  </DetailSection>
                  <DetailSection title="CCTV verification note">
                    {primaryCamera?.analytics.visual_confirmation || "CCTV verification is loading."} Prototype footage is simulated; production would connect authorized ASTraM/Bengaluru CCTV streams.
                  </DetailSection>
                </div>
              </Panel>

              <Panel title="Operational Evidence" kicker="Still available, no clutter">
                <div className="grid gap-4">
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={summary.risk_bands}>
                        <CartesianGrid stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="name" stroke="#64748b" fontSize={12} />
                        <YAxis stroke="#64748b" fontSize={12} />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                          {summary.risk_bands.map((entry) => (
                            <Cell key={entry.name} fill={RISK_COLORS[entry.name]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {summary.improvement_scorecard.slice(0, 6).map((item) => (
                      <div key={item.area} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-slate-950">{item.area}</span>
                          <span className="text-sm font-bold text-sky-700">{item.after}%</span>
                        </div>
                        <div className="mt-2 h-2 rounded-full bg-white">
                          <div className="h-2 rounded-full bg-sky-600" style={{ width: `${item.after}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </Panel>
            </div>
          </motion.div>
        ) : null}

        {activeView === "simulation" ? (
          <motion.div key="simulation" {...viewMotion} className="grid min-w-0 gap-7 xl:grid-cols-[0.72fr_1.28fr]">
            <Panel title="Intervention Simulator" kicker="Change scenario, recalculate action">
              <div className="grid gap-4">
                <SelectControl label="Event" value={selectedEventId} onChange={setSelectedEventId} options={events.slice(0, 80).map((event) => event.id)} />
                <SelectControl label="Cause" value={simCause} onChange={setSimCause} options={causes} />
                <SelectControl label="Priority" value={simPriority} onChange={setSimPriority} options={["High", "Low"]} />
                <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                  Duration Hours
                  <input
                    type="number"
                    min={0}
                    max={72}
                    step={0.5}
                    value={simDuration}
                    onChange={(event) => setSimDuration(Number(event.target.value))}
                    className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                  />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-3 text-sm font-semibold text-slate-950">
                  Road closure required
                  <input type="checkbox" checked={simClosure} onChange={(event) => setSimClosure(event.target.checked)} className="h-5 w-5 accent-sky-600" />
                </label>
                <button onClick={runSimulation} className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 font-bold text-white transition hover:-translate-y-0.5 hover:bg-slate-800">
                  <SlidersHorizontal size={17} />
                  Recalculate TIS
                </button>
              </div>
            </Panel>

            <Panel title="Simulation Output" kicker={simulationResult ? "Recalculated scenario" : "Baseline selected event"}>
              {simulationResult ? (
                <div className="grid min-w-0 gap-5 xl:grid-cols-[0.7fr_1.3fr]">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-5">
                    <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Scenario TIS</div>
                    <div className="mt-2 text-6xl font-semibold text-slate-950">{simulationResult.traffic_impact_score}</div>
                    <div className="mt-4"><RiskBadge risk={simulationResult.risk_category} /></div>
                    <div className="mt-5 grid grid-cols-3 gap-2 text-center text-sm">
                      <div className="rounded-lg bg-white p-3"><div className="text-2xl font-semibold text-slate-950">{simulationResult.recommendation.officers}</div><div className="text-slate-500">Officers</div></div>
                      <div className="rounded-lg bg-white p-3"><div className="text-2xl font-semibold text-slate-950">{simulationResult.recommendation.barricades}</div><div className="text-slate-500">Barricades</div></div>
                      <div className="rounded-lg bg-white p-3"><div className="text-2xl font-semibold text-slate-950">{simulationResult.recommendation.patrol_units}</div><div className="text-slate-500">Patrols</div></div>
                    </div>
                  </div>
                  <div>
                    <ScoreBreakdown event={{ ...(displayEvent as RiskEvent), score_components: simulationResult.score_components }} />
                    <div className="mt-5 grid gap-2 text-sm text-slate-600">
                      {simulationResult.explanation.map((item) => <div key={item} className="rounded-lg border border-slate-200 bg-slate-50 p-3">{item}</div>)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid min-w-0 gap-5 xl:grid-cols-[0.7fr_1.3fr]">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-5">
                    <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Baseline TIS</div>
                    <div className="mt-2 text-6xl font-semibold text-slate-950">{displayEvent.traffic_impact_score}</div>
                    <div className="mt-4"><RiskBadge risk={displayEvent.risk_category} /></div>
                  </div>
                  <InterventionComparison event={displayEvent} />
                </div>
              )}
            </Panel>
          </motion.div>
        ) : null}

        {activeView === "map" ? (
          <motion.div key="map" {...viewMotion} className="grid min-w-0 gap-7">
            <div className="grid min-w-0 gap-5 xl:grid-cols-[1.35fr_0.65fr]">
              <Panel
                title="Operations Map"
                kicker="Events, hotspots, CCTV context"
                action={
                  <div className="grid gap-2 sm:grid-cols-2">
                    <SelectControl label="Risk" value={riskFilter} onChange={setRiskFilter} options={["all", "Critical", "High", "Medium", "Low"]} />
                    <SelectControl label="Zone" value={zoneFilter} onChange={setZoneFilter} options={zones} />
                  </div>
                }
              >
                <CityMap
                  events={mapEvents}
                  clusters={hotspots.clusters}
                  heatmapPoints={hotspots.heatmap_points}
                  mode="events"
                  onEventSelect={openCctvForEvent}
                />
              </Panel>

              <Panel title="Event Feed" kicker={`${filteredEvents.length} matching records`}>
                <label className="mb-4 flex h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-500">
                  <Search size={16} />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search event, cause, corridor"
                    className="w-full bg-transparent font-semibold text-slate-900 outline-none"
                  />
                </label>
                <EventFeed events={filteredEvents} selectedEventId={selectedEventId} onOpenCctv={openCctvForEvent} />
              </Panel>
            </div>

            <div ref={cctvSectionRef} className="scroll-mt-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-[0.18em] text-sky-700">Live CCTV Verification</div>
                  <div className="mt-1 text-sm text-slate-600">Selected event footage, visual density cues, and camera wall for operational validation.</div>
                </div>
                <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-2 text-sm font-bold text-slate-950">
                  <Camera size={16} className="text-sky-600" />
                  {primaryCamera?.id || "Camera loading"}
                </div>
              </div>
            </div>

            <div className="grid min-w-0 gap-5 xl:grid-cols-[0.8fr_1.2fr]">
              <Panel title="Hotspot Intelligence" kicker="DBSCAN eps 750m">
                <div className="grid gap-3">
                  {hotspots.clusters.slice(0, 8).map((cluster) => (
                    <div key={cluster.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-950">Cluster {cluster.id}</span>
                        <span className="text-sm font-bold text-sky-700">{cluster.average_tis} TIS</span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-500">
                        <span>{cluster.count} events</span>
                        <span>{labelize(cluster.top_cause)}</span>
                        <span>{cluster.top_corridor}</span>
                        <span>{cluster.top_police_station}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
              <CctvCommandCenter
                cctv={cctv}
                events={filteredEvents.length ? filteredEvents : events}
                selectedEvent={displayEvent}
                selectedEventId={selectedEventId}
                selectedCameraId={selectedCameraId}
                onSelectEvent={setSelectedEventId}
                onSelectCamera={setSelectedCameraId}
              />
            </div>
          </motion.div>
        ) : null}

        {activeView === "copilot" ? (
          <motion.div key="copilot" {...viewMotion} className="grid min-w-0 gap-7 xl:grid-cols-[0.72fr_1.28fr]">
            <Panel title="AI Traffic Copilot" kicker="Offline dataset assistant">
              <div className="grid gap-3">
                <textarea
                  value={copilotQuestion}
                  onChange={(event) => setCopilotQuestion(event.target.value)}
                  className="min-h-32 rounded-lg border border-slate-200 bg-white p-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                />
                <button onClick={() => askCopilot()} className="h-12 rounded-lg bg-slate-950 px-4 font-bold text-white transition hover:-translate-y-0.5 hover:bg-slate-800">Ask Copilot</button>
                {[
                  "Show CCTV camera status and visual confirmation.",
                  "Which zones need attention?",
                  "Which corridor has the most disruptions?",
                  "What resources are needed first?",
                  "Why is the highest event risky?",
                ].map((sample) => (
                  <button key={sample} onClick={() => askCopilot(sample)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-sm font-semibold text-slate-600 transition hover:border-sky-200 hover:text-slate-950">
                    {sample}
                  </button>
                ))}
              </div>
            </Panel>

            <Panel title="Copilot Response" kicker="RAG over processed insights">
              {copilotResponse ? (
                <div>
                  <p className="text-xl leading-8 text-slate-950">{copilotResponse.answer}</p>
                  <div className="mt-5 grid gap-2">
                    {copilotResponse.supporting_facts.map((fact) => (
                      <div key={fact} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">{fact}</div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600">Ask a question to generate an offline operations answer from the processed ASTraM dataset.</div>
              )}
            </Panel>
          </motion.div>
        ) : null}
        </AnimatePresence>

        <footer className="mt-10 rounded-xl border border-slate-200 bg-white/80 px-5 py-4 text-xs text-slate-600 shadow-[0_8px_24px_rgba(15,23,42,0.045)]">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <span className="font-bold uppercase tracking-[0.18em] text-sky-700">Government Operations Prototype</span>
              <span className="ml-0 mt-1 block font-semibold text-slate-900 sm:ml-3 sm:mt-0 sm:inline">GridSense AI - Bengaluru Traffic Police ASTraM x Flipkart Gridlock 2.0</span>
            </div>
            <div className="max-w-3xl leading-5">
              Uses only the instructor-provided ASTraM event dataset. CCTV visuals are simulated for demo validation; production requires authorized streams and field approval.
            </div>
          </div>
        </footer>
      </div>
    </main>
  );
}
