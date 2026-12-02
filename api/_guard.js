// Server-side checks for the public demo API (files starting with "_" are
// not routes on Vercel). The page has no real login, so the server decides
// what may be sent to Hunar with HUNAR_API_KEY:
//   * only the agents this page shows (AGENTS, same ids as index.html),
//   * only the fields this page sends, each checked, rebuilt from scratch --
//     the raw request body is never forwarded,
//   * a per-IP (and per-number) rate limit, so the key can't be used to
//     dial at scale. The limit lives in each function instance's memory:
//     enough to stop scripted abuse of a demo, not a hard global quota.
export const HUNAR_BASE = "https://api.voice.hunar.ai/external/v1";

// Keep in step with AGENTS in index.html.
export const AGENTS = new Set([
  "80413065-565e-48d0-813d-0a4597fe9d83", // Hindi
  "9d18ffbb-2001-4cb3-94ef-257237fc3952", // Bengali
  "527299c0-ddd7-412f-b3a0-1ad47d8d9a8e", // Tamil
  "998867dc-fff2-4573-8656-491e8c89c8f0", // Telugu
  "8e1df86e-8251-4bba-aa59-276cd960435f", // Kannada
]);

const hits = new Map(); // bucket -> [timestamps]

export function clientIp(request) {
  const fwd = request.headers.get("x-forwarded-for") || "";
  return fwd.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
}

// true when `key` has made `max` requests within `windowMs`
export function limited(key, max, windowMs) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= max) { hits.set(key, recent); return true; }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return false;
}

export const tooMany = () =>
  Response.json({ error: "Too many requests. Please wait a few minutes and try again." }, { status: 429 });
export const bad = (error) => Response.json({ error }, { status: 400 });

const NAME = /^[\p{L}\p{M} .'-]{1,60}$/u;
const MOBILE = /^(\d{10}|\+\d{8,15})$/;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The one call body this page may send, rebuilt field by field.
export function callBody(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { error: "Invalid request." };
  const allowed = new Set(["agent_id", "callee_name", "mobile_number", "custom_data"]);
  if (Object.keys(input).some((k) => !allowed.has(k))) return { error: "Unexpected field in request." };
  const agent = String(input.agent_id || "");
  if (!AGENTS.has(agent)) return { error: "Unknown agent." };
  const name = String(input.callee_name || "").trim();
  if (!NAME.test(name)) return { error: "Enter a valid first name." };
  const mobile = String(input.mobile_number || "").trim();
  if (!MOBILE.test(mobile)) return { error: "Enter a valid mobile number." };
  const cd = input.custom_data || {};
  if (typeof cd !== "object" || Array.isArray(cd)) return { error: "Invalid call details." };
  const cdAllowed = new Set(["city", "days_since_last_trip"]);
  if (Object.keys(cd).some((k) => !cdAllowed.has(k))) return { error: "Unexpected call detail." };
  const city = String(cd.city || "").trim();
  if (!/^[\p{L}\p{M} .'-]{1,60}$/u.test(city)) return { error: "Enter a valid city." };
  const days = String(cd.days_since_last_trip ?? "").trim();
  if (!/^\d{1,4}$/.test(days)) return { error: "Days since last trip must be a number." };
  return {
    body: { agent_id: agent, callee_name: name, mobile_number: mobile,
            custom_data: { city, days_since_last_trip: days } },
  };
}

// What the page needs from a call record -- nothing else is passed back.
const CALL_FIELDS = ["id", "status", "lifecycle_status", "engagement_status", "started_at", "ended_at",
  "duration_seconds", "user_speech_duration", "answered_by", "call_ended_by", "language",
  "recording_url", "result", "callee_name", "mobile_number"];
export const pickCall = (c) => Object.fromEntries(CALL_FIELDS.filter((k) => k in c).map((k) => [k, c[k]]));
