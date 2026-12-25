// BriefReady — Adaption deep-analysis endpoint (Vercel serverless function)
// Place at /api/analyze.js in the repo Vercel deploys. The API key lives ONLY
// in Vercel env vars (ADAPTION_API_KEY) — never in frontend code or GitHub.
// Optional env: ADAPTION_MODEL (default below). Change model without code edits.

export const config = { maxDuration: 60 };

const ENDPOINT = "https://api.prod.adaptionlabs.ai/api/v1/responses";
const MODEL = process.env.ADAPTION_MODEL || "glm-5.3-flash";
const MAX_CHARS = 12000;
function isGibberish(t){const w=String(t||"").toLowerCase().replace(/[^a-z\s]/g," ").split(/\s+/).filter(x=>x.length>1);if(w.length<3)return true;const long=w.filter(x=>x.length>=3);const vowelRatio=long.length?long.filter(x=>/[aeiou]/.test(x)).length/long.length:1;const clusterRatio=w.filter(x=>/[^aeiou]{4,}/.test(x)).length/w.length;const avgLen=w.reduce((a,x)=>a+x.length,0)/w.length;const uniq=new Set(w).size/w.length;const known=new Set("the and for with need want website site page menu shop cafe gym jaldi chahiye hai aur please make".split(" "));const hits=w.filter(x=>known.has(x)).length;let score=0;if(vowelRatio<0.45)score+=2;else if(vowelRatio<0.65)score+=1;if(clusterRatio>0.35)score+=2;else if(clusterRatio>0.2)score+=1;if(avgLen>9)score+=1;if(uniq<0.45&&w.length>8)score+=1;if(hits===0)score+=1;return score>=3;}

// Multi-attach caps, mirrored in the frontend: 3 logo/product images
// combined, 4 reference screenshots, total data-URL payload capped.
const MAX_LOGO_PRODUCT = 3;
const MAX_REFERENCES = 4;
const MAX_IMAGES_PAYLOAD = 2_200_000;
const DATA_URL_RE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/;

// Normalise attachments: labelled `images` array [{role, name, dataUrl}]
// (roles logo|product|reference). Legacy single `image`/`logo` fields
// still work when no array is sent. Returns {images} or {error}.
function parseImages(body) {
  const raw = Array.isArray(body?.images) ? body.images : null;
  const list = [];
  if (raw && raw.length) {
    for (const item of raw) {
      const role = ["logo", "product", "reference"].includes(item?.role)
        ? item.role : null;
      const dataUrl = String(item?.dataUrl || item?.image || item?.url || "");
      if (!role || !DATA_URL_RE.test(dataUrl) || dataUrl.length > 600_000)
        return { error: "Invalid attached image (role or data URL)" };
      list.push({ role, dataUrl,
        name: String(item?.name || role + " image").slice(0, 80) });
    }
  } else {
    const legacy = String(body?.image || "");
    if (DATA_URL_RE.test(legacy) && legacy.length <= 4_000_000)
      list.push({ role: body?.imageRole === "product" ? "product" : "reference",
                  name: "attached image", dataUrl: legacy });
    const legacyLogo = String(body?.logo || "");
    if (DATA_URL_RE.test(legacyLogo) && legacyLogo.length <= 1_000_000)
      list.unshift({ role: "logo", name: "logo", dataUrl: legacyLogo });
  }
  const mine = list.filter((i) => i.role !== "reference").length;
  const refs = list.filter((i) => i.role === "reference").length;
  if (mine > MAX_LOGO_PRODUCT)
    return { error: `Too many logo/product images (max ${MAX_LOGO_PRODUCT})` };
  if (refs > MAX_REFERENCES)
    return { error: `Too many reference screenshots (max ${MAX_REFERENCES})` };
  const total = list.reduce((sum, i) => sum + i.dataUrl.length, 0);
  if (total > MAX_IMAGES_PAYLOAD)
    return { error: "Attached images too large together — remove one or shrink them" };
  return { images: list };
}

const INSTRUCTIONS = `You are BriefReady's extraction engine. A client pasted a vague website request.
Extract ONLY what the text actually states. Never invent facts, features, colours,
pages, prices, deadlines or business details. If it is not stated, it is unknown.

Rules:
- Understand English, Hindi and Hinglish (Roman Hindi), typos and slang.
- Negation matters: "menu but no online ordering" => ordering is REJECTED, not confirmed.
- Comparisons are not features: "like Swiggy but only our cafe menu" confirms a cafe
  menu; it does not confirm delivery, ordering or payments.
- Colours: list ONLY colours named in the text (or exact hex codes). Nothing else.
- Every confirmed item MUST carry "evidence": a short exact quote copied from the
  client's text. No quote = do not confirm it; put it in unknowns instead.
- Vague words (modern, ASAP, premium, best...) are unclear, never confirmed facts.
- Deadline: ONLY if an explicit date/day is quoted in the text. Urgency words (jaldi, ASAP, urgent, fast) mean urgency, NOT a date — never invent a calendar date from them; deadline stays null and becomes a must-ask.
- Vague-word clarification questions ONLY for visual/style terms (bold, modern, premium). Never ask what urgency/time words (jaldi, ASAP) "look like".
- Flag abusive words, vague words and likely typos separately.
- Unknowns: ask only what blocks building. Must-ask usually includes exact title,
  logo, purpose/main action, pages, deadline and budget when unstated.
- "suggestedLayout" is a design suggestion (labelled as such), based only on the
  confirmed type/features/style. It is not a client fact.
- "focusPoints": the client's stated main interest(s), e.g. product image as
  hero centre/background, menu first, booking prominent. Only when stated,
  with evidence quote copied EXACTLY from the text. Hinglish counts: "sabse
  main interest product ki image hai", "first section me badi central picture",
  "background image honi chahiye", "sabse pehle wahi dikhe" => focusPoint
  "Product image as hero" (hero-centre or hero-background). Never return []
  when the client says what should be seen first/biggest/central.
- "validPromptCriteria": judge the prompt itself: business/type, purpose,
  audience, pages/features, colours/style, deadline, budget, content/logo/title.
  Each: stated true/false + evidence quote or "".

Return ONLY valid JSON, no markdown fences, exactly this shape:
{
  "business": {"name": null, "type": null, "location": null, "evidence": ""},
  "purpose": {"primaryGoal": null, "actions": [], "evidence": ""},
  "audience": {"who": null, "evidence": ""},
  "pages": [{"name": "", "evidence": ""}],
  "features": [{"name": "", "status": "confirmed|rejected|unclear", "evidence": "", "confidence": 0.0}],
  "design": {"style": null, "colours": [{"name": "", "evidence": ""}], "evidence": ""},
  "deadline": {"value": null, "evidence": ""},
  "budget": {"value": null, "evidence": ""},
  "content": {"logoProvided": false, "exactTitleProvided": false, "photosProvided": false, "textProvided": false},
  "flags": {"vague": [], "abusive": [], "typos": [{"written": "", "likely": ""}]},
  "contradictions": [],
  "unknowns": [{"field": "", "priority": "must|should", "question": ""}],
  "focusPoints": [{"point": "", "placement": "hero-centre|hero-background|first-section|prominent-cta|other", "evidence": "", "confidence": 0.0}],
  "validPromptCriteria": [{"criterion": "", "stated": false, "evidence": ""}],
  "suggestedLayout": {"variant": "", "reason": ""}
}
Use null / [] / false when unstated. Keep evidence quotes short and exact.`;

function normalise(s) {
  return String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
}

// Rule validator: the model proposes, rules dispose. Any confirmed feature or
// colour whose evidence quote is not actually in the client's text is
// downgraded to "unclear" and reported — it can never reach the UI as fact.
function validate(brief, originalText) {
  const haystack = normalise(originalText);
  const warnings = [];
  const evidenceOk = (e) => e && haystack.includes(normalise(e));

  for (const f of brief.features || []) {
    if (f.status === "confirmed" && !evidenceOk(f.evidence)) {
      warnings.push(`Feature "${f.name}" downgraded: evidence not found in brief.`);
      f.status = "unclear";
      f.confidence = Math.min(f.confidence ?? 0.5, 0.4);
    }
    if (f.status === "rejected" && !evidenceOk(f.evidence)) {
      warnings.push(`Rejected feature "${f.name}" has no evidence quote; kept but flagged.`);
    }
  }
  brief.design = brief.design || { colours: [] };
  brief.design.colours = (brief.design.colours || []).filter((c) => {
    if (evidenceOk(c.evidence) || haystack.includes(normalise(c.name))) return true;
    warnings.push(`Colour "${c.name}" removed: not named in brief.`);
    return false;
  });
  if(brief.deadline?.value && !evidenceOk(brief.deadline.evidence)){warnings.push("Deadline removed: no quoted date in brief.");brief.deadline={value:null,evidence:""};}
  brief.focusPoints = (brief.focusPoints || []).filter((p) => {
    if (evidenceOk(p.evidence)) return true;
    warnings.push(`Focus point "${p.point}" removed: evidence not found in brief.`);
    return false;
  });
  for (const c of brief.validPromptCriteria || []) {
    if (c.stated && !evidenceOk(c.evidence)) c.stated = false;
  }
  // v70 deterministic focus fallback: live v69 said "No focus point
  // stated" for the hero-image sample (model evidence paraphrase was
  // filtered). If the client's own words clearly name a hero/first/
  // central image, inject it with an exact quote from their text.
  brief.focusPoints = brief.focusPoints || [];
  if (!brief.focusPoints.length) {
    const t = String(originalText || "");
    const pats = [
      /[^.।]*(?:sabse main interest|main interest|hero image|product image is the hero)[^.।]*/i,
      /[^.।]*(?:first section|hero|central picture|background image|badi central|sabse pehle)[^.।]*(?:image|picture|photo|dikhe|background)[^.।]*/i,
      /[^.।]*(?:image|picture|photo)[^.।]*(?:first section|hero|central|background|sabse pehle|badi)[^.।]*/i,
    ];
    for (const re of pats) {
      const m = t.match(re);
      if (m && m[0].trim().length >= 12) {
        const ev = m[0].trim().slice(0, 140);
        brief.focusPoints.push({
          point: "Product image as hero",
          placement: /background/i.test(ev) ? "hero-background" : "hero-centre",
          evidence: ev, confidence: 0.9,
        });
        break;
      }
    }
  }
  return warnings;
}

function parseJson(text) {
  let cleaned = String(text || "").trim()
    .replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = cleaned.indexOf("{");
  if (start === -1) throw new Error("Model did not return JSON");
  cleaned = cleaned.slice(start);
  const end = cleaned.lastIndexOf("}");
  if (end !== -1) {
    try { return JSON.parse(cleaned.slice(0, end + 1)); } catch { /* repair below */ }
  }
  // Repair truncated JSON: close open strings/brackets in stack order.
  let s = cleaned.replace(/,\s*$/, "");
  const stack = []; let inStr = false, esc = false;
  for (const ch of s) {
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") stack.pop();
  }
  if (inStr) s += '"';
  s = s.replace(/:\s*$/, ": null").replace(/,\s*$/, "");
  while (stack.length) s += stack.pop() === "{" ? "}" : "]";
  return JSON.parse(s);
}

function outputTextOf(data) {
  if (data?.output_text) return data.output_text;
  const parts = [];
  for (const item of data?.output || [])
    for (const c of item?.content || [])
      if (c?.type === "output_text" && c.text) parts.push(c.text);
  return parts.join("");
}


// v57 abuse guard: per-IP rate limit + daily cap + origin check (in-memory,
// resets on cold start — enough to stop scripted credit drain on a demo link).
const _hits=new Map(); let _day="",_dayCount=0;
function guard(req,res,limit=20,daily=5000){
  const origin=String(req.headers.origin||req.headers.referer||"");
  const host=String(req.headers.host||"");
  if(origin && host && !origin.includes(host) && !/localhost|127\.0\.0\.1/.test(origin))
    {res.status(403).json({error:"Cross-origin calls not allowed"});return false;}
  const ip=String(req.headers["x-forwarded-for"]||req.socket?.remoteAddress||"unknown").split(",")[0].trim();
  const now=Date.now(), today=new Date().toISOString().slice(0,10);
  if(today!==_day){_day=today;_dayCount=0;}
  const arr=(_hits.get(ip)||[]).filter(t=>now-t<60000); arr.push(now); _hits.set(ip,arr);
  if(arr.length>limit){res.status(429).json({error:"Too many requests — wait a minute"});return false;}
  if(++_dayCount>daily){res.status(429).json({error:"Daily demo limit reached — try tomorrow"});return false;}
  return true;
}

export default async function handler(req, res) {
  if(req.method==="POST" && !guard(req,res,20)) return;
  res.setHeader("Cache-Control", "no-store");
  const key = process.env.ADAPTION_API_KEY;
  // Health/key check first: frontend calls GET before every analysis.
  // Never returns the key itself, only whether it is configured.
  if (req.method === "GET") {
    return res.status(key ? 200 : 503).json({
      ok: Boolean(key),
      keyConfigured: Boolean(key),
      model: MODEL,
      error: key ? null : "ADAPTION_API_KEY not set on server",
    });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!key) return res.status(503).json({ ok: false, keyConfigured: false, error: "ADAPTION_API_KEY not set on server" });

  res.setHeader("Cache-Control", "no-store"); // every click = fresh API call, never cached
  const text = String(req.body?.text || "").trim();
  const runSeed = String(req.body?.runSeed || Math.random()).slice(0, 64);
  // Attached images, ALL of them, labelled by role: up to 3 logo/product
  // + up to 4 reference screenshots, sent so the model sees every one.
  const parsedImages = parseImages(req.body);
  if (parsedImages.error)
    return res.status(400).json({ error: parsedImages.error });
  const images = parsedImages.images;
  const countRole = (role) => images.filter((i) => i.role === role).length;
  if (text.length < 10) return res.status(400).json({ error: "Brief too short" });
  if (isGibberish(text)) return res.status(400).json({ error: "Please use a proper prompt / client message", code: "gibberish" });
  const briefText = text.length>MAX_CHARS ? text.slice(0,7000)+"\n[...middle trimmed for length...]\n"+text.slice(-4500) : text;

  const started = Date.now();
  // Overall time budget: Vercel kills the function at maxDuration (60s),
  // which used to cut a slow first model + fallback off mid-run (504
  // FUNCTION_INVOCATION_TIMEOUT). Stay inside 52s total so this handler
  // always answers itself — success, or a clean 502 the frontend retries
  // as a fresh invocation with a full budget.
  const deadline = started + 52000;
  const instructions = INSTRUCTIONS + `\nRun seed: ${runSeed}. Use it ONLY to vary suggestedLayout.variant/reason among fitting options so repeat runs preview a little differently. Facts, evidence, colours and rejected features must stay strictly grounded in the text.`;
  // Try configured model first; if the key cannot access it (400/403/404),
  // fall back to other hosted models. Minimal params only — no optional
  // fields that a model might reject.
  const models = ["deepseek-v4.1-flash-1017", MODEL, "qwen4-35b-a3b", "gemma-4-26b-a4b-it"];
  let data = null, brief = null, lastStatus = null, lastDetail = null, usedModel = MODEL;
  // Race all models in parallel; first valid JSON wins.
  const controllers = models.map(() => new AbortController());
  const attempt = async (model, i) => {
    const timer = setTimeout(() => controllers[i].abort(), 50000);
    try {
      const r = await fetch(ENDPOINT, {
        method: "POST", signal: controllers[i].signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key.trim()}` },
        body: JSON.stringify({
          model,
          instructions: images.length
            ? instructions + `\n${images.length} labelled image(s) are attached: ` +
              `${countRole("logo")} logo, ${countRole("product")} product, ` +
              `${countRole("reference")} reference screenshot(s). ` +
              `Logo image(s) = the client's actual logo: set content.logoProvided true. ` +
              `Product image(s) = the client's own product photos: set content.photosProvided true, treat as focus points, describe only what is visible. ` +
              `Reference screenshot(s) = other sites for inspiration only: read their section structure/style language, never copy their text, brands, offers or assets, and do NOT set photosProvided for them. ` +
              `Ground image observations in what you actually see; label them as from the attached image with its role.`
            : instructions,
          input: images.length
            ? [{ role: "user", content: [
                { type: "input_text", text: briefText },
                ...images.flatMap((im, idx) => [
                  { type: "input_text",
                    text: `Attached image ${idx + 1} of ${images.length} — role: ${im.role} (“${im.name}”)` +
                      (im.role === "logo" ? ": the client's actual logo."
                       : im.role === "product" ? ": the client's product image."
                       : ": reference site screenshot, inspiration only.") },
                  { type: "input_image", image_url: im.dataUrl },
                ]),
              ] }]
            : briefText,
          temperature: 0.2, max_output_tokens: 1800, store: false,
        }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error(body?.error?.message || `HTTP ${r.status}`); e.status = r.status; throw e; }
      return { brief: parseJson(outputTextOf(body)), data: body, model };
    } finally { clearTimeout(timer); }
  };
  try {
    try {
      const winner = await Promise.any(models.map(attempt));
      controllers.forEach((c) => c.abort());
      brief = winner.brief; data = winner.data; usedModel = winner.model;
    } catch (err) {
      lastStatus = 502;
      lastDetail = (err?.errors || []).map((e) => String(e?.message || e)).join(" | ").slice(0, 400);
    }
    if (!data) {
      return res.status(502).json({
        error: "Adaption request failed",
        status: lastStatus,
        detail: lastDetail,
        hint: lastStatus === 401 ? "API key rejected — check the key value in Vercel env vars (no quotes/spaces) and that it was created in Adaption Settings > API keys."
          : lastStatus === 402 ? "Adaption credits/billing issue on the account."
          : "See detail; check Vercel function logs for /api/analyze.",
      });
    }
    const warnings = validate(brief, text);
    const usage = data.usage || {};
    return res.status(200).json({
      brief,
      validationWarnings: warnings,
      meta: {
        model: data.model || usedModel,
        latencyMs: Date.now() - started,
        inputTokens: usage.input_tokens ?? null,
        outputTokens: usage.output_tokens ?? null,
        // Adaption reports cost in USD; DEVU's balance is 1 credit = $1,
        // so costUsd is also the exact credits spent on this one analysis.
        costUsd: usage.cost ?? null,
        creditsSpent: usage.cost ?? null,
        imageSentToModel: images.length > 0,
        imagesSentToModel: images.length,
        imageRoles: { logo: countRole("logo"), product: countRole("product"),
                      reference: countRole("reference") },
      },
    });
  } catch (err) {
    const timedOut = err?.name === "AbortError";
    return res.status(502).json({
      error: timedOut ? "Analysis timed out" : "Analysis failed",
      detail: String(err?.message || err).slice(0, 300),
    });
  }
}
