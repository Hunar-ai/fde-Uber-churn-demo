// GET /api/call-status?id=<callId> — a call's status and result, only for
// calls made by this page's agents, and only the fields the page shows.
import { AGENTS, HUNAR_BASE, UUID, bad, clientIp, limited, pickCall, tooMany } from "./_guard.js";

export default {
  async fetch(request) {
    if (request.method !== "GET") {
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    }
    if (limited(`status:${clientIp(request)}`, 120, 60 * 1000)) return tooMany(); // 120 / min per IP
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!UUID.test(id)) return bad("Missing or invalid id");
    try {
      const resp = await fetch(`${HUNAR_BASE}/calls/${encodeURIComponent(id)}/`, {
        headers: { "X-API-Key": process.env.HUNAR_API_KEY },
      });
      if (!resp.ok) return Response.json({ error: "Call not found" }, { status: resp.status === 404 ? 404 : 502 });
      const call = await resp.json();
      if (!AGENTS.has(String(call.agent_id || ""))) {
        return Response.json({ error: "Call not found" }, { status: 404 });  // not one of this demo's calls
      }
      return Response.json(pickCall(call), { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      return Response.json({ error: "Could not reach Hunar. Try again." }, { status: 502 });
    }
  },
};
