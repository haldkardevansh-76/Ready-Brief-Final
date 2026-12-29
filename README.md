# BriefReady — Ready-Brief-Final

Team ROCKET · CodeWarriors 2026. Paste a client's messy request; BriefReady
separates Confirmed / Unclear / Missing, shows valid-prompt criteria, focus
points, prioritised questions, an AI-designed site preview, and a corrected
prompt. No assumptions presented as facts. After a debrief, **Download
handoff pack** (by the clean prompt) saves one ZIP — `brief.md`,
`corrected-prompt.md`, `preview.html`, `brief.json`, `README.txt` —
built in the browser, no library. Below clarity 70/100 the pack is
marked DRAFT everywhere: no clarity, no build.

All inputs sit at the top in one compact tool panel (short labels
only) — prompt textarea, logo/product images (up to 3, multi-select
or drag-drop, thumbnails with Logo/Product role toggles), reference
sites (up to 4 screenshots + 4 links, with fetch-style and copy/
don't-copy tags), samples, and the Debrief button. Verdict,
questions and the clean prompt stay below. Preview generation starts
only on a Debrief click; progress and the ready state show in the
fixed bottom-right popup regardless of scroll.

Answering a question (typing, saving, or editing an answer on record)
enables **Rescan verdict with answers**: a fresh AI analyze of the
original prompt with the answers appended as labelled client answers.
The new verdict/clarity replaces the old one, the clarity delta
(e.g. `68 → 80 (+12)`, or negative) shows by the score, answers stay
visible/editable, and the preview popup regenerates fresh. Rescan
stays disabled until an answer is new/changed since the last scan.

When a preview finishes, the brief is saved **with its preview** in
**Saved briefs** (prompt snippet, clarity, date and the design itself,
with a thumbnail): **See preview** reopens the saved design in a new
tab, **Load prompt** puts the brief back in the box, and Remove
deletes the entry. Redesigning the same run updates that entry's
preview. Saved briefs are kept on the visitor's device only
(localStorage `briefready-saved-briefs-v1`, last 10, oldest dropped
first if storage fills); older entries without a saved preview say
"no preview saved — debrief again" instead of showing a blank box.

## Clone and run

```bash
git clone https://github.com/haldkardevansh-76/Ready-Brief-Final.git
cd Ready-Brief-Final
```

- **Just look at the UI:** open `index.html` in a browser (or
  `python3 -m http.server 8000` and visit `http://localhost:8000`).
  The interface, samples, WhatsApp clean, approval links and saved
  briefs work; AI debrief/preview/scope need the backend below.
- **Full app (AI on):** deploy to Vercel (the `api/` folder becomes
  serverless functions automatically — no build step), then set the
  environment variable **`ADAPTION_API_KEY`** in the Vercel project
  settings and redeploy. The key lives only in Vercel env, never in
  this repo or the frontend. Locally, `vercel dev` with the same env
  var runs frontend + `api/` together.
- Live site: https://ready-brief-final.vercel.app

## Roadmap

Next, in order:

1. WhatsApp sender picker and verified voice intake, for freelancers who receive briefs as chats and voice notes. Let the user choose which sender is the client instead of heuristic filtering, and verify .txt import, recording and voice-file transcription across Chrome, Edge and mobile browsers. This needs browser testing with real microphones and sample chats, no new backend.

2. Accounts and shared workspaces, for small agencies handling many clients. Today saved briefs live on one device and approval links are checksum-based; next is login, team workspaces, brief history across devices and identity-verified client sign-off. This needs a database, authentication and moving approval state server-side.

3. Quote and timeline estimation from the confirmed brief, for freelancers who lose money on under-scoped work. Use confirmed pages, features and integrations to suggest a price range and delivery timeline, always marked as an estimate with assumptions listed. This needs pricing rules, calibration with real project data and careful UI so estimates are never presented as facts.

4. Direct handoff integrations, for developers already using AI builders and project tools. Export the corrected prompt and blueprint to tools like v0, Lovable, Bolt, Notion, Trello and GitHub Issues in one click. This needs API integrations and format mapping from our existing brief.json.

5. Client-facing question links with reminders, for clients who ignore long question lists. Send one question at a time on WhatsApp with progress, then auto-rescan when answers arrive. This needs the accounts backend from step 2 plus WhatsApp Business API access and message templates.

Each step keeps the core rule unchanged: confirmed facts need evidence from the client's own words, and anything unresolved stays marked to be confirmed.

## Structure
- `index.html`, `style.css`, `script.js` — frontend (premium editorial design,
  animated intro; AI-only analysis — no local fallback preview)
- `favicon.svg`, `apple-touch-icon.png` — BriefReady logo (cream B monogram +
  lime dot on navy); the same mark is inlined as a data-URI favicon in
  `index.html` and drawn in the header/intro wordmark
- `api/analyze.js` — Vercel serverless backend; every Debrief click calls it fresh
- `api/preview.js` — the AI designs a brand-new preview page per debrief
  (no saved templates); no preview section on the page — a fixed
  bottom-right popup shows generating, then ready, and **See preview**
  opens the sanitised design in a new tab (scripts stripped, restrictive
  CSP injected, so preview code never runs with the site's origin).
  ALL attachments are used together as one labelled `images` array
  (roles logo/product/reference; up to 3 logo/product + 4 reference
  screenshots, each downscaled, total payload capped) sent to BOTH
  `/api/analyze` and `/api/preview`: the FIRST logo (max 384px) is
  embedded as the actual logo in the preview header (LOGO_DATA_URL
  placeholder, injected server-side if the model forgets it — never a
  dashed [logo:?] box), product images replace hero/gallery
  placeholders (PRODUCTn_DATA_URL, gallery strip injected if the model
  forgets one), and every reference screenshot's section/block
  structure (e.g. a Myntra-style grid of category blocks) is recreated
  with blank dotted image boxes, labels and Shop Now — structure
  only, no copied photos/brands/offers. Legacy `image`/`logo` fields
  are still accepted by both endpoints. Every
  colour named in the prompt/answers (e.g. red, blue, yellow, pink) is
  passed explicitly as `namedColours` and must visibly appear; the
  backend checks the winning design and injects a colour bar in any
  dropped colour, so yellow can't silently go missing. No invented
  offers/discounts anywhere, marquee included.
- `api/reference.js` — reference style import: server-side visits a pasted
  reference link and extracts a style profile (colours, fonts, headline
  scale, rolling-text/bold-headline and other generic patterns) for
  inspiration recreation in the preview. It does not copy the site's code,
  text or assets; copy/don't-copy tags gate what is applied. Sites whose
  WAF blocks every server fetch (e.g. starbucks.in, HTTP 403) no longer
  dead-end: browser headers → www/non-www twin → latest Wayback snapshot
  (`source:"archive"`) → brand colours from the logo palette
  (`source:"brand"`, labelled partial) → a specific blocked error with an
  "Add screenshot instead" route. Build `20261223-designpointouts-v56`.
- Preview diversity (v55): each debrief/redesign rotates one of eight
  architectures (editorial masthead + list rows, dark full-bleed + bands,
  side-rail nav, poster type + index list, floating pill nav +
  alternating rows, coloured catalogue header + dense list, split hero +
  zigzag, bottom nav + horizontal rail) and sends its id to
  `api/preview.js`, which makes that nav/hero/product presentation
  mandatory and bans the old defaults — no rolling strap/marquee unless
  the brief/reference asks, no plain white nav bar, no uniform
  product-box grid unless asked, never the three together. The chosen
  architecture is named in the preview meta line.
- Design point-outs (v56): the corrected prompt now pictures the site,
  not just the facts — a "How it should look" block with the layout
  architecture name, nav/hero style, sections top-to-bottom with how
  each looks and its colour ground, colour usage per section (named
  colours only, roles labelled suggested), type/spacing direction,
  component look, reference patterns and motion, ending "Exact look:
  see preview.html; build order: DESIGN-BLUEPRINT.md". Same section
  order as the blueprint; Redesign reprints the prompt with the new
  architecture, and the handoff pack rebuilds it before zipping so
  `corrected-prompt.md` always matches the preview. `brief.json` also
  carries `layoutArchitecture`.

## AI analysis (Adaption Labs)
The model is hosted by Adaption; nothing to download/host/run yourself.
Credits pay per API call (1 credit = $1); each response returns usage.cost.
Default model `glm-5.3-flash` (falls back to `qwen4-35b-a3b`); change via env var, no code edit.

Setup (Vercel):
1. Adaption app → Settings → API keys → create key. Never paste it in chat,
   frontend code, or GitHub.
2. Import this repo into Vercel (framework preset: Other; no build command).
3. Vercel project → Settings → Environment Variables:
   - `ADAPTION_API_KEY` = your key (required)
   - `ADAPTION_MODEL` = optional, e.g. `glm-5.3-flash`
4. Deploy. Sample prompts only load into the input box for checking/editing; the "Debrief with AI" button POSTs to `/api/analyze` on every click.
   The site checks GET /api/analyze first; without the key/backend it stops with a clear error and generates no preview.

Every analysis goes through the AI: each analyse click (even with an
unchanged prompt) makes a fresh API call with a new run seed, so the preview
layout can differ a little each time while facts stay evidence-grounded.
That means every click spends credits. Model/cost details are never shown in the UI or returned in preview meta (v80).
Privacy: briefs (and attached images — downscaled per count, logo max 384px, total payload capped) are sent to
Adaption on every analysis, with `store: false`; BriefReady has no
server-side storage (no Supabase/database) and keeps no images or
answers. On the visitor's device only, localStorage remembers the
theme choice, the last layout suggestion, and the last 10 saved
briefs with their previews (`briefready-theme` /
`briefready-last-layout` / `briefready-saved-briefs-v1`) — removable
per entry in Saved briefs.

Reliability: a debrief is never cut off mid-run. The frontend waits 65s
(past the backend's 60s cap) and automatically retries a network drop /
timeout / 502 / 504 up to 3 attempts total (1.5s, 3s backoff, same prompt
and image). The preview does the same on ANY failure — network drop
("Failed to fetch"), 502, slow-model abort, timeout — up to 3 attempts
total with the attempt shown in the status line, because showing a
preview every time matters more than the credits. The preview backend
also races four fast models in parallel (Gemma 26B, DeepSeek Flash,
glm-5.3-flash, qwen) and takes the first valid design, aborting the
losers; analysis races fast models the same way. Entity-encoded
preview HTML (`&lt;div&gt;` instead of `<div>` — the blank-preview bug)
is decoded on both sides: `api/preview.js` decodes in `sanitise` and
rejects blank designs (no `<body>` / ≤50 chars visible text) so they
can't win the race, and the frontend decodes again before opening it,
treating a still-blank document as a failed attempt that
auto-retries. Build `20261223-logo-fix-v45`. Progress is honest: the analysing bar eases to 85%,
then switches to an indeterminate bar with a real elapsed timer
(usually 20–60s), and the preview shows elapsed seconds too. The backend keeps a 52s overall
budget across its model fallback so Vercel never kills it mid-run — it
answers with success or a clean 502 that the frontend retries fresh.
Double-clicks during a run are ignored; Clear / Cancel aborts the live
request and no stale result can land afterwards.

## Disclosure (hackathon rules 5 & 7)
Every analysis uses Adaption Labs' hosted inference API to extract a
structured brief from the client's text. Every extracted fact must carry an
evidence quote and is re-validated by BriefReady's own rule engine before
display. If the API key/backend is unavailable, analysis stops with an error; no local substitute is shown.

## Final round (v66) — the 3 promised improvements, live

1. **Shareable client approval link** — after a debrief, *Create client
   approval link* encodes the brief, verdict and open questions into the
   link itself (gzip + base64url in the URL hash, SHA-256 checksum; no
   account, no server storage). The client opens it, answers, enters
   their name and approves; they get a tamper-evident return link to send back
   (copy / WhatsApp / JSON download). Importing the return link verifies
   the checksum against the original brief, records the answers, stores
   the sign-off record + approved baseline on this device, and only then
   marks the brief client-approved (clarity 70/100 gate still applies —
   below it the sign-off is recorded as pending a rescan). Approval can
   no longer be self-certified. Honest limit: the checksum is
   tamper-evident, not identity verification — anyone holding the link
   can answer it, so send it only to the client.
2. **WhatsApp & voice-note intake** — paste a WhatsApp thread and clean
   it (timestamps/system lines/media placeholders stripped), import an
   exported chat `.txt`, share text into the installed app (PWA share
   target in `manifest.json`), speak the brief (browser speech
   recognition, Hinglish/Hindi/English), record a voice note, or upload
   a voice-note file (`.ogg/.opus/.m4a/.mp3/.wav`) transcribed in the
   browser with Whisper-tiny via transformers.js (model downloads once,
   ~40MB; audio never leaves the device for transcription). The
   transcript lands in the brief box for checking — debrief never
   auto-starts. Honest limits: live dictation needs a Chromium browser;
   Whisper-tiny can mishear names/prices, so check the transcript.
3. **Scope-creep guard** — `api/scope.js` diffs a new mid-build request
   against the client-approved baseline (saved automatically on
   sign-off): NEW / CHANGED / SAME / CONTRADICTION items with quoted
   evidence from the new request, a clarity re-open estimate, and a
   button to add new items as Must-ask questions (approval re-opens).
   If the API is unreachable a labelled local clause diff runs instead.
   Honest limit: the baseline lives on this device; export/import saved
   briefs to move it.

## v69 — edit one element, same preview

When a preview is ready, the popup's **Edit one thing** box takes one
instruction ("make the hero heading gold", "logo bada karo"). The
current preview HTML + instruction go to `api/preview.js` in edit mode;
the model must return the same document with only that element changed.
Embedded logo/product images travel as tokens and are restored
server-side. A diff guard rejects results that change too much
(<72% token similarity or <75% tag similarity — a redesign in
disguise), drop an attached image, or come back blank; the old preview
then stays untouched and the exact error shows in the top banner.
Applied edits stack (max 10) with **Undo edit** restoring the previous
version exactly; the edited preview is saved with the brief. The
client approval page is a premium card layout (gradient hero, colour-
coded verdict cards, full-width answer/name inputs, prominent Approve,
styled return-link success card with WhatsApp pill), and the
scope-creep guard now sits directly after the approval-link box.

## v70 — live-check fixes
- SVG art gate: AI-imagery previews must contain ≥2 bold filled SVG illustrations (≥8 shapes, solid fills, full-bleed background) or that model loses the race; prompt demands recognizable subjects filling 70–85% of the frame.
- Preview edit rename applies to ALL matching instances deterministically (unless scoped to first/only/hero); toast reports design similarity + instances changed, no "100% untouched" claim.
- Copy link button enables as soon as an approval link exists (gate sync + immediate enable on create).
- Focus points: Hinglish hero-image phrases ("sabse main interest…", "central picture", "background image") detected deterministically server + client with exact evidence quote.

## v71 — best-available preview
- SVG art is scored, not hard-gated: bold art wins the model race immediately; weak art is held 12s for a bolder model, then returned as best-available (`meta.svgWeakFallback`). Weak art alone never fails the preview; 502 only when no model returns a valid preview.
- Copy link is never hard-disabled (live v70 stayed greyed, likely stale cached JS): clickable always, click validates with exact error, `.is-ready`/aria-disabled show state. All asset cache versions bumped to v71.

## v72 — voice-note fix + reload clears entries
- **Voice note works on its own**: picking a voice-note file (or stopping
  a recording) shows the voice chip + player immediately, enables
  **Transcribe voice** at once and starts Whisper automatically — the
  brief box can stay completely empty, nothing in the path requires
  text. (The old page only *looked* like it was asking for text: while
  the ~40 MB model downloaded, the empty-box hints — "Paste a message…",
  "Waiting for a message", greyed Debrief/Clean — stayed on screen.
  Those hints now say "Voice note received — transcribing, no text
  needed".) Voice upload/record/transcribe/remove buttons are never
  gated on brief text; only Clean WhatsApp needs pasted text. Real
  failures (empty file, over 50 MB, decode/model errors) show the exact
  reason in the top banner and keep the voice for retry/removal.
- **✕ Remove voice**: always-available button on the voice chip clears
  the file input, the audio player, the recorded blob and any pending
  transcript (removing mid-transcription discards the late result;
  removing mid-recording discards the recording). The same file can be
  re-uploaded straight after. Transcript text already landed in the
  brief box stays (Clear removes it) — the status line says so.
- **Reload clears every entry**: the v57 draft autosave/restore is
  removed (old `briefready-draft-v57` key deleted on load, nothing
  typed is written to storage) and a fresh load starts empty — brief,
  client name, logo/product attachments, reference screenshots/links,
  verdict/results, answers, approval/scope/intake text, preview edit
  box and popup, saved-briefs search; browser form-restore is wiped
  too (`autocomplete="off"` + explicit clear). Kept as device history:
  Saved briefs with previews, approval record + approved baseline,
  theme, last layout. Cover-first unchanged; PWA share-target text and
  `#approve=`/`#approved=` links still load onto the cleared page.
- All asset cache versions bumped to `20261226-criticfix-v73`.

## Server notes (critic fixes, no version bump)
- `api/scope.js` accepts the frontend's field names (`newMessage`/`message`/
  `text`, plus `newRequest`) — reading only `newRequest` was the root cause of
  scope-check 400s. The baseline's `rejected` list is preserved server-side,
  and an explicit-feature guard (payment, loyalty, Hindi version, blog...)
  upgrades/adds items the model calls "same" or omits: not in the baseline =
  NEW, in the rejected list = CONTRADICTION. If every model fails, a labelled
  deterministic server fallback answers instead of a 502; it biases safe
  (unmatched clauses are new scope, never "same").
- `api/preview.js` derives a completeness checklist server-side (nav labels,
  every confirmed section/page, primary CTA, confirmed form, every named
  colour incl. terracotta/sage/rust, footer, closed document). Candidates are
  scored before repair; complete designs win the race at once, incomplete or
  weak-SVG ones are held best-available for a grace window, and the winner is
  repaired only for missing pieces (nav/sections/CTA/`role="form"` block —
  the frontend sanitiser strips `<form>` tags — footer, closing tags, colour
  bar). `meta.completeness` reports score/missing/repaired. Brief JSON is
  curated (no 6k mid-JSON truncation) and the output budget raised so
  sections are not cut off.
- `api/analyze.js` evidence-checks every baseline field and deterministically
  backfills name/location/pages/budget/deadline/purpose+primary action/
  colours/rejected features from the client's own words when the model drops
  them; unknowns never re-ask known facts.
- All three endpoints share the frontend's signal/gibberish gate (keyboard
  mash, lorem, word-loops and no-signal filler get 400 before any AI call;
  Hindi/Hinglish/Devanagari and short legit messages pass) and humanize raw
  keys in human-facing output (`primaryGoal` -> "purpose / main action").

## v73 — critic fixes + theme/voice/prompt rules
Build `20261226-criticfix-v73`. Scope guard field fix + explicit-feature guard + labelled fallback (never greenlights new/rejected); preview completeness checklist/repair, all named colours; baseline extraction backfill; gibberish gate + human labels. White/light default, 4s curved-arrow "try dark theme" hint. Reload clears prompt/entries (form-restore/bfcache), only Saved briefs/previews + approval baseline + theme survive; saved verdict snapshot reopenable. Approval link isolated client view. Record = real audio, transcript hidden (Show transcript to reveal), Speak/typed text visible, prompt box cleared after debrief. Handoff locked below clarity 70. Voice player now carries prominent ⇄ Change voice + ✕ Remove voice buttons beside the player itself (always visible/enabled while a voice exists); Change clears file/player/transcript and reopens the picker (same file re-uploads), Remove clears all three. Build suffix `20261226-criticfix-v73-voiceplayer`.

## v74 — compact first screen
Build `20261226-compact-v74`. After Start, all inputs (brief, client name,
logo/product attach, WhatsApp/voice controls, samples, reference screenshots
and links) are compacted into the first viewport on desktop and phone; only
many attachments/references push the page down, and those lists cap + scroll
internally. One ticker strip, smaller hero/nav/buttons/player, one-line voice
help/status/error copy (no duplicated status across hint/AI/signal), and the
AI/signal info strip sits after the inputs. All v73 features unchanged.

## v75 — approval scoping, invented-content guard, flow rail
Build `20261227-flow-v75`. Fixes from the live v74 check:
- **Approval/baseline scoped to the current brief**: the stored
  sign-off record and scope baseline carry the brief text +
  fingerprint (+ SHA-256 hash). They render as current only when
  they match the debriefed brief; otherwise the panel says "No
  approval for this brief yet" and the old record is shown clearly
  separated as history for a different brief. The scope guard
  refuses to judge this brief against another brief's baseline
  (explicit error, check button disabled), stale approval link /
  scope result clear on brief change (debrief/sample/load/clear),
  and `state.approved` resets on a new debrief unless that brief's
  own approval is imported/reopened.
- **Preview invented-content validator** (`api/preview.js`): visible
  text is checked against brief/confirmed/answers for category
  upgrades ("Fine Dining"), named dishes, geo expansions (city →
  state/"India"), extra nav items beyond confirmed pages + exact
  CTA, prices, offers, claims/ratings, hours, phone/email, person
  names and footer copyright year. Repair strips/replaces with
  honest placeholders ("Menu item to be confirmed", "₹ ?", nav item
  removed, © year removed); invented candidates score down and are
  held best-available for a cleaner model instead of winning the
  race at once, but invention alone never fails the preview.
  `meta.invented` reports found/repaired. Honest limit: the check
  is lexicon/pattern-based (dishes, states, claims, nav, prices…),
  not a general proper-noun oracle.
- **Prompt contradictions fixed**: colour extraction ignores
  business-name words and ambiguous colour words without colour
  context everywhere (frontend `parseColours`, analyze, preview —
  "Olive Table" no longer yields olive; green+cream only, and a
  payload colour the guarded scan cannot find is dropped).
  Valid-prompt criteria are proven from confirmed facts/original
  brief with real evidence attached (colours/style no longer shows
  MISSING when green+cream are confirmed). One gate state
  everywhere: clarity ≥70 without approval reads "Unlocked by
  clarity — client approval still pending", never "DRAFT — no
  clarity, no build"; below 70 stays locked DRAFT.
- **Side workflow diagram + lighter text**: sticky left flow rail
  on desktop (Paste → Debrief → Verdict Confirmed/Unclear/Missing →
  Ask & approve → Preview & handoff), compact 5-step horizontal
  stepper on phone/tablet, current step highlighted (scroll +
  brief state), done steps ticked lime. Long explanatory
  paragraphs/help text trimmed throughout the starting screens;
  essential honest labels (checksum-not-identity, gate, device-only
  saving) kept short. Compact first screen, white/light default,
  record-hidden, reload-empty and all v74 features preserved.

## v76 — fresh-debrief scoping, colours/gate proof, two clears
Build `20261227-clear-v76`. Fixes from the live v75 check + DEVU's clear rules:
- **Fresh debrief scopes approval/baseline immediately**: text in the
  box that differs from the debriefed brief is the current brief for
  approval/scope from the moment it is loaded/typed/debriefed — a
  previous brief's sign-off (e.g. Priya / Audit Bakery) renders only
  as separated history under "No approval for this brief yet", the
  scope check stays disabled with no stale baseline, and no baseline
  or approval link can be fabricated for the pending brief out of
  the old verdict. Re-scope runs at debrief start, sample/load,
  verdict applied, debrief done, reopen and clear (plus next frame).
- **Colours/style proven, no invented olive, one gate state**:
  guarded colour scan only (business-name words never count) for
  confirmed colour items, clean prompt, criteria and preview
  payload; AI "Colour mentioned: olive" from "Olive Table" is
  dropped/rewritten. Colours/style criteria re-prove at render on
  fresh/reopen/rescan paths (green, cream · clean editorial), label
  synonyms (visual/look/feel/palette…) count, and a missing
  colours/style row is appended when the brief proves it. Clarity
  is computed fresh in the gate header/export/handoff, so 94/100
  reads "Unlocked by clarity — client approval still pending" on
  every render path, never DRAFT.
- **Prompt auto-clears on open/reload**: early inline clear before
  the workspace paints, then a guarded timer ladder
  (0/50/200/600/1500/3000 ms) + pageshow/load/bfcache clears that
  only stop once the user actually types or loads a prompt on
  purpose (sample/share/#approved=/voice). A Start click no longer
  blocks the clear. Saved briefs/previews + theme survive; approval
  history is never shown as current.
- **Two clears**: "Clear (prompt only)" sits left of the main
  "Clear" and clears only the prompt box + hidden voice transcript
  (live dictation stops; attachments/references/verdict/preview/
  answers/approval/scope stay). Main "Clear" clears EVERYTHING in
  the session — prompt, client name, attachments, references,
  voice/hidden transcript/player, verdict, preview/edit, answers,
  approval link/import, scope input/result, WhatsApp/intake text,
  saved-briefs search — cancelling running work, with no Undo
  (partial restore would resurrect an inconsistent half-session).
  Only the Saved briefs library and theme stay, stated in the toast.

## v77 — final-round cards filled
Build `20261227-cards-v77`. Includes all v76. The three final-round
feature cards no longer look empty: each middle column now carries a
concise 3-step mini-flow (numbered pills with arrows) plus three
small chips, balancing the mock on the right — approval: Send link →
Client answers → Return = sign-off (No signup · Checksum-verified ·
WhatsApp share); intake: Paste chat → Speak = live words → Record =
hidden (.txt import · Voice file alone · Hinglish/Hindi); scope:
Approved baseline → Paste change → NEW flagged (Same/New/
Contradiction · Clarity re-opens · Ask first). No new claims, text
stays short, mobile wraps without horizontal scroll.


## v78 — second moving ticker restored
Build `20261227-ticker-v78`. Includes all v77. The second moving
ticker strip under the gradient strip (removed while compacting
the first screen in v74) is back: transparent, ink text, pink
stars, reverse direction, slight opposing tilt, same words
(Missing · Unclear · Confirmed · Preview from confirmed only ·
Ask first · Never assume · Build gate 70 · Clarity /100). Both
strips are slim and hero/flow spacing gives back their height, so
all inputs still fit the first screen on desktop and phone; only
many attachments push the page down. Reduced-motion stops both.

## v79 — judge fixes: invented preview copy, stale status, dedupe
Build `20261227-forceclear-v82`. Preview first, no push. Fixes exactly the
live-v78 judge list; v78 ticker/flow/compact/white-default/record-hidden/
clear behaviour/scope/approval preserved.
- **Preview invented tagline/nav**: nav labels are confirmed pages only
  (evidence-checked `known.pages` from the frontend; section names like
  "Booking / enquiry" are sections, never nav links), checked even when
  no pages are confirmed, across nav/header/aside/footer as link, button
  or list item. CTA/form derive from confirmed/answers/purpose, not raw
  unclear words. Invented tagline/claim copy ("Serving quality…",
  "fresh & delicious", "made with love", claim words in hero/tagline/
  paragraph lines) is flagged by the validator and repaired to a grounded
  line (confirmed sections) or an honest placeholder; the designer prompt
  bans both explicitly. Honest limit remains lexicon/pattern-based.
- **Preview popup**: model name, cost and credits never appear in the
  popup/labels (or the handoff pack's exported meta) — architecture only.
- **Stale WhatsApp status**: a "Cleaned … ✓" success clears on sample
  load, new typing/pasting, saved Load prompt and Reopen verdict.
- **Duplicate questions**: Ask/approval/handoff/client view dedupe by
  exact text, singular topic key (budget/deadline/logo/pages/…), topic
  detected from wording, and paraphrase overlap; scope results dedupe
  paraphrased items (severity wins, merged count shown) and adding scope
  items never duplicates an existing Ask question.
- **Run labels**: run numbers are a persisted sequential counter seeded
  from saved runs, unique across reloads; saved run-history buttons also
  carry their date/time so legacy duplicate "Run #1" entries differ.
- **Approval Copy link**: a same-brief link survives its own approval
  import; when no link is stored (import/reload), the button clearly
  reads "Create + copy link" and creates a fresh link then copies it;
  the generator reads "Regenerate…" once a link/approval exists.
- **Progress modal**: completion/cancel hides + inerts the analysing
  modal and resets progress to 0 — no 100%/Cancel leftover.
- **Placeholders**: every placeholder now says it is an example/empty
  ("Example only — this box is empty…", "Empty — no approval link yet…")
  and placeholders render lighter/italic so they never read as content.
- **Clears**: renamed distinctly — "Clear prompt" (prompt only) vs
  "Clear everything" (whole session) — each disabled when it would
  clear nothing, with the reason in its title.


## v80 — final judge fixes
Build `20261227-forceclear-v82`. Expanded preview popup meta is architecture
only (model/cost/credits stripped from API meta and scrubbed client-side).
A different brief's approval/baseline is hidden entirely — no approver,
client or answers render under another brief. Preview footer/content never
shows deadline/budget (filtered from checklist, stripped from model input
and from generated HTML). Cream named = warm cream hero ground. Cover
first on first load; only a reload landing on a section hash skips it.

## v82 — force-clear approval, exact round-trip
Build `20261227-forceclear-v82`. Every fresh debrief START unconditionally
archives any prior approval record/baseline to history (keyed by verdictId)
and removes the live approval/baseline/scope state — no text/clarity matching
can resurrect a previous run's sign-off (live v81 judge: stale approval on
fresh Sample 06). Rescan keeps approval. Saved verdicts snapshot their bound
approval/baseline; reopening restores clarity/items/questions exactly (no
recompute/sanitize mutation) and restores only that verdict's approval.
Preview cream is the exact pale tint #fff8e7 (any saturated yellow converted),
footer ground returns to cream with dark text. Preview popup thumbnail loads
eagerly and is the single ready notice — no duplicate toast.

## v83 — teammate judge fixes (preview first)
Build `20261229-teammate-v83`. Includes Bhaskar's merge making the
"try dark theme" hint appear on every load. Fixes: README cleaned
(no stale status notes, clone/run steps + roadmap above);
evidence guard — Confirmed needs an exact quote from the client's
own words (original brief + answers only; on Rescan, BriefReady's
own questions can no longer be quoted into a Confirmed item like an
invented "WhatsApp button"); deferred items ("payments later",
"baad mein", "phase 2") go to Unclear with an in-scope/when
question, never Confirmed; refresh restores the last verdict and
Saved briefs save at verdict time (prompt box still opens empty;
Clear everything removes the restore marker); WhatsApp clean filters
the other sender's short lines (main sender = most text, their long
messages stay); a `#scan` link opens the app directly with no intro;
clarity 100 only when nothing is open (open must-ask caps 94, any
open unclear/missing caps 97). Design/placement unchanged.

## v84 — #scan fresh load + reload verdict restore (preview first)
Build `20261229-scanreload-v84`. Two live-fail fixes only, all v83
preserved: (1) a `#scan` (or section) link opens the app directly
on a fresh first load too — checked from the hash itself in head,
failsafe and main script, no prior session/flag needed; (2) reload
auto-restores the last verdict visibly (intro does not cover it),
prompt box empty, and that verdict's own approval is applied even
though restore runs before final-features.js loads (queued restore);
pre-marker saved verdicts fall back to the most recent snapshot,
while Clear everything writes a cleared marker so nothing resurrects.


## v85 judge-front (preview, not pushed yet)

Judge-time UI: 1-2-3 steps on the first screen, sample prompts collapsed behind one button below the input, verdict + preview inline in the freed "Your output" panel (See preview in new tab), popup secondary. Clarity meaning stated at the score (70+ build, below 70 ask first, 100 only when nothing open).
