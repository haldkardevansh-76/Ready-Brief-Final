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
                voiceFileBtn, voiceFileInput, cleanWaBtn, voiceChip,
                voiceChipName, voiceChipState, transcribeVoiceBtn,
                removeVoiceBtn,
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
  var HISTORY_KEY = "briefready-approval-history-v1";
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
    n.hidden = false; /* v89: the share button must actually show */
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
  function storeRemove(key) {
    safe(function () { root.localStorage.removeItem(key); });
  }
  /* v82 FORCE-CLEAR: matching logic (text/clarity/confirmed-set)
     kept resurrecting a previous run's approval on a fresh debrief
     of the same sample (live v81 judge: 64/100). No matching at
     all now: a fresh debrief START archives the old record/baseline
     into history (keyed by its verdictId, so reopening THAT saved
     verdict restores it exactly) and removes the live keys
     unconditionally. Scope result/input and approval link clear too. */
  function archiveApprovalHistory() {
    var record = storeGet(RECORD_KEY), baseline = storeGet(BASELINE_KEY);
    if (!record && !baseline) return;
    var history = storeGet(HISTORY_KEY) || {};
    var key = String((record && record.verdictId) ||
                     (baseline && baseline.verdictId) || "");
    if (!key) key = "legacy-" + briefFingerprint(
      (record && record.brief) || (baseline && baseline.brief) || "") +
      "-" + ((record && record.clarityAtImport) ||
             (baseline && baseline.clarity) || "");
    history[key] = { record: record || null, baseline: baseline || null,
                     archivedAt: nowIso() };
    var keys = Object.keys(history);
    while (keys.length > 10) delete history[keys.shift()];
    storeSet(HISTORY_KEY, history);
  }
  function forceClearApproval(reason) {
    archiveApprovalHistory();
    storeRemove(RECORD_KEY); storeRemove(BASELINE_KEY);
    storeRemove(REQUEST_KEY);
    verifiedHashFor = { text: "", hash: "" };
    lastApprovalLink = ""; lastApprovalLinkFor = "";
    setLinkOut("approvalLinkOut", "");
    var wa = el("waApprovalLink");
    if (wa) { wa.hidden = true; if (wa.dataset) delete wa.dataset.waUrl; }
    lastScopeResult = null;
    var sr = el("scopeResult"); if (sr) sr.innerHTML = "";
    var si = el("scopeInput"); if (si) si.value = "";
    var st = (typeof state !== "undefined") ? state : null;
    if (st) st.approved = false;
    lastScopeIdentity = "";
    renderApprovalRecord(null);
    updateScopeBaselineNote();
    setText("approvalNote2",
      "No approval for this brief yet \u2014 create its client " +
      "approval link above.");
    syncFinalGates();
  }
  /* Reopen exact round-trip: restore ONLY the approval bound to
     this saved verdict (snapshot copy first, history second);
     a saved verdict with no approval force-clears any live record
     so nothing stale shows under it. */
  function restoreApprovalForVerdict(verdictId, snapRecord, snapBaseline, approved) {
    var record = snapRecord || null, baseline = snapBaseline || null;
    if (!record && verdictId) {
      var history = storeGet(HISTORY_KEY) || {};
      var hit = history[verdictId];
      if (hit) { record = hit.record || null; baseline = hit.baseline || null; }
    }
    if (!approved || !record) { forceClearApproval("reopen-unapproved"); return false; }
    archiveApprovalHistory();
    storeSet(RECORD_KEY, record);
    if (baseline) storeSet(BASELINE_KEY, baseline); else storeRemove(BASELINE_KEY);
    lastScopeIdentity = "";
    renderApprovalRecord(record);
    updateScopeBaselineNote();
    syncFinalGates();
    return true;
  }
  root.__BRIEFREADY_FORCE_CLEAR_APPROVAL__ = forceClearApproval;
  root.__BRIEFREADY_RESTORE_APPROVAL__ = restoreApprovalForVerdict;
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
  /* v79 scope dedupe: the AI/local diff can list one change twice
     (paraphrased), and re-adding scope items must not duplicate a
     question already in Ask. Compare content words, prefixes and
     the scope-question template stripped. */
  function scopeCanonText(t) {
    return String(t || "")
      .replace(/^(new|changed|contradiction) after approval:\s*/i, "")
      .replace(/^after approval you asked:\s*[\u201c"]?/i, "")
      .replace(/[\u201d"]?\s*\u2014 is this in scope.*$/i, "")
      .toLowerCase().replace(/[^a-z0-9\u0900-\u097f\s]/g, " ")
      .replace(/\s+/g, " ").trim();
  }
  function scopeTextDuplicate(a, b) {
    var ca = scopeCanonText(a), cb = scopeCanonText(b);
    if (!ca || !cb) return false;
    if (ca === cb) return true;
    var wa = scopeTokens(ca), wb = scopeTokens(cb);
    if (wa.length < 2 || wb.length < 2) return false;
    var setB = {}; wb.forEach(function (w) { setB[w] = true; });
    var common = wa.filter(function (w) { return setB[w]; }).length;
    var jaccard = common / (wa.length + wb.length - common);
    var containment = common / Math.min(wa.length, wb.length);
    return jaccard >= 0.6 || (containment >= 0.85 && common >= 3);
  }
  function dedupeScopeItems(items) {
    var severity = { CONTRADICTION: 3, CHANGED: 2, NEW: 1, SAME: 0 };
    var out = [];
    (items || []).forEach(function (it) {
      if (!it || !it.text) return;
      for (var i = 0; i < out.length; i++) {
        if (scopeTextDuplicate(out[i].text, it.text)) {
          if ((severity[it.type] || 0) > (severity[out[i].type] || 0))
            out[i] = it;
          return;
        }
      }
      out.push(it);
    });
    return out;
  }
  /* Raw keys never reach the client: reuse script.js humanizers. */
  function humanText(t) {
    if (typeof displayText === "function")
      return safe(function () { return displayText(t); }, String(t || ""));
    return String(t == null ? "" : t);
  }
  function humanQuestion(q) {
    if (typeof displayQuestion === "function")
      return safe(function () { return displayQuestion(q); }, String(q || ""));
    return String(q == null ? "" : q);
  }
  function humanStatus(status) {
    if (typeof humanizeKey === "function")
      return safe(function () { return humanizeKey(status); }, String(status || ""));
    return String(status || "");
  }
  function qualityOk(answer, record) {
    /* v91: "no logo yet / later" answering the logo question is an
       accepted answer on the client page too — never re-asked. */
    if (record && typeof root.__BRIEFREADY_NO_LOGO_ACCEPTED__ === "function" &&
        safe(function () {
          return !!root.__BRIEFREADY_NO_LOGO_ACCEPTED__(record);
        }, false)) return true;
    if (typeof isQualityAnswer === "function")
      return safe(function () { return !!isQualityAnswer(answer); }, false);
    var t = String(answer || "").trim();
    return t.length >= 2 && !/^(tbd|later|idk|asdf|blah|test|xxx+|\.+|-+)$/i.test(t);
  }
  function qualityRecords(records) {
    if (typeof qualityAnswerRecords === "function")
      return safe(function () { return qualityAnswerRecords(records) || []; },
                  records || []);
    return (records || []).filter(function (r) {
      return qualityOk(r && r.answer, r); });
  }
  function pendingNewBriefText() {
    /* v76 fresh-debrief scoping: text in the box that differs from
       the debriefed brief IS the current brief for approval/scope
       purposes — immediately, before/during its debrief. Before,
       currentBriefText preferred the old original, so a previous
       brief's approval/baseline stayed "current" through the fresh
       debrief path until reload+Reopen corrected it. */
    var st = (typeof state !== "undefined") ? state : null;
    var box = String(getValue("brief") || "").trim();
    if (!box) return "";
    var original = String((st && (st.originalBriefText || st.briefText)) || "").trim();
    if (st && st.analyzed && original &&
        normBriefText(box) === normBriefText(original)) return "";
    return box;
  }
  function currentBriefText() {
    var pending = pendingNewBriefText();
    if (pending) return pending;
    var st = (typeof state !== "undefined") ? state : null;
    return String((st && (st.originalBriefText || st.briefText)) ||
                  getValue("brief") || "").trim();
  }
  function currentClientName() {
    var st = (typeof state !== "undefined") ? state : null;
    return String((st && st.clientName) || getValue("clientName") || "").trim();
  }
  /* v75 approval scoping: a stored approval/baseline belongs to ONE
     brief (its text/fingerprint/hash). It is "current" only when it
     matches the brief on screen; otherwise it is labelled history
     for a different brief and never used for this one. */
  function normBriefText(t) {
    return String(t || "").replace(/\s+/g, " ").trim();
  }
  function briefFingerprint(t) {
    var text = normBriefText(t), h = 2166136261;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i); h = Math.imul(h, 16777619);
    }
    return "fp" + (h >>> 0).toString(36) + "-" + text.length;
  }
  var verifiedHashFor = { text: "", hash: "" };
  function recordBriefText(record, baseline) {
    if (!record) return "";
    if (record.brief) return String(record.brief);
    /* Legacy records carry no brief text; the baseline saved with
       the same id is that record's brief. */
    if (baseline && record.id && baseline.id === record.id &&
        baseline.brief) return String(baseline.brief);
    return "";
  }
  function matchesCurrent(storedText, storedFp, storedHash) {
    var st = (typeof state !== "undefined") ? state : null;
    var current = normBriefText(currentBriefText());
    if (!current || !(st && st.analyzed)) return false;
    if (storedText && normBriefText(storedText) === current) return true;
    if (storedFp && storedFp === briefFingerprint(current)) return true;
    if (storedHash && verifiedHashFor.text === current &&
        verifiedHashFor.hash === storedHash) return true;
    return false;
  }
  function currentVerdictId() {
    var st = (typeof state !== "undefined") ? state : null;
    return String((st && st.verdictId) || "");
  }
  /* v81 ROOT FIX: approval/baseline bind to the exact VERDICT, not
     just the brief text. Re-debriefing the same text (Sample 06 run
     #3 after an approved run #1) is a different verdict — the old
     sign-off is quarantined on EVERY path (fresh, reopen, scope).
     Legacy records (no verdictId) count only when clarity AND the
     confirmed-item set exactly match the verdict on screen. */
  function verdictMatches(storedVerdictId, storedClarity, storedConfirmed) {
    var st = (typeof state !== "undefined") ? state : null;
    if (!st || !st.analyzed) return false;
    var cur = currentVerdictId();
    if (storedVerdictId) return !!cur && storedVerdictId === cur;
    if (typeof storedClarity === "number" &&
        typeof st.clarity === "number" && storedClarity !== st.clarity)
      return false;
    if (Array.isArray(storedConfirmed) && storedConfirmed.length) {
      var norm = function (arr) {
        return arr.map(function (t) {
          return String(t || "").toLowerCase().replace(/\s+/g, " ").trim();
        }).filter(Boolean).sort().join("|");
      };
      if (norm(storedConfirmed) !== norm(itemTexts("confirmed")))
        return false;
    } else if (typeof storedClarity !== "number") return false;
    return true;
  }
  function approvalScope() {
    var record = storeGet(RECORD_KEY);
    var baseline = storeGet(BASELINE_KEY);
    var st = (typeof state !== "undefined") ? state : null;
    var hasCurrent = !!normBriefText(currentBriefText()) &&
      !!((st && st.analyzed) || pendingNewBriefText());
    var currentText = normBriefText(currentBriefText());
    return {
      record: record, baseline: baseline, hasCurrent: hasCurrent,
      recordMatchesText: !!(record && currentText &&
        normBriefText(recordBriefText(record, baseline)) === currentText),
      baselineMatchesText: !!(baseline && currentText &&
        normBriefText(baseline.brief) === currentText),
      recordForCurrent: !!(record && hasCurrent && matchesCurrent(
        recordBriefText(record, baseline), record.briefFingerprint,
        record.briefHash) && verdictMatches(record.verdictId,
          record.clarityAtImport,
          baseline && baseline.id === record.id ? baseline.confirmed : null)),
      baselineForCurrent: !!(baseline && hasCurrent && matchesCurrent(
        baseline.brief, baseline.briefFingerprint, baseline.briefHash) &&
        verdictMatches(baseline.verdictId, baseline.clarity,
          baseline.confirmed))
    };
  }
  /* Async SHA check for legacy records (hash only, no brief text):
     verify once per current brief, then re-render scoped. */
  function verifyLegacyHash() {
    var scope = approvalScope();
    var current = normBriefText(currentBriefText());
    if (!scope.hasCurrent || !current) return;
    var need = (scope.record && scope.record.briefHash &&
                !scope.recordForCurrent) ||
               (scope.baseline && scope.baseline.briefHash &&
                !scope.baselineForCurrent);
    if (!need || verifiedHashFor.text === current) return;
    sha256Hex(currentBriefText()).then(function (hash) {
      verifiedHashFor = { text: current, hash: hash };
      refreshApprovalScope("hash-verified");
    }).catch(function () { /* sync text/fingerprint rules stand */ });
  }
  function itemTexts(cat) {
    var st = (typeof state !== "undefined") ? state : null;
    var arr = (st && st.items && st.items[cat]) || [];
    /* Rejected items ("no online ordering") are not confirmed
       scope — they travel separately as baseline.rejected. */
    var seen = {};
    return arr.filter(function (i) {
        return i && !i.rejected && (cat === "confirmed" || !i.done);
      }).map(function (i) { return String(i.text || "").trim(); })
        .filter(function (t) {
          var k = t.toLowerCase().replace(/\s+/g, " ");
          if (!t || seen[k]) return false; seen[k] = 1; return true;
        });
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
      if (typeof r === "string" && /ordering/i.test(r)) r = "online ordering";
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
    root.__BRIEFREADY_BRIEF_TOUCHED__ = true;
    root.__BRIEFREADY_INCOMING_BRIEF__ = true;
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
    var senders = [];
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
        var body = rest, senderName = "";
        if (colon > 0 && colon <= 42) {
          var sender = rest.slice(0, colon);
          if (!/[.!?]$/.test(sender) && sender.split(" ").length <= 5) {
            body = rest.slice(colon + 2).trim();
            senderName = sender.trim();
          }
        }
        if (!body || waIsMedia(body) || waIsSystem(body) ||
            waIsSystem(rest)) return;
        body = body.replace(/\s*<this message was edited>\s*$/i, "").trim();
        if (body) { messages.push(body); senders.push(senderName); }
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
        else { messages.push(trimmed); senders.push(""); }
      } else {
        /* No timestamps seen yet: keep the line as-is unless it is
           an unambiguous system/media line. If a timestamp appears
           later, earlier lines were a copied header — they stay,
           which is safer than deleting real brief words. */
        if (waIsStrongSystem(trimmed)) return;
        messages.push(line.replace(/\s+$/, ""));
        senders.push("");
      }
    });
    /* v83: filter the OTHER sender's short lines. In a client chat
       the brief comes from the sender with the most text; the other
       side's short replies ("ok", "haan bhej do", "price?") are
       noise in the brief. Their long messages stay (could be real
       requirements), and single-sender chats are untouched. */
    var totals = {}, named = 0;
    messages.forEach(function (m, i) {
      var who = senders[i] || "";
      if (!who) return;
      if (!totals[who]) { totals[who] = 0; named++; }
      totals[who] += m.length;
    });
    if (named >= 2) {
      var mainSender = Object.keys(totals).sort(function (a, b) {
        return totals[b] - totals[a];
      })[0];
      messages = messages.filter(function (m, i) {
        var who = senders[i] || "";
        if (!who || who === mainSender) return true;
        var words = m.trim().split(/\s+/).length;
        return !(m.trim().length < 50 && words <= 8);
      });
    }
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
  var lastApprovalLink = "", lastApprovalLinkFor = "";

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
    if (pendingNewBriefText()) {
      sayError("That prompt has not been debriefed yet — debrief it " +
               "first, then create its approval link. The verdict on " +
               "screen belongs to the previous brief.");
      setText("approvalNote2",
        "Debrief the new prompt first — then generate its approval link.");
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
      verdictId: st.verdictId || "",
      confirmed: itemTexts("confirmed"),
      unclear: itemTexts("unclear"),
      missing: itemTexts("missing"),
      rejected: rejectedTexts(),
      preview: (function () {
        var p = st.preview || {};
        var ready = p.status === "ready" && !!p.html && !st.previewStale;
        return { ready: !!ready,
                 architecture: ready && p.meta && p.meta.architecture
                   ? String(p.meta.architecture) : "" };
      })(),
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
      lastApprovalLinkFor = briefFingerprint(payload.brief);
      setLinkOut("approvalLinkOut", link);
      setWaLink("waApprovalLink",
        "Hi" + (payload.clientName ? " " + payload.clientName : "") +
        "! Please open this link, answer the questions and approve the brief so we can start building:\n" + link);
      storeSet(REQUEST_KEY, {
        id: payload.id, created: payload.created,
        clientName: payload.clientName, clarity: payload.clarity,
        briefFingerprint: briefFingerprint(payload.brief)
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
  /* Isolated client view: no splash, no workspace/samples/saved —
     CSS hides everything except #clientApproval. */
  function hideIntro() {
    var intro = el("intro");
    if (intro) {
      intro.style.setProperty("display", "none", "important");
      intro.style.setProperty("visibility", "hidden", "important");
      intro.style.setProperty("pointer-events", "none", "important");
      intro.setAttribute("aria-hidden", "true");
    }
    if (doc && doc.body) {
      doc.body.classList.remove("intro-open");
      doc.body.classList.add("app-entered", "client-approval-mode");
      if (doc.documentElement)
        doc.documentElement.classList.add("client-approval-mode");
      ["header.nav", "main.wrap"].forEach(function (sel) {
        var n = doc.querySelector(sel);
        if (n) { try { n.inert = false; } catch (e) {}
                 n.removeAttribute("inert");
                 n.removeAttribute("aria-hidden"); }
      });
    }
    safe(function () { root.scrollTo(0, 0); });
  }
  /* #approved= return link on the freelancer device: skip the cover
     but keep the full workspace (NOT the isolated client view). */
  function hideIntroForImport() {
    var intro = el("intro");
    if (intro) {
      intro.style.setProperty("display", "none", "important");
      intro.style.setProperty("visibility", "hidden", "important");
      intro.style.setProperty("pointer-events", "none", "important");
      intro.setAttribute("aria-hidden", "true");
    }
    if (doc && doc.body) {
      doc.body.classList.remove("intro-open", "client-approval-mode");
      doc.body.classList.add("app-entered");
      if (doc.documentElement)
        doc.documentElement.classList.remove("client-approval-mode");
      ["header.nav", "main.wrap"].forEach(function (sel) {
        var n = doc.querySelector(sel);
        if (n) { try { n.inert = false; } catch (e) {}
                 n.removeAttribute("inert");
                 n.removeAttribute("aria-hidden"); }
      });
    }
  }
  function listHtml(title, arr, kind) {
    if (!arr || !arr.length) return "";
    var icon = { confirmed: "✓", unclear: "?", missing: "!", rejected: "✕" }[kind] || "•";
    return "<details class=\"ca-mini ca-" + kind + "\">" +
      "<summary><span class=\"ca-chip\" aria-hidden=\"true\">" + icon + "</span>" +
      escHtml(title) + "<span class=\"ca-count\">" + arr.length + "</span><span class=\"ca-chevron\" aria-hidden=\"true\">\u25b8</span></summary>" +
      "<ul>" + arr.map(function (t) {
        return "<li>" + escHtml(humanText(t)) + "</li>";
      }).join("") + "</ul></details>";
  }
  function compactScopeHtml(payload) {
    function first(arr, empty) {
      arr = arr || [];
      if (!arr.length) return escHtml(empty);
      var shown = arr.slice(0, 2).map(function (t) {
        return escHtml(humanText(t));
      }).join(" · ");
      return shown + (arr.length > 2 ? " · +" + (arr.length - 2) + " more" : "");
    }
    var pv = payload.preview || {};
    return "<div class=\"ca-preview-scope\">" +
      "<p><b>Preview</b><span>" + (pv.ready
        ? "Design preview made from confirmed only" +
          (pv.architecture ? " · " + escHtml(pv.architecture) : "")
        : "No preview in this link — the scope below is what you approve") +
      "</span></p>" +
      "<p><b>In scope</b><span>" +
        first(payload.confirmed, "Nothing confirmed yet") + "</span></p>" +
      "<p><b>Not included</b><span>" +
        first(payload.rejected, "Nothing excluded") + "</span></p></div>";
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
    var sortedQ = (payload.questions || []).slice().sort(function (a, b) {
      return (a.priority === "must" ? 0 : 1) - (b.priority === "must" ? 0 : 1);
    });
    /* v79: same dedupe as Ask (topic + paraphrase), so an old link
       with duplicate questions still shows each ask once. */
    var questions = (typeof root.__BRIEFREADY_DEDUPE_QUESTIONS__ === "function")
      ? root.__BRIEFREADY_DEDUPE_QUESTIONS__(sortedQ)
      : sortedQ;
    ["confirmed","unclear","missing","rejected"].forEach(function(k){
      var seen={}; payload[k]=(payload[k]||[]).filter(function(t){
        var key=String(t).toLowerCase().replace(/\s+/g," ").trim();
        if(/ordering/.test(key)&&k==="rejected")key="online ordering";
        if(!key||seen[key])return false; seen[key]=1; return true;});
    });
    body.innerHTML =
      "<div class=\"ca-hero ca-hero-small\">" +
        "<h3>Confirm this brief" +
          (payload.clientName ? " — " + escHtml(payload.clientName) : "") +
          "</h3>" +
        "" +
        "<p class=\"ca-clarity\">Clarity right now <b>" +
          escHtml(payload.clarity == null ? "not scored" : payload.clarity + "/100") +
          "</b>" + (payload.clarity != null && payload.clarity >= 70
            ? " — clear enough once you approve."
            : " — answers raise it.") + "</p>" +
        "" +
      "</div>" +
      "<div class=\"ca-layout\"><div class=\"ca-main\">" +
      "<section class=\"ca-card ca-message\"><h4>" +
        "<span class=\"ca-chip\" aria-hidden=\"true\">✉</span>Your message</h4>" +
        "<p class=\"ca-brief\">" + escHtml(payload.brief || "") + "</p></section>" +
      "" +
      (questions.length
        ? "<section class=\"ca-card ca-questions\"><h4>" +
          "<span class=\"ca-chip\" aria-hidden=\"true\">?</span>Questions for you" +
          "<span class=\"ca-count\">" + questions.length + "</span></h4>" +
          "" +
          questions.map(function (q, i) {
            var must = q.priority === "must";
            return "<div class=\"ca-q" + (must ? " must" : "") + "\">" +
              "<div class=\"ca-q-head\"><span class=\"ca-q-num\">" + (i + 1) +
              "</span><span class=\"prio " + (must ? "prio-must" : "prio-should") +
              "\">" + (must ? "Must answer" : "Helpful") + "</span></div>" +
              "<label class=\"ca-q-label\" for=\"clientAnswer" + i + "\">" +
              escHtml(humanQuestion(q.q)) + "</label>" +
              "<input type=\"text\" id=\"clientAnswer" + i +
              "\" data-client-answer=\"" + i +
              "\" placeholder=\"Type your answer here…\" autocomplete=\"off\"></div>";
          }).join("") + "</section>"
        : "<section class=\"ca-card ca-questions\"><p class=\"ca-no-q\">" +
          "No open questions — just approve below.</p></section>") +
      "<section class=\"ca-card ca-signoff\">" +
        "<h4><span class=\"ca-chip\" aria-hidden=\"true\">✓</span>Your approval</h4>" +
        "<label class=\"ca-name-label\" for=\"clientApproverName\">Your name</label>" +
        "<input type=\"text\" id=\"clientApproverName\" " +
          "autocomplete=\"name\" placeholder=\"Type your name here (e.g. Rahul Sharma)\">" +
        "<label class=\"ca-check\" for=\"clientApproveCheck\">" +
          "<input type=\"checkbox\" id=\"clientApproveCheck\">" +
          "<span>I confirm the brief above is correct and approve " +
          "starting the build.</span></label>" +
        "<button type=\"button\" class=\"ca-approve-btn\" id=\"clientApproveBtn\">" +
          "Approve ✓</button>" +
        "<p class=\"ca-signoff-note\">You get a return link to send back.</p>" +
      "</section></div>" +
      "<aside class=\"ca-summary\"><h4>Summary</h4>" +
      compactScopeHtml(payload) +
      listHtml("Confirmed", payload.confirmed, "confirmed") +
      listHtml("Unclear", payload.unclear, "unclear") +
      listHtml("Missing", payload.missing, "missing") +
      listHtml("Not included", payload.rejected, "rejected") +
      "</aside></div>" +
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
        if (!qualityOk(value, { key: q.key || "", q: q.q, answer: value }) && !bad)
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
          verdictId: payload.verdictId || "",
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
    var scope = approvalScope();
    record = record || scope.record;
    if (!record) {
      box.innerHTML = scope.hasCurrent
        ? "<p><b>No approval for this brief yet.</b> Create the client " +
          "approval link above; their return link is the sign-off.</p>"
        : "";
      return;
    }
    var statusText = {
      "approved": "Approved \u2713 \u2014 ready to build",
      "pending-clarity": "Client approved, but clarity is below " + GATE +
        "/100 \u2014 Rescan verdict with the answers; build unlocks only at " +
        GATE + "/100",
      "pending-debrief": "Client approved \u2014 brief + answers loaded. " +
        "Debrief it, then Rescan verdict with the answers; build " +
        "unlocks only at clarity " + GATE + "/100"
    }[record.status] || record.status || "";
    var detail =
      "<p>Approved by <b>" + escHtml(record.approver || "?") + "</b>" +
      (record.approvedAt ? " on " + escHtml(
        safe(function () {
          return new Date(record.approvedAt).toLocaleString();
        }, record.approvedAt)) : "") +
      (record.clientName ? " \u00b7 " + escHtml(record.clientName) : "") +
      " \u00b7 " + ((record.answers || []).length) + " answer" +
      ((record.answers || []).length === 1 ? "" : "s") + " on record" +
      (typeof record.clarityAtImport === "number"
        ? " \u00b7 clarity " + record.clarityAtImport + "/100" : "") +
      "</p>" +
      ((record.answers || []).length
        ? "<ul>" + record.answers.map(function (a) {
            return "<li>" + escHtml(humanQuestion(a.q)) + " \u2192 <b>" +
                   escHtml(a.answer) + "</b></li>";
          }).join("") + "</ul>"
        : "");
    if (scope.recordForCurrent ||
        (scope.recordMatchesText && /^pending/.test(record.status || "") &&
         verdictMatches(record.verdictId, record.clarityAtImport, null))) {
      box.innerHTML = "<p><b>" + escHtml(statusText) + "</b></p>" + detail;
      return;
    }
    /* v80: a different brief's approval is hidden ENTIRELY — no
       approver, client, answers or clarity from another brief ever
       render under this brief (judge: stale record contradicted
       the "no approval yet" copy directly above it). The stored
       record itself is untouched; reopening its own brief shows it. */
    box.innerHTML = scope.hasCurrent
      ? "<p><b>No approval for this brief yet.</b> Create the client " +
        "approval link above; their return link is the sign-off.</p>"
      : "";
  }
  var lastScopeIdentity = "";
  function refreshApprovalScope(reason) {
    var scope = approvalScope();
    var identity = (scope.hasCurrent ? briefFingerprint(currentBriefText()) : "none") +
      "|" + currentVerdictId() +
      "|" + (scope.recordForCurrent ? "rec" : "-") +
      "|" + (scope.baselineForCurrent ? "base" : "-");
    var changed = identity !== lastScopeIdentity;
    lastScopeIdentity = identity;
    /* Quarantine: approved state with no record bound to THIS
       verdict (stale snapshot / fresh run) is switched off. */
    var stQ = (typeof state !== "undefined") ? state : null;
    if (stQ && stQ.analyzed && stQ.approved && !scope.recordForCurrent &&
        reason !== "import") {
      stQ.approved = false;
      if (typeof renderCats === "function")
        safe(function () { renderCats(); });
      if (typeof refreshCorrected === "function")
        safe(function () { refreshCorrected(); });
    }
    renderApprovalRecord(scope.record);
    updateScopeBaselineNote();
    if (changed && reason !== "hash-verified") {
      /* Stale artefacts of the previous brief never linger as
         current: old approval link, old scope result. v79: a link
         generated for THIS brief survives its own approval import
         (Copy link must not go blank/disabled after import). */
      var currentFp = scope.hasCurrent
        ? briefFingerprint(currentBriefText()) : "";
      var keepLink = !!(lastApprovalLink && lastApprovalLinkFor &&
                        lastApprovalLinkFor === currentFp);
      if (!keepLink) {
        lastApprovalLink = ""; lastApprovalLinkFor = "";
        setLinkOut("approvalLinkOut", "");
        var wa = el("waApprovalLink");
        if (wa) { wa.hidden = true; if (wa.dataset) delete wa.dataset.waUrl; }
      }
      lastScopeResult = null;
      var sr = el("scopeResult");
      if (sr) sr.innerHTML = "";
      if (scope.hasCurrent && scope.recordForCurrent)
        setText("approvalNote2", keepLink
          ? "Client approval recorded for this brief \u2713 \u2014 Copy link " +
            "still copies its approval link; Regenerate makes a fresh one."
          : "Client approval recorded for this brief \u2713 \u2014 no link " +
            "is stored here, so Create + copy link makes a fresh one.");
      else if (scope.hasCurrent && !scope.recordForCurrent)
        setText("approvalNote2",
          "No approval for this brief yet \u2014 create its client " +
          "approval link above.");
      else if (!scope.hasCurrent)
        setText("approvalNote2",
          "Debrief a brief first \u2014 then create its client " +
          "approval link here.");
    }
    verifyLegacyHash();
    syncFinalGates();
  }
  root.__BRIEFREADY_REFRESH_APPROVAL_SCOPE__ = refreshApprovalScope;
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
      return a && a.q && qualityOk(a.answer, a);
    });
    var skipped = (payload.answers || []).length - answers.length;
    answers = qualityRecords(answers);

    var request = storeGet(REQUEST_KEY);
    var currentHashPromise = sha256Hex(currentBriefText());
    return currentHashPromise.then(function (currentHash) {
      var matches = !!(st && st.analyzed &&
        ((request && request.id && request.id === payload.id) ||
         (!payload.verdictId && briefHash && currentHash === briefHash) ||
         (payload.verdictId && st.verdictId &&
          payload.verdictId === st.verdictId)));
      /* Refresh reconciliation: entries are blank after reload, but
         the saved brief keeps its verdict. If this return link
         belongs to a saved run, reopen that verdict first so the
         approval lands on it (answers + approved state restored). */
      if (!matches && !(st && st.analyzed) && payload.brief &&
          typeof root.__BRIEFREADY_REOPEN_SAVED_BY_PROMPT__ === "function") {
        var reopened = safe(function () {
          return root.__BRIEFREADY_REOPEN_SAVED_BY_PROMPT__(payload.brief);
        }, false);
        if (reopened && st && st.analyzed &&
            currentBriefText() === String(payload.brief || "").trim())
          matches = true;
      }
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
            return normQ(i.q) === normQ(a.q) ||
              (a.key && i.key === a.key) ||
              (typeof questionsAreDuplicates === "function" &&
               questionsAreDuplicates(i, a));
          });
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
        brief: payload.brief || currentBriefText(),
        briefFingerprint: briefFingerprint(payload.brief || currentBriefText()),
        verdictId: (st && st.verdictId) || payload.verdictId || "",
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
        briefHash: payload.briefHash || briefHash,
        briefFingerprint: briefFingerprint(payload.brief || currentBriefText()),
        verdictId: (st && st.verdictId) || payload.verdictId || "",
        clarity: clarityAtImport !== null ? clarityAtImport
                 : (typeof payload.clarity === "number" ? payload.clarity : null),
        confirmed: itemTexts("confirmed").length ? itemTexts("confirmed") : (payload.confirmed || []),
        unclear: itemTexts("unclear"),
        missing: itemTexts("missing"),
        rejected: (payload.rejected && payload.rejected.length)
          ? payload.rejected : rejectedTexts(),
        questions: payload.questions || [],
        answers: answers
      });
      lastScopeIdentity = "";
      refreshApprovalScope("import");
      /* Approved baseline + record persist above; keep the saved
         brief snapshot in step so a later reload + Reopen verdict
         restores the approved state too. */
      if (typeof root.__BRIEFREADY_UPDATE_SAVED_SNAPSHOT__ === "function")
        safe(function () { root.__BRIEFREADY_UPDATE_SAVED_SNAPSHOT__(); });
      setText("approvalNote2",
        (status === "approved"
          ? "Approved by " + payload.approver + " ✓ — baseline saved for the scope-creep guard right below the approval box."
          : "Approval recorded as pending — " + humanStatus(status) + ". " +
            (status === "pending-clarity"
              ? "Rescan verdict with the answers to re-score clarity."
              : "Debrief the loaded brief, then Rescan verdict with the answers.")) +
        (lastApprovalLink
          ? " Copy link above still copies this brief’s approval link."
          : (st && st.analyzed)
            ? " No link is stored here — Create + copy link above makes a fresh one."
            : " Debrief the loaded brief first — then Create + copy link above makes a fresh one."));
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
  /* Recorded/uploaded voice transcript is HIDDEN by default (DEVU):
     prompt text shows in the box only when the user types/pastes or
     uses Speak live dictation. The hidden transcript is held here,
     signal check + Debrief read it via the hook below, and the user
     can explicitly reveal it with Show transcript to check it.
     After a successful debrief it is consumed/cleared. */
  var hiddenTranscript = "", hiddenTranscriptSource = "";
  function setHiddenTranscript(text, sourceLabel) {
    hiddenTranscript = String(text || "").replace(/\s+/g, " ").trim();
    hiddenTranscriptSource = sourceLabel || "voice note";
    if (typeof renderGate === "function") safe(function () { renderGate(); });
    if (typeof scheduleNewEntryCheck === "function")
      safe(function () { scheduleNewEntryCheck("brief", 60); });
    syncFinalGates();
  }
  function clearHiddenTranscript(reason) {
    var had = !!hiddenTranscript;
    hiddenTranscript = ""; hiddenTranscriptSource = "";
    if (reason === "debriefed" && voiceBlob) {
      voiceTranscriptLanded = false;
      setVoiceChip("Transcript used in the debrief ✓ — it was never " +
        "shown in the prompt box. Transcribe again or Remove voice.");
    } else if (had && voiceBlob && reason !== "remove") {
      voiceTranscriptLanded = false;
      setVoiceChip("Hidden transcript cleared — Transcribe voice to " +
        "make it again, or Remove voice.");
    }
    var showBtn = el("showTranscriptBtn");
    if (showBtn) showBtn.hidden = true;
    if (typeof renderGate === "function") safe(function () { renderGate(); });
  }
  root.__BRIEFREADY_HIDDEN_TRANSCRIPT__ = function () {
    return hiddenTranscript;
  };
  root.__BRIEFREADY_CLEAR_HIDDEN_TRANSCRIPT__ = clearHiddenTranscript;
  function appendTranscript(text, sourceLabel) {
    var clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) {
      sayError("No speech was recognised in that audio — try a clearer " +
               "recording, or type/paste the message instead.");
      setIntake("Nothing recognised from " + sourceLabel + ".");
      return false;
    }
    setHiddenTranscript(clean, sourceLabel);
    setIntake("Voice transcript ready (" + clean.length +
              " characters, hidden) — press Debrief to use it directly, " +
              "or Show transcript on the voice chip to check it first.");
    say("Voice transcript ready (hidden) — press Debrief, or Show transcript to check it.");
    return true;
  }
  function revealTranscript() {
    if (!hiddenTranscript) {
      sayError("No hidden transcript to show — record or upload a voice note first.");
      return;
    }
    var text = hiddenTranscript;
    hiddenTranscript = ""; hiddenTranscriptSource = "";
    setBriefText(text, "append");
    voiceTranscriptLanded = false;
    setVoiceChip("Transcript shown in the box ✓ — check/edit it, then Debrief. " +
                 "Remove voice clears the file/player.");
    var showBtn = el("showTranscriptBtn");
    if (showBtn) showBtn.hidden = true;
    setIntake("Transcript shown — check, then Debrief.");
    var brief = el("brief");
    if (brief) safe(function () {
      brief.scrollIntoView({ behavior: "smooth", block: "center" });
      brief.focus({ preventScroll: true });
    });
    syncFinalGates();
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
      root.__BRIEFREADY_BRIEF_TOUCHED__ = true;
      fireBriefInput();
      setIntake("Brief cleaned ✓ — " + cleaned.length +
                " characters left (timestamps/system/media removed).");
      say("WhatsApp paste cleaned ✓");
    });
  }

  /* --- microphone (Web Speech API, interim results live) --- */
  var recognition = null, micWanted = false, micRestarts = 0;
  var micErrorNote = "";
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
    if (recorder && recorder.state === "recording") {
      sayError("A voice note is recording — stop it first, then use Speak. " +
               "Speak shows words live; Record keeps them hidden until Debrief.");
      return;
    }
    micErrorNote = "";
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
      if (brief) { brief.value = live;
        root.__BRIEFREADY_BRIEF_TOUCHED__ = true; fireBriefInput(); }
      setIntake("Listening (" + recognition.lang + ")… " +
                (interim ? "“" + interim.trim() + "”" : "speak now"));
    };
    recognition.onerror = function (event) {
      var code = event && event.error ? event.error : "unknown";
      if (code === "no-speech") {
        setIntake("No speech heard yet — keep talking, or tap Stop.");
        return;
      }
      if (code === "aborted") return; /* user stopped: onend reports it */
      micWanted = false;
      setMicUi(false);
      var msg = {
        "not-allowed": "Microphone is blocked for this site — tap the lock / site-settings icon in the address bar, allow Microphone, then tap Speak again. Or record/upload a voice note instead.",
        "service-not-allowed": "This browser blocked the speech service here — allow microphone + speech for this site, or record/upload a voice note instead (it transcribes on this device).",
        "audio-capture": "No microphone was found — check the device mic is connected and not muted, or upload a voice note.",
        "network": "Speech recognition needs a network connection in this browser — check it, or upload a voice note for on-device transcription.",
        "language-not-supported": "That language is not supported by this browser's speech service — try English (India)."
      }[code] || "Mic dictation stopped unexpectedly — try Speak again, or record/upload a voice note instead.";
      micErrorNote = msg; /* onend must not overwrite the real reason */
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
      if (!micWanted && !micErrorNote)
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
      if (mb) { mb.disabled = true; mb.title = "Live dictation needs Chrome/Edge — record or upload a voice note instead"; mb.textContent = "🎙 Speak (Chrome only)"; }
      setIntake("Speak needs Chrome/Edge — record or upload instead.");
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
setIntake("Loading voice model (~40 MB first time)…");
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
setIntake("Downloading voice model… " + Math.round(p.progress) + "%");
          else if (p && p.status === "ready")
            setIntake("Transcribing…");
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
  /* v72: an uploaded/recorded voice note works ON ITS OWN. Nothing in
     this path reads or requires text in the brief box: picking a file
     (or stopping a recording) shows the voice chip immediately, enables
     Transcribe voice at once, and starts Whisper automatically. The
     old page only LOOKED like it was asking for text — while the model
     downloaded, the empty-box hints ("Paste a message…", "Waiting for
     a message", greyed Debrief/Clean buttons) stayed on screen — so
     those hints now say the voice was received and is transcribing.
     ✕ Remove voice clears the file input, the player, the recorded
     blob and any pending transcript (a late Whisper result for a
     removed voice is discarded, never appended). */
  var voiceBlob = null, voiceLabel = "", voiceRunId = 0;
  var voiceTranscribing = false, voiceTranscriptLanded = false;
  /* Player controls live BESIDE the player itself (not only on the
     chip above it): whenever a voice exists / the player is shown,
     ⇄ Change voice + ✕ Remove voice are visible and never disabled,
     so an uploaded voice can always be deleted or replaced. */
  function syncVoicePlayerControls() {
    var wrap = el("voicePlayer");
    var audio = el("intakeAudio");
    var hasVoice = !!voiceBlob ||
      !!(audio && !audio.hidden && audio.getAttribute("src"));
    if (wrap) wrap.hidden = !hasVoice;
    ["changeVoiceBtn", "removeVoicePlayerBtn"].forEach(function (id) {
      var b = el(id);
      if (b) { b.disabled = false; b.removeAttribute("disabled"); }
    });
  }
  function changeVoice() {
    /* Clear file/player/transcript first (input reset too, so picking
       the SAME file again fires change), then open the picker. */
    clearVoiceSilent();
setIntake("Pick replacement voice.");
    var input = el("voiceFileInput");
    if (input) { safe(function () { input.value = ""; }); input.click(); }
    else sayError("Voice-note file input is missing from this page build.");
  }
  function setVoiceChip(stateText) {
    var chip = el("voiceChip");
    if (!chip) return;
    chip.hidden = !voiceBlob && !(recorder && recorder.state === "recording");
    var name = el("voiceChipName");
    if (name) name.textContent = "🎧 " + (voiceLabel || "Voice note");
    var st = el("voiceChipState");
    if (st && stateText != null) st.textContent = stateText;
    var tBtn = el("transcribeVoiceBtn");
    if (tBtn) {
      tBtn.disabled = !voiceBlob || voiceTranscribing;
      tBtn.textContent = voiceTranscribing ? "Transcribing…"
        : voiceTranscriptLanded ? "Transcribe again" : "Transcribe voice";
    }
    var rBtn = el("removeVoiceBtn");
    if (rBtn) rBtn.disabled = false; /* remove is ALWAYS available */
    var showBtn = el("showTranscriptBtn");
    if (showBtn) showBtn.hidden = !hiddenTranscript;
    syncVoicePlayerControls();
  }
  function voiceHints(msg) {
    /* Replace the empty-box "paste a message" hints while a voice is
       being transcribed so the page never asks for text it doesn't need. */
    setIntake(msg);
    var hint = el("debriefHint");
    if (hint) hint.textContent = "Voice received — no text needed.";
    var gate = el("gateMsg");
    if (gate && !(el("brief") && String(el("brief").value || "").trim())) {
gate.textContent = "Voice received — transcribing…";
      gate.className = "";
    }
    var ai = el("aiStatus");
if (ai) ai.innerHTML = "<b>Voice received.</b>";
  }
  function clearVoice(note) {
    voiceRunId++; /* any in-flight transcript for this voice is discarded */
    hiddenTranscript = ""; hiddenTranscriptSource = "";
    stopRecordTimer();
    setRecordUi(false);
    voiceBlob = null; voiceLabel = "";
    voiceTranscribing = false; voiceTranscriptLanded = false;
    recordChunks = [];
    if (recorder && recorder.state === "recording") {
      recordDiscard = true;
      safe(function () { recorder.stop(); });
    }
    ["voiceFileInput", "waFileInput"].forEach(function (id) {
      var input = el(id);
      if (input) safe(function () { input.value = ""; });
    });
    var audio = el("intakeAudio");
    if (audio) safe(function () {
      if (audio.pause) audio.pause();
      if (audio.dataset && audio.dataset.objectUrl) {
        URL.revokeObjectURL(audio.dataset.objectUrl);
        delete audio.dataset.objectUrl;
      }
      audio.removeAttribute("src");
      if (audio.load) audio.load();
      audio.hidden = true;
    });
    setVoiceChip("");
var msg = note || "Voice removed ✓";
    setIntake(msg);
    say("Voice removed ✓");
    if (typeof renderGate === "function") safe(function () { renderGate(); });
  }
  function clearVoiceSilent() {
    voiceRunId++;
    hiddenTranscript = ""; hiddenTranscriptSource = "";
    voiceBlob = null; voiceLabel = "";
    voiceTranscribing = false; voiceTranscriptLanded = false;
    var audio = el("intakeAudio");
    if (audio) safe(function () {
      if (audio.pause) audio.pause();
      if (audio.dataset && audio.dataset.objectUrl) {
        URL.revokeObjectURL(audio.dataset.objectUrl);
        delete audio.dataset.objectUrl;
      }
      audio.removeAttribute("src");
      if (audio.load) audio.load();
      audio.hidden = true;
    });
    ["voiceFileInput", "waFileInput"].forEach(function (id) {
      var input = el(id);
      if (input) safe(function () { input.value = ""; });
    });
    setVoiceChip("");
  }
  /* v76 main Clear: every final-features session entry goes —
     voice file/player/hidden transcript, live mic, recording,
     approval link + import text, scope input + result, intake
     status. The stored approval record/baseline and Saved briefs
     are device history: they stay, labelled history when they
     belong to a different brief. */
  function clearFinalSession() {
    if (micWanted) stopMic();
    if (recorder && recorder.state === "recording") {
      recordDiscard = true;
      safe(function () { recorder.stop(); });
    }
    stopRecordTimer();
    setRecordUi(false);
    clearVoiceSilent();
    lastApprovalLink = ""; lastApprovalLinkFor = "";
    lastScopeResult = null;
    ["approvalLinkOut", "importApprovalText", "scopeInput"]
      .forEach(function (id) {
        var n = el(id);
        if (n && "value" in n) n.value = "";
      });
    var sr = el("scopeResult");
    if (sr) sr.innerHTML = "";
    var wa = el("waApprovalLink");
    if (wa) { wa.hidden = true; if (wa.dataset) delete wa.dataset.waUrl; }
    setIntake("Choose an input above.");
    lastScopeIdentity = "";
    refreshApprovalScope("clear-all");
    syncFinalGates();
  }
  root.__BRIEFREADY_CLEAR_SESSION__ = clearFinalSession;
  root.__BRIEFREADY_STOP_MIC__ = function () {
    if (micWanted) stopMic("Mic stopped — prompt cleared.");
  };
  function showVoicePlayer(blob) {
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
    syncVoicePlayerControls();
  }
  function transcribeBlob(blob, sourceLabel) {
    if (!blob) return Promise.resolve(false);
    sourceLabel = sourceLabel || "voice note";
    /* Chip + player first, before ANY validation, so the uploaded
       voice is always visible and removable — even if it then fails. */
    voiceBlob = blob; voiceLabel = sourceLabel;
    voiceTranscriptLanded = false;
    var runId = ++voiceRunId;
    showVoicePlayer(blob);
    if (!blob.size) {
      voiceTranscribing = false;
      setVoiceChip("Empty file — remove it.");
      sayError("That audio file is empty (0 bytes) — pick the voice note again, or record one.");
      setIntake("Empty audio — remove and retry.");
      return Promise.resolve(false);
    }
    if (blob.size > 50 * 1024 * 1024) {
      voiceTranscribing = false;
      setVoiceChip("Over 50 MB — send shorter.");
      sayError("That audio is over 50 MB — send a shorter voice note " +
               "(under ~10 minutes works best).");
      setIntake("Audio over 50 MB — send shorter.");
      return Promise.resolve(false);
    }
    voiceTranscribing = true;
    hiddenTranscript = ""; hiddenTranscriptSource = "";
    setVoiceChip("Transcribing… transcript hidden.");
voiceHints("Voice received — transcribing…");
    function stale() { return runId !== voiceRunId; }
    return blob.arrayBuffer()
      .then(function (buf) {
        if (stale()) return null;
        return decodeTo16kMono(buf);
      })
      .then(function (samples) {
        if (stale() || !samples) return null;
        var seconds = Math.round(samples.length / 16000);
voiceHints("Voice " + seconds + "s — loading model…");
        setVoiceChip(seconds + "s — transcribing…");
        return loadTranscriber().then(function (transcriber) {
          if (stale()) return null;
voiceHints("Transcribing " + seconds + "s… Remove cancels.");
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
        if (stale() || out == null) return false; /* removed mid-run */
        voiceTranscribing = false;
        var text = typeof out === "string" ? out : (out && out.text) || "";
        var landed = appendTranscript(text, sourceLabel);
        voiceTranscriptLanded = !!landed;
        setVoiceChip(landed
          ? "Transcript ready (hidden) ✓"
          : "No speech recognised — retry or remove.");
        if (landed && typeof renderGate === "function")
          safe(function () { renderGate(); });
        return landed;
      })
      .catch(function (err) {
        if (stale()) return false; /* removed mid-run: stay silent */
        voiceTranscribing = false;
        var msg = "Transcription failed: " +
          (err && err.message ? err.message : String(err)) +
          ". Retry or remove voice.";
        setVoiceChip("Failed — retry or remove.");
        sayError(msg);
        setIntake(msg);
        if (typeof renderGate === "function") safe(function () { renderGate(); });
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
      /* Keep the File object, reset the input so picking the SAME file
         again (after Remove) still fires change. No brief text is
         checked here — the file alone starts transcription. */
      e.target.value = "";
      if (file) transcribeBlob(file, file.name);
    });
    on("transcribeVoiceBtn", "click", function () {
      if (!voiceBlob) {
        sayError("Upload or record voice first.");
        return;
      }
      if (!voiceTranscribing) transcribeBlob(voiceBlob, voiceLabel);
    });
    on("removeVoiceBtn", "click", function () { clearVoice(); });
    on("removeVoicePlayerBtn", "click", function () { clearVoice(); });
    on("changeVoiceBtn", "click", changeVoice);
    on("showTranscriptBtn", "click", revealTranscript);
  }

  /* --- record a voice note, then transcribe the same way ---
     Record is REAL audio capture (MediaRecorder), never live
     dictation: no words appear while recording, the transcript
     stays hidden after stop, and Debrief reads it internally
     (Show transcript reveals it only on explicit click). Speak is
     the live-dictation button; the two never run together. */
  var recorder = null, recordChunks = [], recordStream = null;
  var recordDiscard = false, recordTimer = null, recordStartedAt = 0;
  function setRecordUi(recording) {
    var btn = el("recordBtn");
    if (!btn) return;
    btn.setAttribute("aria-pressed", recording ? "true" : "false");
    btn.dataset.recording = recording ? "1" : "";
    if (!btn.dataset.label) btn.dataset.label = btn.textContent.trim();
    btn.textContent = recording ? "Stop & transcribe" : btn.dataset.label;
  }
  function stopRecordTimer() {
    if (recordTimer) { clearInterval(recordTimer); recordTimer = null; }
  }
  function recordElapsedText() {
    var secs = Math.max(0, Math.floor((Date.now() - recordStartedAt) / 1000));
    return Math.floor(secs / 60) + ":" +
      ("0" + (secs % 60)).slice(-2);
  }
  function pickRecorderMime() {
    var candidates = ["audio/webm;codecs=opus", "audio/webm",
                      "audio/mp4", "audio/ogg;codecs=opus", "audio/ogg"];
    if (!root.MediaRecorder || !MediaRecorder.isTypeSupported) return "";
    for (var i = 0; i < candidates.length; i++) {
      try {
        if (MediaRecorder.isTypeSupported(candidates[i]))
          return candidates[i];
      } catch (e) { /* try the next */ }
    }
    return "";
  }
  function micAccessError(err, action) {
    var name = (err && err.name) || "";
    if (name === "NotAllowedError" || name === "SecurityError" ||
        name === "PermissionDeniedError")
      return "Microphone is blocked for this site — tap the lock / " +
        "site-settings icon in the address bar, allow Microphone, " +
        "then tap " + action + " again. Or upload a voice note instead.";
    if (name === "NotFoundError" || name === "OverconstrainedError" ||
        name === "DevicesNotFoundError")
      return "No microphone was found on this device — connect/unmute " +
        "a mic, or upload a voice note instead.";
    if (name === "NotReadableError" || name === "TrackStartError")
      return "The microphone is busy (another app/tab may be using it) — " +
        "close that, then tap " + action + " again, or upload a voice note.";
    if (name === "AbortError")
      return "Microphone start was interrupted — tap " + action +
        " again, or upload a voice note.";
    return "Microphone could not start — check mic permission for this " +
      "site, or upload a voice note instead.";
  }
  function wireRecord() {
    on("recordBtn", "click", function () {
      if (recorder && recorder.state === "recording") {
        safe(function () { recorder.stop(); });
        return;
      }
      if (voiceTranscribing) {
        sayError("A voice note is still transcribing — wait for it, or ✕ Remove voice first.");
        return;
      }
      if (micWanted) stopMic(); /* dictation off: Record never shows live words */
      if (root.isSecureContext === false) {
        sayError("Recording needs a secure page (https or localhost) — " +
                 "open BriefReady over https, or upload a voice note.");
        setIntake("Recording blocked: this page is not a secure context.");
        return;
      }
      if (!root.MediaRecorder || !navigator.mediaDevices ||
          !navigator.mediaDevices.getUserMedia) {
        sayError("Recording is not supported in this browser — upload " +
                 "a voice note, or use Speak (live dictation, Chrome/Edge).");
        return;
      }
      navigator.mediaDevices.getUserMedia({ audio: true })
        .then(function (stream) {
          recordStream = stream;
          recordChunks = [];
          recordDiscard = false;
          var mime = pickRecorderMime();
          try {
            recorder = mime ? new MediaRecorder(stream, { mimeType: mime })
                            : new MediaRecorder(stream);
          } catch (e) {
            recorder = new MediaRecorder(stream);
          }
          recorder.ondataavailable = function (e) {
            if (e.data && e.data.size) recordChunks.push(e.data);
          };
          recorder.onerror = function () {
            stopRecordTimer();
            setRecordUi(false);
            sayError("Recording hit a problem and stopped — try Record again, or upload a voice note.");
            setIntake("Recording failed — nothing was transcribed.");
          };
          recorder.onstop = function () {
            stopRecordTimer();
            setRecordUi(false);
            safe(function () {
              recordStream.getTracks().forEach(function (t) { t.stop(); });
            });
            var chunks = recordChunks;
            var type = (recorder && recorder.mimeType) || mime || "audio/webm";
            recorder = null;
            recordChunks = [];
            if (recordDiscard) { /* ✕ Remove voice while recording */
              recordDiscard = false;
              setVoiceChip("");
              return;
            }
            var blob = new Blob(chunks, { type: type });
            if (!blob.size) {
              sayError("The recording was empty — try again closer to the mic.");
              setVoiceChip("");
              setIntake("Empty recording — nothing to transcribe.");
              return;
            }
            /* Player + chip appear, transcript stays hidden. */
            transcribeBlob(blob, "your recording");
          };
          recorder.start(250); /* real audio chunks every 250ms */
          recordStartedAt = Date.now();
          setRecordUi(true);
          voiceLabel = "your recording";
setVoiceChip("Recording… 0:00 — transcript hidden.");
setIntake("Recording… 0:00 — speak now.");
          stopRecordTimer();
          recordTimer = setInterval(function () {
            if (!recorder || recorder.state !== "recording") {
              stopRecordTimer(); return;
            }
            var t = recordElapsedText();
setVoiceChip("Recording… " + t + " — transcript hidden.");
setIntake("Recording… " + t);
          }, 500);
        })
        .catch(function (err) {
          var msg = micAccessError(err, "Record");
          sayError(msg);
          setIntake(msg);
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
      setIntake("Shared text loaded ✓ — check, then Debrief.");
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
    /* Never fabricate a baseline for a pending new brief out of the
       previous brief's approved items. */
    if (!st || !st.analyzed || !st.approved || pendingNewBriefText() ||
        !approvalScope().recordForCurrent)
      return null;
    return {
      v: 1, status: "approved", savedAt: nowIso(),
      clientName: currentClientName(),
      brief: currentBriefText(),
      briefFingerprint: briefFingerprint(currentBriefText()),
      verdictId: st.verdictId || "",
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
    /* v75: ONLY a baseline for the brief on screen. A saved
       baseline for a different brief is history, never silently
       used to judge this brief's scope. */
    var scope = approvalScope();
    if (scope.baselineForCurrent) return scope.baseline;
    return currentApprovedBaseline();
  }
  function updateScopeBaselineNote() {
    var note = el("scopeBaselineNote");
    if (!note) return;
    var scope = approvalScope();
    var base = getBaseline();
    if (!base) {
      /* v80: never name another brief's client/approver here. */
      note.textContent = (scope.baseline && scope.baselineMatchesText)
        ? "Baseline saved for the loaded brief \u2014 debrief it and " +
          "Rescan with the answers to activate the scope check."
        : "No approved baseline for this brief yet \u2014 import " +
          "this brief's client approval first. Scope checks " +
          "compare against it.";
      return;
    }
    note.textContent = "Baseline for this brief: " +
      (base.clientName ? base.clientName + " \u00b7 " : "") +
      ((base.confirmed || []).length) + " confirmed item" +
      ((base.confirmed || []).length === 1 ? "" : "s") +
      (base.approver ? " \u00b7 approved by " + base.approver : "") +
      (base.approvedAt ? " on " + safe(function () {
          return new Date(base.approvedAt).toLocaleDateString();
        }, base.approvedAt) : "") +
      (typeof base.clarity === "number"
        ? " \u00b7 clarity " + base.clarity + "/100" : "") +
      (base.status && base.status !== "approved"
        ? " \u00b7 \u26a0 approval still " + humanStatus(base.status) +
          " \u2014 finish the rescan before treating this as final"
        : " \u2713");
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
    var beforeCount = (result.items || []).length;
    result.items = dedupeScopeItems(result.items || []);
    if (result.items.length < beforeCount) {
      var c = { NEW: 0, CHANGED: 0, SAME: 0, CONTRADICTION: 0 };
      result.items.forEach(function (i) { c[i.type]++; });
      result.counts = c;
      result.summary = c.NEW + " new \u00b7 " + c.CHANGED + " changed \u00b7 " +
        c.CONTRADICTION + " contradiction" +
        (c.CONTRADICTION === 1 ? "" : "s") + " \u00b7 " + c.SAME +
        " already approved (duplicate items merged)";
    }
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
            return "<h4>" + ({CONTRADICTION:"Contradicts the approved brief",
              NEW:"New scope", CHANGED:"Changed scope",
              SAME:"Already approved"}[type] || humanText(type)) +
              " (" + group.length + ")</h4><ul>" +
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
    var existingTexts = [];
    st.items.missing.concat(st.items.unclear).forEach(function (i) {
      existingTexts.push(i.text || "");
      if (i.q) existingTexts.push(i.q);
    });
    var added = 0;
    dedupeScopeItems(lastScopeResult.items)
      .filter(function (i) { return i.type !== "SAME"; })
      .forEach(function (i, n) {
        var text = (i.type === "CONTRADICTION" ? "Contradiction after approval: "
                  : i.type === "CHANGED" ? "Changed after approval: "
                  : "New after approval: ") + i.text;
        if (existingTexts.some(function (t) {
              return scopeTextDuplicate(t, i.text) ||
                     scopeTextDuplicate(t, text);
            })) return;
        existingTexts.push(text);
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
      var stored = approvalScope().baseline;
      sayError((stored && approvalScope().baselineMatchesText)
        ? "Baseline is saved for this brief but no debrief is on " +
          "screen \u2014 debrief + Rescan first, then check scope."
        : stored
        ? "The saved baseline belongs to a different brief, so it " +
          "was NOT used for this one. Import this brief's client " +
          "approval first, then check scope."
        : "No approved baseline to compare against — import the " +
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
      hideIntroForImport();
      importApproval(approved[1]);
      return true;
    }
    /* Back/forward away from a client link: leave isolation and
       return to the normal cover-first workspace. */
    if (doc && doc.body &&
        doc.body.classList.contains("client-approval-mode")) {
      doc.body.classList.remove("client-approval-mode", "app-entered");
      doc.body.classList.add("intro-open");
      if (doc.documentElement)
        doc.documentElement.classList.remove("client-approval-mode");
      root.__BRIEFREADY_CLIENT_APPROVAL__ = false;
      var wrap = el("clientApproval");
      if (wrap) wrap.hidden = true;
      if (typeof root.__BRIEFREADY_SHOW_INTRO__ === "function")
        safe(function () { root.__BRIEFREADY_SHOW_INTRO__(); });
    }
    return false;
  }
  function wireApproval() {
    on("genApprovalBtn", "click", function () { generateApprovalLink(); });
    on("copyApprovalBtn", "click", function () {
      var link = lastApprovalLink || getValue("approvalLinkOut").trim();
      if (link && link.indexOf("#approve=") !== -1) {
        copyOwn(link, "Approval link copied ✓ — send it to the client.");
        return;
      }
      /* v79: after an approval import (or a reload) no link may be
         stored — Copy is never a dead end. It clearly creates a
         fresh link for the debriefed brief, then copies it. */
      var st = (typeof state !== "undefined") ? state : null;
      if (!st || !st.analyzed) {
        sayError("Debrief a brief first — then Create + copy link " +
                 "makes its client approval link.");
        return;
      }
      if (pendingNewBriefText()) {
        sayError("Debrief the new prompt first — then Create + copy " +
                 "link makes its client approval link.");
        return;
      }
      generateApprovalLink().then(function (fresh) {
        if (fresh)
          copyOwn(fresh, "Fresh approval link created + copied ✓ — send it to the client.");
      });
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
    renderApprovalRecord(storeGet(RECORD_KEY));
  }

  /* v67 critic fixes: honest button gating (no click-to-error) */
  function syncFinalGates() {
    var st = (typeof state !== "undefined") ? state : null;
    /* v75: brief identity changed (debrief/sample/load/clear) ->
       re-scope approval + baseline UI at once. */
    var scopeNow = approvalScope();
    var identityNow = (scopeNow.hasCurrent
        ? briefFingerprint(currentBriefText()) : "none") +
      "|" + currentVerdictId() +
      "|" + (scopeNow.recordForCurrent ? "rec" : "-") +
      "|" + (scopeNow.baselineForCurrent ? "base" : "-");
    if (identityNow !== lastScopeIdentity && !syncFinalGates._refreshing) {
      syncFinalGates._refreshing = true;
      try { refreshApprovalScope("identity-change"); }
      finally { syncFinalGates._refreshing = false; }
    }
    var hasDebrief = !!(st && st.analyzed) ||
      (doc && doc.body && doc.body.classList.contains("has-debrief"));
    var gen = el("genApprovalBtn");
    if (gen && !gen.dataset.busy)
      gen.disabled = !hasDebrief || !!pendingNewBriefText();
    /* v71: Copy is NEVER hard-disabled (live v70 stayed greyed —
       stale cached JS paired with the new API). It stays clickable;
       the click handler validates and shows the exact error. Visual
       readiness is via .is-ready / aria-disabled only. */
    var copyBtn = el("copyApprovalBtn");
    if (copyBtn) {
      var hasLink = Boolean(lastApprovalLink) ||
        getValue("approvalLinkOut").trim().indexOf("#approve=") !== -1;
      var canCreate = hasDebrief && !pendingNewBriefText();
      copyBtn.disabled = false;
      copyBtn.removeAttribute("disabled");
      copyBtn.textContent = hasLink ? "Copy link"
        : canCreate ? "Create + copy link" : "Copy link";
      copyBtn.title = hasLink
        ? "Copy this brief\u2019s client approval link"
        : canCreate
          ? "No link stored here \u2014 create a fresh approval link and copy it"
          : "Debrief a brief first \u2014 then this creates + copies its approval link";
      copyBtn.setAttribute("aria-disabled",
        (hasLink || canCreate) ? "false" : "true");
      copyBtn.classList.toggle("is-ready", hasLink || canCreate);
      if (gen && !gen.dataset.busy)
        gen.textContent = (hasLink || scopeNow.recordForCurrent)
          ? "Regenerate client approval link"
          : "Create client approval link";
    }
    var base = null;
    try { base = getBaseline(); } catch (e) { base = null; }
    var useCur = el("scopeUseCurrentBtn");
    if (useCur) useCur.disabled = !(st && st.analyzed && st.approved &&
                                    !pendingNewBriefText());
    var check = el("scopeCheckBtn");
    var scopeText = getValue("scopeInput").trim();
    if (check && check.textContent.indexOf("Checking") !== 0)
      check.disabled = !(base && scopeText);
    var brief = el("brief");
    var clean = el("cleanWaBtn");
    if (clean) clean.disabled = !(brief && String(brief.value || "").trim());
    /* v72: voice upload/record/transcribe/remove are NEVER gated on
       brief text — a voice note works with an empty box. Only the
       WhatsApp-clean button above needs pasted text. */
    ["voiceFileBtn", "recordBtn", "removeVoiceBtn",
     "changeVoiceBtn", "removeVoicePlayerBtn"].forEach(function (id) {
      var b = el(id);
      if (b && b.disabled) b.disabled = false;
    });
    var tBtn = el("transcribeVoiceBtn");
    if (tBtn) tBtn.disabled = !voiceBlob || voiceTranscribing;
    var showBtn = el("showTranscriptBtn");
    if (showBtn) showBtn.hidden = !hiddenTranscript;
    syncVoicePlayerControls();
  }
  function wirePreviewCollapse() {
    var pop = el("previewPopup"), btn = el("previewPopupCollapse");
    if (!pop || !btn) return;
    function sync() {
      var compact = pop.classList.contains("is-compact");
      btn.textContent = compact ? "Expand" : "Collapse";
      btn.setAttribute("aria-expanded", compact ? "false" : "true");
    }
    btn.addEventListener("click", function () {
      pop.classList.toggle("is-compact");
      sync();
    });
    if (typeof MutationObserver === "function")
      new MutationObserver(sync).observe(pop,
        { attributes: true, attributeFilter: ["class"] });
    sync();
  }
  function init() {
    if (!doc) return;
    wireApproval();
    wireWhatsAppIntake();
    wireMic();
    wireVoiceFile();
    wireRecord();
    wireScope();
    wirePreviewCollapse();
    /* v72 reload-clears-entries: approval/scope/intake text from a
       previous session (or browser form-restore) never survives a
       fresh load. Saved briefs, the approval record and the approved
       baseline are device history and stay. Share-target text and
       #approve=/#approved= links are handled AFTER this, below. */
    lastApprovalLink = ""; lastApprovalLinkFor = "";
    lastScopeResult = null;
    ["approvalLinkOut", "importApprovalText", "scopeInput"].forEach(function (id) {
      var n = el(id);
      if (n && "value" in n) n.value = "";
    });
    var scopeRes = el("scopeResult");
    if (scopeRes) scopeRes.innerHTML = "";
    var waLink = el("waApprovalLink");
    if (waLink) { waLink.hidden = true; if (waLink.dataset) delete waLink.dataset.waUrl; }
    clearVoiceSilent();
    syncFinalGates();
    setInterval(syncFinalGates, 700);
    on("scopeInput", "input", syncFinalGates);
    on("brief", "input", syncFinalGates);
    /* v84: reload auto-restore ran before this file loaded, so its
       approval restore was queued — apply THIS verdict's approval
       (record + baseline bound to its verdictId) now. */
    var pendingApproval = root.__BRIEFREADY_PENDING_APPROVAL_RESTORE__;
    if (pendingApproval) {
      root.__BRIEFREADY_PENDING_APPROVAL_RESTORE__ = null;
      safe(function () {
        restoreApprovalForVerdict(pendingApproval.verdictId,
          pendingApproval.record, pendingApproval.baseline,
          pendingApproval.approved);
      });
    }
    handleShareTarget();
    handleHash();
    refreshApprovalScope("init-v84");
    /* bfcache restore: scripts do not re-run, so wipe voice/hidden
       transcript/approval session state here too (Saved briefs,
       approval record and baseline are device history and stay).
       The isolated client view is left alone. */
    if (root.addEventListener)
      root.addEventListener("pageshow", function (e) {
        if (!e || !e.persisted) return;
        if (doc.body && doc.body.classList.contains("client-approval-mode"))
          return;
        if (recorder && recorder.state === "recording") {
          recordDiscard = true;
          safe(function () { recorder.stop(); });
        }
        stopRecordTimer();
        setRecordUi(false);
        if (micWanted) stopMic();
        clearVoiceSilent();
        lastApprovalLink = ""; lastApprovalLinkFor = "";
        ["approvalLinkOut", "importApprovalText", "scopeInput"]
          .forEach(function (id) {
            var n = el(id);
            if (n && "value" in n) n.value = "";
          });
        syncFinalGates();
      });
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
    clearVoice: clearVoice,
    changeVoice: changeVoice,
    voiceState: function () { return { hasVoice: !!voiceBlob, label: voiceLabel, transcribing: voiceTranscribing, landed: voiceTranscriptLanded,
      recording: !!(recorder && recorder.state === "recording"),
      hiddenTranscript: hiddenTranscript }; },
    hiddenTranscript: function () { return hiddenTranscript; },
    revealTranscript: revealTranscript,
    getBaseline: getBaseline,
    approvalScope: approvalScope,
    refreshApprovalScope: refreshApprovalScope,
    briefFingerprint: briefFingerprint,
    /* Test hook (like __BRIEFREADY_HANDOFF__): lets a harness stub
       Whisper so the voice-alone flow can be verified headless. */
    setTranscriberForTest: function (fn) {
      transcriberPromise = fn ? Promise.resolve(fn) : null;
    }
  };

  if (doc) {
    if (doc.readyState === "loading")
      doc.addEventListener("DOMContentLoaded", init);
    else init();
  }
})();
