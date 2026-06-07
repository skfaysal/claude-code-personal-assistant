# Carousel Brief → handoff to carousel-maker

Use this when the user wants SLIDES instead of (or in addition to) a text post.
You curate the narrative here, then hand the structured content to the
`carousel-maker` skill, which writes the slide files and scores them.

## Curated deck outline

**Core message (one sentence):**
> ...

**Hook (cover):** ...

**Slides:**
1. cover — <punchy title> / <subtitle>
2. content — <key idea 1, as a conclusion> · 3–5 bullets
3. content — <key idea 2> · bullets / code / table
4. content — <key idea 3> (optional diagram via excalidraw-diagram-maker)
...
N. cta — <the ask>

**Companion text post:** <2–3 line caption that goes with the carousel>

**Hashtags:** #... #... #...

---

When this brief is ready, pass it to `carousel-maker` (see SKILL.md →
"Composition"). carousel-maker owns slide formatting, the SLIDE_FILES array,
and the quality score — do not duplicate that work here.
