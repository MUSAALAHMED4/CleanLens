import * as THREE from "three";

// Canvas-drawn textures for the background scene: editor windows, labels and code glyphs.

const DARK = {
  ink: "#0d1424",
  line: "#26304D",
  fg: "#c9d2ea",
  muted: "#56607f",
  lens: "#6FE3D6",
  smell: "#FF8A5B",
  fixed: "#A6E48F",
  del: "#ff6b6b",
  kw: "#c7a6ff",
  fn: "#7fc8ff",
  st: "#a6e48f",
  num: "#ffc38a",
  lineNo: "#3d4768",
  winBg: "rgba(13,20,36,0.92)",
  winBar: "rgba(255,255,255,0.03)",
  labelBg: "rgba(9,13,25,0.85)",
  lensRgb: "111,227,214",
  // 3D scene
  fog: 0x090d19,
  core: 0x090d19,
  coreHot: 0x16303a,
  hot: 0xffffff,
  branches: [0xc7a6ff, 0x7fc8ff, 0xffc38a, 0xa6e48f],
  glyphs: ["#6fe3d6", "#c7a6ff", "#8fa3d6"],
};
type Palette = typeof DARK;

const LIGHT: Palette = {
  ink: "#ffffff",
  line: "#D6DCE8",
  fg: "#1E2740",
  muted: "#8A93AE",
  lens: "#087A70",
  smell: "#C24A16",
  fixed: "#3B8A25",
  del: "#D23B3B",
  kw: "#7C3AED",
  fn: "#1F6FD1",
  st: "#3B8A25",
  num: "#B4620F",
  lineNo: "#B4BACB",
  winBg: "rgba(255,255,255,0.94)",
  winBar: "rgba(14,21,38,0.04)",
  labelBg: "rgba(255,255,255,0.9)",
  lensRgb: "8,122,112",
  fog: 0xf5f7fb,
  core: 0xf5f7fb,
  coreHot: 0xd3efec,
  hot: 0x0e1526,
  branches: [0x7c3aed, 0x1f6fd1, 0xd9822b, 0x3b8a25],
  glyphs: ["#087A70", "#7C3AED", "#6B7FB8"],
};

// Mutable so every texture helper reads the active theme; set by setPalette before building the scene.
export const PALETTE: Palette = { ...LIGHT };

export function setPalette(theme: "light" | "dark") {
  Object.assign(PALETTE, theme === "dark" ? DARK : LIGHT);
}

export type CodeLine = { text: string; mark?: "add" | "del" | "warn" };
export type CodeWindow = { file: string; lang: "js" | "py" | "sh"; lines: CodeLine[] };

const KEYWORDS: Record<CodeWindow["lang"], RegExp> = {
  js: /\b(import|from|export|async|await|function|const|let|return|if|throw|new|try|catch|null)\b/y,
  py: /\b(def|for|in|if|return|import|from|class|None)\b/y,
  sh: /\b(git|cleanlens)\b/y,
};

function monoFamily() {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--font-jetbrains").trim();
  return v ? `${v}, ui-monospace, Menlo, monospace` : "ui-monospace, Menlo, monospace";
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function toTexture(canvas: HTMLCanvasElement) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Minimal syntax colouring: comments, strings, keywords, calls, numbers.
function drawCode(ctx: CanvasRenderingContext2D, text: string, lang: CodeWindow["lang"], x: number, y: number) {
  const kw = KEYWORDS[lang];
  const comment = lang === "js" ? "//" : "#";
  let i = 0;
  const put = (s: string, color: string) => {
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
    x += ctx.measureText(s).width;
  };
  if (lang === "sh" && text.startsWith("$")) { put("$", PALETTE.lens); i = 1; }
  if (lang === "sh" && /^[0-9a-f]{6} /.test(text)) { put(text.slice(0, 6), PALETTE.num); i = 6; }
  if (lang === "sh" && text.startsWith("✓")) { put(text, PALETTE.fixed); return; }
  while (i < text.length) {
    if (text.startsWith(comment, i) && lang !== "sh") { put(text.slice(i), PALETTE.muted); return; }
    const ch = text[i];
    if (ch === "'" || ch === '"') {
      const end = text.indexOf(ch, i + 1);
      const s = text.slice(i, end < 0 ? undefined : end + 1);
      put(s, PALETTE.st); i += s.length; continue;
    }
    kw.lastIndex = i;
    const k = kw.exec(text);
    if (k) { put(k[0], PALETTE.kw); i += k[0].length; continue; }
    const call = /[A-Za-z_]\w*(?=\()/y; call.lastIndex = i;
    const c = call.exec(text);
    if (c) { put(c[0], PALETTE.fn); i += c[0].length; continue; }
    const num = /\d+/y; num.lastIndex = i;
    const n = num.exec(text);
    if (n && !/\w/.test(text[i - 1] ?? "")) { put(n[0], PALETTE.num); i += n[0].length; continue; }
    const word = /\w+|\s+|./y; word.lastIndex = i;
    const w = word.exec(text)!;
    put(w[0], PALETTE.fg); i += w[0].length;
  }
}

// Editor windows stay dark in both themes (like a real editor), so draw them with the dark palette.
export function codeWindowTexture(win: CodeWindow) {
  const active = { ...PALETTE };
  Object.assign(PALETTE, DARK);
  try { return drawCodeWindow(win); } finally { Object.assign(PALETTE, active); }
}

function drawCodeWindow(win: CodeWindow) {
  const W = 720, LH = 34, TOP = 50, PAD = 18;
  const H = TOP + PAD + win.lines.length * LH + PAD;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const mono = monoFamily();

  roundRect(ctx, 1, 1, W - 2, H - 2, 18);
  ctx.fillStyle = PALETTE.winBg; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = PALETTE.line; ctx.stroke();

  // title bar
  ctx.fillStyle = PALETTE.winBar;
  ctx.fillRect(2, 2, W - 4, TOP - 2);
  [PALETTE.del, "#ffd166", PALETTE.lens].forEach((c, k) => {
    ctx.beginPath(); ctx.arc(26 + k * 22, TOP / 2, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = c + "aa"; ctx.fill();
  });
  ctx.font = `500 20px ${mono}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.textBaseline = "middle";
  ctx.fillText(win.file, 104, TOP / 2 + 1);

  ctx.font = `400 21px ${mono}`;
  win.lines.forEach((line, k) => {
    const y = TOP + PAD + k * LH + LH / 2;
    if (line.mark === "add" || line.mark === "del") {
      ctx.fillStyle = line.mark === "add" ? "rgba(166,228,143,0.12)" : "rgba(255,107,107,0.12)";
      ctx.fillRect(2, y - LH / 2, W - 4, LH);
      ctx.fillStyle = line.mark === "add" ? PALETTE.fixed : PALETTE.del;
      ctx.fillText(line.mark === "add" ? "+" : "−", 58, y);
    }
    if (win.lang !== "sh") {
      ctx.fillStyle = PALETTE.lineNo;
      ctx.textAlign = "right";
      ctx.fillText(String(k + 1), 44, y);
      ctx.textAlign = "left";
    }
    const x = win.lang === "sh" ? 24 : 78;
    drawCode(ctx, line.text, win.lang, x, y);
    if (line.mark === "warn") {
      // wavy underline, like an editor diagnostic
      const w = Math.min(ctx.measureText(line.text).width, W - x - 24);
      ctx.beginPath();
      for (let px = 0; px <= w; px += 2) ctx.lineTo(x + px, y + 13 + Math.sin(px / 3) * 2.2);
      ctx.strokeStyle = PALETTE.smell; ctx.lineWidth = 2; ctx.stroke();
    }
  });
  return { texture: toTexture(canvas), aspect: W / H };
}

export function labelTexture(text: string, opts: { color: string; border?: string; size?: number; bg?: string }) {
  const size = opts.size ?? 30;
  const mono = monoFamily();
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = `600 ${size}px ${mono}`;
  const padX = opts.border ? size * 0.6 : 4;
  const W = Math.ceil(probe.measureText(text).width + padX * 2);
  const H = Math.ceil(size * 1.7);
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  if (opts.border) {
    roundRect(ctx, 2, 2, W - 4, H - 4, H / 2 - 2);
    ctx.fillStyle = opts.bg ?? PALETTE.labelBg; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = opts.border; ctx.stroke();
  }
  ctx.font = `600 ${size}px ${mono}`;
  ctx.fillStyle = opts.color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, padX, H / 2 + 1);
  return { texture: toTexture(canvas), aspect: W / H };
}

export function glyphTexture(glyph: string, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  ctx.font = `600 ${glyph.length > 1 ? 40 : 56}px ${monoFamily()}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(glyph, 48, 50);
  return toTexture(canvas);
}

export function scanTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, `rgba(${PALETTE.lensRgb},0.28)`);
  g.addColorStop(0.6, `rgba(${PALETTE.lensRgb},0.08)`);
  g.addColorStop(1, `rgba(${PALETTE.lensRgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // grid, like a scanner bed
  ctx.strokeStyle = `rgba(${PALETTE.lensRgb},0.12)`;
  ctx.lineWidth = 1;
  for (let p = 0; p <= 256; p += 32) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
  }
  return toTexture(canvas);
}
