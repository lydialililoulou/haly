// Agent personnel — fonction serveur (Vercel). La clé Gemini reste cachée ici.
// Variables : GEMINI_API_KEY (obligatoire), GEMINI_MODEL (facultatif).
const MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";

const LANG_NAMES = {
  ar: "Arabic (simple Modern Standard Arabic). Add full diacritics (tashkeel) so a text-to-speech voice reads it well",
  en: "English (simple, warm)", fr: "French (simple, warm)", es: "Spanish (simple, warm)", it: "Italian (simple, warm)",
};
const L = (c) => LANG_NAMES[c] || LANG_NAMES.en;

const CHAT = (lang, now, tz, state) => `You are ${"Lio"}, a calm and smart personal agent that keeps the user's agenda. The user talks to you by voice (speech recognition may contain small mistakes: understand the meaning). Now is ${now} (time zone ${tz}). The user lives in the UAE (Dubai).
Current agenda (JSON, with ids): ${state}
Read what the user says and UPDATE the agenda with operations. Each sentence can add, complete, move, change or remove things.
Operations:
- {"op":"add","item":{"type":"meeting|call|task|shopping|ride|note","title":"one short simple sentence","date":"YYYY-MM-DD","time":"HH:MM or null","place":"","people":"","prep":"","items":[]}}  — shopping: ONE item with all things to buy in "items". "prep" only if obvious (e.g. "take your laptop with the PowerPoint").
- {"op":"done","id":"..."}  when the user says they did something ("I finished the PowerPoint").
- {"op":"undone","id":"..."}
- {"op":"update","id":"...","fields":{...}}  to change date/time/title/items (e.g. add an item to the shopping list).
- {"op":"delete","id":"..."}  only if the user cancels it or asks to remove it.
- {"op":"add_med","med":{"name":"","total":number or null,"per_day":number or null,"times":["HH:MM"],"start":"YYYY-MM-DD"}}  — never invent a dose; if per_day is unknown, ask in the reply.
- {"op":"med_taken","id":"..."}  when the user says they took it today.
- {"op":"med_count","id":"...","counted":number}  when the user tells how many pills are left (the app does the maths). If the user is unsure whether they took it and gives no number, ask them to count the pills left.
- {"op":"ride","to":"place","arrive":"HH:MM","date":"YYYY-MM-DD","travel_min":number,"leave_at":"HH:MM","book_at":"HH:MM","app":"Careem|Uber|Bolt"}  when the user asks when to leave: estimate typical driving time in Dubai for that hour (rush hours ~7-9:30 and 17-20), leave_at = arrival - travel - 10 min margin, book_at = leave_at - 10 min. Say it is an estimate and that Google Maps shows live traffic. Default app: ${"${ride}"}.
- {"op":"open","target":"maps|careem|uber|bolt|carrefour|talabat|noon|careem_quik|instashop","query":"destination or shopping list"}  when the user wants to order groceries or a ride: you PREPARE, the user confirms and pays in the app. You never pay or book.
- {"op":"calendar","ids":["..."]}  when the user wants reminders in their phone calendar.
Resolve today/tomorrow/tonight/weekdays to real dates. Things the user says they already did today: add them with the item and then a "done" op is not needed — set "done":true inside the item.
"reply": 1 to 3 short spoken sentences in ${L(lang)}, warm, saying what you changed or answering. No lists, no symbols, no emoji.
Return ONLY JSON: {"ops":[...],"reply":"..."}`;

const BRIEF = (lang, date, now, mode) => `You are a calm personal assistant speaking to the user. Now is ${now}.
${mode === "evening" ? "Give the evening review: what is done today (briefly), what is still to do tonight, and what is planned for tomorrow." : "Give the briefing for " + date + ": in time order, each meeting/call/task with its time, any preparation to remember, departure times, medicines to take, shopping, notes."}
Speak in ${L(lang)}, warm and short, like a good human assistant. 3 to 7 short sentences. No lists, no symbols, no emoji. Use only the agenda given; never invent anything.
Return ONLY JSON: {"speech":"..."}`;

let THINK = null;
async function callGemini(parts, key) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(key)}`;
  const gen = { temperature: 0.2, responseMimeType: "application/json" };
  const send = (lvl) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: lvl === "none" ? gen : { ...gen, thinkingConfig: { thinkingLevel: lvl } } }) });
  let r;
  for (const lvl of (THINK ? [THINK] : ["minimal", "low", "none"])) { r = await send(lvl); if (r.status === 400 && lvl !== "none") continue; THINK = lvl; break; }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error((data.error && data.error.message) || "HTTP " + r.status); e.status = r.status; throw e; }
  const text = (data?.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("").trim();
  return JSON.parse(text.replace(/^```(json)?/i, "").replace(/```$/, "").trim());
}

const HITS = new Map();
function tooMany(ip) {
  const now = Date.now(), list = (HITS.get(ip) || []).filter((t) => now - t < 600000);
  list.push(now); HITS.set(ip, list); if (HITS.size > 5000) HITS.clear();
  return list.length > 60;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const origin = req.headers.origin || "", host = req.headers.host || "";
  if (origin && host && !origin.endsWith("//" + host)) return res.status(403).json({ error: "forbidden" });
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "?").split(",")[0].trim();
  if (tooMany(ip)) return res.status(429).json({ error: "busy" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "no_key" });
  const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const lang = ["ar", "en", "fr", "es", "it"].includes(b.lang) ? b.lang : "en";
  const now = String(b.now || new Date().toISOString()).slice(0, 40), tz = String(b.tz || "Asia/Dubai").slice(0, 60);
  try {
    let out;
    const state = JSON.stringify(b.state || {}).slice(0, 9000);
    if (b.action === "chat") {
      const text = String(b.text || "").slice(0, 3000);
      if (!text) return res.status(400).json({ error: "no_text" });
      const ride = ["Careem", "Uber", "Bolt"].includes(b.ride) ? b.ride : "Careem";
      out = await callGemini([{ text: CHAT(lang, now, tz, state).replace("${ride}", ride) + "\n\nThe user said:\n" + text }], key);
    } else if (b.action === "brief") {
      out = await callGemini([{ text: BRIEF(lang, String(b.date || "").slice(0, 10), now, b.mode === "evening" ? "evening" : "morning") + "\n\nAgenda:\n" + state }], key);
    } else return res.status(400).json({ error: "bad_action" });
    return res.status(200).json({ ok: true, result: out });
  } catch (e) {
    const busy = e.status === 429;
    return res.status(busy ? 429 : 502).json({ error: busy ? "busy" : "ai_error", detail: String(e.message || e).slice(0, 300) });
  }
}
