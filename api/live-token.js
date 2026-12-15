// Haly — jeton temporaire pour parler en direct avec Gemini Live.
// La vraie clé (GEMINI_API_KEY) reste ici, sur le serveur. Le téléphone ne reçoit qu'un jeton
// qui ne sert que quelques minutes.
// Facultatif : GEMINI_LIVE_MODEL pour choisir le modèle en direct.
export const config = { maxDuration: 15 };

const MODELS = [process.env.GEMINI_LIVE_MODEL, "gemini-3.8-live", "gemini-3.1-flash-live-preview"].filter(Boolean);

const HITS = new Map();
function tooMany(ip) {
  const now = Date.now(), list = (HITS.get(ip) || []).filter((t) => now - t < 600000);
  list.push(now); HITS.set(ip, list); if (HITS.size > 5000) HITS.clear();
  return list.length > 40;
}

export default async function handler(req, res) {
  const check = req.method === "GET";                         // vérification : ouvrir cette adresse dans Safari
  if (req.method !== "POST" && !check) return res.status(405).json({ error: "POST only" });
  const origin = req.headers.origin || "", host = req.headers.host || "";
  if (origin && host && !origin.endsWith("//" + host)) return res.status(403).json({ error: "forbidden" });
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "?").split(",")[0].trim();
  if (tooMany(ip)) return res.status(429).json({ error: "busy" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "no_key" });

  const now = Date.now();
  const body = JSON.stringify({
    uses: 3,                                                   // quelques essais de connexion
    expireTime: new Date(now + 30 * 60000).toISOString(),       // la conversation peut durer 30 min
    newSessionExpireTime: new Date(now + 2 * 60000).toISOString(),
  });
  let last = "";
  for (const v of ["v1beta", "v1alpha"]) {
    try {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(`https://generativelanguage.googleapis.com/${v}/auth_tokens`, {
        method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" }, body, signal: ctl.signal });
      clearTimeout(timer);
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.name) return check ? res.status(200).json({ ok: true, message: "Le mode direct peut marcher : jeton créé.", version: v, models: MODELS })
                                       : res.status(200).json({ ok: true, token: j.name, models: MODELS });
      last = (j.error && j.error.message) || "HTTP " + r.status;
      if (r.status === 429) return res.status(429).json({ error: "busy" });
    } catch (e) { last = String(e.message || e); }
  }
  return res.status(502).json({ error: "token_error", detail: last.slice(0, 200) });
}
