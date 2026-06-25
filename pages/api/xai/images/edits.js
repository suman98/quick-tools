/*
 * Same-origin proxy for the xAI image edits endpoint.
 *
 * The browser editor posts an application/json body here (Proxy mode) so the
 * real API key never has to live in client code and CORS is avoided. The raw
 * body is streamed through untouched, preserving the client's Content-Type.
 *
 * Headers from the client:
 *   x-xai-endpoint : target provider URL (defaults to xAI images/edits)
 *   x-xai-api-key  : optional; falls back to process.env.XAI_API_KEY
 */
export const config = {
  api: {
    bodyParser: false,
  },
};

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: { message: "Method not allowed" } });
  }

  const endpoint =
    req.headers["x-xai-endpoint"] || "https://api.x.ai/v1/images/edits";
  const key = req.headers["x-xai-api-key"] || process.env.XAI_API_KEY || "";

  if (!key) {
    return res
      .status(401)
      .json({ error: { message: "No API key. Send x-xai-api-key or set XAI_API_KEY." } });
  }

  try {
    const body = await readRawBody(req);

    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": req.headers["content-type"] || "application/octet-stream",
      },
      body,
    });

    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/json");
    return res.send(text);
  } catch (e) {
    return res
      .status(502)
      .json({ error: { message: "Proxy request to provider failed: " + e.message } });
  }
}
