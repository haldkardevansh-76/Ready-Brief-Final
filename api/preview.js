
function isGibberish(t){const w=String(t||"").toLowerCase().replace(/[^a-z\s]/g," ").split(/\s+/).filter(x=>x.length>1);if(w.length<3)return true;const long=w.filter(x=>x.length>=3);const vowelRatio=long.length?long.filter(x=>/[aeiou]/.test(x)).length/long.length:1;const clusterRatio=w.filter(x=>/[^aeiou]{4,}/.test(x)).length/w.length;const avgLen=w.reduce((a,x)=>a+x.length,0)/w.length;const uniq=new Set(w).size/w.length;const known=new Set("the and for with need want website site page menu shop cafe gym jaldi chahiye hai aur please make".split(" "));const hits=w.filter(x=>known.has(x)).length;let score=0;if(vowelRatio<0.45)score+=2;else if(vowelRatio<0.65)score+=1;if(clusterRatio>0.35)score+=2;else if(clusterRatio>0.2)score+=1;if(avgLen>9)score+=1;if(uniq<0.45&&w.length>8)score+=1;if(hits===0)score+=1;return score>=3;}
// BriefReady — AI-generated preview endpoint.
// The model designs a fresh preview page every run from the debriefed brief.
// Returns standalone HTML (no scripts); the frontend opens it in a new
// tab via a Blob URL after stripping scripts/handlers + injecting CSP.
//
// ALL attachments are used together as a labelled `images` array
// (up to 3 logo/product + 4 reference screenshots; legacy `logo`/
// `image` still accepted): the FIRST logo is embedded as the actual
// logo in the header, product images replace hero/gallery placeholders
// (PRODUCTn_DATA_URL), and reference screenshots have their section/
// block structure recreated with blank image boxes. Every
// colour named in the brief (brief.namedColours) must visibly appear —
// checked server-side, with a colour bar injected if the model dropped
// one (e.g. yellow). No invented offers, ever.
export const config = { maxDuration: 60 };

const ENDPOINT = "https://api.prod.adaptionlabs.ai/api/v1/responses";
const MODEL = process.env.ADAPTION_MODEL || "glm-5.3-flash";

// Preview architectures (v55): previews kept repeating the same rolling
// strap + plain white nav bar + uniform product-box grid. The frontend
// rotates an architecture id every debrief/redesign (seed hash picks one
// when none is sent); each direction fixes nav style, hero and product
// presentation together. A marquee/strap and a product grid are allowed
// ONLY when the brief or a reference actually asks for them.
const ARCHITECTURES = {
  "editorial": {
    name: "Editorial masthead + list rows",
    direction: "Newspaper/magazine masthead: brand centred in a serif face between thin rules, nav as a single centred row of small caps links under the masthead (no white bar box). Hero = large serif headline + standfirst + one wide image/placeholder band. Products/items = numbered editorial list rows (01, 02, 03…) with hairline dividers, name left, detail/price right — NOT boxes.",
  },
  "dark-immersive": {
    name: "Dark full-bleed + bands",
    direction: "Dark design: transparent nav overlaid on a full-bleed dark hero (brand + links in light text, no white bar). Hero fills the viewport width with oversized type. Products/items = alternating full-width bands (image side swaps each row), each band a different tint — NOT a card grid.",
  },
  "side-rail": {
    name: "Side-rail nav + stacked sections",
    direction: "Fixed left sidebar rail (brand at top, nav links stacked vertically, contact/CTA at the bottom of the rail); main content column offset to the right of the rail. Hero = compact intro block, not full-screen. Products/items = stacked wide rows inside the content column with thumbnail left, text right.",
  },
  "poster": {
    name: "Poster type + index list",
    direction: "Brutalist poster: slim accent-coloured top strip with brand left and one CTA right (not a white nav), then a huge multi-line headline filling the width, thick borders and hard shadows. Products/items = index/table list with bold row numbers, uppercase names and ruled lines — NOT rounded boxes.",
  },
  "boutique": {
    name: "Floating pill nav + alternating rows",
    direction: "Floating pill nav: a centred rounded-full bar with soft shadow floating over an airy centred hero (brand inside the pill). Generous whitespace, refined serif/sans pairing. Products/items = large alternating editorial rows (image left/text right, then swapped), one per row — NOT a grid.",
  },
  "catalogue": {
    name: "Coloured header + dense list",
    direction: "Catalogue: solid brand-colour header band (brand + search/CTA inside the band, category links in a second darker strip under it — no white nav). Compact hero strip, then dense product list rows: small square thumbnail, name + one-line detail, price/action at the right edge, tight dividers.",
  },
  "split": {
    name: "Split hero + zigzag",
    direction: "Split-screen hero: left half solid colour with headline + CTA, right half image/placeholder; minimal nav links overlaid top-right only (no full nav bar). Products/items = zigzag sections alternating colour panels and image panels down the page.",
  },
  "bottom-nav": {
    name: "Bottom nav + horizontal rail",
    direction: "App-like: slim top brand row (brand left, one action right), sticky bottom navigation bar with 4-5 labelled items. Hero = bold headline block with a large rounded image card. Products/items = horizontal scroll-snap rail of tall cards (overflow-x:auto) — a rail, not a wrapped grid.",
  },
};
const ARCHITECTURE_IDS = Object.keys(ARCHITECTURES);

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function pickArchitecture(brief, runSeed) {
  const wanted = String(brief?.architecture?.id || brief?.architectureId || "");
  const id = ARCHITECTURES[wanted]
    ? wanted
    : ARCHITECTURE_IDS[hashSeed(String(runSeed)) % ARCHITECTURE_IDS.length];
  return { id, ...ARCHITECTURES[id] };
}

function outputTextOf(data) {
  if (data?.output_text) return data.output_text;
  const parts = [];
  for (const item of data?.output || [])
    for (const c of item?.content || [])
      if (c?.type === "output_text" && c.text) parts.push(c.text);
  return parts.join("");
}

// Some models return entity-encoded markup (&lt;div&gt; instead of
// <div>) — that was the blank-preview bug. Decode before anything else,
// but only when encoded tags are present, so a normal document whose
// copy legitimately contains &amp; / &quot; is never mangled. Repeat
// for double-encoded (&amp;lt;) output; numeric entities included.
function decodeEntities(s) {
  if (!/&(?:amp;)*lt;|&(?:amp;)*#0*60;|&(?:amp;)*#x0*3c;/i.test(s)) return s;
  let out = s;
  for (let i = 0; i < 3; i++) {
    const next = out
      .replace(/&lt;|&#0*60;|&#x0*3c;/gi, "<")
      .replace(/&gt;|&#0*62;|&#x0*3e;/gi, ">")
      .replace(/&quot;|&#0*34;|&#x0*22;/gi, '"')
      .replace(/&#0*39;|&#x0*27;|&apos;/gi, "'")
      .replace(/&amp;/gi, "&");
    if (next === out) break;
    out = next;
  }
  return out;
}

function sanitise(html) {
  let s = decodeEntities(String(html || ""))
    .replace(/^```(?:html)?\s*/i, "").replace(/\s*```$/, "").trim();
  const start = s.search(/<!doctype html|<html[\s>]/i);
  if (start > 0) s = s.slice(start);
  // No scripts, no event handlers, no external resources, no forms/iframes.
  s = s.replace(/<script[\s\S]*?<\/script>/gi, "")
       .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
       .replace(/<form[\s\S]*?<\/form>/gi, "")
       .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
       .replace(/<link[^>]*>/gi, "")
       .replace(/<img[^>]*src\s*=\s*["']https?:[^"']*["'][^>]*>/gi, "")
       .replace(/url\(\s*['"]?https?:[^)]*\)/gi, "none")
       .replace(/@import[^;]+;/gi, "");
  return s.slice(0, 60000);
}

const DATA_URL_RE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/;
function validDataUrl(v, maxLen) {
  const s = String(v || "");
  return DATA_URL_RE.test(s) && s.length <= maxLen ? s : null;
}

// Named colours from the frontend payload: [{name, hex}] — sanitised.
function namedColoursOf(brief) {
  const list = Array.isArray(brief?.namedColours) ? brief.namedColours : [];
  const out = [];
  for (const c of list.slice(0, 10)) {
    const name = String(c?.name || "").toLowerCase().replace(/[^a-z #]/g, "").trim();
    let hex = String(c?.hex || "").toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(hex)) hex = "#" + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
    if (name && /^#[0-9a-f]{6}$/.test(hex) && !out.some((o) => o.name === name))
      out.push({ name, hex });
  }
  return out;
}

function hexToHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return { h, s, l };
}

const NEUTRAL = new Set(["white", "black", "gray", "grey", "silver", "charcoal",
  "cream", "ivory", "beige"]);

// Which named colours are truly absent from the design? Loose check:
// exact hex, CSS colour word, or any hex in the same hue family
// (a model's #ffeb00 counts as yellow; a blue-pink gradient does not).
function missingColours(html, named) {
  if (!named.length) return [];
  const clean = html.replace(/data:image\/[a-z]+;base64,[A-Za-z0-9+/=]+/g, " ");
  const lower = clean.toLowerCase();
  const hexes = [...lower.matchAll(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/g)].map((m) => {
    let hx = m[0];
    if (hx.length === 4) hx = "#" + hx[1] + hx[1] + hx[2] + hx[2] + hx[3] + hx[3];
    return hx;
  });
  const hsls = hexes.map(hexToHsl);
  return named.filter((c) => {
    if (lower.includes(c.hex)) return false;
    if (new RegExp(`\\b${c.name.replace(" ", "\\s+")}\\b`).test(lower)) return false;
    const target = hexToHsl(c.hex);
    const present = hsls.some((x) => {
      if (NEUTRAL.has(c.name))
        return x.s <= 0.45 && Math.abs(x.l - target.l) <= 0.28;
      if (x.s < 0.22 || x.l < 0.12 || x.l > 0.93) return false;
      const dh = Math.min(Math.abs(x.h - target.h), 360 - Math.abs(x.h - target.h));
      return dh <= 28;
    });
    return !present;
  });
}

// Guarantee the actual images are in the design: swap the
// LOGO_DATA_URL / LOGOn_DATA_URL / PRODUCTn_DATA_URL placeholders;
// if the model forgot the first logo, inject it at the top of the
// header/nav/body; if it forgot product images, inject a gallery
// strip of them before the footer. A dashed [logo:?] box never
// survives when a real logo was attached, and attached products
// never stay blank placeholders.
function embedImages(html, logos, products) {
  let out = html;
  logos.forEach((logo, idx) => {
    out = out.replaceAll(idx === 0 ? "LOGO_DATA_URL" : `LOGO${idx + 1}_DATA_URL`, logo);
    if (idx === 0) out = out.replaceAll("LOGO1_DATA_URL", logo);
  });
  products.forEach((prod, idx) => {
    out = out.replaceAll(`PRODUCT${idx + 1}_DATA_URL`, prod);
  });
  out = out.replace(/\[logo:\?\]/gi, logos.length ? "" : "[logo:?]");
  // Any placeholder the model invented beyond the attached count goes.
  out = out.replace(/(?:LOGO|PRODUCT)\d*_DATA_URL/g, "");
  if (logos.length && !out.includes(logos[0])) {
    const img = `<div style="padding:14px 20px 4px"><img src="${logos[0]}" alt="logo" style="height:46px;width:auto;max-width:180px;object-fit:contain;display:block"></div>`;
    if (/<header[\s>]/i.test(out)) out = out.replace(/(<header[^>]*>)/i, `$1${img}`);
    else if (/<nav[\s>]/i.test(out)) out = out.replace(/(<nav[^>]*>)/i, `$1${img}`);
    else out = out.replace(/(<body[^>]*>)/i, `$1${img}`);
  }
  const missingProducts = products.filter((prod) => !out.includes(prod));
  if (missingProducts.length) {
    const strip = `<section style="padding:28px 20px"><div style="display:flex;flex-wrap:wrap;gap:14px">` +
      missingProducts.map((prod, idx) =>
        `<img src="${prod}" alt="product image ${idx + 1}" style="flex:1 1 180px;max-width:320px;height:220px;object-fit:cover;border-radius:14px;display:block">`
      ).join("") + `</div></section>`;
    if (/<footer[\s>]/i.test(out)) out = out.replace(/(<footer[^>]*>)/i, `${strip}$1`);
    else out = out.replace(/(<\/body>)/i, `${strip}$1`);
  }
  return out;
}

// Guarantee every named colour visibly appears: if the model dropped
// one (the missing-yellow bug), a slim colour bar in the dropped
// colours goes across the very top of the page.
function ensureColours(html, named) {
  const missing = missingColours(html, named);
  if (!missing.length) return { html, injected: [] };
  const bar = `<div aria-hidden="true" style="display:flex;height:10px">` +
    missing.map((c) => `<span style="flex:1;background:${c.hex}"></span>`).join("") +
    `</div>`;
  const out = /<body[\s>]/i.test(html)
    ? html.replace(/(<body[^>]*>)/i, `$1${bar}`) : bar + html;
  return { html: out, injected: missing.map((c) => c.name) };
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



// v70/v71 SVG quality score: live v69 previews had faint outline-only
// SVGs; v70 hard-rejected weak art and live v70 then failed preview
// entirely when every model was weak. v71: bold art (>=2 SVGs, >=8
// shapes, solid fills, full-bleed bg) wins immediately; weak art is
// held as best-available fallback during a short grace window for a
// bolder model, then returned — weak art NEVER fails the preview.
function svgQuality(html){
  const svgs=[...String(html).matchAll(/<svg[\s\S]*?<\/svg>/gi)].map(m=>m[0]);
  const report=svgs.map(svg=>{
    const shapes=(svg.match(/<(path|rect|circle|ellipse|polygon|polyline|line)\b/gi)||[]).length;
    const fills=[...svg.matchAll(/fill\s*=\s*"([^"]+)"/gi)].map(m=>m[1].toLowerCase());
    const solid=fills.filter(f=>f!=="none"&&!/transparent/.test(f)).length;
    const opacities=[...svg.matchAll(/(?:fill-)?opacity\s*=\s*"([0-9.]+)"/gi)].map(m=>parseFloat(m[1]));
    const faint=opacities.filter(o=>o<0.5).length;
    const hasBg=/<rect[^>]*width\s*=\s*"(?:100%|800|1000)"/i.test(svg)||/<rect[^>]*x\s*=\s*"0"[^>]*y\s*=\s*"0"/i.test(svg);
    return {shapes,solid,faint,hasBg,ok:shapes>=8&&solid>=5&&faint<=Math.max(2,shapes/4)&&hasBg};
  });
  return {count:svgs.length, good:report.filter(r=>r.ok).length, report};
}
// v70 deterministic all-instances text edit: "change ADD TO CART to
// ORDER NOW" must change EVERY matching button, not just the first
// (live v69 changed 1 of 2). Parse A->B rename instructions and apply
// replaceAll on visible text after the model edit, unless the user
// scoped it to one instance (first/only/hero/top...).
function parseRename(instruction){
  const t=String(instruction||"").trim();
  if(/\b(first|only|second|third|last|hero|top|main|single|one)\b/i.test(t)
     && !/\ball\b/i.test(t)) return null;
  let m=t.match(/["“'](.+?)["”']\s*(?:->|→|to)\s*["“'](.+?)["”']/)
      || t.match(/(?:change|replace|rename)\s+(?:the\s+)?(.+)\s+(?:button|label)\s+(?:text\s+)?(?:to|into|as)\s+(.+?)\.?$/i)
      || t.match(/(?:change|replace|rename|make)\s+(?:the\s+)?["“']?(.+?)["”']?\s+(?:text\s+)?(?:to|into|as)\s+["“']?(.+?)["”']?\.?$/i);
  if(!m) return null;
  let from=m[1].trim().replace(/\s+(button|text|label)$/i,"").trim();
  let to=m[2].trim().replace(/\s+(button|text|label)$/i,"").trim();
  if(from.length<2||to.length<1||from.length>60||to.length>60) return null;
  if(/^(the|a|an|it|this|that)$/i.test(from)) return null;
  return {from,to};
}
function applyRenameAll(html, rename){
  if(!rename) return {html, replaced:0};
  const esc=rename.from.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const re=new RegExp(esc,"gi");
  let replaced=0;
  // Visible text only: skip <style> blocks and tag interiors.
  const out=String(html).split(/(<style[\s\S]*?<\/style>|<[^>]+>)/gi).map(part=>{
    if(part.startsWith("<")) return part;
    return part.replace(re,()=>{replaced++;return rename.to;});
  }).join("");
  return {html:out, replaced};
}

// ---- v69 single-element edit mode -------------------------------------
// Same preview, ONE element changed. Embedded data: images are swapped
// for tokens before the model sees the document (they would blow the
// context) and restored after; a result that drops a token, loses the
// body, or diffs too far from the original (a redesign in disguise)
// is rejected so another model in the race can win — or the edit
// fails honestly and the user's preview stays untouched.
function extractDataImages(html){
  const images=[];
  const out=String(html).replace(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g,(m)=>{
    const token=`__BRIEFREADY_IMG_${images.length}__`;
    images.push(m); return token;
  });
  return {html:out, images};
}
function restoreDataImages(html, images){
  let out=String(html);
  images.forEach((img,i)=>{ out=out.split(`__BRIEFREADY_IMG_${i}__`).join(img); });
  return out;
}
function diffTokens(html){
  return String(html).toLowerCase()
    .replace(/__briefready_img_\d+__/g," img ")
    .match(/<[^>]+>|[a-z0-9₹%]+/g) || [];
}
function multisetDice(a,b){
  if(!a.length && !b.length) return 1;
  const counts=new Map();
  a.forEach(t=>counts.set(t,(counts.get(t)||0)+1));
  let common=0;
  b.forEach(t=>{ const c=counts.get(t)||0; if(c>0){common++; counts.set(t,c-1);} });
  return (2*common)/(a.length+b.length);
}
function editDiffStats(before, after){
  const sim=multisetDice(diffTokens(before), diffTokens(after));
  const tagsBefore=String(before).toLowerCase().match(/<\/?[a-z][a-z0-9-]*/g)||[];
  const tagsAfter=String(after).toLowerCase().match(/<\/?[a-z][a-z0-9-]*/g)||[];
  const tagSim=multisetDice(tagsBefore, tagsAfter);
  const lenRatio=after.length/Math.max(1,before.length);
  return {similarity:sim, tagSimilarity:tagSim, lenRatio};
}
async function handlePreviewEdit(req,res,key){
  const instruction=String(req.body?.editInstruction||"").trim().slice(0,500);
  if(instruction.length<3)
    return res.status(400).json({error:"Describe the one change first — e.g. “make the hero heading gold”."});
  if(isGibberish(instruction))
    return res.status(400).json({error:"That edit instruction looks like gibberish — describe one element change in plain words.",code:"gibberish"});
  const rawCurrent=String(req.body?.currentHtml||"");
  if(rawCurrent.length>120000)
    return res.status(400).json({error:"Preview is too large to edit — press Redesign for a fresh, smaller design."});
  const current=sanitise(rawCurrent);
  if(!/<body[\s>]/i.test(current) || current.length<400)
    return res.status(400).json({error:"No valid preview to edit — debrief first and wait for Preview is ready."});
  const {html:tokenised, images}=extractDataImages(current);
  if(tokenised.length>40000)
    return res.status(400).json({error:"Preview is too large to edit — press Redesign for a fresh, smaller design."});
  const briefText=String(req.body?.brief?.originalBrief||"").slice(0,1000);
  const instructions=`You are BriefReady's preview editor. The user has an AI-designed preview page (full HTML below) and wants ONE specific element changed. Return the SAME document with ONLY that change applied.

EDIT REQUEST (apply exactly this, nothing else): ${instruction}
${briefText?`Original client brief (context only): ${briefText}\n`:""}
HARD RULES:
- Same design: identical layout, sections, order, colours, fonts, spacing, class names and copy everywhere EXCEPT the one element the request names.
- Do NOT redesign, restyle, reorder, add or remove sections, or "improve" anything unasked. A different-looking page is a failure.
- If the request names a colour/text/size/position, change only that property of that element (inline style or its existing CSS rule).
- If the request renames/changes text or a repeated element (e.g. every "ADD TO CART" button), apply it to EVERY matching instance in the document, unless the request scopes it to one (first/only/hero/top). Changing only the first of several identical buttons is a failure.
- If the named element is ambiguous and not repeated, pick the single closest matching element and change only it.
- Keep every __BRIEFREADY_IMG_n__ token exactly where it is (they are the client's real logo/product images).
- Keep the dashed "Preview from confirmed details only" strip and all to-be-confirmed placeholders unless the request explicitly targets them.
- No JavaScript, no external resources. Return ONLY the complete HTML document, no markdown fences, no explanation.`;
  const input="Current preview HTML:\n"+tokenised;
  const models=["gemma-4-26b-a4b-it","deepseek-v4.1-flash-1017",MODEL,"qwen4-35b-a3b"];
  const controllers=models.map(()=>new AbortController());
  const maxTokens=Math.min(8000, Math.max(3000, Math.ceil(tokenised.length/2.6)));
  const attempt=async(model,i)=>{
    const timer=setTimeout(()=>controllers[i].abort(),50000);
    try{
      const r=await fetch(ENDPOINT,{method:"POST",signal:controllers[i].signal,
        headers:{"Content-Type":"application/json",Authorization:`Bearer ${key.trim()}`},
        body:JSON.stringify({model,instructions,input,temperature:0.2,max_output_tokens:maxTokens,store:false})});
      const body=await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(body?.error?.message||`HTTP ${r.status}`);
      let html=sanitise(outputTextOf(body));
      const visible=html.replace(/<style[\s\S]*?<\/style>/gi," ")
        .replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
      if(!/<body[\s>]/i.test(html)||visible.length<=50||html.length<400)
        throw new Error(`${model}: invalid edited preview`);
      for(let n=0;n<images.length;n++)
        if(!html.includes(`__BRIEFREADY_IMG_${n}__`))
          throw new Error(`${model}: dropped an attached image`);
      const stats=editDiffStats(tokenised, html);
      if(stats.similarity<0.72||stats.tagSimilarity<0.75||stats.lenRatio<0.6||stats.lenRatio>1.6)
        throw new Error(`${model}: changed too much (${Math.round(stats.similarity*100)}% same) — rejected, preview unchanged`);
      const rename=parseRename(instruction);
      const renamed=applyRenameAll(html, rename);
      html=restoreDataImages(renamed.html, images);
      const usage=body.usage||{};
      return {html, meta:{mode:"edit", editInstruction:instruction,
        model:body.model||model,
        diffSimilarity:Math.round(stats.similarity*1000)/1000,
        tagSimilarity:Math.round(stats.tagSimilarity*1000)/1000,
        renamedInstances:renamed.replaced,
        costUsd:usage.cost??null, creditsSpent:usage.cost??null}};
    }finally{clearTimeout(timer);}
  };
  try{
    const winner=await Promise.any(models.map(attempt));
    controllers.forEach(c=>c.abort());
    return res.status(200).json(winner);
  }catch(err){
    const detail=(err?.errors||[]).map(e=>String(e?.message||e)).join(" | ").slice(0,400);
    return res.status(502).json({error:"AI preview edit failed — your preview is unchanged",detail});
  }
}

export default async function handler(req, res) {
  if(req.method==="POST" && !guard(req,res,20)) return;
  res.setHeader("Cache-Control", "no-store");
  const key = process.env.ADAPTION_API_KEY;
  if (req.method === "GET") {
    return res.status(key ? 200 : 503).json({ ok: Boolean(key), keyConfigured: Boolean(key), model: MODEL });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!key) return res.status(503).json({ ok: false, keyConfigured: false, error: "ADAPTION_API_KEY not set on server" });

  if (req.body?.mode === "edit") return handlePreviewEdit(req, res, key);
  const brief = req.body?.brief || {};
  const _bt=String(brief.originalBrief||brief.originalText||brief.text||brief.prompt||""); if(_bt && isGibberish(_bt)) return res.status(400).json({error:"Please use a proper prompt / client message",code:"gibberish"});
  const runSeed = String(req.body?.runSeed || Math.random()).slice(0, 64);
  // ALL attachments, together, labelled by role (logo|product|reference):
  // up to 3 logo/product + 4 reference screenshots. The labelled array
  // wins; legacy `image`/`logo` fields are only a fallback so nothing
  // is ever double-sent or dropped.
  const images = [];
  if (Array.isArray(req.body?.images) && req.body.images.length) {
    for (const item of req.body.images) {
      const role = ["logo", "product", "reference"].includes(item?.role)
        ? item.role : null;
      const dataUrl = validDataUrl(item?.dataUrl || item?.image || item?.url, 600_000);
      if (!role || !dataUrl)
        return res.status(400).json({ error: "Invalid attached image (role or data URL)" });
      images.push({ role, dataUrl,
        name: String(item?.name || role + " image").slice(0, 80) });
    }
  } else {
    const legacyImage = validDataUrl(req.body?.image, 4_000_000);
    const legacyLogo = validDataUrl(req.body?.logo, 1_000_000);
    const legacyRole = String(req.body?.imageRole || brief.imageRole || "reference");
    if (legacyLogo) images.push({ role: "logo", name: "logo", dataUrl: legacyLogo });
    if (legacyImage)
      images.push({ role: legacyRole === "product" ? "product" : "reference",
                    name: "attached image", dataUrl: legacyImage });
  }
  const logos = images.filter((i) => i.role === "logo").map((i) => i.dataUrl);
  const products = images.filter((i) => i.role === "product").map((i) => i.dataUrl);
  const references = images.filter((i) => i.role === "reference");
  if (logos.length + products.length > 3)
    return res.status(400).json({ error: "Too many logo/product images (max 3)" });
  if (references.length > 4)
    return res.status(400).json({ error: "Too many reference screenshots (max 4)" });
  if (images.reduce((sum, i) => sum + i.dataUrl.length, 0) > 2_200_000)
    return res.status(400).json({ error: "Attached images too large together — remove one or shrink them" });
  const logo = logos[0] || null;
  const named = namedColoursOf(brief);
  const colourList = named.map((c) => `${c.name} (${c.hex})`).join(", ");
  const architecture = pickArchitecture(brief, runSeed);
  // A rolling strap / product grid only when actually asked for — in the
  // brief text, the frontend's marqueeAsked flag, reference tags, or a
  // fetched reference pattern. Otherwise both are banned defaults.
  const briefText = JSON.stringify(brief).toLowerCase();
  const marqueeAsked = brief?.marqueeAsked === true ||
    /marquee|rolling text|scrolling text|ticker/.test(
      String(brief?.originalBrief || "").toLowerCase()) ||
    /"rolling-text"/.test(briefText);
  // v68 AI-images: Adaption hosted models output TEXT only (image is an
  // input modality; no image-generation model/endpoint exists — verified
  // docs.adaptionlabs.ai/inference-stacks/models 2026-12-25). So when the
  // brief asks for AI-generated images, the Adaption preview model itself
  // draws the imagery as rich inline SVG illustration. Adaption-only, no
  // external image service, no extra credits beyond the preview call.
  const aiImagesAsked = /ai[- ]generated|generate[^.]{0,40}(image|photo|picture)|ai (images?|photos?|pictures?|art)|images? (yourself|for the|of people)|people(s)? (as )?background|background image/.test(
    String(brief?.originalBrief || "").toLowerCase());
  const gridAsked = references.length > 0 ||
    /\bgrid\b|category blocks|product blocks/.test(
      String(brief?.originalBrief || "").toLowerCase());

  const instructions = `You are BriefReady's preview designer. Design ONE fresh website preview page as a single self-contained HTML document with inline <style> only. NO JavaScript, NO external fonts/images/links. Subtle CSS animation is allowed.

ARCHITECTURE THIS RUN (mandatory — this is what makes this run structurally different): ${architecture.name}. ${architecture.direction}
BANNED DEFAULTS (previews kept repeating these — a design using them fails):
- ${marqueeAsked
  ? "A rolling strap/marquee is allowed ONLY because the brief/reference asked for it; keep it to one strip."
  : "NO rolling strap, marquee, ticker or scrolling-text bar anywhere — the brief never asked for one."}
- NO plain white top nav bar (white strip, logo left, links right) unless the architecture above explicitly describes a light masthead/pill — the nav must match the architecture.
- ${gridAsked
  ? "A product/category block grid is allowed for the reference/brief-asked section only; every other section follows the architecture's presentation."
  : "NO uniform grid of identical product boxes/cards — present products/items exactly as the architecture says (list rows, bands, rail, zigzag…)."}
- Never combine strap + white nav + product grid together.

Grounding rules (strict):
- Use ONLY facts from the brief JSON. Unknown title = "[Title?]". Never invent business name, prices (use "₹ ?"), products, menu items, hours, phone, claims, discounts or offers (no "70% OFF", "free shipping" unless the brief says so — use dashed placeholders like "offer to be confirmed" instead, including inside a marquee).
${named.length
  ? `- COLOURS — EVERY named colour must visibly appear: ${colourList}. Give EACH one a real visible role (nav band/rail, hero, section bands, list-row accents/borders, buttons, footer) — not just a hairline. Before finishing, check them off one by one: ${named.map((c) => c.name).join(" ✓, ")} ✓. A design missing any of them (e.g. no yellow) is a failure. Use only these colours and their tints/shades, plus neutral white/grey/black for text and surfaces.`
  : `- Colours: none named in the brief — neutral grey/white with a dashed "colours to be confirmed" note.`}
- Rejected features must NOT appear. Unclear features appear only as dashed "to be confirmed" placeholders.
- If the brief says images blank/later, use dotted blank placeholder areas labelled "image to come" — a full grid of empty blocks is exactly right, do not skip the blocks.
${aiImagesAsked
  ? `- AI IMAGES ASKED: the client explicitly wants AI-generated images. You cannot emit photos, so DRAW the imagery yourself as BOLD inline SVG illustration (this is the AI-generated image). HARD REQUIREMENTS — faint outline art FAILS: (1) hero = a full-bleed scene filling its whole area: solid background <rect x="0" y="0" width="800" height="500"> with a rich gradient, large glowing shapes, and if people were asked, big elegant human silhouettes in motion (solid dark shapes, heads/torsos/limbs readable at a glance); (2) one product illustration per product/item, RECOGNIZABLE instantly (a sneaker = chunky sole band, toe box, heel counter, tongue, 4+ lace lines, side accent stripe, ground shadow ellipse — drawn large, subject filling 70-85% of the viewBox, never a tiny icon floating in empty space), each a different colourway; (3) every SVG: viewBox="0 0 800 500", preserveAspectRatio="xMidYMid slice", style="width:100%;height:100%;display:block", AT LEAST 12 drawing shapes (path/rect/circle/ellipse/polygon), SOLID fills (fill-opacity 0.85-1; opacity below 0.5 only for 1-2 glow layers), strokes stroke-width>=4 where used, container min-height 320px hero / 220px product so art fills the area. NO outline-only line art, NO pale grey shapes on white, NO "[AI generated image to come]" text, NO empty dotted boxes where an AI image was asked. Under the hero add a tiny caption: "AI-generated illustration by Adaption — illustrative, final photos to be confirmed". Invented product names/prices still banned unless brief asked you to generate data; prices stay "₹ ?" unless brief gave them.`
  : ``}
${logos.length
  ? `- LOGO ATTACHED (${logos.length}): the client's actual logo image(s) are attached (labelled below). You MUST put <img src="LOGO_DATA_URL" alt="logo" style="height:44px;width:auto;max-width:170px;object-fit:contain"> in the header/nav (exact placeholder text LOGO_DATA_URL — the server swaps in the FIRST real logo).${logos.length > 1 ? " Further logos are alternates: LOGO2_DATA_URL / LOGO3_DATA_URL, footer/about only." : ""} Never draw a dashed "[logo:?]" box when a logo is attached.`
  : `- No logo attached: unknown logo = a dashed box "[logo:?]".`}
${products.length
  ? `- PRODUCT IMAGES ATTACHED (${products.length}): the client's actual product image(s) are attached (labelled below). You MUST place every one with <img src="PRODUCT1_DATA_URL" alt="product">, PRODUCT2_DATA_URL, PRODUCT3_DATA_URL as applicable (exact placeholders — the server swaps in the real images): first product as the hero/central picture, the rest in the gallery/product cards, sized with object-fit:cover. Attached products replace blank placeholders even if the brief said other images come later; blocks without an attached product stay blank dotted boxes. Design around the actual products shown.`
  : `- No product images attached.`}
${references.length
  ? `- REFERENCE SCREENSHOTS ATTACHED (${references.length}): recreate their section STRUCTURE in the preview as combined inspiration — e.g. if they show a grid of category/product blocks, build that grid: each block = blank dotted image box on top (or an attached product image), category label under it, a dashed placeholder offer/price line (never copy its % OFF text), and "Shop Now". Use up to 8–12 compact blocks so it reads like the references. Structure and rhythm only — never copy their photos, brands, product names or offer text.`
  : `- No reference screenshot attached.`}
${marqueeAsked
  ? "- The brief/reference asked for a moving horizontal bar/marquee: build ONE with CSS @keyframes translating a repeated strip endlessly; its words come only from the brief (categories/features it names) or dashed placeholders — no invented offers."
  : "- No marquee/rolling strap (see banned defaults)."}
- Run seed ${runSeed}: within the architecture above, vary typography scale, spacing, alignment, corner shapes and section order so no two runs look alike. Same brief, fresh design each run — but the architecture's nav, hero and product presentation are fixed for this run. Structure the client explicitly asked for (logo in the architecture's nav, reference blocks, named colours${marqueeAsked ? ", the marquee" : ""}) is NOT optional variation — always include it.
- Include the architecture's nav, its hero, main content sections matching confirmed type/features, and a footer with placeholders.
- Make it genuinely beautiful: strong hierarchy, generous spacing, refined type (system serif/sans stacks), subtle borders/shadows. Responsive-ish, max-width container.
- Add a small dashed strip at top: "Preview from confirmed details only — dashed = to be confirmed".
Keep the whole document compact: under ~${aiImagesAsked ? '17,000' : '11,000'} characters, concise CSS with short class names; repeated blocks must be compact markup. Speed matters, but completeness matters more: logo, every product image, every named colour, and the reference blocks must all be there.
Return ONLY the HTML document, no markdown fences, no explanation.`;

  // Label every attached image so the model knows which is a logo,
  // which are products, and which are reference screenshots — all in
  // one request, none replacing another.
  const content = [
    { type: "input_text", text: "Brief JSON:\n" + JSON.stringify(brief).slice(0, 6000) },
  ];
  let productNo = 0, logoNo = 0, referenceNo = 0;
  images.forEach((im, idx) => {
    let label;
    if (im.role === "logo") {
      logoNo++;
      label = `Attached image ${idx + 1} of ${images.length} — LOGO ${logoNo} (“${im.name}”)` +
        (logoNo === 1
          ? `: the client's actual logo. Embed it in the header with <img src="LOGO_DATA_URL" alt="logo"> (exact placeholder; server swaps in this logo):`
          : `: alternate logo. Only use <img src="LOGO${logoNo}_DATA_URL" alt="logo"> in footer/about if it fits:`);
    } else if (im.role === "product") {
      productNo++;
      label = `Attached image ${idx + 1} of ${images.length} — PRODUCT ${productNo} (“${im.name}”): ` +
        `the client's actual product image. Place it with <img src="PRODUCT${productNo}_DATA_URL" alt="product"> ` +
        (productNo === 1 ? "(hero/central picture):" : "(gallery/product card):");
    } else {
      referenceNo++;
      label = `Attached image ${idx + 1} of ${images.length} — REFERENCE SCREENSHOT ${referenceNo} of ${references.length} (“${im.name}”): ` +
        `recreate this section/block structure with blank image boxes (structure only, no copied photos/brands/offers):`;
    }
    content.push({ type: "input_text", text: label });
    content.push({ type: "input_image", image_url: im.dataUrl });
  });
  const input = content.length > 1
    ? [{ role: "user", content }]
    : "Brief JSON:\n" + JSON.stringify(brief).slice(0, 6000);

  const models = ["gemma-4-26b-a4b-it", "deepseek-v4.1-flash-1017", MODEL, "qwen4-35b-a3b"];
  // Race every model in parallel; first valid preview wins (credits are
  // plentiful, reliability is not). Losers are aborted.
  const controllers = models.map(() => new AbortController());
  const attempt = async (model, i) => {
    const timer = setTimeout(() => controllers[i].abort(), 50000);
    try {
      const r = await fetch(ENDPOINT, {
        method: "POST", signal: controllers[i].signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key.trim()}` },
        body: JSON.stringify({ model, instructions, input, temperature: 0.7, max_output_tokens: aiImagesAsked ? 3800 : 2400, store: false }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body?.error?.message || `HTTP ${r.status}`);
      let html = sanitise(outputTextOf(body));
      // A blank/invalid design must not win the race: require a <body>
      // with real visible text, else this model loses and another wins.
      const visible = html
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (!/<body[\s>]/i.test(html) || visible.length <= 50 || html.length < 400)
        throw new Error(`${model}: invalid preview`);
      // Deterministic guarantees on the winning design: the actual
      // logo in the header, and every named colour visibly present.
      const svgQ = aiImagesAsked ? svgQuality(html) : null;
      html = embedImages(html, logos, products);
      const ensured = ensureColours(html, named);
      html = ensured.html;
      const usage = body.usage || {};
      return { html, meta: {
        model: body.model || model,
        architecture: architecture.name,
        architectureId: architecture.id,
        marqueeAsked,
        costUsd: usage.cost ?? null, creditsSpent: usage.cost ?? null,
        logoEmbedded: Boolean(logo && html.includes(logo)),
        logosProvided: logos.length,
        productsEmbedded: products.filter((prod) => html.includes(prod)).length,
        productCount: products.length,
        referenceUsed: references.length > 0,
        referencesUsed: references.length,
        imagesUsed: images.length,
        namedColours: named.map((c) => c.name),
        colourBarInjected: ensured.injected,
        aiImagesAsked, aiSvgIllustrations: (html.match(/<svg[\s>]/gi) || []).length,
        svgBold: svgQ ? svgQ.good : null,
        svgWeakFallback: Boolean(svgQ && svgQ.good < 2),
      }, _svgGood: svgQ ? svgQ.good : 99 };
    } finally { clearTimeout(timer); }
  };
  // v71 race: first BOLD preview wins at once. A weak-art preview is
  // kept as best-available and given a 12s grace window for a bolder
  // model to beat it; after that (or when all settle) the best weak
  // preview is returned instead of failing. Only a race with NO valid
  // preview at all returns 502.
  const settled = await new Promise((resolve) => {
    let pending = models.length, bestWeak = null, grace = null, done = false;
    const errors = [];
    const finish = (winner) => {
      if (done) return; done = true;
      if (grace) clearTimeout(grace);
      controllers.forEach((c) => c.abort());
      resolve({ winner, errors });
    };
    models.forEach((model, i) => {
      attempt(model, i).then((cand) => {
        if (!aiImagesAsked || cand._svgGood >= 2) return finish(cand);
        if (!bestWeak || cand._svgGood > bestWeak._svgGood) bestWeak = cand;
        if (!grace) grace = setTimeout(() => finish(bestWeak), 12000);
        if (--pending === 0) finish(bestWeak);
      }).catch((e) => {
        errors.push(String(e?.message || e));
        if (--pending === 0) finish(bestWeak);
      });
    });
  });
  if (settled.winner) {
    const { _svgGood, ...winner } = settled.winner;
    return res.status(200).json(winner);
  }
  return res.status(502).json({ error: "AI preview failed",
    detail: settled.errors.join(" | ").slice(0, 400) });
}
