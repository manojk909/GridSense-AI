import { readProcessedJson } from "@/lib/data";
import type { CctvCamera, HotspotCluster, RiskEvent, SummaryPayload } from "@/lib/types";

type CopilotCorpus = {
  summary: SummaryPayload;
  top_events: RiskEvent[];
  hotspots: HotspotCluster[];
  corridor_hotspots: Array<{ name: string; count: number; average_tis: number }>;
  zone_hotspots: Array<{ name: string; count: number; average_tis: number }>;
  cctv?: {
    coverage_summary: {
      total_cameras: number;
      live_cameras: number;
      attention_needed: number;
      visual_confirmations: number;
      average_density_score: number;
    };
    prototype_notice: string;
    top_cameras: CctvCamera[];
  };
};

function list(items: string[]) {
  return items.join("; ");
}

export async function POST(request: Request) {
  const body = (await request.json()) as { question?: string };
  const question = (body.question || "").toLowerCase();
  const corpus = await readProcessedJson<CopilotCorpus>("copilot_corpus.json");
  const { summary } = corpus;
  let answer = "";
  let supporting_facts: string[] = [];

  if (question.includes("cctv") || question.includes("camera") || question.includes("footage") || question.includes("visual")) {
    const cctv = corpus.cctv;
    const cameras = cctv?.top_cameras.slice(0, 3) || [];
    answer = cctv
      ? `The CCTV Command Center is a prototype visual operations layer with ${cctv.coverage_summary.total_cameras} generated camera feeds, ${cctv.coverage_summary.live_cameras} live-status feeds, and ${cctv.coverage_summary.attention_needed} feeds requiring watch or immediate attention. It links simulated camera analytics to ASTraM event risk, so operators can open an event and see nearby visual confirmation, density, queue, and detection overlays.`
      : "CCTV data is not available in the current processed corpus.";
    supporting_facts = cameras.length
      ? cameras.map((camera) => `${camera.id}: ${camera.attention_level}, density ${camera.analytics.density_score}, ${camera.analytics.visual_confirmation}`)
      : [cctv?.prototype_notice || "Prototype feeds are simulated and require authorized live CCTV integration in production."];
  } else if (question.includes("zone")) {
    const zones = corpus.zone_hotspots.slice(0, 5);
    answer = `The highest attention zones by average TIS are ${list(zones.map((item) => `${item.name} (${item.average_tis})`))}. Prioritize the top zones for command-room monitoring and reserve deployment.`;
    supporting_facts = zones.map((item) => `${item.name}: ${item.count} events, average TIS ${item.average_tis}`);
  } else if (question.includes("corridor") || question.includes("diversion")) {
    const corridors = corpus.corridor_hotspots.slice(0, 5);
    const event = corpus.top_events[0];
    const candidates = event.diversion_plan.candidate_routes.slice(0, 3);
    answer = `Corridor risk is led by ${list(corridors.map((item) => `${item.name} (${item.average_tis})`))}. For the highest-risk event, avoid ${event.diversion_plan.avoid} and prefer ${list(candidates.map((item) => `${item.corridor} (${item.suitability}, ${item.expected_risk_reduction} risk reduction)`))}. This remains dataset-only diversion planning, not turn-by-turn routing.`;
    supporting_facts = corridors.map((item) => `${item.name}: ${item.count} events, average TIS ${item.average_tis}`);
  } else if (question.includes("hotspot") || question.includes("cluster")) {
    const clusters = corpus.hotspots.slice(0, 5);
    answer = `DBSCAN found ${corpus.hotspots.length} hotspot clusters. The largest operational watch area is cluster ${clusters[0]?.id}, with ${clusters[0]?.count} events and average TIS ${clusters[0]?.average_tis}.`;
    supporting_facts = clusters.map((item) => `Cluster ${item.id}: ${item.count} events near ${item.top_police_station}, top cause ${item.top_cause}`);
  } else if (question.includes("barricade")) {
    const event = corpus.top_events[0];
    answer = `Barricading for ${event.id} uses a three-ring strategy: primary control, secondary filtering, and advance-warning points. The plan recommends ${event.recommendation.barricades} barricades and ${event.barricade_strategy.control_points.length} generated control points for field validation.`;
    supporting_facts = event.barricade_strategy.control_points.map((point) => `${point.label}: ${point.purpose}`);
  } else if (question.includes("resource") || question.includes("officer") || question.includes("manpower")) {
    const events = corpus.top_events.slice(0, 3);
    answer = `For immediate resource planning, start with the top-risk events and use the dynamic allocation score. Current top events require ${list(events.map((event) => `${event.recommendation.officers} officers plus ${event.recommendation.reserve_officers || 0} reserve for ${event.id}`))}.`;
    supporting_facts = events.map((event) => `${event.id}: allocation ${event.recommendation.resource_allocation?.allocation_score}, ${event.recommendation.officers} officers, ${event.recommendation.barricades} barricades, ${event.recommendation.resource_allocation?.shift_blocks} shift blocks`);
  } else if (question.includes("delay") || question.includes("forecast") || question.includes("congestion")) {
    const event = corpus.top_events[0];
    answer = `${event.id} has congestion pressure ${event.impact_forecast.congestion_pressure_index} and forecast confidence ${event.impact_forecast.forecast_confidence}%. The estimated operational impact window is P50 ${event.impact_forecast.estimated_impact_window_hours.p50}h, P75 ${event.impact_forecast.estimated_impact_window_hours.p75}h, and P90 ${event.impact_forecast.estimated_impact_window_hours.p90}h. This is not measured travel-time delay prediction.`;
    supporting_facts = [
      event.impact_forecast.impact_class,
      `Benchmark scope: ${event.impact_forecast.benchmark_scope}`,
      event.impact_forecast.disclaimer,
    ];
  } else if (question.includes("learning") || question.includes("post-event")) {
    const reviewCount = summary.metrics.post_event_review_queue;
    answer = `${reviewCount} records are flagged for post-event review because they are high-risk, critical, or road-closure events. The learning loop captures actual clearance time, deployed officers, barricades used, diversion effectiveness, complaints, and field notes.`;
    supporting_facts = corpus.top_events[0].post_event_learning.feedback_fields;
  } else if (question.includes("why") || question.includes("high risk")) {
    const event = corpus.top_events[0];
    answer = `${event.id} is the highest-risk event. Its risk is driven by ${event.explanation.join(" ")}`;
    supporting_facts = event.score_components.slice(0, 5).map((item) => `${item.name}: ${item.contribution} score contribution`);
  } else {
    answer = `Citywide operational risk is medium overall, with ${summary.metrics.total_events} ASTraM records, ${summary.metrics.road_closures} road closures, ${summary.metrics.high_risk_events} high-or-critical events, and average TIS ${summary.metrics.average_tis}. This is operational risk scoring, not measured congestion prediction.`;
    supporting_facts = [
      `Date range: ${summary.data_quality.date_range.start.slice(0, 10)} to ${summary.data_quality.date_range.end.slice(0, 10)}`,
      `Active events: ${summary.metrics.active_events}`,
      `Planned events: ${summary.metrics.planned_events}`,
      `Unplanned events: ${summary.metrics.unplanned_events}`
    ];
  }

  return Response.json({ answer, supporting_facts });
}
