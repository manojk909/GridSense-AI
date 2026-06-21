import { readProcessedJson } from "@/lib/data";
import type { CctvCamera, CctvPayload, RiskEvent } from "@/lib/types";

function distanceMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const radius = 6371000;
  const lat1 = (a.latitude * Math.PI) / 180;
  const lat2 = (b.latitude * Math.PI) / 180;
  const deltaLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const deltaLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const h =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) * Math.sin(deltaLon / 2);
  return radius * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function nearestCameras(event: RiskEvent, cameras: CctvCamera[]) {
  return cameras
    .map((camera) => {
      const sameCorridor = camera.corridor === event.corridor;
      const sameZone = camera.zone === event.zone;
      const distance = distanceMeters(event, camera);
      const priorityBoost = sameCorridor ? -900 : sameZone ? -450 : 0;
      return { camera, rank: distance + priorityBoost };
    })
    .sort((a, b) => a.rank - b.rank)
    .map((item) => item.camera)
    .slice(0, 5);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const eventId = url.searchParams.get("eventId");
  const cameraId = url.searchParams.get("cameraId");
  const payload = await readProcessedJson<CctvPayload>("cctv.json");
  const events = await readProcessedJson<RiskEvent[]>("events.json");

  let selectedEvent: RiskEvent | null = null;
  let cameras = payload.cameras;

  if (eventId) {
    selectedEvent = events.find((event) => event.id === eventId) || null;
    const linkedIds = payload.event_camera_index[eventId] || [];
    const linked = payload.cameras.filter((camera) => linkedIds.includes(camera.id));
    cameras = selectedEvent ? (linked.length ? linked : nearestCameras(selectedEvent, payload.cameras)) : linked;
  }

  if (cameraId) {
    cameras = payload.cameras.filter((camera) => camera.id === cameraId);
  }

  return Response.json({
    ...payload,
    selected_event: selectedEvent,
    cameras,
    camera_wall: eventId ? cameras.slice(0, 6) : payload.camera_wall,
  });
}
