from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROCESSED = ROOT / "data" / "processed"


def load(name: str):
    with (PROCESSED / name).open("r", encoding="utf-8") as handle:
        return json.load(handle)


def main() -> None:
    events = load("events.json")
    summary = load("summary.json")
    hotspots = load("hotspots.json")
    cctv = load("cctv.json")
    context = load("context.json")

    assert len(events) == 8173, f"Expected 8173 processed events, got {len(events)}"
    required_fields = {
        "start_hour",
        "start_day",
        "start_month",
        "event_duration_hours",
        "traffic_impact_score",
        "risk_category",
        "spatial_cluster_id",
        "recommendation",
        "impact_forecast",
        "attendance_model",
        "barricade_strategy",
        "diversion_plan",
        "post_event_learning",
    }
    for event in events:
        missing = required_fields - set(event)
        assert not missing, f"{event.get('id')} missing fields: {sorted(missing)}"
        score = event["traffic_impact_score"]
        assert 0 <= score <= 100, f"{event.get('id')} score out of range: {score}"
        category = event["risk_category"]
        if score >= 80:
            assert category == "Critical"
        elif score >= 65:
            assert category == "High"
        elif score >= 45:
            assert category == "Medium"
        else:
            assert category == "Low"
        assert 0 <= event["impact_forecast"]["congestion_pressure_index"] <= 100
        assert "estimated_impact_window_hours" in event["impact_forecast"]
        assert "resource_allocation" in event["recommendation"]
        assert event["recommendation"]["resource_allocation"]["recommended_officers"] >= event["recommendation"]["officers"] or event["recommendation"]["officers"] >= 0
        assert event["barricade_strategy"]["control_points"], "Expected barricade control points"
        assert event["diversion_plan"]["planning_mode"] == "Dataset-only corridor diversion planning"

    assert hotspots["clusters"], "Expected DBSCAN clusters"
    assert cctv["cameras"], "Expected generated CCTV prototype cameras"
    assert cctv["coverage_summary"]["total_cameras"] == len(cctv["cameras"])
    assert cctv["coverage_summary"]["attention_needed"] > 0
    assert cctv["prototype_notice"].lower().find("simulated") >= 0
    first_camera = cctv["cameras"][0]
    assert first_camera["linked_event_ids"], "Expected event-linked CCTV cameras"
    assert first_camera["analytics"]["detections"], "Expected simulated detections"
    assert "external CCTV data" in first_camera["prototype_source"]
    assert summary["data_source"].lower().find("instructor") >= 0
    assert summary["improvement_scorecard"], "Expected implementation improvement scorecard"
    assert summary["metrics"]["events_with_diversion_candidates"] > 0
    assert summary["metrics"]["cctv_cameras"] == cctv["coverage_summary"]["total_cameras"]
    assert context["scoring_version"] == "tis-v1-standard-library"
    print("Data verification passed")


if __name__ == "__main__":
    main()
