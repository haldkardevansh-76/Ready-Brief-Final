/* ============================================================
   BriefReady — final features (loaded AFTER script.js)
   1) Client approval link  (#approve=…  ->  #approved=…)
   2) Intake: mic / WhatsApp .txt+paste / audio file / record /
      share-target (?text=&title=)
   3) Scope-creep guard vs the approved baseline (POST /api/scope
      with a labelled local keyword fallback)

   Globals used from script.js (all guarded): state, $, esc, toast,
   errorToast, openQuestions, recordAnswer, renderCats,
   refreshCorrected, renderQuestions, generateSuggestions,
   renderSuggestions, renderGhost, isQualityAnswer,
   qualityAnswerRecords, copyText, renderGate, BUILD_GATE,
   isUsableRequest (optional).

   DOM ids wired (every one optional — missing ids are skipped):
     Approval : genApprovalBtn, approvalLinkOut, copyApprovalBtn,
                waApprovalLink, approvalNote2, importApprovalText,
                importApprovalBtn, approvalRecord,
                clientApproval, clientApprovalBody
     Intake   : micBtn, voiceLang, waFileBtn, waFileInput,
                voiceFileBtn, voiceFileInput, cleanWaBtn,
                intakeStatus, intakeAudio, recordBtn (optional)
     Scope    : scopeBaselineNote, scopeInput, scopeCheckBtn,
                scopeResult, scopeUseCurrentBtn
   Also read/written: brief, clientName, intro (hidden for the
   client view so the cover never blocks approval).

   Honesty rules kept here:
   - Generating a link never approves anything (no self-certify).
   - state.approved is set ONLY when a checksum-verified client
     approval is imported AND clarity is >= BUILD_GATE (70).
     Below the gate the approval is a pending record and the user
     is told to Rescan verdict with the answers first.
   - Audio transcription really runs Whisper tiny in the browser;
     if the model/decode fails, the exact failure is shown.
   - The local scope fallback is labelled as a rough keyword
     check whenever the AI endpoint does not answer.

   Pure helpers: window.BriefReadyFinal =
     { cleanWhatsApp, localScopeDiff, encodePayload, decodePayload, … }
   encodePayload/decodePayload are async (gzip + SHA-256).
   ============================================================ */
(function () {
  "use strict";

  var root = (typeof window !== "undefined") ? window : globalThis;
  var doc = (typeof document !== "undefined") ? document : null;

  var RECORD_KEY = "briefready-approval-record-v1";
  var BASELINE_KEY = "briefready-approved-baseline-v1";
  var REQUEST_KEY = "briefready-approval-request-v1";
  var GATE = (typeof BUILD_GATE !== "undefined" && BUILD_GATE) ? BUILD_GATE : 70;
  var WHISPER_CDN =
    "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2";
  var WHISPER_MODEL = "Xenova/whisper-tiny"; /* multilingual, not .en */

  /* ---------------- small guarded helpers ---------------- */
  function el(id) {
    if (!doc) return null;
    try {
      if (typeof $ === "function") return $(id);
    } catch (e) { /* fall through */ }
    return doc.getElementById(id);
  }
  function on(id, event, fn) {
    var n = el(id);
    if (n && n.addEventListener) n.addEventListener(event, fn);
    return n;
  }
  function safe(fn, fallback) {
    try { return fn(); } catch (e) { return fallback; }
  }
  function escHtml(s) {
    if (typeof esc === "function") return safe(function () { return esc(s); }, "");
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;",
               '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function say(msg) {
    if (typeof toast === "function") safe(function () { toast(msg); });
  }
  function sayError(msg) {
    if (typeof errorToast === "function") safe(function () { errorToast(msg); });
    else say(msg);
  }
  function setText(id, text) {
    var n = el(id);
    if (n) n.textContent = text == null ? "" : String(text);
    return n;
  }
  function getValue(id) {
    var n = el(id);
    if (!n) return "";
    return ("value" in n) ? String(n.value || "") : String(n.textContent || "");
  }
  /* Works whether the parent made the node an input/textarea/a/div. */
  function setLinkOut(id, url) {
    var n = el(id);
    if (!n) return null;
    if ("value" in n) n.value = url;
    else n.textContent = url;
    if (n.tagName === "A") {
      n.href = url || "#";
      n.target = "_blank";
      n.rel = "noopener";
    }
    return n;
  }
  function setWaLink(id, message) {
    var n = el(id);
    if (!n) return null;
    var url = "https://wa.me/?text=" + encodeURIComponent(message);
    if (n.tagName === "A") {
      n.href = url;
      n.target = "_blank";
      n.rel = "noopener";
    }
    n.dataset.waUrl = url;
    return n;
  }
  function copyOwn(text, note) {
    function done() { if (note) say(note); }
    function fallback() {
      if (!doc) { sayError("Copy is not available here — copy the link manually."); return; }
      var ta = doc.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      doc.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = doc.execCommand("copy"); } catch (e) { ok = false; }
      doc.body.removeChild(ta);
      if (ok) done();
      else sayError("Copy blocked — select the link text and copy it manually.");
    }
    if (typeof navigator !== "undefined" && navigator.clipboard &&
        navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  }
  function storeGet(key) {
    return safe(function () {
      var raw = root.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    }, null);
  }
  function storeSet(key, value) {
    safe(function () {
      root.localStorage.setItem(key, JSON.stringify(value));
    });
  }
  function nowIso() { return new Date().toISOString(); }
  function makeId() {
    return safe(function () {
      if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID();
      var buf = new Uint8Array(12);
      root.crypto.getRandomValues(buf);
      return Array.prototype.map.call(buf, function (b) {
        return ("0" + b.toString(16)).slice(-2);
      }).join("");
    }, "id-" + Date.now().toString(36) + "-" +
       Math.random().toString(36).slice(2, 10));
  }
  function normQ(q) {
    return String(q || "").toLowerCase().replace(/\s+/g, " ").trim();
  }
  function qualityOk(answer) {
    if (typeof isQualityAnswer === "function")
      return safe(function () { return !!isQualityAnswer(answer); }, false);
    var t = String(answer || "").trim();
    return t.length >= 2 && !/^(tbd|later|idk|asdf|blah|test|xxx+|\.+|-+)$/i.test(t);
  }
  function qualityRecords(records) {
    if (typeof qualityAnswerRecords === "function")
      return safe(function () { return qualityAnswerRecords(records) || []; },
                  records || []);
    return (records || []).filter(function (r) { return qualityOk(r && r.answer); });
  }
  function currentBriefText() {
    var st = (typeof state !== "undefined") ? state : null;
    return String((st && (st.originalBriefText || st.briefText)) ||
                  getValue("brief") || "").trim();
  }
  function currentClientName() {
    var st = (typeof state !== "undefined") ? state : null;
    return String((st && st.clientName) || getValue("clientName") || "").trim();
  }
  function itemTexts(cat) {
    var st = (typeof state !== "undefined") ? state : null;
    var arr = (st && st.items && st.items[cat]) || [];
    /* Rejected items ("no online ordering") are not confirmed
       scope — they travel separately as baseline.rejected. */
    return arr.filter(function (i) { return i && !i.rejected; })
              .map(function (i) { return String(i.text || "").trim(); })
              .filter(Boolean);
  }
  function rejectedTexts() {
    var st = (typeof state !== "undefined") ? state : null;
    if (!st) return [];
    var out = [];
    ["confirmed", "unclear", "missing"].forEach(function (cat) {
      ((st.items && st.items[cat]) || []).forEach(function (i) {
        if (i && i.rejected && i.text) out.push(String(i.text).trim());
      });
    });
    (st.rejected || []).forEach(function (r) {
      var t = String(typeof r === "string" ? r : (r && r.text) || "").trim();
      if (t && out.indexOf(t) === -1) out.push(t);
    });
    return out.filter(Boolean);
  }
  function fireBriefInput() {
    var brief = el("brief");
    if (brief && doc) {
      safe(function () {
        brief.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }
    if (typeof renderGate === "function") safe(function () { renderGate(); });
  }
  /* mode: "replace" | "append" (append keeps what is already typed). */
  function setBriefText(text, mode) {
    var brief = el("brief");
    var clean = String(text || "").trim();
    if (!brief || !clean) return false;
    var existing = String(brief.value || "").trim();
    brief.value = (mode === "append" && existing && existing !== clean)
      ? existing + "\n" + clean
      : clean;
    fireBriefInput();
    return true;
  }

  /* ---------------- payload encode / decode ----------------
     Token = "g1." + base64url(gzip(JSON))   when CompressionStream
             "p1." + base64url(UTF-8 JSON)  otherwise.
     The JSON carries a SHA-256 "checksum" over the canonical
     (sorted-key) JSON of every other field. Tampering with any
     field breaks verification on import. */
  function canonical(value) {
    if (value === null || typeof value !== "object")
      return JSON.stringify(value);
    if (Array.isArray(value))
      return "[" + value.map(canonical).join(",") + "]";
    return "{" + Object.keys(value).sort().map(function (k) {
      return JSON.stringify(k) + ":" + canonical(value[k]);
    }).join(",") + "}";
  }
  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined")
      return new TextEncoder().encode(str);
    var bin = unescape(encodeURIComponent(str));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function utf8String(bytes) {
    if (typeof TextDecoder !== "undefined")
      return new TextDecoder().decode(bytes);
    var bin = "";
    for (var i = 0; i < bytes.length; i += 0x8000)
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return decodeURIComponent(escape(bin));
  }
  function sha256Hex(str) {
    var subtle = root.crypto && root.crypto.subtle;
    if (subtle && subtle.digest) {
      return subtle.digest("SHA-256", utf8Bytes(str)).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return ("0" + b.toString(16)).slice(-2);
        }).join("");
      });
    }
    /* Insecure context (no WebCrypto): FNV-1a fallback, clearly
       prefixed so verification uses the same function. Real
       deployments on https always take the SHA-256 path. */
    var h1 = 0x811c9dc5, h2 = 0x01000193, i, c;
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    }
    return Promise.resolve("fnv:" +
      ("0000000" + h1.toString(16)).slice(-8) +
      ("0000000" + h2.toString(16)).slice(-8));
  }
  function bytesToB64url(bytes) {
    var bin = "";
    for (var i = 0; i < bytes.length; i += 0x8000)
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_")
                    .replace(/=+$/, "");
  }
  function b64urlToBytes(token) {
    var b64 = String(token).replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function gzipBytes(bytes) {
    var stream = new Blob([bytes]).stream()
      .pipeThrough(new CompressionStream("gzip"));
    return new Response(stream).arrayBuffer()
      .then(function (buf) { return new Uint8Array(buf); });
  }
  function gunzipBytes(bytes) {
    var stream = new Blob([bytes]).stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).arrayBuffer()
      .then(function (buf) { return new Uint8Array(buf); });
  }
  function withoutChecksum(obj) {
    var copy = {};
    Object.keys(obj || {}).forEach(function (k) {
      if (k !== "checksum") copy[k] = obj[k];
    });
    return copy;
  }
  /* Outer token signature: SHA-256 over "kind.body", first 24 hex
     chars appended as a third segment. The inner checksum alone
     cannot catch edits to bytes the decoder ignores (base64
     padding bits, gzip trailer) — the signature catches ANY
     change to the token text, including its last characters. */
  function tokenSignature(core) {
    return sha256Hex(core).then(function (sum) {
      return sum.replace(/[^a-f0-9]/g, "").slice(0, 24);
    });
  }
  function signToken(core) {
    return tokenSignature(core).then(function (sig) {
      return core + "." + sig;
    });
  }
  /* encodePayload(obj[, {plain:true}]) -> Promise<token>
     Adds obj.checksum (SHA-256) without mutating the input.
     Token shape: g1.<base64url>.<sig> | p1.<base64url>.<sig> */
  function encodePayload(obj, options) {
    var payload = withoutChecksum(obj || {});
    return sha256Hex(canonical(payload)).then(function (sum) {
      payload.checksum = sum;
      var bytes = utf8Bytes(JSON.stringify(payload));
      var canGzip = typeof CompressionStream !== "undefined" &&
                    typeof Blob !== "undefined" &&
                    Blob.prototype.stream && !(options && options.plain);
      if (!canGzip) return signToken("p1." + bytesToB64url(bytes));
      return gzipBytes(bytes).then(function (gz) {
        /* Keep whichever is actually shorter in the URL. */
        return signToken(gz.length < bytes.length
          ? "g1." + bytesToB64url(gz)
          : "p1." + bytesToB64url(bytes));
      }, function () { return signToken("p1." + bytesToB64url(bytes)); });
    });
  }
  /* Accepts a bare token, "#approve=…", "#approved=…", a full URL,
     or a pasted JSON object. Verifies checksum when present. */
  function extractToken(text) {
    var s = String(text || "").trim();
    var m = s.match(/#(?:approve|approved)=([A-Za-z0-9._\-]+)/) ||
            s.match(/(?:approve|approved)=([A-Za-z0-9._\-]+)/);
    if (m) return m[1];
    if (/^(g1|p1)\.[A-Za-z0-9_\-]+$/.test(s)) return s;
    return s;
  }
  function decodePayload(text) {
    var token = extractToken(text);
    var parsed;
    if (token.charAt(0) === "{") {
      try { parsed = JSON.parse(token); }
      catch (e) { return Promise.reject(new Error("That is not a valid approval payload.")); }
      return verifyChecksum(parsed);
    }
    var kind = "p1", body = token, sig = "";
    if (/^(g1|p1)\./.test(token)) {
      kind = token.slice(0, 2);
      var rest = token.slice(3);
      var dot = rest.lastIndexOf(".");
      if (dot === -1)
        return Promise.reject(new Error(
          "That approval link is missing its integrity signature — " +
          "it was cut short or edited, so it was NOT applied. " +
          "Ask for the full link again."));
      body = rest.slice(0, dot);
      sig = rest.slice(dot + 1);
      if (!/^[a-f0-9]{24}$/.test(sig))
        return Promise.reject(new Error(
          "That approval link's integrity signature is damaged — " +
          "it was NOT applied. Ask for the full link again."));
    }
    var bytes;
    try { bytes = b64urlToBytes(body); }
    catch (e) {
      return Promise.reject(new Error(
        "That approval link looks broken or cut short — ask for the full link again."));
    }
    /* Canonical base64url only: edits hiding in padding bits are
       still edits. */
    if (bytesToB64url(bytes) !== body)
      return Promise.reject(new Error(
        "Checksum mismatch — this approval link was edited or " +
        "damaged, so it was NOT applied."));
    if (sig) {
      return tokenSignature(kind + "." + body).then(function (expected) {
        if (expected !== sig)
          throw new Error("Checksum mismatch — this approval link was " +
                          "edited or damaged, so it was NOT applied.");
        return decodeTokenBytes(kind, bytes);
      });
    }
    return decodeTokenBytes(kind, bytes);
  }
  function decodeTokenBytes(kind, bytes) {
    var parsed;
    var jsonPromise;
    if (kind === "g1") {
      if (typeof DecompressionStream === "undefined")
        return Promise.reject(new Error(
          "This browser cannot open compressed approval links — try a recent Chrome/Edge/Safari."));
      jsonPromise = gunzipBytes(bytes).then(utf8String);
    } else {
      /* Raw tokens without a prefix: gzip magic bytes decide. */
      if (bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b &&
          typeof DecompressionStream !== "undefined")
        jsonPromise = gunzipBytes(bytes).then(utf8String);
      else jsonPromise = Promise.resolve(utf8String(bytes));
    }
    return jsonPromise.then(function (json) {
      try { parsed = JSON.parse(json); }
      catch (e) { throw new Error("That approval link is damaged — it does not decode to a brief."); }
      return verifyChecksum(parsed);
    }, function () {
      throw new Error("That approval link is damaged or truncated — ask for the full link again.");
    });
  }
  function verifyChecksum(payload) {
    if (!payload || typeof payload !== "object")
      return Promise.reject(new Error("That approval payload is empty."));
    if (!payload.checksum) return Promise.resolve(payload);
    return sha256Hex(canonical(withoutChecksum(payload))).then(function (sum) {
      if (sum !== payload.checksum)
        throw new Error("Checksum mismatch — this approval was edited or " +
                        "damaged in transit, so it was NOT applied.");
      return payload;
    });
  }
  function pageBaseUrl() {
    var loc = root.location;
    if (!loc) return "";
    if (loc.origin && loc.origin !== "null")
      return loc.origin + loc.pathname;
    return String(loc.href || "").split("#")[0].split("?")[0];
  }

  /* ---------------- WhatsApp cleaning ----------------
     Strips export timestamps + sender names, system lines and
     "<Media omitted>" lines; keeps the message words. Handles
     Android "25/12/26, 6:44 pm - Name: msg", iOS
     "[25/12/26, 6:44:12 PM] Name: msg", 24h and dotted dates,
     plus multi-line messages. Plain pasted text (no timestamps)
     only loses system/media lines — nothing else is touched. */
  var WA_HEAD = /^\[?\s*(?:\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4}|\d{4}-\d{1,2}-\d{1,2}),?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?\]?\s*(?:-\s*)?(.*)$/i;
  var WA_SYSTEM = [
    /end-to-end encrypted/i,
    /no one outside of this chat/i,
    /messages to this (chat|group)/i,
    /security code (with|changed)/i,
    /created (this )?group/i,
    /\b(added|removed|left|joined|changed the subject|changed this group|changed the group|changed their phone number|pinned a message|turned on disappearing|turned off disappearing)\b/i,
    /^(missed )?(voice|video) call\b/i,
    /^(voice|video) call(,|\s+\d)/i,
    /this message was deleted/i,
    /you deleted this message/i,
    /^waiting for this message/i,
    /changed the (group )?(icon|description|name)/i,
    /is now an admin/i,
    /^\+\d[\d\s\-]{6,}$/
  ];
  var WA_MEDIA = [
    /^<?\s*(media|image|video|audio|sticker|gif|document|photo|voice message|ptt)\s+omitted\s*>?$/i,
    /^<attached:/i,
    /^(IMG|VID|AUD|PTT|DOC|STK)-[\w\-]+\.\w+\s*\(file attached\)$/i,
    /^[\w\- ]+\.(jpg|jpeg|png|mp4|mp3|opus|ogg|pdf|docx?)\s*\(file attached\)$/i,
    /^<media omitted>$/i
  ];
  function waIsSystem(text) {
    return WA_SYSTEM.some(function (re) { return re.test(text); });
  }
  /* Unambiguous system lines, safe to drop even in a plain paste
     with no timestamps. The broader WA_SYSTEM list (added/left/…)
     is only trusted next to a timestamp, so a real brief line like
     "Added online ordering" is never deleted from a plain paste. */
  var WA_SYSTEM_STRONG = [
    /end-to-end encrypted/i,
    /no one outside of this chat/i,
    /security code (with|changed)/i,
    /this message was deleted/i,
    /you deleted this message/i,
    /^waiting for this message/i,
    /^(missed )?(voice|video) call\b/i,
    /messages to this (chat|group)/i
  ];
  function waIsStrongSystem(text) {
    return WA_SYSTEM_STRONG.some(function (re) { return re.test(text); });
  }
  function waIsMedia(text) {
    return WA_MEDIA.some(function (re) { return re.test(text.trim()); });
  }
  function cleanWhatsApp(raw) {
    var text = String(raw == null ? "" : raw)
      .replace(/[\u200e\u200f\ufeff]/g, "")
      .replace(/\r\n?/g, "\n");
    var lines = text.split("\n");
    var messages = [];
    var sawTimestamp = false;
    lines.forEach(function (line) {
      var head = line.match(WA_HEAD);
      if (head) {
        sawTimestamp = true;
        var rest = String(head[1] || "").trim();
        if (!rest || waIsMedia(rest)) return;
        /* Sender split: "Name: message". System lines are checked
           first because some contain a colon too. */
        var colon = rest.indexOf(": ");
        var body = rest;
        if (colon > 0 && colon <= 42) {
          var sender = rest.slice(0, colon);
          if (!/[.!?]$/.test(sender) && sender.split(" ").length <= 5)
            body = rest.slice(colon + 2).trim();
        }
        if (!body || waIsMedia(body) || waIsSystem(body) ||
            waIsSystem(rest)) return;
        body = body.replace(/\s*<this message was edited>\s*$/i, "").trim();
        if (body) messages.push(body);
        return;
      }
      var trimmed = line.trim();
      if (!trimmed) return;
      if (waIsMedia(trimmed)) return;
      if (sawTimestamp) {
        if (waIsStrongSystem(trimmed)) return;
        /* Continuation of the previous message. */
        if (messages.length)
          messages[messages.length - 1] += "\n" + trimmed;
        else messages.push(trimmed);
      } else {
        /* No timestamps seen yet: keep the line as-is unless it is
           an unambiguous system/media line. If a timestamp appears
           later, earlier lines were a copied header — they stay,
           which is safer than deleting real brief words. */
        if (waIsStrongSystem(trimmed)) return;
        messages.push(line.replace(/\s+$/, ""));
      }
    });
    return messages.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  function looksLikeWhatsApp(text) {
    return String(text || "").split("\n").some(function (l) {
      return WA_HEAD.test(l) || waIsMedia(l.trim());
    });
  }

  /* ---------------- local scope diff (pure) ----------------
     Keyword/clause comparison of a new client message against the
     approved baseline. Returns
       { source:"local", items:[{type,text,baselineText,reason}],
         counts:{NEW,CHANGED,SAME,CONTRADICTION},
         clarityDrop, clarityEstimate, summary }
     type is NEW | CHANGED | SAME | CONTRADICTION.
     This is a rough guide only — the AI endpoint is the judge. */
  var SCOPE_STOP = {};
  ("the a an and or but for with without of to in on at by from is are was were be been it its this that these those i we you he she they my our your me us him her them please also just really very so as if then than too can could should would will shall do does did done have has had having make made get got want wants need needs add adding include including chahiye hai hain aur bhi kar karo karna karke mein me se ko ka ki ke liye wala wali hoga hogi")
    .split(" ").forEach(function (w) { SCOPE_STOP[w] = true; });
  var SCOPE_NEG = /\b(no|not|never|without|remove|removed|removing|drop|dropped|cancel|cancelled|delete|deleted|stop|stopped|rejected|unwanted|excluded|exclude|nahi|nahin|mat|band|hata|hatado|nikal)\b/i;
  /* "same rakho / waisa hi / unchanged" = keep the approved item. */
  var SCOPE_SAME_KW = /\b(same|unchanged|rakho|rakhna|rakhdo|waisa|waise|retain|retained|keep|keeping)\b|as[-\s]is|no change|same rahega|purana wala/i;
  var SCOPE_CHANGE_KW = /\b(change|changed|badal|badlo|instead|replace|different|alag|add|adding|jodo|joddo)\b/i;
  var SCOPE_COLOURS = ("red blue green yellow orange pink purple violet magenta cyan teal black white grey gray brown gold silver maroon navy beige cream").split(" ");
  var SCOPE_ANTONYMS = [
    ["online", "offline"], ["free", "paid"], ["before", "after"],
    ["increase", "decrease"], ["more", "less"], ["bigger", "smaller"],
    ["dark", "light"], ["new", "old"], ["open", "closed"],
    ["with", "without"], ["add", "remove"], ["start", "stop"]
  ];
  function scopeStem(w) {
    return w.replace(/(ing|edly|edly|ed|es|s)$/, function (m, _s, off) {
      return off >= 3 ? "" : m;
    });
  }
  function scopeTokens(text) {
    var seen = {}, out = [];
    String(text || "").toLowerCase()
      .replace(/[^a-z0-9\u0900-\u097f\s]/g, " ")
      .split(/\s+/)
      .forEach(function (w) {
        if (w.length < 3 || SCOPE_STOP[w]) return;
        var s = scopeStem(w);
        if (s.length < 3 || seen[s]) return;
        seen[s] = true;
        out.push(s);
      });
    return out;
  }
  function scopeClauses(text) {
    return String(text || "")
      .replace(/\r\n?/g, "\n")
      .split(/\n+|;|•|·|\.(?=\s|$)|!(?=\s|$)/)
      .map(function (c) { return c.trim().replace(/^[-*\d.)\s]+/, "").trim(); })
      .filter(function (c) { return scopeTokens(c).length >= 2; });
  }
  function baselineClauses(baseline) {
    if (!baseline) return [];
    if (typeof baseline === "string") return scopeClauses(baseline);
    var parts = [];
    ["confirmed", "unclear", "missing"].forEach(function (k) {
      (baseline[k] || []).forEach(function (t) {
        parts.push(typeof t === "string" ? t : (t && t.text) || "");
      });
    });
    (baseline.answers || []).forEach(function (a) {
      if (!a) return;
      parts.push(typeof a === "string" ? a
        : ((a.q ? a.q + " " : "") + (a.answer || "")));
    });
    /* Rejected scope is part of the contract too: asking for it
       later contradicts the approval. Normalise to a negated
       clause so the negation logic can see it. */
    (baseline.rejected || baseline.rejectedItems ||
     baseline.notWanted || []).forEach(function (r) {
      var t = String(typeof r === "string" ? r : (r && r.text) || "").trim();
      if (!t) return;
      parts.push(SCOPE_NEG.test(t) ? t : "No " + t + " (rejected)");
    });
    /* Confirmed/answers are the contract; the raw brief only
       fills in when nothing structured was stored. */
    var structured = parts.filter(Boolean);
    if (structured.length)
      return structured.reduce(function (acc, p) {
        return acc.concat(scopeClauses(p).length ? scopeClauses(p) : [p]);
      }, []);
    return scopeClauses(baseline.brief || baseline.text || "");
  }
  function numbersIn(text) {
    return (String(text || "").match(/\d[\d,]*(?:\.\d+)?/g) || [])
      .map(function (n) { return n.replace(/,/g, ""); });
  }
  function coloursIn(text) {
    var low = " " + String(text || "").toLowerCase() + " ";
    return SCOPE_COLOURS.filter(function (c) {
      return low.indexOf(" " + c + " ") !== -1 ||
             low.indexOf(" " + c + ",") !== -1;
    });
  }
  function localScopeDiff(baseline, newText) {
    var base = baselineClauses(baseline).map(function (text) {
      return { text: text, tokens: scopeTokens(text) };
    }).filter(function (b) { return b.tokens.length; });
    var clauses = scopeClauses(newText);
    var items = clauses.map(function (clause) {
      var tokens = scopeTokens(clause);
      var best = null, bestScore = 0, bestHit = 0;
      base.forEach(function (b) {
        var hit = tokens.filter(function (t) {
          return b.tokens.indexOf(t) !== -1;
        }).length;
        if (!hit) return;
        var overlap = hit / Math.min(tokens.length, b.tokens.length);
        var jaccard = hit / (tokens.length + b.tokens.length - hit);
        var score = overlap * 0.7 + jaccard * 0.3;
        if (score > bestScore) { bestScore = score; best = b; bestHit = hit; }
      });
      /* "kuch change nahi / no change" is a same-keep, not a
         change; "same nahi chahiye" is the opposite. */
      var clauseNoNegChange = clause
        .replace(/(kuch\s+)?change\s+(nahi|nahin|mat(\s+karo)?)/gi, "")
        .replace(/\bno change\b/gi, "");
      var sameKw = SCOPE_SAME_KW.test(clause) &&
                   !SCOPE_CHANGE_KW.test(clauseNoNegChange) &&
                   !/\b(same|waisa|waise)\s+(nahi|nahin|mat)\b/i.test(clause);
      var sameWords = { same:1, unchanged:1, rakho:1, rakhna:1,
                        rakhdo:1, waisa:1, waise:1, retain:1,
                        retained:1, keep:1, keeping:1, purana:1,
                        wala:1, rahega:1, kuch:1, change:1,
                        nahi:1, nahin:1, mat:1 };
      var substantive = tokens.filter(function (t) { return !sameWords[t]; });
      /* Bare "same rakho / waisa hi" with no item named = keep the
         approved scope as-is. */
      if (sameKw && !substantive.length)
        return { type: "SAME", text: clause, baselineText: "",
                 reason: "Client said keep it the same as approved." };
      /* One shared word ("delivery") is not the same item — that is
         new scope, unless the clause negates the approved item or
         explicitly says keep it the same ("menu same rakho"). */
      if (!best || (bestScore < 0.28 && !sameKw) ||
          (bestHit < 2 && bestScore < 0.55 && !SCOPE_NEG.test(clauseNoNegChange) &&
           !sameKw))
        return { type: "NEW", text: clause, baselineText: "",
                 reason: "Not in the approved brief — new scope until the client confirms price/date." };
      var negNew = SCOPE_NEG.test(clauseNoNegChange);
      var negBase = SCOPE_NEG.test(best.text);
      var antonym = SCOPE_ANTONYMS.some(function (pair) {
        var aInNew = new RegExp("\\b" + pair[0] + "\\b", "i").test(clause);
        var bInNew = new RegExp("\\b" + pair[1] + "\\b", "i").test(clause);
        var aInBase = new RegExp("\\b" + pair[0] + "\\b", "i").test(best.text);
        var bInBase = new RegExp("\\b" + pair[1] + "\\b", "i").test(best.text);
        return (aInNew && bInBase && !aInBase) ||
               (bInNew && aInBase && !bInBase);
      });
      if ((negNew !== negBase && bestScore >= 0.34) || antonym)
        return { type: "CONTRADICTION", text: clause,
                 baselineText: best.text,
                 reason: "Reads opposite to what was approved — confirm before touching the build." };
      var numsNew = numbersIn(clause), numsBase = numbersIn(best.text);
      if (numsNew.length && numsBase.length &&
          numsNew.join(",") !== numsBase.join(","))
        return { type: "CHANGED", text: clause,
                 baselineText: best.text,
                 reason: "Same item, different number (" +
                         numsBase.join(", ") + " → " + numsNew.join(", ") +
                         ") — price/date/count changed." };
      var colNew = coloursIn(clause), colBase = coloursIn(best.text);
      if (colNew.length && colBase.length &&
          colNew.join(",") !== colBase.join(","))
        return { type: "CHANGED", text: clause,
                 baselineText: best.text,
                 reason: "Same item, different colour (" +
                         colBase.join(", ") + " → " + colNew.join(", ") + ")." };
      /* "Menu same rakho" / "menu waisa hi rakho": same-keyword +
         overlap with an approved item and no extra new content. */
      if (sameKw) {
        var extra = substantive.filter(function (t) {
          return best.tokens.indexOf(t) === -1;
        });
        if (bestHit >= 1 && extra.length <= 1)
          return { type: "SAME", text: clause, baselineText: best.text,
                   reason: "Client said keep this the same as approved." };
      }
      if (bestScore >= 0.58)
        return { type: "SAME", text: clause, baselineText: best.text,
                 reason: "Already covered by the approved brief." };
      return { type: "CHANGED", text: clause, baselineText: best.text,
               reason: "Close to an approved item but not the same — treat as a change until confirmed." };
    });
    var counts = { NEW: 0, CHANGED: 0, SAME: 0, CONTRADICTION: 0 };
    items.forEach(function (i) { counts[i.type]++; });
    var baseClarity = (baseline && typeof baseline === "object" &&
                       typeof baseline.clarity === "number")
      ? baseline.clarity : GATE;
    var drop = counts.NEW * 6 + counts.CHANGED * 8 +
               counts.CONTRADICTION * 15;
    var estimate = Math.max(0, Math.min(100, baseClarity - drop));
    return {
      source: "local",
      items: items,
      counts: counts,
      clarityDrop: drop,
      clarityEstimate: estimate,
      summary: counts.NEW + " new · " + counts.CHANGED + " changed · " +
               counts.CONTRADICTION + " contradiction" +
               (counts.CONTRADICTION === 1 ? "" : "s") + " · " +
               counts.SAME + " already approved"
    };
  }

  /* ---------------- approval: generate link ---------------- */
  var lastApprovalLink = "";

  function openQuestionList() {
    if (typeof openQuestions === "function")
      return safe(function () { return openQuestions() || []; }, []);
    var st = (typeof state !== "undefined") ? state : null;
    if (!st || !st.items) return [];
    return st.items.unclear.concat(st.items.missing)
      .filter(function (i) { return !i.done && !i.noAsk && i.q; });
  }
  function generateApprovalLink() {
    var st = (typeof state !== "undefined") ? state : null;
    if (!st || !st.analyzed) {
      sayError("Debrief a brief first — the approval link is built from the verdict, not from raw text.");
      setText("approvalNote2",
        "Debrief a brief first — then generate the client approval link.");
      return Promise.resolve(null);
    }
    var brief = currentBriefText();
    if (!brief) {
      sayError("The brief is empty — nothing for the client to approve.");
      return Promise.resolve(null);
    }
    var payload = {
      v: 1,
      kind: "approve",
      id: makeId(),
      created: nowIso(),
      clientName: currentClientName(),
      brief: brief,
      clarity: (typeof st.clarity === "number") ? st.clarity : null,
      confirmed: itemTexts("confirmed"),
      unclear: itemTexts("unclear"),
      missing: itemTexts("missing"),
      rejected: rejectedTexts(),
      questions: openQuestionList().map(function (i) {
        return { key: i.key || "", q: i.q || i.text || "",
                 priority: i.priority === "must" ? "must" : "should" };
      })
    };
    var btn = el("genApprovalBtn");
    if (btn) { btn.disabled = true; btn.dataset.busy = "1"; }
    return encodePayload(payload).then(function (token) {
      var link = pageBaseUrl() + "#approve=" + token;
      lastApprovalLink = link;
      setLinkOut("approvalLinkOut", link);
      setWaLink("waApprovalLink",
        "Hi" + (payload.clientName ? " " + payload.clientName : "") +
        "! Please open this link, answer the questions and approve the brief so we can start building:\n" + link);
      storeSet(REQUEST_KEY, {
        id: payload.id, created: payload.created,
        clientName: payload.clientName, clarity: payload.clarity
      });
      var note = "Link ready — send it to the client. Generating it does " +
        "not approve anything; approval counts only when the client " +
        "sends back their #approved link and you import it here.";
      if (payload.clarity !== null && payload.clarity < GATE)
        note += " Clarity is " + payload.clarity + "/" + GATE +
          " right now: the client can still answer + approve, but the " +
          "build stays locked until a Rescan with their answers " +
          "reaches " + GATE + "/100. No clarity, no build.";
      if (link.length > 2000)
        note += " Heads-up: this link is long (" + link.length +
          " characters) — some chat apps may cut it. If the client " +
          "says it will not open, send it by email instead.";
      setText("approvalNote2", note);
      var copyBtn = el("copyApprovalBtn");
      if (copyBtn) { copyBtn.disabled = false;
        copyBtn.removeAttribute("disabled");
        copyBtn.setAttribute("aria-disabled", "false");
        copyBtn.classList.add("is-ready"); }
      say("Client approval link ready ✓ — copy it or send on WhatsApp.");
      return link;
    }).catch(function (err) {
      sayError("Could not build the approval link: " +
               (err && err.message ? err.message : err));
      return null;
    }).then(function (link) {
      if (btn) { delete btn.dataset.busy; syncFinalGates(); }
      return link;
    });
  }

  /* ---------------- approval: client view ---------------- */
  function hideIntro() {
    var intro = el("intro");
    if (intro) intro.style.display = "none";
    if (doc && doc.body) doc.body.classList.add("client-approval-mode");
  }
  function listHtml(title, arr, kind) {
    if (!arr || !arr.length) return "";
    var icon = { confirmed: "✓", unclear: "?", missing: "!", rejected: "✕" }[kind] || "•";
    return "<section class=\"ca-card ca-" + kind + "\">" +
      "<h4><span class=\"ca-chip\" aria-hidden=\"true\">" + icon + "</span>" +
      escHtml(title) + "<span class=\"ca-count\">" + arr.length + "</span></h4>" +
      "<ul>" + arr.map(function (t) {
        return "<li>" + escHtml(t) + "</li>";
      }).join("") + "</ul></section>";
  }
  function renderClientApproval(payload) {
    var wrap = el("clientApproval"), body = el("clientApprovalBody");
    if (!wrap || !body) {
      sayError("This approval link is valid, but the client approval " +
               "section is missing from this page build.");
      return;
    }
    hideIntro();
    wrap.hidden = false;
    var questions = (payload.questions || []).slice().sort(function (a, b) {
      return (a.priority === "must" ? 0 : 1) - (b.priority === "must" ? 0 : 1);
    });
    body.innerHTML =
      "<div class=\"ca-hero\">" +
        "<p class=\"ca-eyebrow\">BriefReady · client approval</p>" +
        "<h3>Please confirm this brief" +
          (payload.clientName ? " — " + escHtml(payload.clientName) : "") +
          "</h3>" +
        "<p class=\"ca-lede\">Read what we understood, answer the questions, " +
        "then approve. <b>Nothing is built until you approve.</b></p>" +
        "<p class=\"ca-clarity\">Clarity right now <b>" +
          escHtml(payload.clarity == null ? "not scored" : payload.clarity + "/100") +
          "</b>" + (payload.clarity != null && payload.clarity >= 70
            ? " — clear enough to build once you approve."
            : " — your answers below raise it.") + "</p>" +
        "<ol class=\"ca-steps\"><li>1 · Check</li><li>2 · Answer</li>" +
        "<li>3 · Approve</li></ol>" +
      "</div>" +
      "<section class=\"ca-card ca-message\"><h4>" +
        "<span class=\"ca-chip\" aria-hidden=\"true\">✉</span>Your message</h4>" +
        "<p class=\"ca-brief\">" + escHtml(payload.brief || "") + "</p></section>" +
      listHtml("Confirmed — we will build exactly this", payload.confirmed, "confirmed") +
      listHtml("Still unclear", payload.unclear, "unclear") +
      listHtml("Still missing", payload.missing, "missing") +
      listHtml("Not included (you said no to these)", payload.rejected, "rejected") +
      (questions.length
        ? "<section class=\"ca-card ca-questions\"><h4>" +
          "<span class=\"ca-chip\" aria-hidden=\"true\">?</span>Questions for you" +
          "<span class=\"ca-count\">" + questions.length + "</span></h4>" +
          "<p class=\"ca-q-note\">Short answers are fine — a date, price, " +
          "colour or yes/no counts.</p>" +
          questions.map(function (q, i) {
            var must = q.priority === "must";
            return "<div class=\"ca-q" + (must ? " must" : "") + "\">" +
              "<div class=\"ca-q-head\"><span class=\"ca-q-num\">" + (i + 1) +
              "</span><span class=\"prio " + (must ? "prio-must" : "prio-should") +
              "\">" + (must ? "Must answer" : "Helpful") + "</span></div>" +
              "<label class=\"ca-q-label\" for=\"clientAnswer" + i + "\">" +
              escHtml(q.q) + "</label>" +
              "<input type=\"text\" id=\"clientAnswer" + i +
              "\" data-client-answer=\"" + i +
              "\" placeholder=\"Your answer…\" autocomplete=\"off\"></div>";
          }).join("") + "</section>"
        : "<section class=\"ca-card ca-questions\"><p class=\"ca-no-q\">" +
          "No open questions — just approve below.</p></section>") +
      "<section class=\"ca-card ca-signoff\">" +
        "<h4><span class=\"ca-chip\" aria-hidden=\"true\">✓</span>Your approval</h4>" +
        "<label class=\"ca-name-label\" for=\"clientApproverName\">Your name</label>" +
        "<input type=\"text\" id=\"clientApproverName\" " +
          "autocomplete=\"name\" placeholder=\"e.g. Rahul Sharma\">" +
        "<label class=\"ca-check\" for=\"clientApproveCheck\">" +
          "<input type=\"checkbox\" id=\"clientApproveCheck\">" +
          "<span>I confirm the brief above is correct and approve " +
          "starting the build.</span></label>" +
        "<button type=\"button\" class=\"ca-approve-btn\" id=\"clientApproveBtn\">" +
          "Approve ✓</button>" +
        "<p class=\"ca-signoff-note\">You will get a return link to send " +
        "back — that link is the sign-off that unlocks the build.</p>" +
      "</section>" +
      "<div id=\"clientApprovalResult\" aria-live=\"polite\"></div>";
    safe(function () {
      wrap.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    var approveBtn = el("clientApproveBtn");
    if (!approveBtn) return;
    approveBtn.addEventListener("click", function () {
      var name = getValue("clientApproverName").trim();
      var check = el("clientApproveCheck");
      if (!name || !qualityOk(name)) {
        sayError("Type your real name first — approval needs a person, not a blank.");
        var nameEl = el("clientApproverName");
        if (nameEl) nameEl.focus();
        return;
      }
      if (!check || !check.checked) {
        sayError("Tick the confirmation box to approve — nothing is approved without it.");
        if (check) check.focus();
        return;
      }
      var answers = [], bad = null;
      questions.forEach(function (q, i) {
        var input = body.querySelector("[data-client-answer=\"" + i + "\"]");
        var value = input ? String(input.value || "").trim() : "";
        if (!value) {
          if (q.priority === "must" && !bad)
            bad = { input: input, msg: "Must-answer question is blank: " + q.q };
          return;
        }
        if (!qualityOk(value) && !bad)
          bad = { input: input,
                  msg: "That answer looks like placeholder text, not a real answer: " + q.q +
                       " — a date, price, colour or yes/no counts." };
        answers.push({ key: q.key || "", q: q.q, answer: value });
      });
      if (bad) {
        sayError(bad.msg);
        if (bad.input) { bad.input.focus(); bad.input.select(); }
        return;
      }
      /* Repeat rule: the same pasted answer in 3+ boxes stops counting. */
      var counted = qualityRecords(answers);
      if (counted.length < answers.length) {
        sayError("The same answer was pasted into too many boxes — " +
                 "please answer each question in its own words.");
        return;
      }
      approveBtn.disabled = true;
      sha256Hex(String(payload.brief || "")).then(function (briefHash) {
        var ret = {
          v: 1,
          kind: "approved",
          id: payload.id,
          briefHash: briefHash,
          approver: name,
          approvedAt: nowIso(),
          answers: answers,
          /* Carried so the freelancer can load brief+answers even
             on a fresh device; the checksum covers all of it. */
          brief: payload.brief || "",
          clientName: payload.clientName || "",
          clarity: (typeof payload.clarity === "number") ? payload.clarity : null,
          confirmed: payload.confirmed || [],
          unclear: payload.unclear || [],
          missing: payload.missing || [],
          rejected: payload.rejected || [],
          questions: questions
        };
        return encodePayload(ret).then(function (token) {
          var link = pageBaseUrl() + "#approved=" + token;
          var result = el("clientApprovalResult");
          if (result) {
            result.innerHTML =
              "<div class=\"ca-success\">" +
              "<p class=\"ca-success-title\">Approved ✓ Thank you, " +
                escHtml(name) + ".</p>" +
              "<p class=\"ca-success-sub\">Send this return link back to us " +
              "— the build unlocks once we import it.</p>" +
              "<label class=\"ca-return-label\" for=\"clientReturnLink\">" +
              "Your approval return link</label>" +
              "<textarea id=\"clientReturnLink\" readonly rows=\"4\">" +
                escHtml(link) + "</textarea>" +
              "<div class=\"ca-return-actions\">" +
              "<button type=\"button\" class=\"ca-pill ca-pill-copy\" " +
                "id=\"clientCopyReturnBtn\">Copy return link</button>" +
              "<a class=\"ca-pill ca-pill-wa\" id=\"clientWaReturnLink\" " +
                "target=\"_blank\" rel=\"noopener\" href=\"" +
                escHtml("https://wa.me/?text=" + encodeURIComponent(
                  "I approved the brief ✓ Here is my approval link:\n" + link)) +
              "\">Send on WhatsApp ↗</a>" +
              "<button type=\"button\" class=\"ca-pill\" " +
                "id=\"clientDownloadReturnBtn\">Download approval JSON ↓</button>" +
              "</div></div>";
            var copyBtn = el("clientCopyReturnBtn");
            if (copyBtn) copyBtn.addEventListener("click", function () {
              copyOwn(link, "Return link copied ✓ — send it back to us.");
            });
            var dlBtn = el("clientDownloadReturnBtn");
            if (dlBtn) dlBtn.addEventListener("click", function () {
              downloadJson("briefready-approval.json",
                Object.assign({}, ret, { returnLink: link }));
            });
          }
          /* Lock the form: one approval per link view. Note: this
             deliberately does NOT set state.approved on this
             device — approval takes effect on import only. */
          Array.prototype.forEach.call(
            body.querySelectorAll("input"), function (n) { n.disabled = true; });
          say("Approved ✓ — send the return link back to unlock the build.");
        });
      }).catch(function (err) {
        approveBtn.disabled = false;
        sayError("Approval could not be packaged: " +
                 (err && err.message ? err.message : err));
      });
    });
  }
  function downloadJson(filename, obj) {
    if (!doc) return;
    var blob = new Blob([JSON.stringify(obj, null, 2)],
                        { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = doc.createElement("a");
    a.href = url;
    a.download = filename;
    doc.body.appendChild(a);
    a.click();
    doc.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  /* ---------------- approval: import ---------------- */
  function renderApprovalRecord(record) {
    var box = el("approvalRecord");
    if (!box) return;
    if (!record) { box.innerHTML = ""; return; }
    var statusText = {
      "approved": "Approved ✓ — ready to build",
      "pending-clarity": "Client approved, but clarity is below " + GATE +
        "/100 — Rescan verdict with the answers; build unlocks only at " +
        GATE + "/100",
      "pending-debrief": "Client approved — brief + answers loaded. " +
        "Debrief it, then Rescan verdict with the answers; build " +
        "unlocks only at clarity " + GATE + "/100"
    }[record.status] || record.status || "";
    box.innerHTML =
      "<p><b>" + escHtml(statusText) + "</b></p>" +
      "<p>Approved by <b>" + escHtml(record.approver || "?") + "</b>" +
      (record.approvedAt ? " on " + escHtml(
        safe(function () {
          return new Date(record.approvedAt).toLocaleString();
        }, record.approvedAt)) : "") +
      (record.clientName ? " · " + escHtml(record.clientName) : "") +
      " · " + ((record.answers || []).length) + " answer" +
      ((record.answers || []).length === 1 ? "" : "s") + " on record" +
      (typeof record.clarityAtImport === "number"
        ? " · clarity " + record.clarityAtImport + "/100" : "") +
      "</p>" +
      ((record.answers || []).length
        ? "<ul>" + record.answers.map(function (a) {
            return "<li>" + escHtml(a.q) + " → <b>" +
                   escHtml(a.answer) + "</b></li>";
          }).join("") + "</ul>"
        : "");
  }
  function rerenderAll() {
    if (typeof renderCats === "function") safe(function () { renderCats(); });
    if (typeof refreshCorrected === "function")
      safe(function () { refreshCorrected(); });
    if (typeof renderQuestions === "function")
      safe(function () { renderQuestions(); });
    if (typeof renderGhost === "function") safe(function () { renderGhost(); });
  }
  function importApproval(text) {
    return decodePayload(text).then(function (payload) {
      if (!payload || payload.kind === "approve" ||
          (payload.questions && !payload.approver && !payload.approvedAt))
        throw new Error("That is the client approval link itself, not " +
                        "the client's return (#approved) link. Send the " +
                        "first link to the client; import the link they send back.");
      if (!payload.checksum)
        throw new Error("That approval has no checksum, so it cannot be " +
                        "verified — it was NOT applied.");
      if (!payload.approver || !payload.approvedAt)
        throw new Error("That payload is not a client approval (no approver/time).");
      return sha256Hex(String(payload.brief || "")).then(function (hash) {
        if (payload.briefHash && payload.brief &&
            payload.briefHash !== hash)
          throw new Error("Brief hash mismatch — this approval does not " +
                          "match the brief inside it, so it was NOT applied.");
        return applyApproval(payload, hash);
      });
    }).catch(function (err) {
      sayError(err && err.message ? err.message : String(err));
      setText("approvalNote2",
        "Import failed: " + (err && err.message ? err.message : err));
      return null;
    });
  }
  function applyApproval(payload, briefHash) {
    var st = (typeof state !== "undefined") ? state : null;
    var answers = (payload.answers || []).filter(function (a) {
      return a && a.q && qualityOk(a.answer);
    });
    var skipped = (payload.answers || []).length - answers.length;
    answers = qualityRecords(answers);

    var request = storeGet(REQUEST_KEY);
    var currentHashPromise = sha256Hex(currentBriefText());
    return currentHashPromise.then(function (currentHash) {
      var matches = !!(st && st.analyzed &&
        ((request && request.id && request.id === payload.id) ||
         (briefHash && currentHash === briefHash)));
      var status, clarityAtImport = null;

      /* Answers go on record either way. */
      if (st && typeof recordAnswer === "function") {
        answers.forEach(function (a) {
          safe(function () { recordAnswer(a.key || "", a.q, a.answer); });
        });
      }

      if (matches) {
        /* Mark the settled items done (exact question first, then a
           unique key) so nothing is re-asked. */
        var pool = st.items.unclear.concat(st.items.missing);
        answers.forEach(function (a) {
          var targets = pool.filter(function (i) {
            return normQ(i.q) === normQ(a.q);
          });
          if (!targets.length && a.key) {
            var byKey = pool.filter(function (i) { return i.key === a.key; });
            if (byKey.length === 1) targets = byKey;
          }
          targets.forEach(function (i) {
            i.done = true;
            if (i.key && st.answers) st.answers[i.key] = a.answer;
          });
        });
        rerenderAll(); /* recomputes state.clarity via renderCats */
        clarityAtImport = (typeof st.clarity === "number") ? st.clarity : null;
        if (clarityAtImport !== null && clarityAtImport >= GATE) {
          st.approved = true;
          st.previewStale = true;
          if (typeof generateSuggestions === "function")
            st.suggestions = safe(function () {
              return generateSuggestions() || [];
            }, st.suggestions || []);
          rerenderAll();
          if (typeof renderSuggestions === "function")
            safe(function () { renderSuggestions(); });
          status = "approved";
          say("Client approval imported ✓ — clarity " + clarityAtImport +
              "/100 clears the gate. Ready to build.");
        } else {
          st.approved = false;
          status = "pending-clarity";
          sayError("Client approved, but clarity is " +
            (clarityAtImport === null ? "not scored" : clarityAtImport + "/100") +
            " — below the " + GATE + " gate. Rescan verdict with the " +
            "answers; no clarity, no build.");
        }
      } else {
        /* No matching debrief on this device: load brief + answers
           and park the approval as pending. Nothing self-certifies. */
        if (payload.brief) setBriefText(payload.brief, "replace");
        if (payload.clientName) {
          if (st) st.clientName = payload.clientName;
          var cn = el("clientName");
          if (cn) cn.value = payload.clientName;
        }
        if (st) st.approved = false;
        status = "pending-debrief";
        if (typeof renderQuestions === "function")
          safe(function () { renderQuestions(); });
        sayError("Client approval saved as pending — this device has no " +
                 "matching debrief. Debrief the loaded brief, then " +
                 "Rescan verdict with the answers. Build unlocks only " +
                 "at clarity " + GATE + "/100.");
      }

      var record = {
        v: 1, id: payload.id, status: status,
        approver: payload.approver, approvedAt: payload.approvedAt,
        importedAt: nowIso(), clientName: payload.clientName || "",
        briefHash: payload.briefHash || briefHash,
        clarityAtImport: clarityAtImport,
        answers: answers, skippedAnswers: skipped,
        checksum: payload.checksum
      };
      storeSet(RECORD_KEY, record);
      storeSet(BASELINE_KEY, {
        v: 1, id: payload.id, status: status,
        savedAt: nowIso(), approver: payload.approver,
        approvedAt: payload.approvedAt,
        clientName: payload.clientName || currentClientName(),
        brief: payload.brief || currentBriefText(),
        clarity: clarityAtImport !== null ? clarityAtImport
                 : (typeof payload.clarity === "number" ? payload.clarity : null),
        confirmed: (payload.confirmed && payload.confirmed.length)
          ? payload.confirmed : itemTexts("confirmed"),
        unclear: payload.unclear || itemTexts("unclear"),
        missing: payload.missing || itemTexts("missing"),
        rejected: (payload.rejected && payload.rejected.length)
          ? payload.rejected : rejectedTexts(),
        questions: payload.questions || [],
        answers: answers
      });
      renderApprovalRecord(record);
      updateScopeBaselineNote();
      setText("approvalNote2",
        status === "approved"
          ? "Approved by " + payload.approver + " ✓ — baseline saved for the scope-creep guard right below the approval box."
          : "Approval recorded as pending (" + status + "). " +
            (status === "pending-clarity"
              ? "Rescan verdict with the answers to re-score clarity."
              : "Debrief the loaded brief, then Rescan verdict with the answers."));
      var box = el("approvalRecord");
      if (box) safe(function () {
        box.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      return record;
    });
  }

  /* ---------------- intake ---------------- */
  function setIntake(msg) { setText("intakeStatus", msg); }
  function voiceLangValue() {
    var v = getValue("voiceLang").trim();
    if (/^hi/i.test(v)) return "hi-IN";
    if (/^en/i.test(v)) return "en-IN";
    return v || "en-IN";
  }
  function appendTranscript(text, sourceLabel) {
    var clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) {
      sayError("No speech was recognised in that audio — try a clearer " +
               "recording, or type/paste the message instead.");
      setIntake("Nothing recognised from " + sourceLabel + ".");
      return false;
    }
    setBriefText(clean, "append");
    setIntake("Added " + clean.length + " characters from " +
              sourceLabel + " to the brief ✓ — check it, then Debrief.");
    say("Transcript added to the brief ✓");
    var brief = el("brief");
    if (brief) safe(function () {
      brief.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    return true;
  }

  /* --- WhatsApp file / paste cleaning --- */
  function handleWhatsAppText(raw, sourceLabel) {
    var cleaned = cleanWhatsApp(raw);
    if (!cleaned) {
      sayError("Nothing usable in that WhatsApp text after removing " +
               "timestamps, system lines and media placeholders.");
      setIntake("WhatsApp clean found no message text.");
      return;
    }
    setBriefText(cleaned, "append");
    setIntake("Cleaned " + sourceLabel + ": " + cleaned.length +
              " characters of message text added to the brief ✓ " +
              "(timestamps, system lines and media placeholders removed).");
    say("WhatsApp messages cleaned into the brief ✓");
  }
  function wireWhatsAppIntake() {
    on("waFileBtn", "click", function () {
      var input = el("waFileInput");
      if (input) input.click();
      else sayError("WhatsApp file input is missing from this page build.");
    });
    on("waFileInput", "change", function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      if (/\.zip$/i.test(file.name)) {
        sayError("That is the WhatsApp export ZIP — unzip it and upload " +
                 "the _chat.txt inside (BriefReady cannot open ZIPs here).");
        setIntake("ZIP not opened — upload the _chat.txt from inside it.");
        return;
      }
      setIntake("Reading " + file.name + "…");
      file.text().then(function (text) {
        handleWhatsAppText(text, file.name);
      }, function () {
        sayError("Could not read " + file.name + " — export the chat " +
                 "again as .txt, or paste the messages into the brief box.");
      });
    });
    on("cleanWaBtn", "click", function () {
      var brief = el("brief");
      var raw = brief ? String(brief.value || "") : "";
      if (!raw.trim()) {
        sayError("Paste the WhatsApp messages into the brief box first, then clean.");
        return;
      }
      var cleaned = cleanWhatsApp(raw);
      if (!cleaned) {
        sayError("After cleaning, no message text was left — check the paste.");
        return;
      }
      brief.value = cleaned;
      fireBriefInput();
      setIntake("Brief cleaned ✓ — " + cleaned.length +
                " characters left (timestamps/system/media removed).");
      say("WhatsApp paste cleaned ✓");
    });
  }

  /* --- microphone (Web Speech API, interim results live) --- */
  var recognition = null, micWanted = false, micRestarts = 0;
  var micBase = "", micFinal = "";
  function setMicUi(listening) {
    var btn = el("micBtn");
    if (!btn) return;
    btn.setAttribute("aria-pressed", listening ? "true" : "false");
    btn.dataset.listening = listening ? "1" : "";
    if (!btn.dataset.label) btn.dataset.label = btn.textContent.trim();
    btn.textContent = listening ? "■ Stop listening" : btn.dataset.label;
  }
  function stopMic(finalNote) {
    micWanted = false;
    if (recognition) safe(function () { recognition.stop(); });
    setMicUi(false);
    if (finalNote) setIntake(finalNote);
  }
  function startMic() {
    var Ctor = root.SpeechRecognition || root.webkitSpeechRecognition;
    if (!Ctor) {
      sayError("Live mic dictation is not supported in this browser — " +
               "use Chrome/Edge, or upload a voice note below and " +
               "BriefReady will transcribe it here.");
      setIntake("Mic dictation unsupported in this browser.");
      return;
    }
    var brief = el("brief");
    micBase = brief ? String(brief.value || "").trim() : "";
    micFinal = "";
    micRestarts = 0;
    recognition = new Ctor();
    recognition.lang = voiceLangValue();
    recognition.interimResults = true;
    recognition.continuous = true;
    recognition.maxAlternatives = 1;
    recognition.onresult = function (event) {
      var interim = "";
      for (var i = event.resultIndex; i < event.results.length; i++) {
        var res = event.results[i];
        if (res.isFinal) micFinal += res[0].transcript + " ";
        else interim += res[0].transcript;
      }
      var live = (micBase + " " + micFinal + interim)
        .replace(/\s+/g, " ").trim();
      if (brief) { brief.value = live; fireBriefInput(); }
      setIntake("Listening (" + recognition.lang + ")… " +
                (interim ? "“" + interim.trim() + "”" : "speak now"));
    };
    recognition.onerror = function (event) {
      var code = event && event.error ? event.error : "unknown";
      if (code === "no-speech") {
        setIntake("No speech heard yet — keep talking, or tap Stop.");
        return;
      }
      micWanted = false;
      setMicUi(false);
      var msg = {
        "not-allowed": "Microphone permission was blocked — allow mic access for this site, or upload a voice note instead.",
        "service-not-allowed": "Speech service is not allowed here — upload a voice note instead.",
        "audio-capture": "No microphone was found — check the device, or upload a voice note.",
        "network": "Speech recognition needs a network connection in this browser — check it, or upload a voice note for on-device transcription.",
        "language-not-supported": "That language is not supported by this browser's speech service — try English (India)."
      }[code] || ("Mic dictation failed (" + code + ") — upload a voice note instead.");
      sayError(msg);
      setIntake(msg);
    };
    recognition.onend = function () {
      if (micWanted && micRestarts < 20) {
        /* Chrome ends sessions on pauses; restart while wanted. */
        micRestarts++;
        micBase = el("brief") ? String(el("brief").value || "").trim() : micBase;
        micFinal = "";
        setTimeout(function () {
          if (micWanted && recognition)
            safe(function () { recognition.start(); });
        }, 250);
        return;
      }
      setMicUi(false);
      if (!micWanted)
        setIntake("Mic stopped — transcript is in the brief box. Check it, then Debrief.");
    };
    micWanted = true;
    try {
      recognition.start();
      setMicUi(true);
      setIntake("Listening (" + recognition.lang + ")… speak the client's message.");
    } catch (e) {
      micWanted = false;
      setMicUi(false);
      sayError("Mic could not start: " + (e && e.message ? e.message : e));
    }
  }
  function wireMic() {
    if (!(root.SpeechRecognition || root.webkitSpeechRecognition)) {
      var mb = el("micBtn");
      if (mb) { mb.disabled = true; mb.title = "Live dictation needs Chrome/Edge — record or upload a voice note instead"; mb.textContent = "🎙 Speak (Chrome/Edge only)"; }
      setIntake("Live dictation needs Chrome/Edge in this browser — record or upload a voice note instead, it transcribes here.");
    }
    on("micBtn", "click", function () {
      if (micWanted) stopMic("Mic stopped — transcript is in the brief box.");
      else startMic();
    });
    on("voiceLang", "change", function () {
      setIntake("Voice language: " + voiceLangValue() +
                (micWanted ? " — applies next time you tap the mic." : "."));
    });
  }

  /* --- audio file / recording transcription (Whisper tiny) --- */
  var transcriberPromise = null;
  function loadTranscriber() {
    if (transcriberPromise) return transcriberPromise;
    setIntake("Loading Whisper tiny in your browser (first time " +
              "downloads the model, ~40 MB — after that it is cached)…");
    transcriberPromise = import(WHISPER_CDN).then(function (mod) {
      var pipeline = mod.pipeline || (mod.default && mod.default.pipeline);
      if (!pipeline) throw new Error("transcription library loaded without a pipeline");
      if (mod.env) {
        mod.env.allowLocalModels = false;
        mod.env.useBrowserCache = true;
      }
      return pipeline("automatic-speech-recognition", WHISPER_MODEL, {
        progress_callback: function (p) {
          if (p && p.status === "progress" && typeof p.progress === "number")
            setIntake("Downloading Whisper tiny… " +
                      Math.round(p.progress) + "%" +
                      (p.file ? " (" + p.file + ")" : ""));
          else if (p && p.status === "ready")
            setIntake("Whisper tiny ready — transcribing…");
        }
      });
    }).catch(function (err) {
      transcriberPromise = null; /* allow a retry */
      throw err;
    });
    return transcriberPromise;
  }
  /* Decode any browser-supported audio, mix to mono, resample 16 kHz
     (what Whisper expects). Returns a Float32Array. */
  function decodeTo16kMono(arrayBuffer) {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return Promise.reject(new Error(
      "this browser has no Web Audio decoder"));
    var ctx = new AC();
    return ctx.decodeAudioData(arrayBuffer.slice(0)).then(function (buffer) {
      var frames = Math.max(1, Math.ceil(buffer.duration * 16000));
      var Offline = root.OfflineAudioContext || root.webkitOfflineAudioContext;
      if (!Offline) {
        /* Manual mixdown + linear resample fallback. */
        var mono = mixdown(buffer);
        return resampleLinear(mono, buffer.sampleRate, 16000);
      }
      var offline = new Offline(1, frames, 16000);
      var src = offline.createBufferSource();
      src.buffer = buffer;
      src.connect(offline.destination);
      src.start(0);
      return offline.startRendering().then(function (rendered) {
        safe(function () { ctx.close(); });
        return rendered.getChannelData(0);
      });
    }, function () {
      safe(function () { ctx.close(); });
      throw new Error("the audio format could not be decoded in this " +
                      "browser (WhatsApp .opus sometimes fails outside " +
                      "Chrome — convert to .mp3/.wav, or use the mic)");
    });
  }
  function mixdown(buffer) {
    var len = buffer.length, out = new Float32Array(len);
    for (var ch = 0; ch < buffer.numberOfChannels; ch++) {
      var data = buffer.getChannelData(ch);
      for (var i = 0; i < len; i++) out[i] += data[i] / buffer.numberOfChannels;
    }
    return out;
  }
  function resampleLinear(input, fromRate, toRate) {
    if (fromRate === toRate) return input;
    var outLen = Math.max(1, Math.round(input.length * toRate / fromRate));
    var out = new Float32Array(outLen);
    var ratio = fromRate / toRate;
    for (var i = 0; i < outLen; i++) {
      var pos = i * ratio, lo = Math.floor(pos), hi = Math.min(lo + 1, input.length - 1);
      out[i] = input[lo] + (input[hi] - input[lo]) * (pos - lo);
    }
    return out;
  }
  function transcribeBlob(blob, sourceLabel) {
    if (!blob) return Promise.resolve(false);
    if (blob.size > 50 * 1024 * 1024) {
      sayError("That audio is over 50 MB — send a shorter voice note " +
               "(under ~10 minutes works best).");
      return Promise.resolve(false);
    }
    var audio = el("intakeAudio");
    if (audio && root.URL && URL.createObjectURL) {
      safe(function () {
        if (audio.dataset.objectUrl) URL.revokeObjectURL(audio.dataset.objectUrl);
        var url = URL.createObjectURL(blob);
        audio.dataset.objectUrl = url;
        audio.src = url;
        audio.hidden = false;
        if (audio.controls !== undefined) audio.controls = true;
      });
    }
    setIntake("Decoding " + sourceLabel + "…");
    return blob.arrayBuffer()
      .then(decodeTo16kMono)
      .then(function (samples) {
        var seconds = Math.round(samples.length / 16000);
        setIntake("Audio decoded (" + seconds + "s, 16 kHz mono) — " +
                  "loading Whisper tiny…");
        return loadTranscriber().then(function (transcriber) {
          setIntake("Transcribing " + seconds + "s with Whisper tiny " +
                    "on this device — long notes take a while…");
          var lang = voiceLangValue() === "hi-IN" ? "hindi" : "english";
          return transcriber(samples, {
            language: lang,
            task: "transcribe",
            chunk_length_s: 30,
            stride_length_s: 5,
            return_timestamps: false
          });
        });
      })
      .then(function (out) {
        var text = typeof out === "string" ? out : (out && out.text) || "";
        return appendTranscript(text, sourceLabel);
      })
      .catch(function (err) {
        var msg = "Transcription failed: " +
          (err && err.message ? err.message : String(err)) +
          ". Nothing was added to the brief. Try Chrome, a shorter " +
          "note, .mp3/.wav, or the mic button.";
        sayError(msg);
        setIntake(msg);
        return false;
      });
  }
  function wireVoiceFile() {
    on("voiceFileBtn", "click", function () {
      var input = el("voiceFileInput");
      if (input) input.click();
      else sayError("Voice-note file input is missing from this page build.");
    });
    on("voiceFileInput", "change", function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (file) transcribeBlob(file, file.name);
    });
  }

  /* --- record a voice note, then transcribe the same way --- */
  var recorder = null, recordChunks = [], recordStream = null;
  function setRecordUi(recording) {
    var btn = el("recordBtn");
    if (!btn) return;
    btn.setAttribute("aria-pressed", recording ? "true" : "false");
    if (!btn.dataset.label) btn.dataset.label = btn.textContent.trim();
    btn.textContent = recording ? "■ Stop & transcribe" : btn.dataset.label;
  }
  function wireRecord() {
    on("recordBtn", "click", function () {
      if (recorder && recorder.state === "recording") {
        recorder.stop();
        return;
      }
      if (!root.MediaRecorder || !navigator.mediaDevices ||
          !navigator.mediaDevices.getUserMedia) {
        sayError("Recording is not supported in this browser — upload " +
                 "a voice note or use the mic dictation button.");
        return;
      }
      navigator.mediaDevices.getUserMedia({ audio: true })
        .then(function (stream) {
          recordStream = stream;
          recordChunks = [];
          recorder = new MediaRecorder(stream);
          recorder.ondataavailable = function (e) {
            if (e.data && e.data.size) recordChunks.push(e.data);
          };
          recorder.onstop = function () {
            setRecordUi(false);
            safe(function () {
              recordStream.getTracks().forEach(function (t) { t.stop(); });
            });
            var blob = new Blob(recordChunks,
              { type: recorder.mimeType || "audio/webm" });
            recorder = null;
            if (!blob.size) {
              sayError("The recording was empty — try again closer to the mic.");
              return;
            }
            transcribeBlob(blob, "your recording");
          };
          recorder.start();
          setRecordUi(true);
          setIntake("Recording… tap Stop & transcribe when done.");
        })
        .catch(function (err) {
          sayError("Microphone access failed (" +
                   (err && err.name ? err.name : err) +
                   ") — allow mic access, or upload a voice note.");
        });
    });
  }

  /* --- share target: ?text=&title=&url= loads the brief --- */
  function handleShareTarget() {
    if (!root.location || typeof URLSearchParams === "undefined") return;
    var params = new URLSearchParams(root.location.search || "");
    var text = (params.get("text") || "").trim();
    var title = (params.get("title") || "").trim();
    var url = (params.get("url") || "").trim();
    if (!text && !title) return;
    var incoming = text || title;
    if (title && text && text.indexOf(title) === -1)
      incoming = title + "\n" + text;
    if (url && incoming.indexOf(url) === -1) incoming += "\n" + url;
    if (looksLikeWhatsApp(incoming)) incoming = cleanWhatsApp(incoming);
    if (incoming && setBriefText(incoming, "append")) {
      setIntake("Shared text loaded into the brief ✓ — check it, then Debrief.");
      say("Shared message loaded ✓");
    }
    /* Drop the query so a reload does not append it twice. */
    safe(function () {
      root.history.replaceState(null, "",
        root.location.pathname + (root.location.hash || ""));
    });
  }

  /* ---------------- scope-creep guard ---------------- */
  var lastScopeResult = null;

  function currentApprovedBaseline() {
    var st = (typeof state !== "undefined") ? state : null;
    if (!st || !st.analyzed || !st.approved) return null;
    return {
      v: 1, status: "approved", savedAt: nowIso(),
      clientName: currentClientName(),
      brief: currentBriefText(),
      clarity: (typeof st.clarity === "number") ? st.clarity : null,
      confirmed: itemTexts("confirmed"),
      unclear: itemTexts("unclear"),
      missing: itemTexts("missing"),
      rejected: rejectedTexts(),
      answers: qualityRecords(st.answerRecords || [])
        .map(function (r) { return { key: r.key || "", q: r.q, answer: r.answer }; })
    };
  }
  function getBaseline() {
    return storeGet(BASELINE_KEY) || currentApprovedBaseline();
  }
  function updateScopeBaselineNote() {
    var note = el("scopeBaselineNote");
    if (!note) return;
    var base = getBaseline();
    if (!base) {
      note.textContent = "No approved baseline yet — get the client " +
        "approval imported first (or approve, then “Use current " +
        "approved brief”). Scope checks compare against that baseline.";
      return;
    }
    note.textContent = "Baseline: " +
      (base.clientName ? base.clientName + " · " : "") +
      ((base.confirmed || []).length) + " confirmed item" +
      ((base.confirmed || []).length === 1 ? "" : "s") +
      (base.approver ? " · approved by " + base.approver : "") +
      (base.approvedAt ? " on " + safe(function () {
          return new Date(base.approvedAt).toLocaleDateString();
        }, base.approvedAt) : "") +
      (typeof base.clarity === "number"
        ? " · clarity " + base.clarity + "/100" : "") +
      (base.status && base.status !== "approved"
        ? " · ⚠ approval still " + base.status +
          " — finish the rescan before treating this as final"
        : " ✓");
  }
  function normalizeScopeItems(raw) {
    var items = [];
    function push(type, text, baselineText, reason) {
      var t = String(type || "").toUpperCase();
      if (["NEW", "CHANGED", "SAME", "CONTRADICTION"].indexOf(t) === -1) {
        if (/contra|conflict|opposite/.test(t.toLowerCase())) t = "CONTRADICTION";
        else if (/change|modif|differ/.test(t.toLowerCase())) t = "CHANGED";
        else if (/same|covered|existing|already/.test(t.toLowerCase())) t = "SAME";
        else t = "NEW";
      }
      var clean = String(text || "").trim();
      if (clean) items.push({ type: t, text: clean,
        baselineText: String(baselineText || "").trim(),
        reason: String(reason || "").trim() });
    }
    if (Array.isArray(raw)) {
      raw.forEach(function (i) {
        if (typeof i === "string") push("NEW", i, "", "");
        else if (i) push(i.type || i.kind || i.status || i.category,
                         i.text || i.item || i.clause || i.request,
                         i.baselineText || i.baseline || i.was,
                         i.reason || i.why || i.note);
      });
    } else if (raw && typeof raw === "object") {
      [["NEW", raw.new], ["CHANGED", raw.changed],
       ["SAME", raw.same], ["CONTRADICTION", raw.contradictions]]
        .forEach(function (pair) {
          (pair[1] || []).forEach(function (i) {
            if (typeof i === "string") push(pair[0], i, "", "");
            else if (i) push(pair[0], i.text || i.item,
                             i.baselineText || i.baseline,
                             i.reason || i.why);
          });
        });
    }
    return items;
  }
  function scopeResultFromApi(data, baseline) {
    var items = normalizeScopeItems(
      data && (data.items || data.changes || data.diff || data.results || data));
    if (!items.length) return null;
    var counts = { NEW: 0, CHANGED: 0, SAME: 0, CONTRADICTION: 0 };
    items.forEach(function (i) { counts[i.type]++; });
    var baseClarity = (typeof data.clarityEstimate === "number")
      ? null
      : (baseline && typeof baseline.clarity === "number"
          ? baseline.clarity : GATE);
    var drop = (typeof data.clarityDrop === "number") ? data.clarityDrop
      : counts.NEW * 6 + counts.CHANGED * 8 + counts.CONTRADICTION * 15;
    return {
      source: "api",
      items: items,
      counts: counts,
      clarityDrop: drop,
      clarityEstimate: (typeof data.clarityEstimate === "number")
        ? data.clarityEstimate
        : (typeof data.estimatedClarity === "number")
          ? data.estimatedClarity
          : Math.max(0, Math.min(100, baseClarity - drop)),
      summary: String(data.summary || (counts.NEW + " new · " +
        counts.CHANGED + " changed · " + counts.CONTRADICTION +
        " contradictions · " + counts.SAME + " already approved"))
    };
  }
  function gibberishCheck(text) {
    if (typeof isUsableRequest === "function") {
      var res = safe(function () { return isUsableRequest(text); }, null);
      if (res) return !!res.gibberish;
    }
    var words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (words.length < 2) return true;
    var letters = String(text).replace(/[^a-z]/gi, "");
    if (letters.length >= 8) {
      var vowels = (letters.match(/[aeiou]/gi) || []).length;
      if (vowels / letters.length < 0.15) return true;
    }
    return false;
  }
  function renderScopeResult(result, fallbackReason) {
    lastScopeResult = result;
    var box = el("scopeResult");
    if (!box) return;
    var order = ["CONTRADICTION", "NEW", "CHANGED", "SAME"];
    var actionable = result.items.filter(function (i) {
      return i.type !== "SAME";
    });
    var estimate = result.clarityEstimate;
    box.innerHTML =
      "<p><b>" + escHtml(result.summary) + "</b></p>" +
      "<p>" + (result.source === "api"
          ? "Checked by AI against the approved baseline."
          : "⚠ Local keyword check (AI scope check unavailable" +
            (fallbackReason ? ": " + escHtml(fallbackReason) : "") +
            ") — a rough guide, not a verdict. Re-run when online " +
            "before quoting the client.") +
        " Clarity re-open estimate: <b>~" + escHtml(estimate) +
        "/100</b> (was " + escHtml(estimate + result.clarityDrop) +
        " before this message; estimate only — a Rescan decides)." +
        (estimate < GATE && actionable.length
          ? " That is below the " + GATE + " gate: pause, confirm " +
            "scope/price/date with the client, then rescan."
          : "") +
      "</p>" +
      (result.items.length
        ? order.map(function (type) {
            var group = result.items.filter(function (i) {
              return i.type === type;
            });
            if (!group.length) return "";
            return "<h4>" + type + " (" + group.length + ")</h4><ul>" +
              group.map(function (i) {
                return "<li><b>" + escHtml(i.text) + "</b>" +
                  (i.baselineText
                    ? "<br><span>Approved: " + escHtml(i.baselineText) +
                      "</span>" : "") +
                  (i.reason ? "<br><span>" + escHtml(i.reason) +
                      "</span>" : "") +
                  "</li>";
              }).join("") + "</ul>";
          }).join("")
        : "<p>No clauses found in that message.</p>") +
      (actionable.length
        ? "<p><button type=\"button\" id=\"scopeAddBtn\">Add " +
          actionable.length + " new/changed item" +
          (actionable.length === 1 ? "" : "s") +
          " as missing questions + re-open approval</button></p>"
        : "<p>✓ Nothing outside the approved scope — keep building.</p>");
    var addBtn = el("scopeAddBtn");
    if (addBtn) addBtn.addEventListener("click", addScopeItemsAsQuestions);
    safe(function () {
      box.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }
  function addScopeItemsAsQuestions() {
    var st = (typeof state !== "undefined") ? state : null;
    if (!st || !lastScopeResult) return;
    if (!st.analyzed) {
      sayError("Debrief the brief first — scope questions attach to a verdict.");
      return;
    }
    var maxId = 0;
    ["confirmed", "unclear", "missing"].forEach(function (cat) {
      (st.items[cat] || []).forEach(function (i) {
        if (typeof i.id === "number" && i.id > maxId) maxId = i.id;
      });
    });
    var existing = {};
    st.items.missing.concat(st.items.unclear).forEach(function (i) {
      existing[normQ(i.text)] = true;
    });
    var added = 0;
    lastScopeResult.items
      .filter(function (i) { return i.type !== "SAME"; })
      .forEach(function (i, n) {
        var text = (i.type === "CONTRADICTION" ? "Contradiction after approval: "
                  : i.type === "CHANGED" ? "Changed after approval: "
                  : "New after approval: ") + i.text;
        if (existing[normQ(text)]) return;
        existing[normQ(text)] = true;
        st.items.missing.push({
          id: ++maxId,
          text: text,
          quote: i.text,
          done: false,
          key: "scope-" + Date.now().toString(36) + "-" + n,
          priority: i.type === "NEW" ? "should" : "must",
          q: "After approval you asked: “" + i.text + "” — is this in " +
             "scope, and what is the updated price/date for it?",
          noAsk: false
        });
        added++;
      });
    if (!added) {
      say("Those scope items are already on the missing list.");
      return;
    }
    st.approved = false;
    st.previewStale = true;
    rerenderAll();
    var btn = el("scopeAddBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Added ✓ approval re-opened"; }
    say(added + " scope item" + (added === 1 ? "" : "s") +
        " added as missing questions — approval re-opened until the " +
        "client confirms scope/price/date.");
  }
  function checkScope() {
    var message = getValue("scopeInput").trim();
    if (looksLikeWhatsApp(message)) message = cleanWhatsApp(message);
    if (!message) {
      sayError("Paste the client's new message first — that is what gets checked.");
      return Promise.resolve(null);
    }
    if (gibberishCheck(message)) {
      sayError("That does not look like a real client message — paste " +
               "the actual words they sent.");
      return Promise.resolve(null);
    }
    var baseline = getBaseline();
    if (!baseline) {
      sayError("No approved baseline to compare against — import the " +
               "client approval first, or use the current approved brief.");
      updateScopeBaselineNote();
      return Promise.resolve(null);
    }
    var btn = el("scopeCheckBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Checking scope…"; }
    var box = el("scopeResult");
    if (box) box.innerHTML = "<p>Checking against the approved baseline…</p>";

    var controller = (typeof AbortController !== "undefined")
      ? new AbortController() : null;
    var timer = controller
      ? setTimeout(function () { controller.abort(); }, 45000) : null;
    var finish = function (result, fallbackReason) {
      if (timer) clearTimeout(timer);
      if (btn) { btn.disabled = false; btn.textContent = "Check against approved brief"; syncFinalGates(); }
      renderScopeResult(result, fallbackReason);
      return result;
    };
    if (typeof fetch === "undefined")
      return Promise.resolve(finish(localScopeDiff(baseline, message),
                                    "no fetch in this browser"));
    return fetch("/api/scope", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller ? controller.signal : undefined,
      body: JSON.stringify({
        baseline: baseline,
        newMessage: message,
        message: message,
        text: message,
        clientName: baseline.clientName || currentClientName()
      })
    }).then(function (res) {
      if (!res.ok) throw new Error("server answered " + res.status);
      return res.json();
    }).then(function (data) {
      var parsed = scopeResultFromApi(data, baseline);
      if (!parsed) throw new Error("AI reply had no usable diff");
      return finish(parsed, "");
    }).catch(function (err) {
      var reason = (err && err.name === "AbortError")
        ? "timed out after 45s"
        : (err && err.message ? err.message : String(err));
      return finish(localScopeDiff(baseline, message), reason);
    });
  }
  function wireScope() {
    on("scopeCheckBtn", "click", function () { checkScope(); });
    on("scopeUseCurrentBtn", "click", function () {
      var baseline = currentApprovedBaseline();
      if (!baseline) {
        sayError("Current brief is not approved yet — only an approved " +
                 "brief can become the scope baseline (no self-certifying).");
        return;
      }
      storeSet(BASELINE_KEY, baseline);
      updateScopeBaselineNote();
      say("Current approved brief saved as the scope baseline ✓");
    });
    updateScopeBaselineNote();
  }

  /* ---------------- wiring + hash routing ---------------- */
  function handleHash() {
    var hash = (root.location && root.location.hash) || "";
    var approve = hash.match(/^#approve=([A-Za-z0-9._\-]+)/);
    var approved = hash.match(/^#approved=([A-Za-z0-9._\-]+)/);
    if (approve) {
      decodePayload(approve[1]).then(function (payload) {
        if (!payload || !payload.brief)
          throw new Error("That approval link carries no brief.");
        if (!payload.checksum)
          throw new Error("That approval link has no checksum, so it " +
                          "cannot be trusted — ask for a fresh link.");
        renderClientApproval(payload);
      }).catch(function (err) {
        hideIntro();
        var wrap = el("clientApproval"), body = el("clientApprovalBody");
        if (wrap && body) {
          wrap.hidden = false;
          body.innerHTML = "<p><b>This approval link could not be opened.</b> " +
            escHtml(err && err.message ? err.message : String(err)) +
            " Please ask the sender for the full, fresh link.</p>";
        }
        sayError(err && err.message ? err.message : String(err));
      });
      return true;
    }
    if (approved) {
      hideIntro();
      importApproval(approved[1]);
      return true;
    }
    return false;
  }
  function wireApproval() {
    on("genApprovalBtn", "click", function () { generateApprovalLink(); });
    on("copyApprovalBtn", "click", function () {
      var link = lastApprovalLink || getValue("approvalLinkOut").trim();
      if (!link || link.indexOf("#approve=") === -1) {
        sayError("Generate the approval link first, then copy it.");
        return;
      }
      copyOwn(link, "Approval link copied ✓ — send it to the client.");
    });
    on("waApprovalLink", "click", function (e) {
      var node = el("waApprovalLink");
      var url = node && node.dataset ? node.dataset.waUrl : "";
      if (!url) {
        e.preventDefault();
        sayError("Generate the approval link first, then send it on WhatsApp.");
        return;
      }
      if (node.tagName !== "A") {
        e.preventDefault();
        root.open(url, "_blank", "noopener");
      }
    });
    on("importApprovalBtn", "click", function () {
      var text = getValue("importApprovalText").trim();
      if (!text) {
        sayError("Paste the client's #approved return link (or approval JSON) first.");
        return;
      }
      importApproval(text);
    });
    var saved = storeGet(RECORD_KEY);
    if (saved) renderApprovalRecord(saved);
  }

  /* v67 critic fixes: honest button gating (no click-to-error) */
  function syncFinalGates() {
    var st = (typeof state !== "undefined") ? state : null;
    var hasDebrief = !!(st && st.analyzed) ||
      (doc && doc.body && doc.body.classList.contains("has-debrief"));
    var gen = el("genApprovalBtn");
    if (gen && !gen.dataset.busy) gen.disabled = !hasDebrief;
    /* v71: Copy is NEVER hard-disabled (live v70 stayed greyed —
       stale cached JS paired with the new API). It stays clickable;
       the click handler validates and shows the exact error. Visual
       readiness is via .is-ready / aria-disabled only. */
    var copyBtn = el("copyApprovalBtn");
    if (copyBtn) {
      var hasLink = Boolean(lastApprovalLink) ||
        getValue("approvalLinkOut").trim().indexOf("#approve=") !== -1;
      copyBtn.disabled = false;
      copyBtn.removeAttribute("disabled");
      copyBtn.setAttribute("aria-disabled", hasLink ? "false" : "true");
      copyBtn.classList.toggle("is-ready", hasLink);
    }
    var base = null;
    try { base = getBaseline(); } catch (e) { base = null; }
    var useCur = el("scopeUseCurrentBtn");
    if (useCur) useCur.disabled = !(st && st.analyzed && st.approved);
    var check = el("scopeCheckBtn");
    var scopeText = getValue("scopeInput").trim();
    if (check && check.textContent.indexOf("Checking") !== 0)
      check.disabled = !(base && scopeText);
    var brief = el("brief");
    var clean = el("cleanWaBtn");
    if (clean) clean.disabled = !(brief && String(brief.value || "").trim());
  }
  function init() {
    if (!doc) return;
    wireApproval();
    wireWhatsAppIntake();
    wireMic();
    wireVoiceFile();
    wireRecord();
    wireScope();
    syncFinalGates();
    setInterval(syncFinalGates, 700);
    on("scopeInput", "input", syncFinalGates);
    on("brief", "input", syncFinalGates);
    handleShareTarget();
    handleHash();
    if (root.addEventListener)
      root.addEventListener("hashchange", handleHash);
  }

  root.BriefReadyFinal = {
    cleanWhatsApp: cleanWhatsApp,
    localScopeDiff: localScopeDiff,
    encodePayload: encodePayload,
    decodePayload: decodePayload,
    /* Extra handles for the parent page / debugging. */
    generateApprovalLink: generateApprovalLink,
    importApproval: importApproval,
    checkScope: checkScope,
    transcribeBlob: transcribeBlob,
    getBaseline: getBaseline
  };

  if (doc) {
    if (doc.readyState === "loading")
      doc.addEventListener("DOMContentLoaded", init);
    else init();
  }
})();
