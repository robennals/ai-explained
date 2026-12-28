# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Interactive visual tutorial website for understanding AI from first principles. Built with Next.js 16 (App Router), MDX, and interactive React widgets. Chapters 0–15 (Introduction through Catastrophic Risk) plus the PyTorch and Glossary appendices are published; more chapters are planned. `src/lib/curriculum.ts` is the source of truth — a chapter is published when its entry has `ready: true`. The longer-term plan is in `docs/plans/curriculum-outline.md`.

## Commands

```bash
pnpm dev              # Start dev server at localhost:3000
pnpm build            # Production build
pnpm lint             # ESLint + MDX validation
pnpm test:notebooks   # Execute all Jupyter notebooks (see scripts/test-notebooks.sh for setup)
npx playwright test   # E2E tests (expects dev server running)
```

## Dev Server

**Do not kill any running dev server, and do not start your own without asking first.** The user typically has their own `pnpm dev` running.

- **Never** kill a running dev server — no `kill`, `pkill`, `kill-port`, killing the process on port 3000, or similar. The user's server may be running and killing it disrupts their work.
- **Never** start your own dev server (`pnpm dev`, `next dev`, etc.) without first asking the user for permission. A second server fails to bind to port 3000 (or silently takes a different port), which prevents the user's server from starting or causes confusion.
- If you need a running app — for Playwright tests, screenshots, or to verify a change — assume the user already has one on `localhost:3000`. If it doesn't appear to be running, **ask the user to start it** (or ask permission before starting one yourself) rather than launching one on your own.

## Architecture

### Routing & Content

Pages use Next.js App Router with a `(tutorial)` route group:

```
src/app/(tutorial)/{slug}/
  page.tsx        — Chapter page wrapper
  content.mdx     — MDX article content
  widgets.tsx     — Dynamic imports for chapter widgets (ssr: false)
```

Chapter metadata (title, slug, prerequisites, descriptions) lives in `src/lib/curriculum.ts`. The homepage (`src/app/page.tsx`) renders a chapter grid from this data.

### MDX Pipeline

- `@next/mdx` with `remark-math` + `rehype-katex` (LaTeX) + `rehype-pretty-code` (Shiki syntax highlighting)
- Custom MDX components registered in `mdx-components.tsx`: `<Callout>`, `<KeyInsight>`, `<TryIt>`, `<TryItInPyTorch>`
- MDX component source in `src/components/mdx/`

### Widget System

Widgets are client-side interactive components (`"use client"`) organized by chapter topic:

```
src/components/widgets/
  shared/             — WidgetContainer, SliderControl, SelectControl, ToggleControl
  {topic}/            — one folder per chapter with widgets, named after its slug (e.g. computation/,
                        neurons/, attention/, agents/); matrix-math widgets live in matrices/
```

**Pattern for widgets**: Each widget wraps in `<WidgetContainer>` for consistent chrome (title, description, reset button). Widgets are dynamically imported with `next/dynamic` + `{ ssr: false }` and wrapped in `<Suspense>`.

### Layout Structure

- `src/app/layout.tsx` — Root layout with `SiteHeader`, Geist fonts
- `src/app/(tutorial)/layout.tsx` — Tutorial layout with `SideNav`
- `src/components/layout/` — SiteHeader, SideNav, ChapterNav

### Styling

- Tailwind CSS 4 with `@tailwindcss/typography` for prose
- Design tokens as CSS custom properties in `src/app/globals.css` (e.g., `--color-accent`, `--color-surface`)

## Adding a New Chapter

1. Add chapter metadata to `src/lib/curriculum.ts`
2. Create `src/app/(tutorial)/{slug}/` with `page.tsx`, `content.mdx`, `widgets.tsx`
3. Create widgets in `src/components/widgets/{topic}/`
4. Follow the `computation` chapter as a template

The chapter title and subtitle are rendered by `<ChapterHeader slug="..." />` in `page.tsx`, reading from `curriculum.ts`. `content.mdx` therefore starts with the opening paragraph and contains no `#` heading of its own.

### Referring to other chapters

Only refer readers to published chapters, whether by `<Ch>`, link, number or name ("the Context chapter"). `src/lib/curriculum.test.ts` checks this, and `pnpm build` runs it, so a reference to an unpublished chapter blocks the deploy.

### Page titles for search

Each published chapter also has a `searchTitle` in `curriculum.ts`. It's used for the browser tab, search results and link previews; the on-page heading keeps the short `title`. A test fails if a published chapter is missing one. Give a new chapter one, and revisit it when a chapter's title or focus changes.

- **Start with the chapter's own title**, then add what people would search for: "Agents: How AI Agents Work", "Neural Networks, Explained Interactively". Google may replace a page title with the on-page heading when the two disagree.
- **Keep it short and plain.** One idea, no stacked keyword lists like "X Explained Visually: A, B, and C" — they look spammy in search results, tabs and shared links.
- **Vary the wording across chapters.** Don't put the same phrase on every chapter (e.g. "How X works — explained visually"); Google treats near-identical titles as boilerplate.
- **Only promise what the chapter covers.** Don't add a search term the text never mentions.
- **Prefer "Interactive" to "Visually"** when an angle word helps: hands-on widgets are what set the site apart.

The introduction deliberately has no `searchTitle` and is left out of the sitemap, because it's too thin to be a good landing page from search.

## PyTorch Notebooks

The `notebooks/` directory contains Jupyter notebooks — one per chapter — that let readers run real PyTorch code in Google Colab. Each chapter's `content.mdx` links to its notebook via the `<TryItInPyTorch notebook="...">` component, which builds a Colab URL: `https://colab.research.google.com/github/robennals/ai-explained/blob/main/notebooks/{name}.ipynb`

When modifying a chapter, check if the companion notebook needs updating. When adding a new chapter, create a companion notebook following the existing pattern.

Every term must be defined before it's used in the notebook — either with a brief inline explanation, or a reference to the chapter where it's covered (e.g. "nn.Linear uses matrix multiplication — see Chapter 5"). See `docs/plans/pytorch-prerequisites.md` for the full forward-reference tracking.

Test notebooks: `pnpm test:notebooks`. This runs `scripts/test-notebooks.sh`, which executes every notebook and prints `PASS`/`FAIL` per file. It uses `.venv/bin/jupyter` if a virtualenv exists and falls back to the system `jupyter` otherwise — the script's header has the full, current install command for setting up that venv (a system Python generally has none of the packages the notebooks need). Note that the suite is slow: `embeddings.ipynb` downloads the ~862MB GloVe zip plus text8 and trains word2vec, and `next-word-prediction.ipynb` streams TinyStories and trains. Those downloads land in `notebooks/` and are gitignored.

## MDX Gotchas

- **Never use raw `<p>` tags in MDX files.** MDX wraps paragraph text in its own `<p>`, so a raw `<p>text</p>` becomes `<p><p>text</p></p>` — invalid HTML that causes React hydration errors. Use a `<div>` if you need a block wrapper. The `pnpm lint` command includes a check for this (`scripts/lint-mdx-no-raw-p.sh`).

## Large Files

**Never commit large data files** (model weights, embeddings, datasets, zip archives) to git. These bloat the repo permanently — even removing them later leaves them in history.

- `data/` — local directory for large downloaded files, fully gitignored. Scripts and notebooks should download what they need here on demand.
- `notebooks/` — gitignore covers `glove.*` and other large artifacts. Notebooks should download data at runtime (see `embeddings.ipynb` for the pattern).

If a script needs a large file, it should check if the file exists and download it if not, rather than expecting it to be in the repo.

## Key Conventions

- Import alias: `@/*` maps to `./src/*`
- Widgets are always client components with local `useState` (no global state library)
- Widgets are playgrounds, not demos — designed for experimentation and discovery (see `docs/plans/curriculum-outline.md` for editorial philosophy)
- Widgets must work on phones. `tests/mobile-widgets.spec.ts` checks every widget at 390×844: no overflow, text ≥ 10px (including scaled SVG text), tap targets ≥ 24px, text boxes ≥ 16px. Accepted exceptions go in `tests/mobile-widgets.allowlist.ts` with a reason. Useful helpers in `src/components/widgets/shared/`: `useIsPhone`, `useSvgFontSize` (diagram text ≥ 10px on phones, unchanged on desktop), `keepInHorizontalView`, `useSliderDiagramLink`.
- Instructions in widgets and chapter text say "Tap", not "Click" (it reads fine with a mouse too).
- D3 for data visualizations, Framer Motion for animations, Radix UI for accessible controls
