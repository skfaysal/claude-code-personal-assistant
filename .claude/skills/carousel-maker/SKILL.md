---
name: carousel-maker
description: Build polished, ready-to-export carousel decks (slides and PDF) from any content — raw text, notes, code explanations, data findings, articles, or images. Use when the user wants to make slides, build/create a carousel, turn content into a deck, or generate a LinkedIn carousel. Renders slides in-browser, scores them on a quality rubric, and exports a PDF.
---

# Carousel Maker Skill

Transform any content — raw text, research notes, code explanations, data findings, articles, figures, or images — into a polished, ready-to-export carousel.

## Skill Package Layout

The **app code** lives inside this skill directory; the **generated slides** live in
the project's root `output/` folder (gitignored — slides are disposable artifacts):

```
.claude/skills/carousel-maker/
├── SKILL.md            ← this file
├── index.html          ← carousel viewer app
├── app.js              ← slide loader, renderer, PDF exporter
├── styles.css          ← full theme and layout
├── scripts/
│   └── evaluate.js     ← quality scorer
└── templates/
    ├── cover.md
    ├── content.md
    └── cta.md

<project-root>/output/carousel/   ← generated slide files go here (gitignored)
├── 01.md
└── ...
```

Slides are written to `<project-root>/output/carousel/` and rendered by
`.claude/skills/carousel-maker/index.html` (which fetches them via `../../../output/carousel/`).

## Trigger

Invoke this skill when the user asks to:
- "build a carousel from…"
- "make slides for…"
- "create a carousel about…"
- "turn this into slides…"
- "generate a LinkedIn carousel…"
- "convert this [content/article/notes/paper] to carousel"

---

## Input Formats Supported

Accept any combination of:
- Raw text / prose paragraphs
- Markdown or structured notes
- Bullet-point outlines
- Code snippets with explanations
- Mermaid diagram descriptions
- Image paths or URLs (embed with `![alt](path)`)
- Data tables
- Research abstracts or findings

---

## Process — Step by Step

### Step 1 · Analyze the Content

Before writing a single slide, read the full input and identify:
- **Core message** — the one-sentence takeaway a reader should remember
- **Key points** — 3–8 distinct ideas, facts, or arguments
- **Supporting detail** — examples, data, code, or visuals that back up each point
- **Audience** — technical vs. general; choose vocabulary accordingly
- **Narrative arc** — hook → problem/context → insights → takeaway/CTA

### Step 2 · Plan the Slide Deck

Map the narrative arc to slide types:

| Slide # | Type | Purpose |
|---------|------|---------|
| 01 | `cover` | Hook — bold title + 1-line subtitle that makes the reader want to swipe |
| 02–(N-1) | `content` | One key idea per slide — max 5 bullet points or one visual element |
| N | `cta` | Call-to-action — follow, share, comment, or next step |

Rules:
- Minimum 3 slides, maximum 12.
- Every slide carries **exactly one** primary idea.
- If the content has code, give it its own dedicated slide.
- If the content has a diagram or figure, give it its own slide with a caption.
- Never split a complete thought across two slides.

### Step 3 · Write the Slides

Write each slide as a markdown file. Use this file format exactly:

```markdown
---
layout: <cover | content | cta>
accent: <optional hex color, e.g. #fb7185 — only if overriding the default indigo>
---

# Slide Title

...body content...
```

**Layout rules:**

`cover`:
- `h1` = main title (5–8 words, punchy, no jargon)
- `h3` = subtitle or context line (one sentence)
- Optional short paragraph (1–2 sentences) as a hook or stat
- No bullet lists on the cover

`content`:
- `h2` = slide title (the key idea, ≤8 words)
- Body = ONE of:
  - Unordered list: 3–5 items, each 10–20 words (concise, parallel structure)
  - Ordered list: only for steps/sequences
  - A single code block (language-tagged, ≤20 lines)
  - A mermaid diagram block
  - A short paragraph (≤50 words) + supporting image
  - A table (≤6 rows, ≤4 columns)
  - A blockquote for a key quote/stat
- Optional `h3` as a section label above the body
- **Never** mix a long paragraph with a list on the same slide

`cta`:
- `h1` = the ask (e.g. "Found this useful?")
- `h2` = what to do (e.g. "Follow for weekly ML breakdowns")
- Optional short `p` = social proof or next step

### Step 4 · Apply Design Intelligence

When formatting content, apply these design rules:

1. **One idea, one slide.** If you find yourself adding a 6th bullet, split the slide.
2. **Title as the answer.** The slide title should state the conclusion, not just the topic. Not "Transformers" — use "Transformers replaced RNNs because of parallelism".
3. **Progressive disclosure.** Order slides so each one builds on the previous. The reader should feel momentum.
4. **Visual anchoring.** If the source has any data, consider using a mermaid chart or table instead of prose.
5. **Contrast on cover.** The cover title should be ≥10× shorter than the full content. Distill ruthlessly.
6. **Active voice.** Rewrite passive constructions. "Models are trained by gradient descent" → "Gradient descent trains the model".
7. **Numbers pop.** Lead bullets with a number or stat when available: "3× faster inference" beats "significantly faster inference".

### Step 5 · Save Slide Files

Write slide files to the **project's root `output/carousel/` folder** (create it if
absent) — *not* inside this skill dir. Generated slides are disposable artifacts and
the root `output/` folder is gitignored; only the viewer code stays in the skill.

```
output/carousel/01.md
output/carousel/02.md
...
```

- Overwrite any existing files that need replacing.
- **Update `SLIDE_FILES` in `.claude/skills/carousel-maker/app.js`** if the count changes from the current array length. The constant looks like:
  ```js
  const SLIDE_FILES = ['01.md', '02.md', ...];
  ```

### Step 6 · Evaluate Quality

After writing all files, run the evaluation script (it defaults to `output/carousel/`,
or pass the dir explicitly):

```bash
node .claude/skills/carousel-maker/scripts/evaluate.js output/carousel
```

The script scores each slide on four dimensions (0–100) and prints a summary report. Review the output and fix any slides that score below 70 on any dimension.

**Do not report the task as done until all slides score ≥ 70 across all four dimensions.**

### Step 7 · Report to User

After evaluation passes, output a summary in this format:

```
Carousel built: N slides
─────────────────────────────────────
 #  Title                       Score
─────────────────────────────────────
 1  [cover title]               ██████ 94
 2  [slide 2 title]             █████░ 88
 ...
─────────────────────────────────────
Overall: XX/100  ·  PDF export ready
```

Then output the full absolute path to the viewer so the user can open it directly:

```
Open in browser:
  <absolute-path-to-project>/.claude/skills/carousel-maker/index.html
```

Replace `<absolute-path-to-project>` with the actual working directory path (e.g. `C:\Users\SheikhMDFaysal\projects\claude-code-personal-assistant`). The user can paste this path directly into a browser address bar or open it with their OS file manager. Click **Export PDF** in the toolbar to download the deck.

---

## Quality Evaluation Rubric

The evaluation script (`scripts/evaluate.js`) scores each slide across four axes:

### 1. Text Completeness (0–100)
Measures whether the slide contains enough meaningful content without being overloaded.

| Condition | Score impact |
|-----------|-------------|
| Has a heading | +20 |
| Has body content (list, paragraph, code, table, or diagram) | +25 |
| Body word count 15–150 words | +25 |
| No single bullet exceeds 25 words | +15 |
| Cover has ≤80 words total | +15 (cover only) |
| Content slide has ≥2 items or ≥30 words | +15 (content only) |

### 2. Format Correctness (0–100)
Validates markdown structure and frontmatter.

| Condition | Score impact |
|-----------|-------------|
| Valid YAML frontmatter present | +30 |
| `layout` field is `cover`, `content`, or `cta` | +25 |
| Has exactly one `h1` or `h2` as primary heading | +20 |
| No broken markdown (unclosed backticks, malformed links) | +15 |
| Code blocks have a language tag | +10 |

### 3. Design Quality (0–100)
Checks structural and visual choices.

| Condition | Score impact |
|-----------|-------------|
| Cover slide is first (`01.md`) | +20 (cover only) |
| CTA slide is last | +20 (cta only) |
| Content slide has ≤5 list items | +25 |
| Heading is ≤10 words | +20 |
| Uses visual element (code/table/mermaid/image) where appropriate | +15 |
| No slide is a pure wall of paragraph text (>150 words) | +20 |

### 4. Readability (0–100)
Measures how easy the slide is to scan and understand.

| Condition | Score impact |
|-----------|-------------|
| Heading states a conclusion or strong claim (contains verb) | +20 |
| Bullets use parallel grammatical structure | +20 |
| No bullet starts with "The" or "A" (weak openers) | +15 |
| Average bullet length 8–20 words | +20 |
| No jargon-dense paragraphs (avg word length <7 chars) | +15 |
| Active voice dominant (heuristic: low "is/are/was/were" density) | +10 |

---

## Slide Layout Reference

### Cover Slide
```markdown
---
layout: cover
---

# The Title That Makes Them Stop Scrolling

### One sentence that delivers the promise

Optional hook: a stat, a question, or a provocative claim in 1–2 sentences.
```

### Content Slide — List
```markdown
---
layout: content
---

## Transformers Win Because of Parallelism

- **Attention is all you need** — self-attention replaces recurrence entirely
- **No sequential bottleneck** — all tokens process in parallel, not one-by-one
- **Scales with compute** — more GPUs → better models, unlike RNNs
- **Long-range dependencies** — captures context across 10k+ tokens easily
```

### Content Slide — Code
```markdown
---
layout: content
---

## Attention in 5 Lines of Python

```python
import torch
import torch.nn.functional as F

def attention(Q, K, V):
    scores = Q @ K.T / Q.size(-1) ** 0.5
    return F.softmax(scores, dim=-1) @ V
```
```

### Content Slide — Diagram
```markdown
---
layout: content
---

## How Data Flows Through a Transformer

```mermaid
graph LR
  Input --> Embed --> Attn[Multi-Head Attention] --> FF[Feed Forward] --> Output
  Attn --> Add1[Add & Norm]
  FF --> Add2[Add & Norm]
```
```

### CTA Slide
```markdown
---
layout: cta
---

# Found this useful?

## Follow for weekly ML breakdowns

Every week I simplify one complex AI concept into a carousel just like this one.
```

---

## Common Mistakes to Avoid

- **Do not** write paragraph prose on a content slide. Convert it to a list.
- **Do not** use `layout: content` for the first slide. First slide must be `cover`.
- **Do not** put more than one `h1` per slide.
- **Do not** embed base64 images. Use public URLs, or reference local assets by a
  path **relative to the viewer** (`index.html` in this skill dir). A diagram in the
  root output folder is `../../../output/diagrams/<slug>.svg`.
- **Do not** add author info to slide body — it's already in the app footer.
- **Do not** number the headings ("1. Introduction") — the slide order conveys sequence.
- **Do not** leave `SLIDE_FILES` in `.claude/skills/carousel-maker/app.js` out of sync with actual files created.

---

## app.js Integration

The app reads slides from the `SLIDE_FILES` array at the top of `.claude/skills/carousel-maker/app.js`:

```js
const SLIDE_FILES = ['01.md', '02.md', '03.md', '04.md'];
```

After generating slides, check the count and update this array if needed. Only include files that were actually written.

---

## PDF Export

The carousel app exports PDF automatically via the "Export PDF" toolbar button. Each slide is captured at 2× resolution (2160×2160px) as JPEG at 85% quality and packed into a PDF by jsPDF. No external tools required — works entirely in the browser.

Tell the user to open `.claude/skills/carousel-maker/index.html` in a browser and click **Export PDF**. If images or fonts fail to load (or the slides won't fetch over `file://`), serve the **project root** — the viewer reads slides from `../../../output/carousel/`, so the server must be rooted where both the skill dir and `output/` are visible:

```bash
npx serve .
# then open http://localhost:3000/.claude/skills/carousel-maker/index.html
```
