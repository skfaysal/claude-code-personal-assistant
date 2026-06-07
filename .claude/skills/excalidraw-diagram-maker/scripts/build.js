#!/usr/bin/env node
/**
 * Excalidraw Diagram Builder
 * --------------------------------------------------------------------------
 * Turns a small high-level spec into a hand-drawn-style diagram and exports
 * BOTH `.excalidraw` (editable on excalidraw.com) and `.svg` (embeddable).
 *
 * Usage:
 *   node build.js <spec.json> [outBasename]
 *
 * The spec is intentionally tiny — you describe WHAT, the builder handles
 * layout, theme colors, gradients, hand-drawn jitter and the Excalifont look.
 *
 *   {
 *     "title":  "How RAG Works",
 *     "theme":  "indigo",            // base palette (see THEMES below)
 *     "layout": "flow",              // flow | stack | hub | grid
 *     "nodes": [
 *       { "id": "q", "label": "User Query",  "shape": "rectangle", "color": "indigo" },
 *       { "id": "r", "label": "Retriever",   "shape": "rectangle", "color": "violet" },
 *       { "id": "v", "label": "Vector DB",   "shape": "ellipse",   "color": "sky"    },
 *       { "id": "l", "label": "LLM",         "shape": "diamond",   "color": "rose"   }
 *     ],
 *     "edges": [
 *       { "from": "q", "to": "r", "label": "embed" },
 *       { "from": "r", "to": "v" },
 *       { "from": "v", "to": "r", "label": "top-k" },
 *       { "from": "r", "to": "l", "label": "context" }
 *     ]
 *   }
 *
 * Zero dependencies — pure Node + fs. Deterministic (seeded RNG) so the same
 * spec always renders the same diagram.
 */

const fs   = require('fs');
const path = require('path');

// ── Color themes ──────────────────────────────────────────────────────────────
// Each theme: stroke (border + arrows), fill (flat fill for .excalidraw),
// text color, and g1→g2 gradient stops used by the SVG export.
const THEMES = {
  indigo:  { stroke: '#4338ca', fill: '#e0e7ff', text: '#312e81', g1: '#818cf8', g2: '#c4b5fd' },
  violet:  { stroke: '#6d28d9', fill: '#ede9fe', text: '#4c1d95', g1: '#a78bfa', g2: '#e9d5ff' },
  emerald: { stroke: '#047857', fill: '#d1fae5', text: '#064e3b', g1: '#34d399', g2: '#a7f3d0' },
  teal:    { stroke: '#0f766e', fill: '#ccfbf1', text: '#134e4a', g1: '#2dd4bf', g2: '#99f6e4' },
  sky:     { stroke: '#0369a1', fill: '#e0f2fe', text: '#0c4a6e', g1: '#38bdf8', g2: '#bae6fd' },
  rose:    { stroke: '#be123c', fill: '#ffe4e6', text: '#881337', g1: '#fb7185', g2: '#fecdd3' },
  amber:   { stroke: '#b45309', fill: '#fef3c7', text: '#78350f', g1: '#fbbf24', g2: '#fde68a' },
  slate:   { stroke: '#334155', fill: '#f1f5f9', text: '#0f172a', g1: '#94a3b8', g2: '#e2e8f0' },
};
const THEME_CYCLE = ['indigo', 'emerald', 'amber', 'rose', 'sky', 'violet', 'teal', 'slate'];

const FONT_STACK = '"Excalifont", "Virgil", "Comic Sans MS", "Segoe Print", "Bradley Hand", cursive';

// ── Seeded RNG (mulberry32) for reproducible hand-drawn jitter ──────────────────
function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ── Text helpers ────────────────────────────────────────────────────────────────
function wrap(label, maxChars) {
  const words = String(label).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars && cur) { lines.push(cur); cur = w; }
    else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}
const LINE_H = 25;

function nodeSize(label, shape) {
  const lines = wrap(label, 18);
  const longest = Math.max(...lines.map(l => l.length));
  let w = Math.max(150, longest * 11 + 40);
  let h = Math.max(64, lines.length * LINE_H + 28);
  if (shape === 'ellipse')  { w += 24; h += 14; }
  if (shape === 'diamond')  { w += 60; h += 30; }
  return { w: Math.round(w), h: Math.round(h), lines };
}

// ── Layout engine ──────────────────────────────────────────────────────────────
function layout(nodes, kind) {
  const PAD = 80;
  const GAP_X = 90, GAP_Y = 70;
  const sized = nodes.map(n => ({ ...n, ...nodeSize(n.label, n.shape || 'rectangle') }));

  if (kind === 'stack') {
    let y = PAD;
    const maxW = Math.max(...sized.map(n => n.w));
    sized.forEach(n => { n.x = PAD + (maxW - n.w) / 2; n.y = y; y += n.h + GAP_Y; });
  } else if (kind === 'hub') {
    const cx = 480, cy = 380, R = 250;
    const center = sized[0]; const rest = sized.slice(1);
    center.x = cx - center.w / 2; center.y = cy - center.h / 2;
    rest.forEach((n, i) => {
      const a = (-Math.PI / 2) + (i * 2 * Math.PI / Math.max(1, rest.length));
      n.x = cx + Math.cos(a) * R - n.w / 2;
      n.y = cy + Math.sin(a) * R - n.h / 2;
    });
    normalize(sized, PAD);
  } else if (kind === 'grid') {
    const cols = Math.ceil(Math.sqrt(sized.length));
    const colW = Math.max(...sized.map(n => n.w)) + GAP_X;
    const rowH = Math.max(...sized.map(n => n.h)) + GAP_Y;
    sized.forEach((n, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      n.x = PAD + c * colW + (colW - GAP_X - n.w) / 2;
      n.y = PAD + r * rowH;
    });
  } else { // flow (left → right)
    let x = PAD;
    const maxH = Math.max(...sized.map(n => n.h));
    sized.forEach(n => { n.x = x; n.y = PAD + (maxH - n.h) / 2; x += n.w + GAP_X; });
  }
  return sized;
}
function normalize(sized, pad) {
  const minX = Math.min(...sized.map(n => n.x));
  const minY = Math.min(...sized.map(n => n.y));
  sized.forEach(n => { n.x += pad - minX; n.y += pad - minY; });
}

// ── Geometry: border intersection point from center toward a target ─────────────
function borderPoint(n, tx, ty) {
  const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
  const dx = tx - cx, dy = ty - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const hw = n.w / 2, hh = n.h / 2;
  const scale = 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
  return { x: cx + dx * scale, y: cy + dy * scale };
}

// ── Excalidraw element factory ──────────────────────────────────────────────────
let idc = 0;
function uid(rng) { return (++idc).toString(36) + '-' + Math.floor(rng() * 1e9).toString(36); }
const NOW = Date.now();

function buildExcalidraw(spec, sized) {
  const rng = makeRng(hashStr(spec.title || 'diagram'));
  const baseTheme = THEMES[spec.theme] || THEMES.indigo;
  const elements = [];

  // optional title text
  if (spec.title) {
    elements.push({
      id: uid(rng), type: 'text', x: 80, y: 28, width: spec.title.length * 16, height: 35,
      angle: 0, strokeColor: baseTheme.text, backgroundColor: 'transparent', fillStyle: 'solid',
      strokeWidth: 2, strokeStyle: 'solid', roughness: 1, opacity: 100, groupIds: [], frameId: null,
      roundness: null, seed: Math.floor(rng() * 1e9), version: 1, versionNonce: Math.floor(rng() * 1e9),
      isDeleted: false, boundElements: null, updated: NOW, link: null, locked: false,
      fontSize: 28, fontFamily: 1, text: spec.title, textAlign: 'left', verticalAlign: 'top',
      containerId: null, originalText: spec.title, lineHeight: 1.25, baseline: 25,
    });
  }

  const idmap = {};
  sized.forEach(n => {
    const th = THEMES[n.color] || baseTheme;
    const shape = n.shape === 'ellipse' ? 'ellipse' : n.shape === 'diamond' ? 'diamond' : 'rectangle';
    const containerId = uid(rng);
    idmap[n.id] = containerId;
    const textId = uid(rng);
    elements.push({
      id: containerId, type: shape, x: Math.round(n.x), y: Math.round(n.y),
      width: n.w, height: n.h, angle: 0, strokeColor: th.stroke, backgroundColor: th.fill,
      fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid', roughness: 1, opacity: 100,
      groupIds: [], frameId: null, roundness: shape === 'rectangle' ? { type: 3 } : null,
      seed: Math.floor(rng() * 1e9), version: 1, versionNonce: Math.floor(rng() * 1e9),
      isDeleted: false, boundElements: [{ id: textId, type: 'text' }], updated: NOW,
      link: null, locked: false,
    });
    elements.push({
      id: textId, type: 'text', x: Math.round(n.x + 8), y: Math.round(n.y + n.h / 2 - 12),
      width: n.w - 16, height: n.lines.length * LINE_H, angle: 0, strokeColor: th.text,
      backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid',
      roughness: 1, opacity: 100, groupIds: [], frameId: null, roundness: null,
      seed: Math.floor(rng() * 1e9), version: 1, versionNonce: Math.floor(rng() * 1e9),
      isDeleted: false, boundElements: null, updated: NOW, link: null, locked: false,
      fontSize: 20, fontFamily: 1, text: n.lines.join('\n'), textAlign: 'center',
      verticalAlign: 'middle', containerId, originalText: n.label, lineHeight: 1.25, baseline: 18,
    });
  });

  (spec.edges || []).forEach(e => {
    const a = sized.find(n => n.id === e.from), b = sized.find(n => n.id === e.to);
    if (!a || !b) return;
    const bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
    const p1 = borderPoint(a, bc.x, bc.y);
    const p2 = borderPoint(b, ac.x, ac.y);
    elements.push({
      id: uid(rng), type: 'arrow', x: Math.round(p1.x), y: Math.round(p1.y),
      width: Math.round(p2.x - p1.x), height: Math.round(p2.y - p1.y), angle: 0,
      strokeColor: baseTheme.stroke, backgroundColor: 'transparent', fillStyle: 'solid',
      strokeWidth: 2, strokeStyle: 'solid', roughness: 1, opacity: 100, groupIds: [], frameId: null,
      roundness: { type: 2 }, seed: Math.floor(rng() * 1e9), version: 1,
      versionNonce: Math.floor(rng() * 1e9), isDeleted: false, boundElements: null, updated: NOW,
      link: null, locked: false, points: [[0, 0], [Math.round(p2.x - p1.x), Math.round(p2.y - p1.y)]],
      lastCommittedPoint: null,
      startBinding: { elementId: idmap[e.from], focus: 0, gap: 6 },
      endBinding: { elementId: idmap[e.to], focus: 0, gap: 6 },
      startArrowhead: null, endArrowhead: 'arrow',
    });
    if (e.label) {
      const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
      elements.push({
        id: uid(rng), type: 'text', x: Math.round(mx - e.label.length * 4.5),
        y: Math.round(my - 22), width: e.label.length * 9, height: 20, angle: 0,
        strokeColor: baseTheme.text, backgroundColor: '#ffffff', fillStyle: 'solid',
        strokeWidth: 1, strokeStyle: 'solid', roughness: 1, opacity: 100, groupIds: [], frameId: null,
        roundness: null, seed: Math.floor(rng() * 1e9), version: 1, versionNonce: Math.floor(rng() * 1e9),
        isDeleted: false, boundElements: null, updated: NOW, link: null, locked: false,
        fontSize: 16, fontFamily: 1, text: e.label, textAlign: 'center', verticalAlign: 'top',
        containerId: null, originalText: e.label, lineHeight: 1.25, baseline: 14,
      });
    }
  });

  return {
    type: 'excalidraw', version: 2, source: 'excalidraw-diagram-maker',
    elements,
    appState: { gridSize: null, viewBackgroundColor: '#ffffff' },
    files: {},
  };
}

// ── SVG export (gradients + hand-drawn wobble + cursive font) ───────────────────
function roughRectPath(x, y, w, h, r, rng) {
  const j = () => (rng() - 0.5) * 3; // small wobble
  const p = (X, Y) => `${(X + j()).toFixed(1)},${(Y + j()).toFixed(1)}`;
  return `M ${p(x + r, y)} L ${p(x + w - r, y)} Q ${p(x + w, y)} ${p(x + w, y + r)} ` +
         `L ${p(x + w, y + h - r)} Q ${p(x + w, y + h)} ${p(x + w - r, y + h)} ` +
         `L ${p(x + r, y + h)} Q ${p(x, y + h)} ${p(x, y + h - r)} ` +
         `L ${p(x, y + r)} Q ${p(x, y)} ${p(x + r, y)} Z`;
}

function buildSvg(spec, sized) {
  const rng = makeRng(hashStr((spec.title || 'd') + '-svg'));
  const baseTheme = THEMES[spec.theme] || THEMES.indigo;
  const W = Math.max(...sized.map(n => n.x + n.w)) + 80;
  const H = Math.max(...sized.map(n => n.y + n.h)) + 80;

  const usedThemes = new Set([spec.theme || 'indigo']);
  sized.forEach(n => usedThemes.add(THEMES[n.color] ? n.color : (spec.theme || 'indigo')));

  const defs = [...usedThemes].map(key => {
    const t = THEMES[key] || baseTheme;
    return `<linearGradient id="g-${key}" x1="0" y1="0" x2="1" y2="1">` +
           `<stop offset="0%" stop-color="${t.g1}"/><stop offset="100%" stop-color="${t.g2}"/></linearGradient>`;
  }).join('\n    ');

  const markers = [...usedThemes].map(key => {
    const t = THEMES[key] || baseTheme;
    return `<marker id="ah-${key}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">` +
           `<path d="M0,0 L10,5 L0,10 L3,5 Z" fill="${t.stroke}"/></marker>`;
  }).join('\n    ');

  const parts = [];

  // edges first (under nodes)
  (spec.edges || []).forEach(e => {
    const a = sized.find(n => n.id === e.from), b = sized.find(n => n.id === e.to);
    if (!a || !b) return;
    const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
    const bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const p1 = borderPoint(a, bc.x, bc.y);
    const p2 = borderPoint(b, ac.x, ac.y);
    const mx = (p1.x + p2.x) / 2 + (rng() - 0.5) * 12;
    const my = (p1.y + p2.y) / 2 + (rng() - 0.5) * 12;
    const tk = THEMES[spec.theme] ? spec.theme : 'indigo';
    parts.push(`<path d="M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}" ` +
      `fill="none" stroke="${baseTheme.stroke}" stroke-width="2" stroke-linecap="round" marker-end="url(#ah-${tk})"/>`);
    if (e.label) {
      const lx = (p1.x + p2.x) / 2, ly = (p1.y + p2.y) / 2;
      parts.push(`<rect x="${(lx - e.label.length * 4.2 - 4).toFixed(1)}" y="${(ly - 24).toFixed(1)}" ` +
        `width="${(e.label.length * 8.4 + 8).toFixed(1)}" height="20" rx="5" fill="#ffffff" opacity="0.9"/>`);
      parts.push(`<text x="${lx.toFixed(1)}" y="${(ly - 9).toFixed(1)}" font-family='${FONT_STACK}' ` +
        `font-size="15" fill="${baseTheme.text}" text-anchor="middle">${esc(e.label)}</text>`);
    }
  });

  // nodes
  sized.forEach(n => {
    const t = THEMES[n.color] || baseTheme;
    const key = THEMES[n.color] ? n.color : (spec.theme || 'indigo');
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
    if (n.shape === 'ellipse') {
      parts.push(`<ellipse cx="${cx}" cy="${cy}" rx="${(n.w / 2).toFixed(1)}" ry="${(n.h / 2).toFixed(1)}" ` +
        `fill="url(#g-${key})" stroke="${t.stroke}" stroke-width="2.5"/>`);
    } else if (n.shape === 'diamond') {
      const pts = `${cx},${n.y} ${n.x + n.w},${cy} ${cx},${n.y + n.h} ${n.x},${cy}`;
      parts.push(`<polygon points="${pts}" fill="url(#g-${key})" stroke="${t.stroke}" stroke-width="2.5" stroke-linejoin="round"/>`);
    } else {
      parts.push(`<path d="${roughRectPath(n.x, n.y, n.w, n.h, 14, rng)}" fill="url(#g-${key})" stroke="${t.stroke}" stroke-width="2.5"/>`);
    }
    n.lines.forEach((line, i) => {
      const ly = cy - (n.lines.length - 1) * LINE_H / 2 + i * LINE_H + 7;
      parts.push(`<text x="${cx.toFixed(1)}" y="${ly.toFixed(1)}" font-family='${FONT_STACK}' ` +
        `font-size="20" font-weight="500" fill="${t.text}" text-anchor="middle">${esc(line)}</text>`);
    });
  });

  const title = spec.title
    ? `<text x="40" y="52" font-family='${FONT_STACK}' font-size="30" font-weight="700" fill="${baseTheme.text}">${esc(spec.title)}</text>`
    : '';
  const titleH = spec.title ? 30 : 0;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H + titleH}" viewBox="0 0 ${W} ${H + titleH}">
  <defs>
    ${defs}
    ${markers}
  </defs>
  <rect width="${W}" height="${H + titleH}" fill="#ffffff"/>
  ${title}
  <g transform="translate(0, ${titleH})">
    ${parts.join('\n    ')}
  </g>
</svg>
`;
}
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ── Main ────────────────────────────────────────────────────────────────────────
function main() {
  const specPath = process.argv[2];
  if (!specPath) { console.error('Usage: node build.js <spec.json> [outBasename]'); process.exit(1); }
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  if (!Array.isArray(spec.nodes) || spec.nodes.length === 0) {
    console.error('Spec must have a non-empty "nodes" array.'); process.exit(1);
  }

  const slug = (process.argv[3] || spec.title || 'diagram')
    .toString().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'diagram';

  const sized = layout(spec.nodes, spec.layout || 'flow');
  normalize(sized, 80);

  const exc = buildExcalidraw(spec, sized);
  const svg = buildSvg(spec, sized);

  // Write to the project's root output/ folder (gitignored), not this skill dir.
  // __dirname = .claude/skills/excalidraw-diagram-maker/scripts → up 4 to repo root.
  const outDir = path.resolve(__dirname, '..', '..', '..', '..', 'output', 'diagrams');
  fs.mkdirSync(outDir, { recursive: true });
  const excPath = path.join(outDir, `${slug}.excalidraw`);
  const svgPath = path.join(outDir, `${slug}.svg`);
  fs.writeFileSync(excPath, JSON.stringify(exc, null, 2));
  fs.writeFileSync(svgPath, svg);

  console.log('Diagram built:');
  console.log('  nodes :', spec.nodes.length, ' edges:', (spec.edges || []).length, ' layout:', spec.layout || 'flow', ' theme:', spec.theme || 'indigo');
  console.log('  .excalidraw →', excPath);
  console.log('  .svg        →', svgPath);
}

main();
