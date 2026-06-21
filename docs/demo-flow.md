# Recommended Demo Flow

Use this as the judging walkthrough. Keep the narration operational: the prototype is not just showing data, it is recommending a response plan.

## 3-Minute Flow

1. Open the **Command Center**.
2. Start with the **Recommended Response Plan**.
3. Explain the **Traffic Impact Score** as an operational risk score built from the ASTraM event dataset.
4. Show officers, barricades, patrol units, reserve officers, and diversion advisory.
5. Move to **Operations Map** and click **Open live CCTV** for an event.
6. Show how the event jumps to the CCTV validation section.
7. Open **Simulation**, change road closure or duration, and recalculate.
8. Ask the **AI Copilot** for a resource or CCTV summary.

## Scenario 1: Construction Event

### Inputs

- Event cause: construction or road work.
- Priority: high.
- Duration: 8 to 24 hours.
- Road closure: enabled if the scenario affects lane capacity.
- Attendance: low or medium, because construction is not crowd-driven.

### Expected Output

- Medium to high TIS depending on duration and closure.
- Barricades increase when closure is enabled.
- Diversion plan advises avoiding the affected corridor.
- CCTV validation shows density, queue, and speed-band context.

### Talking Points

- Construction is a recurring high-risk driver because it reduces road capacity for long periods.
- The model does not invent external traffic data; it uses ASTraM history, location density, duration, closure, and hotspot membership.
- The planner turns risk into an actionable officer and barricade plan.

## Scenario 2: Large Public Event

### Inputs

- Event cause: public gathering, rally, festival, sports event, or VIP movement.
- Priority: high.
- Attendance: high.
- Duration: 3 to 8 hours.
- Road closure: optional, depending on crowd spillover.

### Expected Output

- Higher manpower allocation due to attendance pressure.
- Patrol and reserve officer recommendations become more important.
- The recommended response plan emphasizes crowd control and access management.
- Copilot can summarize which zone/corridor needs attention.

### Talking Points

- Large events create surge demand even before congestion is fully visible.
- Attendance-aware planning improves the prototype beyond a generic dashboard.
- The system supports pre-event readiness and on-ground escalation decisions.

## Scenario 3: Road Closure

### Inputs

- Any event cause with road closure enabled.
- Priority: high.
- Duration: 4 to 12 hours.
- Select an event in a known hotspot or busy corridor.

### Expected Output

- TIS rises immediately after closure is enabled.
- Officers and barricades increase according to the existing formula.
- Diversion advisory recommends avoiding the affected corridor and selecting lower-risk alternatives from ASTraM data.
- Intervention comparison shows why full intervention is stronger than no action.

### Talking Points

- The biggest operational improvement is moving from intuition to a repeatable response framework.
- Diversion is intentionally advisory, not turn-by-turn route optimization.
- CCTV validation acts as the final field confirmation layer before deployment decisions.

## Closing Line

GridSense AI converts Bengaluru Traffic Police event history into a command-center workflow: assess the impact, plan manpower, place barricades, recommend diversions, validate with CCTV, simulate alternatives, and learn from every event.
