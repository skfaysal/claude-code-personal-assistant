#!/usr/bin/env node
/**
 * LinkedIn Post Quality Validator
 * --------------------------------------------------------------------------
 * Scores a drafted post on four axes and HARD-FAILS posts that sound like a
 * press release or an AI. The whole point of this skill is "human + concise",
 * so this validator is opinionated about it.
 *
 * Usage: node validate.js <post.md>
 * Exit 0 = all axes ≥ 70 and no banned phrases. Exit 1 = revise.
 */
const fs = require('fs');

const C = { reset: '\x1b[0m', bold: '\x1b[1m', red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m', cyan: '\x1b[36m', dim: '\x1b[2m' };
const PASS = 70;

const file = process.argv[2];
if (!file) { console.error('Usage: node validate.js <post.md>'); process.exit(1); }
const raw = fs.readFileSync(file, 'utf8');

// strip optional frontmatter
const fm = raw.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/);
const body = (fm ? fm[2] : raw).trim();

// ── Signals ─────────────────────────────────────────────────────────────────
const lines    = body.split('\n');
const nonEmpty  = lines.filter(l => l.trim().length > 0);
const words     = body.replace(/[#@]/g, '').split(/\s+/).filter(Boolean);
const sentences = body.split(/[.!?]+\s/).filter(s => s.trim().length > 0);
const chars     = body.length;
const hashtags  = (body.match(/#\w+/g) || []);
const emojis    = (body.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) || []);
const firstLine = (nonEmpty[0] || '').trim();

// AI / corporate tells — the stuff that makes a post sound generated.
const BANNED = [
  'delve', 'leverage', 'seamless', 'seamlessly', 'unlock the power', 'unlock the potential',
  'game-changer', 'game changer', 'revolutionize', 'revolutionary', 'in today\'s fast-paced',
  'in todays fast-paced', 'in the ever-evolving', 'ever-evolving', 'navigate the landscape',
  'tapestry', 'testament to', 'elevate your', 'cutting-edge', 'synergy', 'paradigm shift',
  'it\'s not just', 'its not just', 'world of', 'dive deep', 'deep dive', 'unleash',
  'supercharge', 'harness the power', 'at the end of the day', 'needle-moving', 'best-in-class',
  'thought leader', 'circle back', 'low-hanging fruit', 'move the needle', 'i am thrilled to',
  'i\'m thrilled to', 'i am excited to announce', 'without further ado', 'furthermore', 'moreover',
];
const foundBanned = BANNED.filter(p => body.toLowerCase().includes(p));

const longParas = body.split(/\n{2,}/).map(p => p.replace(/\s+/g, ' ').trim()).filter(p => p.split(/\s+/).length > 50);
const avgSentenceLen = sentences.length ? words.length / sentences.length : 0;
const hasQuestion = /\?/.test(body);
const ctaRe = /\b(comment|share|repost|follow|tell me|what.s your|let me know|thoughts\?|agree\?|drop a|dm me|save this|try it|curious)\b/i;
const hasCta = ctaRe.test(body);

// ── Scoring ───────────────────────────────────────────────────────────────────
function scoreHook() {
  let s = 0;
  if (firstLine.length > 0) s += 20;
  if (firstLine.length <= 120) s += 25; else if (firstLine.length <= 160) s += 12;
  // a strong hook is a short, standalone first line (LinkedIn truncates ~210 chars)
  if (nonEmpty[1] === undefined || lines.indexOf(firstLine) < lines.length && (lines[lines.indexOf(firstLine) + 1] || '').trim() === '') s += 15;
  if (/[?:]$/.test(firstLine) || /^\d/.test(firstLine) || /\b(stop|most|nobody|here.s|i |you |why|how|the truth)\b/i.test(firstLine)) s += 25;
  if (!/^(in (today|this)|as we all know|it is (well )?known)/i.test(firstLine)) s += 15;
  return Math.min(s, 100);
}
function scoreTone() {
  let s = 100;
  s -= foundBanned.length * 25;                       // each AI/corporate phrase hurts a lot
  if (avgSentenceLen > 22) s -= 20;                    // run-on sentences read robotic
  if (avgSentenceLen > 0 && avgSentenceLen < 6) s -= 5;
  const longWords = words.filter(w => w.replace(/[^a-z]/gi, '').length >= 13).length;
  if (longWords / Math.max(words.length, 1) > 0.06) s -= 15; // jargon density
  if (!/\b(i|i'm|i've|my|me|you|your|we)\b/i.test(body)) s -= 15; // no personal voice
  if (emojis.length > 8) s -= 10;                      // emoji confetti
  return Math.max(0, Math.min(s, 100));
}
function scoreFormat() {
  let s = 0;
  if (chars >= 250 && chars <= 1600) s += 30; else if (chars < 2200) s += 12;
  if (longParas.length === 0) s += 30;                 // no walls of text
  const shortLineRatio = nonEmpty.filter(l => l.trim().length <= 90).length / Math.max(nonEmpty.length, 1);
  if (shortLineRatio >= 0.6) s += 20;                  // scannable line breaks
  if (lines.filter(l => l.trim() === '').length >= 2) s += 20; // whitespace between beats
  return Math.min(s, 100);
}
function scoreEngagement() {
  let s = 0;
  if (hasCta) s += 30;
  if (hasQuestion) s += 20;
  if (hashtags.length >= 3 && hashtags.length <= 6) s += 30;
  else if (hashtags.length >= 1) s += 12;
  if (hashtags.length <= 6) s += 20;                   // not hashtag spam
  return Math.min(s, 100);
}

const scores = { Hook: scoreHook(), Tone: scoreTone(), Format: scoreFormat(), Engagement: scoreEngagement() };

// ── Report ──────────────────────────────────────────────────────────────────────
function bar(n, w = 12) {
  const f = Math.round(n / 100 * w);
  const col = n >= 80 ? C.green : n >= PASS ? C.yellow : C.red;
  return col + '█'.repeat(f) + C.dim + '░'.repeat(w - f) + C.reset;
}
console.log(`\n${C.bold}${C.cyan}LinkedIn Post Validation${C.reset}  ${C.dim}${file}${C.reset}`);
console.log('─'.repeat(56));
for (const [k, v] of Object.entries(scores)) {
  console.log(`  ${k.padEnd(11)} ${bar(v)} ${String(v).padStart(3)}`);
}
console.log('─'.repeat(56));
console.log(`  ${C.dim}length ${chars} chars · ${words.length} words · ${hashtags.length} hashtags · ${sentences.length} sentences (avg ${avgSentenceLen.toFixed(1)} words)${C.reset}`);

if (foundBanned.length) {
  console.log(`\n  ${C.red}Banned AI/corporate phrases — rewrite these:${C.reset}`);
  foundBanned.forEach(p => console.log(`    ${C.yellow}• "${p}"${C.reset}`));
}
const overall = Math.round(Object.values(scores).reduce((a, b) => a + b, 0) / 4);
const allPass = Object.values(scores).every(v => v >= PASS) && foundBanned.length === 0;

console.log('');
if (allPass) console.log(`${C.green}${C.bold}✓ Overall ${overall}/100 — sounds human and ready to post.${C.reset}\n`);
else {
  const low = Object.entries(scores).filter(([, v]) => v < PASS).map(([k]) => k);
  console.log(`${C.red}${C.bold}✗ Overall ${overall}/100 — revise.${C.reset}` +
    (low.length ? ` ${C.red}Below ${PASS}: ${low.join(', ')}${C.reset}` : '') +
    (foundBanned.length ? ` ${C.red}+ banned phrases${C.reset}` : '') + '\n');
}
process.exit(allPass ? 0 : 1);
