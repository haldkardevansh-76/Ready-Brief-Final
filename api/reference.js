// BriefReady — reference style import (Vercel serverless function)
// POST { "url": "https://example.com" }
// Server-side fetches the reference page (browser cannot, due to CORS) and
// extracts a STYLE PROFILE for inspiration: title, og:image, theme colours,
// CSS colour variables, font families, headline scale hints, and generic
// motion/layout patterns (rolling/marquee text, oversized bold headlines,
// sticky nav, hero image, cards...). It does NOT copy the site's code,
// text, images or exact design — BriefReady recreates generic patterns
// (e.g. a marquee, big bold type) in its own preview, respecting the
// user's copy / don't-copy tags.
//
// v55: some sites (e.g. starbucks.in) sit behind a WAF that rejects every
// datacenter/server fetch with HTTP 403, no matter the headers — that was
// the "Style not imported: Could not fetch reference site" dead end. Now:
//   1. fetch with normal browser headers (the old bot User-Agent alone got
//      refused by sites that happily serve browsers),
//   2. retry the www / non-www twin of the host,
//   3. if the site still blocks the server, read the latest Wayback
//      Machine snapshot of that exact URL instead and say so in the
//      profile (source: "archive") — real HTML/CSS, never a fake profile,
//   4. if the archive is rate-limited too, import just the brand colours
//      from the site's logo palette via Microlink (source: "brand") —
//      partial and labelled as such, never dressed up as a full style,
//   5. if everything fails, return a specific reason (blocked / not found /
//      timeout) so the card can tell the user what to do next (screenshot).

const MAX_HTML = 900_000;
const MAX_CSS_FILES = 4;
const MAX_CSS = 300_000;

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-IN,en;q=0.9",
  "Upgrade-Insecure-Requests": "1",
};

function isPrivateHost(host) {
  const h = String(host || "").toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
  }
  if (h === "::1" || h.startsWith("[")) return true;
  return false;
}

// One fetch that never throws on HTTP status: callers decide what a 403
// means. Returns { status, finalUrl, text } or throws on network/timeout.
async function fetchPage(url, maxBytes, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: BROWSER_HEADERS,
    });
    const buf = await r.arrayBuffer();
    return {
      status: r.status,
      finalUrl: r.url || url,
      text: new TextDecoder().decode(buf.slice(0, maxBytes)),
    };
  } finally {
    clearTimeout(timer);
  }
}

// A 200 that is really a WAF / bot-check interstitial, not the site.
function looksLikeBlockPage(html) {
  const head = String(html || "").slice(0, 20000).toLowerCase();
  return (
    /<title[^>]*>\s*(error page|access denied|attention required|just a moment|403 forbidden)/.test(head) ||
    head.includes("the requested url was rejected") ||
    head.includes("your support id is") ||
    head.includes("verify you are human") ||
    head.includes("are you a robot")
  );
}

function pick(html, regex) {
  const m = html.match(regex);
  return m ? m[1].trim() : null;
}

function topColours(text, limit = 6) {
  const counts = {};
  const re = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    let c = m[0].toLowerCase();
    if (c.length === 4) c = "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    if (["#ffffff", "#000000"].includes(c)) continue;
    counts[c] = (counts[c] || 0) + 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([c]) => c);
}

function detectPatterns(html, css) {
  const hay = (html + "\n" + css).toLowerCase();
  const patterns = [];
  if (/marquee|ticker|scrolling[-_ ]?text|rolling[-_ ]?text|text[-_ ]?scroll|infinite[-_ ]?scroll/.test(hay) ||
      /@keyframes[^}]*translatex/.test(hay)) patterns.push("rolling-text");
  if (/font-size\s*:\s*(clamp\([^)]*\)|[5-9]\dpx|1\d\dpx|[4-9](\.\d+)?rem|[4-9](\.\d+)?vw)/.test(hay) ||
      /font-weight\s*:\s*(800|900|bold)/.test(hay)) patterns.push("bold-headline");
  if (/position\s*:\s*(sticky|fixed)/.test(hay)) patterns.push("sticky-nav");
  if (/hero|banner/.test(hay)) patterns.push("hero-section");
  if (/grid-template|display\s*:\s*grid/.test(hay)) patterns.push("grid-layout");
  if (/border-radius\s*:\s*(999|5[0-9])/.test(hay)) patterns.push("pill-shapes");
  if (/animation|transition|@keyframes/.test(hay)) patterns.push("animated");
  if (/dark|#0[0-9a-f]{5}|#1[0-9a-f]{5}/.test(hay)) patterns.push("dark-sections");
  return patterns;
}

// Stylesheet URLs from the page: rel=stylesheet in either attribute order,
// plus as="style" preloads. Same site (or its www twin, or Google Fonts)
// only; when the HTML came from the Wayback Machine, each CSS URL is
// wrapped in the same snapshot so it resolves to the archived file.
function stylesheetUrls(html, pageUrl, archiveStamp) {
  const hosts = new Set([pageUrl.hostname, "fonts.googleapis.com"]);
  hosts.add(pageUrl.hostname.startsWith("www.")
    ? pageUrl.hostname.slice(4) : "www." + pageUrl.hostname);
  const urls = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = (pick(tag, /rel=["']([^"']+)["']/i) || "").toLowerCase();
    const as = (pick(tag, /\bas=["']([^"']+)["']/i) || "").toLowerCase();
    if (!rel.includes("stylesheet") && as !== "style") continue;
    const href = pick(tag, /href=["']([^"']+)["']/i);
    if (!href) continue;
    let u;
    try { u = new URL(href.replace(/&amp;/g, "&"), pageUrl.href); } catch { continue; }
    if (!hosts.has(u.hostname)) continue;
    const fetchUrl = archiveStamp && u.hostname !== "fonts.googleapis.com"
      ? `https://web.archive.org/web/${archiveStamp}id_/${u.href}`
      : u.href;
    if (!urls.includes(fetchUrl)) urls.push(fetchUrl);
    if (urls.length >= MAX_CSS_FILES) break;
  }
  return urls;
}

async function buildProfile(html, url, source, archiveStamp) {
  const cssUrls = stylesheetUrls(html, url, archiveStamp);
  const cssParts = await Promise.all(cssUrls.map(async (u) => {
    try {
      const page = await fetchPage(u, MAX_CSS, 6000);
      return page.status >= 200 && page.status < 300 ? page.text : "";
    } catch { return ""; }
  }));
  const inlineCss = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const allCss = inlineCss + "\n" + cssParts.join("\n");

  const fonts = [...new Set(
    [...allCss.matchAll(/font-family\s*:\s*([^;}{]+)/gi)]
      .map((m) => m[1].split(",")[0].replace(/["']/g, "").trim())
      .filter((f) => f && !/^(inherit|initial|var\()/.test(f))
  )].slice(0, 5);
  const googleFonts = [...html.matchAll(/fonts\.googleapis\.com\/css2?\?family=([^"'&]+)/gi)]
    .map((m) => decodeURIComponent(m[1]).replace(/\+/g, " ").split(":")[0]);

  return {
    url: url.href,
    host: url.hostname,
    source, // "live" | "archive"
    archivedAt: archiveStamp
      ? `${archiveStamp.slice(0, 4)}-${archiveStamp.slice(4, 6)}-${archiveStamp.slice(6, 8)}`
      : null,
    title: pick(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
           pick(html, /<title[^>]*>([^<]+)<\/title>/i),
    description: pick(html, /<meta[^>]+(?:property=["']og:description["']|name=["']description["'])[^>]+content=["']([^"']+)["']/i),
    ogImage: (() => {
      const img = pick(html, /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
      try { return img ? new URL(img, url.href).href : null; } catch { return null; }
    })(),
    themeColour: pick(html, /<meta[^>]+name=["']theme-color["'][^>]+content=["']([^"']+)["']/i),
    colours: topColours(allCss + html.slice(0, 50000)),
    colors: topColours(allCss + html.slice(0, 50000)),
    fonts: [...new Set([...googleFonts, ...fonts])].slice(0, 5),
    patterns: detectPatterns(html, allCss),
    headline: (() => {
      const sizes = [...allCss.matchAll(/font-size\s*:\s*(\d+(?:\.\d+)?)px/gi)].map((m) => Number(m[1]));
      const maxPx = sizes.length ? Math.max(...sizes) : 0;
      const weights = [...allCss.matchAll(/font-weight\s*:\s*(\d{3})/gi)].map((m) => Number(m[1]));
      return {
        scale: maxPx >= 72 ? 1.6 : maxPx >= 56 ? 1.4 : maxPx >= 44 ? 1.25 : maxPx >= 36 ? 1.1 : 1,
        weight: weights.length ? Math.max(...weights) : 700,
        letterSpacing: /letter-spacing\s*:\s*-/.test(allCss) ? "-0.02em" : "normal",
        textTransform: /text-transform\s*:\s*uppercase/.test(allCss) ? "uppercase" : "none",
      };
    })(),
    layoutHints: (() => {
      const p = detectPatterns(html, allCss);
      const hints = [];
      if (p.includes("sticky-nav")) hints.push("sticky");
      if (p.includes("hero-section")) hints.push("full-hero");
      if (p.includes("dark-sections")) hints.push("dark");
      if (/linear-gradient|radial-gradient/.test(allCss)) hints.push("gradient");
      if (/text-align\s*:\s*center/.test(allCss)) hints.push("centred");
      return hints;
    })(),
    note: "Style profile for inspiration only. Generic patterns (rolling text, bold headlines, layout type) are recreated in BriefReady's own preview; the reference site's code, text and assets are not copied.",
  };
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
  if(req.method==="POST" && !guard(req,res,30)) return;
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  let url;
  try {
    url = new URL(String(req.body?.url || "").trim());
  } catch {
    return res.status(400).json({ error: "Invalid URL", code: "invalid" });
  }
  if (!["http:", "https:"].includes(url.protocol) || isPrivateHost(url.hostname)) {
    return res.status(400).json({ error: "URL not allowed", code: "invalid" });
  }

  // 1) Direct fetch, then the www / non-www twin.
  const twin = new URL(url.href);
  twin.hostname = url.hostname.startsWith("www.")
    ? url.hostname.slice(4) : "www." + url.hostname;
  let lastStatus = 0;
  let lastError = "";
  for (const candidate of [url.href, twin.href]) {
    try {
      const page = await fetchPage(candidate, MAX_HTML, 8000);
      lastStatus = page.status;
      if (page.status >= 200 && page.status < 300 && !looksLikeBlockPage(page.text)) {
        const profile = await buildProfile(page.text, url, "live", null);
        return res.status(200).json({ ok: true, profile });
      }
      if (looksLikeBlockPage(page.text)) lastStatus = 403;
      // A plain 404 on the exact path won't heal via the twin host's same
      // path often enough to matter — but the twin is cheap, so try it;
      // only a block (403/429) is worth the archive fallback below.
    } catch (e) {
      lastError = String(e.message || e);
      if (e.name === "AbortError") lastError = "timeout";
    }
  }

  // 2) Blocked / unreachable from the server: latest Wayback snapshot of
  //    the exact URL, then of the site root if that path was never saved.
  const blocked = [401, 403, 429, 503].includes(lastStatus) || lastStatus === 0;
  if (blocked) {
    const archiveTargets = [url.href];
    if (url.pathname !== "/") archiveTargets.push(url.origin + "/");
    for (const target of archiveTargets) {
      // One retry: the Wayback Machine 429s bursts, then usually serves.
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const page = await fetchPage(
            `https://web.archive.org/web/2id_/${target}`, MAX_HTML, 15000);
          if (page.status === 429 && attempt === 0) {
            await new Promise((r) => setTimeout(r, 3000));
            continue;
          }
          const stamp = (page.finalUrl.match(/\/web\/(\d{14})id_\//) || [])[1] || "";
          if (page.status >= 200 && page.status < 300 && stamp &&
              !looksLikeBlockPage(page.text)) {
            const profile = await buildProfile(page.text, url, "archive", stamp);
            if (profile.title || profile.colours.length || profile.fonts.length) {
              return res.status(200).json({ ok: true, profile });
            }
          }
          break;
        } catch (e) {
          console.error("reference archive fetch failed:", target, e.message);
          break; /* fall through to brand colours / honest error */
        }
      }
    }

    // 3) Brand colours only, from the site's logo palette (Microlink).
    //    The logo is the site's real mark even when its pages block every
    //    server fetch, so its palette is real — but it is NOT the site's
    //    layout/type, and the profile says so (source: "brand").
    try {
      const page = await fetchPage(
        "https://api.microlink.io?url=" + encodeURIComponent(url.href) +
        "&meta=true&palette=true", 200_000, 10000);
      const root = JSON.parse(page.text) || {};
      const data = root.data || {};
      const logoPalette = (data.logo?.palette || [])
        .filter((c) => /^#[0-9a-f]{6}$/i.test(c))
        .map((c) => c.toLowerCase());
      // Only trust the preview-image palette when Microlink actually got
      // the page; on a blocked site its screenshot is the error page.
      const imagePalette = (root.statusCode == null || root.statusCode < 400)
        ? (data.image?.palette || []).filter((c) => /^#[0-9a-f]{6}$/i.test(c))
            .map((c) => c.toLowerCase())
        : [];
      // Logo's main colour first: the raw palette is led by pale tints
      // (logo-on-white), which would wash the preview out.
      const main = [data.logo?.color, data.logo?.alternative_color]
        .filter((c) => /^#[0-9a-f]{6}$/i.test(c || ""))
        .map((c) => c.toLowerCase());
      const colours = [...new Set([...main, ...logoPalette, ...imagePalette])].slice(0, 6);
      if (colours.length) {
        return res.status(200).json({
          ok: true,
          profile: {
            url: url.href, host: url.hostname, source: "brand", archivedAt: null,
            title: data.title && !/error page/i.test(data.title) ? data.title : null,
            description: null, ogImage: null, themeColour: colours[0],
            colours, colors: colours, fonts: [], patterns: [],
            headline: { scale: 1, weight: 700, letterSpacing: "normal", textTransform: "none" },
            layoutHints: [],
            note: "Brand colours from the site's logo only — the site blocks " +
              "full style fetches. Add a screenshot for its layout and type.",
          },
        });
      }
    } catch (e) {
      console.error("reference brand-colour fetch failed:", e.message);
      /* fall through to the honest error */
    }
  }

  // 3) Honest, specific failure — the card turns this into next steps.
  if (blocked) {
    return res.status(502).json({
      ok: false,
      code: "blocked",
      status: lastStatus || null,
      error: `${url.hostname} blocked the server fetch` +
        (lastStatus ? ` (HTTP ${lastStatus})` : ""),
      detail: "That site's bot protection refuses server visits, and no " +
        "archived snapshot could be read either. Retrying the link won't " +
        "change it — add a screenshot of the site instead and its " +
        "colours/style will be read from that.",
    });
  }
  return res.status(502).json({
    ok: false,
    code: lastStatus === 404 ? "not-found" : "fetch-failed",
    status: lastStatus || null,
    error: lastStatus === 404
      ? `That page was not found on ${url.hostname} (HTTP 404)`
      : `Could not fetch ${url.hostname}` + (lastStatus ? ` (HTTP ${lastStatus})` : ""),
    detail: lastError === "timeout"
      ? "The site took too long to answer. Try again, or add a screenshot instead."
      : "Check the link opens in your browser, or add a screenshot of the site instead.",
  });
}
