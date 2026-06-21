# Traffic Operations Copilot Architecture

AI-powered Traffic Operations Copilot is a local, dataset-bound Traffic Operations Command Center. It uses the instructor-provided ASTraM event dataset as the only analytics and training source, then exposes the processed intelligence through a Next.js dashboard and API routes.

## System Architecture

```mermaid
flowchart LR
  A["ASTraM anonymized event CSV"] --> B["Python preprocessing"]
  B --> C["Cleaning and feature engineering"]
  C --> D["Traffic Impact Score engine"]
  D --> E["Risk banding"]
  D --> F["Resource planner"]
  D --> G["Barricade planner"]
  D --> H["Diversion advisory engine"]
  C --> I["DBSCAN hotspot detection"]
  D --> J["CatBoost surrogate model"]
  E --> K["Generated JSON artifacts"]
  F --> K
  G --> K
  H --> K
  I --> K
  J --> K
  K --> L["Next.js API routes"]
  L --> M["Traffic Operations Copilot UI"]
  M --> N["Command Center"]
  M --> O["Operations Map"]
  M --> P["Scenario Simulator"]
  M --> Q["CCTV validation prototype"]
  M --> R["Offline AI Copilot"]
```

## Operational Workflow

```mermaid
flowchart TD
  A["Incoming or planned event"] --> B["Impact assessment"]
  B --> C["Traffic Impact Score"]
  C --> D["Risk category"]
  D --> E["Resource planning"]
  E --> F["Barricade planning"]
  F --> G["Diversion advisory"]
  G --> H["Intervention comparison"]
  H --> I["Recommended response plan"]
  I --> J["CCTV visual validation"]
  J --> K["Post-event learning design"]
```

## Data Boundary

- Training, scoring, hotspot detection, recommendations, and copilot insights use only the provided ASTraM CSV.
- Mapbox is used only as a basemap renderer.
- CCTV footage in the prototype is simulated to demonstrate how authorized live streams would be connected.
- The app predicts operational traffic impact risk, not measured congestion, vehicle count, travel time, or delay duration.

## API Surface

- `GET /api/summary` - dashboard KPIs, risk bands, top causes, and scorecards.
- `GET /api/events` - filterable event records with TIS, recommendations, diversion, CCTV context, and explanations.
- `GET /api/hotspots` - DBSCAN clusters, heatmap points, and hotspot summaries.
- `GET /api/cctv` - prototype camera feeds and analytics for event-linked validation.
- `POST /api/simulate` - scenario recalculation using existing scoring and recommendation rules.
- `POST /api/copilot` - offline dataset-grounded operational answers.

## Deployment Shape

The current version is intentionally lightweight for hackathon reliability:

```mermaid
flowchart LR
  A["Generated JSON artifacts"] --> B["Next.js API routes"]
  B --> C["Server-rendered dashboard"]
  C --> D["Browser"]
```

For production, the same modules can be replaced behind the API layer:

```mermaid
flowchart LR
  A["ASTraM live feeds"] --> B["Streaming ingestion"]
  B --> C["Feature store"]
  C --> D["Model service"]
  D --> E["Operations API"]
  E --> F["Command Center"]
```
