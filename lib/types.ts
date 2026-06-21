export type RiskCategory = "Critical" | "High" | "Medium" | "Low";

export type ScoreComponent = {
  name: string;
  value: number;
  weight: number;
  contribution: number;
};

export type ResourceRecommendation = {
  officers: number;
  reserve_officers?: number;
  barricades: number;
  patrol_units: number;
  response_priority: string;
  risk_category: RiskCategory;
  resource_allocation?: {
    optimization_method: string;
    allocation_score: number;
    recommended_officers: number;
    reserve_officers: number;
    shift_blocks: number;
    deployment: Array<{ role: string; units: number; location: string }>;
    constraints: string[];
  };
  barricade_points: Array<{
    label: string;
    latitude: number;
    longitude: number;
  }>;
  barricade_strategy?: BarricadeStrategy;
  diversion_advisory: {
    type: string;
    message: string;
    avoid_corridor: string;
    candidate_corridors: Array<{
      corridor: string;
      average_tis: number;
      count: number;
    }>;
  };
  diversion_plan?: DiversionPlan;
};

export type ImpactForecast = {
  congestion_pressure_index: number;
  impact_class: string;
  estimated_impact_window_hours: {
    p50: number;
    p75: number;
    p90: number;
  };
  benchmark_scope: string;
  forecast_confidence: number;
  disclaimer: string;
};

export type AttendanceModel = {
  attendance_pressure_index: number;
  attendance_band: string;
  basis: string;
};

export type BarricadeStrategy = {
  strategy: string;
  barricade_count: number;
  control_points: Array<{
    label: string;
    latitude: number;
    longitude: number;
    purpose: string;
  }>;
  operator_note: string;
};

export type DiversionPlan = {
  planning_mode: string;
  avoid: string;
  candidate_routes: Array<{
    corridor: string;
    historical_average_tis: number;
    historical_events: number;
    expected_risk_reduction: number;
    suitability: string;
  }>;
  plan_quality_score: number;
  operator_instruction: string;
};

export type PostEventLearning = {
  feedback_fields: string[];
  learning_update: string;
  priority_for_review: boolean;
};

export type CctvDetection = {
  label: string;
  count: number;
  confidence: number;
};

export type CctvAnalytics = {
  density_score: number;
  queue_index: number;
  vehicle_count_estimate: number;
  people_count_estimate: number;
  average_speed_band: string;
  visual_confirmation: string;
  confidence: number;
  detections: CctvDetection[];
};

export type CctvCamera = {
  id: string;
  name: string;
  camera_type: string;
  status: "Live" | "Degraded" | string;
  latitude: number;
  longitude: number;
  zone: string;
  corridor: string;
  police_station: string;
  nearest_event_id: string;
  linked_event_ids: string[];
  risk_category: RiskCategory;
  traffic_impact_score: number;
  coverage_radius_m: number;
  feed_label: string;
  prototype_source: string;
  attention_level: "Immediate" | "Watch" | "Routine" | string;
  last_seen: string;
  analytics: CctvAnalytics;
  operational_actions: string[];
  production_integration: string[];
};

export type CctvPayload = {
  generated_at: string;
  prototype_notice: string;
  integration_note: string;
  coverage_summary: {
    total_cameras: number;
    live_cameras: number;
    attention_needed: number;
    visual_confirmations: number;
    average_density_score: number;
  };
  camera_wall: CctvCamera[];
  cameras: CctvCamera[];
  event_camera_index: Record<string, string[]>;
  selected_event?: RiskEvent | null;
};

export type EventRecord = {
  id: string;
  event_type: string;
  latitude: number;
  longitude: number;
  end_latitude: number | null;
  end_longitude: number | null;
  address: string;
  end_address: string | null;
  event_cause: string;
  requires_road_closure: boolean;
  start_datetime: string;
  start_date: string;
  start_hour: number;
  start_day: string;
  start_month: string;
  status: string;
  authenticated: string;
  description: string;
  veh_type: string;
  veh_no: string;
  corridor: string;
  priority: string;
  police_station: string;
  kgid: string;
  zone: string;
  junction: string;
  event_duration_hours: number;
  duration_source: string;
  spatial_cluster_id: number;
  cluster_risk: number;
};

export type RiskEvent = EventRecord & {
  traffic_impact_score: number;
  risk_category: RiskCategory;
  score_components: ScoreComponent[];
  explanation: string[];
  impact_forecast: ImpactForecast;
  attendance_model: AttendanceModel;
  barricade_strategy: BarricadeStrategy;
  diversion_plan: DiversionPlan;
  post_event_learning: PostEventLearning;
  recommendation: ResourceRecommendation;
};

export type HotspotCluster = {
  id: number;
  latitude: number;
  longitude: number;
  count: number;
  average_tis: number;
  risk_category: RiskCategory;
  top_cause: string;
  top_corridor: string;
  top_police_station: string;
};

export type SummaryMetric = {
  total_events: number;
  road_closures: number;
  high_risk_events: number;
  critical_events: number;
  active_events: number;
  average_tis: number;
  average_congestion_pressure: number;
  average_forecast_confidence: number;
  events_with_diversion_candidates: number;
  post_event_review_queue: number;
  cctv_cameras: number;
  cctv_attention_feeds: number;
  visual_confirmation_feeds: number;
  planned_events: number;
  unplanned_events: number;
};

export type SummaryPayload = {
  generated_at: string;
  data_source: string;
  honesty_notice: string;
  data_quality: {
    raw_rows: number;
    processed_rows: number;
    dropped_columns_over_95_missing: string[];
    duration_source_counts: Record<string, number>;
    date_range: { start: string; end: string };
  };
  metrics: SummaryMetric;
  risk_bands: Array<{ name: RiskCategory; count: number; percentage: number }>;
  top_causes: Array<{ name: string; count: number }>;
  top_corridors: Array<{ name: string; count: number }>;
  top_zones: Array<{ name: string; count: number; average_tis: number }>;
  top_police_stations: Array<{ name: string; count: number; average_tis: number }>;
  monthly_trend: Array<{ month: string; events: number; closures: number; average_tis: number }>;
  hourly_risk: Array<{ hour: number; events: number; average_tis: number }>;
  day_risk: Array<{ day: string; events: number; average_tis: number }>;
  score_weights: Array<{ name: string; weight: number }>;
  improvement_scorecard: Array<{ area: string; before: number; after: number; upgrade: string }>;
  operational_pipeline: string[];
  feature_importance: Array<{ feature: string; average_contribution: number; weight: number }>;
  model_comparison: Array<{
    model: string;
    role: string;
    fit_status: string;
    r2: number | null;
    mae: number | null;
    rmse?: number | null;
  }>;
  top_risk_events: RiskEvent[];
  top_intervention_plans: Array<{
    id: string;
    risk_category: RiskCategory;
    tis: number;
    congestion_pressure_index: number;
    officers: number;
    reserve_officers: number;
    barricades: number;
    patrol_units: number;
    diversion_candidates: DiversionPlan["candidate_routes"];
    post_event_review: boolean;
  }>;
};

export type HotspotsPayload = {
  clusters: HotspotCluster[];
  heatmap_points: Array<{
    id: string;
    latitude: number;
    longitude: number;
    weight: number;
    risk_category: RiskCategory;
  }>;
  corridor_hotspots: Array<{ name: string; count: number; average_tis: number }>;
  zone_hotspots: Array<{ name: string; count: number; average_tis: number }>;
  police_station_hotspots: Array<{ name: string; count: number; average_tis: number }>;
};

export type ScoringContext = {
  weights: Record<string, number>;
  cause_risk: Record<string, number>;
  corridor_density: Record<string, number>;
  zone_density: Record<string, number>;
  junction_density: Record<string, number>;
  police_density: Record<string, number>;
  hour_risk: Record<string, number>;
  day_risk: Record<string, number>;
  priority_risk: Record<string, number>;
  risk_thresholds: Record<RiskCategory, number>;
  zone_corridor_advisories: Record<
    string,
    Array<{ corridor: string; average_tis: number; count: number }>
  >;
};

export type SimulationRequest = {
  eventId?: string;
  eventCause?: string;
  requiresRoadClosure?: boolean;
  priority?: string;
  durationHours?: number;
  corridor?: string;
  zone?: string;
  junction?: string;
  policeStation?: string;
  startHour?: number;
  startDay?: string;
  clusterRisk?: number;
};

export type SimulationResult = {
  event_id: string | null;
  baseline_score: number | null;
  traffic_impact_score: number;
  risk_category: RiskCategory;
  score_components: ScoreComponent[];
  explanation: string[];
  recommendation: ResourceRecommendation;
};

export type CopilotResponse = {
  answer: string;
  supporting_facts: string[];
};
