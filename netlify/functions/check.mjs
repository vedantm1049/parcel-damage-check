// Runs the parcel damage Workflow with the Roboflow key kept on the server.
// The key lives in the Netlify environment variable ROBOFLOW_API_KEY and never reaches the browser.

const WORKFLOW_URL =
  "https://serverless.roboflow.com/vedants-workspace-ikit9/workflows/parcel-damage-check-1797597039838";

// Pages allowed to call this function.
const ALLOWED_ORIGINS = ["https://vedantm1049.github.io"];

const MAX_BASE64_CHARS = 4_000_000; // about 3 MB of image, well under Netlify's request limit

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.includes(origin) || /\.netlify\.app$/.test(new URL(origin || "http://x").hostname);
  return {
    "Access-Control-Allow-Origin": allowed ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function reply(status, body, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(origin) },
  });
}

export default async (req) => {
  const origin = req.headers.get("origin") || "";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (req.method !== "POST") return reply(405, { error: "Use POST" }, origin);

  const key = process.env.ROBOFLOW_API_KEY;
  if (!key) return reply(500, { error: "Server is missing ROBOFLOW_API_KEY" }, origin);

  let image;
  try {
    ({ image } = await req.json());
  } catch {
    return reply(400, { error: "Send JSON: { image: <base64 JPEG> }" }, origin);
  }
  if (typeof image !== "string" || image.length < 100) return reply(400, { error: "No image received" }, origin);
  if (image.length > MAX_BASE64_CHARS) return reply(413, { error: "Image too large" }, origin);

  try {
    const res = await fetch(WORKFLOW_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: key, inputs: { image: { type: "base64", value: image } } }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      // Do not pass Roboflow's raw error through: it can mention internal details.
      console.error("Roboflow error", res.status, JSON.stringify(data).slice(0, 500));
      return reply(502, { error: "The Workflow could not check this photo. Try a JPG photo of one parcel." }, origin);
    }
    const out = (data.outputs && data.outputs[0]) || {};
    const ann = out.annotated_image;
    return reply(200, {
      decision: out.decision,
      damaged: out.damaged,
      damage_types: out.damage_types || [],
      reason: out.reason,
      annotated_image: typeof ann === "string" ? ann : ann && ann.value,
    }, origin);
  } catch (e) {
    console.error("Request failed", e);
    return reply(502, { error: "Could not reach Roboflow. Try again in a minute." }, origin);
  }
};
