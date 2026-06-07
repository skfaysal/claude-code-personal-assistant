#!/usr/bin/env node
/**
 * Carousel Slide Quality Evaluator
 * Scores each slide on four dimensions and prints a formatted report.
 * Usage: node .claude/skills/carousel-maker/scripts/evaluate.js [slides-dir]
 */

const fs   = require('fs');
const path = require('path');

// Generated slides live in the project's root output/ folder (gitignored), not in
// this skill dir. Default there; an explicit dir arg still overrides.
const VIEWER_DIR = path.resolve(__dirname, '..');           // where index.html lives
const REPO_ROOT  = path.resolve(__dirname, '..', '..', '..', '..');
const SLIDES_DIR = process.argv[2] || path.join(REPO_ROOT, 'output', 'carousel');
const PASS_THRESHOLD = 70;

// ── ANSI colours ─────────────────────────────────────────────────────────────
const C = {
  reset:  '\x1b[0m',
  bold:   '\x1b[1m',
  red:    '\x1b[31m',
  green:  '\x1b[32m',
  yellow: '\x1b[33m',
  cyan:   '\x1b[36m',
  dim:    '\x1b[2m',
};

function bar(score, width = 10) {
  const filled = Math.round((score / 100) * width);
  const colour = score >= 80 ? C.green : score >= 60 ? C.yellow : C.red;
  return colour + '█'.repeat(filled) + C.dim + '░'.repeat(width - filled) + C.reset;
}

// ── Frontmatter parser ────────────────────────────────────────────────────────
function parseFrontmatter(raw) {
  const m = raw.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/);
  if (!m) return { meta: {}, body: raw };
  const meta = {};
  m[1].split('\n').forEach(line => {
    const idx = line.indexOf(':');
    if (idx > 0) meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  });
  return { meta, body: m[2] };
}

// ── Asset integrity ───────────────────────────────────────────────────────────
// Embedded figures must actually resolve and render. A missing path, or an SVG
// with malformed XML (e.g. backslash-escaped attribute quotes), shows as a broken
// image in the viewer. This catches both before the deck is reported as done.
function checkSlideAssets(file, body) {
  const problems = [];
  const imgRe = /!\[[^\]]*\]\(([^)\s]+)/g;
  let m;
  while ((m = imgRe.exec(body))) {
    const ref = m[1];
    if (/^(https?:)?\/\//.test(ref) || ref.startsWith('data:')) continue; // remote/inline — not our file to verify
    // Image src resolves relative to index.html (the viewer dir = this skill dir),
    // not the slides dir — that's how the browser resolves it at runtime.
    const abs = path.resolve(VIEWER_DIR, ref);
    if (!fs.existsSync(abs)) { problems.push(`${file}: image not found → ${ref}`); continue; }
    if (abs.toLowerCase().endsWith('.svg')) {
      const svg = fs.readFileSync(abs, 'utf8');
      if (/\\["']/.test(svg)) problems.push(`${file}: SVG has escaped quotes, won't render → ${ref}`);
      else if (!/<svg[\s>]/.test(svg) || !svg.includes('</svg>')) problems.push(`${file}: malformed SVG → ${ref}`);
    }
  }
  return problems;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function wordCount(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function headings(text) {
  return (text.match(/^#{1,3}\s.+/gm) || []);
}

function bulletItems(text) {
  return (text.match(/^[-*]\s.+/gm) || []);
}

function orderedItems(text) {
  return (text.match(/^\d+\.\s.+/gm) || []);
}

function hasCodeBlock(text) {
  return /```[\s\S]*?```/.test(text);
}

function hasMermaid(text) {
  return /```mermaid/.test(text);
}

function hasTable(text) {
  return /\|.+\|/.test(text);
}

function hasImage(text) {
  return /!\[.*?\]\(.*?\)/.test(text);
}

function hasVisual(text) {
  return hasCodeBlock(text) || hasMermaid(text) || hasTable(text) || hasImage(text);
}

function avgWordLength(text) {
  const words = text.replace(/[^a-zA-Z\s]/g, '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;
  return words.reduce((s, w) => s + w.length, 0) / words.length;
}

function passiveRatio(text) {
  const words = wordCount(text);
  if (words === 0) return 0;
  const passiveMatches = (text.match(/\b(is|are|was|were|be|been|being)\b/gi) || []).length;
  return passiveMatches / words;
}

function containsVerb(text) {
  return /\b(is|are|was|were|can|will|should|does|do|make|makes|enables|allows|removes|replaces|improves|reduces|increases|drives|powers|builds|uses|runs|handles|scales|cuts|boosts)\b/i.test(text);
}

function hasBrokenMarkdown(text) {
  const openBackticks = (text.match(/```/g) || []).length;
  if (openBackticks % 2 !== 0) return true;
  const openLinks = (text.match(/\[/g) || []).length;
  const closeLinks = (text.match(/\]/g) || []).length;
  if (openLinks !== closeLinks) return true;
  return false;
}

// ── Scoring dimensions ────────────────────────────────────────────────────────

function scoreCompleteness(meta, body) {
  let score = 0;
  const h = headings(body);
  const bullets = [...bulletItems(body), ...orderedItems(body)];
  const wc = wordCount(body);
  const layout = meta.layout || 'content';

  if (h.length > 0) score += 20;
  if (hasVisual(body) || bullets.length > 0 || wc > 20) score += 25;
  if (wc >= 15 && wc <= 200) score += 25;
  if (bullets.every(b => wordCount(b) <= 30)) score += 15;

  if (layout === 'cover') {
    if (wc <= 80) score += 15;
  } else {
    if (bullets.length >= 2 || wc >= 30) score += 15;
  }

  return Math.min(score, 100);
}

function scoreFormat(meta, body) {
  let score = 0;
  const VALID_LAYOUTS = new Set(['cover', 'content', 'cta']);

  if (Object.keys(meta).length > 0) score += 30;
  if (VALID_LAYOUTS.has(meta.layout)) score += 25;

  const h1 = (body.match(/^#\s.+/gm) || []).length;
  const h2 = (body.match(/^##\s.+/gm) || []).length;
  if (h1 + h2 === 1) score += 20;

  if (!hasBrokenMarkdown(body)) score += 15;

  const codeBlocks = body.match(/```(\w+)/g) || [];
  if (codeBlocks.length > 0) {
    const tagged = codeBlocks.filter(b => b.replace('```', '').trim().length > 0).length;
    if (tagged === codeBlocks.length) score += 10;
  } else {
    score += 10; // no code blocks — no deduction
  }

  return Math.min(score, 100);
}

function scoreDesign(meta, body, slideIndex, totalSlides) {
  let score = 0;
  const layout = meta.layout || 'content';
  const bullets = [...bulletItems(body), ...orderedItems(body)];
  const h = headings(body);
  const wc = wordCount(body);

  if (layout === 'cover') {
    if (slideIndex === 0) score += 20;
  } else if (layout === 'cta') {
    if (slideIndex === totalSlides - 1) score += 20;
  }

  if (layout === 'content' && bullets.length <= 5) score += 25;
  else if (layout !== 'content') score += 25;

  const primaryHeading = h.find(h => h.startsWith('# ') || h.startsWith('## '));
  if (primaryHeading) {
    const headingWords = wordCount(primaryHeading.replace(/^#+\s/, ''));
    if (headingWords <= 10) score += 20;
  }

  if (hasVisual(body) || bullets.length > 0) score += 15;

  const paragraphs = body.split(/\n{2,}/).filter(p => !p.startsWith('#') && !p.startsWith('-') && !p.startsWith('*') && !p.startsWith('|') && !p.startsWith('```') && p.trim().length > 0);
  const wallOfText = paragraphs.some(p => wordCount(p) > 150);
  if (!wallOfText) score += 20;

  return Math.min(score, 100);
}

function scoreReadability(meta, body) {
  let score = 0;
  const bullets = bulletItems(body);
  const primaryHeadings = (body.match(/^##?\s(.+)/m) || []);
  const headingText = primaryHeadings[1] || '';

  if (containsVerb(headingText)) score += 20;

  if (bullets.length >= 2) {
    const firstWords = bullets.map(b => b.replace(/^[-*]\s+/, '').split(/\s+/)[0].toLowerCase());
    const startsWithBad = firstWords.filter(w => w === 'the' || w === 'a' || w === 'an').length;
    if (startsWithBad === 0) score += 15;

    const wordCounts = bullets.map(b => wordCount(b.replace(/^[-*]\s+/, '')));
    const avgBulletWC = wordCounts.reduce((a, b) => a + b, 0) / wordCounts.length;
    if (avgBulletWC >= 8 && avgBulletWC <= 20) score += 20;

    // Parallel structure heuristic: most bullets start with same POS (verb or noun)
    const capitalised = firstWords.filter(w => /^[A-Z]/.test(bullets[firstWords.indexOf(w)]?.replace(/^[-*]\s+/, '') || '')).length;
    if (capitalised / bullets.length >= 0.6) score += 20;
  } else {
    score += 35; // no bullets — skip bullet-specific checks
  }

  if (avgWordLength(body) < 7) score += 15;
  if (passiveRatio(body) < 0.06) score += 10;

  return Math.min(score, 100);
}

// ── Main ──────────────────────────────────────────────────────────────────────

function evaluate() {
  if (!fs.existsSync(SLIDES_DIR)) {
    console.error(`${C.red}Error: slides directory not found at ${SLIDES_DIR}${C.reset}`);
    console.error('Run this from the project root or pass the path as an argument.');
    process.exit(1);
  }

  const files = fs.readdirSync(SLIDES_DIR)
    .filter(f => f.endsWith('.md'))
    .sort();

  if (files.length === 0) {
    console.error(`${C.red}No .md files found in ${SLIDES_DIR}${C.reset}`);
    process.exit(1);
  }

  console.log(`\n${C.bold}${C.cyan}Carousel Quality Report${C.reset}   ${C.dim}${SLIDES_DIR}${C.reset}`);
  console.log('─'.repeat(78));
  console.log(
    C.bold +
    ' #  File          Completeness  Format       Design       Readability  Overall' +
    C.reset
  );
  console.log('─'.repeat(78));

  const results = [];
  const assetProblems = [];

  files.forEach((file, idx) => {
    const raw  = fs.readFileSync(path.join(SLIDES_DIR, file), 'utf8');
    const { meta, body } = parseFrontmatter(raw);

    assetProblems.push(...checkSlideAssets(file, body));

    const c = scoreCompleteness(meta, body);
    const f = scoreFormat(meta, body);
    const d = scoreDesign(meta, body, idx, files.length);
    const r = scoreReadability(meta, body);
    const overall = Math.round((c + f + d + r) / 4);

    results.push({ file, c, f, d, r, overall });

    const num = String(idx + 1).padStart(2);
    const name = file.padEnd(13);
    const colour = overall >= PASS_THRESHOLD ? C.green : C.red;
    console.log(
      ` ${num}  ${name} ` +
      `${bar(c,8)} ${String(c).padStart(3)}   ` +
      `${bar(f,8)} ${String(f).padStart(3)}   ` +
      `${bar(d,8)} ${String(d).padStart(3)}   ` +
      `${bar(r,8)} ${String(r).padStart(3)}   ` +
      `${colour}${C.bold}${String(overall).padStart(3)}${C.reset}`
    );
  });

  console.log('─'.repeat(78));

  const avgOverall = Math.round(results.reduce((s, r) => s + r.overall, 0) / results.length);
  const scoresPass = results.every(r => r.c >= PASS_THRESHOLD && r.f >= PASS_THRESHOLD && r.d >= PASS_THRESHOLD && r.r >= PASS_THRESHOLD);
  const allPass    = scoresPass && assetProblems.length === 0;
  const failCount  = results.filter(r => Math.min(r.c, r.f, r.d, r.r) < PASS_THRESHOLD).length;

  if (assetProblems.length > 0) {
    console.log(`\n${C.bold}${C.red}Broken figure references (would show as broken images):${C.reset}`);
    assetProblems.forEach(p => console.log(`  ${C.red}✗${C.reset} ${p}`));
  }

  const statusColour = allPass ? C.green : C.red;
  const statusIcon   = allPass ? '✓' : '✗';
  console.log(
    `\n ${statusColour}${C.bold}${statusIcon} Overall deck score: ${avgOverall}/100${C.reset}` +
    (allPass ? `  ${C.green}All slides pass (≥${PASS_THRESHOLD})${C.reset}`
             : `  ${C.red}${[failCount ? `${failCount} slide(s) below ${PASS_THRESHOLD}` : null, assetProblems.length ? `${assetProblems.length} broken figure(s)` : null].filter(Boolean).join(', ')} — needs revision${C.reset}`)
  );

  if (!allPass) {
    console.log(`\n${C.bold}Slides needing attention:${C.reset}`);
    results.forEach(r => {
      const dims = [
        r.c < PASS_THRESHOLD ? `completeness:${r.c}` : null,
        r.f < PASS_THRESHOLD ? `format:${r.f}` : null,
        r.d < PASS_THRESHOLD ? `design:${r.d}` : null,
        r.r < PASS_THRESHOLD ? `readability:${r.r}` : null,
      ].filter(Boolean);
      if (dims.length > 0) {
        console.log(`  ${C.yellow}${r.file}${C.reset}  →  ${dims.join('  ')}`);
      }
    });
  }

  console.log('');
  process.exit(allPass ? 0 : 1);
}

evaluate();
