---
name: excalidraw-diagram-maker
description: Generate hand-drawn-style Excalidraw diagrams from a topic or system description, with a coherent color theme and clean auto-layout. Exports both an editable .excalidraw file and an embeddable .svg. Use when the user wants to draw, diagram, visualize, or sketch how something works (a flow, architecture, or system), or when another skill needs a diagram asset to embed.
---

# Excalidraw Diagram Maker Skill

Turn any topic into a **hand-drawn-style Excalidraw diagram** — with a coherent
color theme, gradient fills, the Excalifont sketch look, and clean auto-layout.
Exports **both** `.excalidraw` (fully editable on excalidraw.com) and `.svg`
(drop-in for slides, posts, READMEs) so **other skills can embed the result**.

## Skill Package Layout

```
.claude/skills/excalidraw-diagram-maker/
├── SKILL.md                  ← this file
├── scripts/
│   ├── build.js              ← spec → .excalidraw + .svg (zero deps, deterministic)
│   └── validate.js           ← checks both formats + theme contract
└── templates/
    └── spec.example.json     ← copy/edit this to start

<project-root>/output/diagrams/   ← <slug>.spec.json, .excalidraw and .svg land here (gitignored)
```

Generated diagrams are written to the project's root `output/diagrams/` folder, not
inside this skill dir — they're disposable artifacts and that folder is gitignored.

## Trigger

Invoke this skill when the user asks to:
- "draw / diagram / visualize <topic>"
- "make an excalidraw of…"
- "create a flow / architecture / system diagram for…"
- "sketch how <X> works"
- another skill needs a diagram asset (see **Composition** below)

---

## The Core Idea: You Write a Spec, the Builder Does the Art

Do **not** hand-write Excalidraw JSON or SVG. You describe the diagram at a high
level in a tiny JSON spec; `build.js` handles layout, theming, gradients,
hand-drawn jitter, font, arrow routing, and dual export. This keeps diagrams
consistent and human-looking instead of robotic.

### Process — Step by Step

#### Step 1 · Analyze the topic
Read the request and decide:
- **What kind of diagram** — flow (process/pipeline), hierarchy (stack), hub
  (one center + spokes), or grid (categories).
- **The nodes** — 3–10 boxes. Each is ONE concept, ≤4 words. More than 10 → split
  into two diagrams.
- **The edges** — what connects to what, and the 1–2 word label on each arrow.
- **The theme** — pick a base palette that fits the mood (see palette table).

#### Step 2 · Write the spec
Copy `templates/spec.example.json` to `<project-root>/output/diagrams/<slug>.spec.json` and edit it:

```json
{
  "title":  "How RAG Works",
  "theme":  "indigo",
  "layout": "flow",
  "nodes": [
    { "id": "q", "label": "User Query", "shape": "rectangle", "color": "indigo" },
    { "id": "v", "label": "Vector DB",  "shape": "ellipse",   "color": "sky"    },
    { "id": "l", "label": "LLM",        "shape": "diamond",   "color": "rose"   }
  ],
  "edges": [
    { "from": "q", "to": "v", "label": "embed" },
    { "from": "v", "to": "l", "label": "context" }
  ]
}
```

**Spec fields**
| Field | Values | Notes |
|-------|--------|-------|
| `title` | string | Drawn top-left; also the output filename slug |
| `theme` | palette key | Base color for arrows/title/edge labels |
| `layout` | `flow` \| `stack` \| `hub` \| `grid` | flow = L→R, stack = top→down |
| `nodes[].shape` | `rectangle` \| `ellipse` \| `diamond` | diamond = decision, ellipse = store/data |
| `nodes[].color` | palette key | Per-node override of the theme |
| `edges[].label` | string | Optional; keep to 1–2 words |

**Palette keys:** `indigo`, `violet`, `emerald`, `teal`, `sky`, `rose`, `amber`, `slate`.

#### Step 3 · Build both exports
```bash
node .claude/skills/excalidraw-diagram-maker/scripts/build.js \
     output/diagrams/<slug>.spec.json <slug>
```
Writes `output/diagrams/<slug>.excalidraw` and `output/diagrams/<slug>.svg`.

#### Step 4 · Validate
```bash
node .claude/skills/excalidraw-diagram-maker/scripts/validate.js <slug>
```
**Do not report done until validation passes** (both files exist, hand-drawn
font, gradients present, arrows rendered). Fix the spec and rebuild if it fails.

#### Step 5 · Report to user
- Give the absolute path to the `.svg` (for quick preview / embedding).
- Give the absolute path to the `.excalidraw` and tell them they can drag it onto
  **excalidraw.com** to edit by hand.

---

## Design Intelligence (what makes it look human, not generated)

1. **Few, strong nodes.** 3–7 reads best. Collapse minor steps.
2. **Shape carries meaning.** Rectangle = action/component, ellipse = data/store,
   diamond = decision/model. Be consistent.
3. **Color tells a story.** Use the theme for the "happy path"; switch a node's
   `color` to flag a special role (input = indigo, output = emerald, risk = rose).
4. **Label the arrows, not the air.** Each edge label says what *moves* along it
   ("embed", "top-k", "context") — not "step 1".
5. **Left-to-right or top-down, never tangled.** Pick `flow` or `stack` unless the
   topic is genuinely a hub-and-spoke or a category grid.
6. **Short labels.** ≤4 words per node. The font is hand-drawn; long lines wrap ugly.

## Theme & Style Contract (enforced by validate.js)

- **Font:** Excalifont/Virgil hand-drawn (`fontFamily: 1` in `.excalidraw`; cursive
  stack in `.svg`).
- **Roughness:** 1 (hand-drawn) on every shape — never machine-clean 0.
- **Gradients:** every node fill in the SVG is a `g1→g2` linear gradient from its
  palette; the `.excalidraw` uses the matching flat theme fill (Excalidraw has no
  native gradient — the SVG is the gradient-rich export).
- **Two formats, always.** Both `.excalidraw` and `.svg` must be produced.

---

## Composition — being used by other skills

This skill is designed as an **asset producer**. Another skill (e.g.
`linkedin-post-writer` or `carousel-maker`) can:

1. Write a spec JSON describing the diagram it needs.
2. Run `build.js` to produce `output/diagrams/<slug>.svg` + `.excalidraw`.
3. Embed the SVG: reference `output/diagrams/<slug>.svg`. In a carousel slide (the
   viewer lives in the carousel skill dir) use the viewer-relative path
   `![diagram](../../../output/diagrams/<slug>.svg)`.

When invoked **on behalf of another skill**, skip the user-facing report and just
return the two output paths to the calling skill.

## Common Mistakes to Avoid

- **Do not** write raw `.excalidraw` JSON by hand — always go through `build.js`.
- **Do not** cram a paragraph into a node label. One concept, ≤4 words.
- **Do not** ship only one format. Both `.excalidraw` and `.svg` are required.
- **Do not** mix shape meanings (a diamond that isn't a decision confuses readers).
- **Do not** exceed ~10 nodes — split into multiple diagrams instead.
