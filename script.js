"use strict";
/* ============ Data: archetypes, variants, demo prompts ============ */
var ARCHETYPES = {
  "Coffee & Café":   {keys:["coffee","cafe","café","espresso","latte","bakery","brew","barista","roastery"],
                      fields:["menu with prices","ordering or delivery","opening hours","location / map","photos of the space"]},
  "Restaurant":      {keys:["restaurant","dining","cuisine","chef","table booking","reservation","food","kitchen","dinner"],
                      fields:["menu with prices","table reservations","opening hours","location / map","dietary options"]},
  "Portfolio":       {keys:["portfolio","photographer","designer","freelancer","my work","showcase","artist","resume","cv"],
                      fields:["selected work samples","about / bio","services offered","contact method","social links"]},
  "E-commerce":      {keys:["shop","store","sell","products","cart","checkout","clothing","sneakers","orders","delivery"],
                      fields:["product catalogue","prices","cart & checkout","payment methods","shipping / returns policy"]},
  "SaaS Dashboard":  {keys:["dashboard","saas","analytics","admin panel","metrics","users","subscription","app","platform","crm"],
                      fields:["key metrics to show","user roles & login","data source","charts needed","export options"]},
  "Fitness":         {keys:["gym","fitness","trainer","workout","yoga","classes","membership","coaching"],
                      fields:["class schedule","membership plans & prices","trainer profiles","trial booking","location / timings"]},
  "Agency":          {keys:["agency","clients","services","branding","marketing","studio","case studies","leads"],
                      fields:["services list","case studies","team members","lead / enquiry form","client logos"]}
};
var VARIANTS = ["Minimal","Bold","Editorial","Playful","Corporate","Dark"];
/* Preview architectures (v55): each run rotates to the NEXT structure —
   nav style, hero and product presentation all change together, so two
   previews in a row never share the strap + white-nav + product-grid
   skeleton. The id travels to /api/preview, which holds the full
   direction for each architecture and bans the default combo. */
var LAYOUT_COMPS = ["Editorial masthead + list rows","Dark full-bleed + bands",
  "Side-rail nav + stacked sections","Poster type + index list",
  "Floating pill nav + alternating rows","Coloured header + dense list",
  "Split hero + zigzag","Bottom nav + horizontal rail"];
var LAYOUT_COMP_IDS = ["editorial","dark-immersive","side-rail","poster",
  "boutique","catalogue","split","bottom-nav"];
var LAYOUT_STORE_KEY = "briefready-last-layout";
function layoutCompName(i){ return LAYOUT_COMPS[((i % LAYOUT_COMPS.length) + LAYOUT_COMPS.length) % LAYOUT_COMPS.length]; }
function storedLayoutComp(){
  try{
    var raw = localStorage.getItem(LAYOUT_STORE_KEY);
    if (raw == null) return null;
    var v = JSON.parse(raw);
    var n = (v && typeof v === "object") ? Number(v.comp) : Number(v);
    return (isFinite(n) && n >= 0 && n < LAYOUT_COMPS.length) ? Math.floor(n) : null;
  }catch(e){ return null; }
}
function persistLayoutComp(comp, runNo){
  try{ localStorage.setItem(LAYOUT_STORE_KEY, JSON.stringify({comp:comp, run:runNo || 0})); }
  catch(e){ /* in-memory state still prevents a repeat this session */ }
}
var VARIANT_HINTS = [
  ["Dark",    ["dark","black","night","neon"]],
  ["Minimal", ["minimal","clean","simple","plain","white","light"]],
  ["Bold",    ["bold","loud","big","striking","vibrant","colorful","colourful"]],
  ["Editorial",["luxury","premium","elegant","classy","editorial","magazine","aesthetic"]],
  ["Playful", ["playful","fun","kids","cute","friendly","bright"]],
  ["Corporate",["corporate","professional","formal","business","trust"]]
];
/* Six judge-ready sample requests: one click only loads the prompt
   into the input box. The user checks/edits it, then clicks Debrief.
   Each stresses a different failure mode of a messy client message. */
var DEMO_PROMPTS = [
 {arch:"Coffee & Café",variant:"Minimal",title:"Negation cafe — “no ordering”",tags:["negation","hinglish"],
  prompt:"bhai cafe ki website chahiye, blue white gray colours me. menu aur prices dikhao, lekin online ordering NAHI chahiye — log menu dekh ke cafe aayein bas. premium look but simple rakho. naam hai Blue Door Cafe."},
 {arch:"Fitness",variant:"Bold",title:"Hinglish gym, half details",tags:["hinglish","missing"],
  prompt:"sir gym ki website banani hai, bold black yellow look. membership plans aur free trial booking chahiye, trainer photos bhi lagana. jaldi chahiye, budget baad me batata hu. students ke liye special offer bhi dikhana hai."},
 {arch:"Coffee & Café",variant:"Minimal",title:"The “coffe” typo brief",tags:["typo","vague"],
  prompt:"Need a modern cyan coffe site ASAP for our cafe. Menu and prices should be there. Make it look premium."},
 {arch:"E-commerce",variant:"Bold",title:"Product image is the hero",tags:["product-image","focus"],
  prompt:"Sneaker store website chahiye. Sabse main interest product ki image hai jo main attach kar raha hu — wahi first section me badi central picture / background image honi chahiye, sabse pehle wahi dikhe. Black white colours, sizes aur prices ke saath product pages, cart bhi chahiye."},
 {arch:"Portfolio",variant:"Dark",title:"Contradictions everywhere",tags:["contradiction"],
  prompt:"Portfolio website chahiye, bilkul minimal aur clean, lekin har jagah heavy animation aur popups bhi ho. Dark black theme but overall bright white feel aaye. Luxury premium look, budget almost zero hai, aur kal tak live kar do please."},
 {arch:"Restaurant",variant:"Editorial",title:"One complete, valid brief",tags:["complete","valid"],
  prompt:"Hello, we need a website for our restaurant called Olive Table. Logo file is ready and we will provide all text and photos. Purpose: table booking and showing our menu with prices for families in Jabalpur. Pages: Home, Menu, About, Contact. Colours: green and cream. Deadline 20 January 2027, budget ₹25,000. Reference: we like clean editorial restaurant sites."}
];

/* ============ 1. Analysis gate ============ */
var STOP = new Set(("a an the and or but if then else for to of in on at by with from as is are was were be been being it its this that these those i we you he she they my our your their me us them him her do does did have has had will would can could should may might must shall not no yes so very just also than too").split(" "));
var DICT = new Set(("need want make website site page home menu price prices contact about services gallery photos images logo title name modern clean simple premium elegant bold dark light bright fun professional business online order ordering delivery booking reservation form forms button buttons section sections header footer navigation mobile responsive fast quick asap soon please thanks hello hi team project client clients work working build create design develop launch new small big good great best nice attractive user friendly easy use using include includes including show display add feature features list table chart charts dashboard login signup account payment payments upi card cash shipping returns policy location address phone email whatsapp instagram facebook google map hours timings open opening schedule classes membership plans offer offers discount sale product products shop store cafe coffee restaurant food gym fitness yoga portfolio projects skills resume studio agency marketing branding video photo photography wedding students college school india city town local area near page pages content text information details enquiry inquiry call message chat support help pricing packages package monthly weekly daily yearly free trial demo sample example reference style color colour colors colours cyan blue red green black white yellow pink purple orange grey gray brown gold silver").split(" "));
Object.keys(ARCHETYPES).forEach(function(a){ARCHETYPES[a].keys.forEach(function(k){k.split(" ").forEach(function(w){DICT.add(w);});});});
VARIANTS.forEach(function(v){DICT.add(v.toLowerCase());});
var SUFFIX = /(ing|ed|ly|tion|sion|ness|ment|able|ible|ful|less|ers|est|ies)$/;

function tokenize(text){ return (String(text || "").toLowerCase().match(/[a-z][a-z'-]*/g) || []); }

/* ============ Gibberish gate (v62) ============
   Keyboard mash used to pass this check ("sdfdsgvcz… ygds… g gt gf g"
   scored Meaning 13, Recognised 52%, Ready) because every token of
   ≤2 letters counted as recognised and every ≥3-letter token counted
   as meaningful, vowels or not. Now a word only counts when it is a
   known word (dictionary / stop / Hinglish / short tech terms) or a
   plausible real word: it has vowels in a sane ratio, no long
   consonant runs, no keyboard-row walks (asdf, qwerty…), no tripled
   letters and no two-letter repetition loops (gdgdgd). Meaning counts
   UNIQUE plausible words, so "blah blah blah…" fails too. Gibberish
   is rejected here, before any API call — no credits spent, no
   preview — with the proper-prompt message. The backend should mirror
   this check in /api/analyze and /api/preview (400 + same message)
   so a direct API call gets the same answer; the UI already surfaces
   that error verbatim (see backendAnalysisError). */
var PROPER_PROMPT_MSG = "Please use a proper prompt / client message — " +
  "paste what the client actually wants built (business, purpose, pages, " +
  "colours, budget…), not random letters. Nothing was sent to the AI.";
var EXTRA_WORDS = new Set(("hai hain ho hu hun tha thi the ka ki ke ko mein me par pe aur ya nahi nahin mat bhi toh ye yeh wo woh kya kuch sab ek do teen chaar paanch chhe saat aath nau dus mera meri mere hamara hamari aapka aapki tumhara tumhari uska uski iska iski chahiye chaiye chahta chahti chahte karna karo kar karke banwana banana banani banao bana lagana lagao laga dena dedo de dikhana dikhao dikhe rakho rakhna batao batana batata samjho accha acha achha bahut bohot thoda zyada kam jaldi abhi kal aaj baad pehle phir saath sirf bas bilkul jaise waisa aisa kaun kahan kab kyun kitna kitne kitni rupees rupay rupaye hazaar hazar lakh crore dukaan bhaiya didi madam ji wala wali wale liye bina andar bahar upar neeche samne peeche look looks strength strengths rhythm rhythms hymn myth myths sync ui ux cv ai ok js ts db os pc tv qr id ad ads seo cta faq otp emi gst pan kyc api url www app web vlog reel reels youtube paytm phonepe gpay neft imps cod mrp gstin prompt prompts script scripts charts graphs brands prints snacks drinks shirts sports plants krdo bhejdo milega hoga karna banna lagna samjho traders brothers enterprises sharma verma gupta singh kumar krishna shree madras").split(" "));
var LOREM_WORDS = new Set(("lorem ipsum dolor amet consectetur adipiscing elit eiusmod tempor incididunt labore dolore magna aliqua enim minim veniam quis nostrud ullamco laboris aliquip commodo consequat duis aute irure reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat proident culpa officia deserunt mollit anim laborum").split(" "));
var KEYBOARD_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm",
                     "poiuytrewq", "lkjhgfdsa", "mnbvcxz"];
function isKnownWord(word){
  return DICT.has(word) || STOP.has(word) || EXTRA_WORDS.has(word);
}
function hasKeyboardWalk(letters){
  if (letters.length < 4) return false;
  for (var i = 0; i + 4 <= letters.length; i++){
    var gram = letters.slice(i, i + 4);
    for (var r = 0; r < KEYBOARD_ROWS.length; r++)
      if (KEYBOARD_ROWS[r].indexOf(gram) !== -1) return true;
  }
  return false;
}
function plausibleWord(word){
  if (LOREM_WORDS.has(word)) return false;      /* placeholder filler */
  if (isKnownWord(word)) return true;
  var letters = word.replace(/['-]/g, "");
  if (letters.length < 3) return false;         /* unknown short token: no evidence */
  if (/(.)\1\1/.test(letters)) return false;    /* aaa, ggg */
  if (hasKeyboardWalk(letters)) return false;   /* asdf, qwerty, zxcv… */
  var vowels = (letters.match(/[aeiou]/g) || []).length;
  if (!vowels){
    /* gym / myth / try: y is the vowel — short word, y not first, no
       long consonant tail. "ygds" and "ygtgy" stay gibberish. */
    return letters.length <= 5 && /^[^aeiouy]+y[^aeiouy]{0,2}$/.test(letters);
  }
  var vowelRatio = vowels / letters.length;
  if (vowelRatio > 0.8) return false;
  var maxRun = 0;
  letters.split(/[aeiou]+/).forEach(function(run){
    if (run.length > maxRun) maxRun = run.length;
  });
  /* Real words like prompt / script / charts / brands / snacks carry
     ONE vowel in 6 letters (ratio 0.17) with sane consonant runs —
     the old 0.2 floor flagged real client messages as gibberish.
     Keyboard mash still fails: no vowels, keyboard walks, tripled
     letters and repetition loops are all rejected above/below. */
  if (vowelRatio < 0.2 &&
      !(vowels >= 1 && letters.length <= 8 && maxRun <= 3)) return false;
  if (maxRun >= 5 || (maxRun === 4 && letters.length < 7)) return false;
  if (letters.length >= 6){
    var loop = true;
    for (var i = 2; i < letters.length; i++)
      if (letters[i] !== letters[i % 2]){ loop = false; break; }
    if (loop) return false;                     /* gdgdgd, hahaha, ababab */
  }
  return true;
}
function isRecognized(word){ return plausibleWord(word); }
function isUsableRequest(text){
  var trimmed = String(text || "").trim();
  var words = tokenize(trimmed);
  var meaningfulSet = {}, meaningfulRaw = 0, recognized = 0;
  words.forEach(function(w){
    var ok = plausibleWord(w);
    if (ok) recognized++;
    if (w.length >= 3 && !STOP.has(w)){
      meaningfulRaw++;
      if (ok) meaningfulSet[w] = true;
    }
  });
  var meaningful = Object.keys(meaningfulSet).length;
  var ratio = words.length ? recognized / words.length : 0;
  /* A real message in Devanagari / another Indic script is not
     gibberish — it just cannot pass the Latin-word meters yet. */
  var nonLatin = (trimmed.match(/[\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F\u0B80-\u0BFF\u0C00-\u0C7F\u0D00-\u0D7F]/g) || []).length;
  var gibberish = false;
  /* A message carrying real contact/price/date details is a real
     client message even when few Latin words ride along. */
  var hasRealDetail = /(\+?\d[\d\s-]{7,}\d)/.test(trimmed) ||
    /(₹|rs\.?|inr|\$)\s*[\d,]+/i.test(trimmed) ||
    /\b\d{1,2}[\/\-.]\d{1,2}([\/\-.]\d{2,4})?\b/.test(trimmed) ||
    /[^\s@]+@[^\s@]+\.[^\s@]+/.test(trimmed);
  if (trimmed && nonLatin < 10 && !(hasRealDetail && meaningful >= 2)){
    if (words.length >= 3 && ratio < 0.5) gibberish = true;
    else if (meaningfulRaw >= 4 && meaningful < 4) gibberish = true;
    else if (trimmed.length >= 10 && words.length < 3) gibberish = true;
    else if (meaningfulRaw >= 8 && meaningful / meaningfulRaw < 0.34)
      gibberish = true;                          /* same few words on loop */
  }
  var gates = [
    {id:"length",    label:"Length ≥ 10 characters",        value:trimmed.length, target:10,  display:trimmed.length + " / 10", pass:trimmed.length >= 10},
    {id:"words",     label:"Words ≥ 3",                     value:words.length,   target:3,   display:words.length + " / 3",   pass:words.length >= 3},
    {id:"meaningful",label:"Meaningful words ≥ 4",          value:meaningful,     target:4,   display:meaningful + " / 4",     pass:meaningful >= 4},
    {id:"recognized",label:"Recognised words ≥ 50%",        value:Math.round(ratio*100), target:50, display:Math.round(ratio*100) + "% / 50%", pass:ratio >= 0.5}
  ];
  return {usable: !gibberish && gates.every(function(g){return g.pass;}),
          gibberish: gibberish,
          message: gibberish ? PROPER_PROMPT_MSG : "",
          gates: gates,
          stats:{words:words.length, meaningful:meaningful,
                 meaningfulRaw:meaningfulRaw, recognized:recognized, ratio:ratio}};
}

/* ============ Answer quality gate (v62) ============
   Junk answers ("asdf", "blah blah", "tbd", same phrase in every box)
   no longer count as answered anywhere: clarity, Rescan, preview,
   prompt, handoff. Real short answers still count — yes/no/none,
   dates, prices, phone/URL/email, colour, place, brand, Hinglish.
   The same non-trivial answer in 3+ questions counts only twice. */
var JUNK_ANSWER_WORDS = new Set(("asdf qwerty zxcv hjkl blah test testing dummy placeholder lorem ipsum foo bar xyz abc abcd pqr xxx yyy zzz hello hi hey thanks thank please random gibberish answer answers something anything whatever stuff thing things").split(" "));
var SHORT_OK_ANSWERS = new Set(["yes","no","none","ok","okay","haan","han","ha","ji","nahi","nahin","na","n/a","y","n","not needed","nope","bilkul","theek hai","thik hai","accha","acha","done","ready","asap","soon","jaldi","kal","aaj","free","paid","online","offline","both","all","same","new","old"]);
var NON_ANSWER_RE = /^(tbd|tbc|later|baad me|baad mein|pata nahi|nahi pata|maloom nahi|idk|dunno|don'?t know|do not know|no idea|not sure|unsure|maybe|whatever|anything|something|kuch bhi|jo bhi|you decide|your choice|up to you|aap decide( karo)?|decide later|not decided|yet to decide|to be (decided|confirmed)|will (tell|confirm|decide)|confirm later|tell later|batata hu|bata dunga|bata dungi|confirm karke batata|as discussed|same as (before|above)|ditto|placeholder|dummy|sample text|your (text|answer)|insert here|client answer|ask (the )?client|check later|see later|pending|awaited|waiting|no info|not given|not shared|unknown|blank|empty|nil|null|undefined|none given)\b/;
function isQualityAnswer(raw){
  var text = String(raw == null ? "" : raw).trim().replace(/\s+/g, " ");
  if (!text) return false;
  var low = text.toLowerCase().replace(/[.!?]+$/, "").trim();
  if (SHORT_OK_ANSWERS.has(low)) return true;
  /* A real message in Devanagari / another Indic script counts. */
  var nonLatin = (text.match(/[\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F\u0B80-\u0BFF\u0C00-\u0C7F\u0D00-\u0D7F]/g) || []).length;
  if (nonLatin >= 2 && !/^(.)\1+$/.test(text.replace(/\s/g, ""))) return true;
  /* Contact / link / date / price / time answers count as-is. */
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(text)) return true;
  if (/(https?:\/\/|www\.)[^\s]+/i.test(text) || /\b[a-z0-9-]+\.(com|in|io|co|net|org|app|dev)\b/i.test(text)) return true;
  if (/(\+?\d[\d\s-]{7,}\d)/.test(text.replace(/[^\d+\s-]/g, " ")) &&
      (text.replace(/\D/g, "").length >= 10)) return true; /* phone */
  if (/\b\d{1,2}[\/\-.]\d{1,2}([\/\-.]\d{2,4})?\b/.test(text)) return true;
  if (/\b\d{1,2}\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(text) ||
      /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\s+\d/i.test(text)) return true;
  if (/(₹|rs\.?|inr|\$)\s*[\d,]+/i.test(text) ||
      /\b\d[\d,]*\s*(k|hazaar|hazar|lakh|crore|rupees|rupay|rupaye|\/-)\b/i.test(text)) return true;
  if (/\b\d{1,2}(:\d{2})?\s*(am|pm)\b/i.test(text) ||
      /\b\d{1,2}:\d{2}\b/.test(text)) return true;
  if (NON_ANSWER_RE.test(low)) return false;
  if (/\b(baad me|baad mein|pata nahi|nahi pata|maloom nahi|nahi maloom|batata hu|bata dunga|bata dungi|will (tell|confirm|decide)|confirm later|decide later|not decided|you decide|kuch bhi|jo bhi|as discussed|same as before)\b/.test(low))
    return false; /* deferral anywhere in the answer */
  if (/^[^a-z0-9]+$/i.test(text)) return false;          /* "...", "---" */
  if (/^(.)\1+$/.test(low.replace(/\s/g, ""))) return false; /* aaaa, 111 */
  var tokens = tokenize(text);
  if (!tokens.length){
    /* Bare number: a count/year/price fragment counts; sequences and
       repeated digits ("123", "111") do not. */
    var digits = text.replace(/[^\d]/g, "");
    if (!digits || digits.length !== text.replace(/[\s,.]/g, "").length) return false;
    if (/^(0123|123|1234|12345|4321|9876)$/.test(digits)) return false;
    return true;
  }
  if (tokens.every(function(w){ return JUNK_ANSWER_WORDS.has(w); })) return false;
  if (tokens.length === 1){
    var w = tokens[0];
    if (JUNK_ANSWER_WORDS.has(w)) return false;
    if (isKnownWord(w)) return true;
    /* A capitalised single token is a name/brand ("Zomato", "CRED")
       unless it is a keyboard walk ("Asdf", "Qwer"). */
    if (/^[A-Z]/.test(text) && w.length >= 3 && !hasKeyboardWalk(w) &&
        !/(.)\1\1/.test(w)) return true;
    return w.length >= 4 && plausibleWord(w);
  }
  var plausible = 0, meaningful = {};
  tokens.forEach(function(w){
    if (plausibleWord(w) && !JUNK_ANSWER_WORDS.has(w)) plausible++;
    if (plausibleWord(w) && !STOP.has(w) && !JUNK_ANSWER_WORDS.has(w) &&
        (isKnownWord(w) || w.length >= 4)) meaningful[w] = true;
  });
  var unique = {};
  tokens.forEach(function(w){ unique[w] = true; });
  if (Object.keys(unique).length === 1 && !isKnownWord(tokens[0]))
    return false;                                        /* blah blah blah */
  return Object.keys(meaningful).length >= 1 &&
         plausible / tokens.length >= 0.5;
}
/* Records that actually count: quality answers only, and the same
   non-trivial answer pasted into a 3rd+ question stops counting
   (yes/no/none/dates/prices may legitimately repeat). */
function qualityAnswerRecords(records){
  var seen = {}, out = [];
  (records || []).forEach(function(r){
    if (!r || (!isQualityAnswer(r.answer) &&
        !(typeof isAcceptedNoLogoRecord === "function" &&
          isAcceptedNoLogoRecord(r)))) return;
    var norm = String(r.answer).trim().toLowerCase().replace(/\s+/g, " ");
    var repeatOk = SHORT_OK_ANSWERS.has(norm) || /^[\d\s,.\/\-₹$]+$/.test(norm);
    seen[norm] = (seen[norm] || 0) + 1;
    if (!repeatOk && seen[norm] > 2) return;
    out.push(r);
  });
  return out;
}
function qualityAnswerCount(){
  return qualityAnswerRecords(state.answerRecords).length;
}
var JUNK_ANSWER_MSG = "That looks like placeholder text, not the client's answer — " +
  "it doesn't count toward clarity. Type the real answer (a date, price, colour or yes/no counts).";

/* ============ State ============ */
var state = {
  items: {confirmed:[], unclear:[], missing:[]},   /* {id,text,quote,done,key,priority,q,noAsk} */
  detectedArch:"", detectedVar:"", analyzed:false, briefText:"",
  answers:{}, answerRecords:[], originalBriefText:"", scannedAnswersKey:"[]",
  lastRescan:null, rescanCount:0,
  known:{}, typos:[], approved:false, editingId:null, clarity:null, exactClarity:null, verdictId:"",
  focusPoints:[], rejected:[], productImages:[], deepUsed:false, aiUsed:false,
  aiCriteria:null, lastSource:"", layoutComp:0, lastLayoutKey:"", runCount:0,
  lastLayoutComp:null, layoutRun:0,
  aiFlags:null, analysisError:"", lastImageSent:null,
  aiBrief:null, lastRunSeed:"", previewStale:false,
  suggestions:[], addedSuggestions:[], clientName:"",
  promptClearedAfterDebrief:false,
  preview:{status:"empty", html:"", meta:null, error:"", runNo:0, redesigns:0, seed:"", versions:[], editCount:0, editing:false}
};
var BUILD_GATE = 70;
/* Multi-attach caps: 3 logo/product images, 4 reference screenshots,
   4 reference site links. Everything attached is sent, labelled. */
var MAX_BRIEF_CHARS = 12000; /* matches the backend cap (v57) */
var MAX_LOGO_PRODUCT_IMAGES = 3;
var MAX_REFERENCE_IMAGES = 4;
var MAX_REFERENCE_LINKS = 4;
var ESSENTIALS = ["logo","title","purpose","pages","date","budget"];
/* v79: run numbers are unique + sequential across reloads (live v78
   showed duplicate "Run #1" labels because the counter was in-memory
   only). Persisted counter, seeded from any saved run numbers. */
var RUN_COUNTER_KEY = "briefready-run-counter-v1";
function storedRunCounter(){
  try{
    var n = parseInt(localStorage.getItem(RUN_COUNTER_KEY) || "0", 10);
    return (isFinite(n) && n > 0) ? n : 0;
  }catch(e){ return 0; }
}
function noteRunNo(n){
  n = Number(n) || 0;
  if (n > (state.runCount || 0)) state.runCount = n;
  if (n > storedRunCounter()){
    try{ localStorage.setItem(RUN_COUNTER_KEY, String(n)); }catch(e){}
  }
}
function maxSavedRunNo(){
  var max = 0;
  try{
    (typeof loadSavedBriefs === "function" ? loadSavedBriefs() : [])
      .forEach(function(e){
        if (Number(e.runNo) > max) max = Number(e.runNo);
        (e.history || []).forEach(function(h){
          if (Number(h.runNo) > max) max = Number(h.runNo);
        });
      });
  }catch(e){}
  return max;
}
function allocateRunNo(){
  var next = Math.max(state.runCount || 0, storedRunCounter(),
                      maxSavedRunNo()) + 1;
  noteRunNo(next);
  return next;
}
var uid = 0;
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];}); }
/* Raw machine keys (business_name, targetAudience, pending-clarity,
   vague-modern…) must never reach the screen. Known keys get proper
   labels; anything else is de-snaked/de-camelled into plain words. */
var HUMAN_KEY_LABELS = {
  logo:"Logo file", title:"Business / site name", purpose:"Purpose of the site",
  pages:"Page list", date:"Deadline", budget:"Budget", audience:"Target audience",
  content:"Content (text & photos)", reference:"Reference sites",
  "site-type":"Site type", style:"Style direction",
  business_name:"Business / site name", businessname:"Business / site name",
  target_audience:"Target audience", targetaudience:"Target audience",
  primary_goal:"Main goal", primarygoal:"Main goal",
  contact_info:"Contact details", contactinfo:"Contact details",
  opening_hours:"Opening hours", openinghours:"Opening hours",
  price_range:"Price range", pricerange:"Price range",
  social_links:"Social links", sociallinks:"Social links",
  "pending-clarity":"waiting for clarity to reach 70/100",
  "pending-debrief":"waiting for a debrief + rescan",
  approved:"Approved", rejected:"Not included"
};
function humanizeKey(key){
  var raw = String(key == null ? "" : key).trim();
  if (!raw) return "";
  var low = raw.toLowerCase();
  if (HUMAN_KEY_LABELS[low]) return HUMAN_KEY_LABELS[low];
  var stripped = low.replace(/^(vague|abusive|typo|contradiction|rejected|scope|item|answer)-/, "");
  if (HUMAN_KEY_LABELS[stripped]) return HUMAN_KEY_LABELS[stripped];
  var words = raw
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/[_\-]+/g, " ")
    .replace(/\s+/g, " ").trim().toLowerCase();
  if (!words) return raw;
  return words.charAt(0).toUpperCase() + words.slice(1);
}
/* Display text that might secretly be a raw key (AI sometimes returns
   {key:"business_name", text:"business_name"}): humanize single-token
   snake/camel/kebab strings, leave real sentences untouched. */
function displayText(t){
  var s = String(t == null ? "" : t).trim();
  if (/^[A-Za-z][A-Za-z0-9]*([_\-][A-Za-z0-9]+)+$/.test(s) ||
      /^[a-z]+([A-Z][a-z]+)+$/.test(s))
    return humanizeKey(s);
  return s;
}
function displayQuestion(q){
  var s = displayText(q);
  /* A bare label is not a question: "Business name" -> ask for it. */
  if (s && s.indexOf(" ") !== -1 && !/[?.!]$/.test(s) &&
      s.split(" ").length <= 4 && /^[A-Z]/.test(s) &&
      String(q).trim().indexOf(" ") === -1)
    return "Could you confirm: " + s.charAt(0).toLowerCase() + s.slice(1) + "?";
  return s;
}
var toastTimer, errorToastTimer;
function hideErrorToast(){
  var t = $("errorToast"); if (!t) return;
  t.classList.remove("show"); clearTimeout(errorToastTimer);
  setTimeout(function(){ if (!t.classList.contains("show")) t.hidden = true; }, 340);
}
/* v63: EVERY error pops down bold + clear from top center with the
   exact reason. Auto-dismisses (8s, paused on hover/focus), close
   button, role=alert so screen readers announce it immediately. */
var lastToastMsg = "", lastToastAt = 0, lastErrorMsg = "", lastErrorAt = 0;
function errorToast(msg){
  var t = $("errorToast"), text = $("errorToastText");
  var message = String(msg == null ? "" : msg).trim() ||
    "Something went wrong — please try again.";
  /* Dedupe: the same error fired twice in a row shows once. */
  var nowE = Date.now();
  if (message === lastErrorMsg && nowE - lastErrorAt < 4000 &&
      t && t.classList.contains("show")) return;
  lastErrorMsg = message; lastErrorAt = nowE;
  if (!t || !text){ toast(message); return; }
  text.textContent = message;
  t.hidden = false;
  /* restart the pop-down animation even if one is already showing */
  t.classList.remove("show"); void t.offsetWidth; t.classList.add("show");
  clearTimeout(errorToastTimer);
  errorToastTimer = setTimeout(hideErrorToast, 8000);
}
function isErrorMessage(msg){
  return /proper prompt|not generated|failed|couldn.t|could not|can.t |cannot|blocked|blocks|not imported|rate.?limit|too many|timed out|timeout|unreachable|not switched on|no clarity|debrief a brief first|tick at least|type the client|nothing to|no preview|isn.t ready|blank or unreadable|only images|choose image|cap at|are full|doesn.t look like|nothing usable|no image added|over [\d,]+ characters|gate has not passed|already running|unchanged|already at the|no pile|drop image files|theme could|import failed|placeholder text|doesn.t count|junk|not a real|add more detail/i
    .test(String(msg || ""));
}
function toast(msg){
  if (isErrorMessage(msg)){ errorToast(msg); return; }
  var t = $("toast");
  /* Dedupe: identical toast while it is still showing = no-op. */
  var nowT = Date.now();
  if (String(msg) === lastToastMsg && nowT - lastToastAt < 3000 &&
      t.classList.contains("show")) return;
  lastToastMsg = String(msg); lastToastAt = nowT;
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(function(){ t.classList.remove("show"); }, 2600);
}
(function wireErrorToast(){
  var t = $("errorToast"), close = $("errorToastClose");
  if (!t) return;
  if (close) close.addEventListener("click", hideErrorToast);
  function pause(){ clearTimeout(errorToastTimer); }
  function resume(){
    clearTimeout(errorToastTimer);
    if (t.classList.contains("show"))
      errorToastTimer = setTimeout(hideErrorToast, 4000);
  }
  t.addEventListener("mouseenter", pause);
  t.addEventListener("mouseleave", resume);
  t.addEventListener("focusin", pause);
  t.addEventListener("focusout", resume);
})();
function toastUndo(msg, onUndo){
  var t = $("toast"); t.textContent = msg + " ";
  var b = document.createElement("button");
  b.type = "button"; b.className = "toast-undo"; b.textContent = "Undo";
  b.addEventListener("click", function(){
    t.classList.remove("show"); clearTimeout(toastTimer); onUndo();
  });
  t.appendChild(b); t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ t.classList.remove("show"); }, 6000);
}


/* ============ New entry detected popup (v54) ==========================
   The verdict points below were scored from the brief text + answers
   as they stood at the last debrief/rescan. If that input data then
   changes — the user pastes the client's answers into the brief box,
   edits the brief, or types/pastes/saves a client answer — a popup
   says so and offers the right re-check: Debrief again for a changed
   brief, Rescan verdict for new answers. Dismissing snoozes that
   exact change; a further change brings the popup back. */
var newEntryKind = "brief", newEntrySnoozedKey = "", newEntryTimer = null;
function newEntrySignature(kind){
  if (kind === "brief") return "brief|" + effectiveBriefText();
  var pending = (typeof pendingAnswerInputs === "function")
    ? pendingAnswerInputs().map(function(p){ return p.q + "=" + p.answer; }).join("|")
    : "";
  return "answers|" + answerRecordsKey(state.answerRecords) + "|" + pending;
}
function hideNewEntryPopup(clearSnooze){
  var pop = $("newEntryPopup");
  if (pop) pop.hidden = true;
  clearTimeout(newEntryTimer);
  if (clearSnooze) newEntrySnoozedKey = "";
}
function showNewEntryPopup(kind){
  if (!state.analyzed) return;
  if (typeof analyseInFlight !== "undefined" && analyseInFlight) return;
  var pop = $("newEntryPopup");
  if (!pop) return;
  if (newEntrySignature(kind) === newEntrySnoozedKey) return;
  newEntryKind = kind;
  if (kind === "brief"){
    $("newEntryTitle").textContent = "New entry detected — debrief again?";
    $("newEntrySub").textContent =
      "The brief text changed after the last debrief, so the verdict points below may be stale. " +
      "Debrief again to check the verdict points against the new entry." +
      (state.answerRecords.length
        ? " This starts a fresh debrief of the new text — answers on record reset."
        : "");
    $("newEntryAction").textContent = "Debrief again ↻";
  } else {
    $("newEntryTitle").textContent = "New entry detected — rescan the verdict?";
    $("newEntrySub").textContent =
      "New client answer(s) changed the input data after the last debrief, so the verdict points below may be stale. " +
      "Rescan to check the verdict points and clarity against the new entry.";
    $("newEntryAction").textContent = "Rescan verdict ↻";
  }
  pop.hidden = false;
}
function scheduleNewEntryCheck(kind, delay){
  clearTimeout(newEntryTimer);
  newEntryTimer = setTimeout(function(){ checkNewEntry(kind); },
                             delay == null ? 1100 : delay);
}
function checkNewEntry(kind){
  if (!state.analyzed) return;
  if (kind === "brief"){
    var baseline = (state.originalBriefText || state.briefText || "").trim();
    var now = effectiveBriefText();
    if (!now){ hideNewEntryPopup(); return; }
    if (now !== baseline) showNewEntryPopup("brief");
    else if (newEntryKind === "brief") hideNewEntryPopup();
  } else if (typeof changedAnswerCount === "function" && changedAnswerCount() > 0){
    showNewEntryPopup("answers");
  }
}
function dismissNewEntryPopup(){
  newEntrySnoozedKey = newEntrySignature(newEntryKind);
  hideNewEntryPopup();
}
var newEntryActionEl = $("newEntryAction"), newEntryDismissEl = $("newEntryDismiss"),
    newEntryCloseEl = $("newEntryClose");
if (newEntryActionEl) newEntryActionEl.addEventListener("click", function(){
  var kind = newEntryKind;
  hideNewEntryPopup(true);
  if (kind === "answers") rescanVerdict();
  else analyzeWithLoading();
});
if (newEntryDismissEl) newEntryDismissEl.addEventListener("click", dismissNewEntryPopup);
if (newEntryCloseEl) newEntryCloseEl.addEventListener("click", dismissNewEntryPopup);

/* ============ Tick all verdict points (v54) ==========================
   One click ticks every point (or one pile's points) when they are
   all done, instead of clicking each checkbox. Same effect as
   ticking by hand: clarity/questions update live, approval re-opens.
   When everything is already ticked the button unticks all. */
function allVerdictItems(catId){
  return catId ? (catId === "confirmed" ? confirmedItems()
                    : state.items[catId].slice())
    : confirmedItems().concat(state.items.unclear, state.items.missing);
}
function setAllDone(catId){
  var items = allVerdictItems(catId);
  if (!items.length){ toast("Nothing to tick yet — debrief a brief first."); return; }
  var target = !items.every(function(it){ return it.done; });
  items.forEach(function(it){ it.done = target; });
  state.approved = false;
  renderCats();
  refreshCorrected();
  toast(target
    ? "Ticked all " + items.length + " point" + (items.length === 1 ? "" : "s") +
      (catId ? " in " + catId : "") + " ✓ — clarity now " + state.clarity + "/100."
    : "Unticked all " + items.length + " points" + (catId ? " in " + catId : "") + ".");
}
function syncTickAll(){
  var btn = $("tickAllBtn"), note = $("tickAllNote");
  if (!btn || !note) return;
  var items = allVerdictItems(null);
  var done = items.filter(function(it){ return it.done; }).length;
  btn.disabled = !items.length;
  btn.textContent = items.length && done === items.length ? "Untick all" : "Tick all ✓";
  note.textContent = !items.length
    ? "Debrief a brief — then tick every verdict point at once."
    : done === items.length
      ? "All " + items.length + " verdict points ticked ✓ — clarity still needs client answers to clear the gate."
      : done + " of " + items.length + " verdict points ticked — ticks alone don’t unlock the gate; client answers do.";
}
var tickAllBtnEl = $("tickAllBtn");
if (tickAllBtnEl) tickAllBtnEl.addEventListener("click", function(){ setAllDone(null); });

/* ============ Approval suggestions (v54) =============================
   When clarity clears 70 and the user clicks Client approves, the
   tool offers 5 suggestions to strengthen the existing prompt/idea,
   picked for this brief (site type, focus points, confirmed facts)
   and skipping anything already confirmed or explicitly rejected.
   Tick boxes + Select all; "Add ticked" writes the chosen ones into
   the corrected prompt, DESIGN-BLUEPRINT.md and the handoff pack
   (brief.md + brief.json) as accepted, client-approved extras. */
function generateSuggestions(){
  /* Gap-driven (v57): every suggestion is derived from THIS brief's
     actual gaps — missing/unclear items, unconfirmed archetype fields,
     focus points and audience — and names them. Nothing already
     confirmed or rejected is suggested, and there is no generic
     filler list that repeats across briefs. */
  var name = (state.clientName || "").trim() ||
             (state.known && state.known.title) || "the business";
  var arch = (typeof currentArchVar === "function" ? currentArchVar().arch : "") || "";
  var confirmed = confirmedItems();
  /* Answered topics count as settled here too: an answered location /
     hours / reservation must never be re-suggested as an extra idea,
     whatever the CTA (visit/call) is. */
  var answeredText = answerRecordsText() + " · " +
    Object.keys(state.known || {}).map(function(k){
      return k + " " + state.known[k]; }).join(" · ");
  var confirmedText = confirmed.map(function(i){ return i.text; }).join(" · ") +
    " · " + answeredText;
  var focus = (state.focusPoints || []).map(function(f){ return f.label; });
  var focusText = focus.join(" · ");
  var gaps = state.items.missing.concat(state.items.unclear)
    .filter(function(i){ return !i.done; });
  var gapText = gaps.map(function(i){ return i.text + " " + (i.q || ""); }).join(" · ");
  var ctx = (state.briefText + " " + confirmedText + " " + focusText + " " + arch).toLowerCase();
  var rejected = (state.rejected || []).join(" ").toLowerCase();
  function has(re){ return re.test(ctx); }
  function gapHas(re){ return re.test(gapText.toLowerCase()); }
  function known(key){ return !!essentialValue(key); }
  var out = [];
  function push(id, score, title, detail, why){
    if (rejected.indexOf(title.toLowerCase()) !== -1) return;
    var probe = (id + " " + title).toLowerCase();
    var settled = confirmedText.toLowerCase();
    if (/location|visit-us|visit us|opening hours|address|directions/.test(probe) &&
        /location|address|opening hours|timings|directions|visit us/.test(settled) &&
        (knownLocationValue() || /hours|timings/.test(settled)))
      return;
    if (/reservation|booking form|table booking/.test(probe) &&
        /reservation|booking|book a table/.test(settled) &&
        /reservation|booking|book a table/.test(answeredText.toLowerCase()))
      return;
    if (out.some(function(s){ return s.id === id; })) return;
    out.push({id:id, score:score, title:title, detail:detail, why:why});
  }
  var focusLead = focus.length ? focus[0] : "";

  /* 1 · Direct gaps the verdict already found. */
  if (!known("purpose") || gapHas(/purpose|goal|main action/))
    push("purpose-cta", 100, "One clear main action for " + name,
      "The brief never settles what a visitor should do first. Pick one primary action (book, order, call, enquire), put it in the nav and hero" +
      (focusLead ? " beside “" + focusLead + "”" : "") +
      ", and repeat it at the bottom — every other link stays secondary.",
      "A site with five equal actions gets none of them clicked.");
  if (!known("pages") || gapHas(/pages|sections/))
    push("pages-map", 95, "Settle the page list before designing",
      "Pages are still open for this " + (arch || "site") + ". Agree the exact list" +
      (focusLead ? " around “" + focusLead + "”" : "") +
      " (home plus only the pages the client names) so the nav, blueprint §3 order and preview all match.",
      "Unsettled pages are where scope creep starts.");
  if (!known("budget") || gapHas(/budget/))
    push("budget-scope", 90, "Tie scope to the budget answer",
      "Budget is unanswered. Once the client gives a range, mark which of the confirmed items" +
      (confirmedText ? " (" + confirmed.slice(0,3).map(function(i){return i.text;}).join("; ") + ")" : "") +
      " are in this phase and which wait — in writing, before building.",
      "Prevents the classic mid-build “also add…” with no budget left.");
  if (!known("date") || gapHas(/deadline|launch|by when/))
    push("deadline-plan", 88, "Turn the urgency into a dated plan",
      "No real deadline is on record" + (/jaldi|asap|urgent|soon/.test(ctx) ? " — only urgency words" : "") +
      ". Get an exact launch date, then work backwards: content deadline, preview approval, build, checks.",
      "“Jaldi” is not a date; a dated plan protects both sides.");
  if (gapHas(/logo|photo|image|content|copy|text/) || !state.productImages.length)
    push("asset-checklist", 85, "Collect " + name + "’s real assets first",
      "Logo, photos and copy are the usual blockers" +
      (focusLead ? " — especially anything showing “" + focusLead + "”" : "") +
      ". Send the client one checklist (logo file, real photos, prices/text) with a date, and design placeholders only until they land.",
      "Placeholder designs get approved, then real assets break them.");
  if (gapHas(/audience|who|students|customers/) || /students?/.test(ctx))
    push("audience-offer", 82,
      /students?/.test(ctx) ? "A student-first path for " + name : "Design for the named audience first",
      (/students?/.test(ctx)
        ? "Students are the audience here: put the student offer, price and trial/booking action where a student on a phone sees them in the first screen, with ID/eligibility terms stated plainly."
        : "Name the main audience in the hero and order sections by what they ask first" +
          (focusLead ? " — starting with “" + focusLead + "”" : "") + "."),
      "The first screen should answer the main audience’s first question.");

  /* 2 · Archetype fields the brief has not confirmed yet. */
  var archFields = (ARCHETYPES[arch] && ARCHETYPES[arch].fields) || [];
  archFields.forEach(function(field, i){
    var stem = field.toLowerCase().split(/[^a-z]+/).filter(function(w){ return w.length > 3; })[0];
    var fieldWords = field.toLowerCase().split(/[^a-z]+/)
      .filter(function(w){ return w.length > 3; });
    var topicRe = /location|map/.test(field.toLowerCase())
        ? /location|address|google map|directions/
      : /hours|timings/.test(field.toLowerCase())
        ? /opening hours|hours|timings|\d\s*(am|pm)/
      : /reservation|booking/.test(field.toLowerCase())
        ? /reservation|booking|book a table/
      : null;
    if (topicRe && topicRe.test(confirmedText.toLowerCase())) return;
    if (fieldWords.some(function(w){
      return confirmedText.toLowerCase().indexOf(w) !== -1; })) return;
    if (stem && rejected.indexOf(stem) !== -1) return;
    push("arch-field-" + i, 80 - i,
      "Add " + field + " — standard for a " + arch + " site, missing here",
      "A " + arch + " site normally answers “" + field + "” on the page; this brief doesn’t confirm it yet. Ask the client for the real values and give it a section" +
      (focusLead ? " after “" + focusLead + "”" : "") + " — placeholders until they answer.",
      "Visitors expect it; its absence reads as unfinished.");
  });

  /* 3 · Context-matched strengthenings, tailored with this brief's facts. */
  if (has(/book|appointment|trial|class|consult|reservation|visit/) &&
      !/booking form|enquiry form/.test(confirmedText.toLowerCase()))
    push("booking-form", 78, "Short booking form for " + name,
      "Booking is confirmed" + (focusLead ? " (“" + focusLead + "” leads)" : "") +
      " but no form is. Add a 3-field form (name, phone, preferred date/time) near the top and repeated at the bottom, with a clear confirmation message. No account, no long questionnaire.",
      "Every extra field loses bookings.");
  if (has(/menu|price|plan|membership|package|fee|course/) &&
      !/pricing table|plans comparison/.test(confirmedText.toLowerCase()))
    push("pricing", 76, "Side-by-side prices/plans for " + name,
      "Prices or plans matter in this brief. One tidy section where they sit side by side — what’s included, what’s not, most popular highlighted. Real values only, from the client.",
      "Visitors compare before they commit; make it easy.");
  if (has(/offer|discount|sale|deal|student|festival|season/) &&
      !/offer banner/.test(confirmedText.toLowerCase()))
    push("offers", 74, "Dated offers banner (real offers only)",
      "An offer is part of this brief. A slim banner under the header with the offer and its end date, linking to the relevant section, removed automatically when it ends — never a fake discount.",
      "A dated, honest offer creates urgency.");
  if (has(/caf|restaurant|salon|clinic|gym|fitness|shop|store|service|booking|order|bakery|hotel|coaching|repair/) &&
      !/whatsapp/.test(confirmedText.toLowerCase()))
    push("whatsapp", 72, "One-tap WhatsApp enquiry for " + name,
      "A WhatsApp button in the header and hero opening a chat prefilled with “Hi " + name + ", I want to know more about…” so visitors enquire in one tap instead of filling a form. Needs the client’s real number first.",
      "Most local customers message before they call.");
  if (has(/product|menu|food|fashion|cloth|jewell|photo|gallery|work|portfolio|cafe|bakery|salon/) &&
      !/gallery|photo grid/.test(confirmedText.toLowerCase()))
    push("gallery", 70, "Real-photo strip" + (focusLead ? " for “" + focusLead + "”" : ""),
      "A photo strip of the best work or best-selling items right after the hero, using only " + name + "’s real photos — one-line caption each, price only if confirmed.",
      "People buy what they can see.");
  if (has(/visit|shop|cafe|restaurant|salon|clinic|gym|studio|store|address|near|local/) &&
      !knownLocationValue() &&
      !/directions|opening hours|visit us|location|address/.test(confirmedText.toLowerCase()))
    push("location", 68, "Visit-us block for " + name,
      "Address, opening hours and a Get directions button in one block above the footer (and in the footer), so a visitor on their phone can reach " + name + " in two taps. Exact address/hours from the client only.",
      "“Where and when” is the last question before visiting.");
  if (focus.length > 1)
    push("focus-order", 66, "Order sections by the focus points",
      "This brief names " + focus.length + " focus points (" + focusText + "). Keep that exact order top-to-bottom in preview, blueprint and build, with the first getting the largest visual weight.",
      "The client already told you what matters most — honour the order.");
  if (gaps.length)
    push("faq-from-gaps", 64, "FAQ built from this brief’s open questions",
      "Turn the " + gaps.length + " still-open point" + (gaps.length === 1 ? "" : "s") +
      " into a short FAQ once the client answers — written from their own answers, placed before the final call-to-action. No invented answers.",
      "Answers objections before they become drop-offs.");
  if (!/testimonial|reviews section/.test(confirmedText.toLowerCase()) &&
      has(/trust|review|rating|years|customers|clients/))
    push("trust", 62, "Trust strip — real reviews only",
      "Trust came up in this brief. A row of genuine reviews/ratings with names (only ones " + name + " can show), plus years/customers only if the client confirms the numbers.",
      "Proof beats promises.");

  return out.sort(function(a, b){ return b.score - a.score; })
    .slice(0, 5)
    .map(function(sug){
      return {id:sug.id, title:sug.title, detail:sug.detail, why:sug.why};
    });
}
function suggestionAdded(id){
  return state.addedSuggestions.some(function(a){ return a.id === id; });
}
function syncSuggestionsVisibility(){
  var box = $("suggestionsBox");
  if (box) box.hidden = !(state.approved && state.suggestions.length);
}
function syncSugSelectAll(){
  var boxes = Array.prototype.slice.call(
    document.querySelectorAll("[data-sug]:not(:disabled)"));
  var btn = $("sugSelectAll");
  if (!btn) return;
  btn.disabled = !boxes.length;
  btn.textContent = boxes.length && boxes.every(function(b){ return b.checked; })
    ? "Unselect all" : "Select all";
}
function renderSuggestions(){
  var box = $("suggestionsBox"), list = $("suggestionList");
  if (!box || !list) return;
  var wasChecked = {};
  Array.prototype.forEach.call(list.querySelectorAll("[data-sug]"), function(cb){
    wasChecked[cb.dataset.sug] = cb.checked;
  });
  list.innerHTML = state.suggestions.map(function(sug){
    var added = suggestionAdded(sug.id);
    return '<div class="sug-row' + (added ? " added" : "") + '">' +
      '<input type="checkbox" id="sug-' + sug.id + '" data-sug="' + sug.id + '"' +
        (added || wasChecked[sug.id] ? " checked" : "") + (added ? " disabled" : "") +
        ' aria-label="Add suggestion: ' + esc(sug.title) + '">' +
      '<label for="sug-' + sug.id + '"><span class="sug-title">' + esc(sug.title) + '</span>' +
      '<span class="sug-detail">' + esc(sug.detail) + '</span>' +
      (sug.why ? '<span class="sug-why">Why: ' + esc(sug.why) + '</span>' : '') +
      '</label>' +
      (added ? '<span class="sug-added-badge">Added ✓</span>' : '') +
      '</div>';
  }).join("");
  Array.prototype.forEach.call(list.querySelectorAll("[data-sug]"), function(cb){
    cb.addEventListener("change", syncSugSelectAll);
  });
  var addedCount = state.addedSuggestions.length;
  var note = $("sugNote");
  if (note) note.textContent = addedCount
    ? addedCount + " suggestion" + (addedCount === 1 ? "" : "s") +
      " in the blueprint & handoff ✓ — download them below."
    : "";
  syncSugSelectAll();
  syncSuggestionsVisibility();
}
var sugSelectAllEl = $("sugSelectAll"), sugAddBtnEl = $("sugAddBtn");
if (sugSelectAllEl) sugSelectAllEl.addEventListener("click", function(){
  var boxes = Array.prototype.slice.call(
    document.querySelectorAll("[data-sug]:not(:disabled)"));
  var target = !boxes.every(function(b){ return b.checked; });
  boxes.forEach(function(b){ b.checked = target; });
  syncSugSelectAll();
});
if (sugAddBtnEl) sugAddBtnEl.addEventListener("click", function(){
  var ticked = Array.prototype.slice.call(
    document.querySelectorAll("[data-sug]:checked:not(:disabled)"))
    .map(function(cb){ return cb.dataset.sug; });
  if (!ticked.length){ toast("Tick at least one suggestion first — or Select all."); return; }
  ticked.forEach(function(id){
    var sug = state.suggestions.filter(function(s){ return s.id === id; })[0];
    if (sug && !suggestionAdded(id))
      state.addedSuggestions.push({id:sug.id, title:sug.title, detail:sug.detail});
  });
  renderSuggestions();
  refreshCorrected();
  if (typeof syncHandoffBtn === "function") syncHandoffBtn();
  toast("Added " + ticked.length + " suggestion" + (ticked.length === 1 ? "" : "s") +
        " to the blueprint & handoff pack ✓");
});

/* ============ Effective brief text ============
   What Debrief/signal actually read, in priority order:
   1. text visible in the box (typed / pasted / Speak live dictation /
      sample / explicitly revealed transcript),
   2. a hidden recorded/uploaded voice transcript (never auto-shown;
      final-features.js holds it and exposes the hook below),
   3. after a successful debrief the box is cleared, so the original
      brief kept internally (verdict/preview/saved/approval/rescan
      all read it from state, never from the box).
   Box text + hidden transcript combine (typed note + voice note). */
function hiddenTranscriptText(){
  try{
    var fn = window.__BRIEFREADY_HIDDEN_TRANSCRIPT__;
    return (typeof fn === "function") ? String(fn() || "").trim() : "";
  }catch(e){ return ""; }
}
function refreshApprovalScopeSoon(reason){
  /* v76: re-scope approval/baseline IMMEDIATELY when the brief
     identity changes (debrief start, sample load, fresh verdict,
     reopen, clear) — and once more on the next frame, so no render
     path can leave a previous brief's approval showing as current
     (live v75: Priya/Audit Bakery stayed current after the Olive
     Table debrief until reload+Reopen). */
  function go(){
    if (typeof window.__BRIEFREADY_REFRESH_APPROVAL_SCOPE__ === "function")
      try{ window.__BRIEFREADY_REFRESH_APPROVAL_SCOPE__(reason); }catch(e){}
  }
  go();
  if (window.requestAnimationFrame) requestAnimationFrame(go);
  setTimeout(go, 0);
}
/* v79: a stale "Cleaned … ✓" intake success must not survive a new
   brief identity (sample / typing / saved load / reopen). Only that
   success line is reset; live voice/recording status is untouched. */
function clearStaleWhatsAppStatus(){
  var el = $("intakeStatus");
  if (!el) return;
  if (/^Cleaned\b|characters of message text added|^Brief cleaned\b|WhatsApp (messages cleaned|paste cleaned)/i
        .test(el.textContent || ""))
    el.textContent = "Choose an input above.";
}
window.__BRIEFREADY_CLEAR_STALE_WHATSAPP__ = clearStaleWhatsAppStatus;
/* v79 clear naming + disabled state: "Clear prompt" (prompt only) vs
   "Clear everything" (whole session), each disabled when it would
   clear nothing. Saved briefs/theme are device history, not session
   entries, so they never enable Clear everything by themselves. */
function syncClearButtons(){
  var promptBtn = $("clearPromptBtn"), allBtn = $("clearBtn");
  var boxText = ($("brief") && $("brief").value.trim()) || "";
  var hasPrompt = !!boxText || !!hiddenTranscriptText();
  var hasSession = hasPrompt || state.analyzed ||
    !!(($("clientName") && $("clientName").value.trim())) ||
    !!((state.productImages || []).length) ||
    !!(typeof refs !== "undefined" && refs && refs.length) ||
    !!(($("linkInput") && $("linkInput").value.trim())) ||
    !!(($("approvalLinkOut") && $("approvalLinkOut").value.trim())) ||
    !!(($("importApprovalText") && $("importApprovalText").value.trim())) ||
    !!(($("scopeInput") && $("scopeInput").value.trim())) ||
    !!(($("scopeResult") && $("scopeResult").innerHTML.trim())) ||
    !!(($("voiceChip") && !$("voiceChip").hidden)) ||
    !!(($("voicePlayer") && !$("voicePlayer").hidden)) ||
    !!(($("previewEditInput") && $("previewEditInput").value.trim())) ||
    !!(($("savedSearch") && $("savedSearch").value.trim())) ||
    (state.answerRecords && state.answerRecords.length > 0);
  if (promptBtn){
    promptBtn.textContent = "Clear prompt";
    promptBtn.disabled = !hasPrompt;
    promptBtn.title = hasPrompt
      ? "Clear prompt: only the prompt box and any hidden voice transcript — attachments, references, verdict, preview and answers stay"
      : "Clear prompt: the prompt box is already empty (nothing to clear)";
  }
  if (allBtn){
    allBtn.textContent = "Clear everything";
    allBtn.disabled = !hasSession;
    allBtn.title = hasSession
      ? "Clear everything in this session — prompt, client name, attachments, references, voice, verdict, preview, answers, approval and scope text. Saved briefs and theme stay."
      : "Clear everything: this session is already empty (nothing to clear)";
  }
}
window.__BRIEFREADY_SYNC_CLEAR_BUTTONS__ = syncClearButtons;
function clearHiddenTranscript(reason){
  try{
    var fn = window.__BRIEFREADY_CLEAR_HIDDEN_TRANSCRIPT__;
    if (typeof fn === "function") fn(reason || "clear");
  }catch(e){}
}
function effectiveBriefText(){
  var box = $("brief") ? $("brief").value.trim() : "";
  var hidden = hiddenTranscriptText();
  if (box && hidden && box.indexOf(hidden) === -1)
    return box + "\n" + hidden;
  if (box) return box;
  if (hidden) return hidden;
  if (state.analyzed)
    return (state.originalBriefText || state.briefText || "").trim();
  return "";
}
/* After a successful debrief the prompt leaves the box (DEVU): the
   verdict, preview, saved brief and approval flows keep the original
   internally. A different new text typed meanwhile is never eaten. */
function clearPromptBoxAfterDebrief(debriefedText){
  var box = $("brief");
  if (!box) return;
  var shown = box.value.trim();
  if (!shown || shown === String(debriefedText || "").trim()){
    box.value = "";
    clearHiddenTranscript("debriefed");
    state.promptClearedAfterDebrief = true;
  } else {
    state.promptClearedAfterDebrief = false;
    scheduleNewEntryCheck("brief", 60);
  }
  renderGate();
}

/* ============ Gate UI ============ */
function renderGate(){
  var boxText = $("brief").value;
  var text = effectiveBriefText();
  var hiddenOnly = !boxText.trim() && !!hiddenTranscriptText();
  var clearedAfter = !boxText.trim() && !hiddenOnly &&
    state.analyzed && state.promptClearedAfterDebrief;
  var res = isUsableRequest(text);
  $("charCount").textContent = (!boxText.trim() && text)
    ? "0 in box · " + text.length.toLocaleString() + " characters " +
      (hiddenOnly ? "in hidden voice transcript" : "debriefed") +
      " · " + res.stats.words + " words"
    : text.length.toLocaleString() + " / " +
      MAX_BRIEF_CHARS.toLocaleString() + " characters · " + res.stats.words + " words";
  syncClearButtons();
  var short = {length:"Length", words:"Words", meaningful:"Meaning", recognized:"Recognised"};
  $("gateRows").innerHTML = res.gates.map(function(g){
    var pct = Math.min(100, Math.round(g.value / g.target * 100));
    return '<div class="gate-row' + (g.pass ? " pass" : "") + '" title="' + esc(g.label) + '">' +
      '<div class="meter"><span class="fill" style="width:' + Math.max(pct,4) + '%"></span></div>' +
      '<b>' + esc(g.display.split(" /")[0]) + '</b>' +
      '<span class="glabel">' + short[g.id] + ' <span class="state">' + (g.pass ? "\u2713" : "\u00b7\u00b7\u00b7") + '</span></span></div>';
  }).join("");
  var msg = $("gateMsg");
  if (!text.trim()){ msg.textContent = "Waiting…"; msg.className = ""; }
  else if (clearedAfter && res.usable){
    msg.textContent = "Debriefed ✓ — verdict below.";
    msg.className = "ok";
  }
  else if (hiddenOnly && res.usable){
    msg.textContent = "Voice ready (hidden) ✓";
    msg.className = "ok";
  }
  else if (res.gibberish){
    msg.textContent = "Not a real message — please use a proper prompt.";
    msg.className = "bad";
  }
  else if (res.usable){ msg.textContent = "Ready \u2713"; msg.className = "ok"; }
  else {
    var failing = res.gates.filter(function(g){return !g.pass;}).map(function(g){return g.label.toLowerCase();});
    msg.textContent = "Needs: " + failing.join(", ") + ".";
    msg.className = "";
  }
  var inFlight = (typeof analyseInFlight !== "undefined" && analyseInFlight);
  var overCap = text.length > MAX_BRIEF_CHARS;
  $("analyzeBtn").disabled = !res.usable || inFlight || overCap;
  var hint = $("debriefHint");
  if (hint){
    hint.textContent = inFlight ? "Debrief running…"
      : overCap ? "Too long — trim to " + MAX_BRIEF_CHARS.toLocaleString() +
          " characters (now " + text.length.toLocaleString() + "). Nothing is cut silently."
      : clearedAfter && res.usable
        ? "Prompt cleared ✓ — paste new or re-run."
      : hiddenOnly && res.usable
        ? "Voice ready (hidden) — press Debrief."
      : res.usable && text.length > 4000
        ? "Long brief — may take longer. Ctrl+Enter."
      : res.usable ? "Ready. Ctrl+Enter to debrief."
      : !text.trim() ? "Paste, speak, or add voice."
      : res.gibberish ? PROPER_PROMPT_MSG
      : "Add more detail — see Signal check.";
  }
  $("analyzeBtn").title = overCap
    ? "Trim the brief to " + MAX_BRIEF_CHARS.toLocaleString() + " characters first"
    : res.usable && !inFlight ? ""
    : inFlight ? "A debrief is already running"
    : res.gibberish ? "Please use a proper prompt / client message first"
    : "Add more detail first — see Signal check";
  if (typeof syncRescanBtn === "function") syncRescanBtn();
  return res;
}

/* Clearing the box clears the debrief: preview returns to its empty
   state, no stale mock site left behind. */
function resetAnalysisToEmpty(keepError){
  /* Invalidate any in-flight health check / AI run so a late answer
     cannot resurrect a debrief the user just cleared. */
  if (typeof analyseRunId !== "undefined") analyseRunId++;
  if (typeof previewRunId !== "undefined") previewRunId++;
  /* Clear during a run cancels it for real: abort the in-flight
     request (retry waits re-check the run id), free the Debrief
     button, and no stale result can land afterwards. */
  if (typeof analyseAbort !== "undefined" && analyseAbort){
    try{ analyseAbort.abort(); }catch(e){} analyseAbort = null; }
  if (typeof previewAbort !== "undefined" && previewAbort){
    try{ previewAbort.abort(); }catch(e){} previewAbort = null; }
  if (typeof stopPreviewTimer === "function") stopPreviewTimer();
  if (typeof analyseInFlight !== "undefined"){
    analyseInFlight = false; analyseRetrying = false; }
  if (typeof hideAnalysing === "function") hideAnalysing();
  state.items = {confirmed:[], unclear:[], missing:[]};
  state.analyzed = false; state.briefText = "";
  state.promptClearedAfterDebrief = false;
  document.body.classList.remove("has-debrief");
  state.answers = {}; state.answerRecords = []; state.originalBriefText = "";
  state.scannedAnswersKey = "[]"; state.lastRescan = null; state.rescanCount = 0;
  state.known = {}; state.typos = [];
  state.approved = false; state.editingId = null; state.clarity = null;
  state.exactClarity = null;
  state.focusPoints = []; state.rejected = [];
  state.aiUsed = false; state.deepUsed = false; state.aiCriteria = null;
  state.aiFlags = null;
  state.lastImageSent = null; state.lastImagesSent = [];
  state.aiBrief = null; state.lastRunSeed = ""; state.previewStale = false;
  state.suggestions = []; state.addedSuggestions = [];
  if (typeof hideNewEntryPopup === "function") hideNewEntryPopup(true);
  if (typeof renderSuggestions === "function") renderSuggestions();
  state.preview = {status:"empty", html:"", meta:null, error:"", runNo:0, redesigns:0, seed:"", retrying:false, versions:[], editCount:0, editing:false};
  if (typeof previewPopupDismissedKey !== "undefined") previewPopupDismissedKey = "";
  if (!keepError) state.analysisError = "";
  state.lastSource = ""; state.detectedArch = ""; state.detectedVar = "";
  $("corrected").value = "";
  $("detectNote").textContent = "";
  $("xrayText").textContent = "Client's exact words — flagged, never rewritten.";
  $("xrayWhy").textContent = "Tap a flagged word for why.";
  $("aiStatus").className = "";
  $("aiStatus").innerHTML = "Fresh AI + preview every Debrief.";
  $("detectNote").textContent = "Debrief a brief first — then you can adjust the site type and style here.";
  $("analyzeBtn").textContent = "Debrief with AI →";
  renderCats();
  renderPreview(true);
  refreshApprovalScopeSoon("reset");
}

/* ============ 2. Demo prompts ============ */
function fillSelect(sel, values){
  values.forEach(function(v){ var o=document.createElement("option"); o.value=v; o.textContent=v; sel.appendChild(o); });
}
fillSelect($("archSel"), Object.keys(ARCHETYPES));
fillSelect($("varSel"), VARIANTS);

function renderDemos(){
  $("demoList").innerHTML = DEMO_PROMPTS.map(function(d, idx){
    return '<li><button type="button" class="sample-btn" data-idx="' + idx + '" ' +
      'aria-label="Load sample request into the input box: ' + esc(d.title) +
        '. It does not start the debrief. ' + esc(d.prompt) + '">' +
      '<span class="n">' + String(idx + 1).padStart(2, "0") + '</span>' +
      '<span class="t">' + esc(d.title) + '</span>' +
      '<span class="k">' + esc(d.tags.join(" · ")) + '</span>' +
      '<span class="p" aria-hidden="true">\u201c' + esc(d.prompt) + '\u201d</span>' +
      '<span class="run-note" aria-hidden="true">Loads into the box — check/edit, then click Debrief</span></button></li>';
  }).join("");
  Array.prototype.forEach.call(document.querySelectorAll(".sample-btn"), function(btn){
    btn.addEventListener("click", function(){
      if (typeof analyseInFlight !== "undefined" && analyseInFlight){
        toast("A debrief is already running — let it finish, or cancel it first.");
        return;
      }
      var d = DEMO_PROMPTS[Number(btn.dataset.idx)];
      /* Load only: never start AI from a sample click. If an older
         verdict is on screen, clear that stale result so it cannot
         look like it belongs to this sample. Attachments, references
         and the optional client/project name stay untouched, ready
         for the user to keep, change or remove before debriefing. */
      if (state.analyzed) resetAnalysisToEmpty();
      clearHiddenTranscript("sample");
      clearStaleWhatsAppStatus();
      var briefBox = $("brief");
      briefBox.value = d.prompt;
      window.__BRIEFREADY_BRIEF_TOUCHED__ = true;
      renderGate();
      refreshApprovalScopeSoon("sample");
      if (typeof scheduleSaveDraft === "function") scheduleSaveDraft();
      var hint = $("debriefHint");
      if (hint) hint.textContent =
        "Sample loaded — check/edit it, then click Debrief with AI. No AI call yet.";
      var status = $("aiStatus");
      if (status){
        status.className = "";
        status.innerHTML = "<b>Sample loaded.</b> Check/edit the prompt, " +
          "then click <b>Debrief with AI</b> when you’re ready.";
      }
      if (typeof collapseSamples === "function") collapseSamples();
      briefBox.focus();
      try{ briefBox.setSelectionRange(briefBox.value.length, briefBox.value.length); }catch(e){}
      toast("Sample loaded — check/edit it, then click Debrief. No AI call yet.");
    });
    btn.addEventListener("keydown", function(e){
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      var btns = Array.prototype.slice.call(document.querySelectorAll(".sample-btn"));
      var i = btns.indexOf(btn) + (e.key === "ArrowDown" ? 1 : -1);
      if (btns[i]) btns[i].focus();
    });
  });
}

/* v85: sample toggle + inline see wiring */
(function(){
  var t=$("samplesToggle");
  if(t) t.addEventListener("click",function(){
    var panel=$("samplesPanel");
    if(panel && panel.hidden) expandSamples(); else collapseSamples();
  });
  var see=$("inlineSeeBtn");
  if(see) see.addEventListener("click",function(){
    if(typeof openPreviewInNewTab==="function") openPreviewInNewTab();
  });
})();

/* ============ 7. Smart analyze: archetype + variant detection ============ */
function hasTerm(lowText, term){
  var escTerm = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(^|[^a-zà-ÿ])" + escTerm + "([^a-zà-ÿ]|$)").test(lowText);
}
var KEY_WEIGHTS = {designer:0.5, photographer:0.5, freelancer:0.5, artist:0.5, app:0.5, studio:0.5, clients:0.5, services:0.5};
function detectArchetype(text){
  var low = " " + text.toLowerCase() + " ", best = "", bestScore = 0;
  Object.keys(ARCHETYPES).forEach(function(a){
    var score = 0;
    ARCHETYPES[a].keys.forEach(function(k){
      if (hasTerm(low, k)) score += k.indexOf(" ") !== -1 ? 2 : (KEY_WEIGHTS[k] || 1);
    });
    if (score > bestScore){ bestScore = score; best = a; }
  });
  return {arch: bestScore ? best : "Portfolio", score: bestScore};
}
function detectVariant(text){
  var low = text.toLowerCase();
  for (var i = 0; i < VARIANT_HINTS.length; i++){
    var hints = VARIANT_HINTS[i][1];
    for (var j = 0; j < hints.length; j++) if (hasTerm(low, hints[j])) return VARIANT_HINTS[i][0];
  }
  return "Minimal";
}
var VAGUE = ["modern","premium","nice","attractive","user-friendly","user friendly","asap","soon","fast","quick","best","amazing","stunning","classy","fancy","simple","clean","elegant","aesthetic","luxury","professional","good","great","beautiful","eye-catching","world-class","cutting-edge"];
var ABUSIVE = ["stupid","idiot","useless","damn","shit","fuck","bloody","nonsense"];
var FEATURES = ["menu","prices","pricing","contact form","contact","gallery","booking","reservations","cart","checkout","login","dashboard","schedule","timings","opening hours","map","location","phone","whatsapp","instagram","resume","projects","services","case studies","testimonials","faq","blog","newsletter","search","filters","payment","upi","delivery","offers","discount","team","about","portfolio","catalogue","charts","alerts","roadmap","progress","showreel","packages","membership","trial","enquiry form","lead form","order"];
var COLOR_DEFS = {
  "olive green":"#5b7c1e","forest green":"#14532d","mint green":"#25e6a3",
  "rose gold":"#e0a387","off white":"#faf7f0","terracotta":"#c65d3b",
  "sage":"#87a878","rust":"#b7410e","amber":"#d97706","sand":"#d6c29a",
  "cyan":"#06b6d4","aqua":"#22d3ee","turquoise":"#14b8a6","teal":"#0d9488",
  "sky blue":"#38bdf8","light blue":"#4fc9ff","dark blue":"#1d4ed8","navy blue":"#1e3a8a",
  "navy":"#1e3a8a","blue":"#2563eb","indigo":"#4f46e5","violet":"#7c3aed",
  "purple":"#9333ea","lavender":"#a78bfa","plum":"#86198f","magenta":"#d946ef",
  "pink":"#ec4899","rose":"#f43f5e","coral":"#ff7f50","peach":"#ff9e5e",
  "red":"#dc2626","maroon":"#7f1d1d","burgundy":"#881337","orange":"#ea580c",
  "yellow":"#eab308","mustard":"#e3a008","gold":"#f2b705","lime":"#84cc16",
  "green":"#16a34a","emerald":"#059669","mint":"#25e6a3","olive":"#7d9b00",
  "brown":"#a34d12","bronze":"#c47b3a","copper":"#b87333","khaki":"#b3ac4e",
  "beige":"#e6cb96","cream":"#fff8e7","ivory":"#fffff0","white":"#ffffff",
  "silver":"#c0c0c0","grey":"#6b7280","gray":"#6b7280","charcoal":"#374151","black":"#111111"
};
var COLORS = Object.keys(COLOR_DEFS);
/* Grow the dictionary from every word list + demo brief, so the typo
   near-miss check and the analysis gate share one vocabulary. */
[VAGUE, ABUSIVE, FEATURES, COLORS].forEach(function(list){
  list.forEach(function(w){ w.split(" ").forEach(function(x){ DICT.add(x); }); });
});
DEMO_PROMPTS.forEach(function(d){ tokenize(d.prompt + " " + d.title).forEach(function(w){ DICT.add(w); }); });
("bhai sir chahiye dikhao dikhana lekin nahi bas rakho naam hai banani jaldi baad batata students liye special sabse main attach raha wahi badi honi sabse pehle dikhe saath bilkul jagah heavy bhi dark overall aaye kal tak budget rupees lakh thousand purpose pages homepage logo title deadline launch audience customers visitors content photos reference inspiration animation layout colour exactly exact confirm approved approval question questions answer answers wedding birthday school college hospital clinic salon bakery jewellery jewelry furniture travel hotel booking tickets courses coaching tuition repair plumbing electrician interior architect lawyer doctor dental pharmacy grocery kirana boutique tailoring printing packaging logistics transport rental property realestate").split(" ").forEach(function(w){ DICT.add(w); });

/* Typo detection: near-miss against the dictionary (edit distance).
   "coffe" -> "coffee", and the corrected word drives detection. */
function editDistance(a, b){
  var m = a.length, n = b.length, prev = [], cur = [], i, j;
  for (j = 0; j <= n; j++) prev[j] = j;
  for (i = 1; i <= m; i++){
    cur[0] = i;
    for (j = 1; j <= n; j++){
      cur[j] = Math.min(prev[j] + 1, cur[j-1] + 1, prev[j-1] + (a[i-1] === b[j-1] ? 0 : 1));
    }
    var t = prev; prev = cur; cur = t;
  }
  return prev[n];
}
var TYPO_PRIORITY = new Set();
Object.keys(ARCHETYPES).forEach(function(a){ ARCHETYPES[a].keys.forEach(function(k){ k.split(" ").forEach(function(w){ TYPO_PRIORITY.add(w); }); }); });
FEATURES.concat(COLORS).forEach(function(w){ w.split(" ").forEach(function(x){ TYPO_PRIORITY.add(x); }); });
function typoCorrection(word){
  if (word.length < 4 || DICT.has(word) || STOP.has(word)) return "";
  if (word.length >= 5 && SUFFIX.test(word)) return "";
  var maxDist = word.length >= 7 ? 2 : 1, best = "", bestDist = 99, bestPrio = false;
  DICT.forEach(function(cand){
    if (Math.abs(cand.length - word.length) > maxDist) return;
    if (cand[0] !== word[0] && editDistance(word, cand) > 1) return;
    var d = editDistance(word, cand);
    if (d === 0 || d > maxDist) return;
    var prio = TYPO_PRIORITY.has(cand);
    if (d < bestDist || (d === bestDist && prio && !bestPrio)){
      best = cand; bestDist = d; bestPrio = prio;
    }
  });
  return best;
}
function findTypos(text){
  var seen = {}, out = [];
  var re = /[A-Za-z][A-Za-z'-]*/g, m;
  while ((m = re.exec(text)) !== null){
    var raw = m[0], word = raw.toLowerCase();
    if (seen[word]) continue;
    if (/^[A-Z][a-z]+$/.test(raw) && m.index > 0) continue;   /* proper noun */
    var fix = typoCorrection(word);
    if (fix){ seen[word] = true; out.push({word:word, correction:fix}); }
  }
  return out;
}
function correctedText(text, typos){
  var out = text;
  typos.forEach(function(t){
    out = out.replace(new RegExp("\\b" + t.word + "\\b", "gi"), t.correction);
  });
  return out;
}
var PURPOSE_OPTIONS = {
  "Coffee & Café":"menu only, online ordering, delivery, table booking, or something else",
  "Restaurant":"menu only, table reservations, online ordering, delivery, or something else",
  "Portfolio":"showcase work, get hired, sell services, or something else",
  "E-commerce":"sell online with checkout, take enquiries, show a catalogue, or something else",
  "SaaS Dashboard":"track metrics, manage users, show reports, or something else",
  "Fitness":"sell memberships, book classes/trials, show schedules, or something else",
  "Agency":"generate leads, showcase case studies, sell services, or something else"
};
var SUBJECTS = ["coffee","cafe","café","restaurant","bakery","portfolio","dashboard","gym","yoga","agency","shop","store","studio"];


/* Negations: "online ordering NAHI chahiye" / "no delivery" must never
   become a confirmed feature or purpose. Rejected items are recorded
   explicitly so the preview and corrected prompt exclude them. */
var REJECTABLE = ["online ordering","ordering","delivery","booking","reservations","cart","checkout","payment","login","blog","newsletter","popups","animation","animations","menu","gallery","whatsapp","contact form"];
function findRejected(text){
  /* Clause-scoped only: a feature is rejected when ITS OWN clause is
     negated. "menu aur prices dikhao, lekin online ordering nahi
     chahiye" rejects ordering alone — menu/prices stay confirmed. */
  var out = [];
  briefClauses(text).forEach(function(clause){
    if (!clauseNegated(clause)) return;
    REJECTABLE.forEach(function(f){
      if (clauseHasFeature(clause, [f]) && out.indexOf(f) === -1 &&
          !out.some(function(o){ return o.indexOf(f) !== -1; }) &&
          !isFalseRejectedClaim(f, text))
        out.push(f);
    });
  });
  return out;
}
function isRejected(term){
  if (state.briefText && isFalseRejectedClaim(term, state.briefText))
    return false;
  return (state.rejected || []).some(function(r){
    return r === term || r.indexOf(term) !== -1 || term.indexOf(r) !== -1;
  });
}
/* Focus points: what the client wants front & centre, with evidence.
   These drive preview layout (product image -> hero, booking -> CTA…). */
function deriveFocusPoints(text){
  var low = text.toLowerCase(), out = [];
  function push(kind, label, phrase, effect){
    if (out.some(function(f){ return f.kind === kind; })) return;
    out.push({kind:kind, label:label, evidence:quoteAround(text, phrase) || ("“" + phrase + "”"), effect:effect});
  }
  var imgPhrase = ["main interest","product ki image","product image","central picture","background image","hero image","attach kar","attached image","first section"].filter(function(x){ return low.indexOf(x) !== -1; })[0];
  if (imgPhrase || (/\b(image|photo|picture)\b/.test(low) && /\b(main|central|hero|first|big|badi|sabse)\b/.test(low)))
    push("product-image","Product image is the main interest", imgPhrase || "image",
      (state.productImages && state.productImages.length) ? "Your attached product image(s) are the central hero picture / gallery in the preview."
                         : "Attach product images above (up to 3) — they become the central hero picture / gallery in the preview.");
  if (/\b(menu)\b/.test(low) && !isRejected("menu"))
    push("menu","Menu front & centre","menu","Menu section leads the preview, prices shown only if confirmed.");
  if (/\b(booking|reservation|trial)\b/.test(low) && !isRejected("booking"))
    push("booking","Booking is the main action", (low.match(/\b(booking|reservation|trial)\b/)||["booking"])[0],
      "Booking call-to-action is prominent in the nav, hero and booking section.");
  if (/\b(gallery|photos|showreel|portfolio|projects)\b/.test(low))
    push("gallery","Work / photos on show", (low.match(/\b(gallery|photos|showreel|portfolio|projects)\b/)||["gallery"])[0],
      "Gallery / projects section is built into the preview.");
  if (/\b(offer|offers|discount|sale)\b/.test(low))
    push("offers","Offers to highlight", (low.match(/\b(offers?|discount|sale)\b/)||["offer"])[0],
      "Offers section appears in the preview; details stay to-be-confirmed until stated.");
  if (/\b(whatsapp|phone|call|contact)\b/.test(low))
    push("contact","Easy to contact", (low.match(/\b(whatsapp|phone|call|contact)\b/)||["contact"])[0],
      "Contact details / enquiry path are surfaced in the preview.");
  if (/\b(dashboard|charts|analytics|metrics)\b/.test(low))
    push("dashboard","Data at a glance", (low.match(/\b(dashboard|charts|analytics|metrics)\b/)||["dashboard"])[0],
      "Dashboard stats + chart lead the preview.");
  if (/\b(cart|checkout|sell online|shop)\b/.test(low) && !isRejected("cart"))
    push("commerce","Selling online", (low.match(/\b(cart|checkout|sell online|shop)\b/)||["shop"])[0],
      "Product cards carry a buy action in the preview.");
  return out.slice(0, 5);
}
function hasProductHeroFocus(){
  return (state.focusPoints || []).some(function(f){ return f.kind === "product-image"; });
}

function quoteAround(text, term){
  var i = text.toLowerCase().indexOf(term.toLowerCase());
  if (i === -1) return "";
  var start = Math.max(0, i - 28), end = Math.min(text.length, i + term.length + 28);
  return "“…" + text.slice(start, end).trim() + "…”";
}

/* ============ X-ray: the original sentence, every word flagged ============ */
function renderXray(){
  /* Judged text = the client's exact original words, in full, even
     though the prompt box clears after debrief and a rescan sends
     original+answers. Never the rescan composite, never clipped. */
  var text = state.originalBriefText || state.briefText;
  if (!text) return;
  /* Flags come from the AI debrief only — nothing is flagged locally. */
  var flags0 = state.aiFlags || {vague:[], abusive:[], typos:[]};
  var typoMap = {};
  (flags0.typos || []).forEach(function(t){ typoMap[t.word] = t.correction; });
  var vagueSet = new Set((flags0.vague || []).map(function(w){ return String(w).toLowerCase(); }));
  var abusiveSet = new Set((flags0.abusive || []).map(function(w){ return String(w).toLowerCase(); }));
  var rejectedWords = new Set();
  (state.rejected||[]).forEach(function(r){String(r).toLowerCase().split(/[^a-z0-9]+/).forEach(function(w){if(w.length>=3)rejectedWords.add(w);});});
  ["nahi","nahin","not","never","without","bina","mat"].forEach(function(w){rejectedWords.add(w);});
  var confirmedWords = new Set();
  confirmedItems().forEach(function(it){
    String(it.quote || "").toLowerCase().replace(/[“”"']/g, " ").split(/[^a-zà-ÿ0-9]+/)
      .forEach(function(w){ if (w.length >= 3 && !STOP.has(w) && !rejectedWords.has(w) && ["kuch","baaki","sab","bhai","bas","jaldi","modern","premium"].indexOf(w)===-1) confirmedWords.add(w); });
  });
  var flags = [], html = "", last = 0, m;
  var re = /[A-Za-z][A-Za-z'-]*|\d[\d,]*%?/g;
  while ((m = re.exec(text)) !== null){
    html += esc(text.slice(last, m.index));
    var raw = m[0], word = raw.toLowerCase(), cls = "", why = "";
    if (abusiveSet.has(word)){
      cls = "x-abusive";
      why = "<b>“" + esc(raw) + "” — abusive (AI-flagged).</b> Crossed out in red; it never goes into the brief or the corrected prompt.";
    } else if (typoMap[word]){
      cls = "x-typo";
      why = "<b>“" + esc(raw) + "” — possible typo (AI-flagged).</b> Did you mean “" + esc(typoMap[word]) +
            "”? The client still confirms it in Ask below.";
    } else if (vagueSet.has(word)){
      cls = "x-vague";
      why = "<b>“" + esc(raw) + "” — vague (AI-flagged).</b> It can mean anything, so it becomes a question: ask for a reference that shows what they mean.";
    } else if (rejectedWords.has(word)){
      cls = "x-rejected";
      why = "<b>“" + esc(raw) + "” — not included.</b> Client said no to this; it stays out of the build.";
    } else if (confirmedWords.has(word)){
      cls = "x-confirmed";
      why = "<b>“" + esc(raw) + "” — confirmed.</b> It sits inside an exact quote the AI evidence-checked, so it is safe to build on.";
    }
    if (cls){
      var idx = flags.length;
      flags.push(why);
      html += '<button type="button" class="xw ' + cls + '" data-flag="' + idx + '" ' +
              'aria-label="' + esc(raw) + ' — tap for why">' + esc(raw) + '</button>';
    } else {
      html += esc(raw);
    }
    last = m.index + raw.length;
  }
  html += esc(text.slice(last));
  var xrayEl = $("xrayText");
  xrayEl.hidden = false;
  xrayEl.style.maxHeight = "none";
  xrayEl.style.overflow = "visible";
  xrayEl.style.whiteSpace = "normal";
  xrayEl.innerHTML = "“" + html + "”";
  $("xrayWhy").innerHTML = "<b>" + vagueSet.size + " vague · " + abusiveSet.size + " abusive · " +
    Object.keys(typoMap).length + " typo" + (Object.keys(typoMap).length === 1 ? "" : "s") +
    " (AI-flagged).</b> Tap any flagged word to see why.";
  Array.prototype.forEach.call(document.querySelectorAll("#xrayText .xw"), function(btn){
    function show(){ $("xrayWhy").innerHTML = flags[Number(btn.dataset.flag)]; }
    btn.addEventListener("click", show);
    btn.addEventListener("mouseenter", show);
    btn.addEventListener("focus", show);
  });
}

/* ============ Clarity /100 (PPT slide 5) ============ */
/* v89 one-source confirmed list: rejected features are NOT confirmed
   items. They travel separately (state.rejected -> prompt "do NOT
   include", client payload "Not included", baseline.rejected), so the
   verdict count, listed rows, prompt list, preview/handoff payloads
   and clarity all count this exact list and can never diverge. */
function confirmedItems(){
  return ((state.items && state.items.confirmed) || []).filter(function(i){
    return i && !i.rejected && String(i.text || "").trim();
  });
}
function confirmedCount(){ return confirmedItems().length; }
/* "No logo yet" is a missing/to-confirm state, never a logo value. */
function isMissingLogoValue(v){
  var t = String(v == null ? "" : v).toLowerCase().trim();
  if (!t) return false;
  if (/attached|provided|file|uploaded|sent|ready hai|logo hai\b/.test(t) &&
      !/\b(no|not|nahi|nahin|yet|later|baad)\b/.test(t)) return false;
  return /\b(no|not|none|without|bina)\b[^.!?]{0,24}\blogo\b/.test(t) ||
    /\blogo\b[^.!?]{0,24}\b(nahi|nahin|not|yet|later|baad|pending|missing|unavailable|ready nahi)\b/.test(t) ||
    /^(no|nahi|nahin|not yet|abhi nahi|later|baad mein|baad me)\b/.test(t) && /logo|yet|abhi|baad/.test(t);
}
/* v91: an explicitly saved "no logo yet / logo nahi hai / later"
   answer to the logo question IS an accepted answer — the question
   closes and never re-asks. It is still NOT a logo value:
   essentialValue("logo") stays empty and prompt/blueprint keep the
   honest labelled-placeholder line. Only a logo-question record
   counts; a bare "later" to any other question stays a non-answer. */
function isNoLogoAnswerValue(v){
  var t = String(v == null ? "" : v).toLowerCase().trim()
    .replace(/[.!?]+$/, "").trim();
  if (!t) return false;
  if (isMissingLogoValue(t)) return true;
  return /^(no|nahi|nahin|none|nope|not yet|abhi nahi|nahi hai|nahin hai|later|baad mein|baad me|baad|pending|logo later|logo baad mein|logo baad me)$/.test(t);
}
function isAcceptedNoLogoRecord(r){
  if (!r || !isNoLogoAnswerValue(r.answer)) return false;
  return r.key === "logo" || /\blogo\b/i.test(String(r.q || ""));
}
function logoAnswerAccepted(){
  /* v92: check RAW records, not quality/repeat-filtered ones — an
     existing session may already hold "No logo yet" on record (even
     saved repeatedly under v90); that alone hides the question,
     no rescan needed. */
  if ((state.answerRecords || []).some(isAcceptedNoLogoRecord)) return true;
  var dict = state.answers || {};
  return Object.keys(dict).some(function(k){
    return (k === "logo" || /logo/i.test(k)) && isNoLogoAnswerValue(dict[k]);
  });
}
function isLogoQuestionItem(it){
  return !!it && (it.key === "logo" ||
    /\blogo\b/i.test(String(it.q || "") + " " + String(it.text || "")));
}
if (typeof window !== "undefined")
  window.__BRIEFREADY_NO_LOGO_ACCEPTED__ = isAcceptedNoLogoRecord;
function answerRecordsText(){
  var parts = [];
  qualityAnswerRecords(state.answerRecords || []).forEach(function(r){
    parts.push(String(r.q || "") + " " + String(r.answer || ""));
  });
  Object.keys(state.answers || {}).forEach(function(k){
    parts.push(k + " " + String(state.answers[k] || ""));
  });
  return parts.join(" · ");
}
function knownLocationValue(){
  if (state.known && String(state.known.location || "").trim())
    return String(state.known.location).trim();
  var found = "";
  qualityAnswerRecords(state.answerRecords || []).forEach(function(r){
    if (!found && /location|address|city|map|kahan|address kya/i.test(
        String(r.key || "") + " " + String(r.q || "")) &&
        String(r.answer || "").trim())
      found = String(r.answer).trim();
  });
  if (found) return found;
  var dict = state.answers || {};
  var keys = Object.keys(dict).filter(function(k){
    return /location|address|city/i.test(k) && String(dict[k] || "").trim();
  });
  return keys.length ? String(dict[keys[0]]).trim() : "";
}
/* v89 clause-scoped negation: "menu aur prices dikhao, lekin online
   ordering nahi chahiye" — menu/prices sit in a positive clause before
   lekin/but and stay confirmed; only the feature inside the negated
   clause (online ordering) is rejected. A negation never reaches
   across lekin/but/comma/aur into a neighbouring clause. */
var FEATURE_ALIASES = [
  ["online ordering", ["online ordering","order online","ordering"]],
  ["menu", ["menu"]], ["prices", ["prices","price list","pricing","price"]],
  ["delivery", ["home delivery","delivery"]],
  ["booking", ["table booking","booking","reservations","reservation","book a table"]],
  ["payment", ["online payment","payment gateway","payment","upi"]],
  ["cart", ["shopping cart","cart"]], ["checkout", ["checkout"]],
  ["login", ["login","sign up","signup","accounts"]],
  ["blog", ["blog"]], ["newsletter", ["newsletter"]],
  ["gallery", ["photo gallery","gallery"]],
  ["contact form", ["contact form"]], ["whatsapp", ["whatsapp"]],
  ["location", ["google map","location","address","map"]],
  ["hours", ["opening hours","hours","timings"]],
  ["logo", ["logo"]], ["dashboard", ["dashboard"]],
  ["search", ["search"]], ["filters", ["filters","filter"]]
];
function briefClauses(text){
  return String(text || "")
    .split(/[.!?\u0964\n;\u2022\u00b7]+|,\s*|\s+\b(?:and|aur|but|lekin)\b\s+/i)
    .map(function(c){ return c.trim(); }).filter(Boolean);
}
function featureAliasesFor(name){
  var n = String(name || "").toLowerCase()
    .replace(/^include:\s*/, "").replace(/^rejected[^:]*:\s*/, "").trim();
  for (var i = 0; i < FEATURE_ALIASES.length; i++){
    var canon = FEATURE_ALIASES[i][0], aliases = FEATURE_ALIASES[i][1];
    if (n === canon || aliases.some(function(a){
      return n.indexOf(a) !== -1; })) return aliases;
  }
  var toks = n.split(/[^a-z]+/).filter(function(w){
    return w.length > 3 && ["with","section","page","include","feature"].indexOf(w) === -1;
  });
  return toks.length ? toks : (n ? [n] : []);
}
function clauseHasFeature(clause, aliases){
  var low = " " + String(clause || "").toLowerCase() + " ";
  return aliases.some(function(a){ return low.indexOf(a) !== -1; });
}
function clauseNegated(clause){
  return /\b(no|not|never|without|bina|nahi|nahin|mat|don't|dont|do not|remove|removed|exclude|excluded|band karo|hata do)\b/i
    .test(String(clause || ""));
}
function featureMentionStatus(name, text){
  var aliases = featureAliasesFor(name);
  var clauses = briefClauses(text);
  var contrast = String(text || "").split(/\b(?:lekin|but)\b/i);
  var beforeContrast = contrast.length > 1 ? contrast[0] : "";
  var positive = false, negated = false, positiveBeforeContrast = false;
  clauses.forEach(function(c){
    if (!clauseHasFeature(c, aliases)) return;
    if (clauseNegated(c)) negated = true;
    else if (!/\?|\bmaybe\b|\bshayad\b/i.test(c)) positive = true;
  });
  if (beforeContrast && briefClauses(beforeContrast).some(function(c){
    return clauseHasFeature(c, aliases) && !clauseNegated(c);
  })) positiveBeforeContrast = true;
  return {positive:positive, negated:negated,
          positiveBeforeContrast:positiveBeforeContrast,
          clash:positive && negated};
}
function isFalseRejectedClaim(name, text){
  var st = featureMentionStatus(name, text);
  return st.positive && !st.negated;
}
function isFalseContradictionClaim(claim, text){
  var low = String(claim || "").toLowerCase();
  if (!/reject|contradict|conflict|both|nahi|not wanted|do not include|versus|\bvs\b/.test(low))
    return false;
  var mentioned = FEATURE_ALIASES.filter(function(pair){
    return pair[1].some(function(a){ return low.indexOf(a) !== -1; });
  }).map(function(pair){ return pair[0]; });
  if (!mentioned.length) return false;
  var statuses = mentioned.map(function(name){
    return featureMentionStatus(name, text);
  });
  if (statuses.some(function(st){ return st.clash; })) return false;
  /* Every mentioned feature has one clean status (menu YES in its
     clause, ordering NO in its own) — that is a clear instruction,
     not a contradiction, however the model phrased it. */
  return statuses.some(function(st){ return st.positive && !st.negated; }) &&
    statuses.every(function(st){ return !(st.positive && st.negated); });
}
function essentialValue(key){
  if (key === "location") return knownLocationValue();
  var ans = state.answers[key];
  if (key === "logo"){
    if (state.known.logo && /^attached/i.test(state.known.logo))
      return state.known.logo;
    if (isMissingLogoValue(ans) || isMissingLogoValue(state.known.logo) ||
        isMissingLogoValue(answerRecordsText().match(/[^·]*logo[^·]*/i)?.[0] || ""))
      return "";
  }
  if (ans && isQualityAnswer(ans)) return ans;
  if (state.known[key]) return state.known[key];
  return "";
}
function essentialKnown(key){
  if (key === "logo" && logoAnswerAccepted()) return true;
  if (essentialValue(key)) return true;
  return state.items.confirmed.concat(state.items.unclear, state.items.missing)
    .some(function(i){ return i.key === key && i.done; });
}
/* An item only counts as ANSWERED when the client's answer text is on
   record (or the value is known from the brief itself). A bare tick is
   bookkeeping, not information (v57): ticked-but-unanswered essentials
   earn partial credit, ticked vague/abusive/typo words keep half their
   penalty, and ticks alone can never push clarity over the build gate —
   the gate needs real answers (or a brief that was already clear). */
function itemAnswerRecord(it){
  if (!it) return null;
  var nq = normQuestion(it.q || "");
  var found = null;
  (state.answerRecords || []).forEach(function(r){
    if ((it.key && r.key === it.key) ||
        (nq && normQuestion(r.q) === nq)) found = r;
  });
  return found;
}
function itemAnswered(it){
  if (!it) return false;
  /* v91: saved "no logo yet" settles the logo item (value stays
     empty — see essentialValue), so it counts as answered. */
  if ((it.key === "logo" || /\blogo\b/i.test(String(it.q || ""))) &&
      logoAnswerAccepted()) return true;
  if (it.key && essentialValue(it.key)) return true;
  var rec = itemAnswerRecord(it);
  return !!rec && qualityAnswerRecords(state.answerRecords).indexOf(rec) !== -1;
}
/* Ticked only because a junk answer was saved against it: that tick
   earns no clarity credit at all (unlike a deliberate manual tick). */
function itemHasJunkAnswer(it){
  var rec = itemAnswerRecord(it);
  return !!rec && !itemAnswered(it);
}
/* v89 gate: clarity caps at 69 (below the 70 build gate) while ANY
   must-missing item is open — budget / deadline / location / CTA
   (purpose) / logo / title / pages, or any must-ask question. Other
   open unclear/missing (incl. vague words) cap at 97. 100 ONLY when
   nothing vague/unclear/missing is open at all. Extends the old
   94/97 caps: must-ask open can no longer clear the gate. */
function clarityCapForOpen(){
  var openMust = false, openAny = false;
  var mustTopic = /budget|deadline|launch date|\bdate\b|location|address|\bmap\b|purpose|main action|\bcta\b|call to action|logo|title|business name|site name|\bpages?\b/i;
  ["unclear","missing"].forEach(function(cat){
    (state.items[cat] || []).forEach(function(i){
      if (itemIsAnsweredOpen(i)) return;
      openAny = true;
      if (i.noAsk) return;
      if (i.priority === "must" ||
          mustTopic.test(String(i.key || "") + " " + String(i.text || "") +
                         " " + String(i.q || "")))
        openMust = true;
    });
  });
  if (state.analyzed && ESSENTIALS.some(function(k){
    /* v91: accepted "no logo yet" alone never blocks the cap. */
    if (k === "logo" && logoAnswerAccepted()) return false;
    return !essentialValue(k);
  })) openMust = true;
  if (state.analyzed && !knownLocationValue()){
    var arch = state.detectedArch || "";
    try{
      var sel = document.getElementById("archSel");
      if (sel && sel.value) arch = sel.value;
    }catch(e){}
    var confirmedText = confirmedItems().map(function(i){ return i.text; })
      .join(" ").toLowerCase();
    if (/coffee|restaurant|fitness/i.test(arch) &&
        !/location|address|google map|directions/.test(confirmedText))
      openMust = true;
  }
  return openMust ? 69 : openAny ? 97 : 100;
}
function computeClarity(ignoreTicks){
  var all = confirmedItems().concat(state.items.unclear, state.items.missing);
  if (!state.analyzed || !all.length) return null;
  var confirmedPts = 45 * Math.min(confirmedCount(), 4) / 4;
  var essentialScore = 0;
  ESSENTIALS.forEach(function(key){
    if (essentialValue(key) ||
        (key === "logo" && logoAnswerAccepted())) essentialScore += 1;
    else if (!ignoreTicks){
      var doneItem = state.items.confirmed.concat(state.items.unclear, state.items.missing)
        .filter(function(i){ return i.key === key && i.done; })[0];
      if (doneItem)
        essentialScore += itemAnswered(doneItem) ? 1
          : itemHasJunkAnswer(doneItem) ? 0 : 0.35;
    }
  });
  var essentialPts = 35 * essentialScore / ESSENTIALS.length;
  function penalty(prefix, per, cap){
    var n = 0;
    state.items.unclear.forEach(function(i){
      if (i.key.indexOf(prefix) !== 0) return;
      if (!i.done || ignoreTicks || itemHasJunkAnswer(i)) n += 1;
      else if (!itemAnswered(i)) n += 0.5; /* ticked, not answered: half */
    });
    return Math.min(cap, n * per);
  }
  var languagePts = Math.max(0, 20 - penalty("vague-", 3, 9) -
    penalty("abusive-", 5, 10) - penalty("typo-", 2, 6));
  var score = Math.max(0, Math.min(100,
    Math.round(confirmedPts + essentialPts + languagePts)));
  /* Hard rule: if the brief on its own (ticks ignored) is below the
     gate and no client answer is on record, ticks cannot unlock it. */
  if (!ignoreTicks && score >= BUILD_GATE &&
      !qualityAnswerCount() &&
      computeClarity(true) < BUILD_GATE)
    score = BUILD_GATE - 1;
  return Math.min(score, clarityCapForOpen());
}
function freshClarity(){
  /* v76: clarity is derived from the verdict on screen, never a
     stale cached number. Any render path (fresh debrief, reopen,
     rescan, redesign) that runs before updateScore still sees the
     real score — 94/100 can never print as DRAFT. */
  if (!state.analyzed) return state.clarity;
  var c = computeClarity();
  if (c !== null) state.clarity = c;
  return state.clarity;
}
function exportUnlocked(){
  var score = freshClarity();
  return score !== null && score >= BUILD_GATE && clarityCapForOpen() >= BUILD_GATE;
}
/* v75: ONE gate state everywhere (clean prompt, export bar, handoff).
   >=70 without approval is UNLOCKED, never "DRAFT — no build". */
function gateHeaderLine(){
  var score = freshClarity();
  if (state.approved) return "\u2713 Client approved \u2014 ready to build.";
  if (score !== null && score >= BUILD_GATE)
    return "\u2713 Unlocked by clarity (" + score + "/100 clears the " +
      BUILD_GATE + " gate) \u2014 client approval still pending. " +
      "Send the approval link before final build.";
  return "DRAFT \u2014 not approved yet. Clarity " +
    (score === null ? "not scored" : score + "/100") + " is below the " +
    BUILD_GATE + " gate. No clarity, no build.";
}

/* ============ Prioritised questions + answers + approval ============ */
/* v79 question dedupe (Ask + approval + handoff + client view):
   the AI can ask one thing three ways (unknowns + missing +
   questions), e.g. two budget/deadline/logo asks with different
   wording. Exact-text dedupe was not enough. A question is a
   duplicate when the normalized text matches, OR both carry the
   same singular topic key (budget, deadline, logo, pages, title,
   purpose, audience, content, reference, site type, style), OR
   the topic is detected from the wording itself, OR the content
   words overlap strongly (paraphrase). Distinct sub-questions
   (menu prices vs membership prices) keep distinct keys/words
   and survive. Must-ask copy wins; ties keep the fuller wording. */
var SINGULAR_QUESTION_KEYS = ["logo","title","purpose","pages","date",
  "budget","audience","content","reference","site-type","style"];
function questionTopicKey(it){
  var key = String((it && it.key) || "").toLowerCase()
    .replace(/^(vague|scope|item|answer)-/, "").trim();
  if (SINGULAR_QUESTION_KEYS.indexOf(key) !== -1) return key;
  var q = " " + String((it && (it.q || it.text)) || "").toLowerCase() + " ";
  if (/\bbudget\b|kharcha kitna|kitna kharcha/.test(q)) return "budget";
  if (/\bdeadline\b|exact date|by what date|kab tak (chahiye|live|ready)|launch date/.test(q)) return "date";
  if (/\blogo\b/.test(q) && /(ready|file|provide|bhej|attach|hai kya|available)/.test(q)) return "logo";
  if (/(which|what|kaun se|kaunsi) pages?\b|page list|pages? (chahiye|honge|rakhein)/.test(q)) return "pages";
  if (/(business|site|cafe|restaurant|shop|gym) (ka )?name\b|naam kya|exact name|business name|site name/.test(q)) return "title";
  if (/\bpurpose\b|main goal|primary goal|kis liye (hai|chahiye)|goal kya/.test(q)) return "purpose";
  if (/target audience|audience kaun|kis ke liye|customers? kaun/.test(q)) return "audience";
  if (/reference (site|link)|inspiration|example site|koi site.*pasand/.test(q)) return "reference";
  if (/site type|business type|kis type ki (website|site)/.test(q)) return "site-type";
  if (/style direction|design style|look and feel|style kaisa/.test(q)) return "style";
  if (/(text|photos?|content).*(provide|ready|bhej|doge|milega)|content.*(ready|provide)/.test(q)) return "content";
  return "";
}
function questionContentWords(q){
  var stop = {the:1,a:1,an:1,and:1,or:1,of:1,to:1,for:1,in:1,on:1,is:1,
    are:1,what:1,which:1,please:1,confirm:1,could:1,you:1,your:1,we:1,
    do:1,does:1,will:1,should:1,hai:1,hain:1,kya:1,kitna:1,kitni:1,
    kab:1,kaun:1,kar:1,karo:1,ke:1,ka:1,ki:1,mein:1,me:1,se:1,bhi:1,
    chahiye:1,rakhein:1,rakhna:1,batao:1,batayein:1,dena:1,dijiye:1};
  var seen = {}, out = [];
  String(q || "").toLowerCase().replace(/[^a-z0-9\u0900-\u097f\s]/g, " ")
    .split(/\s+/).forEach(function(w){
      if (!w || w.length < 3 || stop[w]) return;
      var stem = w.replace(/(ing|edly|ed|es|s)$/, function(m, suf, off){
        return off >= 3 ? "" : m; });
      if (stem.length < 3 || seen[stem]) return;
      seen[stem] = true; out.push(stem);
    });
  return out;
}
function questionsAreDuplicates(a, b){
  var qa = String((a && (a.q || a.text)) || ""), qb = String((b && (b.q || b.text)) || "");
  var na = qa.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, " ").replace(/\s+/g, " ").trim();
  var nb = qb.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, " ").replace(/\s+/g, " ").trim();
  if (na && na === nb) return true;
  var ka = questionTopicKey(a), kb = questionTopicKey(b);
  if (ka && kb && ka === kb) return true;
  var wa = questionContentWords(qa), wb = questionContentWords(qb);
  if (wa.length < 2 || wb.length < 2) return false;
  var setB = {}; wb.forEach(function(w){ setB[w] = true; });
  var common = wa.filter(function(w){ return setB[w]; }).length;
  var jaccard = common / (wa.length + wb.length - common);
  var containment = common / Math.min(wa.length, wb.length);
  return jaccard >= 0.55 || (containment >= 0.8 && common >= 3);
}
function dedupeQuestionItems(items){
  var out = [];
  (items || []).forEach(function(it){
    if (!it || !(it.q || it.text)) return;
    for (var i = 0; i < out.length; i++){
      if (questionsAreDuplicates(out[i], it)){
        /* Keep the fuller wording at the same priority. */
        var keptQ = String(out[i].q || out[i].text || "");
        var newQ = String(it.q || it.text || "");
        if (out[i].priority === it.priority && newQ.length > keptQ.length)
          out[i] = it;
        return;
      }
    }
    out.push(it);
  });
  return out;
}
window.__BRIEFREADY_DEDUPE_QUESTIONS__ = dedupeQuestionItems;
/* v90 dedupe verdict lists + answered leaves open counts */
function itemTopic(it){ return questionTopicKey(it) || String((it&&it.key)||"").replace(/^(vague|abusive|typo)-/,""); }
function dedupeVerdictLists(confirmed,unclear,missing){
  function dedupe(list){
    var out=[];
    (list||[]).forEach(function(it){
      if(!it||!String(it.text||"").trim())return;
      var dup=out.filter(function(o){return questionsAreDuplicates(o,it)||
        (itemTopic(o)&&itemTopic(o)===itemTopic(it)&&/^(date|budget|logo|title|purpose|pages|audience|content|reference|site-type|style)$/.test(itemTopic(it)));})[0];
      if(dup){ if(it.priority==="must")dup.priority="must"; if(!dup.q&&it.q)dup.q=it.q; return; }
      out.push(it);
    }); return out;
  }
  unclear=dedupe(unclear); missing=dedupe(missing);
  /* same topic in unclear+missing: keep must/missing one only */
  missing=missing.filter(function(m){ return !unclear.some(function(u){
    return itemTopic(m)&&itemTopic(m)===itemTopic(u)&&/^(date|budget|logo|title|purpose|pages)$/.test(itemTopic(m));});});
  var seenC={}; confirmed=(confirmed||[]).filter(function(it){
    var k=String(it.text||"").toLowerCase().replace(/\s+/g," ").trim();
    if(!k||seenC[k])return false; seenC[k]=1;
    /* vague style word is not confirmed scope while vague item open */
    if(/^style mentioned:/i.test(it.text)&&unclear.some(function(u){return /^vague-/.test(u.key||"")&&String(it.text).toLowerCase().indexOf(String(u.key).slice(6))!==-1;}))return false;
    return true;});
  return {confirmed:confirmed,unclear:unclear,missing:missing};
}
function answeredTopics(){
  var set={};
  qualityAnswerRecords(state.answerRecords||[]).forEach(function(r){
    var t=questionTopicKey(r)||String(r.key||""); if(t)set[t]=r;
    set[normQuestion(r.q)]=r;
  });
  if(logoAnswerAccepted())set.logo=true;
  return set;
}
function itemIsAnsweredOpen(it){
  if(!it)return false;
  /* v92: accepted no-logo answer closes every logo item at once. */
  if(isLogoQuestionItem(it)&&logoAnswerAccepted())return true;
  if(it.done&&itemAnswered(it))return true;
  var set=answeredTopics();
  if(set[normQuestion(it.q||"")])return true;
  var t=itemTopic(it);
  if(t&&set[t]&&/^(date|budget|logo|title|purpose|pages|audience|content|reference|site-type|style)$/.test(t))
    return true;
  return false;
}
function openItems(cat){ return (state.items[cat]||[]).filter(function(i){return !itemIsAnsweredOpen(i);}); }
function openCount(cat){ return openItems(cat).length; }
window.__BRIEFREADY_OPEN_COUNT__=openCount;
function openQuestions(){
  var sorted = state.items.unclear.concat(state.items.missing)
    .filter(function(i){
      return !itemIsAnsweredOpen(i) && !i.noAsk && i.q;
    })
    .sort(function(a, b){
      return (a.priority === "must" ? 0 : 1) - (b.priority === "must" ? 0 : 1);
    });
  return dedupeQuestionItems(sorted);
}
/* ============ Answers on record + Rescan verdict ============
   Every saved answer stays visible below the open questions (editable).
   Typing an answer — or saving / editing one — enables "Rescan verdict"
   as soon as it differs from the answers the last debrief/rescan used.
   Rescan is a FRESH AI analyze of the ORIGINAL prompt with the answers
   appended as labelled client answers; the new verdict/clarity replaces
   the old one, the clarity delta vs the previous score is shown, and
   the preview popup regenerates fresh (same automatic preview call as
   a debrief). Answers are never wiped by a rescan. */
function normQuestion(q){
  return String(q || "").toLowerCase().replace(/\s+/g, " ").trim();
}
function answerRecordsKey(records){
  return JSON.stringify((records || []).map(function(r){
    return [normQuestion(r.q), r.answer];
  }));
}
function rebuildAnswersDict(){
  var dict = {};
  qualityAnswerRecords(state.answerRecords).forEach(function(r, i){
    dict[r.key || ("answer-" + (i + 1))] = r.answer;
  });
  state.answers = dict;
}
function recordAnswer(key, q, answer){
  var nq = normQuestion(q), found = null;
  state.answerRecords.forEach(function(r){
    if (normQuestion(r.q) === nq) found = r;
  });
  if (found){ found.answer = answer; if (key) found.key = key; }
  else state.answerRecords.push({key:key || "", q:q || "", answer:answer});
  rebuildAnswersDict();
  if (typeof scheduleSaveDraft === "function") scheduleSaveDraft();
}
/* Answers typed but not saved yet (open questions + edits to answers
   on record). Typing alone enables Rescan; clicking it collects these. */
function pendingAnswerInputs(){
  var out = [];
  Array.prototype.forEach.call(document.querySelectorAll("[data-answer-for]"), function(inp){
    var val = inp.value.trim();
    if (!val) return;
    var it = findItem(Number(inp.dataset.answerFor));
    if (it) out.push({key:it.key || "", q:it.q || it.text, answer:val});
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-edit-answer]"), function(inp){
    var rec = state.answerRecords[Number(inp.dataset.editAnswer)];
    if (!rec) return;
    var val = inp.value.trim();
    if (val && val !== rec.answer)
      out.push({key:rec.key, q:rec.q, answer:val});
  });
  return out;
}
/* How many answers are new/changed vs the set the last debrief or
   rescan actually used (state.scannedAnswersKey). 0 = Rescan disabled. */
function changedAnswerCount(){
  var baseline = {};
  try{
    JSON.parse(state.scannedAnswersKey || "[]").forEach(function(pair){
      baseline[pair[0]] = pair[1];
    });
  }catch(e){}
  var counted = {}, seen = {}, count = 0;
  qualityAnswerRecords(state.answerRecords).forEach(function(r){
    var nq = normQuestion(r.q);
    seen[nq] = r.answer;
    if (baseline[nq] !== r.answer){ counted[nq] = true; count++; }
  });
  /* Pending answers count only if they pass the quality gate, judged
     together with the answers already on record (repeat rule). */
  var pending = pendingAnswerInputs();
  var qualityPending = qualityAnswerRecords(
    state.answerRecords.concat(pending)).slice(
      qualityAnswerRecords(state.answerRecords).length);
  qualityPending.forEach(function(pa){
    var nq = normQuestion(pa.q);
    if (counted[nq] || seen[nq] === pa.answer || baseline[nq] === pa.answer)
      return;
    counted[nq] = true; seen[nq] = pa.answer; count++;
  });
  return count;
}
function clarityDeltaText(d){
  return d > 0 ? "+" + d : d < 0 ? String(d) : "\u00b10";
}
function renderClarityDelta(){
  var el = $("clarityDelta");
  if (!el) return;
  var r = state.lastRescan;
  if (!r){
    el.hidden = true; el.textContent = ""; el.className = "clarity-delta";
    return;
  }
  el.hidden = false;
  el.className = "clarity-delta " + (r.delta > 0 ? "up" : r.delta < 0 ? "down" : "flat");
  el.textContent = "Rescan: clarity " + r.from + " \u2192 " + r.to +
    " (" + clarityDeltaText(r.delta) + ") with " + r.count +
    " client answer" + (r.count === 1 ? "" : "s");
}
function syncRescanBtn(){
  var btn = $("rescanBtn"), note = $("rescanNote");
  if (!btn || !note) return;
  var inFlight = (typeof analyseInFlight !== "undefined" && analyseInFlight);
  var changed = state.analyzed ? changedAnswerCount() : 0;
  btn.disabled = !state.analyzed || inFlight || !changed;
  btn.textContent = inFlight
    ? "Rescanning verdict\u2026" : "Rescan verdict with answers \u21bb";
  btn.title = btn.disabled
    ? (inFlight ? "A debrief/rescan is already running"
       : "Answer at least one question above to enable Rescan")
    : "Fresh AI verdict from the original prompt + your answers";
  var junkPending = state.analyzed && !changed &&
    pendingAnswerInputs().some(function(pa){ return !isQualityAnswer(pa.answer); });
  note.textContent = junkPending
    ? JUNK_ANSWER_MSG
    : inFlight
    ? "AI is rescanning the original prompt + your answers \u2014 the new verdict, clarity and a fresh preview replace the old ones."
    : !state.analyzed
      ? "Debrief a brief first \u2014 then answering a question unlocks Rescan."
      : changed
        ? changed + " new/changed answer" + (changed === 1 ? "" : "s") +
          " ready \u2014 Rescan sends the original prompt + these answers to AI and re-scores clarity (it can go up or down)."
        : state.lastRescan
          ? "Verdict is up to date with these answers (last rescan " +
            state.lastRescan.from + " \u2192 " + state.lastRescan.to + ", " +
            clarityDeltaText(state.lastRescan.delta) +
            "). Add or edit an answer to rescan again."
          : "Answer at least one question above \u2014 typing or saving an answer enables Rescan.";
}
function renderAnswered(){
  var box = $("answeredList");
  if (!box) return;
  if (!state.answerRecords.length){ box.innerHTML = ""; return; }
  box.innerHTML = '<h4 class="answered-head">Client answers on record <span>' +
    state.answerRecords.length + '</span></h4>' +
    state.answerRecords.map(function(r, i){
      var counts = qualityAnswerRecords(state.answerRecords).indexOf(r) !== -1;
      return '<div class="answered-row"><p><span class="answered-q">' +
        esc(displayQuestion(r.q)) + '</span>' +
        (counts ? "" : ' <span class="hint-line">— not counted toward clarity; replace with the client\'s real answer</span>') +
        '</p>' +
        '<div class="q-answer">' +
          '<input type="text" autocomplete="off" data-edit-answer="' + i + '" value="' + esc(r.answer) +
            '" aria-label="Edit answer: ' + esc(r.q) + '">' +
          '<button type="button" data-save-edited-answer="' + i + '">Update</button>' +
        '</div></div>';
    }).join("");
  Array.prototype.forEach.call(box.querySelectorAll("[data-save-edited-answer]"), function(btn){
    btn.addEventListener("click", function(){
      saveEditedAnswer(Number(btn.dataset.saveEditedAnswer));
    });
  });
  Array.prototype.forEach.call(box.querySelectorAll("[data-edit-answer]"), function(inp){
    inp.addEventListener("input", function(){
      syncRescanBtn();
      scheduleNewEntryCheck("answers");
    });
    inp.addEventListener("paste", function(){ scheduleNewEntryCheck("answers", 60); });
    inp.addEventListener("keydown", function(e){
      if (e.key === "Enter"){
        e.preventDefault();
        saveEditedAnswer(Number(inp.dataset.editAnswer));
      }
    });
  });
}
function saveEditedAnswer(i){
  var rec = state.answerRecords[i];
  var inp = document.querySelector('[data-edit-answer="' + i + '"]');
  if (!rec || !inp) return;
  var val = inp.value.trim();
  if (!val){ toast("Type the client's answer first."); inp.focus(); return; }
  if (val === rec.answer){ toast("That answer is unchanged."); return; }
  var trial = state.answerRecords.map(function(r, j){
    return j === i ? {key:r.key, q:r.q, answer:val} : r;
  });
  if ((!isQualityAnswer(val) && !isAcceptedNoLogoRecord(trial[i])) ||
      qualityAnswerRecords(trial).indexOf(trial[i]) === -1){
    toast(JUNK_ANSWER_MSG); inp.focus(); inp.select(); return;
  }
  rec.answer = val;
  rebuildAnswersDict();
  state.approved = false;
  state.previewStale = true;
  renderCats();
  refreshCorrected();
  renderPreview(true);
  toast("Answer updated \u2014 Rescan verdict is enabled: AI will re-score clarity with the new info.");
  showNewEntryPopup("answers");
}
/* Mark any current item that an answer on record already settles as
   done, so a rescan never re-asks an answered question. Match by exact
   question first; by key only when exactly one item carries that key. */
function markAnsweredItems(){
  var all = state.items.unclear.concat(state.items.missing);
  if (logoAnswerAccepted()) all.forEach(function(i){
    if (isLogoQuestionItem(i)) i.done = true;
  });
  qualityAnswerRecords(state.answerRecords).forEach(function(r){
    var nq = normQuestion(r.q);
    var topic = questionTopicKey(r) || r.key || "";
    var targets = all.filter(function(i){
      return normQuestion(i.q) === nq ||
        (topic && itemTopic(i) === topic &&
         /^(date|budget|logo|title|purpose|pages|audience|content|reference|site-type|style)$/.test(topic)) ||
        questionsAreDuplicates(i, r);
    });
    targets.forEach(function(i){
      /* v91: "No logo yet" is an accepted answer — close it. */
      i.done = true;
      if (i.key) state.answers[i.key] = r.answer;
    });
  });
}
function collectPendingAnswers(){
  var pending = pendingAnswerInputs();
  var qualityPending = qualityAnswerRecords(
    state.answerRecords.concat(pending)).slice(
      qualityAnswerRecords(state.answerRecords).length);
  qualityPending.forEach(function(pa){ recordAnswer(pa.key, pa.q, pa.answer); });
  if (qualityPending.length) markAnsweredItems();
  return qualityPending.length;
}
function rescanVerdict(){
  if (typeof analyseInFlight !== "undefined" && analyseInFlight){
    toast("A debrief/rescan is already running \u2014 let it finish, or cancel it first.");
    return;
  }
  if (!state.analyzed){
    toast("Debrief a brief first \u2014 then answer a question and rescan.");
    return;
  }
  var prevClarity = state.clarity;
  if (prevClarity === null) prevClarity = computeClarity();
  collectPendingAnswers();
  if (!qualityAnswerCount() || !changedAnswerCount()){
    syncRescanBtn();
    toast(pendingAnswerInputs().length
      ? JUNK_ANSWER_MSG
      : "Answer at least one question first \u2014 then Rescan unlocks.");
    return;
  }
  var original = state.originalBriefText || state.briefText;
  var lines = [original, "", "---",
    "Client answers to BriefReady's questions (new information from the client \u2014 the questions are BriefReady's, the answers are the client's own words; treat each answer as a confirmed client statement and re-score the verdict and clarity with this new info included):"];
  qualityAnswerRecords(state.answerRecords).forEach(function(r, i){
    lines.push("Q" + (i + 1) + ": " + r.q);
    lines.push("A" + (i + 1) + " (client answer): " + r.answer);
  });
  analyzeWithLoading({
    textOverride: lines.join("\n"),
    isRescan: true,
    prevClarity: prevClarity,
    answerCount: qualityAnswerCount(),
    expectedBrief: effectiveBriefText()
  });
}
function renderQuestions(){
  /* preserve typed-but-unsaved answers across rerenders (save loop) */
  try{
    window.__draftPending = window.__draftPending || {};
    Array.prototype.forEach.call(document.querySelectorAll("[data-answer-for]"),function(inp){
      var it=findItem(Number(inp.dataset.answerFor));
      if(it&&inp.value.trim())window.__draftPending[normQuestion(it.q)]=inp.value;
    });
    if(typeof draftPending!=="undefined")Object.assign(draftPending,window.__draftPending);
  }catch(e){}
  var qs = openQuestions();
  var cq = $("copyQuestions");
  if (cq) cq.disabled = !qs.length;
  if (!state.analyzed){
    $("questionList").innerHTML = '<p class="q-empty">Debrief a brief \u2191 \u2014 questions land here.</p>';
    renderAnswered();
    syncRescanBtn();
    return;
  }
  if (!qs.length){
    $("questionList").innerHTML = '<p class="q-empty">\u2713 Every question answered. Rescan the verdict with the answers below, then get the client to approve.</p>';
    renderAnswered();
    syncRescanBtn();
    return;
  }
  $("questionList").innerHTML = qs.map(function(it){
    var must = it.priority === "must";
    return '<div class="q-row' + (must ? " must" : "") + '">' +
      '<span class="prio ' + (must ? "prio-must" : "prio-should") + '">' + (must ? "Must ask" : "Should ask") + '</span>' +
      '<p>' + esc(displayQuestion(it.q)) + '</p>' +
      '<div class="q-answer">' +
        '<input type="text" autocomplete="off" data-answer-for="' + it.id + '" placeholder="Type the client\'s answer here\u2026" aria-label="Answer: ' + esc(it.q) + '">' +
        '<button type="button" data-save-answer="' + it.id + '">Save</button>' +
      '</div></div>';
  }).join("");
  if (typeof draftPending !== "undefined" && draftPending){
    qs.forEach(function(it){
      var v = draftPending[normQuestion(it.q)];
      var inp = document.querySelector('[data-answer-for="' + it.id + '"]');
      if (v && inp && !inp.value) inp.value = v;
    });
  }
  if(window.__draftPending){ qs.forEach(function(it){
    var inp=document.querySelector('[data-answer-for="'+it.id+'"]');
    var v=window.__draftPending[normQuestion(it.q)];
    if(inp&&v&&!inp.value)inp.value=v;
  });}
  Array.prototype.forEach.call(document.querySelectorAll("[data-save-answer]"), function(btn){
    btn.addEventListener("click", function(){ saveAnswer(Number(btn.dataset.saveAnswer)); });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-answer-for]"), function(inp){
    /* Typing an answer enables Rescan immediately — no Save needed.
       It also changes the input data, so the new-entry popup offers
       a rescan of the verdict points (debounced while typing). */
    inp.addEventListener("input", function(){
      syncRescanBtn();
      scheduleNewEntryCheck("answers");
    });
    inp.addEventListener("paste", function(){ scheduleNewEntryCheck("answers", 60); });
    inp.addEventListener("keydown", function(e){
      if (e.key === "Enter"){ e.preventDefault(); saveAnswer(Number(inp.dataset.answerFor)); }
    });
  });
  renderAnswered();
  syncRescanBtn();
}
function saveAnswer(id){
  var inp = document.querySelector('[data-answer-for="' + id + '"]');
  var val = inp ? inp.value.trim() : "";
  if (!val){ toast("Type the client's answer first."); if (inp) inp.focus(); return; }
  var it = findItem(id);
  if (!it) return;
  var trialRec = {key:it.key || "", q:it.q || it.text, answer:val};
  var logoAcceptedSave = isLogoQuestionItem(it) &&
    isNoLogoAnswerValue(val);
  if (!logoAcceptedSave &&
      ((!isQualityAnswer(val) && !isAcceptedNoLogoRecord(trialRec)) ||
      qualityAnswerRecords(state.answerRecords.concat([trialRec]))
        .indexOf(trialRec) === -1)){
    toast(JUNK_ANSWER_MSG);
    if (inp){ inp.focus(); inp.select(); }
    return;
  }
  recordAnswer(logoAcceptedSave ? "logo" : (it.key || ""),
               it.q || it.text, val);
  if (logoAcceptedSave){
    /* v92: close immediately on Save — every logo item done, the
       question leaves openQuestions() in this same render. */
    state.items.unclear.concat(state.items.missing).forEach(function(x){
      if (isLogoQuestionItem(x)) x.done = true;
    });
    state.answers.logo = val;
  }
  if(window.__draftPending)delete window.__draftPending[normQuestion(it.q)];
  markAnsweredItems();
  it.done = true; /* v91: incl. accepted "no logo yet" */
  state.approved = false;
  /* A type/style answer that names an option becomes the manual selection. */
  if (it.key === "site-type"){
    var arch = Object.keys(ARCHETYPES).filter(function(a){
      return val.toLowerCase().indexOf(a.toLowerCase().split(" ")[0]) !== -1;
    })[0];
    if (arch) $("archSel").value = arch;
  }
  if (it.key === "style"){
    var variant = VARIANTS.filter(function(v){ return val.toLowerCase().indexOf(v.toLowerCase()) !== -1; })[0];
    if (variant) $("varSel").value = variant;
  }
  state.previewStale = true;
  renderCats();
  refreshCorrected();
  renderPreview(true);
  if (logoAcceptedSave){
    toast("Saved \u2713 \u201cNo logo yet\u201d is on record \u2014 logo question closed, no rescan needed for this.");
  } else {
    toast("Answer saved \u2014 clarity now " + state.clarity + "/100. " +
          "Rescan verdict is enabled below: AI re-reads the original prompt + answers and re-scores.");
    showNewEntryPopup("answers");
  }
  var next=document.querySelector("[data-answer-for]");
  if(next)next.focus();
  else { var rb=$("rescanBtn"); if(rb&&!rb.disabled)rb.focus(); }
}
function questionsMessage(){
  var qs = openQuestions();
  if (!qs.length) return "";
  var must = qs.filter(function(i){ return i.priority === "must"; });
  var should = qs.filter(function(i){ return i.priority !== "must"; });
  var lines = ["Hi! Thanks for the brief. Before we start building, could you confirm a few things?", ""];
  if (must.length){
    lines.push("Must know:");
    must.forEach(function(i, n){ lines.push((n + 1) + ". " + displayQuestion(i.q)); });
    lines.push("");
  }
  if (should.length){
    lines.push("Also helpful:");
    should.forEach(function(i, n){ lines.push((n + 1) + ". " + displayQuestion(i.q)); });
    lines.push("");
  }
  lines.push("Once these are clear, we will share a preview for your approval before building. Thank you!");
  return lines.join("\n");
}
$("rescanBtn").addEventListener("click", rescanVerdict);
$("copyQuestions").addEventListener("click", function(){
  var msg = questionsMessage();
  if (!msg){ toast(state.analyzed ? "No open questions — everything is answered ✓" : "Debrief a brief first — questions appear here."); return; }
  copyText(msg, "Questions copied — paste them to the client.");
  $("qCopyNote").textContent = "Copied ✓ questions only, nothing else.";
});
$("approveBtn").addEventListener("click", function(){
  /* Final round: approval is client sign-off via the shareable link,
     never self-certified on this device. final-features.js handles
     the link, the return sign-off and state.approved. */
  if (state.approved) return;
  toast("Approval now comes from the client — create the approval link below and send it. It cannot be self-certified here.");
  var box = document.querySelector(".approval-link-box");
  if (box) box.scrollIntoView({behavior:"smooth", block:"center"});
  return;
  state.approved = true;
  state.previewStale = true;
  state.suggestions = generateSuggestions();
  renderCats();
  refreshCorrected();
  renderGhost();
  renderSuggestions();
  toast("Client approved \u2713 — ready to build. 5 suggestions to strengthen the idea are below: tick the ones you like and add them to the blueprint & handoff.");
  var sugBox = $("suggestionsBox");
  if (sugBox && !sugBox.hidden)
    setTimeout(function(){ sugBox.scrollIntoView({behavior:"smooth", block:"center"}); }, 350);
});

/* ============ Site preview: a real site mockup, ghost rules ============
   Built rule-based from confirmed details only. Colours come ONLY from
   colours named in the prompt — tints/shades of those hues allowed — else a
   reference palette the user applied, else neutral grays labelled
   to-be-confirmed. Nothing factual is invented: unknown title/logo/purpose/
   prices/hours stay as designed [?:] / dashed placeholders inside the site. */
/* v75 colour guard: a colour word inside the business name is a
   name, not a palette ("Olive Table" -> not olive; "Blue Door Cafe"
   -> blue only from the explicit colour list). Ambiguous words
   (olive/cream/gold/rose...) count only with colour context, in a
   list with a plain colour, or as a plain lowercase mention that is
   not a food/material noun ("olive oil", "cream cake"). */
var AMBIGUOUS_COLOURS = {olive:1,rose:1,coral:1,peach:1,mint:1,cream:1,
  gold:1,silver:1,sand:1,sage:1,rust:1,amber:1,ivory:1,beige:1,bronze:1,
  copper:1,khaki:1,plum:1,lavender:1,burgundy:1,maroon:1,lime:1,charcoal:1};
function colourNameSpans(text){
  var src = String(text || ""), spans = [];
  var title = (typeof state !== "undefined" && state.known && state.known.title) || "";
  function addAll(needle){
    if (!needle || needle.length < 2) return;
    var low = src.toLowerCase(), n = String(needle).toLowerCase(), at = 0;
    while ((at = low.indexOf(n, at)) !== -1){
      spans.push([at, at + n.length]); at += n.length;
    }
  }
  addAll(title);
  var re = /(?:called|named|name\s*(?:is|:|-)|naam\s*(?:hai|:|-))\s*["\u201c']?([A-Z][A-Za-z0-9&'\u2019.-]*(?:\s+[A-Z][A-Za-z0-9&'\u2019.-]*){0,4})/g, m;
  while ((m = re.exec(src)) !== null){
    var at = src.indexOf(m[1], m.index);
    if (at !== -1) spans.push([at, at + m[1].length]);
  }
  return spans;
}
function colourContextOk(src, idx, name){
  var win = src.slice(Math.max(0, idx - 52), idx + name.length + 52).toLowerCase();
  if (/colou?rs?|theme|palette|shade|tone|\blook\b|background|\bbg\b|button|header|footer|design|style|paint|vibe|aesthetic|walls?|mein|\bme\b/.test(win))
    return true;
  /* List with a plain colour: "green and cream", "black, gold". */
  var plain = Object.keys(COLOR_DEFS).filter(function(n){
    return !AMBIGUOUS_COLOURS[n] && n.indexOf(" ") === -1 && n !== name;
  });
  var hasPlain = plain.some(function(n){
    return new RegExp("\\b" + n + "\\b").test(win);
  });
  if (hasPlain && /\b(and|aur)\b|&|,/.test(win)) return true;
  /* Food/material noun right after = not a colour choice. */
  var after = src.slice(idx + name.length, idx + name.length + 24).toLowerCase();
  if (/^\s+(oil|cake|jewellery|jewelry|flowers?|leaves|chutney|fruit|wood|coins?|metal|table)\b/.test(after))
    return false;
  /* Capitalised proper-noun use ("Olive Table", "Rose Bakery") with
     no colour context above is a name, not a palette. */
  var raw = src.slice(idx, idx + name.length);
  var before = src.slice(Math.max(0, idx - 2), idx);
  if (/^[A-Z]/.test(raw) && !/(^|[.!?]\s)$/.test(before) && idx > 0)
    return false;
  return true;
}
function parseColours(text){
  var src = String(text || "");
  var spans = colourNameSpans(src);
  function inName(idx){ return spans.some(function(sp){ return idx >= sp[0] && idx < sp[1]; }); }
  var names = Object.keys(COLOR_DEFS).sort(function(a,b){ return b.length - a.length; });
  var re = new RegExp("\\b(" + names.map(function(n){
    return n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }).join("|") + ")\\b", "gi");
  var found = [], seen = {}, claimed = [], m;
  while ((m = re.exec(src)) !== null){
    var name = m[1].toLowerCase(), idx = m.index;
    if (claimed.some(function(sp){ return idx < sp[1] && idx + name.length > sp[0]; })) continue;
    if (inName(idx)) continue;
    var base = name.split(" ")[0];
    if ((AMBIGUOUS_COLOURS[name] || AMBIGUOUS_COLOURS[base]) &&
        name.indexOf(" ") === -1 && !colourContextOk(src, idx, name)) continue;
    claimed.push([idx, idx + name.length]);
    var canon = name === "grey" ? "gray" : name;
    if (seen[canon]) continue;
    seen[canon] = true;
    found.push({name:name, hex:COLOR_DEFS[name], at:idx});
  }
  var hexRe = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi;
  while ((m = hexRe.exec(src)) !== null){
    var hx = m[0].toLowerCase();
    if (hx.length === 4) hx = "#" + hx[1]+hx[1]+hx[2]+hx[2]+hx[3]+hx[3];
    if (seen[hx]) continue;
    seen[hx] = true;
    found.push({name:hx, hex:hx, at:m.index});
  }
  return found.sort(function(a,b){ return a.at - b.at; });
}

/* v76 colours/style proof: ONE guarded source for every render path
   (fresh debrief, reopen, rescan). Colours come only from the
   guarded scan of the client's words + answers — a colour word in
   the business name ("Olive Table") is never a palette colour, and
   an AI "Colour mentioned: olive" item is dropped/rewritten. Style
   phrases the client actually wrote ("clean editorial") count as
   proof even when the model paraphrased its evidence quote. */
var STYLE_PHRASES = ["clean editorial","editorial","minimal","minimalist",
  "clean","simple","modern","premium","luxury","elegant","playful","bold",
  "dark","bright","corporate","professional","aesthetic","classy","fancy",
  "magazine","retro","vintage","futuristic","neon","pastel","earthy",
  "warm","cosy","cozy","rustic","industrial","flat design","glassmorphism"];
function stylePhrasesIn(text){
  var low = " " + String(text || "").toLowerCase() + " ", out = [];
  STYLE_PHRASES.forEach(function(ph){
    if (low.indexOf(" " + ph + " ") !== -1 ||
        low.indexOf(" " + ph + ",") !== -1 ||
        low.indexOf(" " + ph + ".") !== -1){
      /* "clean editorial" already covers bare clean/editorial */
      if (out.some(function(o){ return o.indexOf(ph) !== -1; })) return;
      out = out.filter(function(o){ return ph.indexOf(o) === -1; });
      out.push(ph);
    }
  });
  return out.slice(0, 3);
}
function answersTextAll(){
  var parts = [];
  qualityAnswerRecords(state.answerRecords || []).forEach(function(r){
    if (r && r.answer) parts.push(r.answer);
  });
  Object.keys(state.answers || {}).forEach(function(k){
    if (state.answers[k] && parts.indexOf(state.answers[k]) === -1)
      parts.push(state.answers[k]);
  });
  return parts.join(" ");
}
function guardedColours(){
  var src = String(state.originalBriefText || state.briefText || "") +
    " " + answersTextAll();
  return parseColours(src);
}
function colourStyleProof(){
  var cols = guardedColours().map(function(c){ return c.name; });
  var styleItem = (state.items.confirmed || []).filter(function(i){
    return /^Style mentioned:/i.test(i.text || "");
  })[0];
  var styles = stylePhrasesIn(
    String(state.originalBriefText || state.briefText || "") + " " +
    answersTextAll());
  if (styleItem){
    var sv = styleItem.text.replace(/^Style mentioned:\s*/i, "").trim();
    if (sv && styles.indexOf(sv.toLowerCase()) === -1) styles.unshift(sv);
  }
  var bits = [];
  if (cols.length) bits.push(cols.join(", "));
  if (styles.length) bits.push(styles.slice(0, 2).join(" · "));
  return bits.join(" · ");
}
function isColourStyleLabel(label){
  return /colou?r|palette|theme|style|design|visual|look|feel|aesthetic|appearance|branding|brand identity|identity/i
    .test(String(label || ""));
}
/* Drop/rewrite confirmed colour claims the guarded scan cannot
   prove ("Colour mentioned: olive" from Olive Table). A claim that
   mixes real + invented colours is rewritten to the real list. */
function sanitizeColourItems(items){
  var real = guardedColours().map(function(c){ return c.name; });
  return (items || []).filter(function(it){
    if (!it || it.rejected) return true;
    var m = /^(?:colours?|colors?)\s+mentioned:\s*(.+)$/i.exec(it.text || "");
    if (!m) return true;
    var claimed = m[1].toLowerCase().split(/,| and | aur |&/)
      .map(function(x){ return x.trim(); }).filter(Boolean);
    var kept = claimed.filter(function(c){ return real.indexOf(c) !== -1; });
    if (!kept.length) return false;
    it.text = "Colour mentioned: " + kept.join(", ");
    return true;
  });
}

/* v81: "clean editorial" is ONE confirmed style phrase — never also
   two unclear vague words ("clean", "editorial") or an unclear style
   question. Applies to fresh debriefs AND reopened snapshots. */
function sanitizeStyleSplit(items, briefText){
  var phrase = stylePhrasesIn(briefText || "")[0] || "";
  if (!phrase || phrase.indexOf(" ") === -1) return items;
  var words = phrase.split(" ");
  function isSplit(it){
    var t = String((it && it.text) || "").toLowerCase();
    var q = String((it && it.q) || "").toLowerCase();
    var key = String((it && it.key) || "").toLowerCase();
    if (words.some(function(w){ return key === "vague-" + w; })) return true;
    if (/vague word/.test(t) &&
        words.some(function(w){ return t.indexOf("\u201c" + w + "\u201d") !== -1 ||
                                      t.indexOf('"' + w + '"') !== -1; })) return true;
    if ((t.indexOf(phrase) !== -1 || q.indexOf(phrase) !== -1) &&
        /style|look|reference|vague|clarify|confirm/.test(t + " " + q)) return true;
    return false;
  }
  items.unclear = (items.unclear || []).filter(function(it){ return !isSplit(it); });
  items.missing = (items.missing || []).filter(function(it){ return !isSplit(it); });
  var styleItems = (items.confirmed || []).filter(function(it){
    return /^Style mentioned:/i.test(it.text || ""); });
  if (styleItems.length){
    styleItems[0].text = "Style mentioned: " + phrase;
    items.confirmed = items.confirmed.filter(function(it, i){
      return !/^Style mentioned:/i.test(it.text || "") || it === styleItems[0]; });
  }
  return items;
}

function hslHex(h, s, l){
  h = ((h % 360) + 360) % 360 / 360;
  var r, g, b;
  if (s === 0){ r = g = b = l; }
  else{
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    function hue(t){
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1/6) return p + (q - p) * 6 * t;
      if (t < 1/2) return q;
      if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
      return p;
    }
    r = hue(h + 1/3); g = hue(h); b = hue(h - 1/3);
  }
  function ch(v){ return Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0"); }
  return "#" + ch(r) + ch(g) + ch(b);
}
function tone(hex, l, sMul){
  var c = hexToHsl(hex);
  return hslHex(c.h, Math.max(0, Math.min(1, c.s * (sMul == null ? 1 : sMul))), l);
}
/* Assign palette roles from the named colours only:
   lightest -> background, most saturated -> primary, darkest/neutral ->
   text, remaining -> secondary/muted/borders. Tints/shades of the named
   hues keep it readable without adding any new hue. */
function buildPalette(variant){
  /* Only the brief and a style answer name colours — a title like
     "Blue Door Cafe" is a name, not a colour choice. */
  var named = parseColours(state.briefText + " " + (state.answers["style"] || ""));
  var source = "prompt", entries = named;
  /* An explicitly fetched reference style (link visited server-side, or an
     applied reference image) supplies the preview colours — unless the
     reference is tagged "not this colour", which effectiveRefStyle honours
     by returning no colours. Prompt colours stand when nothing was fetched. */
  var refStyle = (typeof effectiveRefStyle === "function") ? effectiveRefStyle() : null;
  if (refStyle && refStyle.colors && refStyle.colors.length){
    source = "reference-style";
    entries = refStyle.colors.map(function(hx){ return {name:hx, hex:hx}; });
  }
  if (!entries.length && typeof previewPalette !== "undefined" && previewPalette && previewPalette.length){
    source = "reference";
    entries = previewPalette.map(function(hx){ return {name:hx, hex:hx}; });
  }
  if (!entries.length){
    source = "none";
    entries = [{name:"neutral", hex:"#6b7280"}];
  }
  var withHsl = entries.map(function(e){
    return {name:e.name, hex:e.hex, hsl:hexToHsl(e.hex)};
  });
  var lightest = withHsl.slice().sort(function(a,b){ return b.hsl.l - a.hsl.l; })[0];
  var darkest = withHsl.slice().sort(function(a,b){ return a.hsl.l - b.hsl.l; })[0];
  var saturated = withHsl.filter(function(e){ return e.hsl.s > 0.22 && e.hsl.l > 0.08 && e.hsl.l < 0.92; })
    .sort(function(a,b){ return b.hsl.s - a.hsl.s; })[0];
  var neutral = withHsl.filter(function(e){ return e.hsl.s <= 0.22; })
    .sort(function(a,b){ return Math.abs(a.hsl.l - 0.45) - Math.abs(b.hsl.l - 0.45); })[0];
  var primaryE = saturated || darkest;
  var secondaryE = withHsl.filter(function(e){ return e !== primaryE && e !== lightest; })[0] ||
                   neutral || primaryE;
  var dark = variant === "Dark";
  var vars;
  if (source === "none" && !dark){
    vars = {"--pv-bg":"#ffffff","--pv-surface":"#ffffff","--pv-soft":"#f3f4f6",
      "--pv-primary":"#374151","--pv-on-primary":"#ffffff","--pv-heading":"#111827",
      "--pv-ink":"#1f2937","--pv-muted":"#6b7280","--pv-line":"#e5e7eb","--pv-secondary":"#9ca3af"};
  } else if (dark){
    var primDark = primaryE.hsl.s > 0.22
      ? tone(primaryE.hex, Math.max(0.46, Math.min(0.60, primaryE.hsl.l)), 1.15)
      : tone(primaryE.hex, 0.72, 0.4);
    vars = {
      "--pv-bg": tone(primaryE.hex, 0.12, 1),
      "--pv-surface": tone(primaryE.hex, 0.19, 0.95),
      "--pv-soft": tone(primaryE.hex, 0.24, 0.9),
      "--pv-primary": primDark,
      "--pv-on-primary": hexToHsl(primDark).l > 0.62 ? tone(primaryE.hex, 0.12) : "#ffffff",
      "--pv-heading": tone(lightest.hex, 0.96, 0.35),
      "--pv-ink": tone(lightest.hex, 0.9, 0.3),
      "--pv-muted": tone(secondaryE.hex, 0.74, 0.85),
      "--pv-line": tone(primaryE.hex, 0.34, 0.9),
      "--pv-secondary": tone(secondaryE.hex, 0.64, 1)
    };
  } else {
    var bg = lightest.hsl.l >= 0.82 ? lightest.hex : tone(lightest.hex, 0.955, 1);
    var surface = lightest.hsl.l >= 0.9 ? lightest.hex : tone(lightest.hex, 0.985, 0.85);
    if (entries.length === 1 && primaryE.hsl.l < 0.2) surface = "#ffffff"; /* black-only: white neutral */
    var primary = primaryE.hsl.s > 0.22
      ? tone(primaryE.hex, Math.max(0.34, Math.min(0.5, primaryE.hsl.l)), 1.15)
      : tone(primaryE.hex, Math.min(0.32, Math.max(0.14, primaryE.hsl.l)), 0.7);
    var inkE = (neutral && neutral.hsl.l < 0.62) ? neutral : darkest;
    var ink = inkE.hsl.l < 0.3 && inkE.hsl.s <= 0.22 ? inkE.hex : tone(inkE.hex, 0.17, 0.75);
    var mutedE = neutral || secondaryE;
    vars = {
      "--pv-bg": bg,
      "--pv-surface": surface,
      "--pv-soft": tone(secondaryE.hex, 0.92, 0.95),
      "--pv-primary": primary,
      "--pv-on-primary": hexToHsl(primary).l > 0.62 ? tone(primaryE.hex, 0.14) : "#ffffff",
      "--pv-heading": primaryE.hsl.s > 0.22 ? tone(primaryE.hex, 0.3, 1.1) : ink,
      "--pv-ink": ink,
      "--pv-muted": tone(mutedE.hex, 0.4, 1),
      "--pv-line": tone(mutedE.hex, 0.82, 0.9),
      "--pv-secondary": secondaryE.hex
    };
  }
  return {source:source, entries:entries, vars:vars,
          style:Object.keys(vars).map(function(k){ return k + ":" + vars[k]; }).join(";")};
}
function confirmedPool(){
  var parts = confirmedItems().map(function(i){ return i.text; });
  state.items.unclear.concat(state.items.missing).forEach(function(i){
    if (!i.done || itemHasJunkAnswer(i)) return;
    /* Item text only, never the question: its options ("menu only, table
       booking…") are not facts. A "no" answer confirms nothing either. */
    var ans = state.answers[i.key || ("item-" + i.id)] || "";
    if (/^\s*(no|nope|not needed|none)\b/i.test(ans)) return;
    parts.push(i.text);
  });
  Object.keys(state.answers).forEach(function(k){
    /* "No booking needed" must not confirm booking. */
    if (!/^\s*(no|nope|not needed|none)\b/i.test(state.answers[k])) parts.push(state.answers[k]);
  });
  return " " + parts.join(" ").toLowerCase() + " ";
}
/* ============ AI-designed preview: no saved templates ================
   The preview is designed by the AI itself. After every successful
   debrief the frontend POSTs the brief JSON + the same runSeed (+ the
   attached image, 768px version) to /api/preview, which returns
   {html, meta:{architecture, ...}} — a sanitised standalone document.
   There is NO preview section in the page: a fixed bottom-right popup
   shows generating, then ready — See preview opens the decoded design
   in a new tab (Blob URL), Redesign asks AI again. There is NO local
   template substitute: if the preview call fails, the popup shows an
   honest error + Retry instead. Answering questions / approving does
   NOT re-call the API (credits); only the explicit Redesign button in
   the popup does, plus the automatic call after each debrief. The old
   local composition code stays harmless but never renders a preview. */
var previewRunId = 0, previewAbort = null, previewTimer = null;
function previewElapsedText(){
  var p = previewState();
  var secs = p.startedAt ? Math.max(0, Math.floor((Date.now() - p.startedAt) / 1000)) : 0;
  return secs < 60
    ? secs + "s elapsed · usually under a minute"
    : secs + "s elapsed · longer than usual — still designing; Retry appears if it fails";
}
function stopPreviewTimer(){
  if (previewTimer){ clearInterval(previewTimer); previewTimer = null; }
}
function startPreviewTimer(runId){
  stopPreviewTimer();
  previewTimer = setInterval(function(){
    if (runId !== previewRunId || previewState().status !== "loading"){
      stopPreviewTimer(); return;
    }
    renderPreviewPopup();
  }, 500);
}
function previewState(){
  if (!state.preview)
    state.preview = {status:"empty", html:"", meta:null, error:"", runNo:0, redesigns:0, seed:"", retrying:false, versions:[], editCount:0, editing:false};
  return state.preview;
}
/* Some models / API layers return the preview document entity-encoded
   (&lt;div&gt; instead of <div>). Set as iframe srcdoc, that renders as
   literal text / a blank page — that was the preview error. Decode the
   received HTML before it ever reaches srcdoc (textarea trick: RCDATA
   parsing decodes entities without parsing tags). Only decode when
   encoded tags dominate, so a normal document whose copy legitimately
   contains &amp; / &quot; is never mangled; repeat for double-encoded
   (&amp;lt;) output. */
function decodeHtmlEntities(s){
  var ta = document.createElement("textarea");
  ta.innerHTML = String(s == null ? "" : s);
  return ta.value;
}
function decodePreviewHtml(raw){
  var s = String(raw == null ? "" : raw).trim()
    .replace(/^```(?:html)?\s*/i, "").replace(/\s*```$/, "").trim();
  for (var i = 0; i < 3; i++){
    var encoded = (s.match(/&(?:amp;)*lt;|&(?:amp;)*#0*60;|&(?:amp;)*#x0*3c;/gi) || []).length;
    if (!encoded) break;
    var real = (s.match(/<(?:!doctype|html|head|body|div|section|main|header|footer|nav|h1|p|style)[\s>]/gi) || []).length;
    if (real > 0 && encoded <= real) break; /* normal doc; entities are copy */
    var decoded = decodeHtmlEntities(s).trim()
      .replace(/^```(?:html)?\s*/i, "").replace(/\s*```$/, "").trim();
    if (decoded === s) break;
    s = decoded;
  }
  return s;
}
function previewVisibleText(html){
  var body = String(html || "");
  var m = body.match(/<body[\s>][\s\S]*<\/body\s*>/i) ||
          body.match(/<body[\s>][\s\S]*$/i);
  if (m) body = m[0];
  body = body.replace(/<style[\s\S]*?<\/style>/gi, " ")
             .replace(/<script[\s\S]*?<\/script>/gi, " ")
             .replace(/<!--[\s\S]*?-->/g, " ")
             .replace(/<[^>]+>/g, " ");
  return decodeHtmlEntities(body).replace(/\s+/g, " ").trim();
}
/* Decoded HTML, or null when it is blank/invalid (no <body>, or almost
   no visible text) — the caller treats null as a failed attempt and
   auto-retries instead of showing a blank preview. */
function validatePreviewHtml(raw){
  var html = decodePreviewHtml(raw);
  if (!/<body[\s>]/i.test(html) || previewVisibleText(html).length <= 50)
    return null;
  return html;
}
/* The preview opens in a NEW TAB as a blob: document, which inherits
   this origin — so it must never carry executable code. Validate
   first (blank/invalid is refused, never opened raw), strip scripts,
   frames, forms, event handlers and javascript: URLs, and inject a
   restrictive CSP (default-src 'none') so nothing in the AI document
   can run, call the APIs, or exfiltrate. Styling and images still show. */
/* Blank-iframe fallback: an inline/popup/saved frame must never sit
   blank. Unrenderable HTML becomes a visible note in the frame
   itself (See preview / Redesign stay where they are). */
function fallbackPreviewHtml(){
  return "<!doctype html><html><head><meta charset=\"utf-8\">" +
    "<style>body{font-family:system-ui,sans-serif;margin:0;padding:28px;" +
    "color:#1f2937;background:#f8fafc}h1{font-size:20px}p{line-height:1.6}" +
    "</style></head><body><h1>Preview couldn’t render inline</h1>" +
    "<p>The AI design came back blank or unreadable in this frame. " +
    "Your verdict is unaffected — use See preview, or press Redesign " +
    "for a fresh design.</p></body></html>";
}
function previewFrameSrc(html){
  return sanitizePreviewHtml(html) || fallbackPreviewHtml();
}
function sanitizePreviewHtml(raw){
  var html = validatePreviewHtml(raw);
  if (!html) return null;
  var doc = new DOMParser().parseFromString(html, "text/html");
  if (!doc || !doc.body) return null;
  Array.prototype.forEach.call(
    doc.querySelectorAll("script,iframe,object,embed,form,base,link,meta[http-equiv]"),
    function(el){ el.remove(); });
  Array.prototype.forEach.call(doc.querySelectorAll("*"), function(el){
    Array.prototype.slice.call(el.attributes || []).forEach(function(attr){
      var name = attr.name.toLowerCase(), val = String(attr.value || "").trim();
      if (name.indexOf("on") === 0 || name === "formaction" || name === "xlink:href" ||
          ((name === "href" || name === "src" || name === "action" || name === "poster") &&
           /^(javascript|vbscript|data\s*:\s*text\/html)/i.test(val)))
        el.removeAttribute(attr.name);
    });
  });
  var csp = doc.createElement("meta");
  csp.setAttribute("http-equiv", "Content-Security-Policy");
  csp.setAttribute("content",
    "default-src 'none'; style-src 'unsafe-inline'; img-src data: https:; " +
    "font-src data: https:; media-src data: https:");
  if (doc.head) doc.head.insertBefore(csp, doc.head.firstChild);
  return "<!doctype html>\n" + doc.documentElement.outerHTML;
}
/* v79: model name / cost / credits NEVER reach the preview popup
   (or any user-visible label). They stay in the API meta only. */
function previewLabel(){
  var p = previewState();
  if (!state.analyzed)
    return "AI-designed preview · fresh every debrief — no saved templates";
  if (p.status === "loading" && p.retrying)
    return "Preview hiccup — retrying automatically (attempt " +
      (p.attempt || 2) + " of 3)… · run #" +
      (p.runNo || state.layoutRun || "") + " — same brief, no saved template";
  if (p.status === "loading")
    return "AI is designing your preview… · attempt " + (p.attempt || 1) +
      " of 3 · run #" + (p.runNo || state.layoutRun || "") +
      (p.redesigns ? " · redesign " + p.redesigns : "") + " — fresh design, no saved template";
  if (p.status === "ready"){
    return "AI-designed preview · run #" + p.runNo +
      (p.redesigns ? " · redesign " + p.redesigns : "") +
      " — fresh every debrief";
  }
  if (p.status === "error" && p.blocked)
    return "Preview not generated — no confirmed facts to design from · run #" +
      p.runNo + " — no preview call was made";
  if (p.status === "error")
    return "AI preview didn’t come back · run #" + p.runNo +
      " — no saved template was substituted";
  return "AI-designed preview · run #" + (state.layoutRun || "") + " — fresh every debrief";
}
/* Preview popup (fixed bottom-right, no preview section in the page):
   hidden until a Debrief click triggers preview generation, then
   generating -> ready (See preview opens the decoded design in a NEW
   TAB via a Blob URL; Redesign asks AI again) or error (Retry).
   Dismissing hides it for that state of that run; a state change or a
   new run brings it back. renderGhost/syncPreviewToolbar keep their
   names so every existing call site just re-syncs the popup — they
   never call the API. */
var previewPopupDismissedKey = "";
function previewPopupKey(){
  var p = previewState();
  return (p.runNo || 0) + "|" + (p.redesigns || 0) + "|" + p.status + "|" + (p.editCount || 0);
}
function syncPreviewVisibility(){
  return !!(state.analyzed && state.briefText && state.briefText.trim());
}
/* v85 judge-front: output in front, not popup/bottom. The inline
   panel (freed sample space) mirrors verdict + preview; the popup
   stays only as a secondary notice. */
function collapseSamples(){
  var panel=$("samplesPanel"), btn=$("samplesToggle");
  if(panel){ panel.hidden=true; panel.style.display="none"; }
  if(btn){ btn.setAttribute("aria-expanded","false");
    btn.textContent="\u25b8 Sample prompts (6) \u2014 try one"; }
}
function expandSamples(){
  var panel=$("samplesPanel"), btn=$("samplesToggle");
  if(panel){ panel.hidden=false; panel.style.display="block"; }
  if(btn){ btn.setAttribute("aria-expanded","true");
    btn.textContent="\u25be Sample prompts (6) \u2014 pick one"; }
}
function syncInlineOutput(){
  var box=$("inlineVerdict"); if(!box) return;
  var p=(typeof previewState==="function")?previewState():{status:"idle"};
  var score=(typeof state!=="undefined")?state.clarity:null;
  var see=$("inlineSeeBtn"), vl=$("inlineVerdictLink"), al=$("inlineAskLink"),
      st=$("inlineStatus"), pv=$("inlinePreview"), fr=$("inlinePreviewFrame");
  if(typeof state==="undefined" || !state.analyzed || score===null || score===undefined){
    box.innerHTML='<p class="io-empty"><b>Nothing yet.</b><br>Paste a brief (or try a sample), click <b>Debrief with AI</b> \u2014 clarity, confirmed / unclear / missing and the design preview appear in this box.</p>';
    if(pv) pv.hidden=true; if(see) see.hidden=true;
    if(vl) vl.hidden=true; if(al) al.hidden=true;
    if(st) st.textContent = p.status==="loading"
      ? "Working\u2026 AI is reading the brief (~30\u201360s)."
      : "No output yet.";
    return;
  }
  var c=confirmedCount(), u=openCount("unclear"), m=openCount("missing");
  var verdict = (state.approved && score>=70 && clarityCapForOpen()>=70) ? "Approved \u2713 ready to build"
    : score>=70 ? "Clear enough \u2014 get client approval"
    : score>=50 ? "Almost \u2014 keep asking" : "Don\u2019t start yet";
  box.innerHTML='<p class="io-score"><b>'+score+'</b><span>/100 clarity</span></p>'
    +'<p class="io-verdict">'+verdict+'</p>'
    +'<p class="io-counts"><span class="io-c">\u2713 '+c+' confirmed</span>'
    +'<span class="io-u">? '+u+' unclear</span>'
    +'<span class="io-m">\u2715 '+m+' missing</span></p>'
    +'<p class="io-gate">'+(score>=70?"Gate 70 passed.":"Gate 70 not passed \u2014 ask the client first.")+'</p>';
  if(vl) vl.hidden=false; if(al) al.hidden=false;
  var ready=p.status==="ready" && !!p.html && (!p.verdictId || !state.verdictId || p.verdictId===state.verdictId);
  if(pv && fr){
    if(ready){
      var h=0,hs=String(p.html); for(var hi=0;hi<hs.length;hi++)h=((h<<5)-h+hs.charCodeAt(hi))|0;
      var sig=h+"|"+hs.length+"|"+(p.runNo||0)+"|"+(p.editCount||0)+"|"+(state.verdictId||"");
      if(fr.dataset.inlineSig!==sig){ fr.dataset.inlineSig=sig;
        pv.classList.remove("has-design");
        fr.onload=function(){ try{
          var t=(fr.contentDocument&&fr.contentDocument.body&&fr.contentDocument.body.innerText||"").trim();
          if(t.length>20)pv.classList.add("has-design");
          else { fr.srcdoc=fallbackPreviewHtml(); pv.classList.add("has-design"); }
        }catch(e){ pv.classList.add("has-design"); } };
        try{ fr.srcdoc=previewFrameSrc(p.html); }catch(e){
          try{ fr.srcdoc=fallbackPreviewHtml(); pv.classList.add("has-design"); }catch(e2){} } }
      pv.hidden=false;
      if(st && !sanitizePreviewHtml(p.html))
        st.textContent="Preview couldn’t render inline — the frame above explains; use See preview or Redesign.";
    } else pv.hidden=true;
  }
  if(see) see.hidden=!ready;
  if(st) st.textContent =
    p.status==="loading" ? "Verdict ready. AI is designing the preview\u2026 (~30\u201360s, stays here)"
    : ready ? "Preview ready \u2014 above, or open it full-size in a new tab."
    : p.status==="error" ? "Preview didn\u2019t come back \u2014 verdict above is unaffected. Retry from the popup."
    : "Verdict ready.";
}
function renderPreviewPopup(){
  var pop = $("previewPopup");
  if (!pop) return;
  var p = previewState();
  if (typeof syncInlineOutput === "function") syncInlineOutput();
  var active = syncPreviewVisibility() &&
    (p.status === "loading" || p.status === "ready" || p.status === "error");
  if (!active){
    pop.hidden = true;
    pop.dataset.popupSig = "";
    if (typeof syncHandoffBtn === "function") syncHandoffBtn();
    return;
  }
  if (previewPopupDismissedKey === previewPopupKey()){
    pop.hidden = true;
    if (typeof syncHandoffBtn === "function") syncHandoffBtn();
    return;
  }
  var sig = previewPopupKey() + "|" + (p.attempt || 1) + "|" +
    (p.blocked ? "blocked" : "") + "|" +
    (p.retrying ? "retry" : "") + "|" + (state.previewStale ? "stale" : "") +
    "|" + (p.error || "") + "|" + (p.savedToBriefs ? "saved" : "") +
    "|" + (p.meta && p.meta.logoEmbedded ? "logo" : "") +
    "|" + ((p.meta && p.meta.namedColours) || []).join(",") +
    "|" + (p.editing ? "editing" : "") + "|v" + ((p.versions || []).length) +
    "|" + (p.meta && p.meta.productsEmbedded ? "prod" + p.meta.productsEmbedded : "") +
    "|" + (p.meta && p.meta.referencesUsed ? "ref" + p.meta.referencesUsed
           : p.meta && p.meta.referenceUsed ? "ref" : "");
  pop.hidden = false;
  /* Ready/error popup compacts after 4s so a stale popup never
     covers the Debrief button; hover/focus expands it (CSS), and
     focusing/typing a new prompt dismisses it outright. */
  if (p.status === "loading"){
    pop.classList.remove("is-compact");
    clearTimeout(pop.__compactTimer);
  } else if (!pop.__compactTimer){
    pop.__compactTimer = setTimeout(function(){
      pop.__compactTimer = null;
      if (!pop.hidden && previewState().status !== "loading")
        pop.classList.add("is-compact");
    }, 4000);
  }
  pop.classList.toggle("is-error", p.status === "error");
  pop.classList.toggle("is-ready", p.status === "ready");
  if (pop.dataset.popupSig !== sig){
    pop.dataset.popupSig = sig;
    $("previewPopupEyebrow").textContent = "AI preview · run #" + (p.runNo || "") +
      (p.redesigns ? " · redesign " + p.redesigns : "");
    $("previewPopupSpinner").hidden = p.status !== "loading";
    $("previewPopupDot").hidden = p.status === "loading";
    $("previewPopupTrack").hidden = p.status !== "loading";
    $("previewPopupTitle").innerHTML =
      p.status === "loading" ? "Preview is being <em>generated</em>…"
      : p.status === "ready" ? "Preview is <em>ready</em>."
      : p.blocked ? "Preview <em>not generated</em>."
      : "Preview <em>didn’t come back</em>.";
    $("previewPopupSub").textContent =
      p.status === "loading"
        ? (p.retrying
            ? "That attempt didn’t come back — retrying automatically, same brief. Your debrief is ready; keep reading, this stays here."
            : "AI is designing a brand-new preview from your debrief — no saved template. Your debrief is ready; keep reading, this stays here.")
      : p.status === "ready"
        ? (state.previewStale
            ? "Things changed since this preview (answers, approval or references). See preview opens the current design in a new tab — Redesign updates it fresh."
            : "Designed by AI from your debrief — a fresh design, no saved template. See preview opens it in a new tab." +
              (p.meta && p.meta.logoEmbedded ? " Your attached logo is embedded in the header." : "") +
              (p.meta && p.meta.productsEmbedded
                ? " " + p.meta.productsEmbedded + " product image" +
                  (p.meta.productsEmbedded > 1 ? "s are" : " is") + " in the design." : "") +
              (p.meta && p.meta.namedColours && p.meta.namedColours.length
                ? " Colours used: " + p.meta.namedColours.join(", ") + " — every colour you named." : "") +
              (p.meta && (p.meta.referencesUsed || p.meta.referenceUsed)
                ? " " + (p.meta.referencesUsed > 1
                    ? p.meta.referencesUsed + " reference sites’ section blocks recreated as inspiration."
                    : "Reference section blocks recreated with blank image boxes.") : "") +
              (p.savedToBriefs
                ? " Saved with this brief on this device only — you can close this popup and reopen the preview anytime from Saved briefs below (See preview)."
                : " Keep this tab open to reopen it — this preview could not be saved on this device.") +
              " Want one thing changed? Use Edit one thing below — same design, only that element changes.")
        : p.blocked
          ? (p.error || PROPER_PROMPT_MSG)
          : ((p.error || "The preview request failed.") +
             " Your debrief is unaffected and no saved template was substituted — press Retry preview and AI designs it fresh.");
    $("previewPopupActions").hidden = p.status === "loading" || !!p.blocked;
    $("seePreviewBtn").hidden = p.status !== "ready";
    $("previewPopupRedesign").hidden = p.status !== "ready";
    $("previewPopupRetry").hidden = p.status !== "error" || !!p.blocked;
  }

  /* v81: live thumbnail inside the popup (scaled, inert) so judges
     see the design without it covering the verdict. */
  var thumb = $("previewPopupThumb"), frame = $("previewPopupFrame");
  if (thumb && frame){
    var showThumb = p.status === "ready" && !!p.html;
    var thumbSig = sig + "|" + String(p.html || "").length;
    if (showThumb && frame.dataset.thumbSig !== thumbSig){
      frame.dataset.thumbSig = thumbSig;
      try{ frame.removeAttribute("loading"); }catch(e){}
      try{ frame.srcdoc = previewFrameSrc(p.html); }catch(e){ try{ frame.srcdoc = fallbackPreviewHtml(); }catch(e2){} }
      thumb.classList.remove("has-thumb");
      frame.onload = function(){ try{ var t=(frame.contentDocument&&frame.contentDocument.body&&frame.contentDocument.body.innerText||"").trim(); if(t.length>20) thumb.classList.add("has-thumb"); }catch(e){ thumb.classList.add("has-thumb"); } };
    }
    thumb.hidden = !showThumb;
  }
  syncPreviewEditBox();
  /* Meta refreshes every timer tick while generating (elapsed).
     Ready shows architecture only — never model/cost/credits. */
  /* v80: expanded popup meta is architecture ONLY. Scrub even the
     architecture string so a stale saved meta / server change can
     never surface a model name, cost or credits in the popup. */
  var archLabel = String((p.meta && p.meta.architecture) || "")
    .replace(/[^A-Za-z0-9 +&'\/-]/g, " ")
    .replace(/\b(gemma|qwen|deepseek|glm|credits?|cost|usd|model)\b[^·]*/gi, "")
    .replace(/\s+/g, " ").trim().slice(0, 60);
  $("previewPopupMeta").textContent =
    p.status === "loading"
      ? "Attempt " + (p.attempt || 1) + " of 3 · " + previewElapsedText()
      : p.status === "ready"
        ? ("Fresh every debrief" + (archLabel ? " · " + archLabel : ""))
        : p.blocked
          ? "No preview call was made"
          : "No saved template was substituted";
  if (typeof syncHandoffBtn === "function") syncHandoffBtn();
}
function syncPreviewToolbar(){ renderPreviewPopup(); }
function renderGhost(){ renderPreviewPopup(); }
/* See preview: the decoded, validated design opens in a NEW TAB.
   A Blob URL carries the standalone document; decode again here
   defensively so entity-encoded markup can never open raw. */
function openPreviewInNewTab(){
  var p = previewState();
  if (p.status !== "ready" || !p.html){
    toast("Preview isn’t ready yet — wait for the popup to say it is.");
    return;
  }
  var html = sanitizePreviewHtml(p.html);
  if (!html){
    toast("Preview came back blank or unreadable — press Redesign in the popup for a fresh design.");
    return;
  }
  openHtmlInNewTab(html);
  toast("Preview opened in a new tab — run #" + p.runNo +
    (p.redesigns ? " · redesign " + p.redesigns : "") + ".");
}


/* ============ v69: edit ONE element, same design ============
   The current preview HTML + one instruction go to /api/preview
   (mode:"edit"). The server instructs the model to return the SAME
   document with only that element changed and rejects results whose
   diff is too large (redesign in disguise) — the old preview then
   stays untouched. Every applied edit pushes the previous version
   onto a stack (max 10) so Undo restores it exactly. */
function syncPreviewEditBox(){
  var box = $("previewEditBox");
  if (!box) return;
  var p = previewState();
  var show = p.status === "ready" && !!p.html;
  box.hidden = !show;
  if (!show) return;
  var input = $("previewEditInput"), apply = $("previewEditApply"),
      undo = $("previewEditUndo"), ver = $("previewEditVersion");
  if (input) input.disabled = !!p.editing;
  if (apply){
    apply.disabled = !!p.editing;
    apply.textContent = p.editing ? "Editing…" : "Apply edit";
  }
  if (undo) undo.hidden = !(p.versions && p.versions.length) || !!p.editing;
  if (ver) ver.textContent = p.editing
    ? "AI is changing only that element…"
    : (p.editCount ? "Edit " + p.editCount + " applied · same design" : "");
  var see = $("seePreviewBtn"), re = $("previewPopupRedesign");
  if (see) see.disabled = !!p.editing;
  if (re) re.disabled = !!p.editing;
}
function applyPreviewEdit(){
  var p = previewState();
  var input = $("previewEditInput");
  var instruction = input ? String(input.value || "").trim() : "";
  if (p.status !== "ready" || !p.html){
    errorToast("No preview to edit yet — debrief first, wait for Preview is ready, then edit one thing.");
    return;
  }
  if (p.editing) return;
  if (instruction.length < 3){
    errorToast("Describe the one change first — e.g. “make the hero heading gold” or “logo bada karo”.");
    if (input) input.focus();
    return;
  }
  if (instruction.length > 500){
    errorToast("That edit is too long — describe ONE element change in under 500 characters.");
    return;
  }
  var previousHtml = p.html, previousMeta = p.meta;
  p.editing = true;
  previewPopupDismissedKey = "";
  renderGhost();
  var ctrl = ("AbortController" in window) ? new AbortController() : null;
  var abortTimer = ctrl ? setTimeout(function(){ ctrl.abort(); }, 65000) : null;
  fetch("/api/preview", {
    method:"POST", cache:"no-store",
    headers:{"Content-Type":"application/json", "Accept":"application/json"},
    body:JSON.stringify({mode:"edit", editInstruction:instruction,
      currentHtml:previousHtml,
      brief:{originalBrief:state.briefText || ""}}),
    signal: ctrl ? ctrl.signal : undefined
  }).then(function(r){
    return r.text().then(function(body){
      var data = null;
      try{ data = JSON.parse(body); }catch(e){}
      if (!r.ok || !data || data.error || !data.html){
        var detail = data && (data.detail || data.error)
          ? cleanBackendText(data.detail || data.error) : "";
        throw new Error("Preview edit failed (" + r.status + ")" +
          (detail ? ": " + detail : "") +
          " — your preview is unchanged.");
      }
      var decoded = validatePreviewHtml(data.html);
      if (!decoded)
        throw new Error("Preview edit came back blank or unreadable — your preview is unchanged.");
      data.html = decoded;
      return data;
    });
  }).then(function(data){
    if (abortTimer) clearTimeout(abortTimer);
    p.editing = false;
    if (p.html !== previousHtml){ renderGhost(); return; } /* superseded */
    p.versions = (p.versions || []).concat([{html:previousHtml,
      meta:previousMeta, instruction:instruction}]).slice(-10);
    p.html = String(data.html);
    p.meta = Object.assign({}, previousMeta || {}, data.meta || {});
    p.editCount = (p.editCount || 0) + 1;
    if (input) input.value = "";
    var savedOk = saveCurrentBriefPreview();
    renderGhost();
    var sim = data.meta && data.meta.diffSimilarity != null
      ? " (design similarity " + Math.round(data.meta.diffSimilarity * 100) + "%)" : "";
    var renamed = data.meta && data.meta.renamedInstances > 1
      ? " — applied to all " + data.meta.renamedInstances + " matching places" : "";
    toast("Edit applied — same design" + renamed + sim +
      (savedOk ? ", saved in Saved briefs" : "") +
      ". Press See preview to view it, or Undo edit to go back.");
  }).catch(function(err){
    if (abortTimer) clearTimeout(abortTimer);
    p.editing = false;
    renderGhost();
    errorToast(err && err.name === "AbortError"
      ? "Preview edit timed out — your preview is unchanged. Try the same edit again."
      : ((err && err.message) || "Preview edit failed — your preview is unchanged."));
  });
}
function undoPreviewEdit(){
  var p = previewState();
  if (p.editing || !p.versions || !p.versions.length) return;
  var prev = p.versions[p.versions.length - 1];
  p.versions = p.versions.slice(0, -1);
  p.html = prev.html; p.meta = prev.meta;
  p.editCount = Math.max(0, (p.editCount || 1) - 1);
  saveCurrentBriefPreview();
  renderGhost();
  toast("Edit undone — back to the previous preview, exactly as it was.");
}
var previewEditApplyEl = $("previewEditApply");
if (previewEditApplyEl)
  previewEditApplyEl.addEventListener("click", applyPreviewEdit);
var previewEditUndoEl = $("previewEditUndo");
if (previewEditUndoEl)
  previewEditUndoEl.addEventListener("click", undoPreviewEdit);
var previewEditInputEl = $("previewEditInput");
if (previewEditInputEl)
  previewEditInputEl.addEventListener("keydown", function(ev){
    if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)){
      ev.preventDefault(); applyPreviewEdit();
    }
  });

/* ============ Saved briefs: preview saved WITH the brief ============
   When a preview finishes (first design, redesign or retry), the brief
   is saved to localStorage WITH its preview HTML — prompt, clarity,
   date and design together — newest first, capped at 10. Redesigning
   the same run updates that entry's preview instead of duplicating it.
   If storage is full, the oldest entries are dropped until it fits;
   a single oversized preview is retried with embedded data: images
   stripped. Saved briefs live on this device only. Entries saved
   before previews were kept (no previewHtml) list honestly as
   "no preview saved — debrief again" rather than a blank box. */
var SAVED_BRIEFS_KEY = "briefready-saved-briefs-v1";
var SAVED_BRIEFS_MAX = 10;
var savedBriefsSessionId = Date.now().toString(36) + "-" +
  Math.random().toString(36).slice(2, 9);
function savedBriefSnippet(prompt){
  var s = String(prompt || "").replace(/\s+/g, " ").trim();
  return s.length > 180 ? s.slice(0, 177).trim() + "\u2026" : s;
}
function normalizeSavedBrief(e, i){
  if (!e || typeof e !== "object") return null;
  var prompt = String(e.prompt || e.text || e.brief || e.originalBrief || "");
  var previewHtml = String(e.previewHtml || e.preview || e.html ||
                           e.preview_html || "");
  if (!prompt.trim() && !previewHtml.trim()) return null;
  var clarity = e.clarity != null ? e.clarity : e.score;
  var history = (Array.isArray(e.history) ? e.history : [])
    .filter(function(h){ return h && typeof h === "object" && h.previewHtml; })
    .map(function(h){
      return {runNo:h.runNo || null, redesigns:h.redesigns || 0,
              date:String(h.date || ""), clarity:(h.clarity != null &&
                isFinite(Number(h.clarity))) ? Math.round(Number(h.clarity)) : null,
              previewHtml:String(h.previewHtml || "")};
    }).slice(0, 3);
  return {
    id: String(e.id || ("saved-" + i + "-" + (e.date || e.createdAt || ""))),
    clientName: String(e.clientName || e.client || e.project || "").trim(),
    prompt: prompt,
    snippet: String(e.snippet || savedBriefSnippet(prompt)),
    clarity: (clarity != null && isFinite(Number(clarity)))
      ? Math.round(Number(clarity)) : null,
    date: String(e.date || e.createdAt || e.savedAt || e.ts || ""),
    previewHtml: previewHtml,
    runNo: e.runNo || null,
    redesigns: e.redesigns || 0,
    sessionId: String(e.sessionId || ""),
    history: history,
    /* Verdict snapshot (post-v72): reopening a saved brief restores
       verdict/answers/approval with no new AI call. Old entries
       without one still list (Load prompt + fresh debrief). */
    snapshot: (e.snapshot && typeof e.snapshot === "object" &&
               e.snapshot.items) ? e.snapshot : null,
    approved: !!(e.approved ||
      (e.snapshot && e.snapshot.approved))
  };
}
function loadSavedBriefs(){
  try{
    var raw = localStorage.getItem(SAVED_BRIEFS_KEY);
    if (!raw) return [];
    var parsed = JSON.parse(raw);
    var list = Array.isArray(parsed) ? parsed
      : (parsed && Array.isArray(parsed.entries) ? parsed.entries : []);
    return list.map(normalizeSavedBrief).filter(Boolean)
      .slice(0, SAVED_BRIEFS_MAX);
  }catch(e){ return []; }
}
function persistSavedBriefs(entries){
  var list = entries.slice(0, SAVED_BRIEFS_MAX);
  while (list.length){
    try{
      localStorage.setItem(SAVED_BRIEFS_KEY, JSON.stringify(list));
      return list;
    }catch(e){
      /* Quota: shed oldest run-history previews first (latest design
         per brief always survives), then oldest entries. */
      var trimmed = false;
      for (var hi = list.length - 1; hi >= 0 && !trimmed; hi--){
        if (list[hi].history && list[hi].history.length > 1){
          list[hi] = Object.assign({}, list[hi],
            {history:list[hi].history.slice(0, list[hi].history.length - 1)});
          trimmed = true;
        }
      }
      if (trimmed) continue;
      /* Next shed the bulky AI brief inside snapshots, then whole
         snapshots (oldest first) — preview + prompt always survive. */
      for (var si = list.length - 1; si >= 0 && !trimmed; si--){
        if (list[si].snapshot && list[si].snapshot.aiBrief){
          var snapCopy = Object.assign({}, list[si].snapshot);
          delete snapCopy.aiBrief;
          list[si] = Object.assign({}, list[si], {snapshot:snapCopy});
          trimmed = true;
        }
      }
      if (trimmed) continue;
      for (var sj = list.length - 1; sj >= 0 && !trimmed; sj--){
        if (list[sj].snapshot){
          list[sj] = Object.assign({}, list[sj], {snapshot:null});
          trimmed = true;
        }
      }
      if (trimmed) continue;
      if (list.length > 1){ list = list.slice(0, list.length - 1); continue; }
      /* One entry alone is too big (usually embedded data: images in
         the design): strip those and try once more before giving up. */
      var stripped = Object.assign({}, list[0], {
        previewHtml: String(list[0].previewHtml || "")
          .replace(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g, "")
      });
      if (stripped.previewHtml === list[0].previewHtml) return null;
      try{
        localStorage.setItem(SAVED_BRIEFS_KEY, JSON.stringify([stripped]));
        return [stripped];
      }catch(e2){ return null; }
    }
  }
  try{ localStorage.removeItem(SAVED_BRIEFS_KEY); }catch(e){}
  return [];
}
function approvalStoredForVerdict(key){
  try{
    var raw = localStorage.getItem(key);
    var obj = raw ? JSON.parse(raw) : null;
    if (!obj || !state.approved) return null;
    if (obj.verdictId && state.verdictId &&
        obj.verdictId !== state.verdictId) return null;
    return obj;
  }catch(e){ return null; }
}
function verdictSnapshot(){
  if (!state.analyzed) return null;
  function clone(v){
    try{ return JSON.parse(JSON.stringify(v == null ? null : v)); }
    catch(e){ return null; }
  }
  return {
    v:1,
    items: clone({confirmed:confirmedItems(),
                  unclear:state.items.unclear, missing:state.items.missing}),
    known: clone(state.known) || {},
    typos: clone(state.typos) || [],
    aiFlags: clone(state.aiFlags),
    aiCriteria: clone(state.aiCriteria),
    focusPoints: clone(state.focusPoints) || [],
    rejected: clone(state.rejected) || [],
    answers: clone(state.answers) || {},
    answerRecords: clone(state.answerRecords) || [],
    approved: !!state.approved,
    verdictId: state.verdictId || "",
    clarity: state.clarity,
    detectedArch: state.detectedArch || "",
    detectedVar: state.detectedVar || "",
    layoutComp: state.layoutComp || 0,
    lastLayoutKey: state.lastLayoutKey || "",
    layoutRun: state.layoutRun || 0,
    runCount: state.runCount || 0,
    suggestions: clone(state.suggestions) || [],
    addedSuggestions: clone(state.addedSuggestions) || [],
    scannedAnswersKey: state.scannedAnswersKey || "[]",
    lastRescan: clone(state.lastRescan),
    rescanCount: state.rescanCount || 0,
    briefText: state.briefText || "",
    originalBriefText: state.originalBriefText || state.briefText || "",
    aiBrief: clone(state.aiBrief),
    approvalRecord: clone(approvalStoredForVerdict(
      "briefready-approval-record-v1")),
    approvalBaseline: clone(approvalStoredForVerdict(
      "briefready-approved-baseline-v1")),
    corrected: ($("corrected") || {}).value || ""
  };
}
/* Keep the saved entry in step when answers/approval change after
   the preview was saved (approval import, answer save, ticks). */
var savedSnapshotTimer = null;
function updateSavedBriefSnapshot(){
  if (!state.analyzed) return false;
  var prompt = String(state.originalBriefText || state.briefText || "").trim();
  if (!prompt) return false;
  var entries = loadSavedBriefs(), idx = -1;
  entries.forEach(function(e, i){
    if (idx < 0 && e.prompt === prompt) idx = i;
  });
  if (idx < 0) return false;
  entries[idx] = Object.assign({}, entries[idx], {
    snapshot: verdictSnapshot(),
    approved: !!state.approved,
    clarity: (state.clarity != null && isFinite(Number(state.clarity)))
      ? Math.round(Number(state.clarity)) : entries[idx].clarity,
    clientName: (state.clientName || "").trim() || entries[idx].clientName
  });
  var saved = persistSavedBriefs(entries);
  renderSavedBriefs(saved || loadSavedBriefs());
  return !!saved;
}
function scheduleSavedSnapshotUpdate(){
  if (state.__reopeningSnapshot) return;
  clearTimeout(savedSnapshotTimer);
  savedSnapshotTimer = setTimeout(updateSavedBriefSnapshot, 700);
}
window.__BRIEFREADY_UPDATE_SAVED_SNAPSHOT__ = updateSavedBriefSnapshot;
/* Reopen a saved verdict exactly as it was — no AI call, prompt box
   stays empty (original kept internally), approval restored. */
function reopenSavedBrief(entry, opts){
  opts = opts || {};
  if (!entry || !entry.snapshot) return false;
  if (typeof analyseInFlight !== "undefined" && analyseInFlight){
    toast("A debrief is already running — let it finish, or cancel it first.");
    return false;
  }
  var snap = JSON.parse(JSON.stringify(entry.snapshot));
  state.__reopeningSnapshot = true;
  clearHiddenTranscript("reopen-saved");
  clearStaleWhatsAppStatus();
  resetAnalysisToEmpty();
  state.items = {
    /* Legacy snapshots listed rejected rows inside Confirmed; they
       move to state.rejected so count = listed confirmed rows. */
    confirmed: (snap.items.confirmed || []).filter(function(i){
      return i && !i.rejected; }),
    unclear: (snap.items.unclear || []).slice(),
    missing: (snap.items.missing || []).slice()
  };
  var maxId = uid;
  ["confirmed","unclear","missing"].forEach(function(cat){
    state.items[cat].forEach(function(it){
      if (typeof it.id !== "number") it.id = ++maxId;
      else if (it.id > maxId) maxId = it.id;
    });
  });
  uid = maxId;
  state.known = snap.known || {};
  state.typos = snap.typos || [];
  state.aiFlags = snap.aiFlags || null;
  state.aiCriteria = snap.aiCriteria || null;
  state.focusPoints = snap.focusPoints || [];
  state.rejected = snap.rejected || [];
  (snap.items.confirmed || []).forEach(function(i){
    if (i && i.rejected){
      var nm = String(i.text || "").replace(/^Rejected[^:]*:\s*/i, "").trim().toLowerCase();
      if (nm && state.rejected.indexOf(nm) === -1) state.rejected.push(nm);
    }
  });
  state.answerRecords = snap.answerRecords || [];
  state.answers = snap.answers || {};
  rebuildAnswersDict();
  /* v92: existing session — answers already on record (incl.
     "No logo yet") hide their questions on reopen, no rescan. */
  if (typeof markAnsweredItems === "function") markAnsweredItems();
  state.verdictId = snap.verdictId ||
    ("legacy-" + (entry.id || "") + "-" + (snap.clarity != null ? snap.clarity : ""));
  state.approved = !!snap.approved;
  /* v82 exact round-trip: saved clarity/items/questions restore
     byte-for-byte — no recompute, no sanitize mutation on reopen
     (live v81: 97->100, unclear 4->3, questions 6->5). */
  state.clarity = (snap.clarity != null) ? snap.clarity : null;
  state.exactClarity = state.clarity;
  state.detectedArch = snap.detectedArch || "";
  state.detectedVar = snap.detectedVar || "";
  state.layoutComp = snap.layoutComp || 0;
  state.lastLayoutKey = snap.lastLayoutKey || "";
  state.layoutRun = snap.layoutRun || entry.runNo || 0;
  state.runCount = Math.max(state.runCount || 0, snap.runCount || 0,
                            entry.runNo || 0);
  noteRunNo(state.runCount);
  state.suggestions = snap.suggestions || [];
  state.addedSuggestions = snap.addedSuggestions || [];
  state.scannedAnswersKey = snap.scannedAnswersKey || "[]";
  state.lastRescan = snap.lastRescan || null;
  state.rescanCount = snap.rescanCount || 0;
  state.originalBriefText = snap.originalBriefText || entry.prompt || "";
  state.briefText = state.originalBriefText || snap.briefText || "";
  state.aiBrief = snap.aiBrief || null;
  state.aiUsed = true; state.deepUsed = true;
  state.analyzed = true;
  state.promptClearedAfterDebrief = true;
  state.clientName = entry.clientName || "";
  document.body.classList.add("has-debrief");
  if ($("brief")) $("brief").value = "";
  var cn = $("clientName"); if (cn) cn.value = state.clientName;
  var archSel = $("archSel"), varSel = $("varSel");
  if (archSel) archSel.value =
    ARCHETYPES[state.detectedArch] ? state.detectedArch : "";
  if (varSel) varSel.value =
    VARIANTS.indexOf(state.detectedVar) !== -1 ? state.detectedVar : "";
  var savedHtml = entry.previewHtml
    ? sanitizePreviewHtml(entry.previewHtml) : null;
  state.preview = savedHtml
    ? {status:"ready", html:savedHtml, meta:null, error:"",
       runNo:entry.runNo || state.layoutRun || 1,
       redesigns:entry.redesigns || 0, seed:"", versions:[],
       editCount:0, editing:false, savedToBriefs:true, verdictId:state.verdictId}
    : {status:"empty", html:"", meta:null, error:"", runNo:0,
       redesigns:0, seed:"", versions:[], editCount:0, editing:false};
  /* Popup stays closed on reopen — See preview in Saved briefs (or
     Redesign) brings the design up; it must not cover Debrief. */
  previewPopupDismissedKey = previewPopupKey();
  if ($("detectNote")) $("detectNote").textContent =
    "Saved verdict reopened — no new AI call. Clarity, answers" +
    (state.approved ? " and client approval" : "") +
    " restored from Saved briefs on this device.";
  if (typeof window.__BRIEFREADY_RESTORE_APPROVAL__ === "function")
    try{ window.__BRIEFREADY_RESTORE_APPROVAL__(state.verdictId,
      snap.approvalRecord || null, snap.approvalBaseline || null,
      state.approved); }catch(e){}
  else
    /* v84: auto-restore on reload runs in script.js BEFORE
       final-features.js defines the approval restore — queue it so
       final-features applies THIS verdict's approval on init.
       Without this, reload restored the verdict but not approval. */
    window.__BRIEFREADY_PENDING_APPROVAL_RESTORE__ = {
      verdictId: state.verdictId,
      record: snap.approvalRecord || null,
      baseline: snap.approvalBaseline || null,
      approved: state.approved };
  renderXray();
  renderCats();
  renderSuggestions();
  refreshCorrected();
  renderGate();
  renderPreview(true);
  state.__reopeningSnapshot = false;
  refreshApprovalScopeSoon("reopen");
  if (!opts.quiet){
    var verdict = $("verdict");
    if (verdict && verdict.scrollIntoView)
      verdict.scrollIntoView({behavior:"smooth", block:"start"});
    toast("Saved verdict reopened ✓ — clarity " +
      (state.clarity == null ? "not scored" : state.clarity + "/100") +
      (state.approved ? ", client approved ✓" : "") +
      ". No AI call; prompt box stays clear.");
  }
  return true;
}
/* Return-link import matching: find the saved run for this brief and
   reopen it so the approval lands on the right verdict. */
window.__BRIEFREADY_REOPEN_SAVED_BY_PROMPT__ = function(prompt){
  var target = String(prompt || "").trim();
  if (!target) return false;
  var entry = loadSavedBriefs().filter(function(e){
    return e.prompt === target && e.snapshot;
  })[0];
  return entry ? reopenSavedBrief(entry, {quiet:true}) : false;
};
/* v83: Saved briefs save at VERDICT time (not only when a preview
   finishes), and a last-verdict marker lets a refresh restore the
   verdict. Prompt box stays empty on open/reload (owner rule) —
   only the verdict comes back. Clear everything removes the
   marker, so a cleared session never resurrects. */
var LAST_VERDICT_KEY = "briefready-last-verdict-v1";
function saveVerdictToSavedBriefs(){
  if (!state.analyzed) return false;
  var prompt = String(state.originalBriefText || state.briefText || "").trim();
  if (!prompt) return false;
  var entries = loadSavedBriefs(), existing = -1;
  entries.forEach(function(e, i){
    if (existing < 0 && e.prompt === prompt) existing = i;
  });
  var prev = existing >= 0 ? entries[existing] : null;
  var entry = {
    id: prev ? prev.id
      : "saved-" + Date.now().toString(36) + "-" +
        Math.random().toString(36).slice(2, 8),
    clientName: (state.clientName ||
                 (($("clientName") || {}).value || "")).trim() ||
                (prev ? prev.clientName || "" : ""),
    prompt: prompt,
    snippet: savedBriefSnippet(prompt),
    clarity: (state.clarity != null && isFinite(Number(state.clarity)))
      ? Math.round(Number(state.clarity)) : (prev ? prev.clarity : null),
    date: new Date().toISOString(),
    previewHtml: prev ? prev.previewHtml || "" : "",
    runNo: state.layoutRun || state.runCount ||
           (prev ? prev.runNo : null),
    redesigns: prev ? prev.redesigns || 0 : 0,
    sessionId: savedBriefsSessionId,
    history: prev ? prev.history || [] : [],
    snapshot: verdictSnapshot(),
    approved: !!state.approved
  };
  if (existing >= 0) entries.splice(existing, 1);
  entries.unshift(entry);
  var saved = persistSavedBriefs(entries.slice(0, SAVED_BRIEFS_MAX));
  try{
    localStorage.setItem(LAST_VERDICT_KEY, JSON.stringify({
      id: entry.id, prompt: prompt,
      verdictId: state.verdictId || "", at: entry.date}));
  }catch(e){}
  renderSavedBriefs(saved || loadSavedBriefs());
  return !!saved;
}
function restoreLastVerdictOnLoad(){
  try{
    if (document.body.classList.contains("client-approval-mode"))
      return false;
    if (typeof incomingBriefLoad === "function" && incomingBriefLoad())
      return false;
    if (window.__BRIEFREADY_BRIEF_TOUCHED__) return false;
    if (state.analyzed) return false;
    var raw = localStorage.getItem(LAST_VERDICT_KEY);
    var marker = raw ? JSON.parse(raw) : null;
    if (marker && marker.cleared) return false;
    var entry;
    if (marker && marker.prompt){
      entry = loadSavedBriefs().filter(function(e){
        return e.snapshot && e.prompt === marker.prompt &&
          (!marker.verdictId || !e.snapshot.verdictId ||
           e.snapshot.verdictId === marker.verdictId);
      })[0];
    } else if (!raw){
      /* v84 fallback: verdict saved before the marker existed
         (pre-v83) — restore the most recent saved verdict.
         Clear everything writes a cleared marker, so this can
         never resurrect a cleared session. */
      entry = loadSavedBriefs().filter(function(e){ return e.snapshot; })[0];
    }
    if (!entry) return false;
    var ok = reopenSavedBrief(entry, {quiet:true});
    if (ok && $("brief")) $("brief").value = "";
    return ok;
  }catch(e){ return false; }
}
function saveCurrentBriefPreview(){
  var p = previewState();
  if (p.status !== "ready" || !p.html) return false;
  var prompt = String(state.originalBriefText || state.briefText || "").trim();
  if (!prompt) return false;
  var entries = loadSavedBriefs();
  var existing = -1;
  entries.forEach(function(e, i){
    if (existing < 0 && e.prompt === prompt) existing = i;
  });
  var prev = existing >= 0 ? entries[existing] : null;
  var sameRun = prev && prev.sessionId === savedBriefsSessionId &&
                prev.runNo === p.runNo;
  /* Run history (v57): keep the last 3 previews of this brief. A
     redesign of the same run replaces its history slot; a fresh run
     pushes a new one. */
  var history = prev ? (prev.history || []).slice() : [];
  var slot = {runNo:p.runNo || null, redesigns:p.redesigns || 0,
              date:new Date().toISOString(),
              clarity:(state.clarity != null && isFinite(Number(state.clarity)))
                ? Math.round(Number(state.clarity)) : null,
              previewHtml:String(p.html)};
  if (sameRun && history.length && history[0].runNo === slot.runNo)
    history[0] = slot;
  else if (!history.some(function(h){ return h.previewHtml === slot.previewHtml; }))
    history.unshift(slot);
  history = history.slice(0, 3);
  var entry = {
    id: prev ? prev.id
      : "saved-" + Date.now().toString(36) + "-" +
        Math.random().toString(36).slice(2, 8),
    clientName: (state.clientName ||
                 (($("clientName") || {}).value || "")).trim() ||
                (prev ? prev.clientName || "" : ""),
    prompt: prompt,
    snippet: savedBriefSnippet(prompt),
    clarity: slot.clarity,
    date: slot.date,
    previewHtml: String(p.html),
    runNo: p.runNo || null,
    redesigns: p.redesigns || 0,
    sessionId: savedBriefsSessionId,
    history: history,
    snapshot: verdictSnapshot(),
    approved: !!state.approved
  };
  if (existing >= 0) entries.splice(existing, 1);
  entries.unshift(entry);
  var saved = persistSavedBriefs(entries.slice(0, SAVED_BRIEFS_MAX));
  p.savedToBriefs = !!saved;
  renderSavedBriefs(saved || loadSavedBriefs());
  return !!saved;
}
function formatSavedBriefDate(iso){
  var d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return iso ? String(iso) : "date not saved";
  try{
    return d.toLocaleString(undefined, {day:"numeric", month:"short",
      year:"numeric", hour:"numeric", minute:"2-digit"});
  }catch(e){ return d.toLocaleString(); }
}
function openHtmlInNewTab(html){
  var url = URL.createObjectURL(new Blob([html], {type:"text/html;charset=utf-8"}));
  var a = document.createElement("a");
  a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function(){ URL.revokeObjectURL(url); }, 120000);
}
var savedSearchQuery = "";
function renderSavedBriefs(entriesOpt){
  var box = $("savedBriefsList");
  if (!box) return;
  var allEntries = entriesOpt || loadSavedBriefs();
  var q = savedSearchQuery.trim().toLowerCase();
  var entries = q ? allEntries.filter(function(e){
    return ((e.clientName || "") + " " + e.prompt + " " + (e.snippet || ""))
      .toLowerCase().indexOf(q) !== -1;
  }) : allEntries;
  var note = $("savedBriefsNote");
  if (note)
    note.textContent = (allEntries.length
      ? allEntries.length + " saved \u00b7 " : "") +
      "This device only \u00b7 last " + SAVED_BRIEFS_MAX +
      " \u00b7 export/import JSON.";
  var expBtn = $("savedExportBtn");
  if (expBtn) expBtn.disabled = !allEntries.length;
  if (q && allEntries.length && !entries.length){
    box.innerHTML = '<p class="saved-empty">No saved brief matches \u201c' +
      esc(savedSearchQuery.trim()) + '\u201d \u2014 clear the search to see all ' +
      allEntries.length + '.</p>';
    return;
  }
  if (!entries.length){
    box.innerHTML = '<p class="saved-empty">No saved briefs yet \u2014 debrief one and it lands here.</p>';
    return;
  }
  var sanitized = entries.map(function(e){
    return e.previewHtml ? sanitizePreviewHtml(e.previewHtml) : null;
  });
  box.innerHTML = '<ul class="saved-list">' + entries.map(function(e, i){
    var hasPreview = !!sanitized[i];
    var meta = (e.clientName
        ? '<span class="saved-client">' + esc(e.clientName) + '</span> \u00b7 ' : "") +
      esc(formatSavedBriefDate(e.date)) +
      (e.clarity != null ? " \u00b7 <b>clarity " + e.clarity + "/100</b>" : "") +
      (e.approved ? " \u00b7 <b>client approved \u2713</b>" : "") +
      (e.runNo ? " \u00b7 run #" + esc(e.runNo) : "") +
      (e.redesigns ? " \u00b7 redesign " + esc(e.redesigns) : "");
    return '<li class="saved-row">' +
      (hasPreview
        ? '<div class="saved-thumb"><iframe sandbox="" tabindex="-1" ' +
          'aria-hidden="true" title="Saved preview thumbnail" ' +
          'data-saved-thumb="' + i + '"></iframe></div>'
        : '<div class="saved-thumb saved-thumb-none">No preview saved ' +
          '\u2014 debrief again to design one.</div>') +
      '<div><p class="saved-meta">' + meta + '</p>' +
      '<p class="saved-snippet">\u201c' + esc(e.snippet || e.prompt) + '\u201d</p>' +
      (hasPreview ? ""
        : '<p class="saved-nopreview">No preview saved for this brief ' +
          '\u2014 load the prompt and debrief again; the new preview ' +
          'will be saved here.</p>') +
      '<div class="saved-actions">' +
      '<button type="button" class="saved-reopen" data-saved-reopen="' + i + '"' +
        (e.snapshot ? "" : ' disabled title="Saved before verdict restore existed — Load prompt and debrief fresh"') +
        '>Reopen verdict</button>' +
      '<button type="button" class="saved-see" data-saved-see="' + i + '"' +
        (hasPreview ? "" : " disabled") + '>See preview \u2197</button>' +
      '<button type="button" data-saved-load="' + i + '">Load prompt</button>' +
      '<button type="button" class="saved-remove" data-saved-remove="' + i +
        '">Remove</button>' +
      '</div>' +
      ((e.history && e.history.length >= 1)
        ? '<div class="saved-history"><span>Run history:</span>' +
          e.history.map(function(h, hi){
            return '<button type="button" data-saved-history="' + i + ":" + hi + '">' +
              (h.runNo ? "Run #" + esc(h.runNo) : "Earlier run") +
              (h.date ? " \u00b7 " + esc(formatSavedBriefDate(h.date)) : "") +
              (h.redesigns ? " \u00b7 redesign " + esc(h.redesigns) : "") +
              (hi === 0 ? " (latest)" : "") + ' \u2197</button>';
          }).join("") + '</div>'
        : "") +
      '</div></li>';
  }).join("") + '</ul>';
  /* Thumbnails are the actual saved designs, sandboxed (no scripts)
     and scaled down; srcdoc is set as a property, never interpolated. */
  Array.prototype.forEach.call(box.querySelectorAll("[data-saved-thumb]"),
    function(frame){
      frame.srcdoc = sanitized[Number(frame.dataset.savedThumb)] || fallbackPreviewHtml();
    });
  Array.prototype.forEach.call(box.querySelectorAll("[data-saved-see]"),
    function(btn){
      btn.addEventListener("click", function(){
        var i = Number(btn.dataset.savedSee), e = entries[i];
        if (!sanitized[i]){
          toast("No preview saved for this brief \u2014 load the prompt and debrief again.");
          return;
        }
        openHtmlInNewTab(sanitized[i]);
        toast("Saved preview opened in a new tab" +
          (e && e.date ? " \u2014 saved " + formatSavedBriefDate(e.date) : "") + ".");
      });
    });
  Array.prototype.forEach.call(box.querySelectorAll("[data-saved-reopen]"),
    function(btn){
      btn.addEventListener("click", function(){
        var e = entries[Number(btn.dataset.savedReopen)];
        if (!e || !e.snapshot){
          toast("This saved brief has no verdict snapshot — Load prompt and debrief fresh.");
          return;
        }
        reopenSavedBrief(e);
      });
    });
  Array.prototype.forEach.call(box.querySelectorAll("[data-saved-load]"),
    function(btn){
      btn.addEventListener("click", function(){
        var e = entries[Number(btn.dataset.savedLoad)];
        if (!e) return;
        if (typeof analyseInFlight !== "undefined" && analyseInFlight){
          toast("A debrief is already running \u2014 let it finish, or cancel it first.");
          return;
        }
        /* Fresh debrief path: clear any stale verdict/hidden voice
           so it cannot look like it belongs to this prompt. */
        if (state.analyzed) resetAnalysisToEmpty();
        clearHiddenTranscript("load-saved-prompt");
        clearStaleWhatsAppStatus();
        $("brief").value = e.prompt;
        window.__BRIEFREADY_BRIEF_TOUCHED__ = true;
        state.clientName = e.clientName || "";
        var cn = $("clientName"); if (cn) cn.value = state.clientName;
        renderGate();
        refreshApprovalScopeSoon("load-saved-prompt");
        var scan = $("scan");
        if (scan && scan.scrollIntoView)
          scan.scrollIntoView({behavior:"smooth", block:"start"});
        $("brief").focus({preventScroll:true});
        toast("Saved prompt loaded \u2014 press Debrief with AI to run it fresh.");
      });
    });
  Array.prototype.forEach.call(box.querySelectorAll("[data-saved-history]"),
    function(btn){
      btn.addEventListener("click", function(){
        var parts = String(btn.dataset.savedHistory).split(":");
        var e = entries[Number(parts[0])];
        var h = e && e.history && e.history[Number(parts[1])];
        if (!h || !h.previewHtml){
          toast("That run’s preview is no longer saved.");
          return;
        }
        openHtmlInNewTab(sanitizePreviewHtml(h.previewHtml));
        toast("Run " + (h.runNo ? "#" + h.runNo : "preview") +
          " opened in a new tab" +
          (h.date ? " \u2014 saved " + formatSavedBriefDate(h.date) : "") + ".");
      });
    });
  Array.prototype.forEach.call(box.querySelectorAll("[data-saved-remove]"),
    function(btn){
      btn.addEventListener("click", function(){
        var e = entries[Number(btn.dataset.savedRemove)];
        if (!e) return;
        var kept = loadSavedBriefs().filter(function(x){ return x.id !== e.id; });
        persistSavedBriefs(kept);
        renderSavedBriefs(kept);
        toast("Saved brief removed from this device.");
      });
    });
}
renderSavedBriefs();
/* Saved-brief tools (v57): search by client/project/words, export a JSON
   backup, import one back (merged, de-duplicated, capped at the max). */
(function(){
  var cnInput = $("clientName");
  if (cnInput) cnInput.addEventListener("input", function(){
    state.clientName = cnInput.value;
  });
  var search = $("savedSearch"), exp = $("savedExportBtn"),
      imp = $("savedImportBtn"), file = $("savedImportInput"),
      note = $("savedToolsNote");
  if (search) search.addEventListener("input", function(){
    savedSearchQuery = search.value;
    renderSavedBriefs();
  });
  if (exp) exp.addEventListener("click", function(){
    var entries = loadSavedBriefs();
    if (!entries.length){ toast("No saved briefs to export yet."); return; }
    var payload = {app:"BriefReady", kind:"saved-briefs",
                   exportedAt:new Date().toISOString(), entries:entries};
    var url = URL.createObjectURL(new Blob(
      [JSON.stringify(payload, null, 2) + "\n"], {type:"application/json"}));
    var a = document.createElement("a");
    a.href = url; a.download = "briefready-saved-briefs.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
    if (note) note.textContent = "Exported " + entries.length +
      " saved brief" + (entries.length === 1 ? "" : "s") + " ✓";
    toast("Saved briefs exported — briefready-saved-briefs.json");
  });
  if (imp && file) imp.addEventListener("click", function(){ file.click(); });
  if (file) file.addEventListener("change", function(){
    var f = file.files && file.files[0];
    file.value = "";
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function(){
      try{
        var parsed = JSON.parse(String(reader.result || ""));
        var list = Array.isArray(parsed) ? parsed
          : (parsed && Array.isArray(parsed.entries) ? parsed.entries : null);
        if (!list) throw new Error("not a BriefReady saved-briefs file");
        var incoming = list.map(normalizeSavedBrief).filter(Boolean);
        if (!incoming.length) throw new Error("no saved briefs in that file");
        var merged = loadSavedBriefs(), added = 0;
        incoming.forEach(function(e){
          var dup = merged.some(function(x){
            return x.id === e.id ||
              (x.prompt === e.prompt && x.date === e.date);
          });
          if (!dup){ merged.push(e); added++; }
        });
        merged.sort(function(a, b){
          return String(b.date).localeCompare(String(a.date)); });
        var saved = persistSavedBriefs(merged.slice(0, SAVED_BRIEFS_MAX));
        renderSavedBriefs(saved || loadSavedBriefs());
        if (note) note.textContent = added
          ? "Imported " + added + " brief" + (added === 1 ? "" : "s") + " ✓"
          : "Nothing new — those briefs are already saved.";
        toast(added ? "Imported " + added + " saved brief" +
              (added === 1 ? "" : "s") + " ✓"
            : "Nothing imported — already saved here.");
      }catch(err){
        if (note) note.textContent = "Import failed — pick a BriefReady saved-briefs JSON export.";
        toast("Import failed — that file isn’t a BriefReady saved-briefs export.");
      }
    };
    reader.onerror = function(){
      toast("Import failed — the file couldn’t be read.");
    };
    reader.readAsText(f);
  });
})();

/* Compact, evidence-checked brief JSON for /api/preview. Important
   facts first (the backend caps the JSON it forwards), client answers
   and approval included so an explicit Redesign reflects them. */
function previewBriefPayload(prepared){
  var b = state.aiBrief || {};
  function texts(list){
    return (list || []).map(function(i){ return i.text; });
  }
  /* Named colours, explicit: every colour the client named in the
     prompt or in an answer (red, blue, yellow, pink…) is listed by
     name + hex at the TOP of the payload so it survives the backend's
     JSON cap and the designer must use every single one — yellow
     included, never dropped. */
  var answerText = Object.keys(state.answers || {}).map(function(k){
    return state.answers[k];
  }).join(" ");
  var namedColours = (typeof parseColours === "function")
    ? parseColours((state.briefText || "") + " " + answerText)
        .map(function(c){ return {name:c.name, hex:c.hex}; })
    : [];
  var both = (typeof attachedImagesChoice === "function")
    ? attachedImagesChoice()
    : {image:null, logo:null, logos:[], products:[], references:[], images:[]};
  var sentImgs = prepared && prepared.images ? prepared.images : both.images;
  function byRole(role){
    return sentImgs.filter(function(im){ return im.role === role; });
  }
  var logosSent = byRole("logo"), productsSent = byRole("product"),
      refsSent = byRole("reference");
  var logoProvided = logosSent.length > 0;
  var imageRole = refsSent.length ? "reference"
    : productsSent.length ? "product" : logosSent.length ? "logo" : null;
  var referenceProvided = refsSent.length > 0;
  var refsPayload = [];
  try{
    ((typeof refs !== "undefined" && refs) ? refs : []).forEach(function(r){
      var o = {kind:r.kind, name:r.name || r.title || r.host || "",
               url:r.url || "", tags:r.tags || [], note:r.note || ""};
      if (r.profile && r.styleApplied)
        o.fetchedStyle = {colors:r.profile.colors, fonts:cleanFontNames(r.profile.fonts),
          patterns:r.profile.patterns, layoutHints:r.profile.layoutHints,
          headlineWeight:r.profile.headlineWeight,
          headlineScale:r.profile.headlineScale,
          source:r.profile.source || "live"};
      if (r.imageStyleApplied) o.imageStyleApplied = true;
      if (r.colors && r.colors.length) o.imageColours = r.colors;
      refsPayload.push(o);
    });
  }catch(e){ /* references are inspiration only; brief still designs */ }
  var av = (typeof currentArchVar === "function")
    ? currentArchVar() : {arch:state.detectedArch, variant:state.detectedVar};
  /* This run's preview architecture (rotates every debrief/redesign):
     sent explicitly so the designer builds THIS structure — nav style,
     hero and product presentation — instead of defaulting to a rolling
     strap + white nav bar + product-box grid every time. */
  var compIdx = ((state.layoutComp || 0) % LAYOUT_COMPS.length +
    LAYOUT_COMPS.length) % LAYOUT_COMPS.length;
  var architecture = {index:compIdx, id:LAYOUT_COMP_IDS[compIdx],
    name:layoutCompName(compIdx), variant:av.variant};
  var marqueeAsked = promptWantsRolling(state.briefText || "") ||
    refsPayload.some(function(r){
      return (r.tags || []).indexOf("rolling-text") !== -1 ||
        (r.fetchedStyle && (r.fetchedStyle.patterns || []).indexOf("rolling-text") !== -1);
    });
  var sectionOrder = canonicalSectionOrder();
  return {
    originalBrief: state.briefText,
    clientName: (state.clientName || "").trim() || null,
    sectionOrder: sectionOrder,
    architecture: architecture,
    marqueeAsked: marqueeAsked,
    namedColours: namedColours,
    namedColourNames: namedColours.map(function(c){ return c.name; }),
    logoProvided: logoProvided,
    productCount: productsSent.length,
    referenceCount: refsSent.length,
    referenceProvided: referenceProvided,
    imageRole: imageRole,
    attachments: {
      logo: logoProvided
        ? {provided:true, count:logosSent.length,
           names:logosSent.map(function(im){ return im.name; }),
           instruction:"Embed the FIRST attached logo in the header/nav " +
             "with <img src=\"LOGO_DATA_URL\" alt=\"logo\"> (exact placeholder, " +
             "server swaps in the real logo). Any further logo images are " +
             "alternates (LOGO2_DATA_URL, LOGO3_DATA_URL) for footer/about " +
             "only. Never a dashed [logo:?] box."}
        : {provided:false, count:0},
      products: productsSent.length
        ? {provided:true, count:productsSent.length,
           names:productsSent.map(function(im){ return im.name; }),
           instruction:"Attached product images: use <img " +
             "src=\"PRODUCT1_DATA_URL\">, PRODUCT2_DATA_URL, " +
             "PRODUCT3_DATA_URL (exact placeholders, server swaps in the " +
             "real images) — first product as hero/central picture, the " +
             "rest in the gallery/product cards. They replace blank " +
             "placeholders; blocks without an attached product stay blank " +
             "dotted boxes if the brief says images come later."}
        : {provided:false, count:0},
      references: referenceProvided
        ? {provided:true, count:refsSent.length,
           names:refsSent.map(function(im){ return im.name; }),
           instruction:"Attached reference site screenshots (" +
             refsSent.length + "): recreate their section structure " +
             "(e.g. a grid of category/product blocks — blank dotted " +
             "image box on top, label under it, placeholder offer/price " +
             "line, Shop Now) as combined inspiration. Structure only: " +
             "no copied photos, brands, text or offers."}
        : {provided:false, count:0},
      reference: referenceProvided
        ? {provided:true, role:"reference", count:refsSent.length,
           name:refsSent[0].name,
           instruction:"Recreate the reference screenshots' section " +
             "structure with blank image boxes. Structure only."}
        : {provided:false, count:0}
    },
    businessType: av.arch, styleDirection: av.variant,
    known: state.known,
    business: b.business || null, purpose: b.purpose || null,
    design: b.design || null,
    /* v79: only evidence-checked confirmed pages may become nav
       links — raw AI page guesses never reach the preview nav. */
    pages: String((state.known && state.known.pages) || "")
      .split(/[,\u00b7|]/).map(function(x){ return x.trim(); })
      .filter(Boolean),
    confirmed: texts(confirmedItems()),
    confirmedCount: confirmedCount(),
    unclear: texts(state.items.unclear),
    missing: texts(state.items.missing),
    rejectedFeatures: state.rejected || [],
    focusPoints: (state.focusPoints || []).map(function(f){
      return {label:f.label, effect:f.effect};
    }),
    clientAnswers: state.answers || {},
    clarity: state.clarity, clientApproved: !!state.approved,
    attachedImage: state.lastImageSent || null,
    attachedImages: state.lastImagesSent || [],
    references: refsPayload,
    instructionNote: "Design fresh from confirmed facts only; dashed " +
      "placeholders for anything unclear or missing; rejected features " +
      "must not appear; reference styles are inspiration, never a copy. " +
      "ARCHITECTURE THIS RUN: " + architecture.name + " (" + architecture.id +
      ") — build that nav/hero/product-presentation structure, not a " +
      "generic template. SECTION ORDER (exact, same as DESIGN-BLUEPRINT.md §3): " +
      sectionOrder.join(" → ") +
      " — build the sections in this order, no reordering, no extra sections. BANNED DEFAULTS: " +
      (marqueeAsked
        ? "a rolling strap/marquee only because the brief/reference asked for it; "
        : "NO rolling strap/marquee (the brief never asked for one); ") +
      "no plain white top nav bar as a default; no uniform product-box " +
      "grid unless the brief or a reference screenshot asks for a grid; " +
      "never the strap + white-nav + grid combo together. " +
      (namedColours.length
        ? "EVERY named colour must visibly appear with a real role " +
          "(nav band, hero, section bands, card/block borders, buttons): " +
          namedColours.map(function(c){ return c.name; }).join(", ") +
          " — check each one off before finishing; a colour used only " +
          "in a hairline, or missing entirely, is a failure. "
        : "") +
      (logoProvided
        ? "The first attached logo MUST appear in the header via the " +
          "LOGO_DATA_URL placeholder. " : "") +
      (productsSent.length
        ? "Every attached product image (" + productsSent.length +
          ") MUST appear via its PRODUCTn_DATA_URL placeholder — hero " +
          "first, then gallery/product cards. " : "") +
      (referenceProvided
        ? "Recreate the " + refsSent.length + " reference screenshot(s)' " +
          "section/block structure with blank image boxes. " : "") +
      "Never invent offers or discounts (no % OFF, no free shipping) " +
      "unless the brief says so — use dashed placeholders instead."
  };
}
/* Preview gate (v62): a preview is designed ONLY from the brief text
   in the box (+ its confirmed facts, client answers and references).
   Empty/gibberish text, or a debrief with no confirmed content, gets
   NO /api/preview call — references/attachments alone never trigger
   one and their style is never applied without a real brief. The
   popup shows the proper-message error instead. A vague-but-real
   brief (some confirmed facts, clarity below the 70 build gate)
   still previews, dashed placeholders and all — that is the point. */
function previewBlockReason(){
  var text = (state.briefText || "").trim();
  if (!state.analyzed || !text)
    return "No preview yet — " + PROPER_PROMPT_MSG;
  if (isUsableRequest(text).gibberish)
    return "No preview for gibberish — " + PROPER_PROMPT_MSG;
  var confirmed = (state.items.confirmed || []).filter(function(i){
    return i && !i.rejected && String(i.text || "").trim();
  }).length;
  var knownFacts = Object.keys(state.known || {}).filter(function(k){
    return String(state.known[k] || "").trim();
  }).length;
  var answers = qualityAnswerCount();
  if (!confirmed && !knownFacts && !answers)
    return "No preview yet — this brief has no confirmed facts to design " +
      "from. Please use a proper prompt / client message with real details " +
      "(business, purpose, pages, colours), or answer the questions first. " +
      "No preview call was made.";
  if (state.clarity != null && state.clarity < 20 && confirmed < 2 && !answers)
    return "No preview yet — clarity is " + state.clarity + "/100 with " +
      "almost nothing confirmed, so there is nothing real to design from. " +
      "Please use a proper prompt / client message with real details, or " +
      "answer the questions first. No preview call was made.";
  return "";
}
function requestAiPreview(opts){
  opts = opts || {};
  if (!state.analyzed || !state.briefText){
    toast("Debrief a brief first — AI designs the preview from it.");
    return;
  }
  var blockReason = previewBlockReason();
  if (blockReason){
    var bp = previewState();
    if (previewAbort){ try{ previewAbort.abort(); }catch(e){} previewAbort = null; }
    previewRunId++; /* any in-flight preview result is now stale */
    stopPreviewTimer();
    bp.status = "error"; bp.blocked = true; bp.retrying = false;
    bp.html = ""; bp.meta = null; bp.error = blockReason;
    if (opts.runNo) bp.runNo = opts.runNo;
    else if (!bp.runNo) bp.runNo = state.layoutRun || state.runCount || 1;
    previewPopupDismissedKey = ""; /* the error popup must show */
    renderGhost();
    errorToast("Preview not generated — " + blockReason);
    return;
  }
  var p = previewState();
  if (p.status === "loading" && !opts.auto) return; /* never double-spend */
  var runId = ++previewRunId;
  if (previewAbort){ try{ previewAbort.abort(); }catch(e){} previewAbort = null; }
  var seed = opts.seed || makeRunSeed();
  p.status = "loading"; p.error = ""; p.seed = seed; p.retrying = false; p.verdictId = state.verdictId;
  p.blocked = false;
  p.attempt = 1;
  p.startedAt = Date.now();
  p.html = ""; p.meta = null; p.savedToBriefs = false;
  if (opts.runNo) p.runNo = opts.runNo;
  else if (!p.runNo) p.runNo = state.layoutRun || state.runCount || 1;
  if (opts.redesign){
    p.redesigns = (p.redesigns || 0) + 1;
    /* Redesign = next architecture, not the same skeleton recoloured. */
    state.layoutComp = ((state.layoutComp || 0) + 1) % LAYOUT_COMPS.length;
    state.lastLayoutComp = state.layoutComp;
    persistLayoutComp(state.layoutComp, state.runCount || 0);
    /* Corrected prompt's design point-outs name this architecture —
       reprint it so prompt, preview and handoff never disagree. */
    if (typeof refreshCorrected === "function") refreshCorrected();
  }
  if (opts.auto) p.redesigns = 0;
  state.previewStale = false;
  renderGhost();
  startPreviewTimer(runId);

  /* ALL attachments travel together as a labelled `images` array
     (up to 3 logo/product + 4 reference screenshots, downscaled,
     total payload capped). Legacy `image`/`logo` ride along too so an
     older backend still sees the first reference/product and logo. */
  var imagePromise = preparePreviewImages(opts).then(function(prepared){
    state.lastImagesSent = prepared.sent;
    state.lastImageSent = prepared.sent[0] || null;
    return prepared;
  });

  /* Up to 3 attempts total on a transient preview failure — network
     drop ("Failed to fetch"), 502/504, slow-model abort, timeout: same
     brief, same image, short backoff (1.5s, then 3s). The debrief
     above is never touched. A 4xx (gibberish/proper-prompt rejection,
     missing key) and a local image-prep failure are not retried — the
     same request would fail identically. The status line shows the
     current attempt (1–3 of 3) throughout. */
  function attemptPreview(n){
    if (runId !== previewRunId) return Promise.resolve(null);
    p.attempt = n;
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    previewAbort = ctrl;
    /* 65s: past the backend's own 60s cap, so the browser never cuts a
       slow design off first — the backend answers, or its clean 502
       triggers the retry. */
    var abortTimer = ctrl ? setTimeout(function(){ ctrl.abort(); }, 65000) : null;
    function done(){ if (abortTimer) clearTimeout(abortTimer); }
    return imagePromise.then(function(prepared){
      if (runId !== previewRunId) return null;
      var payload = {brief:previewBriefPayload(prepared), runSeed:seed};
      if (prepared && prepared.images && prepared.images.length)
        payload.images = prepared.images;
      if (prepared && prepared.image){
        payload.image = prepared.image;
        payload.imageRole = prepared.imageRole || "reference";
      }
      if (prepared && prepared.logo){
        payload.logo = prepared.logo;
        payload.logoProvided = true;
      }
      return fetch("/api/preview", {
        method:"POST", cache:"no-store",
        headers:{"Content-Type":"application/json", "Accept":"application/json"},
        body:JSON.stringify(payload),
        signal: ctrl ? ctrl.signal : undefined
      });
    }).then(function(r){
      if (!r) return null;
      return r.text().then(function(body){
        var data = null;
        try{ data = JSON.parse(body); }catch(e){}
        if (!r.ok || !data || typeof data !== "object" || data.error || !data.html){
          var detail = data && (data.detail || data.error)
            ? cleanBackendText(data.detail || data.error) : "";
          /* Backend gibberish / no-confirmed-facts rejection: show the
             proper-prompt message in the popup, never retry it. */
          var blocked = !!(data && (data.gibberish === true ||
              data.code === "gibberish" || data.code === "proper_prompt" ||
              data.code === "no_confirmed_facts")) ||
            /proper prompt|proper client message|no confirmed facts/i.test(detail);
          var msg = blocked
            ? (detail || PROPER_PROMPT_MSG)
            : (data && data.keyConfigured === false)
            ? "AI isn’t switched on yet (" + r.status + ") — the preview " +
              "can’t be designed until it is."
            : "AI preview failed (" + r.status + ")" + (detail ? ": " + detail : "") + ".";
          var err = new Error(msg);
          err.status = r.status;
          err.blocked = blocked;
          err.keyMissing = !!(data && data.keyConfigured === false);
          throw err;
        }
        /* Decode entity-encoded HTML (&lt;div&gt;) before srcdoc, and
           validate it: a blank/invalid document (no <body>, ≤50 chars
           of visible text) is a failed attempt — throwing here feeds
           the same auto-retry below instead of rendering a blank page. */
        var decodedHtml = validatePreviewHtml(data.html);
        if (!decodedHtml){
          var badErr = new Error("AI preview came back blank or " +
            "unreadable (entity-encoded or empty HTML).");
          badErr.status = r.status;
          throw badErr;
        }
        data.html = decodedHtml;
        return data;
      });
    }).then(function(data){
      done();
      return data;
    }, function(err){
      done();
      if (runId !== previewRunId) return null; /* cancelled/superseded */
      /* 4xx (gibberish/proper-prompt, missing key, bad request) will
         fail identically on retry — only network/5xx/timeout retry. */
      var retryable = !/could not be prepared/.test((err && err.message) || "") &&
        !(err && err.blocked) && !(err && err.keyMissing) &&
        !(err && err.status >= 400 && err.status < 500 && err.status !== 429);
      if (retryable && n < 3){
        p.retrying = true;
        p.attempt = n + 1; /* status shows the upcoming attempt during backoff */
        renderGhost();
        return retryWait(n === 1 ? 1500 : 3000).then(function(){
          return attemptPreview(n + 1);
        });
      }
      throw err;
    });
  }
  attemptPreview(1).then(function(data){
    if (!data || runId !== previewRunId) return;
    stopPreviewTimer();
    p.retrying = false;
    p.versions = []; p.editCount = 0; p.editing = false;
    p.status = "ready"; p.html = String(data.html);
    p.meta = data.meta || {}; p.error = "";
    /* Save the brief WITH its preview (prompt, clarity, date, design)
       so Saved briefs can reopen it later on this device. */
    var savedOk = saveCurrentBriefPreview();
    renderGhost();
    var usedBits = [];
    if (p.meta && p.meta.logoEmbedded) usedBits.push("your logo is in the header");
    if (p.meta && p.meta.productsEmbedded)
      usedBits.push(p.meta.productsEmbedded + " product image" +
        (p.meta.productsEmbedded > 1 ? "s" : "") + " in the design");
    if (p.meta && p.meta.namedColours && p.meta.namedColours.length)
      usedBits.push("colours used: " + p.meta.namedColours.join(", "));
    if (p.meta && (p.meta.referencesUsed || p.meta.referenceUsed))
      usedBits.push(p.meta.referencesUsed > 1
        ? p.meta.referencesUsed + " reference sites used as inspiration"
        : "reference blocks recreated with blank boxes");
    /* v82: no duplicate toast — the popup (with thumbnail) is the
       single "Preview is ready" notice. */
  }).catch(function(err){
    if (runId !== previewRunId) return;
    stopPreviewTimer();
    p.retrying = false;
    p.status = "error"; p.html = ""; p.meta = null;
    p.blocked = !!(err && err.blocked);
    p.error = (err && err.name === "AbortError"
      ? "AI preview timed out — the design took too long to come back."
      : (err && err.message) || "The preview request failed.") +
      (!p.blocked && p.attempt >= 3 ? " Tried 3 attempts." : "");
    renderGhost();
    errorToast((p.blocked ? "Preview not generated — " : "AI preview failed — ") +
      p.error + (p.blocked ? "" : " Press Retry preview in the popup (bottom right)."));
  });

}
var seePreviewBtnEl = $("seePreviewBtn");
if (seePreviewBtnEl)
  seePreviewBtnEl.addEventListener("click", openPreviewInNewTab);
var previewPopupRedesignEl = $("previewPopupRedesign");
if (previewPopupRedesignEl)
  previewPopupRedesignEl.addEventListener("click", function(){
    requestAiPreview({redesign:true});
  });
var previewPopupRetryEl = $("previewPopupRetry");
if (previewPopupRetryEl)
  previewPopupRetryEl.addEventListener("click", function(){
    requestAiPreview({retry:true});
  });
var previewPopupCloseEl = $("previewPopupClose");
if (previewPopupCloseEl)
  previewPopupCloseEl.addEventListener("click", function(){
    previewPopupDismissedKey = previewPopupKey();
    renderPreviewPopup();
    var p = previewState();
    toast(p.status === "ready" && p.savedToBriefs
      ? "Preview popup closed — reopen it anytime from Saved briefs below (See preview)."
      : p.status === "loading"
        ? "Popup hidden — it will reappear here when the preview is ready."
        : "Preview popup closed.");
  });

/* ============ 4. QA checklist: drag, reorder, readiness ============ */
var CATS = [
  {id:"confirmed", title:"Confirmed", sym:"\u2713", hint:"Said it. Quoted it. Locked in."},
  {id:"unclear",   title:"Unclear",   sym:"?", hint:"Vague words that need a reference."},
  {id:"missing",   title:"Missing",   sym:"!", hint:"Never mentioned. Ask before building."}
];

/* ============ Valid-prompt criteria + focus points (after analysis) ============ */
function renderCriteria(){
  var grid = $("criteriaGrid"), sum = $("criteriaSummary");
  if (!grid) return;
  if (!state.analyzed){
    grid.innerHTML = "";
    if (sum) sum.textContent = "";
    renderFocus(); return;
  }
  if (state.aiCriteria && state.aiCriteria.length){
    /* v76: re-prove colours/style from the brief/confirmed facts at
       render time — fresh, reopen and rescan all agree, and a row
       the model marked missing still passes on green+cream +
       clean editorial evidence. */
    var proofNow = colourStyleProof();
    var aiRows = state.aiCriteria.map(function(r){
      if (proofNow && isColourStyleLabel(r.label))
        return {status:"pass", label:r.label,
                evidence:"\u201c" + proofNow + "\u201d"};
      return r;
    });
    if (proofNow && !aiRows.some(function(r){
          return isColourStyleLabel(r.label); }))
      aiRows = aiRows.concat([{status:"pass", label:"Colours / style",
        evidence:"\u201c" + proofNow + "\u201d"}]);
    var aiPass = aiRows.filter(function(r){ return r.status === "pass"; }).length;
    if (sum) sum.textContent = "";
    grid.innerHTML = aiRows.map(function(r){
      var mark = r.status === "pass" ? "✓" : r.status === "partial" ? "◐" : "!";
      var st = r.status === "pass" ? "met" : r.status === "partial" ? "partly" : "missing";
      return '<div class="crit ' + r.status + '"><span class="mark" aria-hidden="true">' + mark + '</span>' +
        '<div><b>' + esc(displayText(r.label)) + '</b><span class="st">' + st + '</span>' +
        '<span class="ev">' + esc(r.evidence) + '</span></div></div>';
    }).join("");
    renderFocus(); return;
  }
  if (sum) sum.textContent = "No criteria returned this run.";
  grid.innerHTML = "";
  renderFocus();
}
function renderFocus(){
  var el = $("focusList");
  if (!el) return;
  if (!state.analyzed){
    el.innerHTML = '<p class="focus-empty">Debrief first.</p>';
    return;
  }
  /* Re-derive effect text so attaching an image updates the wording. */
  var fps = state.focusPoints || [];
  if (!fps.length){
    el.innerHTML = '<p class="focus-empty">No focus point stated — ask the client: what should visitors notice first?</p>';
    return;
  }
  el.innerHTML = '<ol class="focus-list">' + fps.map(function(f, i){
    var effect = f.kind === "product-image"
      ? ((state.productImages && state.productImages.length) ? "Your attached image(s) (" + state.productImages.map(function(im){ return "“" + im.name + "”"; }).join(", ") + ") fill the central hero picture / gallery in the preview."
                            : "Attach product images above (up to 3) — they become the central hero picture / gallery in the preview.")
      : f.effect;
    return '<li><span class="n">' + String(i + 1).padStart(2, "0") + '</span><div>' +
      '<b>' + esc(f.label) + '</b>' +
      (f.evidence ? '<span class="ev">Evidence: ' + esc(f.evidence) + '</span>' : '') +
      (effect ? '<span class="fx">Preview: ' + esc(effect) + '</span>' : '') +
      '</div></li>';
  }).join("") + '</ol>';
}

function renderCats(){
  $("cats").innerHTML = CATS.map(function(c){
    var items = c.id === "confirmed" ? confirmedItems() : state.items[c.id];
    var catOpen = (window.__BRIEFREADY_CAT_OPEN__ || {})[c.id] ||
      items.some(function(it){ return state.editingId === it.id; });
    return '<details class="cat cat-' + c.id + '" data-cat-details="' + c.id + '"' + (catOpen ? ' open' : '') + '><summary><h3><span class="sym" aria-hidden="true">' + c.sym + '</span>' + c.title +
      '<span class="count" aria-label="' + items.length + (items.length === 1 ? ' item' : ' items') + '">' + items.length + '</span><span class="cat-chevron" aria-hidden="true">▸</span></h3></summary>' +
      '<p class="hint"><span class="hint-text">' + c.hint + '</span>' +
      '<span class="hint-actions">' +
      '<button type="button" class="cat-tick" data-tick-cat="' + c.id + '"' +
      (items.length ? "" : ' disabled title="Nothing to tick in this pile yet"') +
      ' aria-label="Tick all ' + c.title + ' points">' +
      (items.length && items.every(function(it){ return it.done; }) ? "Untick all" : "Tick all ✓") +
      '</button>' +
      '<button type="button" class="add-btn" data-add-cat="' + c.id + '"' +
      (state.analyzed ? "" : ' disabled title="Debrief a brief first"') +
      ' aria-label="Add an item to ' + c.title + '">+ add</button></span></p>' +
      '<ul class="items" data-cat="' + c.id + '">' +
      (items.length ? items.map(function(it){
        var editing = state.editingId === it.id;
        return '<li data-id="' + it.id + '" class="' + (it.done ? "done" : "") + '">' +
          '<button type="button" class="handle" data-drag-handle="' + it.id + '"' + (editing ? " disabled" : "") +
          ' aria-label="Drag to move: ' + esc(it.text) + '. Or focus here and use arrow keys: up and down reorder, left and right move between piles."' +
          ' title="Drag to move — or focus + arrow keys">⠿</button>' +
          '<input type="checkbox" id="cb-' + it.id + '" data-id="' + it.id + '" aria-label="Mark done: ' + esc(it.text) + '"' + (it.done ? " checked" : "") + '>' +
          (editing
            ? '<input type="text" class="edit-input" data-edit-input="' + it.id + '" value="' + esc(it.text) + '" aria-label="Edit item">' +
              '<button type="button" class="edit-btn" data-save-edit="' + it.id + '">Save</button>'
            : '<div class="item-main"><label for="cb-' + it.id + '"><span class="txt">' + highlight(displayText(it.text)) + '</span>' +
              (it.quote ? '<span class="quote">' + esc(it.quote) + '</span>' : '') + '</label>' +
              (it.priority ? '<span class="prio ' + (it.priority === "must" ? "prio-must" : "prio-should") + '">' +
                (it.priority === "must" ? "Must ask" : "Should ask") + '</span>' : '') +
              '</div>' +
              '<button type="button" class="edit-btn" data-edit="' + it.id + '" aria-label="Edit: ' + esc(it.text) + '" title="Edit this item">✎</button>') +
          '</li>';
      }).join("") : '<li class="empty">Nothing here yet.</li>') +
      '</ul></details>';
  }).join("");
  Array.prototype.forEach.call(document.querySelectorAll("[data-cat-details]"), function(det){
    det.addEventListener("toggle", function(){
      window.__BRIEFREADY_CAT_OPEN__ = window.__BRIEFREADY_CAT_OPEN__ || {};
      window.__BRIEFREADY_CAT_OPEN__[det.dataset.catDetails] = det.open;
    });
  });
  wireDrag();
  Array.prototype.forEach.call(document.querySelectorAll('#cats input[type="checkbox"]'), function(cb){
    cb.addEventListener("change", function(){
      var it = findItem(Number(cb.dataset.id));
      if (it){ it.done = cb.checked; state.approved = false; renderCats(); refreshCorrected(); }
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-edit]"), function(btn){
    btn.addEventListener("click", function(){
      state.editingId = Number(btn.dataset.edit);
      renderCats();
      var inp = document.querySelector("[data-edit-input]");
      if (inp){ inp.focus(); inp.select(); }
    });
  });
  function saveEdit(id){
    var inp = document.querySelector('[data-edit-input="' + id + '"]');
    var it = findItem(id);
    if (it && inp && inp.value.trim()) it.text = inp.value.trim();
    state.editingId = null;
    state.approved = false;
    renderCats(); refreshCorrected();
    toast("Item updated — the brief is yours to edit.");
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-save-edit]"), function(btn){
    btn.addEventListener("click", function(){ saveEdit(Number(btn.dataset.saveEdit)); });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-edit-input]"), function(inp){
    inp.addEventListener("keydown", function(e){
      if (e.key === "Enter"){ e.preventDefault(); saveEdit(Number(inp.dataset.editInput)); }
      if (e.key === "Escape"){
        e.preventDefault(); e.stopPropagation();
        var editId = inp.dataset.editInput;
        state.editingId = null; renderCats();
        var back = document.querySelector('[data-edit="' + editId + '"]');
        if (back) back.focus();
      }
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-add-cat]"), function(btn){
    btn.addEventListener("click", function(){
      var cat = btn.dataset.addCat;
      var it = {id:++uid, text:"New item — tap ✎ to edit", quote:"", done:false, key:"",
                priority: cat === "confirmed" ? "" : "should",
                q: cat === "confirmed" ? "" : "New item — tap ✎ to edit", noAsk:false};
      state.items[cat].push(it);
      state.editingId = it.id;
      state.approved = false;
      renderCats(); refreshCorrected();
      var inp = document.querySelector("[data-edit-input]");
      if (inp){ inp.focus(); inp.select(); }
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-tick-cat]"), function(btn){
    btn.addEventListener("click", function(){ setAllDone(btn.dataset.tickCat); });
  });
  renderCriteria();
  renderQuestions();
  renderGhost();
  updateScore();
  syncTickAll();
  /* Answers/ticks/edits/approval after the preview was saved keep
     the saved verdict snapshot in step (debounced). */
  if (typeof scheduleSavedSnapshotUpdate === "function")
    scheduleSavedSnapshotUpdate();
}
function highlight(txt){
  var out = esc(txt);
  var f = state.aiFlags || {vague:[], abusive:[], typos:[]};
  (f.abusive || []).forEach(function(w){
    var ew = String(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp("\\b" + ew + "\\b", "gi"), '<span class="abusive">$&</span>');
  });
  (f.vague || []).forEach(function(w){
    var ew = String(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp("“" + ew + "”", "gi"), '<span class="vague">$&</span>');
  });
  (f.typos || []).forEach(function(t){
    var ew = String(t.word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp("“" + ew + "”", "gi"), '<span class="typo">$&</span>');
  });
  return out;
}
function findItem(id){
  for (var k in state.items){
    var hit = state.items[k].filter(function(i){ return i.id === id; })[0];
    if (hit) return hit;
  }
  return null;
}
function updateScore(){
  state.clarity = (typeof state.exactClarity === "number")
    ? Math.min(state.exactClarity, clarityCapForOpen())
    : computeClarity();
  var score = state.clarity;
  if (score === null){
    $("scoreVal").textContent = "\u2013"; $("scoreFill").style.width = "0%";
    $("scoreRing").style.strokeDashoffset = "276.5";
    $("scoreRing").style.opacity = "0";
    $("scoreBar").setAttribute("aria-valuenow","0"); $("scoreLabel").textContent = "clarity \u2014 not scored yet";
  } else {
    $("scoreVal").textContent = score;
    $("scoreFill").style.width = score + "%";
    $("scoreRing").style.strokeDashoffset = String(276.5 * (1 - score / 100));
    $("scoreRing").style.opacity = score > 0 ? "1" : "0";
    $("scoreBar").setAttribute("aria-valuenow", String(score));
    $("scoreLabel").textContent =
      state.approved ? "clarity /100 · Approved \u2713 ready to build" :
      score >= BUILD_GATE ? "clarity /100 · Clear enough \u2014 get client approval \u2713" :
      score >= 50 ? "clarity /100 · Almost \u2014 keep asking" :
      "clarity /100 · Don't start yet !";
  }
  /* Approval + export gate: "No clarity, no build" is enforced, not advice. */
  var approveBtn = $("approveBtn"), approveNote = $("approveNote");
  if (state.approved){
    approveBtn.disabled = true;
    approveBtn.classList.add("approved");
    approveBtn.textContent = "Client approved \u2713";
    approveNote.textContent = "Approved at clarity " + score + "/100 — ready to build. Any edit re-opens approval.";
  } else {
    approveBtn.classList.remove("approved");
    approveBtn.textContent = "Client approval via link ↓";
    approveBtn.disabled = !(score !== null);
    approveNote.textContent = score === null
      ? "Debrief a brief first — approval opens at clarity " + BUILD_GATE + "/100."
      : score >= BUILD_GATE
        ? "Clarity " + score + "/100 — send the client approval link below; their signed return link is the approval."
        : "Clarity " + score + "/100 — send the approval link now so the client answers; final approval still needs " + BUILD_GATE + "/100. No clarity, no build.";
  }
  if (typeof syncInlineOutput === "function") syncInlineOutput();
  var unlocked = exportUnlocked();
  $("copyPlain").disabled = !unlocked;
  $("copyMd").disabled = !unlocked;
  var corr = $("corrected");
  corr.readOnly = !unlocked;
  corr.setAttribute("aria-readonly", unlocked ? "false" : "true");
  $("archSel").disabled = !state.analyzed;
  $("varSel").disabled = !state.analyzed;
  var cqBtn = $("copyQuestions");
  if (cqBtn) cqBtn.disabled = !openQuestions().length;
  var gate = $("exportGate");
  gate.className = unlocked ? "open" : "";
  gate.textContent = unlocked
    ? "\u2713 Unlocked — you can edit and copy this prompt" + (state.approved ? " (client approved, ready to build)." : " — unlocked by clarity " + score + "/100, client approval still pending.")
    : "\uD83D\uDD12 Locked — this draft is read-only and can’t be copied until clarity reaches " + BUILD_GATE + "/100 or the client approves" +
      (score !== null ? " (now " + score + "/100)" : "") + ". Answer the questions above to unlock it.";
  renderClarityDelta();
  syncSuggestionsVisibility();
  if (typeof syncHandoffBtn === "function") syncHandoffBtn();
}
/* Pointer Events drag (mouse + touch + pen). HTML5 draggable is not used:
   it has no touch support and label/checkbox children swallow it.
   Drag starts from the ⠿ handle, or press-and-move / long-press on the card
   body (never from checkbox, buttons, inputs, textarea, select or links). */
var dragState = null;
var suppressClickUntil = 0;
function catOfItem(id){
  for (var i = 0; i < CATS.length; i++){
    var arr = state.items[CATS[i].id];
    for (var j = 0; j < arr.length; j++)
      if (arr[j].id === id) return {cat:CATS[i].id, index:j, item:arr[j]};
  }
  return null;
}
function clearDropMarks(){
  Array.prototype.forEach.call(document.querySelectorAll("#cats .dragover, #cats .dragover-cat, #cats .drop-before, #cats .drop-after"),
    function(el){ el.classList.remove("dragover","dragover-cat","drop-before","drop-after"); });
}
function nextItemId(li){
  var n = li.nextElementSibling;
  while (n && !n.dataset.id) n = n.nextElementSibling;
  return n ? Number(n.dataset.id) : null;
}
function updateDropTarget(x, y){
  clearDropMarks();
  dragState.targetCat = null; dragState.beforeId = null;
  var el = document.elementFromPoint(x, y);
  if (!el || !el.closest) return;
  var catEl = el.closest("#cats .cat");
  if (!catEl) return;
  var ul = catEl.querySelector("ul.items");
  if (!ul) return;
  dragState.targetCat = ul.dataset.cat;
  ul.classList.add("dragover");
  catEl.classList.add("dragover-cat");
  var li = el.closest("#cats ul.items li[data-id]");
  if (li && Number(li.dataset.id) !== dragState.id){
    var r = li.getBoundingClientRect();
    if (y < r.top + r.height / 2){
      dragState.beforeId = Number(li.dataset.id);
      li.classList.add("drop-before");
    } else {
      dragState.beforeId = nextItemId(li);
      li.classList.add("drop-after");
    }
  } else if (li){
    dragState.beforeId = nextItemId(li); /* dropping on itself = stay put */
  } else {
    dragState.beforeId = null; /* pile header / empty space = append */
    var items = ul.querySelectorAll("li[data-id]");
    var last = items[items.length - 1];
    if (last && Number(last.dataset.id) !== dragState.id) last.classList.add("drop-after");
  }
}
function positionGhost(x, y){
  if (!dragState || !dragState.ghost) return;
  dragState.ghost.style.transform =
    "translate3d(" + (x - dragState.offsetX) + "px," + (y - dragState.offsetY) + "px,0) scale(1.01)";
}
function dragScrollLoop(){
  if (!dragState || !dragState.active) return;
  var y = dragState.lastY, dy = 0;
  if (y < 56) dy = -10;
  else if (y > window.innerHeight - 56) dy = 10;
  if (dy){ window.scrollBy(0, dy); updateDropTarget(dragState.lastX, dragState.lastY); }
  dragState.raf = requestAnimationFrame(dragScrollLoop);
}
function activateDrag(){
  var li = dragState.li, r = li.getBoundingClientRect();
  dragState.active = true;
  dragState.offsetX = dragState.startX - r.left;
  dragState.offsetY = dragState.startY - r.top;
  var ghost = li.cloneNode(true);
  ghost.className = "drag-ghost";
  ghost.removeAttribute("data-id");
  ghost.setAttribute("aria-hidden", "true");
  Array.prototype.forEach.call(ghost.querySelectorAll("[id]"), function(n){ n.removeAttribute("id"); });
  Array.prototype.forEach.call(ghost.querySelectorAll("label"), function(n){ n.removeAttribute("for"); });
  Array.prototype.forEach.call(ghost.querySelectorAll("input,button"), function(n){ n.disabled = true; n.tabIndex = -1; });
  ghost.style.width = r.width + "px";
  document.body.appendChild(ghost);
  dragState.ghost = ghost;
  li.classList.add("dragging");
  document.body.classList.add("drag-active");
  if (window.getSelection) { try{ window.getSelection().removeAllRanges(); }catch(e){} }
  if (dragState.pointerType === "touch" && navigator.vibrate) { try{ navigator.vibrate(15); }catch(e){} }
  positionGhost(dragState.lastX, dragState.lastY);
  updateDropTarget(dragState.lastX, dragState.lastY);
  dragState.raf = requestAnimationFrame(dragScrollLoop);
}
function cleanupDrag(){
  if (!dragState) return;
  if (dragState.timer) clearTimeout(dragState.timer);
  if (dragState.raf) cancelAnimationFrame(dragState.raf);
  if (dragState.ghost && dragState.ghost.parentNode) dragState.ghost.parentNode.removeChild(dragState.ghost);
  if (dragState.li) dragState.li.classList.remove("dragging");
  document.body.classList.remove("drag-active");
  clearDropMarks();
  dragState = null;
}
function wireDrag(){
  Array.prototype.forEach.call(document.querySelectorAll("#cats ul.items li[data-id]"), function(li){
    li.addEventListener("dragstart", function(e){ e.preventDefault(); });
    li.addEventListener("contextmenu", function(e){ if (dragState) e.preventDefault(); });
    li.addEventListener("pointerdown", function(e){
      if (dragState || e.isPrimary === false || (e.button && e.button !== 0)) return;
      var id = Number(li.dataset.id);
      if (state.editingId === id) return;
      var t = e.target;
      if (t.closest && t.closest("input,textarea,select,a")) return;
      var handle = t.closest ? t.closest("[data-drag-handle]") : null;
      if (t.closest && t.closest("button") && !handle) return;
      if (handle && handle.disabled) return;
      dragState = {
        id:id, li:li, pointerId:e.pointerId, pointerType:e.pointerType || "mouse",
        isHandle:!!handle, active:false, ghost:null, timer:null, raf:null,
        startX:e.clientX, startY:e.clientY, lastX:e.clientX, lastY:e.clientY,
        offsetX:0, offsetY:0, targetCat:null, beforeId:null
      };
      if (handle){
        e.preventDefault();
        try{ handle.focus({preventScroll:true}); }catch(err){ handle.focus(); }
        try{ li.setPointerCapture(e.pointerId); }catch(err){}
      } else if (dragState.pointerType === "touch"){
        /* Long-press on the card body starts a touch drag; a quick swipe
           before the timer fires is left alone so the page still scrolls. */
        dragState.timer = setTimeout(function(){
          if (dragState && !dragState.active) activateDrag();
        }, 320);
      }
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("#cats [data-drag-handle]"), function(h){
    h.addEventListener("keydown", function(e){
      if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].indexOf(e.key) === -1) return;
      e.preventDefault();
      keyboardMove(Number(h.dataset.dragHandle), e.key);
    });
  });
}
document.addEventListener("pointermove", function(e){
  if (!dragState || e.pointerId !== dragState.pointerId) return;
  dragState.lastX = e.clientX; dragState.lastY = e.clientY;
  if (!dragState.active){
    var dx = e.clientX - dragState.startX, dy = e.clientY - dragState.startY;
    var dist = Math.sqrt(dx*dx + dy*dy);
    if (dragState.pointerType === "touch" && !dragState.isHandle){
      if (dist > 12) cleanupDrag(); /* scroll intent, not a drag */
      return;
    }
    if (dist < (dragState.isHandle ? 4 : 7)) return;
    activateDrag();
  }
  e.preventDefault();
  positionGhost(e.clientX, e.clientY);
  updateDropTarget(e.clientX, e.clientY);
}, {passive:false});
document.addEventListener("pointerup", function(e){
  if (!dragState || e.pointerId !== dragState.pointerId) return;
  if (!dragState.active){ cleanupDrag(); return; }
  e.preventDefault();
  suppressClickUntil = Date.now() + 400; /* the label must not tick the checkbox after a drag */
  var id = dragState.id, targetCat = dragState.targetCat, beforeId = dragState.beforeId;
  cleanupDrag();
  if (targetCat) moveItem(id, targetCat, beforeId);
});
document.addEventListener("pointercancel", function(e){
  if (dragState && e.pointerId === dragState.pointerId) cleanupDrag();
});
document.addEventListener("touchmove", function(e){
  if (dragState && dragState.active) e.preventDefault();
}, {passive:false});
document.addEventListener("keydown", function(e){
  if (e.key === "Escape" && dragState){
    e.preventDefault(); e.stopPropagation();
    var wasActive = dragState.active;
    cleanupDrag();
    if (wasActive) toast("Drag cancelled — card left where it was.");
  }
}, true);
document.addEventListener("click", function(e){
  if (Date.now() < suppressClickUntil && e.target.closest && e.target.closest("#cats")){
    e.preventDefault(); e.stopPropagation();
  }
}, true);
function keyboardMove(id, key){
  var loc = catOfItem(id);
  if (!loc) return;
  var arr = state.items[loc.cat];
  var catIdx = CATS.findIndex(function(c){ return c.id === loc.cat; });
  var moved = false;
  if (key === "ArrowUp"){
    if (loc.index === 0){ toast("Already at the top of " + loc.cat + "."); return; }
    moved = moveItem(id, loc.cat, arr[loc.index - 1].id, "Moved up in " + loc.cat + ".");
  } else if (key === "ArrowDown"){
    if (loc.index === arr.length - 1){ toast("Already at the bottom of " + loc.cat + "."); return; }
    moved = moveItem(id, loc.cat, arr[loc.index + 2] ? arr[loc.index + 2].id : null, "Moved down in " + loc.cat + ".");
  } else {
    var next = catIdx + (key === "ArrowRight" ? 1 : -1);
    if (next < 0 || next >= CATS.length){ toast("No pile that way — " + loc.cat + " is the edge."); return; }
    var target = state.items[CATS[next].id];
    var at = Math.min(loc.index, target.length);
    moved = moveItem(id, CATS[next].id, target[at] ? target[at].id : null);
  }
  if (moved){
    var h = document.querySelector('[data-drag-handle="' + id + '"]');
    if (h) h.focus();
  }
}
function moveItem(id, targetCat, beforeId, message){
  if (!id || !targetCat || beforeId === id) return false;
  var loc = catOfItem(id);
  if (!loc) return false;
  var fromCat = loc.cat, item = loc.item;
  if (fromCat === targetCat){
    var cur = state.items[fromCat];
    var nextId = cur[loc.index + 1] ? cur[loc.index + 1].id : null;
    if (beforeId === nextId) return false; /* dropped back where it started */
  }
  state.items[fromCat].splice(loc.index, 1);
  var arr = state.items[targetCat];
  var at = beforeId ? arr.findIndex(function(x){ return x.id === beforeId; }) : -1;
  if (at === -1) arr.push(item); else arr.splice(at, 0, item);
  state.approved = false;
  renderCats(); refreshCorrected();
  toast(message || (fromCat === targetCat ? "Reordered." : "Moved to " + targetCat + "."));
  return true;
}

/* ============ 5. Corrected prompt + export ============ */
function currentArchVar(){
  return {arch: $("archSel").value || state.detectedArch || "to be confirmed",
          variant: $("varSel").value || state.detectedVar || "to be confirmed"};
}
function blank(key, label){
  var v = essentialValue(key);
  return v ? v : "[" + label + ": ?]";
}
/* ============ Design point-outs in the corrected prompt — v56 =======
   The corrected prompt alone must let a reader picture the site, not
   just read facts: architecture/layout name, nav + hero style, the
   sections top-to-bottom with how each looks, colour usage per
   section, type/spacing direction, component look and reference
   patterns — then pointers to preview.html (exact look) and
   DESIGN-BLUEPRINT.md (build order). Same section order as blueprint
   §3 (bpSections), same architecture the preview was sent
   (state.layoutComp), colours only the ones the client named; every
   design default is labelled suggested/to-confirm, never a fact. */
var ARCH_VISUALS = {
  "editorial":{nav:"newspaper masthead — brand centred in a serif face between thin rules, nav as one centred row of small-caps links under it (no white bar box)",
    hero:"large serif headline + standfirst line, then one wide image/placeholder band",
    items:"numbered editorial list rows (01, 02, 03…) with hairline dividers, name left, detail/price right — not boxes"},
  "dark-immersive":{nav:"transparent nav overlaid on the dark hero — brand + links in light text, no white bar",
    hero:"full-bleed dark hero filling the width, oversized type over it",
    items:"alternating full-width bands (image side swaps each row), each band a different tint — not a card grid"},
  "side-rail":{nav:"fixed left sidebar rail — brand at the top, nav links stacked vertically, contact/CTA at the bottom of the rail; content column offset to the right",
    hero:"compact intro block at the top of the content column, not full-screen",
    items:"stacked wide rows in the content column, thumbnail left, text right"},
  "poster":{nav:"slim accent-coloured top strip — brand left, one CTA right (not a white nav)",
    hero:"huge multi-line headline filling the width, thick borders and hard shadows",
    items:"index/table list with bold row numbers, uppercase names and ruled lines — not rounded boxes"},
  "boutique":{nav:"floating pill nav — centred rounded-full bar with soft shadow over the hero, brand inside the pill",
    hero:"airy centred hero with generous whitespace, refined serif/sans pairing",
    items:"large alternating editorial rows (image left/text right, then swapped), one per row — not a grid"},
  "catalogue":{nav:"solid brand-colour header band (brand + search/CTA inside it), category links in a second darker strip under it — no white nav",
    hero:"compact hero strip under the header band",
    items:"dense list rows — small square thumbnail, name + one-line detail, price/action at the right edge, tight dividers"},
  "split":{nav:"minimal nav links overlaid top-right only — no full nav bar",
    hero:"split screen — left half solid colour with headline + CTA, right half image/placeholder",
    items:"zigzag sections alternating colour panels and image panels down the page"},
  "bottom-nav":{nav:"slim top brand row (brand left, one action right) + sticky bottom navigation bar with 4–5 labelled items",
    hero:"bold headline block with a large rounded image card",
    items:"horizontal scroll-snap rail of tall cards — a rail, not a wrapped grid"}
};
function designPointOuts(arch, variant){
  var lines = [];
  var compIdx = ((state.layoutComp || 0) % LAYOUT_COMPS.length +
    LAYOUT_COMPS.length) % LAYOUT_COMPS.length;
  var archId = LAYOUT_COMP_IDS[compIdx], archName = layoutCompName(compIdx);
  var vis = ARCH_VISUALS[archId] || {};
  var d = null, sections = [], pages = [];
  try{
    d = handoffData();
    sections = canonicalSections(d);
    pages = bpPages(d);
  }catch(e){ /* point-outs still print from state alone */ }
  var focus = state.focusPoints || [];
  var confirmedText = confirmedItems()
    .map(function(i){ return i.text; }).join(" · ");
  var scanText = ((state.briefText || "") + " " + confirmedText).toLowerCase();
  var marqueeAsked = (typeof promptWantsRolling === "function" &&
    promptWantsRolling(state.briefText || "")) ||
    /rolling text|marquee|scrolling text/.test(scanText) ||
    (typeof refs !== "undefined" && refs.some(function(r){
      return (r.tags || []).indexOf("rolling-text") !== -1 ||
        (r.profile && r.styleApplied &&
         (r.profile.patterns || []).indexOf("rolling-text") !== -1);
    }));

  /* Colour roles from named colours only (suggested — confirm shades).
     Dark direction / near-black named colour = dark ground with the
     saturated colour as primary (black ground, yellow buttons), else
     lightest = background, saturated = primary, darkest = text. */
  var colours = parseColours(String(state.briefText || "").split(
      (state.known && state.known.title) || "\u0000").join(" ") +
    " " + ((state.answers || {})["style"] || ""));
  function saturation(hex){
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
    if (!m) return 0;
    var n = parseInt(m[1], 16);
    return Math.max((n >> 16) & 255, (n >> 8) & 255, n & 255) -
           Math.min((n >> 16) & 255, (n >> 8) & 255, n & 255);
  }
  var roleOf = {}, bgName = "", primaryName = "", inkName = "";
  if (colours.length === 1){
    primaryName = colours[0].name;
    roleOf[primaryName] = "primary — nav band, hero ground, buttons, accents (tints/shades of this hue only)";
  } else if (colours.length > 1){
    var byLight = colours.slice().sort(function(a, b){
      return bpLuminance(b.hex) - bpLuminance(a.hex); });
    var lightest = byLight[0], darkest = byLight[byLight.length - 1];
    var saturated = colours.slice().sort(function(a, b){
      return saturation(b.hex) - saturation(a.hex); })[0];
    var darkGround = variant === "Dark" || bpLuminance(darkest.hex) < 0.12;
    if (darkGround){
      bgName = darkest.name;
      roleOf[bgName] = "background / hero ground";
      primaryName = (saturated.name !== bgName ? saturated : lightest).name;
      roleOf[primaryName] = "primary — buttons, highlights, nav accents, section bands";
      inkName = lightest.name !== primaryName && lightest.name !== bgName
        ? lightest.name : "";
      if (inkName) roleOf[inkName] = "text / light surfaces";
    } else {
      bgName = lightest.name;
      roleOf[bgName] = "background / base";
      primaryName = (saturated.name !== bgName ? saturated : darkest).name;
      roleOf[primaryName] = "primary — nav band, buttons, links, highlights";
      inkName = darkest.name !== primaryName && darkest.name !== bgName
        ? darkest.name : "";
      if (inkName) roleOf[inkName] = "text / ink, footer ground";
    }
    colours.forEach(function(c){
      if (!roleOf[c.name])
        roleOf[c.name] = "secondary — supporting section bands, borders, badges";
    });
  }
  function bandFor(i){
    if (!colours.length) return "neutral placeholder tone (palette to confirm)";
    if (i % 2 === 0)
      return (bgName || primaryName) + " ground";
    var alt = colours.filter(function(c){
      return c.name !== bgName && c.name !== inkName; })[0];
    return "a tint/shade band of " + (alt ? alt.name : primaryName) +
      " so it reads as its own block";
  }

  lines.push("How it should look (design point-outs — picture this):");
  lines.push("- Layout architecture: " + archName + " (" + archId + ")" +
    (state.layoutRun ? ", preview run #" + state.layoutRun : "") +
    " — this run's structure. Nav, hero and item presentation below follow it, not a generic template." +
    (marqueeAsked
      ? " A rolling strap/marquee appears only because the brief/reference asked for it."
      : " No rolling strap/marquee (never asked for), and no plain white nav bar + uniform product-box grid default."));
  lines.push(pages.length
    ? "- Pages / nav order: " + pages.join(" · ") + " — nav shows these pages in this order."
    : "- Pages: not confirmed — design as one page; nav anchors jump to each section below until the client names pages.");
  var action = /free trial|trial booking/.test(scanText) ? "Book free trial"
    : /booking|book\b|reservation|appointment/.test(scanText) ? "Book now"
    : /shop|cart|checkout|buy/.test(scanText) ? "Shop now"
    : /contact|whatsapp|call/.test(scanText) ? "Contact"
    : "[primary button label: ?]";
  lines.push("- Nav: " + (vis.nav || "header with logo + page links") +
    ". Logo: " + blank("logo", "Logo") +
    " in the nav (actual attached logo if sent, never a placeholder box when provided). Primary action button: " +
    action + (primaryName ? ", in " + primaryName : "") + ".");
  var heroLead = focus.length
    ? "leads with the focus point — " + focus.map(function(f){
        return f.label; }).join(" · ") + " — largest visual weight on the first screen"
    : "headline = " + blank("title", "Title") + " + purpose line (" +
      blank("purpose", "Purpose") + ")";
  lines.push("- Hero: " + (vis.hero || "headline + supporting line + primary button") +
    "; it " + heroLead + ".");

  lines.push("- Sections, top to bottom:");
  var n = 0;
  function sectionLine(name, desc){
    n++;
    lines.push("  " + n + ". " + name + " — " + desc);
  }
  sectionLine("Header / nav", (vis.nav || "logo + links") +
    (primaryName ? "; " + primaryName + " carries the primary action" : "") + ".");
  sectionLine("Hero", (vis.hero || "headline block") + "; " + heroLead +
    "; ground: " + bandFor(0) + ".");
  if (sections.length){
    sections.forEach(function(s, i){
      sectionLine(s.name, s.items.join("; ") + ". Looks like: " +
        s.comp.charAt(0).toLowerCase() + s.comp.slice(1) +
        "; ground: " + bandFor(i + 1) + ".");
    });
  } else {
    sectionLine("Content sections", "to confirm — the brief confirms no content sections yet; ask what the page must show before designing blocks.");
  }
  if (state.approved && (state.addedSuggestions || []).length){
    sectionLine("Accepted suggestions", state.addedSuggestions.map(function(sug){
      return sug.title; }).join(" · ") +
      " — slotted into the sections above (banner under header, strip after hero, form near top + bottom, as each describes).");
  }
  sectionLine("Footer", "contact + hours if confirmed, else labelled placeholders" +
    (inkName ? "; ground returns to " + inkName : bgName ? "; ground returns to " + bgName : "") + ".");

  if (colours.length){
    lines.push("- Colour usage per section (suggested roles — confirm exact shades with the client; only these hues + tints/shades): " +
      colours.map(function(c){ return c.name + " = " + roleOf[c.name]; }).join("; ") +
      ". Nav and hero sit on " + (bgName || primaryName) +
      ", buttons/highlights in " + primaryName +
      ", content sections alternate " + bandFor(0) + " with " + bandFor(1) +
      ", footer on " + (inkName || bgName || primaryName) +
      ". Every named colour must visibly appear — none dropped, none added.");
  } else {
    var refColours = [];
    try{
      (typeof refs !== "undefined" ? refs : []).forEach(function(r){
        if (r.profile && r.styleApplied && r.profile.colors &&
            (r.tags || []).indexOf("not-colour") === -1)
          r.profile.colors.forEach(function(hx){
            if (refColours.indexOf(hx) === -1) refColours.push(hx); });
      });
    }catch(e){ /* references are inspiration only */ }
    lines.push(refColours.length
      ? "- Colour usage: no colours named by the client — reference-inspired palette only (inspiration, confirm before use): " +
        refColours.join(", ") + ". Do not present it as the client's brand palette."
      : "- Colour usage: [Colours: ?] — no palette confirmed; neutral placeholder tones only, do not invent brand colours.");
  }

  var typeByVariant = {
    "Minimal":"clean sans throughout, generous whitespace, quiet weights",
    "Bold":"heavy display sans, oversized headlines, tight leading",
    "Editorial":"serif display headlines + clean sans body, magazine rhythm",
    "Playful":"rounded friendly sans, soft weights, lively sizes",
    "Corporate":"neutral professional sans, restrained scale, clear hierarchy",
    "Dark":"high-contrast type on dark ground, bright accent for actions"
  };
  var fontWords = ["serif", "sans-serif", "sans serif", "handwritten",
    "bold headline", "big headline", "oversized", "monospace"]
    .filter(function(w){ return scanText.indexOf(w) !== -1; });
  lines.push("- Type & spacing: " +
    (fontWords.length ? "client asked for " + fontWords.join(", ") + " — honour that first; " : "") +
    (typeByVariant[variant] ||
      "style direction to confirm — keep type neutral until the client picks a reference") +
    (variant && variant !== "to be confirmed"
      ? " (" + variant + " direction, suggested — confirm)" : "") +
    ". Suggested scale: H1 40–64px · H2 28–36px · body 16–18px, line-height ~1.5. " +
    "Content max-width ~1200px, side padding 20px mobile / 40px+ desktop, section spacing 64–96px desktop / 40–56px mobile, one idea per section. " +
    "Mobile: single column, nav collapses to a menu button (bottom-nav architecture keeps its bottom bar), tap targets ≥44px, no sideways scrolling, focus point stays first.");

  var compList = sections.map(function(s){ return s.comp; });
  lines.push("- Component look: items present as " +
    (vis.items || "rows/cards matching the architecture") + "." +
    (compList.length ? " Build: " + compList.join("; ") + "." : "") +
    " Buttons are solid " + (primaryName || "primary-colour") +
    " with a clear label; missing photos, prices or copy stay as labelled dashed placeholders ([LOGO], [PRICE: ?]) — no stock photos, no invented offers, prices or reviews.");

  var refPatterns = [], refNotes = [];
  try{
    (typeof refs !== "undefined" ? refs : []).forEach(function(r){
      var tagged = (r.tags || []).length || r.note ||
        (r.profile && r.styleApplied) || r.imageStyleApplied;
      if (!tagged) return;
      var bits = [];
      (r.tags || []).forEach(function(t){
        bits.push(REF_TAG_LABELS[t] ||
          (t === "fetch-style" ? "fetch & recreate: this style" : humanizeKey(t))); });
      if (r.profile && r.styleApplied){
        var p = r.profile;
        if (p.patterns && p.patterns.length)
          bits.push("patterns: " + p.patterns.map(patternLabel).join(", "));
        if (p.layoutHints && p.layoutHints.length &&
            (r.tags || []).indexOf("not-layout") === -1)
          bits.push("layout hints: " + p.layoutHints.join(", "));
        if (p.headlineWeight || p.headlineScale)
          bits.push("headline" + (p.headlineWeight ? " weight " + p.headlineWeight : "") +
            (p.headlineScale ? ", scale ×" + p.headlineScale : ""));
        if (p.fonts && cleanFontNames(p.fonts).length)
          bits.push("type like " + cleanFontNames(p.fonts).join(", ") + " (generic equivalent)");
      }
      if (bits.length)
        refNotes.push((r.name || r.title || r.host || r.url || "reference") +
          " — " + bits.join("; "));
    });
  }catch(e){ /* references are inspiration only */ }
  var motions = [
    [/animat/, "animation as asked"], [/popup|pop-up/, "popups as asked"],
    [/slider|carousel|slideshow/, "slider/carousel as asked"],
    [/parallax/, "parallax as asked"], [/hover/, "hover effects as asked"],
    [/video/, "video as asked"]
  ].filter(function(m){ return m[0].test(scanText); })
   .map(function(m){ return m[1]; });
  if (marqueeAsked) motions.unshift("rolling/marquee text as asked");
  lines.push(refNotes.length
    ? "- Reference patterns to recreate generically (inspiration only — copy only what is tagged, never their photos, brands, copy or offers): " +
      refNotes.join(" | ") + "."
    : "- Reference patterns: none applied — design from the architecture above; do not copy any reference site's layout, colours or content.");
  lines.push("- Motion: " + (motions.length
    ? motions.join("; ") + " — smooth on mobile, never blocking content"
    : "none requested — minimal motion only (gentle reveal on scroll at most), confirm before adding effects") +
    "; transitions 200–300ms ease, honour prefers-reduced-motion.");
  lines.push("Exact look: see preview.html; build order: DESIGN-BLUEPRINT.md");
  return lines;
}
function buildCorrected(arch, variant){
  var lines = [];
  lines.push(gateHeaderLine());
  lines.push("");
  if ((state.clientName || "").trim())
    lines.push("Client / project: " + state.clientName.trim() + " (label added by you in BriefReady).");
  lines.push("Build a website for " + blank("title", "Title") + " — logo: " +
    (essentialValue("logo") ? blank("logo", "Logo")
      : "[Logo: ?] — no logo yet / to confirm, use a labelled placeholder") + ".");
  lines.push((state.answers["site-type"] ? "Site type (confirmed by client): "
    : state.manualType ? "Site type (chosen by you): "
    : "Detected site type (please confirm, not assumed): ") + arch + ".");
  lines.push((state.answers["style"] ? "Style (confirmed by client): "
    : state.manualStyle ? "Style (chosen by you): "
    : "Style direction (detected suggestion, please confirm): ") + variant + ".");
  lines.push("Preview: designed fresh by AI for this run" +
    (state.layoutRun ? " (run #" + state.layoutRun + ")" : "") +
    " — architecture: " + layoutCompName(state.layoutComp || 0) +
    " — no saved template, a new design on every debrief. " +
    "How it should look is spelled out in the design point-outs below; please confirm the direction.");
  var promptColours = guardedColours();
  lines.push(promptColours.length
    ? "Colours (named by the client — use ONLY these, plus their tints/shades): " +
      promptColours.map(function(c){ return c.name; }).join(", ") +
      " — EVERY one must visibly appear in the design, none dropped."
    : "Colours: [Colours: ?] — not confirmed, do not assume a palette.");
  lines.push("Purpose: " + blank("purpose", "Purpose"));
  lines.push("Pages: " + blank("pages", "Pages") + " · Deadline: " + blank("date", "Date") + " · Budget: " + blank("budget", "Budget"));
  var locVal = knownLocationValue();
  if (locVal) lines.push("Location: " + locVal + ".");
  else if (/coffee|restaurant|fitness/i.test(arch))
    lines.push("Location: [Location: ?] — to confirm before building.");
  lines.push("");
  lines.push("Confirmed requirements (client actually said these):");
  if (confirmedItems().length)
    confirmedItems()
      .forEach(function(i){ lines.push("- " + i.text.replace(/^Include: /,"")); });
  else lines.push("- (nothing confirmed yet)");
  if ((state.focusPoints || []).length){
    lines.push("");
    lines.push("Focus points (what must stand out first):");
    state.focusPoints.forEach(function(f){
      lines.push("- " + f.label + (f.kind === "product-image"
        ? ((state.productImages && state.productImages.length) ? " — attached product image(s) fill the central hero picture / gallery."
                              : " — attach product images (up to 3); they become the central hero picture / gallery.") : ""));
    });
  }
  var sentImages = (state.lastImagesSent && state.lastImagesSent.length)
    ? state.lastImagesSent
    : (state.lastImageSent ? [state.lastImageSent] : []);
  if (sentImages.length){
    lines.push("");
    sentImages.forEach(function(sent){
      lines.push(sent.role === "logo"
        ? "Attached logo sent to the AI with this brief (\u201c" + sent.name +
          "\u201d) \u2014 the actual logo is embedded in the preview header; use it as the site logo, never a placeholder box."
        : sent.role === "reference"
        ? "Attached reference screenshot sent to the AI with this brief (\u201c" + sent.name +
          "\u201d) \u2014 recreate its section/block structure (blank image boxes, labels, Shop Now) as inspiration, never an exact copy of its photos, brands or offers."
        : "Attached product image sent to the AI with this brief (\u201c" + sent.name +
          "\u201d) \u2014 it fills the hero/gallery in the preview; design around the actual product shown.");
    });
  }
  if ((state.rejected || []).length){
    lines.push("");
    lines.push("Explicitly rejected by the client (do NOT include): " + state.rejected.join(", ") + ".");
  }
  var answeredRecords = qualityAnswerRecords(state.answerRecords).filter(function(r){
    return ESSENTIALS.indexOf(r.key) === -1 && r.key !== "site-type" && r.key !== "style";
  });
  /* Answers that live only in the answers dict (client-approval
     import, location/hours/reservation keys) still belong in the
     prompt — location included, never dropped. */
  Object.keys(state.answers || {}).forEach(function(k){
    var v = String(state.answers[k] || "").trim();
    if (!v || !isQualityAnswer(v)) return;
    if (ESSENTIALS.indexOf(k) !== -1 || k === "site-type" || k === "style")
      return;
    if (answeredRecords.some(function(r){
      return r.key === k || String(r.answer).trim() === v; })) return;
    answeredRecords.push({key:k, q:humanizeKey(k), answer:v});
  });
  if (answeredRecords.length){
    lines.push("");
    lines.push("Client answers:");
    answeredRecords.forEach(function(r){
      lines.push("- " + displayQuestion(r.q) + " \u2192 " + r.answer);
    });
  }
  var taggedRefs = refs.filter(function(r){
    return (r.tags && r.tags.length) || r.note || (r.profile && r.styleApplied) || r.imageStyleApplied;
  });
  if (taggedRefs.length){
    lines.push("");
    lines.push("References (inspiration only — copy only what is tagged):");
    taggedRefs.forEach(function(r){
      var tags = (r.tags || []).map(function(t){ return REF_TAG_LABELS[t] || humanizeKey(t); }).join("; ");
      lines.push("- " + (r.name || r.title || r.host || r.url) + (tags ? " — " + tags : "") + (r.note ? " — note: " + r.note : ""));
      if (r.profile && r.styleApplied){
        var p = r.profile, bits = [];
        if (p.colors.length && (r.tags || []).indexOf("not-colour") === -1)
          bits.push("colours " + p.colors.join(", "));
        if (cleanFontNames(p.fonts).length) bits.push("type " + cleanFontNames(p.fonts).join(", ") + " (use a generic equivalent)");
        if (p.headlineWeight || p.headlineScale)
          bits.push("headline" + (p.headlineWeight ? " weight " + p.headlineWeight : "") +
            (p.headlineScale ? ", scale ×" + p.headlineScale : ""));
        if (p.layoutHints.length && (r.tags || []).indexOf("not-layout") === -1)
          bits.push("layout: " + p.layoutHints.join(", "));
        if (p.patterns.length)
          bits.push("patterns to recreate generically: " + p.patterns.map(patternLabel).join(", "));
        if (bits.length)
          lines.push("  Style fetched from the link (inspiration recreation, not an exact copy): " + bits.join(" · ") + ".");
      } else if (r.imageStyleApplied){
        lines.push("  Reference image style applied in preview" +
          (r.colors && r.colors.length ? " — colours " + r.colors.join(", ") : "") +
          " (inspiration recreation, not an exact copy).");
      }
    });
  }
  if (state.approved && state.addedSuggestions.length){
    lines.push("");
    lines.push("Accepted suggestions (added after client approval — build these too):");
    state.addedSuggestions.forEach(function(sug){
      lines.push("- " + sug.title + " — " + sug.detail);
    });
  }
  lines.push("");
  try{
    designPointOuts(arch, variant).forEach(function(l){ lines.push(l); });
  }catch(e){
    lines.push("How it should look (design point-outs — picture this):");
    lines.push("- Layout architecture: " + layoutCompName(state.layoutComp || 0) +
      " — nav, hero and sections follow this structure, not a generic template.");
    lines.push("Exact look: see preview.html; build order: DESIGN-BLUEPRINT.md");
  }
  var open = openQuestions();
  if (open.length){
    lines.push("");
    lines.push("Open questions for the client (do not assume answers):");
    open.forEach(function(i, n){
      lines.push((n+1) + ". [" + (i.priority === "must" ? "Must ask" : "Should ask") + "] " + displayQuestion(i.q));
    });
  }
  lines.push("");
  lines.push("Original brief: \u201c" + (state.originalBriefText || state.briefText) + "\u201d");
  $("corrected").value = lines.join("\n");
}
function refreshCorrected(){
  if (!state.analyzed) return;
  var av = currentArchVar(); buildCorrected(av.arch, av.variant);
}
function toMarkdown(plain){
  return plain.split("\n").map(function(line){
    if (/^(✓ Client approved|✓ Unlocked by clarity|DRAFT)/.test(line)) return "# " + line;
    if (/^(Confirmed requirements|Focus points|Client answers|Accepted suggestions|References \(|How it should look|Open questions|Original brief)/.test(line))
      return "\n## " + line.replace(/:$/,"");
    return line;
  }).join("\n").replace(/\n{3,}/g, "\n\n");
}
function copyText(text, note){
  function done(){ $("copyNote").textContent = note; toast(note); }
  if (navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(done, function(){ fallback(); });
  } else fallback();
  function fallback(){
    var ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try{ document.execCommand("copy"); done(); }
    catch(e){ $("copyNote").textContent = "Copy blocked — select the text and copy manually."; }
    document.body.removeChild(ta);
  }
}
$("copyPlain").addEventListener("click", function(){
  if (!exportUnlocked()){ toast("No clarity, no build — final copy unlocks at clarity " + BUILD_GATE + "/100 or after approval."); return; }
  if (!$("corrected").value.trim()){ toast("Nothing to copy yet — run an analysis first."); return; }
  copyText($("corrected").value, "Copied as formatted text.");
});
$("copyMd").addEventListener("click", function(){
  if (!exportUnlocked()){ toast("No clarity, no build — final copy unlocks at clarity " + BUILD_GATE + "/100 or after approval."); return; }
  if (!$("corrected").value.trim()){ toast("Nothing to copy yet — run an analysis first."); return; }
  copyText(toMarkdown($("corrected").value), "Copied as Markdown.");
});


/* ============ One-click handoff pack: ZIP built in the browser ============
   After a debrief, one click downloads briefready-handoff.zip with
   DESIGN-BLUEPRINT.md (the designer's self-contained build spec, first),
   brief.md, corrected-prompt.md, preview.html, brief.json and README.txt.
   Store-only ZIP writer (no compression, no external library). Below the
   clarity gate (and without client approval) the pack and blueprint
   are LOCKED — no download at all: no clarity, no build. Nothing is
   uploaded or stored to make it. */
function handoffStatus(){
  var score = freshClarity();
  if (!state.analyzed)
    return {ready:false, draft:true, label:"Not debriefed yet"};
  if (state.approved)
    return {ready:true, draft:false,
            label:"Client approved at clarity " + score + "/100 — ready to build"};
  if (score !== null && score >= BUILD_GATE)
    return {ready:true, draft:false,
            label:"Clarity " + score + "/100 clears the " + BUILD_GATE +
                  " gate — ready for client approval"};
  return {ready:false, locked:true, draft:true,
          label:"Locked — clarity " + (score === null ? "not scored" : score + "/100") +
                " is below the " + BUILD_GATE + " gate. No clarity, no build."};
}
function syncHandoffBtn(){
  var btn = $("handoffBtn"), note = $("handoffNote");
  if (!btn) return;
  var st = handoffStatus(), p = previewState();
  btn.disabled = !st.ready;
  btn.title = st.ready
    ? "Download DESIGN-BLUEPRINT.md, design-tokens.css, brief.md, corrected-prompt.md, preview.html, brief.json and README.txt as one ZIP"
    : st.locked
    ? "Locked until clarity reaches " + BUILD_GATE + "/100 or the client approves"
    : "Debrief a brief first — the handoff pack is built from the debrief";
  if (note){
    note.textContent = st.locked
      ? "🔒 Handoff pack locked — clarity " +
        (state.clarity === null ? "not scored" : state.clarity + "/100") +
        " is below " + BUILD_GATE + "/100 and the client has not approved. " +
        "Answer the questions / Rescan, or get client approval, to unlock it. No clarity, no build."
      : !st.ready
      ? "🔒 Handoff pack is locked until clarity reaches " + BUILD_GATE + "/100 or the client approves — then it bundles the design blueprint, design tokens, brief, corrected prompt, AI preview, structured JSON and a README into one ZIP."
      : "One ZIP for whoever builds next: design blueprint first, then brief, corrected prompt, " +
        (p.status === "ready" ? "AI preview" : "preview note (not generated yet)") +
        ", design tokens, structured JSON and README.";
  }
  /* Blueprint preview/download ride the same gate as the pack. */
  var bpPrev = $("blueprintPreviewBtn"), bpDl = $("blueprintDownloadBtn"),
      bpNote = $("blueprintNote"), bpPre = $("blueprintPreview");
  if (bpPrev) bpPrev.disabled = !st.ready;
  if (bpDl) bpDl.disabled = !st.ready;
  if (bpNote) bpNote.textContent = st.locked
    ? "🔒 Locked — clarity below " + BUILD_GATE + "/100 and no client approval yet."
    : !st.ready ? "🔒 Locked until clarity " + BUILD_GATE + "/100 or client approval."
               : "Ready — start designing from this.";
  if (bpPre && !bpPre.hidden && st.ready &&
      typeof handoffBlueprintMd === "function")
    bpPre.textContent = handoffBlueprintMd(handoffData());
}
function handoffItem(it){
  return {text:it.text || "", evidence:it.quote || "", done:!!it.done,
          key:it.key || "", priority:it.priority || "", question:it.q || ""};
}
function handoffQuestions(){
  return dedupeQuestionItems(state.items.unclear.concat(state.items.missing)
    .filter(function(it){ return it.q && !it.noAsk; })
    .sort(function(a, b){
      return (a.priority === "must" ? 0 : 1) - (b.priority === "must" ? 0 : 1);
    }))
    .map(function(it){
      var answer = state.answers[it.key || ("item-" + it.id)] || "";
      if (answer && !isQualityAnswer(answer)) answer = "";
      if (!answer){
        var rec = qualityAnswerRecords(state.answerRecords).filter(function(r){
          return normQuestion(r.q) === normQuestion(it.q);
        })[0];
        if (rec) answer = rec.answer;
      }
      return {question:it.q, priority:it.priority === "must" ? "must" : "should",
              about:it.text || "", evidence:it.quote || "",
              answered:!!answer || (!!it.done && !itemHasJunkAnswer(it)),
              answer:answer};
    });
}
function handoffData(){
  var st = handoffStatus(), p = previewState();
  var av = (typeof currentArchVar === "function")
    ? currentArchVar() : {arch:state.detectedArch, variant:state.detectedVar};
  var refsOut = [];
  try{
    ((typeof refs !== "undefined" && refs) ? refs : []).forEach(function(r){
      refsOut.push({kind:r.kind || "", name:r.name || r.title || r.host || "",
                    url:r.url || "", tags:r.tags || [], note:r.note || ""});
    });
  }catch(e){ /* references are inspiration only; pack still builds */ }
  return {
    generatedBy:"BriefReady handoff pack",
    generatedAt:new Date().toISOString(),
    status:st.label, draft:st.draft,
    clarity:state.clarity, buildGate:BUILD_GATE,
    clientApproved:!!state.approved,
    originalBrief:state.briefText,
    clientName:(state.clientName || "").trim() || null,
    sectionOrder:canonicalSectionOrder(),
    siteType:av.arch || "", styleDirection:av.variant || "",
    known:state.known || {},
    confirmed:confirmedItems().map(handoffItem),
    confirmedCount:confirmedCount(),
    unclear:state.items.unclear.map(handoffItem),
    missing:state.items.missing.map(handoffItem),
    focusPoints:(state.focusPoints || []).map(function(f){
      return {label:f.label || "", evidence:f.evidence || "",
              effect:f.effect || "", kind:f.kind || ""};
    }),
    questions:handoffQuestions(),
    clientAnswers:state.answers || {},
    rejectedFeatures:state.rejected || [],
    acceptedSuggestions:(state.approved ? state.addedSuggestions : [])
      .map(function(sug){ return {title:sug.title, detail:sug.detail}; }),
    references:refsOut,
    blueprintFile:"DESIGN-BLUEPRINT.md",
    layoutArchitecture:{id:LAYOUT_COMP_IDS[((state.layoutComp || 0) %
        LAYOUT_COMPS.length + LAYOUT_COMPS.length) % LAYOUT_COMPS.length],
      name:layoutCompName(state.layoutComp || 0),
      runNo:state.layoutRun || null},
    coloursNamed:(typeof parseColours === "function"
      ? parseColours(String(state.briefText || "").split(
            (state.known && state.known.title) || "\u0000").join(" ") +
          " " + ((state.answers || {})["style"] || ""))
          .map(function(c){ return c.name; })
      : []),
    attachments:((state.lastImagesSent && state.lastImagesSent.length)
      ? state.lastImagesSent
      : (state.lastImageSent ? [state.lastImageSent] : []))
      .map(function(a){ return {role:a.role || "", name:a.name || ""}; }),
    preview:{status:p.status, runNo:p.runNo || null,
             included:p.status === "ready" && !!p.html,
             /* v79: no model/cost/credits in the exported pack. */
             meta:p.meta ? {architecture:p.meta.architecture || null,
               namedColours:p.meta.namedColours || [],
               completeness:p.meta.completeness || null,
               invented:p.meta.invented || null} : null}
  };
}
function handoffMdItems(items, emptyText){
  if (!items.length) return "- " + emptyText + "\n";
  return items.map(function(it){
    var line = "- " + it.text + (it.done ? " ✓" : "");
    if (it.evidence) line += "\n  - Evidence: " + it.evidence;
    return line;
  }).join("\n") + "\n";
}
function handoffBriefMd(d){
  var lines = [];
  lines.push("# BriefReady handoff brief" + (d.draft ? " — DRAFT" : ""));
  lines.push("");
  if (d.draft){
    lines.push("> ⚠ **DRAFT — no clarity, no build.** Clarity is " +
      (d.clarity === null ? "not scored" : d.clarity + "/100") +
      ", below the " + d.buildGate + "/100 gate. Answer the open questions " +
      "below and get client approval before building.");
    lines.push("");
  }
  lines.push("- Status: " + d.status);
  lines.push("- Clarity: " + (d.clarity === null ? "not scored" : d.clarity + "/100") +
    (state.lastRescan ? " (rescan " + state.lastRescan.from + " \u2192 " +
      state.lastRescan.to + ", " + clarityDeltaText(state.lastRescan.delta) +
      ", with " + state.lastRescan.count + " client answers)" : "") +
             " (build gate " + d.buildGate + "/100)");
  lines.push("- Site type: " + (d.siteType || "to be confirmed") +
             " · Style: " + (d.styleDirection || "to be confirmed"));
  lines.push("- Generated: " + d.generatedAt);
  lines.push("- Start here: DESIGN-BLUEPRINT.md — the self-contained design/build spec.");
  lines.push("");
  lines.push("## The client said");
  lines.push("");
  String(d.originalBrief || "").split("\n").forEach(function(l){
    lines.push("> " + l);
  });
  lines.push("");
  lines.push("## Confirmed — said it, quoted it");
  lines.push("");
  lines.push(handoffMdItems(d.confirmed, "Nothing confirmed yet.").replace(/\n$/, ""));
  lines.push("");
  lines.push("## Unclear — vague, needs a reference");
  lines.push("");
  lines.push(handoffMdItems(d.unclear, "Nothing unclear.").replace(/\n$/, ""));
  lines.push("");
  lines.push("## Missing — never mentioned, ask before building");
  lines.push("");
  lines.push(handoffMdItems(d.missing, "Nothing missing.").replace(/\n$/, ""));
  lines.push("");
  lines.push("## Focus points — what must stand out first");
  lines.push("");
  if (d.focusPoints.length){
    d.focusPoints.forEach(function(f, i){
      lines.push((i + 1) + ". **" + f.label + "**" +
        (f.evidence ? " — evidence: " + f.evidence : "") +
        (f.effect ? "\n   - Preview: " + f.effect : ""));
    });
  } else lines.push("- None stated — ask the client what visitors should notice first.");
  lines.push("");
  lines.push("## Questions & answers");
  lines.push("");
  if (d.questions.length){
    d.questions.forEach(function(q){
      lines.push("- [" + (q.priority === "must" ? "Must ask" : "Should ask") + "] " + q.question);
      lines.push(q.answer ? "  - Answer: " + q.answer
                 : q.answered ? "  - Marked done in BriefReady (no answer text recorded)."
                 : "  - Still open — do not assume an answer.");
    });
  } else lines.push("- No questions — everything was answered.");
  if ((d.acceptedSuggestions || []).length){
    lines.push("");
    lines.push("## Accepted suggestions — added after client approval, build these too");
    lines.push("");
    d.acceptedSuggestions.forEach(function(sug){
      lines.push("- **" + sug.title + "** — " + sug.detail);
    });
  }
  if (d.rejectedFeatures.length){
    lines.push("");
    lines.push("## Explicitly rejected — do NOT include");
    lines.push("");
    lines.push(d.rejectedFeatures.map(function(r){ return "- " + r; }).join("\n"));
  }
  if (d.references.length){
    lines.push("");
    lines.push("## References — inspiration only, never an exact copy");
    lines.push("");
    d.references.forEach(function(r){
      lines.push("- " + (r.name || r.url || r.kind) +
        (r.url ? " — " + r.url : "") +
        (r.tags && r.tags.length ? " — tags: " + r.tags.join(", ") : "") +
        (r.note ? " — note: " + r.note : ""));
    });
  }
  lines.push("");
  return lines.join("\n");
}
function handoffPreviewHtml(d){
  var p = previewState();
  if (p.status === "ready" && p.html){
    var safe = sanitizePreviewHtml(p.html);
    if (safe) return safe;
  }
  var why = p.status === "loading"
    ? "The AI preview was still being designed when this pack was downloaded."
    : p.status === "error"
    ? "The AI preview did not come back for this run" +
      (p.error ? " (" + p.error + ")" : "") + "."
    : "No AI preview had been generated when this pack was downloaded.";
  return "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n" +
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n" +
    "<title>Preview not generated — BriefReady handoff</title>\n</head>\n" +
    "<body style=\"font-family:system-ui,sans-serif;max-width:42em;margin:3em auto;padding:0 1em;line-height:1.55\">\n" +
    "<h1>Preview not generated</h1>\n<p>" + esc(why) + "</p>\n" +
    "<p>Open BriefReady, debrief the brief, wait for the preview popup " +
    "(bottom right) to say the preview is ready, then download the " +
    "handoff pack again to include the real preview.html.</p>\n" +
    (d.draft ? "<p><strong>DRAFT — no clarity, no build.</strong> Clarity " +
      (d.clarity === null ? "not scored" : d.clarity + "/100") +
      " is below the " + d.buildGate + "/100 gate.</p>\n" : "") +
    "</body>\n</html>\n";
}
function handoffReadme(d){
  var lines = [];
  lines.push("BriefReady handoff pack" + (d.draft ? " — DRAFT" : ""));
  lines.push("=======================");
  lines.push("");
  lines.push("Status:  " + d.status);
  lines.push("Clarity: " + (d.clarity === null ? "not scored" : d.clarity + "/100") +
             " (build gate " + d.buildGate + "/100)");
  lines.push("Made:    " + d.generatedAt);
  lines.push("");
  if (d.draft){
    lines.push("⚠ DRAFT — NO CLARITY, NO BUILD.");
    lines.push("This brief has not cleared the clarity gate. Do not start");
    lines.push("building from it yet: send the to-confirm questions in");
    lines.push("DESIGN-BLUEPRINT.md (§11) to");
    lines.push("the client, fill the gaps, then download a fresh pack.");
    lines.push("");
  } else if (d.clientApproved){
    lines.push("Client approved — ready to build.");
    lines.push("");
  } else {
    lines.push("Clear enough to build once the client approves the preview.");
    lines.push("");
  }
  lines.push("What's inside");
  lines.push("-------------");
  lines.push("DESIGN-BLUEPRINT.md START HERE. The designer's build spec:");
  lines.push("                    summary, architecture, section order,");
  lines.push("                    palette, type, components, assets,");
  lines.push("                    do-not-build, acceptance checklist —");
  lines.push("                    plus a copy-paste master prompt at the");
  lines.push("                    top. Upload ONLY this file to any");
  lines.push("                    vibe-coding tool and it builds the site.");
  lines.push("design-tokens.css   Palette/type/spacing as CSS custom");
  lines.push("                    properties — named colours only, roles");
  lines.push("                    suggested. Import it and build on it.");
  lines.push("brief.md            Confirmed / unclear / missing with evidence,");
  lines.push("                    focus points, questions and answers.");
  lines.push("corrected-prompt.md Ready-to-use prompt — hand this to whoever");
  lines.push("                    (or whatever AI tool) builds the site.");
  lines.push("                    It now includes design point-outs: layout");
  lines.push("                    architecture, nav/hero style, sections in");
  lines.push("                    order, colour usage, type/spacing and");
  lines.push("                    component look, so the design can be");
  lines.push("                    pictured from the prompt alone.");
  lines.push("preview.html        " + (d.preview.included
    ? "The AI-designed preview from this debrief. Open it"
    : "Note: preview was not generated for this pack —"));
  lines.push("                    " + (d.preview.included
    ? "in any browser. Placeholders stay placeholders."
    : "the file explains how to get the real one."));
  lines.push("brief.json          The same debrief as structured data, for");
  lines.push("                    tools and scripts.");
  lines.push("README.txt          This file.");
  lines.push("");
  lines.push("How to use it");
  lines.push("-------------");
  lines.push("1. Design/build from DESIGN-BLUEPRINT.md — it is self-contained;");
  lines.push("   upload it alone to a vibe-coding tool, or paste its master");
  lines.push("   prompt. Unclear/missing items are NOT facts, never assume them.");
  lines.push("2. Evidence for every fact is in brief.md; corrected-prompt.md");
  lines.push("   is the same brief as a clean prompt. Keep placeholders until");
  lines.push("   the client answers the open questions.");
  lines.push("3. Show preview.html to the client for approval before building");
  lines.push("   for real. Rejected features listed in brief.md stay out.");
  lines.push("");
  lines.push("Made by BriefReady — vague in, clear out.");
  lines.push("");
  return lines.join("\n");
}
/* ============ DESIGN-BLUEPRINT.md: the designer's starting file =======
   The most important file in the pack after preview.html: one concise,
   coherent build spec a website designer can design straight from —
   summary, architecture/sitemap, section order, grid, named-colour
   palette with usage, type direction, components, asset checklist,
   interactions, responsive notes, confirmed vs to-confirm, do-not-build
   and an acceptance checklist. Generated ONLY from the debrief: client
   facts carry their evidence, design defaults are labelled "suggested /
   confirm", and anything unknown stays a blank or a question. Colours
   are the ones the client named — never a palette invented for them. */
var BP_SECTION_RULES = [
  {re:/\babout\b|story|who we are|bio\b/, name:"About",
   comp:"About block (photo + short text from client)"},
  {re:/services|what we do|offerings/, name:"Services",
   comp:"Service cards / list"},
  {re:/membership|plans?\b|packages?|subscription/, name:"Plans & membership",
   comp:"Plan cards (name, price, what's included — values from client)"},
  {re:/menu|prices?|pricing/, name:"Menu & prices",
   comp:"Menu / price list (item + price — values from client)"},
  {re:/products?|catalogue|catalog|shop|store|cart|checkout|sizes?\b/,
   name:"Products",
   comp:"Product cards (image, name, price) + product detail view"},
  {re:/gallery|photos?|work samples|selected work|projects?|portfolio pieces/,
   name:"Gallery / work", comp:"Image grid (client photos only — no stock stand-ins)"},
  {re:/offers?|discount|sale\b|deal/, name:"Offers",
   comp:"Offer banner / cards (terms from client)"},
  {re:/classes|schedule|timetable/, name:"Schedule",
   comp:"Schedule table (day, time, class — values from client)"},
  {re:/team|trainers?|chef|staff|instructors?/, name:"Team",
   comp:"Profile cards (photo, name, role — from client)"},
  {re:/dashboard|charts?|metrics|analytics|reports?/, name:"Dashboard",
   comp:"Metric cards + charts (data source to confirm)"},
  {re:/booking|book\b|reservation|appointment|free trial|enquiry|inquiry/,
   name:"Booking / enquiry", comp:"Booking or enquiry form + confirmation state"},
  {re:/hours|timings?|location|map\b|address|visit us|directions/,
   name:"Hours & location", comp:"Hours list + address + map placeholder"},
  {re:/contact|whatsapp|phone|call us|email|instagram|social/,
   name:"Contact", comp:"Contact block (tap-to-call / WhatsApp / email buttons)"}
];
function bpText(it){
  return String((it && it.text) || "").replace(/^Include:\s*/i, "").trim();
}
function bpIsRejected(it){
  return /^rejected-/.test(it.key || "") ||
         /^Rejected — do NOT include:/i.test(it.text || "");
}
function bpConfirmed(d){
  return d.confirmed.filter(function(it){ return !bpIsRejected(it); });
}
/* Map confirmed items onto page sections, in a sensible page order.
   Colour/style/audience/essentials are handled in their own blueprint
   sections, not as page blocks. Unmatched confirmed items keep their
   own block, verbatim — nothing confirmed is dropped. */
function bpSections(d){
  var skip = /^(colours?|colors?|style) mentioned:|^audience:/i;
  var sections = [], other = [];
  bpConfirmed(d).forEach(function(it){
    var t = bpText(it);
    if (!t || skip.test(t)) return;
    var rule = null;
    for (var i = 0; i < BP_SECTION_RULES.length; i++)
      if (BP_SECTION_RULES[i].re.test(t.toLowerCase())){ rule = BP_SECTION_RULES[i]; break; }
    if (!rule){ other.push(t); return; }
    var found = null;
    sections.forEach(function(s){ if (s.name === rule.name) found = s; });
    if (!found){ found = {name:rule.name, comp:rule.comp, items:[]}; sections.push(found); }
    if (found.items.indexOf(t) === -1) found.items.push(t);
  });
  sections.sort(function(a, b){
    return BP_SECTION_RULES.findIndex(function(r){ return r.name === a.name; }) -
           BP_SECTION_RULES.findIndex(function(r){ return r.name === b.name; });
  });
  if (other.length)
    sections.push({name:"Other confirmed blocks", comp:"As described — confirm layout with client",
                   items:other});
  return sections;
}
/* Single source of truth for section order (v57): the AI preview payload,
   DESIGN-BLUEPRINT.md §3 and the corrected prompt's design point-outs all
   read this exact list, so what the client approves is what gets built. */
function canonicalSections(d){
  try{
    return bpSections(d || {confirmed:confirmedItems().map(handoffItem)});
  }catch(e){ return []; }
}
function canonicalSectionOrder(d){
  return ["Header / nav", "Hero"]
    .concat(canonicalSections(d).map(function(s){ return s.name; }))
    .concat(["Footer"]);
}
function bpPages(d){
  var raw = (d.known && d.known.pages) || "";
  var pages = String(raw).split(/[,/·|]/).map(function(p){ return p.trim(); })
    .filter(Boolean);
  return pages;
}
function bpLuminance(hex){
  var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return 0.5;
  var n = parseInt(m[1], 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) +
          0.0722 * (n & 255)) / 255;
}
function handoffBlueprintMd(d){
  var L = [], known = d.known || {};
  var title = known.title || "[Business / site name: ?]";
  var sections = canonicalSections(d), pages = bpPages(d);
  var focus = d.focusPoints || [];
  var openQ = d.questions.filter(function(q){ return !q.answered; });
  var mustQ = openQ.filter(function(q){ return q.priority === "must"; });
  var brief = String(d.originalBrief || "");
  var confirmedText = bpConfirmed(d).map(bpText).join(" · ");
  var scanText = (brief + " " + confirmedText + " " +
    Object.keys(d.clientAnswers || {}).map(function(k){
      return d.clientAnswers[k]; }).join(" ")).toLowerCase();

  L.push("# Design blueprint — " + title + (d.draft ? " — DRAFT" : ""));
  L.push("");
  if (d.draft){
    L.push("> ⚠ **DRAFT — no clarity, no build.** Clarity " +
      (d.clarity === null ? "not scored" : d.clarity + "/100") + " is below the " +
      d.buildGate + "/100 gate. Design the structure below, but get the " +
      "to-confirm answers (section 11) before building for real.");
    L.push("");
  }
  L.push("**Self-contained build spec.** Upload ONLY this file to any " +
         "vibe-coding tool (or hand it to any designer) and build from it — " +
         "no other file is needed. Facts are the client's own words; " +
         "anything marked *suggested*, *to confirm* or in [brackets] is not " +
         "a client fact — never present it as one.");
  L.push("");

  var masterAt = L.length;   /* master prompt is spliced in here at the end */

  /* 1 · one-page summary */
  L.push("## 1 · Summary — build this");
  L.push("");
  L.push("- **Site:** " + title + " — " +
    (d.siteType && d.siteType !== "to be confirmed"
      ? d.siteType + " site" : "[site type: ?]") +
    (d.styleDirection && d.styleDirection !== "to be confirmed"
      ? ", " + d.styleDirection.toLowerCase() + " direction (suggested — confirm)"
      : ", style direction to confirm"));
  L.push("- **Purpose:** " + (known.purpose || "[Purpose: ? — ask first]"));
  var audience = bpConfirmed(d).filter(function(it){
    return /^audience:/i.test(it.text); })[0];
  if (audience) L.push("- **Audience:** " + bpText(audience).replace(/^Audience:\s*/i, ""));
  if (focus.length)
    L.push("- **Must stand out first:** " + focus.map(function(f){
      return f.label; }).join(" · "));
  L.push("- **Deadline:** " + (known.date || "[Date: ?]") +
         " · **Budget:** " + (known.budget || "[Budget: ?]"));
  if (!known.logo && isNoLogoAnswerValue((d.clientAnswers || {}).logo))
    L.push("- **Logo:** no logo yet (client answered) — use a labelled [LOGO] placeholder; do not invent a logo.");
  L.push("- **Status:** " + d.status + " · Clarity " +
    (d.clarity === null ? "not scored" : d.clarity + "/100") +
    " (gate " + d.buildGate + "/100)" +
    (d.clientApproved ? " · client approved ✓" : " · not client-approved yet"));
  L.push("");

  /* 2 · architecture / sitemap */
  L.push("## 2 · Site architecture");
  L.push("");
  if (pages.length){
    L.push("```");
    L.push(title);
    pages.forEach(function(p, i){
      L.push((i === pages.length - 1 ? "└─ " : "├─ ") + p);
    });
    L.push("```");
    L.push("");
    L.push("Pages as named by the client. Nav = these pages, in this order.");
  } else {
    L.push("Pages not confirmed — design as **one page** with the section " +
           "order in §3 and in-page nav anchors, until the client names pages.");
  }
  L.push("");

  /* 3 · page-by-page section structure */
  L.push("## 3 · Section structure, in order");
  L.push("");
  var heroLine = focus.length
    ? "Hero — lead with: " + focus[0].label +
      (focus[0].effect ? " (" + focus[0].effect.replace(/\.$/, "").toLowerCase().replace(/preview/g, "page") + ")" : "")
    : "Hero — " + title + " + purpose line" +
      (known.purpose ? " (“" + known.purpose + "”)" : " [headline: ?]");
  function sectionLines(list){
    var out = [];
    list.forEach(function(s, i){
      out.push((i + 1) + ". **" + s.name + "** — " + s.items.join("; "));
    });
    return out;
  }
  if (pages.length > 1){
    var assigned = {}, pageSections = {};
    pages.forEach(function(page){
      if (/home|index|landing/i.test(page)) return;
      var mine = sections.filter(function(sec){
        if (assigned[sec.name]) return false;
        var stem = sec.name.toLowerCase().split(/[^a-z]+/).filter(Boolean)[0];
        return stem && page.toLowerCase().indexOf(stem) !== -1;
      });
      pageSections[page] = mine;
      mine.forEach(function(sec){ assigned[sec.name] = true; });
    });
    pages.forEach(function(page){
      L.push("### " + page);
      L.push("");
      if (/home|index|landing/i.test(page)){
        L.push("1. **Header / nav** — logo + " + pages.join(" · "));
        L.push("2. **" + heroLine + "**");
        var rest = sections.filter(function(sec){ return !assigned[sec.name]; });
        sectionLines(rest).forEach(function(line, i){
          L.push((i + 3) + line.replace(/^\d+/, "")); });
        rest.forEach(function(sec){ assigned[sec.name] = true; });
        L.push((rest.length + 3) + ". **Footer** — contact + hours if confirmed, else placeholders");
      } else if (pageSections[page] && pageSections[page].length){
        sectionLines(pageSections[page]).forEach(function(line){ L.push(line); });
      } else {
        L.push("- Content to confirm — nothing in the brief describes this page yet. Ask before designing it.");
      }
      L.push("");
    });
    var left = sections.filter(function(sec){ return !assigned[sec.name]; });
    if (left.length){
      L.push("### Not yet placed — confirm which page");
      L.push("");
      sectionLines(left).forEach(function(line){ L.push(line); });
      L.push("");
    }
  } else {
    L.push("### " + (pages[0] || "Home") + (pages.length ? "" : " (one page)"));
    L.push("");
    L.push("1. **Header / nav** — logo" +
      (pages.length ? "" : " + section anchors") + " + primary action if confirmed");
    L.push("2. **" + heroLine + "**");
    if (sections.length)
      sectionLines(sections).forEach(function(line, i){
        L.push((i + 3) + line.replace(/^\d+/, "")); });
    else
      L.push("3. **Sections to confirm** — the brief confirms no content sections yet; ask what the page must show.");
    L.push((sections.length + 3) + ". **Footer** — contact + hours if confirmed, else placeholders");
    L.push("");
  }
  L.push("Order is proposed from confirmed items only — re-order freely, " +
         "but don't add sections the client never asked for.");
  L.push("");

  /* 4 · layout grid */
  L.push("## 4 · Layout grid *(suggested defaults — confirm)*");
  L.push("");
  L.push("- Content max-width ~1200px, side padding 20px mobile / 40px+ desktop.");
  L.push("- 12-column grid desktop, 4-column mobile; section spacing 64–96px desktop, 40–56px mobile.");
  L.push("- One idea per section; headline → supporting line → content → action.");
  if (focus.length)
    L.push("- First screen belongs to the focus point above — it gets the largest visual weight on the page.");
  L.push("");

  /* 5 · colour palette: named only + usage */
  L.push("## 5 · Colour palette — named by the client only");
  L.push("");
  var colours = (typeof parseColours === "function")
    ? parseColours(brief.split(known.title || "\u0000").join(" ") +
        " " + ((d.clientAnswers || {})["style"] || ""))
    : [];
  if (colours.length){
    var byLight = colours.slice().sort(function(a, b){
      return bpLuminance(b.hex) - bpLuminance(a.hex); });
    var used = {};
    function role(c, label){ used[c.name] = label; }
    function saturation(hex){
      var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
      if (!m) return 0;
      var n = parseInt(m[1], 16);
      var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      return Math.max(r, g, b) - Math.min(r, g, b);
    }
    if (colours.length === 1){
      role(colours[0], "primary — headers, buttons, accents (tints/shades of this hue only)");
    } else {
      role(byLight[0], "background / base");
      var rest = colours.filter(function(c){ return !used[c.name]; });
      var primary = rest.slice().sort(function(a, b){
        return saturation(b.hex) - saturation(a.hex); })[0];
      if (primary) role(primary, "primary — buttons, links, highlights");
      rest = colours.filter(function(c){ return !used[c.name]; });
      if (rest.length){
        var darkest = rest.slice().sort(function(a, b){
          return bpLuminance(a.hex) - bpLuminance(b.hex); })[0];
        role(darkest, "text / ink");
      }
      colours.forEach(function(c){
        if (!used[c.name]) role(c, "secondary — supporting surfaces, borders, badges");
      });
    }
    colours.forEach(function(c){
      L.push("- **" + c.name + "** — " + used[c.name]);
    });
    if (!Object.keys(used).some(function(k){ return /text/.test(used[k]); }))
      L.push("- **text / ink** — darkest shade of the primary hue, or confirm a text colour with the client");
    L.push("");
    L.push("Every named colour must visibly appear; use only these hues " +
           "(plus their tints/shades). Exact shades: sample from the logo/" +
           "reference or confirm with the client — roles above are suggested.");
  } else {
    L.push("- No colours named yet — **palette to confirm**. Design in " +
           "neutral placeholder tones and ask; do not invent a brand palette.");
  }
  var refColourNote = (d.references || []).filter(function(r){
    return (r.tags || []).indexOf("colour-only") !== -1 ||
           (r.tags || []).indexOf("not-colour") !== -1; });
  refColourNote.forEach(function(r){
    L.push("- Reference “" + (r.name || r.url || r.kind) + "”: " +
      ((r.tags || []).indexOf("not-colour") !== -1
        ? "do NOT take its colours." : "take only its colour (inspiration)."));
  });
  L.push("");

  /* 6 · typography direction */
  L.push("## 6 · Typography direction");
  L.push("");
  var typeByVariant = {
    "Minimal":"Clean sans throughout; generous whitespace, quiet weights.",
    "Bold":"Heavy display sans, oversized headlines, tight leading.",
    "Editorial":"Serif display headlines + clean sans body; magazine rhythm.",
    "Playful":"Rounded, friendly sans; soft weights, lively sizes.",
    "Corporate":"Neutral professional sans; restrained scale, clear hierarchy.",
    "Dark":"High-contrast type on dark ground; bright accent for actions."
  };
  var fontWords = ["serif", "sans-serif", "sans serif", "handwritten",
    "bold headline", "big headline", "oversized", "monospace"]
    .filter(function(w){ return scanText.indexOf(w) !== -1; });
  if (fontWords.length)
    L.push("- Client asked for: " + fontWords.join(", ") + " — honour this first.");
  L.push("- Direction: " + (typeByVariant[d.styleDirection] ||
    "To confirm — no style direction settled yet; keep type neutral until the client picks a reference."));
  L.push("- Scale *(suggested)*: H1 40–64px · H2 28–36px · body 16–18px, line-height ~1.5.");
  var refFonts = [];
  try{
    ((typeof refs !== "undefined" && refs) ? refs : []).forEach(function(r){
      if (r.profile && r.styleApplied && r.profile.fonts)
        cleanFontNames(r.profile.fonts).forEach(function(f){
          if (refFonts.indexOf(f) === -1) refFonts.push(f); });
    });
  }catch(e){ /* references are inspiration only */ }
  if (refFonts.length)
    L.push("- Reference type (inspiration — use a generic equivalent): " +
           refFonts.join(", ") + ".");
  L.push("");

  /* 7 · components */
  L.push("## 7 · Components to build");
  L.push("");
  L.push("- Header/nav (logo + " +
    (pages.length ? pages.join(" · ") : "section anchors") + "), footer");
  L.push("- Hero" + (focus.length ? " built around the focus point" : "") +
         " + primary button" +
    (/book|buy|shop|cart|trial|enquiry|contact|whatsapp|call/.test(confirmedText.toLowerCase())
      ? " (action confirmed in brief — label it with the client's words)"
      : " [button label / action: ?]"));
  sections.forEach(function(s){ L.push("- " + s.comp); });
  if (!sections.length)
    L.push("- Section components to confirm — no content sections confirmed yet.");
  L.push("");

  /* 8 · content & asset checklist */
  L.push("## 8 · Content & assets — collect before building");
  L.push("");
  var atts = d.attachments || [];
  function attNames(role){
    return atts.filter(function(a){ return a.role === role; })
      .map(function(a){ return a.name; });
  }
  var logos = attNames("logo"), products = attNames("product"),
      refShots = attNames("reference");
  function check(done, label){
    L.push("- [" + (done ? "x" : " ") + "] " + label);
  }
  check(logos.length > 0 || !!known.logo,
    "Logo — " + (logos.length ? "attached: " + logos.join(", ")
      : known.logo ? known.logo + " (get the actual file)"
      : "blank: ask for the logo file"));
  check(products.length > 0,
    "Product / hero images — " + (products.length
      ? "attached: " + products.join(", ")
      : "blank: ask for product photos (up to 3 in BriefReady)"));
  var textReady = /provide (all )?(the )?text|text (is )?ready|content (is )?ready|will provide/.test(scanText);
  check(textReady, "Page copy / text — " +
    (textReady ? "client says they will provide it; collect it"
               : "blank: who writes the copy?"));
  var photosReady = /provide (all )?(the )?photos|photos (are )?ready|images (are )?ready/.test(scanText);
  check(photosReady, "Photos of space / team / work — " +
    (photosReady ? "client says they will provide them; collect them"
                 : "blank: ask for real photos, no stock stand-ins"));
  if (sections.some(function(s){ return /Menu|Products|Plans/.test(s.name); }))
    check(/\d/.test(confirmedText), "Actual prices / plan values — " +
      (/\d/.test(confirmedText) ? "some values in brief; verify every one"
                                 : "blank: item-by-item prices from client"));
  check(!!known.title, "Business / site name — " + (known.title || "blank"));
  var phoneInBrief = /(\+?\d[\d\s-]{8,}\d)/.test(brief);
  check(phoneInBrief, "Phone / WhatsApp number — " +
    (phoneInBrief ? "in the brief; verify it" : "blank"));
  check(/address|location|map|visit/.test(confirmedText),
    "Address / location — " +
    (/address|location|map|visit/.test(confirmedText)
      ? "mentioned; get the exact address" : "blank (if visitors must find them)"));
  check(/hours|timings|open/.test(confirmedText),
    "Opening hours — " + (/hours|timings|open/.test(confirmedText)
      ? "mentioned; get exact days/times" : "blank (if applicable)"));
  if (refShots.length || (d.references || []).length)
    L.push("- References for inspiration only: " +
      (refShots.length ? refShots.length + " screenshot(s) " : "") +
      ((d.references || []).length
        ? (d.references || []).map(function(r){
            return r.name || r.url || r.kind; }).join(", ") : "") +
      " — recreate structure/style generically, never copy photos, brands or offers.");
  L.push("");

  /* 9 · interactions & animations */
  L.push("## 9 · Interactions & animation");
  L.push("");
  var motions = [
    [/animat/, "Animation requested"],
    [/popup|pop-up/, "Popups requested"],
    [/marquee|rolling text|scrolling text/, "Rolling / marquee text"],
    [/slider|carousel|slideshow/, "Slider / carousel"],
    [/parallax/, "Parallax"],
    [/hover/, "Hover effects"],
    [/video/, "Video"],
    [/countdown|timer/, "Countdown / timer"],
    [/chat|whatsapp button/, "Chat / WhatsApp button"]
  ].filter(function(m){ return m[0].test(scanText); })
   .map(function(m){ return m[1]; });
  (d.references || []).forEach(function(r){
    (r.tags || []).forEach(function(t){
      if (t === "animation" && motions.indexOf("Animation like the reference") === -1)
        motions.push("Animation like the reference (“" + (r.name || r.url || r.kind) + "”)");
      if (t === "rolling-text" && motions.indexOf("Rolling / marquee text") === -1)
        motions.push("Rolling / marquee text");
      if (t === "bold-headline" && motions.indexOf("Oversized bold headline") === -1)
        motions.push("Oversized bold headline");
    });
  });
  if (motions.length) motions.forEach(function(m){ L.push("- " + m + " — as asked, keep it smooth on mobile."); });
  else L.push("- None requested — keep motion minimal (gentle reveal on scroll at most) and confirm before adding effects.");
  L.push("- Spec *(suggested)*: transitions 200–300ms ease; scroll reveal = fade + 12px rise, once per section; no animation blocks content; honour prefers-reduced-motion.");
  var contra = d.unclear.filter(function(it){
    return /contradiction/i.test(it.text); });
  contra.forEach(function(it){
    L.push("- ⚠ Resolve first: " + bpText(it));
  });
  L.push("");

  /* 10 · responsive notes */
  L.push("## 10 · Responsive notes *(suggested defaults)*");
  L.push("");
  L.push("- Mobile-first: single column, nav collapses to a menu button, tap targets ≥ 44px.");
  L.push("- Hero image/focus point stays first and uncropped on small screens; grids go 1–2 columns.");
  L.push("- Tables (menu/schedule/plans) stack into cards on mobile — no sideways scrolling.");
  if (/mobile|phone|responsive/.test(scanText))
    L.push("- Client mentioned mobile/responsive — test on a real phone width before handover.");
  L.push("");

  /* 11 · confirmed vs to-confirm */
  L.push("## 11 · Confirmed vs to-confirm");
  L.push("");
  L.push("**Confirmed (design from these):**");
  var conf = bpConfirmed(d);
  if (conf.length) conf.forEach(function(it){ L.push("- " + bpText(it)); });
  else L.push("- Nothing confirmed yet.");
  L.push("");
  L.push("**To confirm — ask, do not assume:**");
  var essentials = [["title", "Business / site name"], ["logo", "Logo file"],
    ["purpose", "Purpose of the site"], ["pages", "Page list"],
    ["date", "Deadline"], ["budget", "Budget"]];
  var missingEssentials = essentials.filter(function(e){
    if (e[0] === "logo" && (d.attachments || []).some(function(a){
      return a.role === "logo"; })) return false;
    return !known[e[0]] && !(d.clientAnswers || {})[e[0]]; });
  if (mustQ.length || openQ.length || missingEssentials.length){
    mustQ.forEach(function(q){ L.push("- [Must ask] " + q.question); });
    openQ.filter(function(q){ return q.priority !== "must"; })
      .forEach(function(q){ L.push("- [Should ask] " + q.question); });
    missingEssentials.forEach(function(e){
      L.push("- [Missing] " + e[1] + " — not stated yet."); });
  } else L.push("- Nothing open — every question is answered.");
  L.push("");

  /* 12 · do-not-build */
  L.push("## 12 · Do NOT build / do not invent");
  L.push("");
  var donts = (d.rejectedFeatures || []).slice();
  d.confirmed.filter(bpIsRejected).forEach(function(it){
    var name = bpText(it).replace(/^Rejected — do NOT include:\s*/i, "");
    if (name && donts.indexOf(name.toLowerCase()) === -1 &&
        donts.indexOf(name) === -1) donts.push(name);
  });
  (d.references || []).forEach(function(r){
    (r.tags || []).forEach(function(t){
      if (t === "not-layout")
        donts.push("the layout of reference “" + (r.name || r.url || r.kind) + "”");
      if (t === "not-colour")
        donts.push("the colours of reference “" + (r.name || r.url || r.kind) + "”");
    });
  });
  if (donts.length) donts.forEach(function(x){ L.push("- ✕ " + x); });
  else L.push("- Nothing explicitly rejected — still, build only what §11 confirms.");
  L.push("");
  L.push("**Do-not-invent rules (hard):**");
  L.push("- Build only from §11 Confirmed" +
    ((d.acceptedSuggestions || []).length ? " plus the accepted suggestions in §13" : "") +
    ". Unclear/missing items become visible [placeholders] plus the listed question — never a guessed fact.");
  L.push("- Never invent: business name, prices, offers, hours, address, phone, testimonials, ratings, team names, or history.");
  L.push("- Colours: only the hues named in §5 (+ tints/shades). No extra brand colours.");
  L.push("- Images: only client assets from §8; missing ones are labelled placeholder boxes ([LOGO], [PRODUCT IMAGE]) — no stock photos, no fake logos.");
  L.push("- References are inspiration for structure/style only — never copy their photos, brands, copy or offers.");
  L.push("");

  /* 13 · accepted suggestions (only when the user added ticked ones
     after client approval — they are build requirements, not facts) */
  var acceptedSug = d.acceptedSuggestions || [];
  if (acceptedSug.length){
    L.push("## 13 · Accepted suggestions — build these too");
    L.push("");
    L.push("Chosen in BriefReady after the client approved at clarity " +
      (d.clarity === null ? "70+" : d.clarity + "/100") +
      ". These strengthen the confirmed brief above; build them as part of the site, using only real client content (no invented offers, reviews or numbers).");
    L.push("");
    acceptedSug.forEach(function(sug, i){
      L.push((i + 1) + ". **" + sug.title + "** — " + sug.detail);
    });
    L.push("");
  }

  /* acceptance checklist (13, or 14 when suggestions were accepted) */
  L.push("## " + (acceptedSug.length ? "14" : "13") + " · Acceptance checklist");
  L.push("");
  check(false, "Every confirmed item in §11 is on the page, in the §3 order");
  check(false, "Nothing from §12 (do-not-build) appears anywhere");
  if (colours.length)
    check(false, "Only the named colours (" +
      colours.map(function(c){ return c.name; }).join(", ") +
      ") + their tints/shades; each one visibly used");
  check(false, "No placeholder left: logo, copy, photos, prices, contact all real");
  check(false, "All Must-ask questions answered; clarity ≥ " + d.buildGate +
    "/100 or client approval recorded");
  check(false, "Client has approved the design before final build");
  if (acceptedSug.length)
    check(false, "Every accepted suggestion in §13 is built in");
  check(false, "Checked at phone width: no sideways scroll, focus point first, tap targets work");
  L.push("");
  L.push("---");
  L.push("Generated by BriefReady from the client's own words · " + d.generatedAt +
         " · This file alone is enough to build from.");
  L.push("");

  /* 0 · master prompt, spliced to the top: copy-paste into any
     vibe-coding tool together with this file — or alone. It restates
     the whole spec so the tool needs nothing else. */
  var mp = [];
  mp.push("## 0 · Master prompt — copy-paste this into any vibe-coding tool");
  mp.push("");
  mp.push("Upload this whole file, or paste the block below. Either way, " +
          "this file alone is enough to build the site.");
  mp.push("");
  mp.push("```text");
  mp.push("Build a complete, responsive website from the spec below. Follow it exactly; where it says [placeholder] or to-confirm, show a labelled placeholder — never invent a fact.");
  mp.push("");
  mp.push("SITE: " + title + " — " +
    (d.siteType && d.siteType !== "to be confirmed" ? d.siteType + " site" : "[site type: ?]") +
    ". Purpose: " + (known.purpose || "[Purpose: ?]") +
    (audience ? ". Audience: " + bpText(audience).replace(/^Audience:\s*/i, "") : "") + ".");
  mp.push("PAGES: " + (pages.length
    ? pages.join(" · ") + " (nav in this order)"
    : "one page, anchor nav to each section") + ".");
  mp.push("SECTIONS IN ORDER: Header/nav → " + heroLine.replace(/\*\*/g, "") +
    (sections.length ? " → " + sections.map(function(x){ return x.name; }).join(" → ") : "") +
    " → Footer.");
  if (focus.length)
    mp.push("FOCUS: " + focus.map(function(f){ return f.label; }).join(" · ") +
            " — largest visual weight on the first screen.");
  mp.push("LAYOUT: max-width ~1200px; padding 20px mobile / 40px+ desktop; 12-col desktop, 4-col mobile; section spacing 64–96px desktop, 40–56px mobile; one idea per section.");
  mp.push("COLOURS: " + (colours.length
    ? colours.map(function(c){
        return c.name + (typeof used !== "undefined" && used && used[c.name]
          ? " (" + used[c.name] + ")" : ""); }).join("; ") +
      ". Only these hues plus their tints/shades; every named colour must visibly appear."
    : "none named yet — neutral placeholder tones only, palette to confirm; do not invent brand colours."));
  mp.push("TYPOGRAPHY: " + (typeByVariant[d.styleDirection] ||
    "neutral, to confirm") +
    " Scale: H1 40–64px, H2 28–36px, body 16–18px/1.5." +
    (fontWords.length ? " Client asked for: " + fontWords.join(", ") + "." : ""));
  mp.push("COMPONENTS: header/nav, hero + primary button, " +
    (sections.length ? sections.map(function(x){ return x.comp; }).join("; ")
                     : "section components to confirm") + ", footer.");
  mp.push("CONFIRMED FACTS (the only facts you may use): " +
    (conf.length ? conf.map(bpText).join("; ") : "none yet") + ".");
  if (acceptedSug.length)
    mp.push("ACCEPTED SUGGESTIONS (chosen after client approval — build these too, with real client content only): " +
      acceptedSug.map(function(sug){ return sug.title + " — " + sug.detail; }).join(" "));
  if (openQ.length)
    mp.push("TO CONFIRM (placeholder + ask, never guess): " +
      openQ.map(function(q){ return q.question; }).join(" "));
  mp.push("CONTENT: word the confirmed facts plainly. Missing data = visible placeholders like [PRICE: ?], [PHONE: ?], [HOURS: ?]. Never invent names, prices, offers, hours, address, testimonials or ratings.");
  mp.push("ASSETS: logo " + (logos.length ? "attached (" + logos.join(", ") + ") — use it in the header"
      : known.logo ? known.logo + " — get the file; until then a [LOGO] placeholder box"
      : isNoLogoAnswerValue((d.clientAnswers || {}).logo)
        ? "no logo yet (client answered) — labelled [LOGO] placeholder box, do not invent a logo"
        : "not provided — [LOGO] placeholder box") +
    "; product/hero images " + (products.length ? "attached (" + products.join(", ") + ")"
      : "not provided — labelled [PRODUCT IMAGE] placeholder boxes") +
    ". No stock photos, no fake brand marks.");
  mp.push("INTERACTIONS/ANIMATION: " + (motions.length
      ? motions.join("; ") + "."
      : "none requested — minimal motion only.") +
    " Transitions 200–300ms ease; scroll reveal fade + 12px rise once per section; honour prefers-reduced-motion; animation never blocks content.");
  mp.push("RESPONSIVE: mobile-first; single column under 768px; nav collapses to a menu button; tap targets ≥44px; grids 1–2 columns on mobile; menu/schedule/plan tables stack into cards; no horizontal scrolling; hero focus stays first and uncropped.");
  mp.push("DO NOT BUILD: " + (donts.length ? donts.join("; ") + "." :
    "anything not in the confirmed facts above."));
  mp.push("DO NOT INVENT: no facts beyond the confirmed list; unclear/missing = placeholder + question, not a guess; references (if any) are structure/style inspiration only — never copy photos, brands, copy or offers.");
  mp.push("ACCEPTANCE: every confirmed item present in section order; nothing from do-not-build; only named colours; no placeholder left unlabelled; phone-width check passes (no sideways scroll, focus first, tap targets work); semantic HTML, alt text and labels throughout.");
  mp.push("Output the complete working site.");
  mp.push("```");
  mp.push("");
  L.splice.apply(L, [masterAt, 0].concat(mp));
  return L.join("\n");
}
function downloadBlueprint(){
  if (!state.analyzed){
    toast("Debrief a brief first — the blueprint is built from the debrief.");
    return;
  }
  if (!exportUnlocked()){
    toast("Blueprint locked — clarity must reach " + BUILD_GATE +
          "/100 or the client must approve first. No clarity, no build.");
    return;
  }
  try{
    var d = handoffData();
    var blob = new Blob([handoffBlueprintMd(d)], {type:"text/markdown"});
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "DESIGN-BLUEPRINT.md";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
    toast(d.draft
      ? "DRAFT blueprint downloaded — clarity below " + BUILD_GATE + "/100. No clarity, no build."
      : "Blueprint downloaded — DESIGN-BLUEPRINT.md");
  }catch(err){
    toast("Blueprint couldn't be built in this browser — download the handoff pack instead.");
  }
}
var blueprintDlEl = $("blueprintDownloadBtn");
if (blueprintDlEl) blueprintDlEl.addEventListener("click", downloadBlueprint);
var blueprintPrevEl = $("blueprintPreviewBtn");
if (blueprintPrevEl) blueprintPrevEl.addEventListener("click", function(){
  var pre = $("blueprintPreview");
  if (!pre) return;
  if (pre.hidden){
    if (!state.analyzed){
      toast("Debrief a brief first — the blueprint is built from the debrief.");
      return;
    }
    if (!exportUnlocked()){
      toast("Blueprint locked — clarity must reach " + BUILD_GATE +
            "/100 or the client must approve first. No clarity, no build.");
      return;
    }
    pre.textContent = handoffBlueprintMd(handoffData());
    pre.hidden = false;
    blueprintPrevEl.textContent = "Hide blueprint";
    blueprintPrevEl.setAttribute("aria-expanded", "true");
  } else {
    pre.hidden = true;
    blueprintPrevEl.textContent = "Preview blueprint";
    blueprintPrevEl.setAttribute("aria-expanded", "false");
  }
});
/* design-tokens.css (v57): the palette/type/spacing decisions as ready
   CSS custom properties — named colours only, roles labelled suggested. */
function handoffDesignTokensCss(d){
  var colours = [];
  try{
    colours = parseColours(String(d.originalBrief || "").split(
      (d.known && d.known.title) || "\u0000").join(" ") +
      " " + ((d.clientAnswers || {})["style"] || ""));
  }catch(e){ colours = []; }
  var L = [];
  L.push("/* BriefReady design tokens" + (d.draft ? " — DRAFT" : "") +
         " · generated " + d.generatedAt + " */");
  L.push("/* Colours: ONLY the hues the client named (+ tints/shades).");
  L.push("   Roles are suggested — confirm exact shades with the client. */");
  L.push(":root {");
  if (colours.length){
    var byLight = colours.slice().sort(function(a, b){
      return bpLuminance(b.hex) - bpLuminance(a.hex); });
    var darkest = byLight[byLight.length - 1], lightest = byLight[0];
    var darkGround = d.styleDirection === "Dark" || bpLuminance(darkest.hex) < 0.12;
    var bg = darkGround ? darkest : lightest;
    var primary = colours.filter(function(c){ return c.name !== bg.name; })[0] || bg;
    var ink = colours.filter(function(c){
      return c.name !== bg.name && c.name !== primary.name; })[0] ||
      (darkGround ? lightest : darkest);
    L.push("  --color-bg: " + bg.hex + ";        /* " + bg.name + " — background / hero ground (suggested) */");
    L.push("  --color-primary: " + primary.hex + ";  /* " + primary.name + " — buttons, links, highlights (suggested) */");
    L.push("  --color-ink: " + ink.hex + ";       /* " + ink.name + " — text / footer ground (suggested) */");
    colours.forEach(function(c){
      L.push("  --color-" + c.name.replace(/\s+/g, "-") + ": " + c.hex +
             "; /* named by the client — must visibly appear */");
    });
  } else {
    L.push("  /* No colours named yet — palette to confirm. Do not invent brand colours. */");
    L.push("  --color-bg: #ffffff; /* placeholder */");
    L.push("  --color-primary: #111111; /* placeholder */");
    L.push("  --color-ink: #111111; /* placeholder */");
  }
  L.push("");
  L.push("  /* Type (suggested scale — direction: " +
         (d.styleDirection || "to confirm") + ") */");
  L.push("  --font-display: system-ui, sans-serif; /* swap for the confirmed display face */");
  L.push("  --font-body: system-ui, sans-serif;");
  L.push("  --text-h1: clamp(2.5rem, 6vw, 4rem);");
  L.push("  --text-h2: clamp(1.75rem, 3.5vw, 2.25rem);");
  L.push("  --text-body: 1.0625rem;");
  L.push("  --leading-body: 1.5;");
  L.push("");
  L.push("  /* Layout & spacing (suggested defaults) */");
  L.push("  --content-max: 1200px;");
  L.push("  --pad-x-mobile: 20px;");
  L.push("  --pad-x-desktop: 40px;");
  L.push("  --section-y-mobile: 48px;");
  L.push("  --section-y-desktop: 80px;");
  L.push("  --radius: 12px;");
  L.push("  --tap-min: 44px;");
  L.push("  --transition: 240ms ease;");
  L.push("}");
  L.push("");
  L.push("/* Section order (same as preview + DESIGN-BLUEPRINT.md §3): " +
         (d.sectionOrder || canonicalSectionOrder()).join(" → ") + " */");
  L.push("/* Architecture: " + (d.layoutArchitecture
    ? d.layoutArchitecture.name + " (" + d.layoutArchitecture.id + ")"
    : "to confirm") + " */");
  L.push("");
  return L.join("\n");
}
function buildHandoffFiles(){
  /* Rebuild the corrected prompt first so corrected-prompt.md always
     carries the current design point-outs (architecture can change on
     Redesign after the prompt was last printed). */
  if (state.analyzed) refreshCorrected();
  var d = handoffData();
  var corrected = $("corrected").value.trim()
    ? $("corrected").value : "";
  return {data:d, files:[
    {name:"DESIGN-BLUEPRINT.md", text:handoffBlueprintMd(d)},
    {name:"design-tokens.css", text:handoffDesignTokensCss(d)},
    {name:"brief.md", text:handoffBriefMd(d)},
    {name:"corrected-prompt.md",
     text:(corrected ? toMarkdown(corrected)
                     : "# Corrected prompt\n\nNot generated yet — debrief a brief in BriefReady first.\n")},
    {name:"preview.html", text:handoffPreviewHtml(d)},
    {name:"brief.json", text:JSON.stringify(d, null, 2) + "\n"},
    {name:"README.txt", text:handoffReadme(d)}
  ]};
}
/* Minimal store-only ZIP writer: local headers + central directory,
   CRC-32 per file, UTF-8 names. No compression, no library. */
var HANDOFF_CRC_TABLE = null;
function handoffCrc32(bytes){
  if (!HANDOFF_CRC_TABLE){
    HANDOFF_CRC_TABLE = [];
    for (var n = 0; n < 256; n++){
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      HANDOFF_CRC_TABLE[n] = c >>> 0;
    }
  }
  var crc = 0xFFFFFFFF;
  for (var i = 0; i < bytes.length; i++)
    crc = HANDOFF_CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function handoffUtf8(str){
  if (window.TextEncoder) return new TextEncoder().encode(str);
  var utf8 = unescape(encodeURIComponent(str));
  var bytes = new Uint8Array(utf8.length);
  for (var i = 0; i < utf8.length; i++) bytes[i] = utf8.charCodeAt(i);
  return bytes;
}
function handoffZip(files){
  var now = new Date();
  var dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) |
                ((Math.floor(now.getSeconds() / 2)) & 31);
  var dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 127) << 9) |
                (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
  var chunks = [], central = [], offset = 0;
  files.forEach(function(f){
    var name = handoffUtf8(f.name), data = handoffUtf8(f.text);
    var crc = handoffCrc32(data);
    var local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);   /* local file header */
    local.setUint16(4, 20, true);           /* version needed */
    local.setUint16(6, 0x0800, true);       /* UTF-8 filename flag */
    local.setUint16(8, 0, true);            /* store, no compression */
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), name, data);
    var cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);     /* central directory header */
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true);
    cen.setUint16(10, 0, true);
    cen.setUint16(12, dosTime, true);
    cen.setUint16(14, dosDate, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, data.length, true);
    cen.setUint32(24, data.length, true);
    cen.setUint16(28, name.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + data.length;
  });
  var centralSize = central.reduce(function(sum, c){ return sum + c.length; }, 0);
  var end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);       /* end of central directory */
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob(chunks.concat(central, [new Uint8Array(end.buffer)]),
                  {type:"application/zip"});
}
function downloadHandoffPack(){
  if (!state.analyzed){
    toast("Debrief a brief first — the handoff pack is built from the debrief.");
    return;
  }
  if (!exportUnlocked()){
    toast("Handoff pack locked — clarity must reach " + BUILD_GATE +
          "/100 or the client must approve first. No clarity, no build.");
    return;
  }
  try{
    if (!$("corrected").value.trim()) refreshCorrected();
    var pack = buildHandoffFiles();
    var blob = handoffZip(pack.files);
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "briefready-handoff.zip";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
    toast(pack.data.draft
      ? "DRAFT handoff pack downloaded — clarity below " + BUILD_GATE + "/100. No clarity, no build."
      : "Handoff pack downloaded — briefready-handoff.zip");
  }catch(err){
    toast("Handoff pack couldn't be built in this browser — copy the prompt instead.");
  }
}
var handoffBtnEl = $("handoffBtn");
if (handoffBtnEl) handoffBtnEl.addEventListener("click", downloadHandoffPack);
/* Small test hook: lets a harness build the pack from a simulated debrief
   and verify the ZIP without clicking through the AI flow. */
window.__BRIEFREADY_HANDOFF__ = {buildFiles:buildHandoffFiles, zip:handoffZip,
                                sync:syncHandoffBtn,
                                blueprint:function(){
                                  return handoffBlueprintMd(handoffData()); }};

/* ============ 6. References: image palette + link preview ============ */
var refs = [];
function suggestArchetypeFromPalette(colors){
  /* Warm saturated -> food/cafe; dark muted -> portfolio/agency; bright playful hues -> fitness */
  var hsl = colors.map(hexToHsl);
  var avgL = hsl.reduce(function(s,c){return s+c.l;},0)/hsl.length;
  var avgS = hsl.reduce(function(s,c){return s+c.s;},0)/hsl.length;
  var warm = hsl.filter(function(c){ return c.h < 60 || c.h > 330; }).length;
  if (avgL < 0.28) return "Portfolio (dark, moody palette)";
  if (warm >= 2 && avgS > 0.35) return "Coffee & Café / Restaurant (warm palette)";
  if (avgS > 0.55) return "Fitness (high-energy palette)";
  if (avgS < 0.2) return "Agency / SaaS Dashboard (muted, corporate palette)";
  return "E-commerce (balanced retail palette)";
}
function hexToHsl(hex){
  var r=parseInt(hex.slice(1,3),16)/255, g=parseInt(hex.slice(3,5),16)/255, b=parseInt(hex.slice(5,7),16)/255;
  var mx=Math.max(r,g,b), mn=Math.min(r,g,b), l=(mx+mn)/2, h=0, s=0;
  if (mx !== mn){
    var d = mx-mn; s = l > 0.5 ? d/(2-mx-mn) : d/(mx+mn);
    if (mx===r) h = ((g-b)/d + (g<b?6:0))*60; else if (mx===g) h = ((b-r)/d+2)*60; else h = ((r-g)/d+4)*60;
  }
  return {h:h, s:s, l:l};
}
function extractPalette(img){
  var canvas = document.createElement("canvas");
  var scale = Math.min(1, 120 / Math.max(img.naturalWidth, img.naturalHeight));
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  var ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  var data;
  try{ data = ctx.getImageData(0,0,canvas.width,canvas.height).data; }
  catch(e){ return []; }
  var buckets = {};
  for (var i = 0; i < data.length; i += 16){ /* sample every 4th pixel */
    if (data[i+3] < 200) continue;
    var r = Math.round(data[i]/32)*32, g = Math.round(data[i+1]/32)*32, b = Math.round(data[i+2]/32)*32;
    var key = r+","+g+","+b;
    buckets[key] = (buckets[key] || 0) + 1;
  }
  return Object.keys(buckets).sort(function(a,b){ return buckets[b]-buckets[a]; }).slice(0,3).map(function(k){
    return "#" + k.split(",").map(function(v){
      return Math.min(255, Number(v)).toString(16).padStart(2,"0");
    }).join("");
  });
}
function isImageFile(file){
  return !!file && (/^image\//.test(file.type || "") ||
    /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(file.name || ""));
}
var pendingRefImages = 0, refImageSeq = 0;
function referenceImageCount(){
  return refs.filter(function(r){ return r.kind === "image"; }).length;
}
function referenceLinkCount(){
  return refs.filter(function(r){ return r.kind === "link"; }).length;
}
function addImageRef(file){
  if (!isImageFile(file)){ toast("Only images can be added as reference files."); return false; }
  if (referenceImageCount() + pendingRefImages >= MAX_REFERENCE_IMAGES){
    toast("Reference screenshots are full (" + MAX_REFERENCE_IMAGES +
      " of " + MAX_REFERENCE_IMAGES + ") — remove one to add another.");
    return false;
  }
  pendingRefImages++;
  var seq = ++refImageSeq;
  var name = file.name || "Pasted image";
  var url = URL.createObjectURL(file);
  var img = new Image();
  /* Never loading="lazy" here: this Image is never inserted in the page,
     so a lazy load may never start and the drop silently does nothing. */
  img.onload = function(){
    pendingRefImages--;
    var colors = extractPalette(img);
    var prompt = promptTextForRefs();
    var autoApply = promptWantsRefStyle(prompt) || promptWantsRolling(prompt) ||
                    promptWantsBoldHeadline(prompt);
    refs.unshift({kind:"image", name:name, url:url, file:file, colors:colors, tags:[], note:"",
                  seq:seq, imageStyleApplied:autoApply,
                  suggestion: colors.length ? suggestArchetypeFromPalette(colors) : ""});
    renderRefs(); renderGhost(); refreshCorrected();
    toast((autoApply
      ? "Reference image style applied to the preview — palette: " + colors.join(", ") + "."
      : colors.length ? "Reference image added — palette: " + colors.join(", ") +
          ". Tag rolling text / bold headline or apply its style."
                        : "Reference image added (palette unavailable).") +
      " Reference screenshots " + referenceImageCount() + " of " +
      MAX_REFERENCE_IMAGES + " — all of them go to the AI on Debrief.");
  };
  img.onerror = function(){
    pendingRefImages--;
    URL.revokeObjectURL(url);
    toast("Could not read that image — try another file.");
  };
  img.src = url;
  return true;
}
/* ---- Reference-style import -------------------------------------------
   Screenshot + link + "fetch this style from the attached link": the
   frontend POSTs {url} to /api/reference and the backend visits the site
   server-side, returning a style profile (colours, fonts, headline
   scale/weight, layout hints, detected motion patterns). The preview
   recreates those as GENERIC patterns — rolling/marquee text, oversized
   bold headlines, reveal, sticky nav — inspired by the reference, never
   an exact copy and never its copy/images. Copy/don't-copy tags gate each
   aspect: "not this layout" / "not this colour" exclude those parts.
   No backend (e.g. this Space) means an honest error and no fake import. */
var PATTERN_LABELS = {
  "rolling-text":"rolling / marquee text", "bold-headline":"oversized bold headline",
  "reveal":"fade-up reveal", "sticky-nav":"sticky nav", "gradient":"gradient hero",
  "parallax":"parallax feel", "dark-hero":"dark hero", "centred":"centred hero"
};
function patternLabel(id){ return PATTERN_LABELS[id] || String(id).replace(/-/g, " "); }
function promptTextForRefs(){
  var box = $("brief");
  return state.briefText || effectiveBriefText() || (box ? box.value : "") || "";
}
function promptWantsRefStyle(text){
  var t = String(text || "").toLowerCase();
  return /(fetch|use|copy|take|apply|recreate|borrow|like|same|similar)[^.]{0,70}(style|design|animation|layout|look|headline|rolling|marquee)/.test(t) ||
    /(style|design|animation|layout|look)[^.]{0,50}(from|of|like)[^.]{0,40}(attached|reference|link|site|image|screenshot)/.test(t) ||
    (/(attached|reference) (link|site|image|screenshot)/.test(t) && /(style|design|animation|fetch|use|copy|rolling|bold)/.test(t));
}
function promptWantsRolling(text){
  return /rolling|marquee|scrolling text|moving text|ticker text/.test(String(text || "").toLowerCase());
}
function promptWantsBoldHeadline(text){
  return /bold (headline|heading|title|text)|oversized|huge (headline|heading|title|text)|big bold|extra[- ]bold/.test(String(text || "").toLowerCase());
}
function normHexColor(c){
  var s = String((c && (c.hex || c.value || c.color || c.colour)) || c || "").trim().toLowerCase();
  var m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (m){
    var h = m[1];
    if (h.length === 3) h = h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
    return "#" + h;
  }
  m = s.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/);
  if (m) return "#" + [m[1], m[2], m[3]].map(function(v){
    return Math.min(255, Number(v)).toString(16).padStart(2, "0");
  }).join("");
  return "";
}
function firstArray(){
  for (var i = 0; i < arguments.length; i++)
    if (Array.isArray(arguments[i]) && arguments[i].length) return arguments[i];
  return [];
}
function normalizePatternId(raw){
  var s = String((raw && (raw.id || raw.type || raw.name || raw.label)) || raw || "")
    .toLowerCase().replace(/[\s_]+/g, "-");
  if (/marquee|rolling|scrolling-text|ticker|moving-text/.test(s)) return "rolling-text";
  if (/bold-headline|oversized|huge-(type|headline|heading)|display-type|big-headline|extra-bold/.test(s)) return "bold-headline";
  if (/fade|reveal|scroll-animation|entrance/.test(s)) return "reveal";
  if (/sticky|fixed-nav|fixed-header/.test(s)) return "sticky-nav";
  if (/gradient/.test(s)) return "gradient";
  if (/parallax/.test(s)) return "parallax";
  if (/dark-hero|dark-section/.test(s)) return "dark-hero";
  if (/centred|centered|center-hero/.test(s)) return "centred";
  return /^[a-z][a-z0-9-]{1,40}$/.test(s) ? s : "";
}
/* Font-name cleanup (v57): fetched profiles leak nonsense names
   (icon fonts, CSS vars, lowercase slugs like "new-york", unknown
   single lowercase words like "quakiez"). Keep real, recognisable
   family names only, title-cased, weight/style suffixes stripped. */
var KNOWN_FONT_WORDS = ("lato roboto inter poppins montserrat raleway nunito rubik karla " +
  "archivo manrope outfit sora jost lexend mulish hind mukta barlow cabin heebo " +
  "quicksand comfortaa baloo fredoka caveat pacifico satisfy cookie playfair " +
  "merriweather lora garamond georgia times arial helvetica verdana tahoma " +
  "oswald bebas anton impact exo ubuntu oxygen dosis titillium fira noto " +
  "source open pt ibm space plus jakarta grotesk plex mono serif sans").split(" ");
function cleanFontName(raw){
  var name = String(raw || "").split(",")[0].replace(/['"]/g, "").trim();
  name = name.replace(/\s+(thin|extralight|light|regular|medium|semibold|semi-bold|bold|extrabold|extra-bold|black|italic|oblique|variable|vf)\b.*$/i, "").trim();
  if (!name || name.length < 3 || name.length > 40) return "";
  if (/var\(|--|fontawesome|font awesome|material|glyph|icon|icomoon|entypo|dashicons|genericons/i.test(name)) return "";
  if (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(name)) return ""; /* lowercase slug */
  if (/^[a-z]+$/.test(name) && KNOWN_FONT_WORDS.indexOf(name) === -1) return "";
  if (!/^[A-Za-z][A-Za-z0-9 ]*$/.test(name)) return "";
  return name.replace(/\b[a-z]/g, function(c){ return c.toUpperCase(); });
}
function cleanFontNames(list){
  var out = [];
  (list || []).forEach(function(f){
    var n = cleanFontName((f && (f.family || f.name || f.font)) || f);
    if (n && out.indexOf(n) === -1) out.push(n);
  });
  return out.slice(0, 4);
}
function normalizeRefProfile(data){
  var p = (data && (data.profile || data.styleProfile || data.reference || data.result)) || data || {};
  if (p && typeof p.style === "object" && p.style) p = Object.assign({}, p, p.style);
  var theme = (p.theme && typeof p.theme === "object") ? p.theme : {};
  var design = (p.design && typeof p.design === "object") ? p.design : {};
  var typo = (p.typography && typeof p.typography === "object") ? p.typography : {};
  var head = (p.headline && typeof p.headline === "object") ? p.headline
    : (typo.headline && typeof typo.headline === "object") ? typo.headline : {};

  var colors = [];
  firstArray(p.colors, p.colours, p.palette, p.colorPalette, theme.colors, design.colors)
    .forEach(function(c){ var hx = normHexColor(c); if (hx && colors.indexOf(hx) === -1) colors.push(hx); });
  [p.themeColor, p.primaryColor, p.accentColor, p.backgroundColor, theme.primary, theme.accent, theme.background]
    .forEach(function(c){ var hx = normHexColor(c); if (hx && colors.indexOf(hx) === -1) colors.push(hx); });
  colors = colors.slice(0, 6);

  var fonts = cleanFontNames(firstArray(p.fonts, p.fontFamilies, typo.fonts, design.fonts));
  var headlineFont = cleanFontName(p.headlineFont || head.fontFamily || head.font || typo.headlineFont || "");
  var bodyFont = cleanFontName(p.bodyFont || typo.bodyFont || typo.fontFamily || p.fontFamily || "");
  [headlineFont, bodyFont].forEach(function(f){ if (f && fonts.indexOf(f) === -1) fonts.push(f); });
  fonts = fonts.slice(0, 4);

  var scaleRaw = Number(p.headlineScale != null ? p.headlineScale
    : head.scale != null ? head.scale : head.sizeRatio);
  if (!scaleRaw || isNaN(scaleRaw)){
    var px = Number(head.fontSizePx || head.sizePx || head.fontSize || p.headlineSizePx);
    if (px > 10) scaleRaw = px / 48;
  }
  var headlineScale = scaleRaw && !isNaN(scaleRaw)
    ? Math.round(Math.max(0.8, Math.min(1.8, scaleRaw)) * 100) / 100 : 0;
  var weightRaw = String(p.headlineWeight != null ? p.headlineWeight : (head.weight != null ? head.weight : "")).toLowerCase();
  var headlineWeight = /black|extra-?bold|heavy/.test(weightRaw) ? 900
    : /bold/.test(weightRaw) ? 800
    : /semi-?bold|demi/.test(weightRaw) ? 600
    : /medium/.test(weightRaw) ? 500
    : Number(weightRaw) ? Math.max(300, Math.min(900, Number(weightRaw))) : 0;

  var layoutHints = [];
  var layoutRaw = p.layout != null ? p.layout : (p.layoutHints != null ? p.layoutHints : design.layout);
  (Array.isArray(layoutRaw) ? layoutRaw
    : layoutRaw && typeof layoutRaw === "object"
      ? [layoutRaw.type, layoutRaw.hero, layoutRaw.alignment, layoutRaw.density].concat(layoutRaw.hints || [])
      : layoutRaw ? [layoutRaw] : [])
    .forEach(function(h){
      var s = String(h || "").trim();
      if (s && layoutHints.indexOf(s) === -1) layoutHints.push(s);
    });
  layoutHints = layoutHints.slice(0, 6);

  var patterns = [];
  firstArray(p.patterns, p.detectedPatterns, p.motionPatterns, p.motion, p.animations, p.features)
    .forEach(function(x){ var id = normalizePatternId(x); if (id && patterns.indexOf(id) === -1) patterns.push(id); });
  if (headlineScale >= 1.3 || headlineWeight >= 800){
    if (patterns.indexOf("bold-headline") === -1) patterns.push("bold-headline");
  }

  var og = String(p.ogImage || p.og_image || p.image || p.thumbnail || p.previewImage || "").trim();
  return {
    title: String(p.title || p.name || "").trim(),
    description: String(p.description || p.desc || "").trim(),
    ogImage: /^https?:\/\//i.test(og) ? og : "",
    colors: colors, fonts: fonts, headlineFont: headlineFont, bodyFont: bodyFont,
    headlineScale: headlineScale, headlineWeight: headlineWeight,
    headlineSpacing: String(head.letterSpacing || p.headlineSpacing || "").trim(),
    headlineTransform: String(head.textTransform || p.headlineTransform || "").trim().toLowerCase(),
    layoutHints: layoutHints, patterns: patterns,
    /* Where the profile really came from: "live" fetch, Wayback
       "archive" snapshot (site blocks servers), or "brand" colours
       only from the logo — the card labels each honestly. */
    source: String(p.source || data.source || "live"),
    archivedAt: String(p.archivedAt || "")
  };
}
function genericFontStack(name){
  var n = String(name || "").toLowerCase();
  if (/mono|code|jetbrains|plex mono|space mono|courier/.test(n))
    return '"IBM Plex Mono",ui-monospace,SFMono-Regular,monospace';
  if (/playfair|georgia|times|garamond|merriweather|lora|newsreader|fraunces|serif|libre|crimson|source serif|noto serif|pt serif/.test(n))
    return '"Newsreader",Georgia,"Times New Roman",serif';
  if (/bebas|oswald|anton|archivo black|impact|condensed|display|poster/.test(n))
    return '"Archivo","Arial Narrow",system-ui,sans-serif';
  if (/quicksand|nunito|comfortaa|rounded|baloo/.test(n))
    return 'ui-rounded,"Archivo",system-ui,sans-serif';
  return '"Archivo",system-ui,-apple-system,sans-serif';
}
function genericFontLabel(name){
  var stack = genericFontStack(name);
  return stack.indexOf("Newsreader") !== -1 ? "generic serif"
    : stack.indexOf("Plex Mono") !== -1 ? "generic mono"
    : stack.indexOf("ui-rounded") !== -1 ? "generic rounded sans"
    : "generic sans";
}
/* Which aspects of a reference may enter the preview, per prompt + tags. */
function refAspects(r){
  var tags = r.tags || [];
  var prompt = promptTextForRefs();
  var all = !!r.fetchIntentAll || tags.indexOf("style") !== -1 ||
    promptWantsRefStyle(prompt) || promptWantsRefStyle(r.note || "") ||
    (r.kind === "image" && !!r.imageStyleApplied);
  var colour = tags.indexOf("not-colour") === -1 && (all || tags.indexOf("colour-only") !== -1);
  var layout = tags.indexOf("not-layout") === -1 && (all || tags.indexOf("layout") !== -1);
  var motion = all || tags.indexOf("animation") !== -1 || tags.indexOf("rolling-text") !== -1;
  var headline = all || tags.indexOf("bold-headline") !== -1 || tags.indexOf("layout") !== -1;
  var type = all || tags.indexOf("layout") !== -1 || tags.indexOf("bold-headline") !== -1;
  return {all:all, colour:colour, layout:layout, motion:motion, headline:headline, type:type,
          any:colour || layout || motion || headline || type};
}
function effectiveRefStyle(){
  if (typeof refs === "undefined" || !refs.length) return null;
  var prompt = promptTextForRefs();
  var out = {colors:[], fonts:[], patterns:[], classes:[], layoutHints:[],
             headlineWeight:0, headlineScale:0, sources:0, styleVars:""};
  var headFont = "", bodyFont = "", spacing = "", transform = "";
  refs.forEach(function(r){
    var prof = (r.profile && r.styleApplied) ? r.profile : null;
    var imgApplied = r.kind === "image" && !!r.imageStyleApplied;
    if (!prof && !imgApplied) return;
    var a = refAspects(r);
    if (!a.any) return;
    out.sources++;
    if (a.colour && !out.colors.length){
      var cols = prof ? prof.colors : (r.colors || []);
      if (cols.length) out.colors = cols.slice(0, 6);
    }
    if (prof && a.type){
      cleanFontNames(prof.fonts).forEach(function(f){ if (out.fonts.indexOf(f) === -1) out.fonts.push(f); });
      if (!headFont && prof.headlineFont) headFont = prof.headlineFont;
      if (!bodyFont && prof.bodyFont) bodyFont = prof.bodyFont;
      if (!headFont && prof.fonts[0]) headFont = prof.fonts[0];
      if (!bodyFont && prof.fonts[1]) bodyFont = prof.fonts[1];
    }
    var pats = prof ? prof.patterns.slice() : [];
    var tags = r.tags || [];
    if (tags.indexOf("rolling-text") !== -1 || (imgApplied && promptWantsRolling(prompt)) ||
        (a.all && promptWantsRolling(prompt)))
      if (pats.indexOf("rolling-text") === -1) pats.push("rolling-text");
    if (tags.indexOf("bold-headline") !== -1 || (imgApplied && promptWantsBoldHeadline(prompt)) ||
        (a.all && promptWantsBoldHeadline(prompt)))
      if (pats.indexOf("bold-headline") === -1) pats.push("bold-headline");
    pats.forEach(function(p){
      if (p === "rolling-text" && !a.motion) return;
      if (p === "bold-headline" && !a.headline) return;
      if ((p === "reveal" || p === "parallax") && !a.motion) return;
      if ((p === "sticky-nav" || p === "gradient" || p === "dark-hero" || p === "centred") && !a.layout) return;
      if (out.patterns.indexOf(p) === -1) out.patterns.push(p);
    });
    if (prof && a.headline){
      out.headlineWeight = Math.max(out.headlineWeight, prof.headlineWeight || 0);
      out.headlineScale = Math.max(out.headlineScale, prof.headlineScale || 0);
      if (!spacing && prof.headlineSpacing) spacing = prof.headlineSpacing;
      if (!transform && prof.headlineTransform) transform = prof.headlineTransform;
    }
    if (a.headline && out.patterns.indexOf("bold-headline") !== -1){
      out.headlineWeight = Math.max(out.headlineWeight, 800);
      out.headlineScale = Math.max(out.headlineScale, 1.35);
    }
    if (prof && a.layout){
      prof.layoutHints.forEach(function(h){
        if (out.layoutHints.indexOf(h) === -1) out.layoutHints.push(h);
        var s = h.toLowerCase();
        function addClass(c){ if (out.classes.indexOf(c) === -1) out.classes.push(c); }
        if (/cent|center/.test(s)) addClass("ref-centred");
        if (/visual-first|image-first|media-left|split.*visual/.test(s)) addClass("ref-visual-first");
        if (/full-bleed|full-width|full hero|immersive/.test(s)) addClass("ref-full-hero");
        if (/airy|spacious|minimal|whitespace/.test(s)) addClass("ref-airy");
        if (/dense|compact/.test(s)) addClass("ref-dense");
        if (/dark/.test(s)) addClass("ref-dark-hero");
        if (/sticky|fixed/.test(s)) addClass("ref-sticky");
        if (/gradient/.test(s)) addClass("ref-gradient");
      });
    }
  });
  if (!out.sources) return null;
  function addCls(c){ if (out.classes.indexOf(c) === -1) out.classes.push(c); }
  if (out.patterns.indexOf("bold-headline") !== -1) addCls("ref-bold-headline");
  else if (out.headlineScale >= 1.15) addCls("ref-headline-scale");
  if (out.patterns.indexOf("reveal") !== -1 || out.patterns.indexOf("parallax") !== -1) addCls("ref-reveal");
  if (out.patterns.indexOf("sticky-nav") !== -1) addCls("ref-sticky");
  if (out.patterns.indexOf("gradient") !== -1) addCls("ref-gradient");
  if (out.patterns.indexOf("dark-hero") !== -1) addCls("ref-dark-hero");
  if (out.patterns.indexOf("centred") !== -1) addCls("ref-centred");
  var vars = [];
  if (headFont) vars.push("--pv-font-head:" + genericFontStack(headFont));
  if (bodyFont) vars.push("--pv-font-body:" + genericFontStack(bodyFont));
  else if (headFont) vars.push("--pv-font-body:" + genericFontStack(headFont));
  if (out.headlineWeight) vars.push("--pv-head-weight:" + out.headlineWeight);
  if (/^-?\.?\d+(\.\d+)?(em|px)$/.test(spacing)) vars.push("--pv-head-spacing:" + spacing);
  if (/^(uppercase|lowercase|capitalize|none)$/.test(transform))
    vars.push("--pv-head-transform:" + transform);
  if (out.headlineScale >= 1.15 && out.patterns.indexOf("bold-headline") === -1){
    var sc = out.headlineScale;
    vars.push("--pv-head-size:clamp(" + (1.9 * sc).toFixed(2) + "rem," +
      Math.min(7.5, 4.6 * sc).toFixed(2) + "vw," + Math.min(4.8, 3.1 * sc).toFixed(2) + "rem)");
  }
  out.styleVars = vars.join(";");
  if (!out.colors.length && !out.fonts.length && !out.patterns.length &&
      !out.classes.length && !out.headlineWeight) return null;
  return out;
}
function fetchRefStyle(r, intentAll){
  if (!r || r.kind !== "link") return;
  if (intentAll) r.fetchIntentAll = true;
  r.styleStatus = "fetching"; r.styleError = "";
  var seq = (r.fetchSeq = (r.fetchSeq || 0) + 1);
  renderRefs();
  var ctrl = ("AbortController" in window) ? new AbortController() : null;
  /* 45s: a blocked site now walks direct → www-twin → archive → brand
     colours server-side before answering; don't cut that chain off. */
  var timer = ctrl ? setTimeout(function(){ ctrl.abort(); }, 45000) : null;
  fetch("/api/reference", {
    method:"POST", cache:"no-store",
    headers:{"Content-Type":"application/json", "Accept":"application/json"},
    body:JSON.stringify({url:r.url}),
    signal: ctrl ? ctrl.signal : undefined
  }).then(function(res){
    return res.text().then(function(body){
      if (timer) clearTimeout(timer);
      var data = null;
      try{ data = JSON.parse(body); }catch(e){}
      if (!res.ok || !data || typeof data !== "object" || data.error || data.ok === false){
        var serverMsg = data && data.error ? String(data.error) : "";
        var err = new Error(serverMsg || ("style lookup failed (" + res.status + ")"));
        err.serverMsg = serverMsg; err.status = res.status;
        err.code = data && data.code ? String(data.code) : "";
        err.detail = data && data.detail ? String(data.detail) : "";
        throw err;
      }
      return data;
    });
  }).then(function(data){
    if (seq !== r.fetchSeq || refs.indexOf(r) === -1) return;
    var profile = normalizeRefProfile(data);
    if (!profile.colors.length && !profile.fonts.length && !profile.patterns.length &&
        !profile.layoutHints.length && !profile.headlineWeight && !profile.headlineScale &&
        !profile.title && !profile.ogImage)
      throw new Error("no style could be read from that site");
    r.profile = profile;
    r.styleStatus = "imported"; r.styleApplied = true; r.styleError = "";
    if (profile.title) r.title = profile.title;
    if (profile.description) r.desc = profile.description;
    state.approved = false;
    renderRefs(); renderGhost(); renderPreview(false); updateScore(); refreshCorrected();
    toast(profile.source === "brand"
      ? "Brand colours imported from that site’s logo — it blocks full " +
        "style fetches. Add a screenshot for its layout/type."
      : profile.source === "archive"
        ? "Reference style imported from an archived snapshot" +
          (profile.archivedAt ? " (" + profile.archivedAt + ")" : "") +
          " — that site blocks direct server fetches."
        : "Reference style imported — AI recreates it generically in the preview design" +
          (profile.patterns.length ? ": " + profile.patterns.map(patternLabel).join(", ") : "") + ".");
  }).catch(function(err){
    if (timer) clearTimeout(timer);
    if (seq !== r.fetchSeq || refs.indexOf(r) === -1) return;
    r.styleStatus = "error";
    r.styleErrorCode = (err && err.code) || "";
    /* Specific reason, not "could not fetch": a WAF-blocked site (e.g.
       starbucks.in, HTTP 403 to every server) will never heal on retry,
       so say that and point at the screenshot route that always works. */
    r.styleError = (err && err.code === "blocked")
      ? (err.serverMsg || "That site blocked the server fetch") + ". " +
        (err.detail || "Add a screenshot of the site instead — its colours/style get read from that.")
      : (err && err.serverMsg)
        ? err.serverMsg + (err.detail ? ". " + err.detail : "")
        : (err && err.name === "AbortError")
          ? "Fetching that site’s style took too long — no style was imported. Try again, or add a screenshot instead."
          : "That site’s style couldn’t be fetched" +
            (err && err.message ? " (" + err.message + ")" : "") +
            ". No style was imported and nothing was faked — try again, or attach a screenshot instead.";
    if (r.profile) r.styleError += " Your previously imported style is still applied.";
    renderRefs();
    errorToast("Reference style not imported — " + r.styleError);
  });
}
/* Prompt says fetch/use the reference style: visit every link reference
   server-side and apply every reference image's style. */
function maybeFetchRefStylesForPrompt(text){
  if (!promptWantsRefStyle(text) && !promptWantsRolling(text) && !promptWantsBoldHeadline(text)) return;
  var changed = false;
  refs.forEach(function(r){
    if (r.kind === "link" && !r.profile && r.styleStatus !== "fetching"){
      fetchRefStyle(r, true); changed = true;
    } else if (r.kind === "image" && !r.imageStyleApplied){
      r.imageStyleApplied = true; changed = true;
    }
  });
  if (changed){ renderRefs(); renderGhost(); refreshCorrected(); }
}
function validLinkUrl(rawUrl){
  var url = String(rawUrl || "").trim().replace(/[),.;]+$/, "");
  if (!url) return "";
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  try{
    var parsed = new URL(url);
    return (parsed.hostname && parsed.hostname.indexOf(".") !== -1) ? url : "";
  }catch(e){ return ""; }
}
function syncLinkBtn(){
  var input = $("linkInput"), btn = $("addLinkBtn"), msg = $("linkMsg");
  if (!input || !btn) return;
  if (referenceLinkCount() >= MAX_REFERENCE_LINKS){
    btn.disabled = true;
    if (msg){ msg.className = "link-msg";
      msg.textContent = "Links full · " + MAX_REFERENCE_LINKS + " of " +
        MAX_REFERENCE_LINKS + " — remove one to add another."; }
    return;
  }
  var raw = input.value.trim();
  if (!raw){
    btn.disabled = true;
    if (msg){ msg.className = "link-msg"; msg.textContent = ""; }
  } else if (!validLinkUrl(raw)){
    btn.disabled = true;
    if (msg){ msg.className = "link-msg err";
      msg.textContent = "Not a web link yet."; }
  } else {
    btn.disabled = false;
    if (msg){ msg.className = "link-msg"; msg.textContent = "Ready to add."; }
  }
}
function addLinkRef(rawUrl){
  var url = String(rawUrl || "").trim().replace(/[),.;]+$/, "");
  if (!url) return false;
  if (referenceLinkCount() >= MAX_REFERENCE_LINKS){
    toast("Reference site links are full (" + MAX_REFERENCE_LINKS +
      " of " + MAX_REFERENCE_LINKS + ") — remove one to add another.");
    return false;
  }
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  var parsed;
  try{ parsed = new URL(url); }catch(e){
    toast("That doesn’t look like a web link — check it and try again."); syncLinkBtn(); return false;
  }
  if (!parsed.hostname || parsed.hostname.indexOf(".") === -1){
    toast("That doesn’t look like a web link — check it and try again."); syncLinkBtn(); return false;
  }
  var slugTitle = decodeURIComponent(parsed.pathname.replace(/[\/\-_]+/g," ").trim()) || parsed.hostname;
  var ref = {kind:"link", url:url, host:parsed.hostname, tags:[], note:"",
             title: slugTitle.replace(/\b\w/g, function(c){return c.toUpperCase();}),
             desc:"",
             profile:null, styleStatus:"", styleError:"", styleApplied:false, fetchIntentAll:false};
  refs.unshift(ref); renderRefs();
  /* The prompt already asks for this style: visit the site now. Otherwise
     wait for a tag / note / the Fetch button — no silent fetching. */
  var prompt = promptTextForRefs();
  if (promptWantsRefStyle(prompt) || promptWantsRolling(prompt) || promptWantsBoldHeadline(prompt))
    fetchRefStyle(ref, true);
  return true;
}
var REF_TAGS = [
  {id:"style", label:"✓ fetch this style", dont:false},
  {id:"animation", label:"✓ this animation", dont:false},
  {id:"rolling-text", label:"✓ rolling text", dont:false},
  {id:"bold-headline", label:"✓ bold headline", dont:false},
  {id:"colour-only", label:"✓ only this colour", dont:false},
  {id:"layout", label:"✓ this layout", dont:false},
  {id:"not-layout", label:"✕ not this layout", dont:true},
  {id:"not-colour", label:"✕ not this colour", dont:true}
];
var REF_TAG_LABELS = {
  "style":"fetch & recreate: this style", "animation":"copy: this animation",
  "rolling-text":"copy: rolling / marquee text", "bold-headline":"copy: oversized bold headline",
  "colour-only":"copy: only this colour",
  "layout":"copy: this layout", "not-layout":"don't copy: not this layout",
  "not-colour":"don't copy: not this colour"
};
function refTagsHTML(r, i){
  r.tags = r.tags || [];
  return '<div class="ref-tags" role="group" aria-label="What to copy from this reference — inspiration only">' +
    REF_TAGS.map(function(t){
      var on = r.tags.indexOf(t.id) !== -1;
      return '<button type="button" class="ref-tag' + (t.dont ? " dont" : "") + '" data-ref-tag="' + t.id +
        '" data-ref-idx="' + i + '" aria-pressed="' + on + '">' + t.label + '</button>';
    }).join("") + '</div>' +
    '<input type="text" class="ref-note" data-ref-note="' + i + '" value="' + esc(r.note || "") +
    '" placeholder="Optional note (empty is fine)…" aria-label="Custom note for this reference">';
}
function refStyleCardHTML(r, i){
  if (r.kind === "image"){
    var prompt = promptTextForRefs(), tags = r.tags || [];
    var pats = [];
    if (tags.indexOf("rolling-text") !== -1 || promptWantsRolling(prompt)) pats.push("rolling-text");
    if (tags.indexOf("bold-headline") !== -1 || promptWantsBoldHeadline(prompt)) pats.push("bold-headline");
    return '<div class="ref-style">' +
      (r.imageStyleApplied
        ? '<p class="ref-style-status ok"><b>Style applied ✓</b>' +
          (pats.length ? " · " + pats.map(patternLabel).join(" + ") : "") + '</p>'
        : '<p class="ref-style-status">Style not applied.</p>') +
      (pats.length ? '<div class="pattern-chips">' + pats.map(function(p){
          return '<span class="pattern-chip on">' + esc(patternLabel(p)) + '</span>';
        }).join("") + '</div>' : '') +
      '<div class="row" style="margin-top:8px">' +
      '<button type="button" data-apply-image="' + i + '">' +
        (r.imageStyleApplied ? "Remove style" : "Apply style") + '</button>' +
      '<button type="button" data-use="' + i + '">Use palette</button>' +
      '<button type="button" data-del="' + i + '">Remove</button></div></div>';
  }
  var p = r.profile;
  var status = "";
  if (r.styleStatus === "fetching"){
    status = '<p class="ref-style-status fetching" aria-live="polite"><b>Fetching style…</b></p>';
  } else if (r.styleStatus === "error"){
    status = '<p class="ref-style-status err" aria-live="polite"><b>Style not imported.</b> ' +
      esc(r.styleError || "That style couldn’t be fetched.") + '</p>';
  } else if (p){
    status = '<p class="ref-style-status ok"><b>' +
      (p.source === "brand" ? "Brand colours imported ✓"
        : p.source === "archive" ? "Style imported ✓ · archived snapshot" +
            (p.archivedAt ? " " + esc(p.archivedAt) : "")
        : "Style imported ✓") + '</b>' +
      (p.source === "brand"
        ? ' · that site blocks full style fetches — brand colours only, may be out of date; add a screenshot for layout/type'
        : p.source === "archive"
          ? ' · that site blocks direct server fetches — archived colours may be out of date'
          : '') +
      (r.styleApplied ? '' : ' · removed') + '</p>';
  } else {
    status = '<p class="ref-style-status">Style not fetched.</p>';
  }
  var facts = "";
  if (p){
    if (p.colors.length)
      facts += '<div class="swatches">' + p.colors.map(function(c){
        return '<span class="swatch"><i style="background:' + esc(c) + '"></i>' + esc(c) + '</span>';
      }).join("") + '</div>';
    var lines = [];
    if (cleanFontNames(p.fonts).length)
      lines.push("<b>Type:</b> " + cleanFontNames(p.fonts).map(function(f){
        return esc(f) + " → " + genericFontLabel(f);
      }).join(" · "));
    if (p.headlineWeight || p.headlineScale)
      lines.push("<b>Headline:</b>" + (p.headlineWeight ? " weight " + p.headlineWeight : "") +
        (p.headlineScale ? " · scale ×" + p.headlineScale : "") +
        (p.headlineTransform ? " · " + esc(p.headlineTransform) : ""));
    if (p.layoutHints.length)
      lines.push("<b>Layout:</b> " + esc(p.layoutHints.join(", ")) +
        ((r.tags || []).indexOf("not-layout") !== -1 ? " (excluded by your ✕ tag)" : ""));
    if ((r.tags || []).indexOf("not-colour") !== -1 && p.colors.length)
      lines.push("<b>Colours excluded</b> by your ✕ not-this-colour tag.");
    if (lines.length) facts += '<p class="ref-facts">' + lines.join("<br>") + '</p>';
    if (p.patterns.length)
      facts += '<div class="pattern-chips" aria-label="Detected patterns">' + p.patterns.map(function(id){
        return '<span class="pattern-chip on">' + esc(patternLabel(id)) + '</span>';
      }).join("") + '</div>';
  }
  var buttons = '<div class="row" style="margin-top:8px">' +
    '<button type="button" data-fetch-style="' + i + '"' +
      (r.styleStatus === "fetching" ? " disabled" : "") + '>' +
      (r.styleStatus === "fetching" ? "Fetching style…"
        : r.styleStatus === "error" ? "Retry fetch"
        : p ? "Re-fetch style" : "Fetch style →") + '</button>' +
    (p ? '<button type="button" data-toggle-style="' + i + '">' +
        (r.styleApplied ? "Remove style" : "Apply style") + '</button>' : '') +
    (r.styleStatus === "error" || (p && p.source === "brand")
      ? '<button type="button" data-add-screenshot="' + i + '">Add screenshot instead</button>' : '') +
    '<button type="button" data-del="' + i + '">Remove</button></div>';
  return '<div class="ref-style">' + status + facts + buttons + '</div>';
}
function renderRefs(){
  /* Reference changes never re-call the preview API on their own; they
     mark the current design stale until Redesign is pressed. (During a
     debrief the automatic preview call clears this when it starts.) */
  if (state.analyzed && state.preview &&
      (state.preview.status === "ready" || state.preview.status === "loading"))
    state.previewStale = true;
  if (typeof syncLinkBtn === "function") syncLinkBtn();
  var refCountEl = $("refCount");
  if (refCountEl) refCountEl.textContent =
    "screenshots " + referenceImageCount() + " of " + MAX_REFERENCE_IMAGES +
    " · links " + referenceLinkCount() + " of " + MAX_REFERENCE_LINKS;
  var imageOrder = refs.filter(function(r){ return r.kind === "image"; })
    .slice().sort(function(a, b){ return (a.seq || 0) - (b.seq || 0); });
  $("refList").innerHTML = refs.map(function(r, i){
    if (r.kind === "image"){
      return '<li><img src="' + r.url + '" alt="Reference image ' + esc(r.name) + '" loading="lazy">' +
        '<div><b>' + esc(r.name) + '</b> <span class="sub">· screenshot ' +
        (imageOrder.indexOf(r) + 1) + " of " + MAX_REFERENCE_IMAGES + '</span>' +
        (r.colors.length ? '<div class="swatches">' + r.colors.map(function(c){
            return '<span class="swatch"><i style="background:' + c + '"></i>' + c + '</span>';
          }).join("") + '</div>' : '') +

        refTagsHTML(r, i) + refStyleCardHTML(r, i) + '</div></li>';
    }
    var og = r.profile && r.profile.ogImage
      ? '<img class="ref-og" src="' + esc(r.profile.ogImage) + '" alt="Preview image from ' +
        esc(r.host) + '" loading="lazy" referrerpolicy="no-referrer">'
      : '';
    return '<li>' + og + '<div style="flex:1"><b>' + esc(r.title) + '</b> ' +
      '<span class="sub">·</span> <a href="' + esc(r.url) +
      '" target="_blank" rel="noopener noreferrer">' + esc(r.host) + '</a>' +
      refTagsHTML(r, i) + refStyleCardHTML(r, i) + '</div></li>';
  }).join("") || '<li class="empty">No references yet.</li>';
  Array.prototype.forEach.call(document.querySelectorAll("[data-del]"), function(b){
    b.addEventListener("click", function(){
      var removed = refs.splice(Number(b.dataset.del),1)[0];
      if (removed && removed.kind === "image" && removed.url)
        URL.revokeObjectURL(removed.url);
      state.approved = false;
      renderRefs(); renderGhost(); renderPreview(false); updateScore(); refreshCorrected();
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-use]"), function(b){
    b.addEventListener("click", function(){
      previewPalette = refs[Number(b.dataset.use)].colors;
      renderGhost();
      renderPreview(true);
      toast("Preview now uses the extracted palette.");
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-fetch-style]"), function(b){
    b.addEventListener("click", function(){
      fetchRefStyle(refs[Number(b.dataset.fetchStyle)], true);
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-add-screenshot]"), function(b){
    b.addEventListener("click", function(){
      var dzEl = $("dropZone");
      if (dzEl) dzEl.scrollIntoView({behavior:"smooth", block:"center"});
      toast("Drop or choose a screenshot of that site — its colours/style get read from it, tags still apply.");
      var fi = $("fileInput");
      if (fi) fi.click();
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-toggle-style]"), function(b){
    b.addEventListener("click", function(){
      var r = refs[Number(b.dataset.toggleStyle)];
      r.styleApplied = !r.styleApplied;
      state.approved = false;
      renderRefs(); renderGhost(); renderPreview(false); updateScore(); refreshCorrected();
      toast(r.styleApplied ? "Reference style applied to the preview (generic recreation)."
                           : "Reference style removed from the preview.");
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-apply-image]"), function(b){
    b.addEventListener("click", function(){
      var r = refs[Number(b.dataset.applyImage)];
      r.imageStyleApplied = !r.imageStyleApplied;
      r.imageStyleTouched = true;
      state.approved = false;
      renderRefs(); renderGhost(); renderPreview(false); updateScore(); refreshCorrected();
      toast(r.imageStyleApplied ? "Image style applied to the preview (generic recreation)."
                                : "Image style removed from the preview.");
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-ref-tag]"), function(b){
    b.addEventListener("click", function(){
      var r = refs[Number(b.dataset.refIdx)];
      r.tags = r.tags || [];
      var id = b.dataset.refTag, at = r.tags.indexOf(id);
      if (at === -1) r.tags.push(id); else r.tags.splice(at, 1);
      state.approved = false;
      var triggerTags = ["style","animation","rolling-text","bold-headline","colour-only","layout"];
      if (at === -1 && triggerTags.indexOf(id) !== -1){
        if (r.kind === "link" && !r.profile && r.styleStatus !== "fetching")
          fetchRefStyle(r, id === "style");
        else if (r.kind === "image") r.imageStyleApplied = true;
      }
      if (at !== -1 && id === "style") r.fetchIntentAll = false;
      renderRefs(); renderGhost(); renderPreview(false); updateScore(); refreshCorrected();
      toast(at === -1 ? "Tagged: " + REF_TAG_LABELS[id] + " (inspiration only)." : "Tag removed.");
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-ref-note]"), function(inp){
    inp.addEventListener("change", function(){
      var r = refs[Number(inp.dataset.refNote)];
      r.note = inp.value.trim();
      state.approved = false;
      if (promptWantsRefStyle(r.note) || promptWantsRolling(r.note) || promptWantsBoldHeadline(r.note)){
        if (r.kind === "link" && !r.profile && r.styleStatus !== "fetching") fetchRefStyle(r, true);
        else if (r.kind === "image") r.imageStyleApplied = true;
      }
      renderRefs(); renderGhost(); renderPreview(false); updateScore(); refreshCorrected();
      toast("Reference note saved — it travels into the corrected prompt.");
    });
  });
}
/* Reference drop + paste. dragover/drop are preventDefault-ed on the zone
   AND the window so the browser never navigates away to a dropped file.
   A dragenter/dragleave counter keeps the highlight steady over children.
   Paste works too, since OS file-drag into an embedded panel can be blocked
   by the host — click-to-choose stays as the always-available fallback. */
var dz = $("dropZone");
var dzDepth = 0;
function transferFiles(dt){
  var files = [];
  if (dt && dt.files && dt.files.length){
    Array.prototype.forEach.call(dt.files, function(f){ files.push(f); });
  } else if (dt && dt.items){
    Array.prototype.forEach.call(dt.items, function(it){
      if (it.kind === "file"){ var f = it.getAsFile && it.getAsFile(); if (f) files.push(f); }
    });
  }
  return files;
}
function transferUrls(dt){
  var text = "";
  try{ text = (dt.getData && (dt.getData("text/uri-list") || dt.getData("text/plain"))) || ""; }catch(e){}
  text = text.split(/\r?\n/).filter(function(l){ return l && l.charAt(0) !== "#"; }).join("\n");
  var urls = text.match(/https?:\/\/[^\s"'<>]+|www\.[^\s"'<>]+/gi) || [];
  if (!urls.length && /^\S+\.\S+$/.test(text.trim())) urls = [text.trim()];
  return urls;
}
function handleRefTransfer(dt, verb){
  if (!dt){ toast("Nothing usable " + verb + " — drop or paste an image or a link, or tap the zone to choose files."); return 0; }
  var added = 0, rejected = 0, links = 0, attemptedImages = 0;
  var files = transferFiles(dt);
  if (files.length){
    files.forEach(function(f){
      if (isImageFile(f)){ attemptedImages++; if (addImageRef(f)) added++; }
      else rejected++;
    });
  } else {
    transferUrls(dt).forEach(function(u){ if (addLinkRef(u)){ added++; links++; } });
  }
  if (links) toast(links === 1 ? "Link reference added — inspiration only, tag what to copy."
                                : links + " link references added — inspiration only.");
  if (rejected) toast("Only images can be added as files — " + rejected + " file" + (rejected > 1 ? "s" : "") + " skipped.");
  if (!added && !rejected && !attemptedImages)
    toast("Nothing usable " + verb + " — drop or paste an image or a link, or tap the zone to choose files.");
  return added;
}
function resetDropHighlight(){
  dzDepth = 0;
  dz.classList.remove("dragover");
  document.body.classList.remove("file-dragging");
}
/* Without dropEffect="copy" on dragenter AND dragover, the browser keeps
   dropEffect "none" for OS file drags and shows the blocked/no-drop cursor,
   rejecting the drop even though preventDefault was called. */
function setDropCopy(e){
  try{ if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"; }catch(err){}
}
dz.addEventListener("click", function(e){
  if (e.target === $("fileInput")) return;
  $("fileInput").click();
});
dz.addEventListener("keydown", function(e){ if (e.key === "Enter" || e.key === " "){ e.preventDefault(); $("fileInput").click(); } });
$("fileInput").addEventListener("change", function(){
  var files = Array.prototype.slice.call(this.files);
  this.value = "";
  if (!files.length) return;
  var added = 0, attempted = 0;
  files.forEach(function(f){
    if (isImageFile(f)){ attempted++; if (addImageRef(f)) added++; }
  });
  if (!attempted)
    toast("No image added — choose image files (PNG, JPG, GIF or WebP).");
  else if (added && attempted > added)
    toast("Added " + added + " — reference screenshots cap at " +
      MAX_REFERENCE_IMAGES + "; the rest were skipped.");
});
dz.addEventListener("dragenter", function(e){
  e.preventDefault();
  setDropCopy(e);
  dzDepth++;
  dz.classList.add("dragover");
});
dz.addEventListener("dragover", function(e){
  e.preventDefault();
  setDropCopy(e);
  dz.classList.add("dragover");
});
dz.addEventListener("dragleave", function(e){
  e.preventDefault();
  dzDepth = Math.max(0, dzDepth - 1);
  if (dzDepth === 0) dz.classList.remove("dragover");
});
dz.addEventListener("drop", function(e){
  e.preventDefault();
  setDropCopy(e);
  e.stopPropagation();
  resetDropHighlight();
  handleRefTransfer(e.dataTransfer, "dropped");
});
/* Window level: never let a stray drop navigate the page away; a file/link
   dropped anywhere on the page still lands as a reference. */
window.addEventListener("dragenter", function(e){
  e.preventDefault();
  setDropCopy(e);
  var types = (e.dataTransfer && e.dataTransfer.types) || [];
  if (Array.prototype.indexOf.call(types, "Files") !== -1 ||
      Array.prototype.indexOf.call(types, "text/uri-list") !== -1)
    document.body.classList.add("file-dragging");
});
window.addEventListener("dragover", function(e){
  e.preventDefault();
  setDropCopy(e);
});
window.addEventListener("dragleave", function(e){
  if (!e.relatedTarget) resetDropHighlight();
});
window.addEventListener("dragend", resetDropHighlight);
window.addEventListener("drop", function(e){
  e.preventDefault();
  setDropCopy(e);
  resetDropHighlight();
  handleRefTransfer(e.dataTransfer, "dropped");
});
/* Paste: an image anywhere becomes a reference (it cannot go into a text
   field anyway). A pasted URL becomes a reference when pasted on the zone,
   in the link box, or outside any editable field — pasting into the brief
   or an answer field is never hijacked. */
document.addEventListener("paste", function(e){
  var dt = e.clipboardData;
  if (!dt) return;
  var files = transferFiles(dt).filter(isImageFile);
  if (files.length){
    e.preventDefault();
    files.forEach(addImageRef);
    return;
  }
  var t = e.target;
  var inLinkBox = t === $("linkInput");
  var inZone = t === dz || (t.closest && t.closest("#dropZone"));
  var editable = t && (t.tagName === "TEXTAREA" || t.tagName === "SELECT" ||
    (t.tagName === "INPUT" && !inLinkBox) || t.isContentEditable);
  if (editable && !inZone) return;
  var urls = transferUrls(dt);
  if (!urls.length) return;
  e.preventDefault();
  var added = 0;
  urls.forEach(function(u){ if (addLinkRef(u)) added++; });
  if (inLinkBox){ $("linkInput").value = ""; syncLinkBtn(); }
  if (added) toast(added === 1 ? "Link reference pasted in — inspiration only, tag what to copy."
                                : added + " link references pasted in — inspiration only.");
});
$("linkInput").addEventListener("input", syncLinkBtn);
$("addLinkBtn").addEventListener("click", function(){
  if (!validLinkUrl($("linkInput").value)){ syncLinkBtn(); $("linkInput").focus(); return; }
  if (addLinkRef($("linkInput").value)){
    toast("Link reference added — inspiration only, tag what to copy.");
    $("linkInput").value = "";
  }
  syncLinkBtn();
});
$("linkInput").addEventListener("keydown", function(e){
  if (e.key === "Enter"){
    e.preventDefault();
    if (!validLinkUrl(this.value)){ syncLinkBtn(); return; }
    if (addLinkRef(this.value)){
      toast("Link reference added — inspiration only, tag what to copy.");
      this.value = "";
    }
    syncLinkBtn();
  }
});
syncLinkBtn();

/* ============ Preview rendering (AI-designed popup, see renderGhost) =
   No preview section, no local templates listed or rendered.
   renderPreview stays as the call-site name every existing flow
   already uses; it only re-syncs the bottom-right preview popup and
   never calls the API. */
var previewPalette = null;
function renderPreview(resetScroll){
  renderGhost();
}

/* ============ 3 + 8. Theme system: persistent preference + token preview ============
   Light/white is the DEFAULT for a new visitor (no saved preference).
   Preference ("light" | "dark" | "system") is stored in localStorage under
   THEME_KEY only when the user explicitly picks one, restored before
   first paint by the inline script in <head>, and kept in sync across
   tabs via the storage event. "system" defers to the OS
   prefers-color-scheme setting and reacts when that setting changes. */
var THEME_KEY = "briefready-theme";
var THEME_VALUES = ["system", "light", "dark"];
var systemDark = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : {matches:false};
var themeSaveFailed = false;

function storedTheme(){
  try{
    var t = localStorage.getItem(THEME_KEY);
    if (THEME_VALUES.indexOf(t) !== -1) return t;
    return "light"; /* no saved pref: white/light default */
  }catch(e){ /* storage unavailable: use whatever the head script applied */ }
  var applied = document.documentElement.getAttribute("data-theme");
  return THEME_VALUES.indexOf(applied) !== -1 ? applied : "light";
}
function saveTheme(pref){
  try{
    localStorage.setItem(THEME_KEY, pref);
    themeSaveFailed = false;
    return true;
  }catch(e){
    themeSaveFailed = true;   /* private mode / blocked storage: theme still applies for this session */
    return false;
  }
}
function effectiveTheme(pref){
  return pref === "system" ? (systemDark.matches ? "dark" : "light") : pref;
}
function applyTheme(pref, save){
  if (THEME_VALUES.indexOf(pref) === -1) pref = "light";
  document.documentElement.setAttribute("data-theme", pref);
  /* "only light" opts out of browser Auto Dark Theme force-darkening —
     without it a dark-mode browser paints the white body near-black while
     leaving dark text. Dark gets "only dark"; System declares both. */
  var scheme = pref === "light" ? "only light" : pref === "dark" ? "only dark" : "light dark";
  document.documentElement.style.colorScheme = scheme;
  var meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute("content", scheme);
  $("themeSel").value = pref;
  if (save) saveTheme(pref);
  updateThemeStatus(pref);
}
function updateThemeStatus(pref){
  var sel = $("themeSel");
  if (!sel) return;
  sel.title = "Theme: " + pref +
    (pref === "system" ? " (currently " + effectiveTheme(pref) + ")" : "") +
    (themeSaveFailed ? " — this session only" : "");
}
$("themeSel").addEventListener("change", function(){
  applyTheme(this.value, true);
  toast(themeSaveFailed
    ? "Theme: " + this.value + " (this session only)"
    : "Theme: " + (this.value === "system"
        ? effectiveTheme("system") + " (system)" : this.value));
});
/* Follow live OS changes while the preference is "system" (CSS switches the
   tokens itself; this refreshes resolved values, preview labels and status). */
function onSystemThemeChange(){
  if (storedTheme() === "system") applyTheme("system", false);
  else updateThemeStatus(storedTheme());
}
if (systemDark.addEventListener) systemDark.addEventListener("change", onSystemThemeChange);
else if (systemDark.addListener) systemDark.addListener(onSystemThemeChange);
/* A theme change in another tab/session applies here too. */
window.addEventListener("storage", function(e){
  if (e.key !== THEME_KEY) return;
  var next = THEME_VALUES.indexOf(e.newValue) !== -1 ? e.newValue : "light";
  if (next !== $("themeSel").value){
    applyTheme(next, false);
    toast("Theme: " + next + " (other tab)");
  }
});

/* "Try dark theme" hint: curved arrow pops down under the
   theme select for 4 seconds, then disappears on its own. Shown
   on every reload, only while the effective theme is light, only
   after entering the app (the cover would hide it), never in the
   isolated client approval view, and dismissed early by any
   theme change. */
var themeHintTimer = null;
var themeHintShownThisLoad = false;
function hideThemeHint(){
  var hint = $("themeHint");
  clearTimeout(themeHintTimer);
  if (!hint || hint.hidden) return;
  hint.classList.add("leaving");
  setTimeout(function(){
    hint.hidden = true; hint.classList.remove("leaving");
  }, 360);
}
function maybeShowThemeHint(){
  var hint = $("themeHint");
  if (!hint || themeHintShownThisLoad || !hint.hidden) return;
  if (document.body.classList.contains("client-approval-mode")) return;
  if (effectiveTheme(storedTheme()) !== "light") return;
  if (document.body.classList.contains("intro-open")){
    /* Cover still up (fresh reload): keep checking so the hint
       pops on every reload as soon as the app is entered,
       whichever entry path was taken. */
    setTimeout(maybeShowThemeHint, 700);
    return;
  }
  themeHintShownThisLoad = true;
  hint.hidden = false;
  clearTimeout(themeHintTimer);
  themeHintTimer = setTimeout(hideThemeHint, 4000);
}
window.__BRIEFREADY_THEME_HINT__ = maybeShowThemeHint;
window.addEventListener("load", function(){
  setTimeout(maybeShowThemeHint, 800);
});
$("themeSel").addEventListener("change", hideThemeHint);

/* ============ Logo/product attach: up to 3, append, labelled ============
   Choose several at once or drop them on the attach box; each gets a
   thumbnail with a Logo/Product role toggle and its own remove.
   Default role: a file named *logo* is a logo; else, when the brief
   says a logo is attached, the first image is the logo and the rest
   are products; otherwise all are products. The toggle always wins. */
function renderAttachThumbs(){
  var imgs = state.productImages || [];
  var choices = productImageChoices();
  var countEl = $("attachCount");
  if (countEl) countEl.textContent = imgs.length + " of " + MAX_LOGO_PRODUCT_IMAGES;
  var btn = $("attachBtn");
  if (btn){
    btn.disabled = imgs.length >= MAX_LOGO_PRODUCT_IMAGES;
    btn.textContent = imgs.length >= MAX_LOGO_PRODUCT_IMAGES
      ? "Logo / product images full"
      : imgs.length ? "Add more logo / product images"
                    : "Attach logo / product images";
  }
  $("attachRemove").hidden = !imgs.length;
  $("attachNote").textContent = imgs.length
    ? attachmentSummary(choices) +
      (state.analyzed ? " · Redesign to use" : "")
    : "drop · set Logo/Product";
  $("attachThumbs").innerHTML = imgs.map(function(im, i){
    var role = choices[i] ? choices[i].role : "product";
    return '<li class="attach-thumb">' +
      '<img src="' + im.url + '" alt="Attached ' + role + ' image ' + esc(im.name) + '">' +
      '<span class="aname" title="' + esc(im.name) + '">' + esc(im.name) + '</span>' +
      '<span class="arow">' +
      '<button type="button" class="arole" data-attach-role="' + i +
        '" data-role="' + role + '" aria-label="Role for ' + esc(im.name) +
        ': ' + role + '. Tap to switch to ' +
        (role === "logo" ? "product" : "logo") + '">' +
        (role === "logo" ? "Logo" : "Product") + '</button>' +
      '<button type="button" data-attach-remove="' + i +
        '" aria-label="Remove ' + esc(im.name) + '">✕</button>' +
      '</span></li>';
  }).join("");
  Array.prototype.forEach.call(
    document.querySelectorAll("[data-attach-role]"), function(b){
      b.addEventListener("click", function(){
        var im = state.productImages[Number(b.dataset.attachRole)];
        if (!im) return;
        im.role = b.dataset.role === "logo" ? "product" : "logo";
        im.roleLocked = true;
        if (state.analyzed) state.previewStale = true;
        renderAttachThumbs(); renderCriteria(); renderGhost();
        toast("“" + im.name + "” is now the " + im.role + " image.");
      });
    });
  Array.prototype.forEach.call(
    document.querySelectorAll("[data-attach-remove]"), function(b){
      b.addEventListener("click", function(){
        var removed = state.productImages.splice(
          Number(b.dataset.attachRemove), 1)[0];
        if (removed) URL.revokeObjectURL(removed.url);
        if (state.analyzed) state.previewStale = true;
        renderAttachThumbs(); renderCriteria(); renderGhost();
        toast("Removed “" + (removed ? removed.name : "image") + "” — " +
          state.productImages.length + " of " + MAX_LOGO_PRODUCT_IMAGES + " left.");
      });
    });
}
function addProductImages(files){
  var list = Array.prototype.slice.call(files || []);
  if (!list.length) return 0;
  var added = 0, skipped = 0, notImages = 0;
  list.forEach(function(file){
    if (!isImageFile(file)){ notImages++; return; }
    if (state.productImages.length >= MAX_LOGO_PRODUCT_IMAGES){
      skipped++; return;
    }
    state.productImages.push({
      url: URL.createObjectURL(file),
      name: file.name || "product image", file: file,
      role: null, roleLocked: false
    });
    added++;
  });
  if (added){
    if (state.analyzed) state.previewStale = true;
    renderAttachThumbs(); renderCriteria(); renderGhost();
  }
  if (skipped)
    toast("Logo/product images cap at " + MAX_LOGO_PRODUCT_IMAGES +
      " — " + skipped + " skipped. Remove one to add another.");
  else if (notImages && !added)
    toast("Choose image files for the logo/product pictures.");
  else if (added)
    toast(state.analyzed
      ? added + " image" + (added > 1 ? "s" : "") + " attached (" +
        state.productImages.length + " of " + MAX_LOGO_PRODUCT_IMAGES +
        ") — press Redesign in the preview popup to design with them."
      : added + " image" + (added > 1 ? "s" : "") + " attached (" +
        state.productImages.length + " of " + MAX_LOGO_PRODUCT_IMAGES +
        ") — sent to the AI on Debrief, with any reference screenshots.");
  return added;
}
$("attachBtn").addEventListener("click", function(){ $("productInput").click(); });
$("productInput").addEventListener("change", function(){
  var files = Array.prototype.slice.call(this.files || []);
  this.value = "";
  addProductImages(files);
});
$("attachRemove").addEventListener("click", function(){
  (state.productImages || []).forEach(function(im){
    URL.revokeObjectURL(im.url);
  });
  state.productImages = [];
  if (state.analyzed) state.previewStale = true;
  renderAttachThumbs(); renderCriteria(); renderGhost();
  toast("All logo/product images removed.");
});
/* Drop logo/product images straight onto the attach box (append).
   stopPropagation keeps the window handler from filing them as
   reference screenshots instead. */
(function(){
  var box = $("attachDrop");
  if (!box) return;
  var depth = 0;
  box.addEventListener("dragenter", function(e){
    e.preventDefault(); setDropCopy(e); depth++;
    box.classList.add("dragover");
  });
  box.addEventListener("dragover", function(e){
    e.preventDefault(); setDropCopy(e); box.classList.add("dragover");
  });
  box.addEventListener("dragleave", function(e){
    e.preventDefault();
    depth = Math.max(0, depth - 1);
    if (!depth) box.classList.remove("dragover");
  });
  box.addEventListener("drop", function(e){
    e.preventDefault(); setDropCopy(e); e.stopPropagation();
    depth = 0; box.classList.remove("dragover");
    resetDropHighlight();
    var files = transferFiles(e.dataTransfer);
    if (files.length) addProductImages(files);
    else toast("Drop image files here for logo/product pictures.");
  });
})();

/* ============ Attached images -> model (ALL of them, labelled) ======
   Up to 3 logo/product images + up to 4 reference screenshots travel
   together as one labelled `images` array to BOTH /api/analyze and
   /api/preview — one attachment never wins over another (that was why
   the logo and the Myntra blocks went missing). Each image is
   downscaled on a canvas (logo max 384px PNG-first so transparency
   survives; product/reference sized by how many are attached) and
   the total payload is capped, forwarded with store:false — nothing
   is retained. If an attachment cannot be prepared, the run stops
   with that error rather than silently designing without it. */
function referenceImageChoices(){
  return (typeof refs !== "undefined" ? refs : [])
    .filter(function(r){ return r.kind === "image"; })
    .slice()
    .sort(function(a, b){ return (a.seq || 0) - (b.seq || 0); })
    .slice(0, MAX_REFERENCE_IMAGES)
    .map(function(r){
      return {role:"reference", name:r.name || "reference screenshot",
              url:r.url, file:r.file || null, ref:r};
    });
}
function briefMentionsLogo(name){
  if (/logo/i.test(name || "")) return true;
  var briefEl = $("brief");
  var text = (state.briefText || "") + " " +
    (briefEl ? briefEl.value : "") + " " +
    Object.keys(state.answers || {}).map(function(k){
      return state.answers[k];
    }).join(" ");
  if (!/\blogo\b/i.test(text)) return false;
  /* "no logo yet / logo later" is not an attached logo. */
  if (/\b(no|not|without|missing)\b[^.]{0,24}\blogo\b/i.test(text) ||
      /\blogo\b[^.]{0,24}\b(later|missing|to come|not yet|pending)\b/i.test(text))
    return /attach|attached|attaching|here is|here's/i.test(text) &&
           /\blogo\b/i.test(text.split(/attach|attached|attaching/i)[1] || "");
  return true;
}
function productImageChoices(){
  var imgs = state.productImages || [];
  var anyLogoNamed = imgs.some(function(im){ return /logo/i.test(im.name || ""); });
  var anyLockedLogo = imgs.some(function(im){
    return im.roleLocked && im.role === "logo";
  });
  var briefLogo = briefMentionsLogo("");
  var autoLogoUsed = false;
  return imgs.slice(0, MAX_LOGO_PRODUCT_IMAGES).map(function(im, i){
    var role;
    if (im.roleLocked && (im.role === "logo" || im.role === "product"))
      role = im.role;
    else if (/logo/i.test(im.name || "")) role = "logo";
    else if (briefLogo && !anyLogoNamed && !anyLockedLogo && !autoLogoUsed){
      role = "logo"; autoLogoUsed = true;
    } else role = "product";
    return {role:role, name:im.name || "product image",
            url:im.url, file:im.file || null, ref:null, index:i};
  });
}
/* Every attachment, labelled, in send order: logos, products, then
   reference screenshots. Legacy image/logo fields point at the first
   reference-or-product and first logo for older backends. */
function attachedImagesChoice(){
  var mine = productImageChoices();
  var logos = mine.filter(function(c){ return c.role === "logo"; });
  var products = mine.filter(function(c){ return c.role === "product"; });
  var references = referenceImageChoices();
  var images = logos.concat(products, references);
  return {
    images:images, logos:logos, products:products, references:references,
    logo:logos[0] || null,
    image:references[0] || products[0] || null
  };
}
function attachedImageChoice(){
  var both = attachedImagesChoice();
  return both.image || both.logo || null;
}
function attachmentSentList(both){
  var list = Array.isArray(both) ? both
    : both && both.images ? both.images : [];
  return list.map(function(c){ return {role:c.role, name:c.name}; });
}
function attachmentSummary(list){
  var counts = {logo:0, product:0, reference:0};
  (list || []).forEach(function(c){
    if (counts[c.role] != null) counts[c.role]++;
  });
  var bits = [];
  if (counts.logo) bits.push(counts.logo + " logo" + (counts.logo > 1 ? "s" : ""));
  if (counts.product)
    bits.push(counts.product + " product image" + (counts.product > 1 ? "s" : ""));
  if (counts.reference)
    bits.push(counts.reference + " reference screenshot" +
      (counts.reference > 1 ? "s" : ""));
  return bits.join(" + ");
}
function loadImageEl(url){
  return new Promise(function(resolve, reject){
    var img = new Image();
    img.onload = function(){ resolve(img); };
    img.onerror = function(){ reject(new Error("image could not be decoded")); };
    img.src = url;
  });
}
function encodeImageForModel(choice, maxSide, maxChars){
  return loadImageEl(choice.url).then(function(img){
    var w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error("image has no dimensions");
    /* Always re-encode, hard: longest side + data-URL length capped
       (tighter when many images ride along, so 7 attachments stay
       fast). The preview still shows the full-quality attached
       image — only the copy sent to AI shrinks. */
    var sides = [maxSide || 768, 640, 512, 448, 384, 320, 256]
      .filter(function(v, i, a){ return v <= (maxSide || 768) && a.indexOf(v) === i; });
    var qualities = [0.72, 0.64, 0.58, 0.52, 0.48, 0.44, 0.4];
    var cap = maxChars || 350000, last = "";
    for (var i = 0; i < sides.length; i++){
      var scale = Math.min(1, sides[i] / Math.max(w, h));
      var canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff"; /* JPEG has no transparency */
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      last = canvas.toDataURL("image/jpeg", qualities[Math.min(i, qualities.length - 1)]);
      if (last.length < cap) return last;
    }
    return last;
  });
}
/* Logo encode: max 384px, PNG first so a transparent logo stays
   transparent in the header; JPEG on white only if the PNG is heavy.
   The data URL is embedded in the preview HTML (and saved briefs),
   so it stays small. */
function encodeLogoForPreview(choice){
  return loadImageEl(choice.url).then(function(img){
    var w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error("image has no dimensions");
    function draw(maxSide, fillWhite){
      var scale = Math.min(1, maxSide / Math.max(w, h));
      var canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      var ctx = canvas.getContext("2d");
      if (fillWhite){
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas;
    }
    var png = draw(384, false).toDataURL("image/png");
    if (png.length < 160000) return png;
    var attempts = [[384, 0.85], [320, 0.8], [256, 0.75], [192, 0.7]];
    var last = "";
    for (var i = 0; i < attempts.length; i++){
      last = draw(attempts[i][0], true).toDataURL("image/jpeg", attempts[i][1]);
      if (last.length < 160000) return last;
    }
    return last;
  });
}
/* Encode every attachment for one API call. Per-image size shrinks
   as the count grows and the TOTAL data-URL payload is capped
   (~1.6M chars) so 7 images never blow the request or time it out.
   Resolves [{role, name, dataUrl}] in send order. A prep failure
   names the attachment and stops the run — never a silent design
   or debrief without it. */
var MAX_IMAGES_PAYLOAD_CHARS = 1600000;
function prepareImagesPayload(choices){
  choices = choices || [];
  if (!choices.length) return Promise.resolve([]);
  var n = choices.length;
  var maxSide = n <= 2 ? 768 : n <= 4 ? 640 : 512;
  var perImageCap = n <= 2 ? 350000 : n <= 4 ? 260000 : 200000;
  return Promise.all(choices.map(function(choice){
    var encode = choice.role === "logo"
      ? encodeLogoForPreview(choice)
      : encodeImageForModel(choice, maxSide, perImageCap);
    return encode.then(function(dataUrl){
      var limit = choice.role === "logo" ? 220000 : perImageCap + 60000;
      if (!/^data:image\/(png|jpeg|webp|gif);base64,/.test(dataUrl) ||
          dataUrl.length > limit)
        throw new Error("encoded image is not a supported data URL within the size limit");
      return {role:choice.role, name:choice.name, dataUrl:dataUrl};
    }).catch(function(err){
      var msg = "Attached " + choice.role + " image (“" + choice.name +
        "”) could not be prepared for the AI (" +
        (err && err.message ? err.message : "unknown error") +
        ") — remove it or attach a PNG/JPG/WebP/GIF, then try again. " +
        "Nothing was run without it.";
      throw analysisError("failed", msg, {detail:msg});
    });
  })).then(function(images){
    var total = images.reduce(function(sum, im){
      return sum + im.dataUrl.length;
    }, 0);
    if (total > MAX_IMAGES_PAYLOAD_CHARS)
      throw analysisError("failed",
        "Attached images are too large together even after shrinking (" +
        Math.round(total / 1000) + " KB) — remove one and try again.",
        {detail:"Attached images payload too large"});
    return images;
  });
}
/* Prepare every attachment for /api/preview together. Resolves
   {images, image, imageRole, logo, sent:[{role,name}]} — `images`
   is the labelled array, image/logo are the legacy firsts. */
function preparePreviewImages(opts){
  opts = opts || {};
  var both = attachedImagesChoice();
  if (!both.images.length && opts.imagesData && opts.imagesData.length){
    /* Attachments cleared mid-debrief: fall back to the exact images
       the debrief already sent, rather than designing blind. */
    return Promise.resolve(preparedFromImages(opts.imagesData));
  }
  if (!both.images.length && opts.imageDataUrl){
    return Promise.resolve(preparedFromImages(
      [{role:"reference", name:"attached image", dataUrl:opts.imageDataUrl}]));
  }
  return prepareImagesPayload(both.images).then(preparedFromImages);
}
function preparedFromImages(images){
  images = images || [];
  var firstLogo = images.filter(function(im){ return im.role === "logo"; })[0];
  var firstMain = images.filter(function(im){
    return im.role === "reference";
  })[0] || images.filter(function(im){ return im.role === "product"; })[0];
  return {
    images:images,
    image:firstMain ? firstMain.dataUrl : null,
    imageRole:firstMain ? firstMain.role : null,
    logo:firstLogo ? firstLogo.dataUrl : null,
    sent:attachmentSentList(images)
  };
}

/* ============ AI debrief: API KEY FIRST, then EVERY analysis via backend =
   The main Debrief button first GETs /api/analyze (sample clicks only
   load a prompt into the box and never call the API)
   and proceed ONLY if it answers {ok:true, keyConfigured:true}. If the key
   is missing or the backend is unreachable, analysis STOPs: clear error,
   preview stays empty, and NO local rule engine runs as a substitute —
   there is no local fallback rendering path at all. The local code above
   serves only the signal check (is the prompt usable?) plus presentation
   helpers (evidence validation, prompt colours, layout rotation).
   Only after the health check passes does each click POST {text, runSeed}
   fresh — same prompt twice means two fresh AI requests, never cached.
   Attached images ride along together (see attachedImagesChoice):
   the debrief reads {image, imageRole}; the preview then receives
   BOTH the reference screenshot as `image` and the logo as `logo`.
   runSeed is random per click so the model can vary its layout suggestion;
   the frontend also rotates variant/composition so repeat runs look a
   little different, for sample and custom prompts alike (samples carry no
   saved layout). Facts, evidence, rejected features and prompt colours
   never vary: every confirmed item is re-checked against an exact quote
   from the client's words, unquoted claims downgrade to Unclear. The
   attached image IS sent to the model via the backend (store:false, not
   retained). No API key lives here — backend holds it. */
function normQuote(q){ return String(q || "").toLowerCase().replace(/[“”"']/g, "").replace(/\s+/g, " ").trim(); }
function evidenceValid(quote, text){
  var q = normQuote(quote);
  return q.length >= 3 && normQuote(text).indexOf(q) !== -1;
}
var runSeedCounter = 0;
function makeRunSeed(){
  runSeedCounter++;
  var rand = "";
  try{
    var buf = new Uint32Array(2);
    window.crypto.getRandomValues(buf);
    rand = buf[0].toString(36) + buf[1].toString(36);
  }catch(e){ rand = Math.floor(Math.random() * 1e12).toString(36); }
  return Date.now().toString(36) + "-" + runSeedCounter + "-" + rand;
}
function hashSeed(str){
  var h = 2166136261;
  for (var i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/* Presentation pool that respects style words the client actually used:
   a "minimal, simple" brief rotates among calm layouts, never to Dark
   unless darkness was asked for. Colours always stay the prompt's own. */
function layoutPool(text){
  var low = " " + text.toLowerCase() + " ";
  var darkAsked = /\b(dark|black|night|neon)\b/.test(low);
  var lightAsked = /\b(bright|white feel|light theme|white background)\b/.test(low);
  if (darkAsked && !lightAsked) return ["Dark","Bold","Editorial"];
  if (/\b(playful|fun|kids|cute)\b/.test(low)) return ["Playful","Bold","Minimal"];
  if (/\b(bold|loud|striking|vibrant|colourful|colorful)\b/.test(low)) return ["Bold","Playful","Editorial"];
  if (/\b(luxury|premium|elegant|classy|editorial|magazine|aesthetic)\b/.test(low))
    return ["Editorial","Minimal","Corporate"];
  if (/\b(corporate|professional|formal)\b/.test(low)) return ["Corporate","Minimal","Editorial"];
  if (/\b(minimal|clean|simple|plain)\b/.test(low)) return ["Minimal","Editorial","Corporate"];
  return ["Minimal","Bold","Editorial","Playful","Corporate"];
}
/* Pick this run's layout. The STYLE may follow a manual pin or the AI's
   suggestion, but the COMPOSITION (preview architecture) is ours alone:
   it advances to the next of eight architectures on every successful debrief
   (and on every Redesign click), and the architecture id is sent to
   /api/preview so the AI designer actually builds that structure,
   whatever the AI suggested and however similar the prompt is, so two
   shopping briefs in a row never share a skeleton. The last composition
   is remembered (memory + localStorage) so even a reload cannot repeat
   the previous run's structure. */
function chooseLayout(suggested, runSeed, text){
  var manual = $("varSel").value;
  var pool = layoutPool(text);
  var variant;
  if (manual) variant = manual;
  else if (suggested && VARIANTS.indexOf(suggested) !== -1) variant = suggested;
  else variant = pool[hashSeed(runSeed) % pool.length];
  var prevVariant = (state.lastLayoutKey || "").split("|")[0];
  if (!manual && prevVariant && prevVariant === variant){
    var idx = pool.indexOf(variant);
    if (idx !== -1 && pool.length > 1) variant = pool[(idx + 1) % pool.length];
  }
  var prevComp = (state.lastLayoutComp != null) ? state.lastLayoutComp : storedLayoutComp();
  var comp = (prevComp == null)
    ? hashSeed(runSeed + "|comp") % LAYOUT_COMPS.length
    : (prevComp + 1) % LAYOUT_COMPS.length;
  state.lastLayoutComp = comp;
  persistLayoutComp(comp, state.runCount || 0);
  return {variant:variant, comp:comp, compId:LAYOUT_COMP_IDS[comp],
          compName:layoutCompName(comp), key:variant + "|" + comp,
          label:layoutCompName(comp) + " · " + variant + " style"};
}
function deepItem(raw){
  if (typeof raw === "string") return {text:raw, quote:"", priority:"", q:"", key:"", status:"", placement:""};
  if (!raw || typeof raw !== "object") return null;
  return {
    text: String(raw.text || raw.label || raw.item || raw.point || raw.name || raw.field || "").trim(),
    quote: String(raw.evidence || raw.quote || raw.evidence_quote || "").trim(),
    priority: /must/i.test(raw.priority || "") ? "must" : /should/i.test(raw.priority || "") ? "should" : "",
    q: String(raw.question || raw.q || "").trim(),
    key: String(raw.key || raw.field || "").trim(),
    status: String(raw.status || "").toLowerCase(),
    placement: String(raw.placement || "").trim()
  };
}
function essentialKey(rawKey){
  var k = String(rawKey || "").toLowerCase();
  if (/logo/.test(k)) return "logo";
  if (/title|business name|exact name|^name$/.test(k)) return "title";
  if (/purpose|goal|main action/.test(k)) return "purpose";
  if (/page/.test(k)) return "pages";
  if (/deadline|date|launch/.test(k)) return "date";
  if (/budget|price range|cost/.test(k)) return "budget";
  if (/audience|who/.test(k)) return "audience";
  if (/content|photo|text|copy|image/.test(k)) return "content";
  if (/reference|inspiration/.test(k)) return "reference";
  if (/type|business/.test(k)) return "site-type";
  if (/style|design|look/.test(k)) return "style";
  return k.replace(/\s+/g, "-");
}
function mapArch(raw){
  if (!raw) return "";
  var t = String(raw).toLowerCase();
  var exact = Object.keys(ARCHETYPES).filter(function(a){ return a.toLowerCase() === t; })[0];
  if (exact) return exact;
  if (/cafe|café|coffee|bakery|espresso/.test(t)) return "Coffee & Café";
  if (/restaurant|dining|food|kitchen/.test(t)) return "Restaurant";
  if (/gym|fitness|yoga|trainer|workout/.test(t)) return "Fitness";
  if (/shop|store|e-?commerce|retail|sneaker|clothing|product/.test(t)) return "E-commerce";
  if (/dashboard|saas|analytics|admin|crm|platform/.test(t)) return "SaaS Dashboard";
  if (/agency|marketing|branding|studio/.test(t)) return "Agency";
  if (/portfolio|photographer|designer|freelancer|artist/.test(t)) return "Portfolio";
  return "";
}
function suggestedVariantOf(b){
  var raw = (b.suggestedLayout && (b.suggestedLayout.variant || b.suggestedLayout.style)) ||
            (b.design && b.design.style) || b.style || b.variant || "";
  return VARIANTS.filter(function(v){
    return v.toLowerCase() === String(raw).toLowerCase().trim();
  })[0] || "";
}
function applyAiBrief(data, text, runSeed, runNo, imageChoice, opts){
  var isRescan = !!(opts && opts.isRescan);
  var b = (data && (data.brief || data.result || data)) || {};
  var layout = chooseLayout(suggestedVariantOf(b), runSeed, text);

  /* Fresh AI-only state. Nothing here is derived by a local rule engine:
     verdict, known facts, flags, focus points and criteria all come from
     the AI response, evidence-checked against the client's exact words. */
  state.items = {confirmed:[], unclear:[], missing:[]};
  if (isRescan){
    /* Answers on record survive the rescan and stay visible; the
       original prompt stays the original (answers ride along labelled
       in the rescanned text, never folded into it). */
    rebuildAnswersDict();
  } else {
    /* Answers recorded this session for this exact brief survive a
       fresh debrief; a different brief starts clean. (v72: nothing
       is autosaved across reloads anymore.) */
    var keepDraftAnswers = (typeof draftBriefText !== "undefined" &&
      draftBriefText === text && state.answerRecords.length);
    if (!keepDraftAnswers){ state.answerRecords = []; state.answers = {}; }
    else rebuildAnswersDict();
    state.lastRescan = null; state.scannedAnswersKey = "[]";
    state.rescanCount = 0;
    state.originalBriefText = text;
  }
  state.known = {};
  state.approved = false; state.editingId = null;
  if (!isRescan){
    state.exactClarity = null;
    if (typeof window.__BRIEFREADY_FORCE_CLEAR_APPROVAL__ === "function")
      try{ window.__BRIEFREADY_FORCE_CLEAR_APPROVAL__("debrief-applied"); }catch(e){}
  }
  /* v81: every FRESH debrief is a NEW verdict identity. An approval
     binds to the verdictId it was imported on — re-debriefing the
     same brief text can never resurrect an old sign-off. A rescan
     of the same verdict keeps its identity. */
  if (!isRescan || !state.verdictId)
    state.verdictId = "v" + Date.now().toString(36) + "-" +
      Math.random().toString(36).slice(2, 10);
  state.suggestions = []; state.addedSuggestions = [];
  hideNewEntryPopup(true);
  renderSuggestions();
  state.manualType = false; state.manualStyle = false;
  state.briefText = isRescan
    ? (state.originalBriefText || text) : text;
  state.analyzed = true;
  document.body.classList.add("has-debrief");
  state.analysisError = "";
  state.detectedArch = mapArch(b.business && b.business.type) ||
                       mapArch(b.site_type || b.archetype || b.type || b.business_type) || "";
  state.detectedVar = layout.variant;
  state.layoutComp = layout.comp;
  state.lastLayoutComp = layout.comp;
  state.layoutRun = runNo || state.runCount || 0;
  persistLayoutComp(layout.comp, state.layoutRun);
  state.lastLayoutKey = layout.key;
  state.aiUsed = true;
  state.deepUsed = true;
  state.aiBrief = b;
  state.lastRunSeed = runSeed;
  state.previewStale = false;
  /* Preview goes to its AI-designing loading state as soon as the
     debrief lands; the /api/preview call fires right after (same
     runSeed + image), with the debrief results already visible. */
  state.preview = {status:"loading", html:"", meta:null, error:"",
                   runNo:runNo || state.runCount || 1, redesigns:0, seed:runSeed, verdictId:state.verdictId,
                   versions:[], editCount:0, editing:false};
  state.lastImagesSent = attachmentSentList(attachedImagesChoice());
  state.lastImageSent = state.lastImagesSent[0] ||
    (imageChoice ? {role:imageChoice.role, name:imageChoice.name} : null);
  state.lastSource = "ai";
  state.aiCriteria = null;
  state.focusPoints = [];

  var confirmed = [], unclear = [], missing = [], seen = {};
  function add(list, txt, quote, opts){
    opts = opts || {};
    var dedupe = list === confirmed ? "c" : list === unclear ? "u" : "m";
    var k = dedupe + "|" + txt.toLowerCase().replace(/\s+/g, " ").trim();
    if (!txt || seen[k]) return;
    seen[k] = true;
    list.push({id:++uid, text:txt, quote:quote || "", done:false, key:opts.key || "",
               priority:opts.priority || "", q:opts.q || "", noAsk:!!opts.noAsk, rejected:!!opts.rejected});
  }
  /* v83 evidence guard: Confirmed needs an exact quote from the
     CLIENT's words only — original brief + client answers. On a
     rescan, `text` also carries BriefReady's own questions and the
     instruction header; quoting those (e.g. an invented "WhatsApp
     button" lifted from our question) must never confirm anything. */
  var evidenceText = (isRescan
    ? String(state.originalBriefText || "") + "\n" + answersTextAll()
    : text + "\n" + answersTextAll());
  function quoted(it){ return evidenceValid(it.quote, evidenceText) ? "“" + it.quote + "”" : ""; }
  /* v83 deferred guard: "payments later" / "baad mein" / "phase 2"
     is NOT confirmed scope for now — it goes to Unclear with a
     when/in-scope question, however exact the quote is. */
  function isDeferred(it){
    var probe = String((it && it.text) || "") + " " +
      String((it && it.quote) || "");
    return /\b(later|baad\s*(mein|me)|future|phase\s*2|not now|abhi nahi|deferred|postpone[ds]?|next version|aage chalke|bad me)\b/i
      .test(probe);
  }
  function addDeferredUnclear(it, key){
    add(unclear, it.text + " — client put this off for later, so it is not confirmed for this build yet.",
      quoted(it),
      {key:key || essentialKey(it.key), priority:"should",
       q:"You mentioned \u201c" + it.text + "\u201d for later — is it in scope for this build, or a later phase? If later, by when?"});
  }

  var rejected = [];
  function noteRejected(name){
    var n = String(name || "").trim().toLowerCase();
    if (n && rejected.indexOf(n) === -1) rejected.push(n);
  }
  (Array.isArray(b.features) ? b.features : []).forEach(function(f){
    var it = deepItem(f);
    if (it && it.status === "rejected") noteRejected(it.text);
  });
  var rejectedRaw = b.rejected_features || b.rejected || b.do_not_include || [];
  (Array.isArray(rejectedRaw) ? rejectedRaw : []).map(deepItem).filter(Boolean)
    .forEach(function(i){ noteRejected(i.text); });
  /* v89 negation guard: a feature positively stated before
     lekin/but (menu/prices dikhao) is never rejected because a
     later clause negates a different feature (online ordering). */
  rejected = rejected.filter(function(r){
    return !isFalseRejectedClaim(r, evidenceText);
  });
  state.rejected = rejected;
  function isRejectedName(name){
    var n = String(name || "").toLowerCase();
    return rejected.some(function(r){ return n.indexOf(r) !== -1 || r.indexOf(n) !== -1; });
  }

  /* Known facts first (AI-stated + evidence-checked), so unknowns below
     never re-ask what the AI already confirmed from the client's words. */
  var biz = b.business || {}, purp = b.purpose || {};
  if (biz.name && (evidenceValid(biz.evidence, evidenceText) || evidenceValid(biz.name, evidenceText)))
    state.known.title = String(biz.name).trim();
  var goal = purp.primaryGoal || purp.goal || (typeof b.purpose === "string" ? b.purpose : "");
  if (goal && evidenceValid(purp.evidence || b.purpose_evidence, evidenceText) && !isRejectedName(goal))
    state.known.purpose = String(goal).trim();
  var pageNames = (Array.isArray(b.pages) ? b.pages : []).map(deepItem).filter(Boolean)
    .filter(function(it){ return it.text && quoted(it); })
    .map(function(it){ return it.text; });
  if (pageNames.length) state.known.pages = pageNames.join(", ");
  else if (typeof b.pages === "string" && evidenceValid(b.pages, evidenceText)) state.known.pages = b.pages;
  var deadline = b.deadline || {}, budget = b.budget || {};
  var dateVal = deadline.value || (typeof b.deadline === "string" ? b.deadline : b.date);
  /* Deadline only if quoted (v57): the date itself must appear in the
     client's words — urgency evidence ("jaldi") never proves a date. */
  if (dateVal && evidenceValid(dateVal, evidenceText))
    state.known.date = String(dateVal).trim();
  var budgetVal = budget.value || (typeof b.budget === "string" ? b.budget : "");
  if (budgetVal && evidenceValid(budgetVal, evidenceText))
    state.known.budget = String(budgetVal).trim();
  if (biz.location && (evidenceValid(biz.evidence, evidenceText) ||
      evidenceValid(biz.location, evidenceText)))
    state.known.location = String(biz.location).trim();
  if (!state.known.location && knownLocationValue())
    state.known.location = knownLocationValue();
  if (b.content && b.content.logoProvided && /\blogo\b/i.test(text) &&
      !isMissingLogoValue(answerRecordsText().match(/[^·]*logo[^·]*/i)?.[0] || "") &&
      !/\b(no|not|nahi|nahin)\b[^.!?]{0,24}\blogo\b|\blogo\b[^.!?]{0,24}\b(nahi|nahin|yet|later|baad)\b/i.test(evidenceText))
    state.known.logo = "mentioned in brief";
  var attachedLogo = attachedImagesChoice().logo;
  if (attachedLogo)
    state.known.logo = "attached — " + attachedLogo.name;

  (Array.isArray(b.features) ? b.features : []).map(deepItem).filter(Boolean).forEach(function(it){
    if (!it.text || it.status === "rejected") return;
    if (it.status === "confirmed" && isDeferred(it) && !isRejectedName(it.text))
      addDeferredUnclear(it, "");
    else if (it.status === "confirmed" && quoted(it) && !isRejectedName(it.text))
      add(confirmed, "Include: " + it.text, quoted(it));
    else if (it.status === "confirmed")
      add(unclear, it.text + " — AI suggested this, but no exact quote supports it. Confirm before building.",
        "", {priority:"should", q:"Please confirm: " + it.text + " — is that right?"});
    else
      add(unclear, it.text, quoted(it),
        {priority:"should", q:it.q || ("Please clarify: " + it.text)});
  });
  (Array.isArray(b.confirmed) ? b.confirmed : []).map(deepItem).filter(Boolean).forEach(function(it){
    if (!it.text || isRejectedName(it.text)) return;
    if (isDeferred(it)) addDeferredUnclear(it);
    else if (quoted(it)) add(confirmed, it.text, quoted(it), {key:essentialKey(it.key)});
    else add(unclear, it.text + " — AI suggested this, but no exact quote supports it. Confirm before building.",
      "", {key:essentialKey(it.key), priority:"should", q:"Please confirm: " + it.text + " — is that right?"});
  });
  (Array.isArray(b.unclear) ? b.unclear : []).map(deepItem).filter(Boolean).forEach(function(it){
    if (it.text) add(unclear, it.text, quoted(it),
      {key:essentialKey(it.key), priority:it.priority || "should", q:it.q || ("Please clarify: " + it.text)});
  });
  var flags = b.flags || {};
  var aiVague = [], aiAbusive = [], aiTypos = [];
  var urgencyWords = [];
  (Array.isArray(flags.vague) ? flags.vague : []).forEach(function(w){
    var word = String((w && w.text) || w || "").trim();
    if (word && /^(jaldi|asap|urgent|urgently|soon|quickly|fast|turant|abhi|immediately)$/i.test(word)){
      if (evidenceValid(word, evidenceText)) urgencyWords.push(word.toLowerCase());
      return;
    }
    if (word && evidenceValid(word, evidenceText)){
      aiVague.push(word.toLowerCase());
      add(unclear, "“" + word + "” — vague word. What exactly should this look like?",
        quoteAround(text, word),
        {key:"vague-" + word.toLowerCase(), priority:"should",
         q:"You said “" + word + "” — what should that look like? A reference site you like would pin it down."});
    }
  });
  if (urgencyWords.length && !state.known.date)
    add(missing, "Deadline — client said \u201c" + urgencyWords[0] + "\u201d (urgent), but no date",
      quoteAround(text, urgencyWords[0]),
      {key:"date", priority:"must",
       q:"By what exact date do you need this live? \u201c" + urgencyWords[0] + "\u201d tells us it is urgent, not when."});
  (Array.isArray(flags.abusive) ? flags.abusive : []).forEach(function(w){
    var word = String((w && w.text) || w || "").trim();
    if (word && evidenceValid(word, evidenceText)){
      aiAbusive.push(word.toLowerCase());
      add(unclear, "Abusive word flagged and crossed out: " + word + " — it never goes into the brief.",
        quoteAround(text, word), {key:"abusive-" + word.toLowerCase(), noAsk:true});
    }
  });
  (Array.isArray(flags.typos) ? flags.typos : []).forEach(function(t){
    var written = String((t && (t.written || t.word)) || "").trim();
    var likely = String((t && (t.likely || t.correction)) || "").trim();
    if (written && likely && evidenceValid(written, evidenceText)){
      aiTypos.push({word:written.toLowerCase(), correction:likely});
      add(unclear, "Typo spotted: “" + written + "” — did you mean “" + likely + "”?",
        quoteAround(text, written),
        {key:"typo-" + written.toLowerCase(), priority:"should",
         q:"Quick check: you wrote “" + written + "” — did you mean “" + likely + "”?"});
    }
  });
  state.aiFlags = {vague:aiVague, abusive:aiAbusive, typos:aiTypos};
  state.typos = aiTypos;
  (Array.isArray(b.contradictions) ? b.contradictions : []).map(deepItem).filter(Boolean)
    .forEach(function(it, i){
      if (it.text && isFalseContradictionClaim(it.text, evidenceText)) return;
      if (it.text) add(unclear, "Contradiction to resolve: " + it.text, quoted(it),
        {key:"contradiction-ai-" + i, priority:"must",
         q:it.q || ("Your message pulls both ways here: " + it.text + ". Which wins?")});
    });
  (Array.isArray(b.unknowns) ? b.unknowns : []).map(deepItem).filter(Boolean).forEach(function(it){
    var key = essentialKey(it.key || it.text);
    if (key && essentialValue(key)) return;
    var q = it.q || it.text;
    if (q) add(missing, it.text || q, "",
      {key:key, priority:it.priority || "should", q:q});
  });
  (Array.isArray(b.missing) ? b.missing : []).map(deepItem).filter(Boolean).forEach(function(it){
    if (it.text) add(missing, it.text, "",
      {key:essentialKey(it.key), priority:it.priority || "should",
       q:it.q || ("Could you confirm: " + it.text + "?")});
  });
  (Array.isArray(b.questions) ? b.questions : []).map(deepItem).filter(Boolean).forEach(function(it){
    var q = it.q || it.text;
    if (q) add(missing, q, "", {key:essentialKey(it.key), priority:it.priority || "should", q:q});
  });
  /* Rejected features are NOT confirmed rows (count reconciliation):
     they stay in state.rejected and print in the prompt / client
     payload as do-not-include, separate from confirmed scope. */
  var menuStatus = featureMentionStatus("menu", evidenceText);
  if (menuStatus.positive && !menuStatus.negated &&
      !confirmed.some(function(i){ return /\bmenu\b/i.test(i.text); })){
    var pricesStatus = featureMentionStatus("prices", evidenceText);
    add(confirmed,
      "Include: Menu" + (pricesStatus.positive && !pricesStatus.negated
        ? " with prices" : ""),
      quoteAround(evidenceText, "menu"));
  }
  if (b.audience && b.audience.who && evidenceValid(b.audience.evidence, evidenceText))
    add(confirmed, "Audience: " + b.audience.who, "“" + b.audience.evidence + "”", {key:"audience"});
  var design = b.design || {};
  /* v76: an AI colour counts ONLY if the guarded scan finds it as a
     colour choice — evidenceValid("olive", "Olive Table…") is true
     for the name, and that invented olive reached the clean prompt. */
  var guardedNames = parseColours(text + " " + answersTextAll())
    .map(function(c){ return c.name; });
  guardedNames.forEach(function(name){
    add(confirmed, "Colour mentioned: " + name,
      text.toLowerCase().indexOf(name) !== -1
        ? quoteAround(text, name) : "\u201cclient answer\u201d");
  });
  (Array.isArray(design.colours) ? design.colours : []).forEach(function(c){
    var name = String((c && c.name) || "").trim().toLowerCase();
    if (name && guardedNames.indexOf(name) !== -1)
      add(confirmed, "Colour mentioned: " + name, quoteAround(text, name));
  });
  if (design.style && evidenceValid(design.evidence, evidenceText))
    add(confirmed, "Style mentioned: " + design.style, "“" + design.evidence + "”", {key:"style"});
  else {
    var stylePhrase = stylePhrasesIn(text)[0];
    if (stylePhrase)
      add(confirmed, "Style mentioned: " + stylePhrase,
        quoteAround(text, stylePhrase), {key:"style"});
  }

  var fps = (Array.isArray(b.focusPoints || b.focus_points) ? (b.focusPoints || b.focus_points) : [])
    .map(deepItem).filter(Boolean).filter(function(i){ return i.text && quoted(i); })
    .map(function(it){
      var probe = (it.text + " " + it.placement).toLowerCase();
      var kind = /image|photo|picture/.test(probe) ? "product-image"
        : /menu/.test(probe) ? "menu" : /book|reservation|trial/.test(probe) ? "booking"
        : /galler|work|project/.test(probe) ? "gallery" : /offer|discount|sale/.test(probe) ? "offers"
        : /contact|whatsapp|phone/.test(probe) ? "contact" : /dashboard|chart|data|metric/.test(probe) ? "dashboard"
        : /cart|shop|sell|product/.test(probe) ? "commerce" : "focus";
      var effect = /hero-centre|hero centre|central/.test(probe)
          ? "Central hero picture in the preview."
        : /hero-background|background/.test(probe)
          ? "Opening-section background / hero picture in the preview."
        : /first-section|first section/.test(probe)
          ? "Leads the first section of the preview."
        : /prominent-cta|cta/.test(probe)
          ? "Prominent call-to-action in the nav, hero and its section."
        : "Drives the preview layout and emphasis.";
      return {kind:kind, label:it.text, evidence:quoted(it), effect:effect};
    });
  if (!fps.length && /sabse main interest|main interest|hero image|central picture|background image|sabse pehle wahi dikhe|first section[^.]*?(image|picture|photo|badi)/i.test(text)) {
    var evm = text.match(/[^.।]*(?:sabse main interest|central picture|background image|sabse pehle)[^.।]*/i);
    fps = [{kind:"product-image", label:"Product image as hero",
      evidence:"\u201c" + (evm ? evm[0].trim().slice(0,140) : "product image first") + "\u201d",
      effect:"Central hero picture in the preview."}];
  }
  state.focusPoints = fps.slice(0, 5);

  var critRaw = b.validPromptCriteria || b.valid_prompt_criteria || b.criteria || [];
  /* v75: a criterion the brief/confirmed facts prove is PASS even
     when the model paraphrased its evidence quote (green+cream was
     shown MISSING). Evidence is re-derived from the client's words. */
  function criteriaProof(label){
    var l = label.toLowerCase();
    if (isColourStyleLabel(l)){
      var cols = parseColours(text + " " + answersTextAll())
        .map(function(x){ return x.name; });
      var styles = stylePhrasesIn(text + " " + answersTextAll());
      var st = confirmed.filter(function(i){ return /^Style mentioned:/.test(i.text); })[0];
      if (st){
        var sv = st.text.replace(/^Style mentioned:\s*/, "").trim();
        if (sv && styles.indexOf(sv.toLowerCase()) === -1) styles.unshift(sv);
      }
      var bits = [];
      if (cols.length) bits.push(cols.join(", "));
      if (styles.length) bits.push(styles.slice(0, 2).join(" \u00b7 "));
      return bits.join(" \u00b7 ");
    }
    if (/page/.test(l)) return state.known.pages || "";
    if (/deadline|date/.test(l)) return state.known.date || "";
    if (/budget|cost/.test(l)) return state.known.budget || "";
    if (/title|logo|name/.test(l)) return state.known.title || state.known.logo || "";
    if (/purpose|goal|action/.test(l)) return state.known.purpose || "";
    if (/business|type/.test(l)) return state.known.title || state.detectedArch || "";
    if (/audience/.test(l)){
      var au = confirmed.filter(function(i){ return /^Audience:/.test(i.text); })[0];
      return au ? au.text.replace(/^Audience:\s*/, "") : "";
    }
    if (/feature/.test(l)) return confirmed.length ? confirmed[0].text : "";
    return "";
  }
  var crit = (Array.isArray(critRaw) ? critRaw : []).map(function(c){
    if (!c || typeof c !== "object") return null;
    var label = String(c.criterion || c.label || c.name || "").trim();
    if (!label) return null;
    var proof = criteriaProof(label);
    var stated = (!!(c.stated || c.pass || c.met) && evidenceValid(c.evidence, evidenceText)) || !!proof;
    var ev = evidenceValid(c.evidence, evidenceText) ? c.evidence : proof;
    return {status: stated ? "pass" : "missing", label:label,
            evidence: stated ? "“" + ev + "”" : "Not stated — becomes an Ask question."};
  }).filter(Boolean);
  var csProof = criteriaProof("Colours / style");
  if (csProof && !crit.some(function(r){ return isColourStyleLabel(r.label); }))
    crit.push({status:"pass", label:"Colours / style",
               evidence:"\u201c" + csProof + "\u201d"});
  if (crit.length) state.aiCriteria = crit;

  [unclear, missing].forEach(function(list){
    list.forEach(function(it){
      if (/jaldi|asap|urgent|turant/i.test(it.q || "") &&
          /what should that look like|reference site/i.test(it.q || ""))
        it.q = "By what exact date do you need this live? Urgency words tell us it is urgent, not when.";
    });
  });
  unclear = unclear.filter(function(it){
    var probe = String(it.text || "") + " " + String(it.q || "");
    if (isFalseContradictionClaim(probe, evidenceText)) return false;
    if (/rejected|do not include|nahi chahiye|not wanted/i.test(probe) &&
        FEATURE_ALIASES.some(function(pair){
          return pair[1].some(function(a){
            return probe.toLowerCase().indexOf(a) !== -1; }) &&
            isFalseRejectedClaim(pair[0], evidenceText);
        })) return false;
    return true;
  });
  confirmed = sanitizeColourItems(confirmed);
  var splitFix = sanitizeStyleSplit(
    {confirmed:confirmed, unclear:unclear, missing:missing}, text);
  confirmed = splitFix.confirmed; unclear = splitFix.unclear;
  missing = splitFix.missing;
  var dd=dedupeVerdictLists(confirmed,unclear,missing);
  confirmed=dd.confirmed; unclear=dd.unclear; missing=dd.missing;
  state.rejected=[...new Set((state.rejected||[]).map(function(r){
    return /ordering/.test(r)?"online ordering":r;}))];
  state.items = {confirmed:confirmed, unclear:unclear, missing:missing};
  $("detectNote").textContent = "";
  if (isRescan){
    markAnsweredItems();
    state.scannedAnswersKey = answerRecordsKey(state.answerRecords);
  }
  renderXray(); renderCats();
  /* v83: save to Saved briefs at verdict time + last-verdict
     marker for refresh restore (preview save updates it later). */
  try{ saveVerdictToSavedBriefs(); }catch(e){}
  if (typeof window.__BRIEFREADY_REFRESH_APPROVAL_SCOPE__ === "function")
    window.__BRIEFREADY_REFRESH_APPROVAL_SCOPE__("debrief");
  if (isRescan && opts.prevClarity != null && state.clarity !== null){
    state.lastRescan = {
      from: opts.prevClarity, to: state.clarity,
      delta: state.clarity - opts.prevClarity,
      count: opts.answerCount || state.answerRecords.length
    };
    state.rescanCount = (state.rescanCount || 0) + 1;
    $("detectNote").textContent += " Rescan clarity " +
      state.lastRescan.from + " \u2192 " + state.lastRescan.to +
      " (" + clarityDeltaText(state.lastRescan.delta) + ").";
    renderClarityDelta();
    syncRescanBtn();
  }
  var av = currentArchVar(); buildCorrected(av.arch, av.variant);
  renderPreview(true);
  refreshApprovalScopeSoon(isRescan ? "rescan" : "debrief-applied");
  $("verdict").scrollIntoView({behavior:"smooth", block:"start"});
  return layout;
}

/* ============ API-key-first gate + analysing state =====================
   Every Debrief click FIRST checks GET /api/analyze. Only a
   {ok:true, keyConfigured:true} answer lets the 4.5s analysing screen and
   the fresh POST happen. Any failure stops here with a clear error and an
   empty preview — no local verdict/preview/corrected prompt is rendered
   as a substitute, ever. Only the latest click renders. */
var analyseRunId = 0, analyseTimers = [];
/* Reliability: exactly one debrief at a time. analyseInFlight guards
   double-clicks / Ctrl+Enter / sample clicks while a run is live;
   analyseAbort lets Clear (or the overlay Cancel) stop the actual
   request; analyseRetrying keeps the step text on the retry message. */
var analyseInFlight = false, analyseAbort = null, analyseRetrying = false;
function finishAnalyse(runId){
  if (runId !== analyseRunId) return; /* superseded/cancelled frees nothing */
  analyseInFlight = false; analyseAbort = null; analyseRetrying = false;
  renderGate(); /* re-enable Debrief if the prompt still passes */
  if (typeof syncRescanBtn === "function") syncRescanBtn();
}
function retryWait(ms){
  return new Promise(function(resolve){ setTimeout(resolve, ms); });
}
function clearAnalyseTimers(){
  analyseTimers.forEach(function(t){ clearTimeout(t); clearInterval(t); });
  analyseTimers = [];
}
function hideAnalysing(){
  /* v79: completed/cancelled progress leaves NOTHING behind — the
     modal is hidden + inert (Cancel unreachable), progress resets
     to 0, and no "100%" frame lingers over the verdict. */
  clearAnalyseTimers();
  var fillEl = $("analyseFill");
  if (fillEl){
    fillEl.classList.remove("indeterminate");
    fillEl.style.transition = "none"; fillEl.style.width = "0%";
  }
  var pctEl = $("analysePct");
  if (pctEl) pctEl.textContent = "0%";
  var suffixEl = $("analysePctSuffix");
  if (suffixEl) suffixEl.textContent = " \u00b7 confirmed \u00b7 unclear \u00b7 missing";
  var barEl = $("analyseBar");
  if (barEl){
    barEl.setAttribute("aria-valuenow", "0");
    barEl.removeAttribute("aria-valuetext");
  }
  var cancelEl = $("analyseCancelBtn");
  if (cancelEl) cancelEl.disabled = true;
  var box = $("analysing");
  if (box){
    box.classList.remove("show");
    box.setAttribute("aria-hidden", "true");
    box.hidden = true;
    try{ box.inert = true; }catch(e){}
    box.setAttribute("inert", "");
  }
  document.body.style.overflow = "";
}
function analysisError(kind, detail, extra){
  var e = new Error(detail || kind);
  e.kind = kind;
  if (extra){
    if (extra.status != null) e.status = extra.status;
    if (extra.upstreamStatus != null) e.upstreamStatus = extra.upstreamStatus;
    e.detail = extra.detail || "";
    e.hint = extra.hint || "";
  }
  return e;
}
/* This flow is AI-only with no local fallback, so a backend message must
   never suggest falling back to one — strip that phrase (older backends
   appended it to their error string) and keep the rest verbatim. */
function cleanBackendText(s){
  return String(s == null ? "" : s)
    .replace(/\s*;\s*use (?:the )?local engine\b\.?/gi, "")
    .replace(/\buse (?:the )?local engine\b\.?/gi, "")
    .replace(/\s{2,}/g, " ").trim();
}
/* Backend JSON errors carry {error, detail, hint, status}. Surface the
   HTTP status plus detail and hint verbatim instead of hiding them behind
   the generic error string. Only an explicitly missing key is "key" —
   a rejected key (401) or credits issue (402) is a failed debrief whose
   detail/hint must be shown, not a "configure the key" message. */
function backendAnalysisError(r, data, body){
  var errText = cleanBackendText(data && typeof data.error === "string" ? data.error : "");
  var detail = cleanBackendText(data && (data.detail || data.message));
  var hint = cleanBackendText(data && data.hint);
  var upstream = data && data.status != null && String(data.status) !== String(r.status)
    ? data.status : null;
  var keyMissing = !!(data && data.keyConfigured === false) ||
    /ADAPTION_API_KEY not set|not configured/i.test(errText + " " + detail);
  /* Backend gibberish rejection (400): surface its proper-prompt
     message as-is, never as a generic failure, and never retry it. */
  var gibberish = !!(data && (data.gibberish === true ||
    data.code === "gibberish" || data.code === "proper_prompt")) ||
    /proper prompt|proper client message|not a real (client )?message/i
      .test(errText + " " + detail);
  if (gibberish && !keyMissing)
    return analysisError("gibberish",
      detail || errText || PROPER_PROMPT_MSG,
      {status:r.status, detail:detail || errText || PROPER_PROMPT_MSG,
       hint:hint});
  if (!detail && errText && !keyMissing) detail = errText;
  else if (detail && errText && detail !== errText && !keyMissing &&
           !/^(adaption request failed|analysis failed|analysis timed out)$/i.test(errText))
    detail = errText + " — " + detail;
  if (!detail && !hint && !keyMissing){
    var raw = cleanBackendText(String(body || "").replace(/<[^>]*>/g, " ")).slice(0, 300);
    detail = raw || "backend returned no error detail";
  }
  var head = "AI debrief failed (" + r.status +
    (upstream != null ? ", upstream " + upstream : "") + ")";
  var msg = keyMissing
    ? (errText || "backend reports keyConfigured:false") + " (" + r.status + ")"
    : head + (detail ? ": " + detail : "") + (hint ? " " + hint : "");
  return analysisError(keyMissing ? "key" : "failed", msg,
    {status:r.status, upstreamStatus:upstream, detail:detail, hint:hint});
}
function checkBackendHealth(){
  var ctrl = ("AbortController" in window) ? new AbortController() : null;
  var timer = ctrl ? setTimeout(function(){ ctrl.abort(); }, 8000) : null;
  function done(){ if (timer) clearTimeout(timer); }
  return fetch("/api/analyze", {
    method:"GET",
    cache:"no-store",
    headers:{"Accept":"application/json"},
    signal: ctrl ? ctrl.signal : undefined
  }).then(function(r){
    return r.text().then(function(body){
      done();
      var data = null;
      try{ data = JSON.parse(body); }catch(e){}
      if (data && data.keyConfigured === false)
        throw analysisError("key", "AI is not switched on yet (" + r.status + ")");
      if (r.ok && data && data.ok === true && data.keyConfigured === true)
        return data;
      throw analysisError("unreachable",
        "AI could not be reached (" + r.status + ")", {status:r.status});
    });
  }, function(err){
    done();
    throw analysisError("unreachable",
      err && err.name === "AbortError" ? "AI check timed out" : "AI unreachable",
      {status:0});
  });
}
/* The pre-flight check gets the same resilience as the debrief POST:
   a network drop / timeout / 5xx retries twice (1.5s, 3s backoff)
   instead of killing the run before it starts. A missing key or a
   404 (no backend here) fails immediately — retrying cannot fix it. */
function checkBackendHealthWithRetry(runId, n){
  n = n || 1;
  return checkBackendHealth().then(null, function(err){
    if (runId !== analyseRunId) throw err;
    var retryable = err && err.kind === "unreachable" &&
      (err.status === 0 || err.status >= 500);
    if (!retryable || n >= 3) throw err;
    var status = $("aiStatus");
    status.className = "checking";
    status.innerHTML = "<b>Connection hiccup — retrying (" + (n + 1) +
      "/3)…</b>";
    return retryWait(n === 1 ? 1500 : 3000).then(function(){
      if (runId !== analyseRunId) throw err;
      return checkBackendHealthWithRetry(runId, n + 1);
    });
  });
}
function showAnalysisError(err, text, opts){
  var kind = (err && err.kind) || "failed";
  var saidDetail = cleanBackendText(err && err.detail);
  var saidHint = cleanBackendText(err && err.hint);
  var said = (saidDetail || saidHint)
    ? " Detail" + (err && err.status != null ? " (" + err.status + ")" : "") +
      ": " + [saidDetail, saidHint].filter(Boolean).join(" ")
    : "";
  var detail = (!said && err && err.message)
    ? " (" + cleanBackendText(err.message) + ")" : "";
  var short, html, toastMsg;
  if (kind === "gibberish"){
    var properMsg = saidDetail || PROPER_PROMPT_MSG;
    short = properMsg + " Nothing was guessed and no preview was generated.";
    html = "<b>" + esc(properMsg) + "</b> Nothing was guessed and no " +
      "preview was generated — fix the message above, then press Debrief.";
    toastMsg = "Please use a proper prompt / client message — nothing was sent for a preview.";
  } else if (kind === "key"){
    short = "AI isn’t switched on yet — analysis stopped." + said;
    html = "<b>AI isn’t switched on yet — analysis stopped.</b> " +
      "Once it’s switched on, press Debrief again" + esc(detail) + esc(said) +
      ". Nothing was guessed and no preview was made.";
  } else if (kind === "unreachable"){
    short = "AI couldn’t be reached — analysis stopped." + said;
    html = "<b>AI couldn’t be reached — analysis stopped.</b>" +
      esc(detail) + esc(said) + ". Check your connection and press Debrief again. " +
      "Nothing was guessed and no preview was made.";
  } else {
    var head = "AI debrief failed" + (err && err.status != null
      ? " (" + err.status +
        (err.upstreamStatus != null ? ", upstream " + err.upstreamStatus : "") + ")"
      : "");
    var d = saidDetail, h = saidHint;
    if (!d && !h && err && err.message && err.message !== "failed")
      d = cleanBackendText(err.message);
    short = head + (d || h ? ": " + [d, h].filter(Boolean).join(" ") : ".") +
      " Nothing was guessed. Press Debrief again for a fresh AI reading.";
    html = "<b>" + esc(head) + (d || h ? ":" : ".") + "</b>" +
      (d ? " " + esc(d) : "") + (h ? " " + esc(h) : "") +
      " Nothing was guessed. Press Debrief again for a fresh AI reading.";
    toastMsg = head + " — nothing was guessed. See the message above for detail.";
  }
  var keepPrevious = state.analyzed &&
    (state.briefText === text || !!(opts && opts.isRescan));
  state.analysisError = short;
  if (!keepPrevious){
    /* Stale or local-looking results must not sit under a new prompt:
       verdict, corrected prompt and preview return to their empty states.
       The typed/sample prompt itself stays in the box. */
    resetAnalysisToEmpty(true);
  }
  var status = $("aiStatus");
  status.className = "error";
  status.innerHTML = html + (opts && opts.isRescan
    ? " Your previous verdict and answers below are unchanged \u2014 Rescan stays enabled so you can retry."
    : keepPrevious
      ? " Your previous AI debrief below is unchanged."
      : " The preview stays empty until AI answers.");
  $("analyzeBtn").textContent = keepPrevious ? "Debrief again with AI →" : "Debrief with AI →";
  renderGate(); /* never leave Debrief disabled after an error */
  if (typeof syncRescanBtn === "function") syncRescanBtn();
  errorToast(short);
}
function hasAiContent(data){
  var b = (data && (data.brief || data.result || data)) || {};
  return ["confirmed","unclear","missing","features","unknowns","questions"].some(function(k){
    return Array.isArray(b[k]) && b[k].length > 0;
  });
}
function analyzeWithLoading(opts){
  opts = opts || {};
  if (analyseInFlight){
    toast("A debrief/rescan is already running — let it finish, or cancel it first.");
    return;
  }
  var text = opts.textOverride || effectiveBriefText();
  if (!opts.isRescan && text.length > MAX_BRIEF_CHARS){
    toast("Brief is over " + MAX_BRIEF_CHARS.toLocaleString() +
      " characters — trim it first; nothing is cut silently."); return; }
  if (!opts.isRescan && !isUsableRequest(text).usable){
    /* Gibberish never reaches the API (no credits, no preview, and
       reference styles are not fetched/applied for it either). */
    toast(isUsableRequest(text).gibberish ? PROPER_PROMPT_MSG
      : "The gate has not passed yet — add more detail first.");
    return;
  }
  analyseInFlight = true;
  window.__BRIEFREADY_BRIEF_TOUCHED__ = true;
  if (!opts.isRescan){
    /* v82: unconditional — no matching logic, every fresh debrief
       starts with approval/baseline/scope cleared (archived to
       history for its own saved verdict). Rescan keeps approval. */
    state.exactClarity = null;
    if (typeof window.__BRIEFREADY_FORCE_CLEAR_APPROVAL__ === "function")
      try{ window.__BRIEFREADY_FORCE_CLEAR_APPROVAL__("debrief-start"); }catch(e){}
    refreshApprovalScopeSoon("debrief-start");
  }
  $("analyzeBtn").disabled = true;
  var runId = ++analyseRunId;
  hideAnalysing(); /* clear any stale analysing screen */
  /* "Fetch this style from the attached link": visit reference links
     server-side in parallel with the API-key check, so the recreated
     style is ready when the preview renders. */
  maybeFetchRefStylesForPrompt(text);
  var status = $("aiStatus");
  status.className = "checking";
  status.innerHTML = opts.isRescan
    ? "<b>AI is rescanning your verdict…</b> Original prompt + " +
      (opts.answerCount || state.answerRecords.length) + " client answers."
    : "<b>AI is checking your brief…</b>";
  $("analyzeBtn").textContent = opts.isRescan ? "Rescanning…" : "Checking…";
  if (typeof syncRescanBtn === "function") syncRescanBtn();
  checkBackendHealthWithRetry(runId).then(function(){
    if (runId !== analyseRunId) return; /* cancelled while checking */
    var expectedBrief = opts.expectedBrief != null ? opts.expectedBrief : text;
    if (effectiveBriefText() !== expectedBrief){
      status.className = "";
      status.innerHTML = "Prompt changed while AI was checking — press <b>Debrief with AI</b> to analyse the new text.";
      $("analyzeBtn").textContent = "Debrief with AI →";
      finishAnalyse(runId);
      return;
    }
    startAiDebrief(text, runId, opts);
  }, function(err){
    if (runId !== analyseRunId) return; /* cancelled while checking */
    /* Finish first: showAnalysisError resets state and bumps the run
       id, which would make finishAnalyse a no-op and leave the Debrief
       button disabled forever after a health-check failure. */
    finishAnalyse(runId);
    showAnalysisError(err, text, opts);
  });
}

function startAiDebrief(text, runId, opts){
  opts = opts || {};
  var bothAttachments = attachedImagesChoice();
  var imageChoice = bothAttachments.image || bothAttachments.logo;
  bothAttachments.references.forEach(function(c){
    if (c.ref && !c.ref.imageStyleTouched) c.ref.imageStyleApplied = true;
  });
  var attachmentNames = attachmentSummary(bothAttachments.images);
  document.body.setAttribute("data-image-role",
    bothAttachments.images.map(function(c){ return c.role; }).join(","));
  var runSeed = makeRunSeed();
  var runNo = allocateRunNo(); /* v79: unique across reloads */
  document.body.setAttribute("data-ai-runs", String(runNo));
  var status = $("aiStatus");
  status.className = "";
  status.setAttribute("data-run-seed", runSeed);
  status.innerHTML = (opts.isRescan
    ? "<b>AI rescan run #" + runNo + "…</b> Re-reading the original prompt plus " +
      (opts.answerCount || state.answerRecords.length) +
      " client answers — clarity is re-scored from scratch and can go up or down, then AI designs a brand-new preview."
    : "<b>AI debrief run #" + runNo + "…</b> Reading it fresh — " +
      "same prompt or not, this is a new reading, and AI designs a brand-new preview after it.") +
    (attachmentNames
      ? " Attached: " + esc(attachmentNames) + " — all sent together."
      : "");
  $("analyzeBtn").textContent = opts.isRescan ? "Rescanning with AI…" : "Debriefing with AI…";

  var box = $("analysing"), fill = $("analyseFill"), pct = $("analysePct"),
      step = $("analyseStep"), bar = $("analyseBar");
  var steps = [
    attachmentNames
      ? "Sending the prompt + attached " + attachmentNames +
        " to AI for a fresh reading…"
      : "Sending to AI…",
    "Reading word by word…",
    "Sorting confirmed · unclear · missing…",
    "Checking completeness… then designing preview"
  ];
  var dots = box.querySelectorAll(".a-dots i");
  clearAnalyseTimers();
  box.hidden = false;
  try{ box.inert = false; }catch(e){}
  box.removeAttribute("inert");
  var cancelBtn = $("analyseCancelBtn");
  if (cancelBtn) cancelBtn.disabled = false;
  box.classList.add("show"); box.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  step.textContent = steps[0];
  dots.forEach(function(d){ d.classList.remove("on"); });
  if (dots[0]) dots[0].classList.add("on");
  fill.classList.remove("indeterminate");
  fill.style.transition = "none"; fill.style.width = "0%";
  var pctSuffix = $("analysePctSuffix");
  if (pctSuffix) pctSuffix.textContent = " · confirmed · unclear · missing";
  pct.textContent = "0%"; bar.setAttribute("aria-valuenow", "0");
  bar.removeAttribute("aria-valuetext");
  /* Honest progress: the fake bar eases to 85% over ~18s, then stops
     pretending — it switches to an animated indeterminate bar plus a
     real elapsed timer. It never sits frozen at a fake percentage
     (the old bar hit 92% in 4.5s and sat there for a minute). */
  var started = Date.now(), MIN_MS = 4500, FAKE_MS = 18000,
      indeterminate = false;
  var pctTimer = setInterval(function(){
    var elapsed = Date.now() - started;
    if (elapsed < FAKE_MS){
      var t = elapsed / FAKE_MS;
      var p = Math.min(85, Math.round(85 * (1 - Math.pow(1 - t, 2))));
      fill.style.width = p + "%";
      pct.textContent = p + "%"; bar.setAttribute("aria-valuenow", String(p));
    } else {
      if (!indeterminate){
        indeterminate = true;
        fill.classList.add("indeterminate");
        fill.style.width = "";
        if (pctSuffix) pctSuffix.textContent = "";
        bar.removeAttribute("aria-valuenow");
      }
      var secs = Math.floor(elapsed / 1000);
      pct.textContent = "AI is reading… " + secs +
        "s elapsed (usually 20–60s)";
      bar.setAttribute("aria-valuetext", pct.textContent);
    }
  }, 90);
  analyseTimers.push(pctTimer);
  steps.slice(1).forEach(function(txt, i){
    analyseTimers.push(setTimeout(function(){
      if (runId !== analyseRunId || analyseRetrying) return;
      step.textContent = txt;
      if (dots[i + 1]) dots[i + 1].classList.add("on");
      if (i === 2) dots.forEach(function(d){ d.classList.add("on"); });
    }, MIN_MS * (i + 1) / steps.length));
  });
  analyseTimers.push(setTimeout(function(){
    if (runId === analyseRunId && !analyseRetrying)
      step.textContent = "AI is still reading — this usually takes 20–60 seconds…";
  }, FAKE_MS));
  if (box.focus) box.focus({preventScroll:true});

  var payload = {text:text, runSeed:runSeed};
  /* The debrief must complete: a network drop, timeout or 502/504
     retries automatically (up to 3 attempts total, 1.5s then 3s
     backoff) with the SAME prompt and image. Only after every attempt
     fails does the error show. A missing key / 4xx / empty debrief is
     not retried. Clear/Cancel aborts the live attempt and the run-id
     checks stop any retry or stale result from landing. */
  function attemptAnalyse(n){
    if (runId !== analyseRunId) return Promise.resolve({cancelled:true});
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    analyseAbort = ctrl;
    /* 65s: past the backend's own 60s cap, so the browser never cuts a
       slow model off mid-reading (the old 30s text limit did exactly
       that) — the backend answers, or its clean 502 triggers a retry. */
    var abortTimer = ctrl ? setTimeout(function(){ ctrl.abort(); }, 65000) : null;
    return fetch("/api/analyze", {
      method:"POST",
      cache:"no-store",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function(r){
      return r.text().then(function(body){
        var data = null;
        try{ data = JSON.parse(body); }catch(e){}
        if (!r.ok || !data || typeof data !== "object" || data.error)
          throw backendAnalysisError(r, data, body);
        if (!hasAiContent(data))
          throw analysisError("failed",
            "AI returned an empty debrief — no preview generated",
            {status:r.status, detail:"AI returned an empty debrief — no preview generated"});
        return data;
      });
    }).then(function(data){
      if (abortTimer) clearTimeout(abortTimer);
      return {data:data};
    }, function(err){
      if (abortTimer) clearTimeout(abortTimer);
      if (runId !== analyseRunId) return {cancelled:true}; /* Clear pressed */
      var retryable = !(err && err.kind === "key") &&
        (!(err && err.kind) || (err.status != null && err.status >= 500));
      if (retryable && n < 3){
        analyseRetrying = true;
        step.textContent = "Connection hiccup — retrying (" + (n + 1) +
          "/3)… same prompt, same images.";
        status.innerHTML = "<b>Connection hiccup — retrying (" + (n + 1) +
          "/3)…</b> Same prompt, same images — nothing is lost.";
        return retryWait(n === 1 ? 1500 : 3000).then(function(){
          if (runId !== analyseRunId) return {cancelled:true};
          analyseRetrying = false;
          step.textContent = "Reading word by word…";
          return attemptAnalyse(n + 1);
        });
      }
      analyseRetrying = false;
      if (err && err.kind) return {error:err};
      var netMsg = err && err.name === "AbortError"
        ? "AI request timed out" : "AI request failed";
      return {error:analysisError("failed", netMsg, {detail:netMsg})};
    });
  }
  var request = prepareImagesPayload(bothAttachments.images).then(function(images){
    if (images.length){
      payload.images = images;
      var legacy = preparedFromImages(images);
      if (legacy.image){
        payload.image = legacy.image;
        payload.imageRole = legacy.imageRole;
      }
      if (legacy.logo) payload.logo = legacy.logo;
    }
    return attemptAnalyse(1);
  }, function(err){
    var msg = (err && err.message) ||
      "Attached images could not be prepared for the AI";
    return {error:analysisError("failed", msg, {detail:msg})};
  });
  var minWait = new Promise(function(resolve){ setTimeout(resolve, MIN_MS); });

  Promise.all([request, minWait]).then(function(results){
    if (runId !== analyseRunId) return; /* cancelled: nothing lands */
    finishAnalyse(runId);
    hideAnalysing(); /* v79: no completed-progress/Cancel leftover */
    var outcome = results[0];
    if (outcome.data){
      $("analyzeBtn").textContent = "Debrief again with AI →";
      applyAiBrief(outcome.data, text, runSeed, runNo, imageChoice, opts);
      /* Prompt leaves the box; original stays in state for verdict,
         preview, saved briefs, answers/rescan and approval. For a
         rescan the box was already empty and stays empty. */
      clearPromptBoxAfterDebrief(opts.isRescan
        ? (state.originalBriefText || text) : text);
      refreshApprovalScopeSoon("debrief-done");
      /* Preview gate: gibberish / no confirmed facts => no preview
         call at all; the popup (requestAiPreview) shows why. */
      var previewBlocked = previewBlockReason();
      status.className = "";
      status.innerHTML = (opts.isRescan
        ? "<b>AI rescan done \u2713 run #" + runNo + "</b>" +
          (state.lastRescan
            ? " — clarity " + state.lastRescan.from + " \u2192 " +
              state.lastRescan.to + " (" +
              clarityDeltaText(state.lastRescan.delta) + ")"
            : "")
        : "<b>AI debrief done \u2713 run #" + runNo + "</b>") +
        (attachmentNames
          ? " — attached " + esc(attachmentNames) + " shown to the AI"
          : "") +
        ". Prompt cleared from the box — the verdict below keeps it." +
        (previewBlocked
          ? " <b>Preview not generated</b> — " + esc(previewBlocked)
          : " <b>AI is designing your preview…</b> — watch the popup at the " +
            "bottom right; See preview opens the design in a new tab. " +
            "Facts and colours stay true to the prompt.");
      if (previewBlocked) errorToast("Preview not generated — " + previewBlocked);
      toast(previewBlocked
        ? "Debrief done — preview not generated (see error above)."
        : opts.isRescan && state.lastRescan
        ? "Rescan done — clarity " + state.lastRescan.from + " \u2192 " +
          state.lastRescan.to + " (" + clarityDeltaText(state.lastRescan.delta) +
          "). AI is designing a fresh preview…"
        : "AI debrief done (run #" + runNo + ") — AI is designing your preview…");
      /* Automatic AI preview: brief JSON + same runSeed + same labelled
         images. Debrief results are already visible above it. */
      requestAiPreview({auto:true, seed:runSeed, runNo:runNo,
                        imagesData:payload.images || null,
                        imageDataUrl:payload.image || null});
    } else {
      showAnalysisError(outcome.error, text, opts);
    }
  });
}

/* ============ Wiring: analyze, overrides, keyboard ============ */
function onManualOverride(){
  if (state.analyzed){
    state.approved = false;
    state.previewStale = true;
    /* Picking a type/style yourself answers that confirm question —
       it is your choice, still labelled as such in the prompt. */
    state.items.unclear.forEach(function(i){
      if (i.key === "site-type" && $("archSel").value){ i.done = true; state.manualType = true; }
      if (i.key === "style" && $("varSel").value){ i.done = true; state.manualStyle = true; }
    });
    var av = currentArchVar();
    $("detectNote").textContent = "AI debrief — please confirm: " +
      (state.detectedArch || "site type to confirm") + " · " + state.detectedVar +
      " style (your manual override is active)";
    renderCats();
    buildCorrected(av.arch, av.variant);
  }
  renderPreview(true);
}
$("archSel").addEventListener("change", onManualOverride);
$("varSel").addEventListener("change", onManualOverride);
$("analyzeBtn").addEventListener("click", analyzeWithLoading);
/* v82: exact saved clarity holds only until the user edits/ticks/
   answers — then clarity recomputes live again. */
["verdict","ask"].forEach(function(id){
  var sec = $(id); if (!sec) return;
  ["change","input"].forEach(function(ev){
    sec.addEventListener(ev, function(){
      if (!state.__reopeningSnapshot) state.exactClarity = null;
    }, true);
  });
});
/* v76 two clears, side by side:
   - "Clear (prompt only)" (left): ONLY the prompt box + any hidden
     voice transcript. Attachments, references, client name, voice
     file/player, verdict, preview, answers, approval and scope all
     stay exactly as they are. Live Speak dictation is stopped so
     the clear sticks.
   - "Clear" (main): EVERYTHING in this session — prompt, client
     name, attachments, references, voice/hidden transcript/player,
     verdict, preview/edit box, answers, approval link/import,
     scope input/result, WhatsApp/intake text and the saved-briefs
     search. Running debrief/preview/voice work is cancelled. Only
     the Saved briefs library and the theme stay (device history /
     preference, stated in the toast). No Undo: a partial restore
     would resurrect an inconsistent half-session. */
function clearPromptOnly(){
  window.__BRIEFREADY_BRIEF_TOUCHED__ = true;
  if (typeof window.__BRIEFREADY_STOP_MIC__ === "function")
    try{ window.__BRIEFREADY_STOP_MIC__(); }catch(e){}
  var hadBox = !!($("brief") && $("brief").value.trim());
  var hadHidden = !!hiddenTranscriptText();
  if ($("brief")) $("brief").value = "";
  clearHiddenTranscript("prompt-only");
  /* Emptying the box must not wipe a verdict on screen: the verdict
     keeps its original brief internally. */
  if (state.analyzed) state.promptClearedAfterDebrief = true;
  if (typeof hideNewEntryPopup === "function") hideNewEntryPopup(true);
  clearStaleWhatsAppStatus();
  renderGate();
  syncClearButtons();
  refreshApprovalScopeSoon("prompt-only-clear");
  toast(hadBox || hadHidden
    ? "Prompt cleared — everything else kept."
    : "Prompt box is already empty — everything else kept.");
  if ($("brief")) $("brief").focus();
}
function clearEverything(){
  window.__BRIEFREADY_BRIEF_TOUCHED__ = true;
  try{ localStorage.setItem("briefready-last-verdict-v1",
    JSON.stringify({cleared:true, at:new Date().toISOString()})); }catch(e){}
  window.__BRIEFREADY_PENDING_APPROVAL_RESTORE__ = null;
  /* final-features owns voice/mic/recorder + approval/scope/intake
     session state; clearSessionEntriesOnLoad owns the rest. Both
     cancel in-flight runs so nothing lands after the clear. */
  if (typeof window.__BRIEFREADY_CLEAR_SESSION__ === "function")
    try{ window.__BRIEFREADY_CLEAR_SESSION__(); }catch(e){}
  clearSessionEntriesOnLoad();
  if (typeof renderAttachThumbs === "function") renderAttachThumbs();
  if (typeof renderRefs === "function") renderRefs();
  renderCats();
  renderGate();
  syncClearButtons();
  refreshApprovalScopeSoon("clear-all");
  toast("Cleared everything — Saved briefs and theme kept.");
  if ($("brief")) $("brief").focus();
}
$("clearBtn").addEventListener("click", clearEverything);
var clearPromptBtnEl = $("clearPromptBtn");
if (clearPromptBtnEl)
  clearPromptBtnEl.addEventListener("click", clearPromptOnly);
var analyseCancelBtn = $("analyseCancelBtn");
if (analyseCancelBtn) analyseCancelBtn.addEventListener("click", function(){
  if (state.analyzed){
    /* Cancel during a rescan/re-debrief: stop the run, keep the
       previous verdict and every answer on record. */
    analyseRunId++;
    if (analyseAbort){ try{ analyseAbort.abort(); }catch(e){} analyseAbort = null; }
    analyseInFlight = false; analyseRetrying = false;
    hideAnalysing();
    renderGate();
    if (typeof syncRescanBtn === "function") syncRescanBtn();
    var st = $("aiStatus");
    st.className = "";
    st.innerHTML = "<b>Cancelled.</b> Your previous verdict and answers below are unchanged \u2014 Rescan stays enabled if answers are waiting.";
    toast("Cancelled — previous verdict and answers kept.");
    return;
  }
  resetAnalysisToEmpty(); /* aborts + invalidates; prompt text stays */
  renderGate();
  var status = $("aiStatus");
  status.className = "";
  status.innerHTML = "<b>Debrief cancelled.</b> Your prompt is still here — " +
    "press <b>Debrief with AI</b> when you’re ready. Nothing was guessed.";
  toast("Debrief cancelled — prompt kept, nothing landed.");
  $("brief").focus();
});
window.__BRIEFREADY_MAIN_WIRED__ = true;
$("brief").addEventListener("focus", function(){
  /* A stale ready/error preview popup never sits over Debrief while
     the user is starting a new prompt (reopen it from Saved briefs). */
  if (state.analyzed && previewState().status !== "loading" &&
      $("previewPopup") && !$("previewPopup").hidden){
    previewPopupDismissedKey = previewPopupKey();
    renderPreviewPopup();
  }
});
$("brief").addEventListener("input", function(){
  try {
    /* v79: new typing/pasting supersedes a WhatsApp-clean success.
       (Clean itself sets that success AFTER firing input, so it
       is never cleared by its own event.) */
    clearStaleWhatsAppStatus();
    renderGate();
    if (typeof renderAttachThumbs === "function") renderAttachThumbs();
    if (!$("brief").value.trim() && state.analyzed &&
        !state.promptClearedAfterDebrief && !hiddenTranscriptText())
      resetAnalysisToEmpty();
    else scheduleNewEntryCheck("brief");
  } catch (err) {
    var text = $("brief").value || "";
    var words = text.trim() ? text.trim().split(/\s+/).length : 0;
    var count = $("charCount");
    if (count) count.textContent = text.length + " characters \u00b7 " + words + " words";
  }
});
/* Pasting into the brief box (e.g. the client's answers) changes the
   input data at once — the new-entry popup offers a fresh debrief
   without waiting for the typing debounce. */
$("brief").addEventListener("paste", function(){
  scheduleNewEntryCheck("brief", 60);
});
document.addEventListener("keydown", function(e){
  var tag = (document.activeElement || {}).tagName;
  var typing = tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT";
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter"){ e.preventDefault(); analyzeWithLoading(); }
  else if (e.key === "Escape" && state.editingId != null){
    /* Esc cancels an edit first — it only clears the brief when
       nothing is being edited. */
    var editId = state.editingId;
    state.editingId = null; renderCats();
    var back = document.querySelector('[data-edit="' + editId + '"]');
    if (back) back.focus();
  }
  else if (e.key === "/" && !typing){ e.preventDefault();
    if (typeof expandSamples === "function") expandSamples();
    var dr = $("samplesPanel"); if (dr) dr.scrollIntoView({behavior:"smooth",block:"center"});
    var first = document.querySelector(".sample-btn"); if (first) setTimeout(function(){ first.focus(); }, 350); }
  else if (e.key === "Escape" && document.activeElement === $("brief")){
    clearPromptOnly();
  }
});

/* ============ Premium intro: animation -> button -> scanner ============
   The intro is the front page on every fresh load. HARD RULE: when intro
   + Start button markup exists, nothing here hides, removes or aria-hides
   it except the explicit Start click completing. Errors and failed
   visibility checks only repair its critical inline styles and, as a
   last resort, unlock the app's inert state while leaving the intro
   visible and clickable. App inert/aria-hidden applies only while the
   intro is actually visible, so Start is always in the a11y tree. */
(function(){
  var intro = $("intro"), startBtn = $("startBtn"), logoBtn = $("logoBtn"), brief = $("brief");
  var appParts = [document.querySelector("header.nav"), document.querySelector("main.wrap")].filter(Boolean);
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var ready = false, entered = false, leaving = false, readyTimer = null;

  function warn(msg, err){ /* production: silent - recovery UI carries the message */ }
  function setAppInert(on){
    appParts.forEach(function(el){
      if (!el) return;
      try { el.inert = !!on; } catch (e) { /* attribute below still applies */ }
      if (on){ el.setAttribute("inert", ""); el.setAttribute("aria-hidden", "true"); }
      else { el.removeAttribute("inert"); el.removeAttribute("aria-hidden"); }
    });
  }
  function ensureBriefUsable(focus){
    if (!brief) return;
    brief.disabled = false;
    brief.readOnly = false;
    brief.removeAttribute("disabled");
    brief.removeAttribute("readonly");
    if (brief.tabIndex < 0) brief.tabIndex = 0;
    if (focus){
      var focusBrief = function(){
        try { brief.focus({preventScroll:true}); }
        catch (e) { try { brief.focus(); } catch (e2) { /* typing still works on tap/click */ } }
      };
      focusBrief();
      /* Refocus once the curtain has lifted if focus fell back to body. */
      setTimeout(function(){
        if (!document.body.classList.contains("intro-open") &&
            (document.activeElement === document.body || document.activeElement === startBtn)) focusBrief();
      }, reduced.matches ? 0 : 460);
    }
  }
  function setCritical(el, prop, value){
    try { el.style.setProperty(prop, value, "important"); }
    catch (e) { el.style[prop] = value; }
  }
  /* Repair, never remove: critical inline styles make intro visibility
     independent of style.css load timing or staleness. */
  function showIntroCritical(){
    if (!intro || !startBtn) return false;
    intro.removeAttribute("hidden");
    intro.removeAttribute("aria-hidden");
    intro.classList.remove("leaving");
    setCritical(intro, "position", "fixed");
    setCritical(intro, "inset", "0");
    setCritical(intro, "z-index", "9999");
    setCritical(intro, "display", "flex");
    setCritical(intro, "flex-direction", "column");
    setCritical(intro, "visibility", "visible");
    setCritical(intro, "opacity", "1");
    setCritical(intro, "pointer-events", "auto");
    setCritical(intro, "background", "var(--bg,#faf6ef)");
    startBtn.removeAttribute("hidden");
    startBtn.removeAttribute("aria-hidden");
    startBtn.disabled = false;
    startBtn.removeAttribute("disabled");
    if (startBtn.tabIndex < 0) startBtn.removeAttribute("tabindex");
    setCritical(startBtn, "display", "inline-flex");
    setCritical(startBtn, "visibility", "visible");
    setCritical(startBtn, "opacity", "1");
    setCritical(startBtn, "pointer-events", "auto");
    return true;
  }
  /* Only ever called after an explicit Start click completes, or when
     the intro markup genuinely does not exist. */
  function hideIntroNow(){
    if (!intro) return;
    intro.classList.add("leaving", "ready", "settled");
    setCritical(intro, "pointer-events", "none");
    setCritical(intro, "visibility", "hidden");
    intro.setAttribute("aria-hidden", "true");
  }
  function unlockApp(reason, focusBrief, dismissIntro){
    var markupMissing = !intro || !startBtn;
    try {
      clearTimeout(readyTimer);
      if (dismissIntro || markupMissing){
        entered = true; leaving = false; ready = true;
        setAppInert(false);
        document.body.classList.remove("intro-open");
        document.body.classList.add("app-entered");
        hideIntroNow();
        ensureBriefUsable(!!focusBrief);
        if (!focusBrief && startBtn && document.activeElement === startBtn) startBtn.blur();
        window.__BRIEFREADY_INTRO_UNLOCKED__ = reason;
      } else {
        /* Markup exists: intro stays the visible, clickable front page.
           Inert applies only while it is actually visible. */
        entered = false; leaving = false;
        showIntroCritical();
        if (!window.__BRIEFREADY_SKIP_INTRO_RELOAD_HASH__ &&
          !/^#(scan|verdict|ask|prompt|saved|next|top)\/?$/.test(window.location.hash || ""))
        document.body.classList.add("intro-open");
        document.body.classList.remove("app-entered");
        setAppInert(introIsVisible());
        ensureBriefUsable(false);
        window.__BRIEFREADY_INTRO_APP_UNLOCKED__ = reason;
      }
    } catch (err) {
      warn("Intro unlock hit an error; unlocking app inert state, intro left in place unless Start was clicked.", err);
      try { setAppInert(false); } catch (e) { /* brief below still usable */ }
      if (dismissIntro || markupMissing){
        document.body.classList.remove("intro-open");
        document.body.classList.add("app-entered");
        hideIntroNow();
        ensureBriefUsable(!!focusBrief);
      } else {
        showIntroCritical();
        ensureBriefUsable(false);
      }
    }
  }
  function elementVisible(el){
    if (!el || !el.isConnected) return false;
    var style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" ||
        Number(style.opacity) === 0) return false;
    var rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }
  /* No hit-test / in-viewport requirement (see failsafe): a button below
     the fold or slow CSS must never read as a missing intro. */
  function introIsVisible(){
    if (!intro || !startBtn || startBtn.disabled) return false;
    return elementVisible(intro) && elementVisible(startBtn);
  }
  /* Settling never focuses the Start button: an auto-focused button turns
     a stray Space/Enter (scrolling, a leftover keypress) into an entry.
     The button is reached by Tab or pointer, on purpose. */
  function markReady(settle){
    if (!intro) return;
    if (ready){ if (settle) intro.classList.add("settled"); return; }
    ready = true;
    clearTimeout(readyTimer);
    intro.classList.add("ready");
    if (settle) intro.classList.add("settled");
  }
  function enterApp(){
    try {
      if (leaving) return;
      if (entered && !document.body.classList.contains("intro-open")){
        /* Already in the app — unless the intro is visibly covering it
           anyway (flags disagreeing with what's on screen). A Start
           button the user can see must always work. */
        var covering = intro && !intro.classList.contains("leaving") &&
          introIsVisible();
        if (!covering) return;
      }
      /* An explicit Start activation ALWAYS enters, even mid-animation.
         Only background clicks/keys merely skip the animation. */
      leaving = true;
      entered = true;
      /* No intro-seen flag: the cover shows first on every load (v60). */
      markReady(true);
      clearTimeout(readyTimer);
      setAppInert(false);
      document.body.classList.remove("intro-open");
      document.body.classList.add("app-entered");
      window.scrollTo(0, 0);
      if (intro){
        intro.removeAttribute("aria-hidden");
        setCritical(intro, "visibility", "visible");
        setCritical(intro, "pointer-events", "none");
        intro.classList.add("leaving");
      }
      /* Land on the prompt-pasting part, ready to type/paste. */
      ensureBriefUsable(true);
      if (typeof maybeShowThemeHint === "function")
        setTimeout(maybeShowThemeHint, 650);
      setTimeout(function(){
        leaving = false;
        if (intro && entered && intro.classList.contains("leaving")){
          setCritical(intro, "visibility", "hidden");
          intro.setAttribute("aria-hidden", "true");
        }
      }, reduced.matches ? 0 : 920);
    } catch (err) {
      warn("Intro entry failed; unlocking the app instead.", err);
      unlockApp("intro-enter-error", true, true); /* explicit Start click: hiding allowed */
    }
  }
  function backToIntro(){
    try {
      if (!intro || !startBtn || leaving || !entered) return;
      /* Deliberate return to cover cancels the reload-hash skip. */
      window.__BRIEFREADY_SKIP_INTRO_RELOAD_HASH__ = false;
      /* State is untouched: typed brief, analysis, answers all stay put. */
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      intro.classList.add("ready", "settled");
      showIntroCritical();
      ready = true;
      entered = false;
      if (!window.__BRIEFREADY_SKIP_INTRO_RELOAD_HASH__)
        document.body.classList.add("intro-open");
      document.body.classList.remove("app-entered");
      window.scrollTo(0, 0);
      setAppInert(true);
      if (!introIsVisible()){
        warn("Intro present but not visible after repair; unlocking app inert state only — intro left in place.");
        setAppInert(false);
      }
      /* No autofocus here either — same stray-key reason as markReady. */
    } catch (err) {
      warn("Returning to the intro failed; unlocking the app instead.", err);
      unlockApp("intro-return-error", false, false);
    }
  }
  function wireLogo(){
    if (logoBtn && !logoBtn.__briefReadyIntroWired){
      logoBtn.__briefReadyIntroWired = true;
      logoBtn.addEventListener("click", backToIntro);
    }
  }

  try {
    if (window.__BRIEFREADY_CLIENT_APPROVAL__ ||
        document.body.classList.contains("client-approval-mode")){
      /* Isolated client approval: no cover, no workspace (CSS hides
         it), client section only. Never show/resurrect the intro. */
      entered = true; ready = true;
      setAppInert(false);
      document.body.classList.remove("intro-open");
      document.body.classList.add("app-entered", "client-approval-mode");
      if (intro){
        setCritical(intro, "display", "none");
        setCritical(intro, "visibility", "hidden");
        setCritical(intro, "pointer-events", "none");
        intro.setAttribute("aria-hidden", "true");
      }
      window.__BRIEFREADY_INTRO_WIRED__ = true;
      return;
    }
    /* v84: #scan/section link (fresh load too) or reload-with-verdict
       opens the app directly — checked here from the hash itself, not
       only the head flag, so no flag/order race can resurrect intro. */
    if (/^#(scan|verdict|ask|prompt|saved|next|top)\/?$/.test(window.location.hash || "") ||
        window.__BRIEFREADY_RELOAD_VERDICT__)
      window.__BRIEFREADY_SKIP_INTRO_RELOAD_HASH__ = true;
    /* The inline failsafe may already have opened the app (slow, stale or
       missing main script, fallback Start click). Never re-lock it. */
    if (window.__BRIEFREADY_SKIP_INTRO_RELOAD_HASH__ ||
        window.__BRIEFREADY_INTRO_UNLOCKED__ ||
        !document.body.classList.contains("intro-open")){
      entered = true;
      ready = true;
      setAppInert(false);
      /* Returning user / fallback already opened the app: make sure the
         intro is actually gone, not just flagged gone — a visible intro
         over an entered app is the dead-Start-button state. The logo
         still brings it back via backToIntro. */
      if (intro){
        intro.classList.remove("leaving");
        setCritical(intro, "display", "none");
        setCritical(intro, "visibility", "hidden");
        setCritical(intro, "pointer-events", "none");
        intro.setAttribute("aria-hidden", "true");
      }
      ensureBriefUsable(false);
      if (typeof maybeShowThemeHint === "function")
        setTimeout(maybeShowThemeHint, 650);
      if (startBtn) startBtn.addEventListener("click", enterApp);
      wireLogo();
      window.__BRIEFREADY_INTRO_WIRED__ = true;
      return;
    }
    if (!intro || !startBtn){
      warn("Intro markup is missing; unlocking the app instead of locking it.");
      unlockApp("intro-markup-missing", false, true);
      window.__BRIEFREADY_INTRO_WIRED__ = true;
      return;
    }

    /* v80 reload-on-section-hash: entered already, no cover.
       Every other fresh load starts on the intro, whatever state the
       markup or a restored scroll/focus position suggests. No session or
       local storage flag is read here, so nothing can skip it. */
    intro.classList.remove("ready", "settled");
    showIntroCritical();
    document.body.classList.add("intro-open");
    document.body.classList.remove("app-entered");
    /* A reload can restore focus to wherever it was; start unfocused so a
       stray Space/Enter cannot activate anything. */
    if (document.activeElement && document.activeElement !== document.body &&
        document.activeElement.blur) document.activeElement.blur();
    setAppInert(true);
    window.scrollTo(0, 0);
    if (reduced.matches) markReady(true);
    else readyTimer = setTimeout(function(){ markReady(false); }, 1150);

    startBtn.addEventListener("click", enterApp);
    wireLogo();
    intro.addEventListener("click", function(e){
      /* Background click during the animation: skip to settled, never enter.
         After it settles, background clicks do nothing at all. */
      if (!ready && e.target !== startBtn && !startBtn.contains(e.target)) markReady(true);
    });
    document.addEventListener("keydown", function(e){
      if (!document.body.classList.contains("intro-open") || leaving) return;
      var isEnter = e.key === "Enter";
      var isSpace = e.key === " " || e.key === "Spacebar";
      var onButton = document.activeElement === startBtn;
      /* Enter/Space on the focused Start button is a deliberate entry,
         even mid-animation: let native button activation fire the click. */
      if ((isEnter || isSpace) && onButton) return;
      if (e.key === "Tab") return;
      if (!ready){
        /* Any other key during the animation only skips to the settled
           intro — stray Enter/Space never enters. */
        markReady(true);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      /* Settled intro: stray Enter/Space/Escape/shortcuts do nothing;
         the only way in is activating the Start button itself. */
      if (isEnter || isSpace || e.key === "Escape" || e.key === "/"){
        e.preventDefault();
        e.stopPropagation();
      } else {
        e.stopPropagation();   /* app shortcuts wait; browser shortcuts still work */
      }
    }, true);
    window.__BRIEFREADY_INTRO_WIRED__ = true;

    /* Once painted, re-assert critical styles. If the intro is somehow
       still not visible, unlock the app's inert state ONLY — the intro
       element is never hidden or removed from here. */
    window.requestAnimationFrame(function(){
      setTimeout(function(){
        try {
          if (document.body.classList.contains("intro-open") && !entered){
            showIntroCritical();
            if (introIsVisible()) setAppInert(true);
            else {
              warn("Intro present but not visible after repair; unlocking app inert state only — intro left in place.");
              setAppInert(false);
            }
          }
        } catch (err) {
          warn("Intro visibility check failed; unlocking app inert state only, intro left in place.", err);
          try { setAppInert(false); } catch (e) { /* intro repair below */ }
          showIntroCritical();
        }
      }, 350);
    });
  } catch (err) {
    warn("Intro initialisation failed; unlocking the app instead.", err);
    unlockApp("intro-init-error", false, false);
    window.__BRIEFREADY_INTRO_WIRED__ = true;
  }
})();

/* ============ Reload clears every entry (v72) =====================
   DEVU, 2026-12-25: "reloading the browser clears every entry".
   The v57 draft autosave/restore is GONE: nothing typed in this
   session is written to storage, any old draft key is deleted, and
   a fresh load starts with every session entry empty — brief text,
   client name, logo/product attachments, reference screenshots and
   links, verdict/results, answers, approval/scope/intake text, the
   preview edit box and the preview popup. Browser form-restore is
   also wiped (inputs carry autocomplete="off" and are cleared here).
   KEPT (device history, not session entries): Saved briefs with
   their previews, the client approval record + approved baseline,
   theme choice, and the last layout suggestion. Cover-first is
   untouched. final-features.js runs after this and still handles
   PWA share-target text and #approve=/#approved= links on load, so
   those incoming entries land on the cleared page as before. */
var DRAFT_KEY = "briefready-draft-v57";
var draftPending = {}, draftBriefText = "", draftSaveTimer = null;
function saveDraft(){
  /* No autosave anymore — just make sure no old draft survives. */
  try{ localStorage.removeItem(DRAFT_KEY); }catch(e){}
}
function scheduleSaveDraft(){
  clearTimeout(draftSaveTimer);
  draftSaveTimer = setTimeout(saveDraft, 400);
}
function clearDraft(){
  draftPending = {}; draftBriefText = "";
  try{ localStorage.removeItem(DRAFT_KEY); }catch(e){}
}
function clearSessionEntriesOnLoad(){
  clearDraft();
  clearHiddenTranscript("reload");
  /* Brief + client name */
  if ($("brief")) $("brief").value = "";
  if ($("clientName")) $("clientName").value = "";
  state.clientName = "";
  state.answerRecords = []; state.answers = {};
  /* Attachments: logo/product images */
  (state.productImages || []).forEach(function(im){
    if (im && im.url) try{ URL.revokeObjectURL(im.url); }catch(e){}
  });
  state.productImages = [];
  /* References: screenshots + links (+ the link box) */
  if (typeof refs !== "undefined"){
    refs.forEach(function(r){
      if (r && r.kind === "image" && r.url)
        try{ URL.revokeObjectURL(r.url); }catch(e){}
    });
    refs.length = 0;
  }
  if ($("linkInput")) $("linkInput").value = "";
  if ($("linkMsg")) $("linkMsg").textContent = "";
  /* Every file input (images, WhatsApp .txt, voice, saved import) */
  ["productInput","fileInput","waFileInput","voiceFileInput",
   "savedImportInput"].forEach(function(id){
    var n = $(id); if (n) try{ n.value = ""; }catch(e){}
  });
  /* Intake: voice player/chip + status back to the starting line */
  var audio = $("intakeAudio");
  if (audio){
    try{ audio.pause(); }catch(e){}
    audio.removeAttribute("src"); audio.hidden = true;
  }
  if ($("voiceChip")) $("voiceChip").hidden = true;
  if ($("voicePlayer")) $("voicePlayer").hidden = true;
  if ($("intakeStatus")) $("intakeStatus").textContent =
"Choose an input above.";
  if ($("voiceLang")) $("voiceLang").value = "en-IN";
  /* Verdict/results + corrected prompt + preview popup/edit box.
     resetAnalysisToEmpty clears state, cats, x-ray, corrected text
     and the preview; the rest is belt-and-braces for restored DOM. */
  if (typeof resetAnalysisToEmpty === "function") resetAnalysisToEmpty();
  if ($("corrected")) $("corrected").value = "";
  if ($("archSel")) $("archSel").value = "";
  if ($("varSel")) $("varSel").value = "";
  if ($("previewEditInput")) $("previewEditInput").value = "";
  if ($("previewEditBox")) $("previewEditBox").hidden = true;
  if ($("previewPopup")) $("previewPopup").hidden = true;
  if ($("newEntryPopup")) $("newEntryPopup").hidden = true;
  if ($("blueprintPreview")){
    $("blueprintPreview").hidden = true;
    $("blueprintPreview").textContent = "";
  }
  /* Approval + scope session text (record/baseline history stays) */
  ["approvalLinkOut","importApprovalText","scopeInput"].forEach(function(id){
    var n = $(id); if (n) n.value = "";
  });
  if ($("scopeResult")) $("scopeResult").innerHTML = "";
  if ($("waApprovalLink")) $("waApprovalLink").hidden = true;
  /* Client approval view starts closed; a #approve= link reopens it
     from final-features.js right after this. */
  if ($("clientApproval")) $("clientApproval").hidden = true;
  if ($("clientApprovalBody")) $("clientApprovalBody").innerHTML = "";
  /* Saved-briefs search is a session entry too — clear + re-render
     the (kept) saved list unfiltered. */
  if ($("savedSearch")) $("savedSearch").value = "";
  if (typeof savedSearchQuery !== "undefined") savedSearchQuery = "";
  if (typeof renderSavedBriefs === "function") renderSavedBriefs();
  /* v76 main-Clear completeness: attachment/reference UI, applied
     reference palette and session notes reset too (this function is
     also the main Clear's engine, not only the reload clear). */
  if (typeof previewPalette !== "undefined") previewPalette = null;
  if (typeof renderAttachThumbs === "function") renderAttachThumbs();
  if (typeof renderRefs === "function") renderRefs();
  ["copyNote","qCopyNote","savedToolsNote"].forEach(function(id){
    if ($(id)) $(id).textContent = "";
  });
  if ($("suggestionsBox")) $("suggestionsBox").hidden = true;
  document.body.classList.remove("has-debrief");
  if (typeof syncClearButtons === "function") syncClearButtons();
}
clearSessionEntriesOnLoad();
/* v83: refresh restores the last verdict (prompt stays empty). */
try{ restoreLastVerdictOnLoad(); }catch(e){}
/* Why text could survive a reload before: browser form-restore /
   bfcache. autocomplete="off" alone does not stop either — Chrome
   restores textarea values on reload and restores the whole page
   (scripts do NOT re-run) from the back/forward cache. So force the
   same clear on pageshow: always for a bfcache restore
   (event.persisted), and on the first pageshow/load too unless the
   user has already started typing/entering in this load. Saved
   briefs/previews, approval record/baseline and theme stay. The
   isolated #approve= client view is never wiped. */
/* v76: "interacted" means the user actually entered something —
   typing/pasting in an editable field, or loading a prompt on
   purpose (sample/share/import/voice set __BRIEFREADY_BRIEF_TOUCHED__).
   A Start-button click or theme change is NOT entry: before, any
   pointerdown set the flag, so a judge who clicked Start before the
   load event kept the browser-restored prompt. */
var sessionInteracted = false;
function incomingBriefLoad(){
  var h = window.location.hash || "", q = window.location.search || "";
  return /^#approve=/.test(h) || /^#approved=/.test(h) ||
    /[?&](text|title|url)=/.test(q) ||
    !!window.__BRIEFREADY_INCOMING_BRIEF__;
}
function briefTouched(){
  return !!window.__BRIEFREADY_BRIEF_TOUCHED__ || incomingBriefLoad();
}
document.addEventListener("input", function(e){
  if (!e.isTrusted) return;
  var t = e.target;
  if (t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" ||
            t.isContentEditable)){
    sessionInteracted = true;
    if (t.id === "brief") window.__BRIEFREADY_BRIEF_TOUCHED__ = true;
  }
}, {capture:true, passive:true});
document.addEventListener("paste", function(e){
  if (e.isTrusted && e.target && e.target.id === "brief")
    window.__BRIEFREADY_BRIEF_TOUCHED__ = true;
}, {capture:true, passive:true});
function forceClearRestoredEntries(reason){
  if (document.body.classList.contains("client-approval-mode")) return;
  /* A #approved= return link importing on this load must not be
     wiped by the initial pageshow/load clear racing its decode. */
  if (reason !== "bfcache" && incomingBriefLoad()) return;
  clearSessionEntriesOnLoad();
  /* v83: verdict comes back after the entry clear; prompt empty. */
  try{ restoreLastVerdictOnLoad(); }catch(e){}
  if ($("brief")) $("brief").value = "";
  if (typeof renderGate === "function") renderGate();
  if (typeof renderCats === "function") renderCats();
  refreshApprovalScopeSoon("reload-" + reason);
}
/* Prompt-only guard, repeated: Chrome can restore the textarea
   after DOMContentLoaded/pageshow. Keep clearing ONLY the prompt
   (+ client name) on a short timer ladder until the user types or
   loads a prompt on purpose — never wiping share/approve incoming
   text or real typing. Saved briefs/previews + theme survive. */
function forceClearRestoredPrompt(){
  if (briefTouched()) return;
  if (document.body.classList.contains("client-approval-mode")) return;
  var b = $("brief"), cn = $("clientName"), changed = false;
  if (b && b.value){ b.value = ""; changed = true; }
  if (cn && cn.value){ cn.value = ""; state.clientName = ""; changed = true; }
  if (changed && typeof renderGate === "function") renderGate();
}
[0, 50, 200, 600, 1500, 3000].forEach(function(ms){
  setTimeout(forceClearRestoredPrompt, ms);
});
window.addEventListener("pageshow", function(e){
  if (e && e.persisted){
    /* bfcache restore = reload-like return: entries blank, cover
       first again, Saved briefs retained. */
    sessionInteracted = false;
    window.__BRIEFREADY_BRIEF_TOUCHED__ = false;
    forceClearRestoredEntries("bfcache");
    if (!document.body.classList.contains("client-approval-mode") &&
        typeof window.__BRIEFREADY_SHOW_INTRO__ === "function"){
      if (!window.__BRIEFREADY_SKIP_INTRO_RELOAD_HASH__)
        document.body.classList.add("intro-open");
      document.body.classList.remove("app-entered");
      window.__BRIEFREADY_SHOW_INTRO__();
    }
    return;
  }
  if (!sessionInteracted) forceClearRestoredEntries("pageshow");
  forceClearRestoredPrompt();
});
window.addEventListener("load", function(){
  if (!sessionInteracted) forceClearRestoredEntries("load");
  forceClearRestoredPrompt();
});
document.addEventListener("DOMContentLoaded", forceClearRestoredPrompt);

/* ============ Init ============ */
renderGate();
syncClearButtons();
setInterval(syncClearButtons, 700);
renderDemos();
renderCats();
renderRefs();
renderAttachThumbs();
/* Restore the saved theme preference (the head script already applied it
   pre-paint; this syncs the select and its note). */
applyTheme(storedTheme(), false);
renderPreview(true);

/* ============ v49 magic layer ============
   Original equivalents of the reference design's motion language:
   cursor sparkle trail with click bursts and per-section colours,
   stardust particle canvases with mouse parallax orbs, dual ticker
   marquees, staggered scroll reveals, tilt + spotlight + shine
   cards, magnetic pill buttons, count-up clarity, footer aurora
   wordmark wave. Every feature is isolated in safe() so a failure
   in one can never break the tool. Reduced motion: nothing arms.
   Touch / coarse pointers: no trail, tilt or magnetic buttons.
   Nothing here touches brief data or the AI flow.
   (v51: the rolling dotted background is CSS — see the v51 block —
   and scrolling is native; see the note at the end of this layer.) */
(function(){
  "use strict";
  var reduced = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) return;
  var fine = window.matchMedia &&
    window.matchMedia("(pointer: fine)").matches;
  function safe(fn){ try { fn(); } catch (e) { /* magic is optional */ } }
  function clamp(v, lo, hi){ return v < lo ? lo : (v > hi ? hi : v); }
  var PALETTE = ["#6e24e9", "#ce35ab", "#fa516d", "#84cc16", "#f59e0b"];
  var ZONE = { intro:"#6e24e9", scan:"#6e24e9", verdict:"#ce35ab",
               prompt:"#fa516d", saved:"#65a30d", next:"#f59e0b" };
  var zoneColor = PALETTE[0];

  /* ---- dual ticker: clone the strip, reverse it, run it backwards ---- */
  safe(function(){
    var t = document.querySelector(".ticker");
    if (!t || document.querySelector(".ticker.t2")) return;
    var clone = t.cloneNode(true);
    clone.classList.add("t2");
    var track = clone.querySelector(".ticker-track");
    if (track){
      var kids = Array.prototype.slice.call(track.children).reverse();
      kids.forEach(function(k){ track.appendChild(k); });
    }
    t.parentNode.insertBefore(clone, t.nextSibling);
  });

  /* ---- decorative stage: gradient orbs in intro, hero, footer ---- */
  function addOrb(host, size, left, top, color, depth, delay){
    var o = document.createElement("div");
    o.className = "fx-orb";
    o.setAttribute("aria-hidden", "true");
    o.style.width = o.style.height = size;
    o.style.left = left; o.style.top = top;
    o.style.background = "radial-gradient(circle," + color + ",transparent 68%)";
    o.style.setProperty("--depth", depth + "px");
    o.style.animationDelay = delay + "s";
    host.insertBefore(o, host.firstChild);
    return o;
  }
  safe(function(){
    var intro = document.getElementById("intro");
    var hero = document.getElementById("scan");
    var footer = document.querySelector("footer");
    if (intro){
      addOrb(intro, "34vw", "-6vw", "-10vw", "rgba(110,36,233,.55)", 22, 0);
      addOrb(intro, "28vw", "76vw", "8vh", "rgba(206,53,171,.5)", -16, -3);
      addOrb(intro, "22vw", "62vw", "66vh", "rgba(250,81,109,.45)", 12, -6);
    }
    if (hero){
      addOrb(hero, "26vw", "-8vw", "-4vw", "rgba(110,36,233,.5)", 18, -2);
      addOrb(hero, "22vw", "82%", "-6vw", "rgba(206,53,171,.48)", -14, -5);
      addOrb(hero, "18vw", "70%", "62%", "rgba(132,204,22,.4)", 10, -7);
    }
    if (footer){
      addOrb(footer, "300px", "-70px", "-110px", "rgba(110,36,233,.55)", 14, -1);
      addOrb(footer, "260px", "78%", "38%", "rgba(250,81,109,.5)", -10, -4);
    }
  });

  /* ---- footer wordmark: split into letters for the hover wave ---- */
  safe(function(){
    var big = document.querySelector("footer .big");
    if (!big || big.querySelector(".fw")) return;
    var text = big.textContent;
    big.setAttribute("aria-label", text);
    big.innerHTML = "";
    text.split("").forEach(function(ch, i){
      var s = document.createElement("span");
      s.className = "fw";
      s.setAttribute("aria-hidden", "true");
      s.style.setProperty("--i", i);
      s.textContent = ch === " " ? "\u00a0" : ch;
      big.appendChild(s);
    });
  });

  /* ---- staggered scroll reveals, including later-rendered cards ---- */
  safe(function(){
    if (!("IntersectionObserver" in window)) return;
    var SEL = ".hero-head>* ,.scanner,.ticker,.block-head,.cat,.xray," +
              ".criteria,.focusbox,.ask,.receipt,.saved-row," +
              ".next-list li,.sample-btn,.q-row,.refs li,footer";
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if (!en.isIntersecting) return;
        var el = en.target;
        io.unobserve(el);
        el.classList.add("in");
        var delay = parseFloat(el.style.getPropertyValue("--rd")) || 0;
        setTimeout(function(){
          el.classList.remove("reveal", "in");
          el.style.removeProperty("--rd");
        }, 1050 + delay * 1000);
      });
    }, { threshold: .06, rootMargin: "0px 0px -4% 0px" });
    function arm(el, idx){
      if (!el || el.nodeType !== 1 || el.dataset.fxArm) return;
      el.dataset.fxArm = "1";
      el.style.setProperty("--rd", Math.min(idx, 7) * 0.07 + "s");
      el.classList.add("reveal");
      io.observe(el);
      /* Failsafe: nothing may stay hidden (captures, anchor jumps). */
      setTimeout(function(){
        if (el.classList.contains("reveal") && !el.classList.contains("in")){
          el.classList.add("in");
          setTimeout(function(){
            el.classList.remove("reveal", "in");
            el.style.removeProperty("--rd");
          }, 1050);
        }
      }, 6000);
    }
    function armTree(root){
      if (!root || root.nodeType !== 1) return;
      var found = [];
      if (root.matches && root.matches(SEL)) found.push(root);
      if (root.querySelectorAll)
        Array.prototype.forEach.call(root.querySelectorAll(SEL),
          function(el){ found.push(el); });
      found.forEach(function(el, i){ arm(el, i % 8); });
    }
    armTree(document.body);
    if ("MutationObserver" in window){
      var mo = new MutationObserver(function(muts){
        muts.forEach(function(m){
          Array.prototype.forEach.call(m.addedNodes, armTree);
        });
      });
      var main = document.querySelector("main");
      if (main) mo.observe(main, { childList: true, subtree: true });
    }
  });

  /* ---- stardust particle canvases (intro + hero), mouse-reactive ---- */
  function stardust(host, count){
    if (!host) return;
    var canvas = document.createElement("canvas");
    canvas.className = "fx-stars";
    canvas.setAttribute("aria-hidden", "true");
    host.insertBefore(canvas, host.firstChild);
    var ctx = canvas.getContext("2d");
    var W = 0, H = 0, stars = [], mouse = { x: -9999, y: -9999 };
    var running = false, raf = 0;
    function resize(){
      var dpr = 1; /* tiny soft dots: retina scaling only costs fill-rate */
      W = host.clientWidth; H = host.clientHeight;
      canvas.width = Math.max(1, W * dpr);
      canvas.height = Math.max(1, H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function seed(){
      stars = [];
      for (var i = 0; i < count; i++){
        stars.push({
          x: Math.random(), y: Math.random(),
          r: .8 + Math.random() * 1.9,
          vx: (Math.random() - .5) * .00022,
          vy: (Math.random() - .5) * .00022,
          tw: Math.random() * Math.PI * 2,
          ts: .008 + Math.random() * .02,
          c: PALETTE[i % PALETTE.length],
          spark: Math.random() < .14
        });
      }
    }
    function drawSpark(x, y, r, alpha, color){
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.quadraticCurveTo(x, y, x, y + r);
      ctx.quadraticCurveTo(x, y, x - r, y);
      ctx.quadraticCurveTo(x, y, x, y - r);
      ctx.fill();
    }
    function frame(){
      if (!running) return;
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < stars.length; i++){
        var s = stars[i];
        s.x += s.vx; s.y += s.vy; s.tw += s.ts;
        if (s.x < 0) s.x += 1; if (s.x > 1) s.x -= 1;
        if (s.y < 0) s.y += 1; if (s.y > 1) s.y -= 1;
        var px = s.x * W, py = s.y * H;
        var dx = px - mouse.x, dy = py - mouse.y;
        var d2 = dx * dx + dy * dy;
        if (d2 < 14400 && d2 > 1){
          var d = Math.sqrt(d2), push = (120 - d) / 120 * 16;
          px += dx / d * push; py += dy / d * push;
        }
        var alpha = .28 + .5 * (0.5 + 0.5 * Math.sin(s.tw));
        if (s.spark) drawSpark(px, py, s.r * 3.4, alpha, s.c);
        else {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = s.c;
          ctx.beginPath();
          ctx.arc(px, py, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(frame);
    }
    function setRunning(on){
      if (on === running) return;
      running = on;
      if (on){ resize(); raf = requestAnimationFrame(frame); }
      else { cancelAnimationFrame(raf); ctx.clearRect(0, 0, W, H); }
    }
    resize(); seed();
    window.addEventListener("resize", function(){ resize(); });
    if (fine){
      host.addEventListener("pointermove", function(e){
        var r = host.getBoundingClientRect();
        mouse.x = e.clientX - r.left;
        mouse.y = e.clientY - r.top;
      });
      host.addEventListener("pointerleave", function(){
        mouse.x = mouse.y = -9999;
      });
    }
    if ("IntersectionObserver" in window){
      new IntersectionObserver(function(entries){
        setRunning(entries[0].isIntersecting &&
                   !document.hidden);
      }, { threshold: .02 }).observe(host);
    } else setRunning(true);
    document.addEventListener("visibilitychange", function(){
      if (document.hidden) setRunning(false);
    });
  }
  safe(function(){
    var small = window.innerWidth < 640;
    stardust(document.getElementById("intro"), small ? 34 : 60);
    stardust(document.getElementById("scan"), small ? 28 : 48);
  });

  /* ---- count-up clarity score ---- */
  safe(function(){
    var el = document.getElementById("scoreVal");
    if (!el || !("MutationObserver" in window)) return;
    var last = 0, animating = false, raf = 0;
    function animateTo(target){
      cancelAnimationFrame(raf);
      animating = true;
      var from = last, start = null, dur = 780;
      el.classList.remove("fx-pop");
      void el.offsetWidth;
      el.classList.add("fx-pop");
      function step(ts){
        if (!start) start = ts;
        var p = clamp((ts - start) / dur, 0, 1);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = String(Math.round(from + (target - from) * eased));
        if (p < 1) raf = requestAnimationFrame(step);
        else { animating = false; last = target; el.textContent = String(target); }
      }
      raf = requestAnimationFrame(step);
    }
    new MutationObserver(function(){
      if (animating) return;
      var txt = el.textContent.trim();
      if (/^\d+$/.test(txt)){
        var target = parseInt(txt, 10);
        if (target !== last) animateTo(target);
      } else last = 0;
    }).observe(el, { childList: true, characterData: true, subtree: true });
  });

  /* ---- signal numbers count up on paste / sample jumps ---- */
  safe(function(){
    var rows = document.getElementById("gateRows");
    if (!rows || !("MutationObserver" in window)) return;
    var prev = [];
    new MutationObserver(function(){
      var bs = rows.querySelectorAll(".gate-row b");
      Array.prototype.forEach.call(bs, function(b, i){
        var txt = b.textContent.trim();
        if (!/^\d+$/.test(txt)){ prev[i] = null; return; }
        var target = parseInt(txt, 10);
        var from = (typeof prev[i] === "number") ? prev[i] : target;
        prev[i] = target;
        /* Small steps are typing: show the true value instantly.
           Big jumps (paste, sample, clear) count up. */
        if (Math.abs(target - from) < 8) return;
        var start = null, dur = 520;
        function step(ts){
          if (!b.isConnected) return;
          if (!start) start = ts;
          var pr = clamp((ts - start) / dur, 0, 1);
          var eased = 1 - Math.pow(1 - pr, 3);
          b.textContent = String(Math.round(from + (target - from) * eased));
          if (pr < 1) requestAnimationFrame(step);
          else b.textContent = String(target);
        }
        requestAnimationFrame(step);
      });
    }).observe(rows, { childList: true });
  });

  if (!fine) return; /* trail / tilt / magnetic / smoothing: fine pointers only */

  /* ---- cursor sparkle trail + click burst, colours per section ---- */
  var trail = null;
  safe(function(){
    var canvas = document.createElement("canvas");
    canvas.className = "fx-trail";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    var parts = [], raf = 0;
    function resize(){
      var dpr = 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);
    function spawn(x, y, burst){
      var n = burst ? 12 : 1;
      for (var i = 0; i < n; i++){
        var a = Math.random() * Math.PI * 2;
        var sp = burst ? .6 + Math.random() * 2.6 : .15 + Math.random() * .55;
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (burst ? .4 : .35),
          life: 0, max: 34 + Math.random() * 30,
          r: 2.5 + Math.random() * (burst ? 5 : 3.6),
          c: Math.random() < .72 ? zoneColor
             : PALETTE[Math.floor(Math.random() * PALETTE.length)],
          rot: Math.random() * Math.PI,
          vr: (Math.random() - .5) * .16,
          spark: Math.random() < .62
        });
      }
      if (parts.length > 80) parts.splice(0, parts.length - 80);
      if (!raf) raf = requestAnimationFrame(frame);
    }
    function frame(){
      raf = 0;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      parts = parts.filter(function(p){ return p.life < p.max; });
      parts.forEach(function(p){
        p.life++;
        p.x += p.vx; p.y += p.vy;
        p.vx *= .96; p.vy = p.vy * .96 - .012;
        p.rot += p.vr;
        var t = p.life / p.max;
        var alpha = Math.sin(Math.PI * Math.min(t, 1)) * .9;
        var r = p.r * (1 - t * .55);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.c;
        if (p.spark){
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.quadraticCurveTo(0, 0, r, 0);
          ctx.quadraticCurveTo(0, 0, 0, r);
          ctx.quadraticCurveTo(0, 0, -r, 0);
          ctx.quadraticCurveTo(0, 0, 0, -r);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, r * .42, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });
      if (parts.length) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
    trail = { spawn: spawn };
    document.addEventListener("pointerdown", function(e){
      if (e.pointerType === "mouse") spawn(e.clientX, e.clientY, true);
    }, { passive: true });
  });

  /* ---- one pointermove drives trail, tilt, spotlight, magnetic, parallax ---- */
  safe(function(){
    var TILT = ".cat,.xray,.criteria,.focusbox,.saved-row";
    var SPOT = TILT + ",.q-row,.receipt,.next-list li,footer";
    var MAG = "button.primary,#startBtn,#approveBtn,#rescanBtn,.pp-see";
    var tiltEl = null, magEl = null, lastX = -999, lastY = -999;
    function resetTilt(){
      if (!tiltEl) return;
      tiltEl.style.transition = "transform .55s cubic-bezier(.22,1,.36,1)";
      tiltEl.style.transform = "";
      tiltEl = null;
    }
    function resetMag(){
      if (!magEl) return;
      magEl.style.transform = "";
      magEl = null;
    }
    function handleMove(e){
      var x = e.clientX, y = e.clientY;
      /* zone colour from the section under the cursor */
      var sec = e.target && e.target.closest
        ? e.target.closest("section[id],footer") : null;
      if (sec) zoneColor = ZONE[sec.id] ||
        (sec.tagName === "FOOTER" ? "#ce35ab" : zoneColor);
      /* sparkle trail, distance-throttled */
      if (trail && Math.hypot(x - lastX, y - lastY) > 15){
        lastX = x; lastY = y;
        trail.spawn(x, y, false);
      }
      /* orb parallax: one write on :root, every orb inherits it */
      var nx = (x / window.innerWidth - .5) * 2;
      var ny = (y / window.innerHeight - .5) * 2;
      var rootStyle = document.documentElement.style;
      rootStyle.setProperty("--px", nx.toFixed(3));
      rootStyle.setProperty("--py", ny.toFixed(3));
      /* spotlight position */
      var spot = e.target && e.target.closest ? e.target.closest(SPOT) : null;
      if (spot){
        var sr = spot.getBoundingClientRect();
        spot.style.setProperty("--mx",
          ((x - sr.left) / sr.width * 100).toFixed(1) + "%");
        spot.style.setProperty("--my",
          ((y - sr.top) / sr.height * 100).toFixed(1) + "%");
      }
      /* 3D tilt */
      var tilt = e.target && e.target.closest ? e.target.closest(TILT) : null;
      if (tilt !== tiltEl){ resetTilt(); tiltEl = tilt; }
      if (tiltEl){
        var r = tiltEl.getBoundingClientRect();
        var rx = ((y - r.top) / r.height - .5) * -4.4;
        var ry = ((x - r.left) / r.width - .5) * 4.4;
        tiltEl.style.transition = "transform .16s ease-out";
        tiltEl.style.transform = "perspective(950px) rotateX(" + rx.toFixed(2) +
          "deg) rotateY(" + ry.toFixed(2) + "deg) scale(1.006)";
      }
      /* magnetic buttons */
      var mag = e.target && e.target.closest ? e.target.closest(MAG) : null;
      if (mag && mag.disabled) mag = null;
      if (mag !== magEl){ resetMag(); magEl = mag; }
      if (magEl){
        var mr = magEl.getBoundingClientRect();
        var mx = clamp((x - (mr.left + mr.width / 2)) * .16, -5, 5);
        var my = clamp((y - (mr.top + mr.height / 2)) * .22, -4, 4);
        magEl.style.transform = "translate(" + mx.toFixed(1) + "px," +
          my.toFixed(1) + "px)";
      }
    }
    /* raw pointermove can fire far faster than the display refresh;
       coalesce to one handling per frame so tilt/spotlight/parallax
       never queue up behind the cursor */
    var moveRaf = 0, moveEvent = null;
    document.addEventListener("pointermove", function(e){
      if (e.pointerType && e.pointerType !== "mouse") return;
      moveEvent = e;
      if (!moveRaf) moveRaf = requestAnimationFrame(function(){
        moveRaf = 0;
        var ev = moveEvent; moveEvent = null;
        if (ev) handleMove(ev);
      });
    }, { passive: true });
    document.addEventListener("pointerleave", function(){
      resetTilt(); resetMag();
    });
  });

  /* Native scrolling stays native: a JS wheel-lerp loop here forced
     a scrollTo + repaint on every frame and was a main cause of the
     first sections feeling laggy. Anchor glides come from the CSS
     scroll-behavior:smooth rule. */
})();

/* ============ v75 side workflow rail: current step ============ */
(function(){
  var rail = document.getElementById("flowRail");
  if (!rail) return;
  var steps = Array.prototype.slice.call(rail.querySelectorAll("[data-flow-step]"));
  var scrollStep = 1;
  function stateStep(){
    try{
      if (typeof state !== "undefined" && state.analyzed){
        if (state.approved) return 5;
        return scrollStep >= 3 ? scrollStep : 3;
      }
      var brief = document.getElementById("brief");
      var hasText = brief && brief.value.trim().length > 0;
      return hasText ? 2 : 1;
    }catch(e){ return scrollStep; }
  }
  function paint(){
    var cur = stateStep();
    var analyzed = false, approved = false;
    try{ analyzed = !!(typeof state !== "undefined" && state.analyzed);
         approved = !!(typeof state !== "undefined" && state.approved); }catch(e){}
    steps.forEach(function(el){
      var n = Number(el.getAttribute("data-flow-step"));
      var done = (n <= 2 && analyzed) || (n === 3 && analyzed) ||
                 (n === 4 && approved);
      el.classList.toggle("is-current", n === cur);
      el.classList.toggle("is-done", done && n !== cur);
      if (n === cur) el.setAttribute("aria-current", "step");
      else el.removeAttribute("aria-current");
    });
  }
  if (typeof IntersectionObserver !== "undefined"){
    var map = {scan:1, verdict:3, ask:4, prompt:5, saved:5, next:5};
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if (en.isIntersecting && map[en.target.id]){
          scrollStep = map[en.target.id]; paint();
        }
      });
    }, {rootMargin:"-30% 0px -55% 0px"});
    Object.keys(map).forEach(function(id){
      var el = document.getElementById(id);
      if (el) io.observe(el);
    });
  }
  var briefEl = document.getElementById("brief");
  if (briefEl) briefEl.addEventListener("input", paint);
  setInterval(paint, 900);
  paint();
})();
