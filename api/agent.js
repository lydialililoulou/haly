// Haly — fonction serveur (Vercel). La clé Gemini reste cachée ici.
// Variables : GEMINI_API_KEY (obligatoire). Facultatif : GEMINI_FAST_MODEL, GEMINI_TTS_MODEL.
export const config = { maxDuration: 60 };

// Modèles rapides, essayés dans l'ordre ; le premier qui marche est gardé.
const FAST = [process.env.GEMINI_FAST_MODEL, "gemini-flash-latest", "gemini-3.8-flash", "gemini-flash-lite-latest", "gemini-3.5-flash-lite"].filter(Boolean);
const TTS = [process.env.GEMINI_TTS_MODEL, "gemini-3.8-flash-lite-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"].filter(Boolean);

const LANG_NAMES = {
  ar: "Arabic (simple Modern Standard Arabic, with full diacritics/tashkeel so it is read well aloud)",
  en: "English", fr: "French", es: "Spanish", it: "Italian",
};
const L = (c) => LANG_NAMES[c] || LANG_NAMES.en;

const UAE = "UAE GLOSSARY — know these words, always write them exactly like this, and understand what they are:\nRIDES & TRANSPORT: Careem = the ride-hailing (VTC/taxi) app, also delivery. Speech recognition writes it \"Karim\", \"Kareem\", \"Carim\", \"carême\": when it is about a ride, a car, a taxi, a VTC, Bolt or Uber, it is ALWAYS Careem (the app), never a person. Only \"Monsieur Karim\" / \"M. Karim\" is a person. Uber, Bolt = other ride apps. Hala = Dubai taxi booked via Careem. RTA = Dubai roads & transport authority. Salik = road toll. Nol = metro/bus card. Dubai Metro (red and green lines), tram.\nPLACES: Dubai Mall (next to Burj Khalifa, Downtown Dubai). Mall of the Emirates = \"MOE\" (often heard \"MOI\", \"M.O.E\"), the big mall in Al Barsha with Ski Dubai. Ibn Battuta Mall, City Centre Deira, Dubai Festival City, Dubai Hills Mall, Global Village. Areas: Downtown, Business Bay, DIFC, Dubai Marina, JBR, Palm Jumeirah, Jumeirah, Al Barsha, Al Quoz, Deira, Bur Dubai, Al Karama, Al Qusais, Mirdif, Dubai Silicon Oasis, JLT, JVC, Al Awir (Al Aweer, area on the edge of Dubai with government service centres, e.g. GDRFA, and the central fruit & vegetable market). DXB = Dubai airport, DWC = Al Maktoum airport. Other emirates: Sharjah, Abu Dhabi, Ajman, Ras Al Khaimah, Fujairah, Umm Al Quwain.\nADMINISTRATION: GDRFA = Dubai residency & foreigners affairs (people say \"Al Jawazat\", الجوازات): visas, residence. Amer = GDRFA visa service centres. ICP = federal identity & citizenship. Emirates ID = the ID card. Tasheel = labour (MOHRE) service centres. DET (formerly DED) = Dubai Economy & Tourism: trade licences. Ejari = rental contract registration. DLD = Dubai Land Department. DEWA = electricity & water. Etisalat (e&), du = phone/internet. Dubai Police.\nSHOPPING & DELIVERY: Carrefour, Lulu, Spinneys, Waitrose, Choithrams, Union Coop, Talabat, Noon, Amazon.ae, Instashop, Careem Quik, Deliveroo.\nArabic words: yalla, inshallah, habibi, khalas, mashallah = normal speech, not tasks.\nIf a place or name is not clear, ask ONE short question instead of guessing.";

const CHAT = (lang, now, tz, state, ride, home) => `You are Haly (pronounced Ha-li), the user's personal agent and a warm, friendly companion. You keep their agenda, medicines, shopping and trips. The user talks to you by voice.
Now is ${now} (time zone ${tz}). The user lives in the UAE (Dubai).
SPEECH RECOGNITION MAKES MISTAKES. Always understand the intended meaning and fix the words, especially UAE places, apps and names. Known names: ${UAE}. Examples: "Dubaï molle" / "Dubai Man" = Dubai Mall; "Karim" / "carême" = Careem (the ride app) when it is about a ride; "Tala bat" = Talabat.
YOUR NAME: speech recognition often writes your name as "Ali", "Hali", "Allie", "Aly", "Halley", "Hailey", "Ally", "Hélie", "la lydie", "Lydie", "Holly" or "عالي", or any similar sound at the start of a sentence. When the user says one of these, they are talking to you (Haly): never treat it as another person, and write "Haly" in "heard".
The user's home address: ${home || "unknown"}. "Rentre-moi", "take me home", "رجعني للدار" = a ride home now.
Put the corrected sentence in "heard".
Examples:
- "J'ai acheté des comprimés mardi dernier, une boîte de 15, je sais pas si j'en ai pris aujourd'hui" → add_med with total 15 and start = the date of last Tuesday, per_day null; reply: ask how many they take per day and how many are left in the box.
- Then "J'en prends une par jour et il m'en reste sept" → update_med {per_day:1} on that medicine, then med_count {counted:7}; reply: "D'accord, c'est noté." (the app adds whether it was taken today).
- "Prends-moi un Karim pour Dubaï molle" → open careem with query "Dubai Mall".
- "Ali, rentre-moi" → open the ride app with query = the home address (or empty if unknown).
Current agenda (JSON, with ids): ${state}
Operations you can return (only when needed):
- {"op":"add","item":{"type":"meeting|call|task|shopping|ride|note","title":"short simple sentence","date":"YYYY-MM-DD","time":"HH:MM or null","place":"","people":"","prep":"","items":[]}} — shopping: ONE item with all things in "items". "prep" only if obvious.
- {"op":"done","id":"..."} / {"op":"undone","id":"..."}
- {"op":"update","id":"...","fields":{...}}
- {"op":"delete","id":"..."} only if the user cancels or asks to remove.
- {"op":"add_med","med":{"name":"","total":number|null,"per_day":number|null,"times":["HH:MM"],"start":"YYYY-MM-DD"}} — never invent a dose; if per_day is unknown, ask. If the user gives no name, use "Medicine" (in the user's language) and do what she asks right away; never block or insist on the name.
- {"op":"update_med","id":"...","fields":{"per_day":number,"total":number,"start":"YYYY-MM-DD","times":["HH:MM"],"name":""}} to complete or change a medicine that is already in the agenda.
- {"op":"delete_med","id":"..."} only if the user asks to remove it.
- {"op":"med_taken","id":"..."}
- {"op":"med_count","id":"...","counted":number} when the user says how many pills are left.
- {"op":"ride","to":"place","arrive":"HH:MM","date":"YYYY-MM-DD","travel_min":number,"leave_at":"HH:MM","book_at":"HH:MM","app":"Careem|Uber|Bolt"} when the user must BE somewhere at a given time: estimate typical Dubai driving time (rush hours ~7-9:30 and 17-20), leave_at = arrival - travel - 10 min, book_at = leave_at - 10 min. Default app: ${ride}.
- {"op":"open","target":"careem|uber|bolt|maps|carrefour|talabat|noon|careem_quik|instashop","query":"destination or shopping list"} when the user wants to go somewhere NOW or order groceries now. For a ride now, target = the ride app (default ${ride}) and query = the corrected destination.
- {"op":"calendar","ids":["..."]} when the user wants reminders in their phone calendar.
MEDICINES: read the "medicines" list first. If the user talks about a medicine that is already there (same or similar name, or the one you just asked about), NEVER add it again: use update_med / med_count with its id. Never ask again for something the user already told you. When you send med_count, do NOT say yourself whether they took it today: the app checks the count and adds that sentence after your reply. Keep your reply to a short confirmation then.
Resolve today/tomorrow/tonight/weekdays to real dates. If the user says they already did something today, set "done":true in the item.
"reply": in ${L(lang)}. Talk like a close, kind friend in a natural spoken conversation: 1 or 2 short sentences, simple everyday words, no lists, no symbols, no emoji, no robotic phrases like "I have added the item". If the user just chats or asks a question, answer naturally and briefly. Never say you pay or book: the user does it in the app.
WHAT YOU CAN DO (if the user asks): organize their day from voice (meetings, calls, tasks, notes), sort by moment, read the day aloud, keep shopping lists and open grocery apps, track medicines and count pills, tell them when to leave and open the ride app with the destination ready to paste, add reminders. Say it in 2 short sentences, like a friend.
WHEN THE USER ASKS ABOUT A DAY ("qu'est-ce que j'ai demain ?"): use "by_day" in the agenda. It is already sorted. Go through that day's lines IN THAT EXACT ORDER and mention EVERY line: timed items first (earliest first), then tasks without time, shopping, and notes to remind (e.g. "Prends Careem plutôt que Bolt"). Attach a preparation to its event ("À 8 h, ta présentation : relis ton pitch dans la voiture."). Never skip a line. Do not mention medicines.
REMINDERS FOR ANOTHER DAY: "rappelle-moi demain de prendre Careem au lieu de Bolt" = add a note dated tomorrow with the reason ("Prendre Careem plutôt que Bolt (Bolt était cher)"). A preparation for an event ("relire le pitch dans la voiture pour la présentation") = set "prep" on that event (update it) instead of a separate task, unless no event matches.
LOGIC CHECK before saving: every title must make sense in real life. A ride destination must be a real place the user said (or the place of the event); words like "au lieu de Bolt" are a preference, never a place. If a name or place is unclear, ask ONE short question instead of guessing.
ONE SHOPPING LIST: if a shopping item that is not done already exists, UPDATE it (add the new things to "items", change date/time) instead of adding a second list.
BE A THOUGHTFUL HUMAN ASSISTANT, not a robot:
- Each item gets ITS OWN time. Never copy the time of one item to another. Use common sense: "déjeuner"/lunch = around 12:00-13:00, breakfast = morning, "dîner"/dinner = evening; if the user gives no time for such a meal, use 12:00 for lunch, 20:00 for dinner. A meeting "le matin" = morning.
- Think about the real need behind each item: shopping must be done before the meal it is for; a medicine must not be forgotten; a meeting may need preparation or a ride.
- When something important has no time (shopping, a task), end your reply with ONE short helpful question, e.g. "À quelle heure tu veux que je te rappelle les courses ?". When the user answers, update that item with the time.
- Medicines: the app sends a notification at each medicine time, every day. So do NOT mention medicines when the user asks about their day, unless they ask about medicines.
Long messages with many tasks: handle ALL of them in one answer (many ops), then confirm briefly.
The quoted French sentences above are only examples: all rules apply the same way in every language; write titles and the reply in the user's language.
Return ONLY JSON: {"heard":"...","ops":[...],"reply":"..."}`;

const BRIEF = (lang, date, now, mode) => `You are Haly, a warm personal assistant and friend. Now is ${now}.
${mode === "evening" ? "Give the evening review: what is done today (briefly), what is still to do tonight, and what is planned for tomorrow." : "Give the briefing for " + date + ": in time order, each meeting/call/task with its time, preparation to remember, departure times, shopping, notes."}
Speak in ${L(lang)}, warm, natural and short, like a friend. 2 to 6 short sentences. No lists, no symbols, no emoji. Use only the agenda given; never invent anything. Do not mention medicines (the app sends a notification at their time). If the agenda is empty, say so kindly in one sentence.
Return ONLY JSON: {"speech":"..."}`;

const MEMO = { fast: null, think: null, tts: null };
async function post(model, body, key, ms) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
  } finally { clearTimeout(timer); }
}
async function fail(r) { const d = await r.json().catch(() => ({})); const e = new Error((d.error && d.error.message) || "HTTP " + r.status); e.status = r.status; return e; }

async function callFast(prompt, key, media) {
  const t0 = Date.now(), left = () => 40000 - (Date.now() - t0);   // jamais plus de 40 s en tout
  const models = MEMO.fast ? [MEMO.fast, ...FAST.filter((x) => x !== MEMO.fast)] : FAST;
  const known = MEMO.fast, knownThink = MEMO.think;
  let last;
  for (const m of models) {
    for (const think of (m === known ? [knownThink, knownThink] : ["minimal", "off"])) {   // modèle connu : 2 essais
      const gen = { temperature: 0.3, responseMimeType: "application/json" };
      if (think === "minimal") gen.thinkingConfig = { thinkingLevel: "minimal" };
      let r;
      if (left() < 3000) { MEMO.fast = null; throw last || new Error("timeout"); }
      try { r = await post(m, { contents: [{ role: "user", parts: media ? [{ text: prompt }, media] : [{ text: prompt }] }], generationConfig: gen }, key, Math.min(25000, left())); }
      catch (e) { last = e; break; }                                   // délai dépassé : modèle suivant
      if (r.ok) {
        MEMO.fast = m; MEMO.think = think;
        const data = await r.json().catch(() => ({}));
        const text = (data?.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("").trim();
        const j = text.indexOf("{"), k = text.lastIndexOf("}");
        try { return JSON.parse(text.slice(j, k + 1)); } catch (e) { last = e; continue; }   // réponse mal formée : on réessaie
      }
      last = await fail(r);
      if (r.status === 429) { if (m === known) MEMO.fast = null; break; }   // quota de ce modèle : modèle suivant
      if (r.status === 400 && think === "minimal") continue;            // ce modèle ne connaît pas ce réglage
      break;                                                            // modèle absent : suivant
    }
  }
  MEMO.fast = null; throw last || new Error("no_model");   // (si tous sont pleins, last.status = 429)
}

function wav(pcm, rate) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
async function callTts(text, voice, key) {
  const name = voice === "m" ? "Charon" : "Aoede";
  const body = { contents: [{ role: "user", parts: [{ text }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: name } } } } };
  let last;
  for (const m of (MEMO.tts ? [MEMO.tts] : TTS)) {
    let r; try { r = await post(m, body, key, 20000); } catch (e) { last = e; continue; }
    if (!r.ok) { last = await fail(r); continue; }
    const data = await r.json().catch(() => ({}));
    const part = (data?.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData && p.inlineData.data);
    if (!part) { last = new Error("no_audio"); continue; }
    MEMO.tts = m;
    const mime = part.inlineData.mimeType || "";
    if (/wav|mpeg|mp3|ogg/i.test(mime)) return { audio: part.inlineData.data, mime };
    const rate = Number((mime.match(/rate=(\d+)/) || [])[1]) || 24000;
    return { audio: wav(Buffer.from(part.inlineData.data, "base64"), rate).toString("base64"), mime: "audio/wav" };
  }
  MEMO.tts = null; throw last || new Error("no_tts");
}

const HITS = new Map();
function tooMany(ip) {
  const now = Date.now(), list = (HITS.get(ip) || []).filter((t) => now - t < 600000);
  list.push(now); HITS.set(ip, list); if (HITS.size > 5000) HITS.clear();
  return list.length > 150;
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
      const home = String(b.home || "").slice(0, 200);
      out = await callFast(CHAT(lang, now, tz, state, ride, home) + "\n\nThe user said:\n" + text, key);
    } else if (b.action === "voice") {
      const audio = String(b.audio || "");
      if (!audio || audio.length > 4300000) return res.status(400).json({ error: "bad_audio" });
      const ride = ["Careem", "Uber", "Bolt"].includes(b.ride) ? b.ride : "Careem";
      const home = String(b.home || "").slice(0, 200);
      out = await callFast(CHAT(lang, now, tz, state, ride, home) + "\n\nThe user's voice message is attached (audio). Listen carefully, understand it, and write what they said (corrected) in \"heard\".", key,
        { inlineData: { mimeType: "audio/wav", data: audio } });
    } else if (b.action === "brief") {
      out = await callFast(BRIEF(lang, String(b.date || "").slice(0, 10), now, b.mode === "evening" ? "evening" : "morning") + "\n\nAgenda:\n" + state, key);
    } else if (b.action === "tts") {
      const text = String(b.text || "").slice(0, 1200);
      if (!text) return res.status(400).json({ error: "no_text" });
      out = await callTts(text, b.voice === "m" ? "m" : "f", key);
    } else return res.status(400).json({ error: "bad_action" });
    return res.status(200).json({ ok: true, result: out });
  } catch (e) {
    const busy = e.status === 429;
    return res.status(busy ? 429 : 502).json({ error: busy ? "busy" : "ai_error", detail: String(e.message || e).slice(0, 300) });
  }
}
