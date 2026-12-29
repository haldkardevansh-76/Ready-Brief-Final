// BriefReady — Adaption deep-analysis endpoint (Vercel serverless function)
// Place at /api/analyze.js in the repo Vercel deploys. The API key lives ONLY
// in Vercel env vars (ADAPTION_API_KEY) — never in frontend code or GitHub.
// Optional env: ADAPTION_MODEL (default below). Change model without code edits.

export const config = { maxDuration: 60 };

const ENDPOINT = "https://api.prod.adaptionlabs.ai/api/v1/responses";
const MODEL = process.env.ADAPTION_MODEL || "glm-5.3-flash";
const MAX_CHARS = 12000;
// ---- shared server signal/gibberish gate + raw-key humanizer ----
// Mirrors the frontend gate so a direct API call gets the same answer:
// keyboard mash, lorem filler and word-loops are gibberish; real
// English/Hindi/Hinglish (incl. Devanagari) and short legit messages
// ("add blog", "logo bada karo", "same rakho") pass.
const _KNOWN_WORDS = new Set(("the and for with need want website site page pages menu shop cafe gym " +
  "jaldi chahiye hai hain aur please make add also change remove instead update replace payment blog booking order delivery price colour color design logo photo photos video image images section sections feature features home contact about gallery form login signup cart checkout " +
  "bhai sir dikhao dikhana lekin nahi nahin bas rakho naam banani baad batata students liye special sabse main attach raha wahi badi honi pehle dikhe saath bilkul jagah heavy bhi dark overall aaye kal tak budget rupees lakh thousand purpose homepage title deadline launch audience customers visitors content reference inspiration animation layout exactly exact confirm approved approval question questions answer answers wedding birthday school college hospital clinic salon bakery jewellery jewelry furniture travel hotel tickets courses coaching tuition repair plumbing electrician interior architect lawyer doctor dental pharmacy grocery kirana boutique tailoring printing packaging logistics transport rental property realestate " +
  "restaurant food coffee tea kitchen table tables reservation reservations enquiry inquiry whatsapp call phone email address location map hours timings open opening services service products product catalogue catalog prices pricing offers offer discount team portfolio projects project resume testimonials reviews faq newsletter search filters membership plans plan packages package trial dashboard charts alerts roadmap progress showreel classes class schedule timetable trainers trainer chef staff instructors instructor yoga fitness workout workouts strength rhythm sync myth hymn try gyms " +
  "business name type goal primary action actions button buttons cta hero header footer nav navigation language hindi english version loyalty rewards reward points program programme gateway online offline store stores selling sell buy buying customers customer client clients user users visitor people family memories memory photoshoot photographer designer developer freelancer artist agency marketing branding studio platform saas admin panel analytics data report reports chart metric metrics " +
  "red blue green yellow orange pink purple violet magenta cyan teal black white grey gray brown gold silver maroon navy beige cream terracotta mustard sage olive rust sand charcoal ivory coral peach lavender plum burgundy emerald mint khaki bronze copper aqua turquoise indigo rose lime sky light dark modern premium bold simple clean elegant luxury professional good great nice best fast soon urgent asap quality " +
  "same unchanged keep retain waisa waise purana wala walaa kuch change nahi mat karo karna karke mein me se ko ka ki ke liye hoga hogi chahiye chaiye chahta chahti bana banao banana banwana lagao lagana dedo dena batao batana accha acha achha bahut bohot thoda zyada kam abhi aaj phir sirf jaise aisa kaun kahan kab kyun kitna kitne kitni rupay rupaye hazaar hazar crore dukaan bhaiya didi madam ji wali wale bina andar bahar upar neeche samne peeche look looks " +
  "ui ux cv ai ok js ts db os pc tv qr id ad ads seo otp emi gst pan kyc api url www app web vlog reel reels youtube paytm phonepe gpay neft imps cod mrp gstin january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec monday tuesday wednesday thursday friday saturday sunday").split(" "));
const _STOP_WORDS = new Set("the a an and or but for with without of to in on at by from is are was were be been it its this that these those i we you he she they my our your me us him her them please also just really very so as if then than too can could should would will shall do does did done have has had having make made get got want wants need needs chahiye hai hain aur bhi kar karo karna karke mein me se ko ka ki ke liye wala wali hoga hogi".split(" "));
const _JUNK_WORDS = new Set("asdf qwer zxcv hjkl qwerty asdfgh zxcvbn blah test testing dummy placeholder foo bar xyz abc abcd pqr xxx yyy zzz hello hi hey thanks thank random gibberish something anything whatever stuff".split(" "));
const _LOREM_WORDS = new Set("lorem ipsum dolor amet consectetur adipiscing elit eiusmod tempor incididunt labore dolore magna aliqua enim minim veniam quis nostrud ullamco laboris aliquip commodo consequat duis aute irure reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat proident culpa officia deserunt mollit anim laborum".split(" "));
const _KEYBOARD_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm", "poiuytrewq", "lkjhgfdsa", "mnbvcxz"];
function _hasKeyboardWalk(w) {
  if (w.length < 4) return false;
  for (let i = 0; i + 4 <= w.length; i++) {
    const gram = w.slice(i, i + 4);
    if (_KEYBOARD_ROWS.some((r) => r.includes(gram))) return true;
  }
  return false;
}
function _plausibleWord(w) {
  if (_LOREM_WORDS.has(w) || _JUNK_WORDS.has(w)) return false;
  if (_KNOWN_WORDS.has(w) || _STOP_WORDS.has(w)) return true;
  const letters = w.replace(/['-]/g, "");
  if (letters.length < 3) return false;
  if (/(.)\1\1/.test(letters)) return false;
  if (_hasKeyboardWalk(letters)) return false;
  const vowels = (letters.match(/[aeiou]/g) || []).length;
  if (!vowels) return letters.length <= 5 && /^[^aeiouy]+y[^aeiouy]{0,2}$/.test(letters);
  const ratio = vowels / letters.length;
  if (ratio < 0.18 || ratio > 0.82) return false;
  let maxRun = 0;
  letters.split(/[aeiou]+/).forEach((run) => { if (run.length > maxRun) maxRun = run.length; });
  if (maxRun >= 5 || (maxRun === 4 && letters.length < 7)) return false;
  if (letters.length >= 6) {
    let loop = true;
    for (let i = 2; i < letters.length; i++)
      if (letters[i] !== letters[i % 2]) { loop = false; break; }
    if (loop) return false;
  }
  return true;
}
function isGibberish(t) {
  const trimmed = String(t || "").trim();
  if (!trimmed) return true;
  const indic = (trimmed.match(/[\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F\u0B80-\u0BFF\u0C00-\u0C7F\u0D00-\u0D7F]/g) || []).length;
  if (indic >= 8) return /^(.)\1+$/.test(trimmed.replace(/\s/g, ""));
  const words = trimmed.toLowerCase().match(/[a-z][a-z'-]*/g) || [];
  if (words.length < 2) return true;
  const junk = words.filter((w) => _JUNK_WORDS.has(w) || _LOREM_WORDS.has(w)).length;
  if (junk >= Math.ceil(words.length / 2)) return true;
  const plausible = words.filter(_plausibleWord).length;
  if (plausible / words.length < 0.5) return true;
  const meaningful = words.filter((w) => w.length >= 3 && !_STOP_WORDS.has(w));
  const uniqueMeaningful = new Set(meaningful.filter(_plausibleWord));
  if (meaningful.length >= 4 && uniqueMeaningful.size < 3) return true;
  if (meaningful.length >= 8 && uniqueMeaningful.size / meaningful.length < 0.34) return true;
  return false;
}
// A brief needs some buildable signal (business / purpose / page /
// feature / colour / budget / deadline / audience...), not just
// plausible filler like "make something nice please jaldi".
const _SIGNAL_RE = /\b(website|site|webpage|page|pages|homepage|landing|portfolio|shop|store|cafe|restaurant|bakery|gym|salon|clinic|hospital|school|college|hotel|agency|studio|business|brand|company|menu|gallery|booking|reservation|order|ordering|delivery|payment|checkout|cart|blog|contact|about|services|products|catalogue|catalog|pricing|prices|form|enquiry|inquiry|whatsapp|call|phone|email|address|location|map|logo|photo|photos|image|images|video|design|layout|colours?|colors?|red|blue|green|yellow|orange|pink|purple|cyan|teal|black|white|terracotta|mustard|sage|budget|rupees|deadline|launch|audience|customers?|clients?|students?|visitors?|purpose|goal|button|cta|hero|header|footer|nav|section|sections|feature|features|dashboard|login|signup|membership|loyalty|newsletter|testimonials?|reviews?|faq|hindi|language|wedding|birthday|family|memories|photographer|designer|developer|freelancer|artist|coach|coaching|tuition|courses?|classes|schedule|team|projects?|resume|offers?|discount|dukaan|banani|banana|banwana|website chahiye|chahiye)\b|₹|\brs\.?\s*\d|\d\s*(k|lakh|hazaar|hazar)\b/i;
function hasBriefSignal(t) {
  const trimmed = String(t || "").trim();
  if (!trimmed) return false;
  const indic = (trimmed.match(/[\u0900-\u097F]/g) || []).length;
  if (indic >= 8) return true;
  if (_SIGNAL_RE.test(trimmed)) return true;
  const words = trimmed.toLowerCase().match(/[a-z][a-z'-]*/g) || [];
  const unique = new Set(words.filter((w) => w.length >= 3 && !_STOP_WORDS.has(w) && _plausibleWord(w)));
  return unique.size >= 12;
}
// Raw internal keys must never reach a human: primaryGoal ->
// "purpose / main action", site-type -> "site type", hero-centre ->
// "hero centre". Evidence quotes are NOT passed through this.
const _RAW_KEY_LABELS = {
  primarygoal: "purpose / main action", primary_goal: "purpose / main action",
  "primary-goal": "purpose / main action", mainaction: "main action",
  sitetype: "site type", "site-type": "site type", businessname: "business name",
  businesstype: "business type", exacttitle: "exact title",
  exacttitleprovided: "exact title provided", logoprovided: "logo provided",
  photosprovided: "photos provided", textprovided: "text provided",
  namedcolours: "named colours", namedcolors: "named colours",
  namedcolournames: "named colours", clientanswers: "client answers",
  clientname: "client name", originalbrief: "original brief",
  rejectedfeatures: "rejected features", focuspoints: "focus points",
  validpromptcriteria: "prompt checks", suggestedlayout: "suggested layout",
  sectionorder: "section order", styledirection: "style direction",
  clarityimpact: "clarity impact", newrequest: "new request",
  newmessage: "new message", "hero-centre": "hero centre",
  "hero-center": "hero centre", "hero-background": "hero background",
  "first-section": "first section", "prominent-cta": "prominent call to action",
  "must-ask": "must ask", "to-be-confirmed": "to be confirmed",
};
function humanizeKeyText(s) {
  let out = String(s == null ? "" : s);
  for (const [raw, label] of Object.entries(_RAW_KEY_LABELS)) {
    const esc = raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp("\\b" + esc + "\\b", "gi"), label);
  }
  // Remaining lowerCamelCase / snake_case keys (brands like WhatsApp /
  // BriefReady start uppercase and are left alone).
  out = out.replace(/\b[a-z]+(?:[A-Z][a-z]+)+\b/g, (m) =>
    m.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase());
  out = out.replace(/\b[a-z]+(?:_[a-z]+)+\b/g, (m) => m.replace(/_/g, " "));
  return out;
}

// ---- deterministic feature lexicon (explicit mentions only) ----
// The model proposes, rules dispose: an explicitly named feature can
// never be dropped or greenlit by a model paraphrase. Aliases are
// matched longest-first inside a clause; negation in the same clause
// ("no online ordering", "payment nahi chahiye", "bina blog") makes
// it rejected, a question/maybe makes it unclear, otherwise confirmed.
const FEATURE_LEXICON = [
  { name: "Online payment", aliases: ["online payment", "payment gateway", "pay online", "upi payment", "payments", "payment"] },
  { name: "Online ordering", aliases: ["online ordering", "order online", "online order", "ordering system"] },
  { name: "Home delivery", aliases: ["home delivery", "delivery option", "delivery"] },
  { name: "Loyalty program", aliases: ["loyalty program", "loyalty programme", "loyalty points", "reward points", "rewards program", "loyalty"] },
  { name: "Hindi language version", aliases: ["hindi language version", "hindi version", "hindi language", "hindi site", "hindi website", "hindi me", "hindi mein", "hindi option", "हिंदी"] },
  { name: "Multi-language support", aliases: ["multi-language", "multilingual", "multiple languages", "language switcher", "language option"] },
  { name: "Blog", aliases: ["blog section", "blog page", "blogs", "blog"] },
  { name: "Table booking", aliases: ["table booking", "book a table", "table reservation"] },
  { name: "Booking", aliases: ["online booking", "booking system", "reservations", "reservation", "booking", "appointments", "appointment"] },
  { name: "Contact form", aliases: ["contact form"] },
  { name: "Enquiry form", aliases: ["enquiry form", "inquiry form", "lead form", "enquiry", "inquiry"] },
  { name: "WhatsApp button", aliases: ["whatsapp button", "whatsapp chat", "whatsapp link", "whatsapp"] },
  { name: "Shopping cart", aliases: ["shopping cart", "add to cart", "cart"] },
  { name: "Checkout", aliases: ["checkout"] },
  { name: "Login / accounts", aliases: ["user login", "customer login", "login", "sign up", "signup", "user accounts", "accounts"] },
  { name: "Gallery", aliases: ["photo gallery", "image gallery", "gallery"] },
  { name: "Menu", aliases: ["food menu", "cafe menu", "restaurant menu", "menu"] },
  { name: "Newsletter signup", aliases: ["newsletter signup", "newsletter"] },
  { name: "Membership / plans", aliases: ["membership plans", "membership", "subscription plans", "subscription"] },
  { name: "Dashboard", aliases: ["admin dashboard", "dashboard"] },
  { name: "Admin panel", aliases: ["admin panel"] },
  { name: "Live chat", aliases: ["live chat", "chat widget", "chatbot"] },
  { name: "Search", aliases: ["search bar", "search option", "search"] },
  { name: "Filters", aliases: ["filter option", "filters", "filter"] },
  { name: "Testimonials", aliases: ["testimonials", "testimonial", "customer reviews", "reviews section"] },
  { name: "FAQ section", aliases: ["faq section", "faqs", "faq"] },
  { name: "Google Map / location", aliases: ["google map", "google maps", "map location", "location map"] },
  { name: "Gift cards", aliases: ["gift cards", "gift card"] },
  { name: "Coupons / offers", aliases: ["coupon codes", "coupons", "coupon", "discount offers", "offers section"] },
  { name: "Dark mode", aliases: ["dark mode"] },
  { name: "Analytics", aliases: ["analytics", "visitor tracking"] },
  { name: "Social media links", aliases: ["social media links", "instagram link", "social links"] },
  { name: "Product catalogue", aliases: ["product catalogue", "product catalog", "catalogue", "catalog"] },
  { name: "Pricing / plans", aliases: ["pricing section", "pricing page", "price list", "pricing"] },
  { name: "Team section", aliases: ["team section", "our team"] },
  { name: "Portfolio / projects", aliases: ["portfolio section", "projects section", "portfolio", "case studies"] },
  { name: "Contact details", aliases: ["contact details", "contact section", "contact page", "contact info"] },
];
const _NEG_BEFORE = /\b(no|not|never|without|bina|nahi|nahin|mat|dont|don't|do not|remove|removed|removing|drop|dropped|delete|deleted|exclude|excluded|avoid|band karo|hata do|hatado)\b[^,.;]{0,40}$/i;
const _NEG_AFTER = /^[^,.;]{0,30}\b(nahi chahiye|nahin chahiye|not needed|not required|not wanted|mat lagana|mat karo|band|remove|excluded|nahi|nahin)\b/i;
function _clausesOf(text) {
  // Exact substrings of the original (trimmed), split on sentence /
  // comma / "and" / "aur" boundaries so quotes stay verbatim.
  return String(text || "")
    .split(/(?<=[.!?।])\s+|\n+|;|•|·|,\s*|\s+\band\b\s+|\s+\baur\b\s+|\s+\bbut\b\s+|\s+\blekin\b\s+/i)
    .map((c) => c.trim().replace(/^[-*\d.)\s]+/, "").trim())
    .filter((c) => c.length >= 3);
}
function _featureMentions(text) {
  // -> [{name, status:"confirmed"|"rejected"|"unclear", evidence}]
  const out = [];
  const byName = new Map();
  for (const clause of _clausesOf(text)) {
    const low = " " + clause.toLowerCase() + " ";
    const claimed = [];
    const sorted = FEATURE_LEXICON
      .flatMap((f) => f.aliases.map((a) => ({ name: f.name, alias: a })))
      .sort((a, b) => b.alias.length - a.alias.length);
    for (const { name, alias } of sorted) {
      const idx = low.indexOf(alias);
      if (idx === -1) continue;
      // Word-ish boundaries for latin aliases.
      const before = low[idx - 1] || " ", after = low[idx + alias.length] || " ";
      if (/[a-z]/.test(alias[0]) && /[a-z]/.test(before)) continue;
      if (/[a-z]/.test(alias[alias.length - 1]) && /[a-z]/.test(after)) continue;
      if (claimed.some(([s, e]) => idx < e && idx + alias.length > s)) continue;
      claimed.push([idx, idx + alias.length]);
      const beforeText = clause.slice(0, Math.max(0, idx - 1));
      const afterText = clause.slice(idx - 1 + alias.length);
      let status = "confirmed";
      if (_NEG_BEFORE.test(beforeText) || _NEG_AFTER.test(afterText)) status = "rejected";
      else if (/\?|maybe|shayad|perhaps|confirm kar|soch|think about/i.test(clause)) status = "unclear";
      const prev = byName.get(name);
      if (!prev) {
        const item = { name, status, evidence: clause.slice(0, 160) };
        byName.set(name, item); out.push(item);
      } else if (prev.status !== status) {
        // Both asked and rejected in one message: keep rejected (safe)
        // and mark the clash so callers can surface a contradiction.
        prev.clash = true;
        if (status === "rejected") { prev.status = "rejected"; prev.evidence = clause.slice(0, 160); }
        else if (prev.status === "unclear" && status === "confirmed") {
          prev.status = "confirmed"; prev.evidence = clause.slice(0, 160);
        }
      }
    }
  }
  return out;
}

// ---- named colours: every colour the client named, incl. the ones
// the frontend palette missed (terracotta, sage, rust, sand...).
const COLOUR_DEFS = {
  "sky blue": "#38bdf8", "light blue": "#4fc9ff", "dark blue": "#1d4ed8",
  "navy blue": "#1e3a8a", "forest green": "#14532d", "olive green": "#5b7c1e",
  "mint green": "#25e6a3", "rose gold": "#e0a387", "off white": "#faf7f0",
  "off-white": "#faf7f0", "hot pink": "#ec4899", "baby pink": "#f9a8d4",
  terracotta: "#c65d3b", cyan: "#06b6d4", aqua: "#22d3ee",
  turquoise: "#14b8a6", teal: "#0d9488", navy: "#1e3a8a", blue: "#2563eb",
  indigo: "#4f46e5", violet: "#7c3aed", purple: "#9333ea",
  lavender: "#a78bfa", plum: "#86198f", magenta: "#d946ef", pink: "#ec4899",
  rose: "#f43f5e", coral: "#ff7f50", peach: "#ff9e5e", red: "#dc2626",
  maroon: "#7f1d1d", burgundy: "#881337", orange: "#ea580c",
  rust: "#b7410e", amber: "#d97706", yellow: "#eab308", mustard: "#e3a008",
  gold: "#f2b705", lime: "#84cc16", green: "#16a34a", emerald: "#059669",
  mint: "#25e6a3", sage: "#87a878", olive: "#7d9b00", brown: "#a34d12",
  bronze: "#c47b3a", copper: "#b87333", khaki: "#b3ac4e", sand: "#d6c29a",
  beige: "#e6cb96", cream: "#ffe9ae", ivory: "#fffff0", white: "#ffffff",
  silver: "#c0c0c0", grey: "#6b7280", gray: "#6b7280", charcoal: "#374151",
  black: "#111111",
};
const AMBIGUOUS_COLOURS = new Set(["olive","rose","coral","peach","mint",
  "cream","gold","silver","sand","sage","rust","amber","ivory","beige",
  "bronze","copper","khaki","plum","lavender","burgundy","maroon","lime",
  "charcoal"]);
function colourContextOk(src, idx, name) {
  // v75: "Olive Table" is a name, not a colour. Ambiguous colour
  // words need colour context, a list with a plain colour, or a
  // plain lowercase mention that is not a food/material noun.
  const win = src.slice(Math.max(0, idx - 52), idx + name.length + 52).toLowerCase();
  if (/colou?rs?|theme|palette|shade|tone|\blook\b|background|\bbg\b|button|header|footer|design|style|paint|vibe|aesthetic|walls?|mein|\bme\b/.test(win))
    return true;
  const plain = Object.keys(COLOUR_DEFS).filter((n) =>
    !AMBIGUOUS_COLOURS.has(n) && !n.includes(" ") && n !== name);
  if (plain.some((n) => new RegExp("\\b" + n + "\\b").test(win)) &&
      /\b(and|aur)\b|&|,/.test(win)) return true;
  const after = src.slice(idx + name.length, idx + name.length + 24).toLowerCase();
  if (/^\s+(oil|cake|jewellery|jewelry|flowers?|leaves|chutney|fruit|wood|coins?|metal|table)\b/.test(after))
    return false;
  const raw = src.slice(idx, idx + name.length);
  const before = src.slice(Math.max(0, idx - 2), idx);
  if (/^[A-Z]/.test(raw) && idx > 0 && !/(^|[.!?]\s)$/.test(before)) return false;
  return true;
}
function coloursNamedIn(text, excludeSpan) {
  // -> [{name, hex, evidence}] in order of first mention. A colour
  // that only appears inside the business name ("Blue Door Cafe")
  // is a name, not a colour choice — excludeSpan covers that span.
  const src = String(text || "");
  const low = src.toLowerCase();
  const names = Object.keys(COLOUR_DEFS).sort((a, b) => b.length - a.length);
  const found = [], seen = new Set(), claimed = [];
  for (const name of names) {
    let from = 0;
    while (true) {
      const idx = low.indexOf(name, from);
      if (idx === -1) break;
      from = idx + name.length;
      const before = low[idx - 1] || " ", after = low[idx + name.length] || " ";
      if (/[a-z]/.test(before) || /[a-z]/.test(after)) continue;
      if (claimed.some(([s, e]) => idx < e && idx + name.length > s)) break;
      if (excludeSpan && idx >= excludeSpan[0] && idx < excludeSpan[1]) continue;
      if (AMBIGUOUS_COLOURS.has(name) && !colourContextOk(src, idx, name)) continue;
      claimed.push([idx, idx + name.length]);
      const canon = name === "grey" ? "gray" : name.replace("-", " ");
      if (!seen.has(canon)) {
        seen.add(canon);
        found.push({ name: canon, hex: COLOUR_DEFS[name],
          evidence: src.slice(idx, idx + name.length), at: idx });
      }
      break;
    }
  }
  const hexRe = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi;
  let m;
  while ((m = hexRe.exec(src)) !== null) {
    let hx = m[0].toLowerCase();
    if (hx.length === 4) hx = "#" + hx[1] + hx[1] + hx[2] + hx[2] + hx[3] + hx[3];
    if (seen.has(hx)) continue;
    seen.add(hx);
    found.push({ name: hx, hex: hx, evidence: m[0], at: m.index });
  }
  return found.sort((a, b) => a.at - b.at)
    .map(({ name, hex, evidence }) => ({ name, hex, evidence }));
}

// ---- deterministic baseline extraction (completeness backstop) ----
// Name / location / pages / budget / deadline / purpose+primary
// action / colours / rejected features are extracted from the
// client's own words with exact evidence, so a model that drops or
// paraphrases one can never lose it. Values that the frontend
// evidence-checks (budget, deadline, name) are exact substrings.
const _CITIES = ("jabalpur indore bhopal delhi mumbai pune bangalore bengaluru hyderabad chennai kolkata ahmedabad jaipur lucknow kanpur nagpur surat patna ranchi raipur guwahati kochi coimbatore madurai vadodara ludhiana agra nashik meerut rajkot varanasi amritsar allahabad prayagraj jodhpur kota gwalior ujjain jhansi bilaspur durg bhilai satna rewa sagar chhindwara").split(" ");
const _PAGE_WORDS = [
  ["Home", /\bhome(?:page)?\b/i], ["About", /\babout(?: us)?\b/i],
  ["Services", /\bservices?\b/i], ["Menu", /\bmenu\b/i],
  ["Gallery", /\bgallery\b/i], ["Contact", /\bcontact\b/i],
  ["Blog", /\bblog\b/i], ["Pricing", /\bpricing\b/i],
  ["Portfolio", /\bportfolio\b/i], ["Projects", /\bprojects?\b/i],
  ["Team", /\bteam\b/i], ["FAQ", /\bfaq\b/i],
  ["Booking", /\bbooking\b/i], ["Shop", /\bshop\b/i],
  ["Products", /\bproducts?\b/i], ["Testimonials", /\btestimonials?\b/i],
  ["Reviews", /\breviews?\b/i], ["Offers", /\boffers?\b/i],
  ["Courses", /\bcourses?\b/i], ["Classes", /\bclasses\b/i],
  ["Schedule", /\bschedule\b/i], ["Location", /\blocation\b/i],
  ["Careers", /\bcareers?\b/i], ["Events", /\bevents?\b/i],
];
function _extractPages(text) {
  const src = String(text || "");
  const pages = [], seen = new Set();
  const add = (name, evidence) => {
    if (!seen.has(name)) { seen.add(name); pages.push({ name, evidence }); }
  };
  // Explicit list: "pages: Home, About, Menu and Contact" /
  // "Home, Menu, Gallery and Contact pages"
  const listRes = [
    /\bpages?\s*(?:are|:|-)?\s*([^.;\n]{3,160})/i,
    /([^.;\n]{3,160}?)\s+\bpages\b/i,
    /\bsections?\s*(?:are|:|-)?\s*([^.;\n]{3,160})/i,
  ];
  for (const re of listRes) {
    const m = src.match(re);
    if (!m) continue;
    for (const [name, wordRe] of _PAGE_WORDS) {
      const wm = m[1].match(wordRe);
      if (wm) add(name, wm[0]);
    }
    if (pages.length >= 2) return pages;
  }
  // "menu page", "gallery section", "about page chahiye"...
  for (const [name, wordRe] of _PAGE_WORDS) {
    const re = new RegExp(wordRe.source.replace(/\\b/g, "") +
      "\\s+(?:page|section)\\b", "i");
    const m = src.match(re);
    if (m) add(name, m[0]);
  }
  return pages;
}
function _extractNameLocation(text) {
  const src = String(text || "");
  let name = null, nameEvidence = "", nameSpan = null, type = null;
  const cleanName = (s) => String(s || "").trim()
    .replace(/\s+(website|site|webpage|page|online|please|jaldi).*$/i, "")
    .replace(/^(the|my|our|a|an)\s+/i, "").trim();
  const namePatterns = [
    /(?:business|shop|cafe|restaurant|brand|company|salon|gym|studio|clinic|bakery|store)?\s*name\s*(?:is|:|-)\s*["“']?([A-Z][A-Za-z0-9&'’.-]*(?:\s+[A-Z][A-Za-z0-9&'’.-]*){0,4})/,
    /(?:called|named)\s+["“']?([A-Z][A-Za-z0-9&'’.-]*(?:\s+[A-Z][A-Za-z0-9&'’.-]*){0,4})/,
    /["“']([A-Z][A-Za-z0-9&'’.-]*(?:\s+[A-Z][A-Za-z0-9&'’.-]*){0,4})["”']\s+(?:naam|name|cafe|restaurant|shop|salon|gym|bakery|studio)/i,
    /(?:website|site|webpage|page)\s+for\s+(?:my\s+|our\s+|the\s+)?["“']?([A-Z][A-Za-z0-9&'’.-]*(?:\s+[A-Z][A-Za-z0-9&'’.-]*){0,4})/,
    /(?:for|mera|meri|hamara|hamari)\s+(?:my\s+|our\s+)?(?:cafe|restaurant|shop|salon|gym|bakery|studio|clinic|store|business|brand)\s+["“']?([A-Z][A-Za-z0-9&'’.-]*(?:\s+[A-Z][A-Za-z0-9&'’.-]*){0,3})/i,
    /\b([A-Z][A-Za-z0-9&'’.-]*(?:\s+[A-Z][A-Za-z0-9&'’.-]*){0,3})\s+(?:cafe|restaurant|bakery|salon|gym|studio|clinic|kirana|boutique)\b/,
  ];
  for (const re of namePatterns) {
    const m = src.match(re);
    if (!m) continue;
    const cand = cleanName(m[1]);
    if (cand.length < 2 || /^(website|site|home|menu|contact|about)$/i.test(cand)) continue;
    name = cand; nameEvidence = cand;
    const at = src.indexOf(cand);
    if (at !== -1) nameSpan = [at, at + cand.length];
    break;
  }
  const typeM = src.match(/\b(cafe|coffee shop|restaurant|bakery|gym|fitness studio|salon|clinic|hospital|school|college|hotel|kirana store|grocery store|clothing store|jewellery shop|jewelry shop|boutique|photography studio|agency|portfolio|e-?commerce(?: store| site)?|online store|shop|store|studio|coaching|tuition|pharmacy|restaurant|dhaba|sweet shop)\b/i);
  if (typeM) type = typeM[0];
  let location = null, locationEvidence = "";
  const locPatterns = [
    /\b(?:based in|located in|location\s*(?:is|:|-)|address\s*(?:is|:|-)|in|at|from)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)(?=\s*(?:,|\.|;|aur|and|mein|me|hai|budget|deadline|$))/,
  ];
  for (const re of locPatterns) {
    const m = src.match(re);
    if (m && !/^(the|a|an|home|menu|contact|about|gallery|india)$/i.test(m[1].trim())) {
      location = m[1].trim(); locationEvidence = m[0].trim(); break;
    }
  }
  if (!location) {
    const low = " " + src.toLowerCase() + " ";
    for (const city of _CITIES) {
      const idx = low.indexOf(" " + city + " ");
      const idx2 = low.indexOf(" " + city + ",");
      const at = idx !== -1 ? idx : idx2;
      if (at !== -1) {
        location = src.slice(at, at + city.length);
        locationEvidence = location;
        break;
      }
    }
  }
  return { name, nameEvidence, nameSpan, type, location, locationEvidence };
}
function _extractBudgetDeadline(text) {
  const src = String(text || "");
  let budget = null, budgetEvidence = "";
  const budgetRes = [
    /(?:budget\s*(?:is|:|-)?\s*(?:around|approx\.?|about|upto|up to|max(?:imum)?)?\s*)((?:₹|rs\.?|inr|\$)\s*[\d,]+(?:\.\d+)?\s*(?:k|lakh|crore|thousand|hazaar|hazar)?|[\d,]+\s*(?:k|lakh|crore|thousand|hazaar|hazar|rupees|rupay|rupaye|\/-))/i,
    /((?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d+)?\s*(?:k|lakh|crore|thousand)?)/i,
    /\b([\d,]+\s*(?:lakh|crore|hazaar|hazar|rupees|rupaye))\b/i,
  ];
  for (const re of budgetRes) {
    const m = src.match(re);
    if (m) { budget = m[1].trim().replace(/[,.;]+$/, ""); budgetEvidence = m[0].trim().replace(/[,.;]+$/, ""); break; }
  }
  let deadline = null, deadlineEvidence = "";
  const months = "january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec";
  const deadlineRes = [
    new RegExp("\\b(\\d{1,2}(?:st|nd|rd|th)?\\s+(?:" + months + ")(?:\\s+\\d{4})?)\\b", "i"),
    new RegExp("\\b((?:" + months + ")\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?)\\b", "i"),
    /\b(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})\b/,
    /\b((?:by|before|deadline(?:\s+is|:)?|launch(?:\s+by)?|live by|ready by|tak|se pehle)\s+(?:next\s+|this\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i,
    /\b((?:next|this)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i,
    /\b(deadline\s*(?:is|:|-)?\s*\d{1,2}\s*(?:din|days?))\b/i,
  ];
  for (const re of deadlineRes) {
    const m = src.match(re);
    if (m) { deadline = m[1].trim(); deadlineEvidence = m[0].trim(); break; }
  }
  return { budget, budgetEvidence, deadline, deadlineEvidence };
}
function _extractPurpose(text) {
  const src = String(text || "");
  let primaryGoal = null, evidence = "";
  const actions = [];
  const ctaM = src.match(/(?:button|cta|call to action)\s*(?:text\s*)?(?:should say|says|saying|:|-)?\s*["“']([^"”']{2,40})["”']/i) ||
    src.match(/["“'](Book[^"”']{0,30}|Order[^"”']{0,30}|Call[^"”']{0,30}|WhatsApp[^"”']{0,30}|Get[^"”']{0,30}|Shop[^"”']{0,30}|Enquire[^"”']{0,30}|Reserve[^"”']{0,30})["”']\s*(?:button|cta)/i);
  if (ctaM) { actions.push(ctaM[1].trim()); evidence = ctaM[0].trim(); }
  const goalPatterns = [
    [/\b(?:purpose|goal|main (?:goal|purpose|action)|primary (?:goal|action))\s*(?:is|:|-)\s*([^.;\n]{3,120})/i, null],
    [/\b(customers?|visitors?|users?|people|students?|patients?|clients?)\s+(?:should|can|will|must)\s+([^.;\n]{3,100})/i, null],
    [/\b(book a table|table booking|online booking|book (?:an? )?(?:appointment|session|class|trial)|order online|place (?:an )?order|call (?:us|now)|whatsapp (?:us|par|pe)|send (?:an )?enquiry|get a quote|buy online|shop online|reserve a table|join (?:the )?gym|admission enquiry|book now|order now)\b/i, null],
  ];
  for (const [re] of goalPatterns) {
    const m = src.match(re);
    if (!m) continue;
    const clause = _clausesOf(src).find((c) => c.toLowerCase().includes(m[0].toLowerCase().slice(0, 24))) || m[0];
    if (_NEG_BEFORE.test(clause.slice(0, clause.toLowerCase().indexOf(m[0].toLowerCase().slice(0, 12))))) continue;
    primaryGoal = humanizeKeyText((m[2] || m[1] || m[0]).trim().replace(/\s+/g, " "));
    if (!evidence) evidence = clause.slice(0, 160);
    if (!actions.length) {
      const label = /book a table|table booking|reserve/i.test(m[0]) ? "Book a Table"
        : /appointment|session|class|trial|book/i.test(m[0]) ? "Book Now"
        : /order/i.test(m[0]) ? "Order Now"
        : /whatsapp/i.test(m[0]) ? "Chat on WhatsApp"
        : /call/i.test(m[0]) ? "Call Now"
        : /enquiry|quote|admission/i.test(m[0]) ? "Send Enquiry"
        : /buy|shop/i.test(m[0]) ? "Shop Now" : null;
      if (label) actions.push(label);
    }
    break;
  }
  return { primaryGoal, actions, evidence };
}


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
- Negation is clause-scoped: "menu aur prices dikhao, lekin online ordering nahi chahiye" => menu YES (confirmed, with prices), online ordering NO (rejected). A feature positively stated before lekin/but stays confirmed; only the feature inside the negated clause is rejected. Never list menu as rejected or as a contradiction in that pattern.
- Comparisons are not features: "like Swiggy but only our cafe menu" confirms a cafe
  menu; it does not confirm delivery, ordering or payments.
- Colours: list EVERY colour named in the text (or exact hex codes) — including terracotta, mustard, sage, rust, sand, charcoal, cream — and nothing else. A colour inside the business name alone is not a colour choice.
- Every confirmed item MUST carry "evidence": a short exact quote copied from the
  client's text. No quote = do not confirm it; put it in unknowns instead.
- Vague words (modern, ASAP, premium, best...) are unclear, never confirmed facts.
- Deadline: ONLY if an explicit date/day is quoted in the text. Urgency words (jaldi, ASAP, urgent, fast) mean urgency, NOT a date — never invent a calendar date from them; deadline stays null and becomes a must-ask.
- Vague-word clarification questions ONLY for visual/style terms (bold, modern, premium). Never ask what urgency/time words (jaldi, ASAP) "look like".
- Flag abusive words, vague words and likely typos separately.
- Extract the full baseline every time: business name, type AND location; every
  page named (list them all); budget and deadline as exact quoted strings;
  purpose AND the primary action / button label; every colour; and every
  rejected feature (status "rejected") — dropping any of these is a failure.
- Unknowns: ask only what blocks building and is truly unstated. Must-ask
  usually includes exact title, logo, purpose/main action, pages, deadline
  and budget when unstated. Never re-ask something the text already states.
- Human labels only in field/criterion/name/question text: write "Purpose /
  main action", never raw keys like primaryGoal, site-type or hero-centre.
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

// Rule validator + completeness backstop: the model proposes, rules
// dispose. Confirmed facts without evidence in the client's text are
// downgraded/removed; deterministic extraction then fills anything
// the model dropped (name, location, pages, budget, deadline,
// purpose/primary action, colours, rejected features) — evidence
// quotes always exact substrings of the client's words.
function validate(brief, originalText) {
  const haystack = normalise(originalText);
  const warnings = [];
  const evidenceOk = (e) => e && haystack.includes(normalise(e));
  brief.business = brief.business || {};
  brief.purpose = brief.purpose || {};
  brief.design = brief.design || { colours: [] };
  brief.deadline = brief.deadline || { value: null, evidence: "" };
  brief.budget = brief.budget || { value: null, evidence: "" };
  brief.features = Array.isArray(brief.features) ? brief.features : [];
  brief.pages = Array.isArray(brief.pages) ? brief.pages : [];
  brief.unknowns = Array.isArray(brief.unknowns) ? brief.unknowns : [];
  brief.contradictions = Array.isArray(brief.contradictions) ? brief.contradictions : [];

  // 1) Drop model facts with no evidence in the text.
  for (const f of brief.features) {
    f.name = humanizeKeyText(String(f.name || "").trim());
    if (f.status === "confirmed" && !evidenceOk(f.evidence)) {
      warnings.push(`Feature "${f.name}" downgraded: evidence not found in brief.`);
      f.status = "unclear";
      f.confidence = Math.min(f.confidence ?? 0.5, 0.4);
    }
  }
  const dropField = (obj, key, label) => {
    if (obj[key] && !evidenceOk(obj.evidence) && !evidenceOk(obj[key])) {
      warnings.push(`${label} "${obj[key]}" removed: not found in brief.`);
      obj[key] = null; obj.evidence = "";
    }
  };
  dropField(brief.business, "name", "Business name");
  dropField(brief.business, "location", "Location");
  dropField(brief.business, "type", "Business type");
  if (brief.purpose.primaryGoal && !evidenceOk(brief.purpose.evidence) &&
      !evidenceOk(brief.purpose.primaryGoal)) {
    warnings.push("Purpose removed: no evidence in brief.");
    brief.purpose.primaryGoal = null; brief.purpose.evidence = "";
  }
  brief.pages = brief.pages.filter((p) => {
    const ok = p && (evidenceOk(p.evidence) || evidenceOk(p.name));
    if (!ok && p?.name) warnings.push(`Page "${p.name}" removed: not named in brief.`);
    return ok;
  }).map((p) => ({ name: humanizeKeyText(String(p.name).trim()), evidence: p.evidence || p.name }));
  if (brief.deadline.value && !evidenceOk(brief.deadline.evidence) &&
      !evidenceOk(brief.deadline.value)) {
    warnings.push("Deadline removed: no quoted date in brief.");
    brief.deadline = { value: null, evidence: "" };
  }
  if (brief.budget.value && !evidenceOk(brief.budget.evidence) &&
      !evidenceOk(brief.budget.value)) {
    warnings.push("Budget removed: no quoted amount in brief.");
    brief.budget = { value: null, evidence: "" };
  }

  // 2) Deterministic extraction fills every gap the model left.
  const nl = _extractNameLocation(originalText);
  if (!brief.business.name && nl.name) {
    brief.business.name = nl.name;
    brief.business.evidence = brief.business.evidence || nl.nameEvidence;
  }
  if (!brief.business.location && nl.location) {
    brief.business.location = nl.location;
    if (!brief.business.evidence) brief.business.evidence = nl.locationEvidence;
  }
  if (!brief.business.type && nl.type) brief.business.type = nl.type;
  const bd = _extractBudgetDeadline(originalText);
  if (!brief.budget.value && bd.budget)
    brief.budget = { value: bd.budget, evidence: bd.budgetEvidence };
  if (!brief.deadline.value && bd.deadline)
    brief.deadline = { value: bd.deadline, evidence: bd.deadlineEvidence };
  const purp = _extractPurpose(originalText);
  if (!brief.purpose.primaryGoal && purp.primaryGoal) {
    brief.purpose.primaryGoal = purp.primaryGoal;
    brief.purpose.evidence = purp.evidence;
  }
  brief.purpose.actions = Array.isArray(brief.purpose.actions)
    ? brief.purpose.actions.map((a) => humanizeKeyText(String(a))) : [];
  for (const a of purp.actions)
    if (!brief.purpose.actions.some((x) => x.toLowerCase() === a.toLowerCase()))
      brief.purpose.actions.push(a);
  if (brief.purpose.primaryGoal)
    brief.purpose.primaryGoal = humanizeKeyText(brief.purpose.primaryGoal);
  const detPages = _extractPages(originalText);
  for (const p of detPages)
    if (!brief.pages.some((x) => x.name.toLowerCase() === p.name.toLowerCase()))
      brief.pages.push(p);

  // Colours: every colour named in the text (terracotta included),
  // minus a colour that only occurs inside the business name.
  const nameSpan = brief.business.name
    ? (() => { const at = String(originalText).indexOf(brief.business.name);
        return at === -1 ? null : [at, at + brief.business.name.length]; })()
    : nl.nameSpan;
  const detColours = coloursNamedIn(originalText, nameSpan);
  const modelColours = (brief.design.colours || []).filter((c) => {
    // v75: a model colour counts only if the deterministic scan
    // (business-name + ambiguous-word guard) also finds it in the
    // client's words — "Olive Table" must not become olive.
    const canon = String(c.name || "").toLowerCase().replace(/grey/, "gray");
    const ok = detColours.some((d) => d.name === canon);
    if (!ok) warnings.push(`Colour "${c.name}" removed: not a colour choice in brief.`);
    return ok;
  });
  const colourByName = new Map();
  for (const c of modelColours) {
    const canon = String(c.name).toLowerCase().replace(/grey/, "gray");
    const det = detColours.find((d) => d.name === canon);
    colourByName.set(canon, { name: canon, hex: det?.hex || COLOUR_DEFS[canon] || c.hex || null,
      evidence: evidenceOk(c.evidence) ? c.evidence : (det?.evidence || c.name) });
  }
  for (const d of detColours)
    if (!colourByName.has(d.name)) colourByName.set(d.name, d);
  brief.design.colours = [...colourByName.values()];
  if (brief.design.style) brief.design.style = humanizeKeyText(brief.design.style);
  // v76: a style phrase in the client's own words ("clean editorial
  // restaurant sites") is proven style even if the model paraphrased
  // or dropped it — colours/style criteria must not read MISSING.
  const stylePhrase = (String(originalText).toLowerCase()
    .match(/\b(clean editorial|editorial|minimalist|minimal|premium|luxury|elegant|playful|bold|corporate|aesthetic|magazine|retro|vintage|pastel|earthy|rustic|industrial)\b/) || [])[1];
  if (stylePhrase && !brief.design.style) {
    brief.design.style = stylePhrase;
    brief.design.evidence = stylePhrase;
  }

  // Features: explicit mentions merge in; a deterministic rejection
  // overrides a model "confirmed" and vice versa (with a warning).
  const mentions = _featureMentions(originalText);
  for (const m of mentions) {
    const existing = brief.features.find((f) =>
      f.name.toLowerCase() === m.name.toLowerCase() ||
      f.name.toLowerCase().includes(m.name.toLowerCase().split(" /")[0]) ||
      m.name.toLowerCase().includes(f.name.toLowerCase()));
    if (!existing) {
      brief.features.push({ name: m.name, status: m.status,
        evidence: m.evidence, confidence: 0.95 });
    } else if (existing.status !== m.status && m.status !== "unclear") {
      warnings.push(`Feature "${m.name}" corrected to ${m.status}: explicit wording in brief.`);
      existing.status = m.status; existing.evidence = m.evidence;
      existing.name = m.name; existing.confidence = 0.95;
    } else if (!evidenceOk(existing.evidence)) {
      existing.evidence = m.evidence;
    }
    if (m.clash) {
      const note = `"${m.name}" is both asked for and rejected in the message — confirm which wins.`;
      if (!brief.contradictions.some((c) => String(c).includes(m.name)))
        brief.contradictions.push(note);
    }
  }
  brief.contradictions = brief.contradictions.map((c) =>
    humanizeKeyText(typeof c === "string" ? c : c?.text || JSON.stringify(c)));

  // v89 contradiction guard: menu YES + ordering NO (different
  // clauses) is a clear instruction, not a contradiction. Drop any
  // model contradiction whose mentioned features each have one clean
  // deterministic status and at least one is positively stated.
  brief.contradictions = brief.contradictions.filter((c) => {
    const low = String(c).toLowerCase();
    if (!/reject|contradict|conflict|both|nahi|not wanted|versus|\bvs\b/.test(low))
      return true;
    const mentioned = mentions.filter((m) =>
      low.includes(m.name.toLowerCase()) ||
      m.name.toLowerCase().split(" /").some((part) =>
        part.length > 3 && low.includes(part)));
    if (!mentioned.length) return true;
    if (mentioned.some((m) => m.clash)) return true;
    return !mentioned.some((m) => m.status === "confirmed");
  });
  // "No logo yet" (brief or client answer) is missing/to-confirm,
  // never logoProvided.
  const noLogoYet = /\b(no|not|nahi|nahin|without|bina)\b[^.!?]{0,24}\blogo\b|\blogo\b[^.!?]{0,24}\b(nahi|nahin|yet|later|baad|pending|missing)\b/i
    .test(String(originalText || ""));
  if (noLogoYet && brief.content) brief.content.logoProvided = false;
  // v91: a client ANSWER of "no logo yet / logo nahi hai / later" to
  // the logo question is accepted and settled — a rescan must never
  // re-ask it (logoProvided above stays false; placeholder honesty
  // is kept downstream). A brief merely mentioning no logo, with no
  // client answer, still gets the must-ask.
  const logoAnswerMatch = String(originalText || "").match(
    /Q\d+:[^\n]*\blogo\b[^\n]*\nA\d+ \(client answer\):\s*([^\n]+)/i);
  const logoAnsweredNoLogo = Boolean(logoAnswerMatch) &&
    (/\b(no|not|nahi|nahin|without|bina|none)\b[^.!?]{0,24}\blogo\b|\blogo\b[^.!?]{0,24}\b(nahi|nahin|yet|later|baad|pending|missing)\b/i
      .test(logoAnswerMatch[1]) ||
     /^(no|nahi|nahin|none|nope|not yet|abhi nahi|nahi hai|nahin hai|later|baad mein|baad me|baad|pending)[.!?]?$/i
      .test(logoAnswerMatch[1].trim()));

  // Focus points (evidence-checked, deterministic hero fallback).
  brief.focusPoints = (brief.focusPoints || []).filter((p) => {
    if (evidenceOk(p.evidence)) return true;
    warnings.push(`Focus point "${p.point}" removed: evidence not found in brief.`);
    return false;
  }).map((p) => ({ ...p, point: humanizeKeyText(p.point) }));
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

  // Valid-prompt criteria: human labels, stated only with evidence;
  // deterministic fields can prove a criterion the model missed.
  const proven = {
    business: Boolean(brief.business.name || brief.business.type),
    type: Boolean(brief.business.type), purpose: Boolean(brief.purpose.primaryGoal),
    audience: Boolean(brief.audience?.who && evidenceOk(brief.audience.evidence)),
    pages: brief.pages.length > 0,
    features: brief.features.some((f) => f.status === "confirmed"),
    colours: brief.design.colours.length > 0, colors: brief.design.colours.length > 0,
    style: Boolean(brief.design.style) || brief.design.colours.length > 0,
    deadline: Boolean(brief.deadline.value), budget: Boolean(brief.budget.value),
    logo: Boolean(brief.content?.logoProvided) ||
      (/\blogo\b/i.test(originalText) &&
       !/\b(no|not|nahi|nahin|without|bina)\b[^.!?]{0,24}\blogo\b|\blogo\b[^.!?]{0,24}\b(nahi|nahin|yet|later|baad|pending|missing)\b/i.test(originalText)),
    title: Boolean(brief.business.name), name: Boolean(brief.business.name),
    location: Boolean(brief.business.location),
    content: Boolean(brief.content?.textProvided || brief.content?.photosProvided),
  };
  const provenEvidence = {
    business: brief.business.evidence || brief.business.name || "",
    type: brief.business.type || "", purpose: brief.purpose.evidence || "",
    audience: brief.audience?.evidence || "",
    pages: brief.pages.map((x) => x.name).join(", "),
    features: brief.features.find((f) => f.status === "confirmed")?.evidence || "",
    colours: [brief.design.colours.map((x) => x.name).join(", "),
              brief.design.style || ""].filter(Boolean).join(" \u00b7 "),
    colors: [brief.design.colours.map((x) => x.name).join(", "),
             brief.design.style || ""].filter(Boolean).join(" \u00b7 "),
    style: [brief.design.colours.map((x) => x.name).join(", "),
            brief.design.style || ""].filter(Boolean).join(" \u00b7 ") ||
      brief.design.evidence || "",
    deadline: brief.deadline.evidence || brief.deadline.value || "",
    budget: brief.budget.evidence || brief.budget.value || "",
    logo: brief.business.name || "logo",
    title: brief.business.name || "", name: brief.business.name || "",
    location: brief.business.location || "",
    content: brief.content?.textProvided ? "text provided" : "",
  };
  brief.validPromptCriteria = (brief.validPromptCriteria || []).map((c) => {
    const label = humanizeKeyText(String(c.criterion || c.label || c.name || ""));
    let stated = Boolean(c.stated && evidenceOk(c.evidence));
    let evidence = stated ? c.evidence : "";
    if (!stated) {
      const lowLabel = label.toLowerCase();
      const key = /colou?r|palette|theme|style|design|visual|look|feel|aesthetic|appearance|branding|identity/.test(lowLabel)
        ? (proven.colours || proven.style ? "style" : null)
        : Object.keys(proven).find((k) => lowLabel.includes(k));
      if (key && proven[key]) {
        stated = true;
        // v75: proven criteria carry real evidence (green, cream),
        // never an empty/paraphrased quote the frontend must reject.
        evidence = provenEvidence[key] || "";
      }
    }
    return { criterion: label, stated, evidence: stated ? evidence : "" };
  }).filter((c) => c.criterion);
  if (proven.colours &&
      !brief.validPromptCriteria.some((c) =>
        /colou?r|palette|theme|style|design|visual|look|feel|aesthetic|appearance|branding|identity/i
          .test(c.criterion)))
    brief.validPromptCriteria.push({ criterion: "Colours / style",
      stated: true, evidence: provenEvidence.style });
  if (!brief.validPromptCriteria.length) {
    const rows = [
      ["Business / type", proven.business, brief.business.evidence || ""],
      ["Purpose / main action", proven.purpose, brief.purpose.evidence || ""],
      ["Pages", proven.pages, brief.pages[0]?.evidence || ""],
      ["Features", proven.features,
        brief.features.find((f) => f.status === "confirmed")?.evidence || ""],
      ["Colours / style", proven.colours, brief.design.colours[0]?.evidence || ""],
      ["Deadline", proven.deadline, brief.deadline.evidence || ""],
      ["Budget", proven.budget, brief.budget.evidence || ""],
      ["Exact title / logo", proven.title || proven.logo, brief.business.evidence || ""],
    ];
    brief.validPromptCriteria = rows.map(([criterion, stated, evidence]) =>
      ({ criterion, stated, evidence: stated ? evidence : "" }));
  }

  // Unknowns: human field labels, never re-ask what is now known,
  // and always ask the must-haves that are still missing.
  const knownField = (field) => {
    const f = String(field || "").toLowerCase();
    if (/title|business name|exact name|^name$/.test(f)) return Boolean(brief.business.name);
    if (/location|address|city/.test(f)) return Boolean(brief.business.location);
    if (/purpose|goal|main action|primary/.test(f)) return Boolean(brief.purpose.primaryGoal);
    if (/page/.test(f)) return brief.pages.length > 0;
    if (/deadline|date|launch/.test(f)) return Boolean(brief.deadline.value);
    if (/budget|cost|price range/.test(f)) return Boolean(brief.budget.value);
    if (/colou?r|palette|theme|style|design|visual|look|feel|aesthetic|appearance|branding|identity/.test(f))
      return brief.design.colours.length > 0 || Boolean(brief.design.style);
    if (/logo/.test(f)) return proven.logo || logoAnsweredNoLogo;
    if (/audience|who/.test(f)) return proven.audience;
    if (/type|business/.test(f)) return Boolean(brief.business.type);
    return false;
  };
  brief.unknowns = brief.unknowns
    .filter((u) => u && !knownField(u.field))
    .map((u) => ({
      field: humanizeKeyText(String(u.field || "detail")),
      priority: (u.priority === "must" ||
        /budget|deadline|location|address|purpose|main action|cta|logo|title|business name|pages/i
          .test(String(u.field || "") + " " + String(u.question || "")))
        ? "must" : "should",
      question: humanizeKeyText(String(u.question || "")),
    }))
    .filter((u) => u.question);
  const mustAsk = [
    [!brief.business.name, "Business name", "What is the exact business / site name to show?"],
    [!brief.purpose.primaryGoal, "Purpose / main action",
      "What should a visitor mainly do — book, order, call, WhatsApp, or enquire?"],
    [!brief.pages.length, "Pages", "Which pages do you need (home, about, menu/services, gallery, contact…)?"],
    [!brief.deadline.value, "Deadline", "By what exact date do you need this live?"],
    [!brief.budget.value, "Budget", "What budget range should we build within?"],
    [!proven.logo && !logoAnsweredNoLogo, "Logo",
      "Do you have a logo file ready to share, or is there no logo yet?"],
    [!brief.business.location &&
      /cafe|coffee|restaurant|bakery|gym|fitness|salon|clinic|hotel|shop|store/i
        .test(String(brief.business.type || "")),
      "Location", "What is the exact location / address visitors should come to?"],
  ];
  for (const [missing, field, question] of mustAsk) {
    if (missing && !brief.unknowns.some((u) =>
        u.field.toLowerCase() === field.toLowerCase()))
      brief.unknowns.push({ field, priority: "must", question });
  }
  if (brief.suggestedLayout) {
    brief.suggestedLayout = {
      variant: humanizeKeyText(String(brief.suggestedLayout.variant || "")),
      reason: humanizeKeyText(String(brief.suggestedLayout.reason || "")),
    };
  }
  if (brief.audience?.who) brief.audience.who = humanizeKeyText(brief.audience.who);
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
  if (isGibberish(text) || !hasBriefSignal(text)) return res.status(400).json({ error: "Please use a proper prompt / client message — paste what the client actually wants built (business, purpose, pages, colours, budget…), not random letters. Nothing was sent to the AI.", code: "gibberish", gibberish: true });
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
