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

const MAX_HTML = 600_000;
const MAX_CSS_FILES = 3;
const MAX_CSS = 250_000;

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

async function fetchText(url, maxBytes, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: { "User-Agent": "BriefReady-ReferenceBot/1.0 (+style inspiration extraction)" },
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = await r.arrayBuffer();
    return new TextDecoder().decode(buf.slice(0, maxBytes));
  } finally {
    clearTimeout(timer);
  }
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

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  let url;
  try {
    url = new URL(String(req.body?.url || "").trim());
  } catch {
    return res.status(400).json({ error: "Invalid URL" });
  }
  if (!["http:", "https:"].includes(url.protocol) || isPrivateHost(url.hostname)) {
    return res.status(400).json({ error: "URL not allowed" });
  }
  try {
    const html = await fetchText(url.href, MAX_HTML);
    // Same-origin stylesheets only, capped.
    const cssHrefs = [...html.matchAll(/<link[^>]+rel=["']stylesheet["'][^>]*>/gi)]
      .map((m) => pick(m[0], /href=["']([^"']+)["']/i))
      .filter(Boolean)
      .map((h) => { try { return new URL(h, url.href); } catch { return null; } })
      .filter((u) => u && u.hostname === url.hostname)
      .slice(0, MAX_CSS_FILES);
    let css = "";
    for (const u of cssHrefs) {
      try { css += "\n" + (await fetchText(u.href, MAX_CSS, 5000)); } catch { /* skip */ }
    }
    const inlineCss = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
    const allCss = inlineCss + css;

    const fonts = [...new Set(
      [...allCss.matchAll(/font-family\s*:\s*([^;}{]+)/gi)]
        .map((m) => m[1].split(",")[0].replace(/["']/g, "").trim())
        .filter((f) => f && !/^(inherit|initial|var\()/.test(f))
    )].slice(0, 5);
    const googleFonts = [...html.matchAll(/fonts\.googleapis\.com\/css2?\?family=([^"'&]+)/gi)]
      .map((m) => decodeURIComponent(m[1]).replace(/\+/g, " ").split(":")[0]);

    const profile = {
      url: url.href,
      host: url.hostname,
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
    return res.status(200).json({ ok: true, profile });
  } catch (e) {
    return res.status(502).json({ ok: false, error: "Could not fetch reference site", detail: String(e.message || e) });
  }
}
