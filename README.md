# Ready-for-Brief-New — BriefReady (new repo)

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
That means every click spends credits — watch `meta.creditsSpent`.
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

## v71 — best-available preview (not pushed yet)
- SVG art is scored, not hard-gated: bold art wins the model race immediately; weak art is held 12s for a bolder model, then returned as best-available (`meta.svgWeakFallback`). Weak art alone never fails the preview; 502 only when no model returns a valid preview.
- Copy link is never hard-disabled (live v70 stayed greyed, likely stale cached JS): clickable always, click validates with exact error, `.is-ready`/aria-disabled show state. All asset cache versions bumped to v71.
