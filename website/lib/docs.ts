import { existsSync, promises as fs } from "node:fs";
import path from "node:path";
import { Marked, type Token, type Tokens } from "marked";
import GithubSlugger from "github-slugger";
import { createHighlighter, type Highlighter } from "shiki";

/**
 * The documentation lives in the repository's top-level `docs/` folder:
 *   docs/*.md      English (the source of truth)
 *   docs/ar/*.md   Arabic translation, same file names
 *   docs/tr/*.md   Turkish translation, same file names
 * A file missing from a translation falls back to English. Pages are rendered at
 * build time (every route is static), so the folder only has to exist while building.
 */
const DOCS_DIR = findDocsDir();
const SOURCE_LANG = "en";

/**
 * Parsed docs are memoised only in production builds. In development the files
 * are re-read on every request, so edits (and newly added translations) show up
 * after a refresh instead of being hidden behind a stale in-memory copy.
 */
const MEMOISE = process.env.NODE_ENV === "production";

/**
 * The server may be started from `website/` (`npm run dev`) or from the repository
 * root (`next dev website`), so look in both places. CLEANLENS_DOCS_DIR overrides.
 */
function findDocsDir(): string {
  const candidates = [
    process.env.CLEANLENS_DOCS_DIR,
    path.join(process.cwd(), "..", "docs"),
    path.join(process.cwd(), "docs"),
  ].filter((p): p is string => !!p);
  const found = candidates.find((dir) => existsSync(path.join(dir, "README.md")));
  if (!found) {
    throw new Error(`CleanLens docs folder not found. Looked in:\n- ${candidates.join("\n- ")}`);
  }
  return found;
}

export type DocGroupId = "start" | "internals" | "usage" | "project" | "reference";

export interface DocMeta {
  slug: string;
  file: string;
  /** Two-digit order from the file name, e.g. "08"; empty for unnumbered docs. */
  number: string;
  title: string;
  /** Short summary as inline HTML (may contain <code>). */
  description: string;
  group: DocGroupId;
  featured: boolean;
}

export interface DocHeading {
  id: string;
  text: string;
  depth: 2 | 3;
}

export interface Doc extends DocMeta {
  html: string;
  headings: DocHeading[];
  readingMinutes: number;
  /** Language the content is actually in (the requested one, or English as a fallback). */
  lang: string;
}

export interface DocGroup {
  id: DocGroupId;
  docs: DocMeta[];
}

// The table sections of every README, in order.
const README_GROUPS: DocGroupId[] = ["start", "internals", "usage", "project"];

// Unnumbered docs listed under the README's last section as "- [X](FILE.md) — summary".
const EXTRA_DOCS: { slug: string; file: string }[] = [
  { slug: "rules", file: "RULES.md" },
  { slug: "privacy", file: "PRIVACY.md" },
];

const FEATURED = new Set(["customization-guide"]);

const inline = new Marked({ gfm: true });
const stripMd = (s: string) => s.replace(/\*\*|__|`/g, "").trim();

/** "08-scoring.md" → "scoring". */
const slugFromFile = (file: string) => file.replace(/\.md$/, "").replace(/^\d+-/, "").toLowerCase();

/** Reads a doc file in `lang`, falling back to English. */
async function readDocFile(lang: string, file: string): Promise<{ text: string; lang: string }> {
  if (lang !== SOURCE_LANG) {
    const translated = path.join(DOCS_DIR, lang, file);
    if (existsSync(translated)) return { text: await fs.readFile(translated, "utf8"), lang };
  }
  return { text: await fs.readFile(path.join(DOCS_DIR, file), "utf8"), lang: SOURCE_LANG };
}

const manifestCache = new Map<string, Promise<DocMeta[]>>();

/** Every doc, in reading order, parsed from the tables in the (translated) docs README. */
export function getDocsManifest(lang: string = SOURCE_LANG): Promise<DocMeta[]> {
  if (!MEMOISE) return buildManifest(lang);
  if (!manifestCache.has(lang)) manifestCache.set(lang, buildManifest(lang));
  return manifestCache.get(lang)!;
}

async function buildManifest(lang: string): Promise<DocMeta[]> {
  const { text: readme } = await readDocFile(lang, "README.md");
  const docs: DocMeta[] = [];
  const extraSummary = new Map<string, string>();
  let section = -1;

  for (const line of readme.split("\n")) {
    if (/^##\s+/.test(line)) {
      section += 1;
      continue;
    }
    const group = README_GROUPS[section];
    const row = /^\|\s*(\d+)\s*\|\s*\[(.+?)\]\(([^)]+\.md)\)\s*\|\s*(.+?)\s*\|\s*$/.exec(line);
    if (row && group) {
      const [, number, title, file, description] = row;
      const slug = slugFromFile(file);
      docs.push({
        slug,
        file,
        number,
        title: stripMd(title),
        description: inline.parseInline(description) as string,
        group,
        featured: FEATURED.has(slug),
      });
      continue;
    }
    const bullet = /^-\s+\[[^\]]+\]\(([A-Z]+\.md)\)\s+[—–-]\s+(.+)$/.exec(line);
    if (bullet) extraSummary.set(bullet[1], bullet[2].trim());
  }

  for (const extra of EXTRA_DOCS) {
    const { text } = await readDocFile(lang, extra.file);
    const h1 = /^#\s+(.+)$/m.exec(text)?.[1] ?? extra.slug;
    docs.push({
      ...extra,
      number: "",
      title: stripMd(h1),
      description: inline.parseInline(extraSummary.get(extra.file) ?? "") as string,
      group: "reference",
      featured: false,
    });
  }
  return docs;
}

export async function getDocGroups(lang: string = SOURCE_LANG): Promise<DocGroup[]> {
  const docs = await getDocsManifest(lang);
  const order: DocGroupId[] = ["start", "internals", "usage", "project", "reference"];
  return order.map((id) => ({ id, docs: docs.filter((d) => d.group === id) }));
}

let highlighterPromise: Promise<Highlighter> | undefined;
const LANGS = ["json", "jsonc", "bash", "shellscript", "ts", "yaml", "text"] as const;
const LANG_ALIAS: Record<string, string> = { json: "jsonc", sh: "bash", gitattributes: "text", "": "text" };

function highlighter(): Promise<Highlighter> {
  highlighterPromise ??= createHighlighter({ themes: ["github-light", "github-dark"], langs: [...LANGS] });
  return highlighterPromise;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Rewrites a link found in a doc:
 * - another doc → a relative URL of the docs route (`./scoring#anchor`);
 * - docs/README.md → the docs home;
 * - anything else in the repository (source files, top-level README…) → null,
 *   rendered as plain text because the repository is not public.
 */
function rewriteHref(href: string, bySourceFile: Map<string, string>): string | null {
  if (/^(https?:|mailto:)/.test(href) || href.startsWith("#")) return href;
  const [target, anchor] = href.split("#");
  const normalized = path.posix.normalize(target);
  if (normalized === "README.md") return `../docs${anchor ? `#${anchor}` : ""}`;
  const slug = bySourceFile.get(normalized);
  if (slug) return `./${slug}${anchor ? `#${anchor}` : ""}`;
  return null;
}

/**
 * Heading ids of the English version of a doc, in document order. Translations
 * mirror the English heading structure, so their headings reuse these ids: anchors
 * and shared links stay identical in every language.
 */
async function sourceHeadingIds(file: string): Promise<{ id: string; depth: number }[]> {
  const text = await fs.readFile(path.join(DOCS_DIR, file), "utf8");
  const slugger = new GithubSlugger();
  const out: { id: string; depth: number }[] = [];
  new Marked().walkTokens(new Marked({ gfm: true }).lexer(text), (t) => {
    if (t.type === "heading" && (t as Tokens.Heading).depth > 1) {
      out.push({ id: slugger.slug((t as Tokens.Heading).text), depth: (t as Tokens.Heading).depth });
    }
  });
  return out;
}

const docCache = new Map<string, Promise<Doc | undefined>>();

export function getDoc(slug: string, lang: string = SOURCE_LANG): Promise<Doc | undefined> {
  if (!MEMOISE) return renderDoc(slug, lang);
  const key = `${lang}:${slug}`;
  if (!docCache.has(key)) docCache.set(key, renderDoc(slug, lang));
  return docCache.get(key)!;
}

async function renderDoc(slug: string, lang: string): Promise<Doc | undefined> {
  const manifest = await getDocsManifest(lang);
  const meta = manifest.find((d) => d.slug === slug);
  if (!meta) return undefined;

  const { text: source, lang: contentLang } = await readDocFile(lang, meta.file);
  const bySourceFile = new Map(manifest.map((d) => [d.file, d.slug]));
  const hl = await highlighter();

  const marked = new Marked({ gfm: true });
  const tokens = marked.lexer(source);

  // The first H1 becomes the page header, not part of the body.
  const h1Index = tokens.findIndex((t) => t.type === "heading" && (t as Tokens.Heading).depth === 1);
  if (h1Index >= 0) tokens.splice(h1Index, 1);

  // Heading ids: reuse the English ids when the translation has the same heading
  // structure; otherwise slug the translated text.
  const translatedDepths: number[] = [];
  marked.walkTokens(tokens, (t) => {
    if (t.type === "heading") translatedDepths.push((t as Tokens.Heading).depth);
  });
  let sourceIds: string[] | undefined;
  if (contentLang !== SOURCE_LANG) {
    const src = await sourceHeadingIds(meta.file);
    const sameShape = src.length === translatedDepths.length && src.every((h, i) => h.depth === translatedDepths[i]);
    if (sameShape) sourceIds = src.map((h) => h.id);
    else console.warn(`[docs] ${lang}/${meta.file}: heading structure differs from English; anchors use translated text.`);
  }
  const slugger = new GithubSlugger();
  let headingIndex = 0;
  const headings: DocHeading[] = [];

  // Pre-highlight code blocks (shiki is async; marked's renderer is not).
  const highlighted = new Map<Token, string>();
  marked.walkTokens(tokens, (token) => {
    if (token.type !== "code") return;
    const code = token as Tokens.Code;
    const codeLang = (code.lang ?? "").trim().split(/\s/)[0];
    const shikiLang = LANG_ALIAS[codeLang] ?? (hl.getLoadedLanguages().includes(codeLang) ? codeLang : "text");
    highlighted.set(
      token,
      hl.codeToHtml(code.text, {
        lang: shikiLang,
        themes: { light: "github-light", dark: "github-dark" },
        defaultColor: false,
      })
    );
  });

  marked.use({
    renderer: {
      heading(token) {
        const text = this.parser.parseInline(token.tokens);
        const id = sourceIds?.[headingIndex] ?? slugger.slug(token.text);
        headingIndex += 1;
        if (token.depth === 2 || token.depth === 3) {
          headings.push({ id, text: stripMd(token.text).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1"), depth: token.depth });
        }
        return `<h${token.depth} id="${id}"><a class="doc-anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${text}</h${token.depth}>\n`;
      },
      code(token) {
        const codeLang = (token.lang ?? "").trim().split(/\s/)[0] || "text";
        const body = highlighted.get(token) ?? `<pre><code>${escapeHtml(token.text)}</code></pre>`;
        return `<figure class="doc-code" dir="ltr" data-lang="${escapeHtml(codeLang)}"><figcaption><span>${escapeHtml(codeLang)}</span><button type="button" class="doc-copy" data-copy>Copy</button></figcaption>${body}</figure>\n`;
      },
      link(token) {
        const text = this.parser.parseInline(token.tokens);
        const href = rewriteHref(token.href, bySourceFile);
        if (href === null) return `<span class="doc-ref" title="${escapeHtml(token.href)}">${text}</span>`;
        const external = /^https?:/.test(href);
        return `<a href="${escapeHtml(href)}"${external ? ' target="_blank" rel="noopener"' : ""}>${text}</a>`;
      },
      table(token) {
        const head = token.header
          .map((cell, i) => `<th${align(token.align[i])}>${this.parser.parseInline(cell.tokens)}</th>`)
          .join("");
        const rows = token.rows
          .map((row) => `<tr>${row.map((cell, i) => `<td${align(token.align[i])}>${this.parser.parseInline(cell.tokens)}</td>`).join("")}</tr>`)
          .join("");
        return `<div class="doc-table"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>\n`;
      },
      blockquote(token) {
        return `<aside class="doc-note">${this.parser.parse(token.tokens)}</aside>\n`;
      },
    },
  });

  const html = marked.parser(tokens);
  const words = source.replace(/```[\s\S]*?```/g, " ").split(/\s+/).length;

  return { ...meta, html, headings, lang: contentLang, readingMinutes: Math.max(1, Math.round(words / 220)) };
}

function align(a: "left" | "right" | "center" | null): string {
  // "left"/"right" become logical so tables read correctly in Arabic too.
  const logical = a === "left" ? "start" : a === "right" ? "end" : a;
  return logical ? ` style="text-align:${logical}"` : "";
}

/** Lightweight search index for the sidebar: titles, summaries and section headings. */
export async function getSearchIndex(lang: string = SOURCE_LANG) {
  const manifest = await getDocsManifest(lang);
  return Promise.all(
    manifest.map(async (m) => {
      const doc = await getDoc(m.slug, lang);
      return {
        slug: m.slug,
        title: m.title,
        description: m.description.replace(/<[^>]+>/g, ""),
        headings: (doc?.headings ?? []).map((h) => ({ id: h.id, text: h.text })),
      };
    })
  );
}

export type SearchIndex = Awaited<ReturnType<typeof getSearchIndex>>;
