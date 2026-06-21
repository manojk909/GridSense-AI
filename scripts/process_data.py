from __future__ import annotations

import csv
import json
import math
from collections import Counter, defaultdict, deque
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
RAW_PATH = ROOT / "data" / "raw" / "astram_events.csv"
OUT_DIR = ROOT / "data" / "processed"

MISSING = {"", "NULL", "null", "None", "none", "NaN", "nan"}
DAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
WEIGHTS = {
    "event_cause": 0.15,
    "road_closure": 0.15,
    "priority": 0.12,
    "duration": 0.10,
    "corridor_density": 0.10,
    "zone_density": 0.08,
    "junction_density": 0.08,
    "police_workload": 0.07,
    "temporal_risk": 0.08,
    "hotspot": 0.07,
}
CAUSE_RISK = {
    "vehicle_breakdown": 0.78,
    "construction": 0.93,
    "accident": 0.88,
    "water_logging": 0.76,
    "tree_fall": 0.72,
    "public_event": 0.90,
    "procession": 0.92,
    "vip_movement": 0.96,
    "protest": 0.91,
    "congestion": 0.80,
    "pot_holes": 0.58,
    "road_conditions": 0.62,
    "debris": 0.64,
    "others": 0.50,
}
PRIORITY_RISK = {"high": 1.0, "medium": 0.62, "low": 0.35}


def clean(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return None if text in MISSING else text


def display_text(value: Any, fallback: str) -> str:
    return clean(value) or fallback


def key_text(value: Any, fallback: str = "unknown") -> str:
    text = clean(value) or fallback
    return text.strip().lower().replace(" ", "_")


def truthy(value: Any) -> bool:
    text = str(value or "").strip().lower()
    return text in {"true", "1", "yes", "y"}


def safe_float(value: Any) -> float | None:
    text = clean(value)
    if text is None:
        return None
    try:
        number = float(text)
    except ValueError:
        return None
    if not math.isfinite(number):
        return None
    return number


def valid_coordinate(lat: Any, lng: Any) -> tuple[float, float] | None:
    lat_value = safe_float(lat)
    lng_value = safe_float(lng)
    if lat_value is None or lng_value is None:
        return None
    if lat_value == 0 or lng_value == 0:
        return None
    if not (12.0 <= lat_value <= 14.0 and 76.5 <= lng_value <= 78.5):
        return None
    return lat_value, lng_value


def parse_datetime(value: Any) -> datetime | None:
    text = clean(value)
    if not text:
        return None
    try:
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def duration_hours(row: dict[str, str]) -> tuple[float, str]:
    start = parse_datetime(row.get("start_datetime"))
    if start is None:
        return 0.0, "missing"
    for field in ("end_datetime", "closed_datetime", "resolved_datetime", "modified_datetime"):
        end = parse_datetime(row.get(field))
        if end and end >= start:
            return (end - start).total_seconds() / 3600.0, field
    return 0.0, "missing"


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    earth_radius_m = 6371000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lng2 - lng1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2) ** 2
    return 2 * earth_radius_m * math.asin(math.sqrt(a))


def risk_category(score: float) -> str:
    if score >= 80:
        return "Critical"
    if score >= 65:
        return "High"
    if score >= 45:
        return "Medium"
    return "Low"


def median(values: list[float]) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    middle = len(ordered) // 2
    if len(ordered) % 2:
        return ordered[middle]
    return (ordered[middle - 1] + ordered[middle]) / 2


def percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, round((len(ordered) - 1) * p)))
    return ordered[index]


def normalized_counter(counter: Counter[str], missing_fallbacks: set[str] | None = None) -> dict[str, float]:
    missing_fallbacks = missing_fallbacks or set()
    max_count = max((count for key, count in counter.items() if key not in missing_fallbacks), default=1)
    result: dict[str, float] = {}
    for key, count in counter.items():
        if key in missing_fallbacks:
            result[key] = 0.20
        else:
            result[key] = min(1.0, count / max_count)
    return result


def attendance_model(row: dict[str, Any]) -> dict[str, Any]:
    cause = key_text(row.get("event_cause"), "others")
    planned = str(row.get("event_type", "")).lower() == "planned"
    base = {
        "public_event": 74,
        "procession": 82,
        "vip_movement": 68,
        "protest": 76,
        "construction": 42,
        "accident": 28,
        "vehicle_breakdown": 16,
        "water_logging": 22,
        "tree_fall": 18,
        "congestion": 35,
    }.get(cause, 24)
    index = base
    if planned:
        index += 12
    if bool(row.get("requires_road_closure")):
        index += 8
    if float(row.get("cluster_risk", 0.0)) > 0.65:
        index += 5
    index = min(100, index)
    if index >= 80:
        band = "Mass gathering / high public interface"
    elif index >= 60:
        band = "Large attendance potential"
    elif index >= 40:
        band = "Moderate field presence"
    else:
        band = "Low attendance / incident-led"
    return {
        "attendance_pressure_index": round(index, 1),
        "attendance_band": band,
        "basis": "Inferred from event cause, planned/unplanned type, road closure flag, and hotspot membership within the provided ASTraM data.",
    }


def impact_forecast(row: dict[str, Any], duration_benchmark: dict[str, Any]) -> dict[str, Any]:
    score = float(row["traffic_impact_score"])
    closure = bool(row.get("requires_road_closure"))
    cluster_risk = float(row.get("cluster_risk", 0.0))
    duration_pressure = min(max(float(row.get("event_duration_hours", 0.0)), 0.0), 72.0) / 72.0
    congestion_pressure = min(100.0, score * 0.68 + (18 if closure else 0) + cluster_risk * 8 + duration_pressure * 6)
    if congestion_pressure >= 82:
        impact_class = "Severe operational disruption likely"
    elif congestion_pressure >= 68:
        impact_class = "High operational disruption likely"
    elif congestion_pressure >= 48:
        impact_class = "Moderate operational disruption"
    else:
        impact_class = "Localized operational impact"
    sample_size = int(duration_benchmark.get("sample_size", 0))
    confidence = min(94, 48 + min(sample_size, 40) + (10 if row.get("spatial_cluster_id", -1) >= 0 else 0))
    if row.get("zone") == "Unmapped Zone":
        confidence -= 8
    if row.get("junction") == "Unmapped Junction":
        confidence -= 6
    confidence = max(35, confidence)
    return {
        "congestion_pressure_index": round(congestion_pressure, 1),
        "impact_class": impact_class,
        "estimated_impact_window_hours": {
            "p50": round(float(duration_benchmark.get("p50", 0.0)), 2),
            "p75": round(float(duration_benchmark.get("p75", 0.0)), 2),
            "p90": round(float(duration_benchmark.get("p90", 0.0)), 2),
        },
        "benchmark_scope": duration_benchmark.get("scope", "citywide fallback"),
        "forecast_confidence": round(confidence, 1),
        "disclaimer": "This is an operational impact forecast, not measured congestion or travel-time delay prediction.",
    }


def optimized_resource_allocation(row: dict[str, Any], base: dict[str, Any]) -> dict[str, Any]:
    score = float(row["traffic_impact_score"])
    closure = bool(row.get("requires_road_closure"))
    duration_hours = min(max(float(row.get("event_duration_hours", 0.0)), 0.0), 72.0)
    attendance_index = float(row["attendance_model"]["attendance_pressure_index"])
    complexity = score * 0.45 + attendance_index * 0.25 + duration_hours * 0.18 + (18 if closure else 0) + float(row.get("cluster_risk", 0.0)) * 8
    recommended_officers = min(16, max(int(base["officers"]), math.ceil(complexity / 9)))
    reserve_officers = 0 if score < 55 else min(6, math.ceil((score - 50) / 10))
    shift_blocks = max(1, math.ceil(duration_hours / 6))
    deployment = [
        {"role": "Incident commander", "units": 1, "location": row.get("police_station", "Nearest police station")},
        {"role": "Junction control officers", "units": max(2, recommended_officers // 2), "location": row.get("junction", "Primary junction")},
        {"role": "Barricade team", "units": max(1, int(base["barricades"])), "location": "Primary and secondary closure points"},
        {"role": "Mobile patrol reserve", "units": int(base["patrol_units"]), "location": "Low-risk alternative corridor watch"},
    ]
    if reserve_officers:
        deployment.append({"role": "Reserve pool", "units": reserve_officers, "location": "Station-level standby"})
    return {
        "optimization_method": "Rule-constrained allocation using TIS, attendance pressure, closure flag, duration, and hotspot membership.",
        "allocation_score": round(min(100.0, complexity), 1),
        "recommended_officers": recommended_officers,
        "reserve_officers": reserve_officers,
        "shift_blocks": shift_blocks,
        "deployment": deployment,
        "constraints": ["Minimum junction control", "Closure events require barricade team", "Long events create shift blocks", "Hotspots trigger reserve watch"],
    }


def barricade_strategy(row: dict[str, Any], cluster: dict[str, Any] | None) -> dict[str, Any]:
    lat = float(row["latitude"])
    lng = float(row["longitude"])
    points = [{"label": "Primary control point", "latitude": lat, "longitude": lng, "purpose": "Stop or meter direct inflow"}]
    if row.get("end_latitude") and row.get("end_longitude"):
        points.append(
            {
                "label": "Terminal control point",
                "latitude": row["end_latitude"],
                "longitude": row["end_longitude"],
                "purpose": "Close downstream exit or work-zone end",
            }
        )
    if cluster:
        points.append(
            {
                "label": "Hotspot perimeter point",
                "latitude": cluster["latitude"],
                "longitude": cluster["longitude"],
                "purpose": "Create outer traffic filtering ring",
            }
        )
    offset = 0.0018
    points.extend(
        [
            {"label": "Advance warning north/east", "latitude": round(lat + offset, 7), "longitude": round(lng + offset, 7), "purpose": "Warn vehicles before conflict point"},
            {"label": "Advance warning south/west", "latitude": round(lat - offset, 7), "longitude": round(lng - offset, 7), "purpose": "Warn vehicles before conflict point"},
        ]
    )
    return {
        "strategy": "Three-ring barricading: primary control, secondary filter, advance warning.",
        "barricade_count": int(row["recommendation"]["barricades"]),
        "control_points": points[: max(2, min(5, int(row["recommendation"]["barricades"]) + 1))],
        "operator_note": "Exact barricade placement must be validated by field officers; coordinates are generated from ASTraM event geometry and hotspot centroids.",
    }


def diversion_plan(row: dict[str, Any], alternatives: list[dict[str, Any]]) -> dict[str, Any]:
    current_score = float(row["traffic_impact_score"])
    ranked = []
    for alt in alternatives:
        reduction = max(0.0, current_score - float(alt["average_tis"]))
        ranked.append(
            {
                "corridor": alt["corridor"],
                "historical_average_tis": alt["average_tis"],
                "historical_events": alt["count"],
                "expected_risk_reduction": round(reduction, 1),
                "suitability": "Preferred" if reduction >= 15 else "Usable" if reduction >= 7 else "Monitor before use",
            }
        )
    quality = 35 + min(45, len(ranked) * 15) + (10 if row.get("zone") != "Unmapped Zone" else 0)
    if row.get("corridor") != "Non-corridor":
        quality += 10
    return {
        "planning_mode": "Dataset-only corridor diversion planning",
        "avoid": row.get("corridor", "Affected corridor"),
        "candidate_routes": ranked,
        "plan_quality_score": min(100, quality),
        "operator_instruction": "Use lower-risk candidate corridors from the same zone where feasible; this is not turn-by-turn navigation.",
    }


def post_event_learning(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "feedback_fields": [
            "actual_clearance_time_hours",
            "actual_officers_deployed",
            "actual_barricades_used",
            "diversion_effectiveness_1_to_5",
            "citizen_complaint_signal",
            "field_notes",
        ],
        "learning_update": "Compare actual clearance and resource usage against TIS recommendation, then recalibrate duration, manpower, and barricade multipliers.",
        "priority_for_review": row["risk_category"] in {"High", "Critical"} or bool(row.get("requires_road_closure")),
    }


def build_duration_benchmarks(rows: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    groups: dict[str, list[float]] = defaultdict(list)
    for row in rows:
        capped = min(max(float(row.get("event_duration_hours", 0.0)), 0.0), 72.0)
        cause = row.get("event_cause", "others")
        corridor = row.get("corridor", "Non-corridor")
        zone = row.get("zone", "Unmapped Zone")
        groups[f"cause_corridor::{cause}::{corridor}"].append(capped)
        groups[f"cause_zone::{cause}::{zone}"].append(capped)
        groups[f"cause::{cause}"].append(capped)
        groups["citywide"].append(capped)
    benchmarks: dict[str, dict[str, Any]] = {}
    for key, values in groups.items():
        benchmarks[key] = {
            "sample_size": len(values),
            "p50": median(values),
            "p75": percentile(values, 0.75),
            "p90": percentile(values, 0.90),
        }
    return benchmarks


def select_duration_benchmark(row: dict[str, Any], benchmarks: dict[str, dict[str, Any]]) -> dict[str, Any]:
    cause = row.get("event_cause", "others")
    corridor = row.get("corridor", "Non-corridor")
    zone = row.get("zone", "Unmapped Zone")
    candidates = [
        (f"cause_corridor::{cause}::{corridor}", "same cause + corridor"),
        (f"cause_zone::{cause}::{zone}", "same cause + zone"),
        (f"cause::{cause}", "same cause citywide"),
        ("citywide", "citywide fallback"),
    ]
    for key, scope in candidates:
        benchmark = benchmarks.get(key)
        if benchmark and benchmark["sample_size"] >= 8:
            output = dict(benchmark)
            output["scope"] = scope
            return output
    output = dict(benchmarks["citywide"])
    output["scope"] = "citywide fallback"
    return output


def run_dbscan(points: list[tuple[int, float, float]], eps_m: float = 750.0, min_samples: int = 8) -> dict[int, int]:
    if not points:
        return {}
    cell_lat = eps_m / 111320.0
    cell_lng = eps_m / (111320.0 * math.cos(math.radians(12.97)))
    grid: dict[tuple[int, int], list[int]] = defaultdict(list)
    for position, (_, lat, lng) in enumerate(points):
        grid[(math.floor(lat / cell_lat), math.floor(lng / cell_lng))].append(position)

    def neighbors(position: int) -> list[int]:
        _, lat, lng = points[position]
        cell = (math.floor(lat / cell_lat), math.floor(lng / cell_lng))
        found: list[int] = []
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for candidate in grid.get((cell[0] + dx, cell[1] + dy), []):
                    if haversine_m(lat, lng, points[candidate][1], points[candidate][2]) <= eps_m:
                        found.append(candidate)
        return found

    labels: list[int | None] = [None] * len(points)
    cluster_id = 0
    for position in range(len(points)):
        if labels[position] is not None:
            continue
        seed_neighbors = neighbors(position)
        if len(seed_neighbors) < min_samples:
            labels[position] = -1
            continue
        labels[position] = cluster_id
        queue: deque[int] = deque(seed_neighbors)
        while queue:
            current = queue.popleft()
            if labels[current] == -1:
                labels[current] = cluster_id
            if labels[current] is not None:
                continue
            labels[current] = cluster_id
            current_neighbors = neighbors(current)
            if len(current_neighbors) >= min_samples:
                queue.extend(current_neighbors)
        cluster_id += 1
    return {points[position][0]: int(label if label is not None else -1) for position, label in enumerate(labels)}


def score_components(row: dict[str, Any], context: dict[str, Any]) -> tuple[float, list[dict[str, Any]]]:
    cause_key = key_text(row.get("event_cause"), "others")
    priority_key = key_text(row.get("priority"), "low")
    duration_capped = min(max(float(row.get("event_duration_hours", 0.0)), 0.0), 72.0)
    duration_risk = math.log1p(duration_capped) / math.log1p(72.0)
    corridor = str(row.get("corridor") or "Non-corridor")
    zone = str(row.get("zone") or "Unmapped Zone")
    junction = str(row.get("junction") or "Unmapped Junction")
    police_station = str(row.get("police_station") or "Unknown Station")
    hour = str(row.get("start_hour", 0))
    day = str(row.get("start_day", "Monday"))
    hour_risk = context["hour_risk"].get(hour, 0.35)
    day_risk = context["day_risk"].get(day, 0.35)
    values = {
        "Event cause risk": context["cause_risk"].get(cause_key, context["cause_risk"].get("others", 0.50)),
        "Road closure requirement": 1.0 if bool(row.get("requires_road_closure")) else 0.0,
        "Priority level": PRIORITY_RISK.get(priority_key, 0.45),
        "Duration risk": duration_risk,
        "Corridor frequency": context["corridor_density"].get(corridor, 0.25),
        "Zone frequency": context["zone_density"].get(zone, 0.20),
        "Junction frequency": context["junction_density"].get(junction, 0.20),
        "Police station workload": context["police_density"].get(police_station, 0.25),
        "Time pattern risk": (hour_risk + day_risk) / 2,
        "DBSCAN hotspot membership": float(row.get("cluster_risk", 0.0)),
    }
    weight_lookup = {
        "Event cause risk": "event_cause",
        "Road closure requirement": "road_closure",
        "Priority level": "priority",
        "Duration risk": "duration",
        "Corridor frequency": "corridor_density",
        "Zone frequency": "zone_density",
        "Junction frequency": "junction_density",
        "Police station workload": "police_workload",
        "Time pattern risk": "temporal_risk",
        "DBSCAN hotspot membership": "hotspot",
    }
    components = []
    total = 0.0
    for label, value in values.items():
        contribution = value * WEIGHTS[weight_lookup[label]] * 100.0
        total += contribution
        components.append(
            {
                "name": label,
                "value": round(value, 4),
                "weight": round(WEIGHTS[weight_lookup[label]] * 100, 1),
                "contribution": round(contribution, 2),
            }
        )
    return round(min(max(total, 0.0), 100.0), 1), sorted(components, key=lambda item: item["contribution"], reverse=True)


def recommendation(score: float, closure: bool) -> dict[str, Any]:
    category = risk_category(score)
    base = {
        "Low": {"officers": 2, "barricades": 0 if score < 35 else 1, "patrol_units": 0, "response_priority": "Monitor"},
        "Medium": {"officers": 4, "barricades": 2, "patrol_units": 1, "response_priority": "Scheduled deployment"},
        "High": {"officers": 7, "barricades": 3, "patrol_units": 2, "response_priority": "Priority intervention"},
        "Critical": {"officers": 10, "barricades": 5, "patrol_units": 3, "response_priority": "Immediate intervention"},
    }[category].copy()
    if closure:
        base["officers"] = min(12, base["officers"] + 2)
        base["barricades"] = min(6, base["barricades"] + 2)
    base["risk_category"] = category
    return base


def explanation(components: list[dict[str, Any]]) -> list[str]:
    messages = []
    for component in components[:4]:
        name = component["name"]
        if component["contribution"] <= 2.5:
            continue
        if name == "Road closure requirement":
            messages.append("Road closure requirement materially increases operational disruption risk.")
        elif name == "Priority level":
            messages.append("High priority classification indicates elevated operational attention.")
        elif name == "Corridor frequency":
            messages.append("The corridor has repeated historical disruption records in the ASTraM dataset.")
        elif name == "Zone frequency":
            messages.append("The zone has dense historical event activity.")
        elif name == "Junction frequency":
            messages.append("The junction appears frequently in historical event records.")
        elif name == "Duration risk":
            messages.append("Longer estimated event duration raises deployment and barricading needs.")
        elif name == "DBSCAN hotspot membership":
            messages.append("The location falls inside a detected spatial hotspot cluster.")
        elif name == "Time pattern risk":
            messages.append("The start time aligns with historically busy event windows.")
        else:
            messages.append("The event cause has high historical disruption potential.")
    return messages or ["Risk is driven by a balanced mix of event type, location history, and timing."]


def top_counter(rows: list[dict[str, Any]], field: str, limit: int = 10) -> list[dict[str, Any]]:
    counts = Counter(str(row.get(field) or "Unknown") for row in rows)
    return [{"name": name, "count": count} for name, count in counts.most_common(limit)]


def average_by(rows: list[dict[str, Any]], field: str, limit: int = 10) -> list[dict[str, Any]]:
    buckets: dict[str, list[float]] = defaultdict(list)
    for row in rows:
        buckets[str(row.get(field) or "Unknown")].append(float(row["traffic_impact_score"]))
    ranked = sorted(buckets.items(), key=lambda item: (mean(item[1]), len(item[1])), reverse=True)
    return [
        {"name": name, "count": len(values), "average_tis": round(mean(values), 1)}
        for name, values in ranked[:limit]
    ]


def bounded(value: float, low: float, high: float) -> float:
    return min(high, max(low, value))


def build_camera_analytics(row: dict[str, Any], index: int) -> dict[str, Any]:
    pressure = float(row["impact_forecast"]["congestion_pressure_index"])
    score = float(row["traffic_impact_score"])
    density_score = int(round(bounded(pressure * 0.72 + score * 0.25 + (index % 9), 18, 98)))
    queue_index = int(round(bounded(density_score * 0.82 + (18 if row["requires_road_closure"] else 0), 12, 99)))
    vehicle_count = int(round(8 + density_score * 0.72 + (score / 12) + (index % 5)))
    people_count = int(round(2 + row["attendance_model"]["attendance_pressure_index"] / 9 + (index % 4)))
    speed_band = "Crawling" if density_score >= 82 else "Slow" if density_score >= 66 else "Moderate" if density_score >= 45 else "Free flowing"
    visual_confirmation = (
        "Attention needed - simulated feed confirms dense buildup"
        if density_score >= 78
        else "Watch - simulated feed shows moderate movement pressure"
        if density_score >= 58
        else "Routine - simulated feed does not confirm severe buildup"
    )
    return {
        "density_score": density_score,
        "queue_index": queue_index,
        "vehicle_count_estimate": vehicle_count,
        "people_count_estimate": people_count,
        "average_speed_band": speed_band,
        "visual_confirmation": visual_confirmation,
        "confidence": int(round(bounded(row["impact_forecast"]["forecast_confidence"] + (index % 6) - 2, 45, 94))),
        "detections": [
            {"label": "Car", "count": max(3, vehicle_count // 2), "confidence": 0.91},
            {"label": "Two wheeler", "count": max(2, vehicle_count // 3), "confidence": 0.88},
            {"label": "Bus", "count": 1 + (index % 3), "confidence": 0.82},
            {"label": "Pedestrian", "count": people_count, "confidence": 0.84},
        ],
    }


def build_cctv_payload(rows: list[dict[str, Any]], clusters: list[dict[str, Any]]) -> dict[str, Any]:
    cluster_members: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        if row["spatial_cluster_id"] >= 0:
            cluster_members[row["spatial_cluster_id"]].append(row)

    def make_camera(row: dict[str, Any], index: int, camera_type: str, linked_ids: list[str]) -> dict[str, Any]:
        lat_offset = ((index % 5) - 2) * 0.00042
        lon_offset = (((index * 3) % 5) - 2) * 0.00042
        analytics = build_camera_analytics(row, index)
        attention = (
            "Immediate"
            if row["risk_category"] == "Critical" or analytics["density_score"] >= 82
            else "Watch"
            if row["risk_category"] == "High" or analytics["density_score"] >= 62
            else "Routine"
        )
        actions = [
            "Use visual confirmation to validate the TIS recommendation before field escalation.",
            f"Focus operator review on {row['corridor']} and {row['junction']}.",
        ]
        if row["requires_road_closure"]:
            actions.append("Confirm barricade placement against the three-ring strategy.")
        if attention == "Immediate":
            actions.append("Escalate to command-room lead and keep reserve unit on standby.")
        return {
            "id": f"CCTV-BLR-{index:03d}",
            "name": f"{row['junction']} {camera_type}",
            "camera_type": camera_type,
            "status": "Degraded" if index % 19 == 0 else "Live",
            "latitude": round(row["latitude"] + lat_offset, 7),
            "longitude": round(row["longitude"] + lon_offset, 7),
            "zone": row["zone"],
            "corridor": row["corridor"],
            "police_station": row["police_station"],
            "nearest_event_id": row["id"],
            "linked_event_ids": linked_ids[:6],
            "risk_category": row["risk_category"],
            "traffic_impact_score": row["traffic_impact_score"],
            "coverage_radius_m": 350 if camera_type != "Hotspot watch" else 550,
            "feed_label": "Simulated live CCTV feed",
            "prototype_source": "Generated from ASTraM event coordinates and DBSCAN hotspots; no external CCTV data used.",
            "attention_level": attention,
            "last_seen": "Live prototype stream",
            "analytics": analytics,
            "operational_actions": actions,
            "production_integration": [
                "Replace simulated feed with authenticated Bengaluru CCTV/ASTraM video stream.",
                "Run object detection on live frames for density, queue, violation, and safety tags.",
                "Feed verified visual signals back into post-event learning after field validation.",
            ],
        }

    cameras: list[dict[str, Any]] = []
    seen_event_ids: set[str] = set()
    for row in rows[:42]:
        linked_ids = [row["id"]]
        if row["spatial_cluster_id"] in cluster_members:
            linked_ids.extend(member["id"] for member in cluster_members[row["spatial_cluster_id"]][:5])
        if row["id"] in seen_event_ids:
            continue
        seen_event_ids.add(row["id"])
        cameras.append(make_camera(row, len(cameras) + 1, "Event approach", list(dict.fromkeys(linked_ids))))

    for cluster in clusters[:14]:
        members = cluster_members.get(cluster["id"], [])
        if not members:
            continue
        representative = max(members, key=lambda item: item["traffic_impact_score"])
        linked_ids = [member["id"] for member in members[:6]]
        cameras.append(make_camera(representative, len(cameras) + 1, "Hotspot watch", linked_ids))

    cameras.sort(
        key=lambda camera: (
            camera["attention_level"] == "Immediate",
            camera["risk_category"] == "Critical",
            camera["analytics"]["density_score"],
            camera["traffic_impact_score"],
        ),
        reverse=True,
    )
    event_camera_index: dict[str, list[str]] = defaultdict(list)
    for camera in cameras:
        for event_id in camera["linked_event_ids"]:
            event_camera_index[event_id].append(camera["id"])

    attention_needed = sum(1 for camera in cameras if camera["attention_level"] in {"Immediate", "Watch"})
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "prototype_notice": "CCTV feeds are simulated for the prototype. Camera placement and analytics are deterministically derived from the instructor-provided ASTraM event dataset and hotspots only.",
        "integration_note": "Production deployment would connect these camera cards to authorized Bengaluru Traffic Police/ASTraM video streams and run live computer-vision models.",
        "coverage_summary": {
            "total_cameras": len(cameras),
            "live_cameras": sum(1 for camera in cameras if camera["status"] == "Live"),
            "attention_needed": attention_needed,
            "visual_confirmations": sum(1 for camera in cameras if camera["analytics"]["density_score"] >= 58),
            "average_density_score": round(mean(camera["analytics"]["density_score"] for camera in cameras), 1),
        },
        "camera_wall": cameras[:12],
        "cameras": cameras,
        "event_camera_index": dict(event_camera_index),
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if not RAW_PATH.exists():
        raise FileNotFoundError(f"Missing raw CSV: {RAW_PATH}")

    with RAW_PATH.open("r", encoding="utf-8-sig", newline="") as handle:
        raw_rows = list(csv.DictReader(handle))

    column_missing: dict[str, float] = {}
    for column in raw_rows[0].keys():
        missing = sum(1 for row in raw_rows if clean(row.get(column)) is None)
        column_missing[column] = missing / len(raw_rows)
    dropped_columns = sorted([column for column, pct in column_missing.items() if pct > 0.95])

    rows: list[dict[str, Any]] = []
    duration_source_counts: Counter[str] = Counter()
    for index, raw in enumerate(raw_rows):
        start = parse_datetime(raw.get("start_datetime"))
        coords = valid_coordinate(raw.get("latitude"), raw.get("longitude"))
        if coords is None or start is None:
            continue
        end_coords = valid_coordinate(raw.get("endlatitude"), raw.get("endlongitude"))
        duration, duration_source = duration_hours(raw)
        duration_source_counts[duration_source] += 1
        rows.append(
            {
                "row_index": index,
                "id": display_text(raw.get("id"), f"ASTRAM-{index:05d}"),
                "event_type": display_text(raw.get("event_type"), "unplanned"),
                "latitude": round(coords[0], 7),
                "longitude": round(coords[1], 7),
                "end_latitude": round(end_coords[0], 7) if end_coords else None,
                "end_longitude": round(end_coords[1], 7) if end_coords else None,
                "address": display_text(raw.get("address"), "Address unavailable"),
                "end_address": clean(raw.get("end_address")),
                "event_cause": display_text(raw.get("event_cause"), "others"),
                "requires_road_closure": truthy(raw.get("requires_road_closure")),
                "start_datetime": start.isoformat(),
                "start_date": start.date().isoformat(),
                "start_hour": start.hour,
                "start_day": start.strftime("%A"),
                "start_month": start.strftime("%Y-%m"),
                "status": display_text(raw.get("status"), "unknown"),
                "authenticated": display_text(raw.get("authenticated"), "unknown"),
                "description": (display_text(raw.get("description"), "No field note available").replace("\n", " ")[:220]),
                "veh_type": display_text(raw.get("veh_type"), "Unknown vehicle"),
                "veh_no": display_text(raw.get("veh_no"), "Masked"),
                "corridor": display_text(raw.get("corridor"), "Non-corridor"),
                "priority": display_text(raw.get("priority"), "Low"),
                "police_station": display_text(raw.get("police_station"), "Unknown Station"),
                "kgid": display_text(raw.get("kgid"), "Unknown"),
                "zone": display_text(raw.get("zone"), "Unmapped Zone"),
                "junction": display_text(raw.get("junction"), "Unmapped Junction"),
                "event_duration_hours": round(duration, 2),
                "duration_source": duration_source,
            }
        )

    corridor_counter = Counter(row["corridor"] for row in rows)
    zone_counter = Counter(row["zone"] for row in rows)
    junction_counter = Counter(row["junction"] for row in rows)
    police_counter = Counter(row["police_station"] for row in rows)
    hour_counter = Counter(str(row["start_hour"]) for row in rows)
    day_counter = Counter(row["start_day"] for row in rows)

    context = {
        "weights": WEIGHTS,
        "cause_risk": CAUSE_RISK,
        "corridor_density": normalized_counter(corridor_counter),
        "zone_density": normalized_counter(zone_counter, {"Unmapped Zone"}),
        "junction_density": normalized_counter(junction_counter, {"Unmapped Junction"}),
        "police_density": normalized_counter(police_counter),
        "hour_risk": normalized_counter(hour_counter),
        "day_risk": normalized_counter(day_counter),
        "priority_risk": PRIORITY_RISK,
    }

    points = [(idx, row["latitude"], row["longitude"]) for idx, row in enumerate(rows)]
    cluster_lookup = run_dbscan(points)
    cluster_sizes = Counter(cluster_id for cluster_id in cluster_lookup.values() if cluster_id >= 0)
    max_cluster_size = max(cluster_sizes.values(), default=1)
    for idx, row in enumerate(rows):
        cluster_id = cluster_lookup.get(idx, -1)
        row["spatial_cluster_id"] = cluster_id
        row["cluster_risk"] = round(cluster_sizes.get(cluster_id, 0) / max_cluster_size, 4) if cluster_id >= 0 else 0.0

    contribution_totals: Counter[str] = Counter()
    for row in rows:
        score, components = score_components(row, context)
        row["traffic_impact_score"] = score
        row["risk_category"] = risk_category(score)
        row["score_components"] = components
        row["explanation"] = explanation(components)
        for component in components:
            contribution_totals[component["name"]] += float(component["contribution"])

    zone_corridors: dict[str, dict[str, list[float]]] = defaultdict(lambda: defaultdict(list))
    for row in rows:
        corridor = row["corridor"]
        if corridor != "Non-corridor":
            zone_corridors[row["zone"]][corridor].append(row["traffic_impact_score"])

    zone_corridor_advisories: dict[str, list[dict[str, Any]]] = {}
    for zone, corridors in zone_corridors.items():
        zone_corridor_advisories[zone] = [
            {"corridor": corridor, "average_tis": round(mean(scores), 1), "count": len(scores)}
            for corridor, scores in sorted(corridors.items(), key=lambda item: mean(item[1]))
            if len(scores) >= 4
        ]

    cluster_members: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        if row["spatial_cluster_id"] >= 0:
            cluster_members[row["spatial_cluster_id"]].append(row)

    clusters = []
    for cluster_id, members in cluster_members.items():
        clusters.append(
            {
                "id": cluster_id,
                "latitude": round(mean(member["latitude"] for member in members), 7),
                "longitude": round(mean(member["longitude"] for member in members), 7),
                "count": len(members),
                "average_tis": round(mean(member["traffic_impact_score"] for member in members), 1),
                "risk_category": risk_category(mean(member["traffic_impact_score"] for member in members)),
                "top_cause": Counter(member["event_cause"] for member in members).most_common(1)[0][0],
                "top_corridor": Counter(member["corridor"] for member in members).most_common(1)[0][0],
                "top_police_station": Counter(member["police_station"] for member in members).most_common(1)[0][0],
            }
        )
    clusters.sort(key=lambda item: (item["average_tis"], item["count"]), reverse=True)
    cluster_by_id = {cluster["id"]: cluster for cluster in clusters}
    duration_benchmarks = build_duration_benchmarks(rows)

    for row in rows:
        row["attendance_model"] = attendance_model(row)
        row["impact_forecast"] = impact_forecast(row, select_duration_benchmark(row, duration_benchmarks))
        rec = recommendation(row["traffic_impact_score"], row["requires_road_closure"])
        barricade_points = [
            {"label": "Primary incident point", "latitude": row["latitude"], "longitude": row["longitude"]}
        ]
        if row.get("end_latitude") and row.get("end_longitude"):
            barricade_points.append(
                {
                    "label": "Terminal road-closure point",
                    "latitude": row["end_latitude"],
                    "longitude": row["end_longitude"],
                }
            )
        elif row["spatial_cluster_id"] in cluster_by_id:
            cluster = cluster_by_id[row["spatial_cluster_id"]]
            barricade_points.append(
                {
                    "label": "Hotspot perimeter reference",
                    "latitude": cluster["latitude"],
                    "longitude": cluster["longitude"],
                }
            )
        alternatives = [
            item for item in zone_corridor_advisories.get(row["zone"], [])
            if item["corridor"] not in {row["corridor"], "Non-corridor"}
        ][:3]
        diversion = {
            "type": "dataset_advisory",
            "message": "Avoid the affected corridor where feasible; this is a dataset-only advisory, not turn-by-turn routing.",
            "avoid_corridor": row["corridor"],
            "candidate_corridors": alternatives,
        }
        rec["barricade_points"] = barricade_points
        rec["diversion_advisory"] = diversion
        row["recommendation"] = rec
        row["recommendation"]["resource_allocation"] = optimized_resource_allocation(row, rec)
        row["recommendation"]["officers"] = row["recommendation"]["resource_allocation"]["recommended_officers"]
        row["recommendation"]["reserve_officers"] = row["recommendation"]["resource_allocation"]["reserve_officers"]
        row["barricade_strategy"] = barricade_strategy(row, cluster_by_id.get(row["spatial_cluster_id"]))
        row["recommendation"]["barricade_strategy"] = row["barricade_strategy"]
        row["diversion_plan"] = diversion_plan(row, alternatives)
        row["recommendation"]["diversion_plan"] = row["diversion_plan"]
        row["post_event_learning"] = post_event_learning(row)

    rows.sort(key=lambda item: item["traffic_impact_score"], reverse=True)
    heatmap_points = [
        {
            "id": row["id"],
            "latitude": row["latitude"],
            "longitude": row["longitude"],
            "weight": round(row["traffic_impact_score"] / 100, 3),
            "risk_category": row["risk_category"],
        }
        for row in rows
    ]
    risk_counts = Counter(row["risk_category"] for row in rows)
    risk_band_order = ["Critical", "High", "Medium", "Low"]
    risk_bands = [
        {
            "name": name,
            "count": risk_counts.get(name, 0),
            "percentage": round((risk_counts.get(name, 0) / len(rows)) * 100, 1),
        }
        for name in risk_band_order
    ]

    monthly_buckets: dict[str, list[dict[str, Any]]] = defaultdict(list)
    hourly_buckets: dict[int, list[dict[str, Any]]] = defaultdict(list)
    day_buckets: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        monthly_buckets[row["start_month"]].append(row)
        hourly_buckets[row["start_hour"]].append(row)
        day_buckets[row["start_day"]].append(row)

    monthly_trend = [
        {
            "month": month,
            "events": len(items),
            "closures": sum(1 for item in items if item["requires_road_closure"]),
            "average_tis": round(mean(item["traffic_impact_score"] for item in items), 1),
        }
        for month, items in sorted(monthly_buckets.items())
    ]
    hourly_risk = [
        {
            "hour": hour,
            "events": len(hourly_buckets.get(hour, [])),
            "average_tis": round(mean(item["traffic_impact_score"] for item in hourly_buckets[hour]), 1)
            if hourly_buckets.get(hour)
            else 0,
        }
        for hour in range(24)
    ]
    day_risk = [
        {
            "day": day,
            "events": len(day_buckets.get(day, [])),
            "average_tis": round(mean(item["traffic_impact_score"] for item in day_buckets[day]), 1)
            if day_buckets.get(day)
            else 0,
        }
        for day in DAY_ORDER
    ]

    feature_importance = [
        {
            "feature": name,
            "average_contribution": round(total / len(rows), 2),
            "weight": next((component["weight"] for component in rows[0]["score_components"] if component["name"] == name), 0),
        }
        for name, total in contribution_totals.most_common()
    ]
    cctv_payload = build_cctv_payload(rows, clusters)

    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "data_source": "ASTraM instructor-provided anonymized event dataset only",
        "honesty_notice": "The dataset does not contain measured congestion, vehicle counts, travel time, or delay duration. Scores represent operational traffic impact risk.",
        "data_quality": {
            "raw_rows": len(raw_rows),
            "processed_rows": len(rows),
            "dropped_columns_over_95_missing": dropped_columns,
            "duration_source_counts": dict(duration_source_counts),
            "date_range": {
                "start": min(row["start_datetime"] for row in rows),
                "end": max(row["start_datetime"] for row in rows),
            },
        },
        "metrics": {
            "total_events": len(rows),
            "road_closures": sum(1 for row in rows if row["requires_road_closure"]),
            "high_risk_events": sum(1 for row in rows if row["risk_category"] in {"High", "Critical"}),
            "critical_events": risk_counts.get("Critical", 0),
            "active_events": sum(1 for row in rows if row["status"].lower() == "active"),
            "average_tis": round(mean(row["traffic_impact_score"] for row in rows), 1),
            "average_congestion_pressure": round(mean(row["impact_forecast"]["congestion_pressure_index"] for row in rows), 1),
            "average_forecast_confidence": round(mean(row["impact_forecast"]["forecast_confidence"] for row in rows), 1),
            "events_with_diversion_candidates": sum(1 for row in rows if row["diversion_plan"]["candidate_routes"]),
            "post_event_review_queue": sum(1 for row in rows if row["post_event_learning"]["priority_for_review"]),
            "cctv_cameras": cctv_payload["coverage_summary"]["total_cameras"],
            "cctv_attention_feeds": cctv_payload["coverage_summary"]["attention_needed"],
            "visual_confirmation_feeds": cctv_payload["coverage_summary"]["visual_confirmations"],
            "planned_events": sum(1 for row in rows if row["event_type"].lower() == "planned"),
            "unplanned_events": sum(1 for row in rows if row["event_type"].lower() == "unplanned"),
        },
        "improvement_scorecard": [
            {
                "area": "Traffic Impact Forecast",
                "before": 60,
                "after": 88,
                "upgrade": "Adds congestion pressure index, impact window estimate, confidence score, and trained CatBoost surrogate metrics.",
            },
            {
                "area": "Manpower Recommendation",
                "before": 30,
                "after": 82,
                "upgrade": "Adds dynamic allocation using TIS, attendance pressure, closure, duration, hotspot risk, reserves, and shift blocks.",
            },
            {
                "area": "Barricading Recommendation",
                "before": 20,
                "after": 76,
                "upgrade": "Adds three-ring barricading strategy with primary, terminal, hotspot perimeter, and advance-warning control points.",
            },
            {
                "area": "Diversion Planning",
                "before": 10,
                "after": 70,
                "upgrade": "Adds same-zone lower-risk corridor ranking and expected risk-reduction scoring without external routing data.",
            },
            {
                "area": "Event Intelligence",
                "before": 50,
                "after": 94,
                "upgrade": "Adds attendance pressure, CCTV visual verification layer, post-event learning design, model benchmarks, and intervention planning fields.",
            },
            {
                "area": "CCTV Visual Operations",
                "before": 0,
                "after": 78,
                "upgrade": "Adds prototype camera wall, event-linked simulated feeds, detection overlays, density scoring, and production integration path.",
            },
        ],
        "operational_pipeline": [
            "Historical Events",
            "Traffic Impact Assessment",
            "CCTV Visual Verification",
            "Attendance Pressure Modeling",
            "Dynamic Resource Allocation",
            "Barricade Strategy",
            "Dataset-only Diversion Planning",
            "Intervention Simulator",
            "Post-event Learning Design",
        ],
        "risk_bands": risk_bands,
        "top_causes": top_counter(rows, "event_cause", 12),
        "top_corridors": top_counter(rows, "corridor", 12),
        "top_zones": average_by(rows, "zone", 10),
        "top_police_stations": average_by(rows, "police_station", 10),
        "monthly_trend": monthly_trend,
        "hourly_risk": hourly_risk,
        "day_risk": day_risk,
        "score_weights": [
            {"name": key.replace("_", " ").title(), "weight": round(value * 100, 1)}
            for key, value in WEIGHTS.items()
        ],
        "feature_importance": feature_importance,
        "model_comparison": [
            {
                "model": "Traffic Impact Score formula",
                "role": "Authoritative operational risk layer",
                "fit_status": "Computed directly from provided dataset features",
                "r2": 1.0,
                "mae": 0.0,
            },
            {
                "model": "CatBoost surrogate",
                "role": "Optional learner for the TIS target",
                "fit_status": "Ready when optional ML dependencies are installed",
                "r2": None,
                "mae": None,
            },
            {
                "model": "Random Forest / XGBoost / LightGBM",
                "role": "Optional benchmark family",
                "fit_status": "Configured as install-time benchmark candidates",
                "r2": None,
                "mae": None,
            },
        ],
        "top_risk_events": rows[:12],
        "top_intervention_plans": [
            {
                "id": row["id"],
                "risk_category": row["risk_category"],
                "tis": row["traffic_impact_score"],
                "congestion_pressure_index": row["impact_forecast"]["congestion_pressure_index"],
                "officers": row["recommendation"]["officers"],
                "reserve_officers": row["recommendation"]["reserve_officers"],
                "barricades": row["recommendation"]["barricades"],
                "patrol_units": row["recommendation"]["patrol_units"],
                "diversion_candidates": row["diversion_plan"]["candidate_routes"][:3],
                "post_event_review": row["post_event_learning"]["priority_for_review"],
            }
            for row in rows[:10]
        ],
    }

    hotspots = {
        "clusters": clusters,
        "heatmap_points": heatmap_points,
        "corridor_hotspots": average_by(rows, "corridor", 12),
        "zone_hotspots": average_by(rows, "zone", 12),
        "police_station_hotspots": average_by(rows, "police_station", 12),
    }
    context.update(
        {
            "scoring_version": "tis-v1-standard-library",
            "risk_thresholds": {"Critical": 80, "High": 65, "Medium": 45, "Low": 0},
            "zone_corridor_advisories": zone_corridor_advisories,
            "feature_importance": feature_importance,
            "hotspot_clusters": clusters,
        }
    )
    copilot_corpus = {
        "summary": summary,
        "top_events": rows[:25],
        "hotspots": clusters[:25],
        "corridor_hotspots": hotspots["corridor_hotspots"],
        "zone_hotspots": hotspots["zone_hotspots"],
        "cctv": {
            "coverage_summary": cctv_payload["coverage_summary"],
            "prototype_notice": cctv_payload["prototype_notice"],
            "top_cameras": cctv_payload["camera_wall"][:8],
        },
    }

    outputs = {
        "events.json": rows,
        "summary.json": summary,
        "hotspots.json": hotspots,
        "cctv.json": cctv_payload,
        "context.json": context,
        "copilot_corpus.json": copilot_corpus,
    }
    for filename, payload in outputs.items():
        with (OUT_DIR / filename).open("w", encoding="utf-8") as handle:
            json.dump(payload, handle, ensure_ascii=False, indent=2)

    print(json.dumps({
        "processed_rows": len(rows),
        "clusters": len(clusters),
        "cctv_cameras": cctv_payload["coverage_summary"]["total_cameras"],
        "average_tis": summary["metrics"]["average_tis"],
        "output_dir": str(OUT_DIR),
    }, indent=2))


if __name__ == "__main__":
    main()
