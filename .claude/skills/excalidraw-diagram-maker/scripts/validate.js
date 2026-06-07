#!/usr/bin/env node
/**
 * Excalidraw output validator.
 * Confirms BOTH exports exist and are well-formed, and that the diagram
 * follows the hand-drawn theme contract (Excalifont, gradients, colors).
 *
 * Usage: node validate.js <basename>      (looks in <repo-root>/output/diagrams/<basename>.{excalidraw,svg})
 *    or: node validate.js <a.excalidraw> <b.svg>
 */
const fs   = require('fs');
const path = require('path');
const cp   = require('child_process');

// Real XML well-formedness check. The old "<svg ...></svg>" substring test let a
// broken SVG (backslash-escaped attribute quotes) pass while never rendering as
// <img>. We catch that exact bug class explicitly, then parse with xmllint when
// available for full well-formedness.
function svgWellFormed(svgText, filePath) {
  if (/\\["']/.test(svgText)) {
    return 'backslash-escaped quotes in markup — invalid XML, will not render as <img>';
  }
  try {
    cp.execSync(`xmllint --noout ${JSON.stringify(filePath)}`, { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch (e) {
    if (e.code === 'ENOENT' || /not found|ENOENT/.test(String(e.message))) return null; // xmllint absent — escaped-quote guard above still ran
    const msg = (e.stderr ? e.stderr.toString() : e.message).split('\n')[0];
    return `XML parse error: ${msg}`;
  }
  return null;
}

const C = { reset: '\x1b[0m', green: '\x1b[32m', red: '\x1b[31m', yellow: '\x1b[33m', bold: '\x1b[1m' };
const ok   = m => console.log(`  ${C.green}✓${C.reset} ${m}`);
const warn = m => console.log(`  ${C.yellow}⚠${C.reset} ${m}`);
const bad  = m => console.log(`  ${C.red}✗${C.reset} ${m}`);

let excPath, svgPath;
const a = process.argv[2], b = process.argv[3];
if (a && b) { excPath = a; svgPath = b; }
else {
  const base = a || 'diagram';
  const dir = path.resolve(__dirname, '..', '..', '..', '..', 'output', 'diagrams');
  excPath = path.join(dir, `${base}.excalidraw`);
  svgPath = path.join(dir, `${base}.svg`);
}

let failures = 0;
console.log(`\n${C.bold}Excalidraw diagram validation${C.reset}`);

// 1. Both files exist
if (fs.existsSync(excPath)) ok(`.excalidraw present  (${excPath})`);
else { bad(`.excalidraw missing (${excPath})`); failures++; }
if (fs.existsSync(svgPath)) ok(`.svg present         (${svgPath})`);
else { bad(`.svg missing (${svgPath})`); failures++; }

// 2. .excalidraw is valid + uses hand-drawn font + themed colors
if (fs.existsSync(excPath)) {
  try {
    const doc = JSON.parse(fs.readFileSync(excPath, 'utf8'));
    if (doc.type === 'excalidraw' && Array.isArray(doc.elements)) ok(`valid excalidraw schema (${doc.elements.length} elements)`);
    else { bad('excalidraw schema invalid (need type + elements[])'); failures++; }

    const texts = doc.elements.filter(e => e.type === 'text');
    if (texts.length && texts.every(t => t.fontFamily === 1)) ok('all text uses hand-drawn font (fontFamily 1)');
    else if (texts.length) { warn('some text is not the hand-drawn font (fontFamily ≠ 1)'); }

    const shapes = doc.elements.filter(e => ['rectangle', 'ellipse', 'diamond'].includes(e.type));
    if (shapes.length && shapes.every(s => s.roughness >= 1)) ok('shapes use hand-drawn roughness');
    else if (shapes.length) warn('some shapes have roughness 0 (machine-clean look)');

    const colored = shapes.filter(s => s.backgroundColor && s.backgroundColor !== 'transparent');
    if (colored.length >= Math.max(1, Math.floor(shapes.length * 0.8))) ok('shapes carry themed fill colors');
    else { warn('many shapes have no fill color — diagram may look flat'); }

    if (doc.elements.some(e => e.type === 'arrow')) ok('contains connecting arrows');
    else warn('no arrows found — is this a flow/relationship diagram?');
  } catch (e) { bad('.excalidraw is not valid JSON: ' + e.message); failures++; }
}

// 3. .svg is valid + has gradients (the "gradient theme" requirement)
if (fs.existsSync(svgPath)) {
  const svg = fs.readFileSync(svgPath, 'utf8');
  if (/^<svg[\s>]/.test(svg.trim()) && svg.includes('</svg>')) ok('well-formed <svg> root');
  else { bad('svg root tag missing/malformed'); failures++; }
  const xmlErr = svgWellFormed(svg, svgPath);
  if (xmlErr) { bad(`SVG is not valid XML — ${xmlErr}`); failures++; }
  else ok('SVG parses as valid XML (renders as <img>)');
  if (svg.includes('linearGradient')) ok('uses gradient fills');
  else { bad('no gradients in SVG — gradient theme requirement unmet'); failures++; }
  if (/Excalifont|Virgil|cursive/.test(svg)) ok('uses Excalifont/cursive hand-drawn font stack');
  else { warn('SVG font stack is not the hand-drawn family'); }
  if (svg.includes('marker-end') || svg.includes('<marker')) ok('arrowheads rendered');
}

console.log('');
if (failures === 0) { console.log(`${C.green}${C.bold}✓ Both formats valid — ready for other skills to embed.${C.reset}\n`); process.exit(0); }
else { console.log(`${C.red}${C.bold}✗ ${failures} blocking issue(s). Fix and re-run build.js.${C.reset}\n`); process.exit(1); }
