---
name: linkedin-post-writer
description: Write a human-sounding LinkedIn post or carousel brief from a folder of raw material (notes, a draft, research, code, screenshots, a paper) or just a topic — concise, specific, no corporate buzzwords, with tone validation that hard-fails AI-sounding copy. Use when the user wants to write or draft a LinkedIn post, summarize something for LinkedIn, or make a LinkedIn carousel (curates here, then hands off to carousel-maker).
---

# LinkedIn Post Writer Skill

Point this skill at a **folder of raw material** (notes, a draft, research, code,
screenshots, a paper) and it curates a **LinkedIn post that sounds like a human
wrote it** — concise, specific, no corporate fog. It can output a plain **text
post**, or a **carousel brief** that it hands to the `carousel-maker` skill, and
it can commission diagrams from the `excalidraw-diagram-maker` skill to embed.

Works **standalone** (just give it a topic or a folder) and as an **upstream
content engine** for the other two skills.

## Skill Package Layout

```
.claude/skills/linkedin-post-writer/
├── SKILL.md                  ← this file
├── scripts/
│   └── validate.js           ← hard-fails AI/corporate tone; scores 4 axes
└── templates/
    ├── post.md               ← text-post skeleton
    └── carousel-brief.md     ← handoff format for carousel-maker

<project-root>/output/posts/   ← post.md, carousel-brief.md (+ drafts) land here (gitignored)
```

Generated posts are written to the project's root `output/posts/` folder, not inside
this skill dir — they're disposable artifacts and that folder is gitignored.

## Trigger

Invoke when the user asks to:
- "write a LinkedIn post about / from…"
- "turn these notes / this folder / this article into a LinkedIn post"
- "make a LinkedIn carousel about…" (→ curate here, hand off to carousel-maker)
- "draft a post and a diagram for…" (→ also calls excalidraw-diagram-maker)
- "summarize this for LinkedIn"

---

## Process — Step by Step

### Step 1 · Gather & analyze the source

If given a folder, read what's there:
```bash
ls -la <folder>            # see what you're working with
```
Read the text/markdown/code files. For images/PDFs, read them directly. Then pull out:
- **The one idea** worth a stranger's attention (the post is about ONE thing).
- **A concrete hook** — a number, a failure, a contrarian take, a before/after.
- **2–4 supporting beats** — specifics, not generalities.
- **The takeaway** — what the reader should do or believe after.
- **Audience & voice** — technical vs. general; default to first-person and plain.

If the folder has nothing usable, ask the user for the angle rather than inventing
filler.

### Step 2 · Decide the format

| User wants… | Output | Path |
|-------------|--------|------|
| A normal post | text post | Step 3 → `output/posts/post.md` |
| Slides / a carousel | curated deck | Step 4 → hand to `carousel-maker` |
| A post with a visual | post + diagram | Step 3 + `excalidraw-diagram-maker` |

When unsure, write the text post (it's the default) and offer the carousel.

### Step 3 · Write the text post

Fill `templates/post.md` and save to `<project-root>/output/posts/post.md`. Write it like a person
talking, not a brand announcing:

- **Hook on line 1**, standalone, under ~120 chars. LinkedIn truncates around 210.
- **Short lines. White space.** One thought per line. Break, don't comma-splice.
- **Specifics beat adjectives.** "Dropped from 20 chunks to 4" > "optimized retrieval".
- **First person.** "I broke prod" lands; "organizations often encounter" doesn't.
- **One real CTA** at the end — a genuine question, not "like & follow".
- **3–5 hashtags**, lowercase-topic, at the very bottom.
- **Length:** ~250–1300 characters. Shorter is usually stronger.

### Step 4 · (Carousel path) Curate and hand off to carousel-maker

If slides are wanted, fill `templates/carousel-brief.md` (saving to
`output/posts/carousel-brief.md`) with the deck outline
(core message, cover hook, per-slide ideas, CTA), then **invoke the
`carousel-maker` skill** with that brief. carousel-maker owns slide files,
formatting, the `SLIDE_FILES` array, and the slide quality score — do not
reimplement it here. Also write a short companion caption to `output/posts/post.md` to
accompany the carousel.

### Step 5 · (Optional) Commission a diagram

If a concept needs a visual, **invoke the `excalidraw-diagram-maker` skill**: give
it the topic/spec, let it produce `output/diagrams/<slug>.svg` + `.excalidraw`, then
embed the SVG — in a carousel slide as `![diagram](../../../output/diagrams/<slug>.svg)`
(path is relative to the carousel viewer), or reference its path alongside the post
for the user to attach as the image.

### Step 6 · Validate (mandatory)

```bash
node .claude/skills/linkedin-post-writer/scripts/validate.js \
     output/posts/post.md
```
Scores **Hook · Tone · Format · Engagement** (0–100 each) and **hard-fails any
banned AI/corporate phrase** (delve, leverage, synergy, "in today's fast-paced
world", "game-changer", …). **Do not report done until it exits 0** (all axes ≥ 70,
zero banned phrases). Rewrite and re-run if it fails — usually the fix is: cut
adjectives, shorten sentences, add a number, break long paragraphs.

### Step 7 · Report to user

Show the final post text inline, the validation summary, and the absolute path to
`output/posts/post.md` (plus any diagram/carousel paths). If a carousel was built, also
give the carousel-maker viewer path.

---

## The Human-Voice Rules (what validate.js enforces)

1. **No buzzwords.** If you wrote "leverage", you meant "use". If you wrote
   "seamless", delete it. The validator bans ~40 of these outright.
2. **Short sentences.** Average under ~22 words. Long sentences read like a robot.
3. **Show a person.** Use "I/you/we". A post with no human pronoun fails tone.
4. **One idea.** A post that covers three things convinces of none.
5. **Scannable.** Line breaks and white space, never a wall of text.
6. **Earn the click, then deliver.** Don't bait. The hook's promise must be paid off.
7. **Numbers and nouns over adjectives.** "3× fewer hallucinations" > "dramatically better".

---

## Composition — how the three skills fit together

```
   linkedin-post-writer            (curates the story, owns the voice)
        │
        ├── carousel-maker         (renders the deck + PDF, owns slide scoring)
        │       ▲
        └── excalidraw-diagram-maker
                (produces .svg + .excalidraw assets both skills embed)
```

- **linkedin-post-writer → carousel-maker:** pass a curated brief; carousel-maker
  writes/score slides.
- **linkedin-post-writer / carousel-maker → excalidraw-diagram-maker:** request a
  diagram; embed the returned `.svg`.
- Each skill keeps a single responsibility. Don't duplicate another skill's job —
  call it.

## Common Mistakes to Avoid

- **Do not** publish without running `validate.js` to exit 0.
- **Do not** write in brand/press-release voice. First person, plain words.
- **Do not** stuff 8+ hashtags — 3–5, at the end only.
- **Do not** bury the hook on line 3. Line 1 or it doesn't exist.
- **Do not** reimplement slides or diagrams here — hand off to the owning skill.
- **Do not** invent facts to fill a thin folder — ask the user for the angle.
