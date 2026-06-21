"use client";

import { Activity, AlertTriangle, Camera, Eye, Radio, Video } from "lucide-react";
import type { CctvCamera, CctvPayload, RiskCategory, RiskEvent } from "@/lib/types";

type CctvCommandCenterProps = {
  cctv: CctvPayload | null;
  events: RiskEvent[];
  selectedEvent: RiskEvent | undefined;
  selectedEventId: string;
  selectedCameraId: string;
  onSelectEvent: (eventId: string) => void;
  onSelectCamera: (cameraId: string) => void;
};

const RISK_STYLE: Record<RiskCategory, string> = {
  Critical: "border-red-500/50 bg-red-500/10 text-red-200",
  High: "border-orange-500/50 bg-orange-500/10 text-orange-200",
  Medium: "border-amber-400/50 bg-amber-400/10 text-amber-100",
  Low: "border-green-400/50 bg-green-400/10 text-green-100",
};

const BOXES = [
  { left: "8%", top: "37%", width: "19%", height: "19%" },
  { left: "56%", top: "38%", width: "10%", height: "18%" },
  { left: "35%", top: "4%", width: "13%", height: "23%" },
  { left: "10%", top: "20%", width: "14%", height: "15%" },
];

const BOX_COLORS = ["#22c55e", "#f6b73c", "#38bdf8", "#ef4444"];

function labelize(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function CctvRiskBadge({ risk }: { risk: RiskCategory }) {
  return <span className={`inline-flex rounded border px-2 py-1 text-xs font-semibold ${RISK_STYLE[risk]}`}>{risk}</span>;
}

function MiniMetric({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  icon: typeof Activity;
}) {
  return (
    <div className="rounded border border-ops-line bg-slate-950 p-3">
      <div className="flex items-center justify-between text-xs uppercase tracking-[0.14em] text-ops-muted">
        {label}
        <Icon size={15} className="text-ops-cyan" />
      </div>
      <div className="mt-2 text-2xl font-semibold text-ops-text">{value}</div>
    </div>
  );
}

function SimulatedFeed({ camera }: { camera: CctvCamera }) {
  return (
    <div className="relative aspect-video min-h-[340px] overflow-hidden rounded border border-ops-line bg-slate-950">
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: 'url("/demo-cctv-road.png")' }}
      />
      <div className="absolute inset-0 bg-slate-950/15" />
      <div
        className="absolute inset-0 opacity-20"
        style={{
          background:
            "linear-gradient(90deg, rgba(56,189,248,0.16), transparent 22%, transparent 78%, rgba(15,23,42,0.32))",
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.08]"
        style={{
          backgroundImage: "repeating-linear-gradient(0deg, #e7eef8 0, #e7eef8 1px, transparent 1px, transparent 5px)",
        }}
      />
      {camera.analytics.detections.slice(0, 4).map((detection, index) => (
        <div
          key={detection.label}
          className="absolute rounded-sm border-2 bg-transparent shadow-[0_0_16px_rgba(255,255,255,0.18)]"
          style={{
            ...BOXES[index],
            borderColor: BOX_COLORS[index],
          }}
        >
          <div className="absolute -top-6 left-0 rounded-sm px-2 py-1 text-[11px] font-semibold text-slate-950" style={{ backgroundColor: BOX_COLORS[index] }}>
            {detection.label} {detection.count}
          </div>
        </div>
      ))}
      <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded bg-red-500 px-2 py-1 text-xs font-bold text-white">
          <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
          LIVE
        </span>
        <span className="rounded bg-slate-950/80 px-2 py-1 text-xs text-ops-muted">{camera.id}</span>
        <span className="rounded bg-slate-950/80 px-2 py-1 text-xs text-ops-cyan">{camera.feed_label}</span>
      </div>
      <div className="absolute bottom-4 left-4 right-4 grid gap-2 rounded border border-ops-line bg-slate-950/86 p-3 backdrop-blur md:grid-cols-3">
        <div>
          <div className="text-xs uppercase tracking-[0.14em] text-ops-muted">Density</div>
          <div className="mt-1 text-xl font-semibold text-ops-text">{camera.analytics.density_score}/100</div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-[0.14em] text-ops-muted">Queue</div>
          <div className="mt-1 text-xl font-semibold text-ops-text">{camera.analytics.queue_index}/100</div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-[0.14em] text-ops-muted">Speed</div>
          <div className="mt-1 text-xl font-semibold text-ops-text">{camera.analytics.average_speed_band}</div>
        </div>
      </div>
    </div>
  );
}

function CameraListCard({
  camera,
  active,
  onSelect,
}: {
  camera: CctvCamera;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      onClick={onSelect}
      className={`w-full rounded border p-3 text-left transition ${
        active ? "border-ops-cyan bg-ops-cyan/10" : "border-ops-line bg-slate-950 hover:border-ops-cyan/70"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-ops-text">{camera.id}</div>
          <div className="mt-1 text-xs leading-5 text-ops-muted">{camera.name}</div>
        </div>
        <span className={camera.attention_level === "Immediate" ? "text-red-300" : camera.attention_level === "Watch" ? "text-ops-amber" : "text-ops-green"}>
          {camera.attention_level}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs text-ops-muted">
        <span className="rounded border border-ops-line py-2">D {camera.analytics.density_score}</span>
        <span className="rounded border border-ops-line py-2">Q {camera.analytics.queue_index}</span>
        <span className="rounded border border-ops-line py-2">{camera.status}</span>
      </div>
    </button>
  );
}

export function CctvCommandCenter({
  cctv,
  events,
  selectedEvent,
  selectedEventId,
  selectedCameraId,
  onSelectEvent,
  onSelectCamera,
}: CctvCommandCenterProps) {
  if (!cctv) {
    return (
      <section className="rounded border border-ops-line bg-ops-panel p-5 text-sm text-ops-muted">
        Loading CCTV command center...
      </section>
    );
  }

  const cameras = cctv.cameras;
  const selectedCamera = cameras.find((camera) => camera.id === selectedCameraId) || cameras[0] || cctv.camera_wall[0];
  const eventOptions = events.slice(0, 80);

  return (
    <div className="grid min-w-0 gap-5">
      <section className="rounded border border-ops-line bg-ops-panel/92 p-5 shadow-panel">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <div className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-ops-cyan">CCTV {"->"} AI {"->"} Action</div>
            <h2 className="text-2xl font-semibold text-ops-text">CCTV Command Center</h2>
            <p className="mt-2 max-w-4xl text-sm leading-6 text-ops-muted">{cctv.prototype_notice}</p>
          </div>
          <label className="grid min-w-[260px] gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-ops-muted">
            Open event footage
            <select
              value={selectedEventId}
              onChange={(event) => onSelectEvent(event.target.value)}
              className="h-10 rounded border border-ops-line bg-slate-950 px-3 text-sm normal-case tracking-normal text-ops-text outline-none focus:border-ops-cyan"
            >
              {eventOptions.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.id} - {labelize(event.event_cause)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <MiniMetric label="Prototype Cameras" value={cctv.coverage_summary.total_cameras} icon={Camera} />
          <MiniMetric label="Live Feeds" value={cctv.coverage_summary.live_cameras} icon={Radio} />
          <MiniMetric label="Need Attention" value={cctv.coverage_summary.attention_needed} icon={AlertTriangle} />
          <MiniMetric label="Visual Confirms" value={cctv.coverage_summary.visual_confirmations} icon={Eye} />
          <MiniMetric label="Avg Density" value={cctv.coverage_summary.average_density_score} icon={Activity} />
        </div>
      </section>

      <div className="grid min-w-0 gap-5 xl:grid-cols-[1.35fr_0.65fr]">
        <section className="rounded border border-ops-line bg-ops-panel/92 p-5 shadow-panel">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-ops-cyan">Selected live view</div>
              <h3 className="text-lg font-semibold text-ops-text">{selectedCamera?.name}</h3>
              <p className="mt-1 text-sm text-ops-muted">{selectedCamera?.corridor} - {selectedCamera?.police_station}</p>
            </div>
            {selectedCamera ? <CctvRiskBadge risk={selectedCamera.risk_category} /> : null}
          </div>
          {selectedCamera ? <SimulatedFeed camera={selectedCamera} /> : null}
          {selectedCamera ? (
            <div className="mt-4 grid gap-3 lg:grid-cols-[0.9fr_1.1fr]">
              <div className="rounded border border-ops-line bg-slate-950 p-4">
                <div className="flex items-center gap-2 text-ops-cyan"><Video size={17} /> Visual Analytics</div>
                <div className="mt-3 grid gap-2">
                  {selectedCamera.analytics.detections.map((detection) => (
                    <div key={detection.label} className="flex items-center justify-between rounded border border-ops-line px-3 py-2 text-sm">
                      <span className="text-ops-text">{detection.label}</span>
                      <span className="text-ops-muted">{detection.count} objects - {(detection.confidence * 100).toFixed(0)}%</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded border border-ops-line bg-slate-950 p-4">
                <div className="flex items-center gap-2 text-ops-amber"><AlertTriangle size={17} /> Operator Actions</div>
                <div className="mt-3 grid gap-2">
                  {selectedCamera.operational_actions.map((action) => (
                    <div key={action} className="rounded border border-ops-line px-3 py-2 text-sm leading-5 text-ops-muted">{action}</div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </section>

        <section className="rounded border border-ops-line bg-ops-panel/92 p-5 shadow-panel">
          <div className="mb-4">
            <div className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-ops-cyan">Event-linked feeds</div>
            <h3 className="text-lg font-semibold text-ops-text">Nearby Camera Wall</h3>
          </div>
          <div className="grid gap-3">
            {cameras.slice(0, 7).map((camera) => (
              <CameraListCard
                key={camera.id}
                camera={camera}
                active={camera.id === selectedCamera?.id}
                onSelect={() => onSelectCamera(camera.id)}
              />
            ))}
          </div>
        </section>
      </div>

      <div className="grid min-w-0 gap-5 xl:grid-cols-[0.85fr_1.15fr]">
        <section className="rounded border border-ops-line bg-ops-panel/92 p-5 shadow-panel">
          <div className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-ops-cyan">Selected event context</div>
          {selectedEvent ? (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-ops-text">{selectedEvent.id}</h3>
                <CctvRiskBadge risk={selectedEvent.risk_category} />
              </div>
              <p className="mt-2 text-sm leading-6 text-ops-muted">{selectedEvent.address}</p>
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                <MiniMetric label="TIS" value={selectedEvent.traffic_impact_score} icon={Activity} />
                <MiniMetric label="Pressure" value={selectedEvent.impact_forecast.congestion_pressure_index} icon={AlertTriangle} />
                <MiniMetric label="Officers" value={selectedEvent.recommendation.officers} icon={Eye} />
              </div>
              <div className="mt-4 rounded border border-ops-line bg-slate-950 p-4 text-sm leading-6 text-ops-muted">
                {selectedCamera?.analytics.visual_confirmation}. This visual layer is used as confirmation input for operations, not as a real measured congestion label in the prototype.
              </div>
            </div>
          ) : (
            <p className="text-sm text-ops-muted">Select an event to see linked CCTV context.</p>
          )}
        </section>

        <section className="rounded border border-ops-line bg-ops-panel/92 p-5 shadow-panel">
          <div className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-ops-cyan">Production path</div>
          <h3 className="text-lg font-semibold text-ops-text">How This Becomes Real CCTV</h3>
          <p className="mt-2 text-sm leading-6 text-ops-muted">{cctv.integration_note}</p>
          {selectedCamera ? (
            <div className="mt-4 grid gap-2">
              {selectedCamera.production_integration.map((item) => (
                <div key={item} className="rounded border border-ops-line bg-slate-950 px-3 py-2 text-sm leading-5 text-ops-muted">{item}</div>
              ))}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
