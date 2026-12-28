import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { chapters, getChapter, getChapterRefLabel } from "./curriculum";
import { chapterMetadata } from "./chapter-metadata";

describe("getChapterRefLabel", () => {
  it("labels a main chapter with its 1-based position", () => {
    // computation is the first main chapter, next-word-prediction the sixth.
    expect(getChapterRefLabel(getChapter("computation")!)).toBe("Chapter 1");
    expect(getChapterRefLabel(getChapter("next-word-prediction")!)).toBe("Chapter 6");
  });

  it("labels the intro chapter by title, since it isn't numbered", () => {
    expect(getChapterRefLabel(getChapter("introduction")!)).toBe("Introduction");
  });

  it("labels appendix chapters as appendices", () => {
    expect(getChapterRefLabel(getChapter("appendix-pytorch")!)).toBe("Appendix A1");
    expect(getChapterRefLabel(getChapter("glossary")!)).toBe("Appendix A2");
  });
});

describe("searchTitle", () => {
  it("is set on every published chapter except the intro, which isn't promoted to search", () => {
    const missing = chapters.filter(
      (c) => c.ready && c.section !== "intro" && !c.searchTitle
    );
    expect(missing.map((c) => c.slug)).toEqual([]);
  });

  it("is what the page title and link previews use", () => {
    const meta = chapterMetadata("transformers");
    expect(meta.title).toBe("Transformers: How LLMs Work Inside");
    expect(meta.openGraph?.title).toBe("Transformers: How LLMs Work Inside");
  });
});

/**
 * Every way `text` refers a reader to a chapter that isn't published: a `<Ch>`,
 * a link, its number ("Chapter 31"), or its name ("the Context chapter").
 */
function findUnpublishedChapterRefs(text: string): string[] {
  const badChSlugs = [...text.matchAll(/<Ch\s+slug=["']([^"']+)["']/g)]
    .filter(([, slug]) => !getChapter(slug)?.ready)
    .map(([match]) => match);

  const otherRefs = chapters
    .filter((c) => !c.ready)
    .flatMap((c) => {
      const names = `${c.title}|${c.slug}|${c.slug.replaceAll("-", " ")}`;
      return [
        new RegExp(`["'\`(](?:https://learnai\\.robennals\\.org)?/${c.slug}(?=["'\`)#?])`, "g"),
        new RegExp(`\\b${getChapterRefLabel(c)}\\b`, "gi"),
        // The lookbehind keeps "post-training chapter" from matching "training".
        new RegExp(`(?<![\\w-])(?:${names}) chapter\\b`, "gi"),
      ];
    })
    .flatMap((pattern) => text.match(pattern) ?? []);

  return [...badChSlugs, ...otherRefs];
}

/** Site source and notebooks, minus those belonging to unpublished chapters. */
function readerFacingFiles(): string[] {
  const drafts = chapters
    .filter((c) => !c.ready)
    .flatMap((c) => [
      path.join("src/app/(tutorial)", c.slug) + path.sep,
      path.join("notebooks", `${c.slug}.ipynb`),
    ]);
  const sources = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((f) => /\.(mdx|tsx?)$/.test(f) && !f.endsWith(".test.ts"))
    .map((f) => path.join("src", f));
  const notebooks = readdirSync("notebooks")
    .filter((f) => f.endsWith(".ipynb"))
    .map((f) => path.join("notebooks", f));
  return [...sources, ...notebooks].filter(
    (f) => !drafts.some((draft) => f.startsWith(draft))
  );
}

describe("references to unpublished chapters", () => {
  // Built from the curriculum so these keep working as chapters are published.
  const unpublished = chapters.find((c) => !c.ready)!;

  it.each([
    `<Ch slug="${unpublished.slug}" />`,
    '<Ch slug="no-such-chapter" />',
    `[more](/${unpublished.slug})`,
    `[more](https://learnai.robennals.org/${unpublished.slug})`,
    `href="/${unpublished.slug}"`,
    `as ${getChapterRefLabel(unpublished)} shows`,
    `The ${unpublished.title} chapter covers how.`,
  ])("detects %s", (text) => {
    expect(findUnpublishedChapterRefs(text)).not.toEqual([]);
  });

  it.each([
    '<Ch slug="agents" />',
    "[agents](/agents)",
    "as Chapter 3 shows",
    "the post-training chapter",
  ])("allows %s", (text) => {
    expect(findUnpublishedChapterRefs(text)).toEqual([]);
  });

  it("don't appear in published chapters, widgets or notebooks", () => {
    const found = readerFacingFiles().flatMap((file) =>
      findUnpublishedChapterRefs(readFileSync(file, "utf8")).map((ref) => `${file}: ${ref}`)
    );
    expect(found).toEqual([]);
  });
});
