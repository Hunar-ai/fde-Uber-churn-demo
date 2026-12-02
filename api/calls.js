// POST /api/calls — start a Hunar voice call, only for this page's agents and
// fields (checked in _guard.js); the raw request body is never forwarded.
import { HUNAR_BASE, bad, callBody, clientIp, limited, tooMany } from "./_guard.js";

export default {
  async fetch(request) {
    if (request.method !== "POST") {
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    }
    if (!process.env.HUNAR_API_KEY) {
      return Response.json({ error: "HUNAR_API_KEY is not set in Vercel Environment Variables" }, { status: 500 });
    }
    const ip = clientIp(request);
    if (limited(`call:${ip}`, 5, 10 * 60 * 1000)) return tooMany();      // 5 calls / 10 min per IP
    let input;
    try { input = await request.json(); } catch { return bad("Invalid JSON."); }
    const { body, error } = callBody(input);
    if (error) return bad(error);
    if (limited(`num:${body.mobile_number}`, 3, 60 * 60 * 1000)) return tooMany(); // 3 calls / hour per number
    try {
      const resp = await fetch(`${HUNAR_BASE}/calls/`, {
        method: "POST",
        headers: { "X-API-Key": process.env.HUNAR_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return new Response(await resp.text(), {
        status: resp.status,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err) {
      return Response.json({ error: "Could not reach Hunar. Try again." }, { status: 502 });
    }
  },
};
