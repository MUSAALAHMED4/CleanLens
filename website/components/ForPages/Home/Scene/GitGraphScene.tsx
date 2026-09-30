"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { codeWindowTexture, glyphTexture, labelTexture, scanTexture, setPalette, PALETTE } from "./sceneTextures";
import { CODE_WINDOWS, GLYPHS, TAGS } from "./sceneData";

const LENGTH = 64; // vertical span of the history
const MAIN_COMMITS = 34;
const HASH_CHARS = "0123456789abcdef";

type Node = {
  group: THREE.Group;
  ring: THREE.MeshBasicMaterial;
  core: THREE.MeshBasicMaterial;
  base: THREE.Color;
  y: number;
  tag?: { sprite: THREE.Sprite; kind: "introduced" | "fixed" };
};

function seeded(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function sprite(texture: THREE.Texture, aspect: number, height: number, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, opacity, depthWrite: false }));
  s.scale.set(height * aspect, height, 1);
  return s;
}

// The page background: a Git commit graph with feature branches, floating editor windows
// showing diffs and rule hits, and a diff scanner that walks down the history as you scroll.
export default function GitGraphScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let cleanup = () => {};

    const root = document.documentElement;
    const rebuild = () => {
      cleanup();
      setPalette(root.dataset.theme === "dark" ? "dark" : "light");
      cleanup = build(canvas);
    };

    // Canvas text needs the web fonts loaded first.
    document.fonts.ready.then(() => { if (!disposed) rebuild(); });
    // Textures bake the palette in, so a theme switch rebuilds the scene.
    const observer = new MutationObserver(() => { if (!disposed) rebuild(); });
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => { disposed = true; observer.disconnect(); cleanup(); };
  }, []);

  return <canvas id="scene" ref={canvasRef} aria-hidden="true" />;
}

function build(canvas: HTMLCanvasElement) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = window.innerWidth < 700;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    canvas.style.display = "none";
    return () => {};
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(PALETTE.fog, 0.04);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
  const rnd = seeded(7);
  const hash = () => Array.from({ length: 7 }, () => HASH_CHARS[Math.floor(rnd() * 16)]).join("");

  /* ---------- the commit graph ---------- */
  const mainPoint = (t: number) => new THREE.Vector3(Math.sin(t * Math.PI * 3) * 0.5, (0.5 - t) * LENGTH, 0);
  const mainCurve = new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, k) => mainPoint(k / 59)));
  scene.add(new THREE.Mesh(
    new THREE.TubeGeometry(mainCurve, 400, 0.05, 8, false),
    new THREE.MeshBasicMaterial({ color: PALETTE.lens, transparent: true, opacity: 0.7 }),
  ));

  const ringGeo = new THREE.TorusGeometry(0.2, 0.045, 10, 36);
  const coreGeo = new THREE.CircleGeometry(0.12, 24);
  const nodes: Node[] = [];
  const addNode = (pos: THREE.Vector3, color: number, big = false) => {
    const base = new THREE.Color(color);
    const ring = new THREE.MeshBasicMaterial({ color: base.clone() });
    const core = new THREE.MeshBasicMaterial({ color: PALETTE.core });
    const group = new THREE.Group();
    group.add(new THREE.Mesh(ringGeo, ring), new THREE.Mesh(coreGeo, core));
    group.position.copy(pos);
    if (big) group.scale.setScalar(1.35);
    scene.add(group);
    const node: Node = { group, ring, core, base, y: pos.y };
    nodes.push(node);
    return node;
  };

  // feature branches that fork off main and merge back
  const branches = [
    { t0: 0.06, t1: 0.2, dx: 2.6, dz: 0.8 },
    { t0: 0.24, t1: 0.42, dx: -2.4, dz: -1.2 },
    { t0: 0.46, t1: 0.6, dx: 2.2, dz: -1.4 },
    { t0: 0.64, t1: 0.82, dx: -2.8, dz: 1.0 },
    { t0: 0.84, t1: 0.96, dx: 2.0, dz: 1.2 },
  ];
  branches.forEach((b, k) => {
    const a = mainPoint(b.t0), z = mainPoint(b.t1);
    const mid = (f: number) => a.clone().lerp(z, f).add(new THREE.Vector3(b.dx, 0, b.dz));
    const curve = new THREE.CatmullRomCurve3([a, mid(0.22), mid(0.5), mid(0.78), z]);
    const color = PALETTE.branches[k % PALETTE.branches.length];
    scene.add(new THREE.Mesh(
      new THREE.TubeGeometry(curve, 120, 0.04, 6, false),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 }),
    ));
    [0.3, 0.5, 0.7].forEach((f) => addNode(curve.getPoint(f), color));
  });
  for (let c = 0; c < MAIN_COMMITS; c++) {
    const t = (c + 0.5) / MAIN_COMMITS;
    const isMerge = branches.some((b) => Math.abs(b.t1 - t) < 0.5 / MAIN_COMMITS);
    addNode(mainPoint(t), new THREE.Color(PALETTE.lens).getHex(), isMerge);
  }

  // short hashes beside some commits, rule hits beside others. Rule hits face the middle of
  // the screen (left in LTR, right in RTL) so they are never cut off at the edge.
  const inward = document.documentElement.dir === "rtl" ? 1 : -1;
  let tagIndex = 0;
  nodes.forEach((node, k) => {
    if (k % 3 === 0) {
      const { texture, aspect } = labelTexture(hash(), { color: PALETTE.muted, size: 26 });
      const s = sprite(texture, aspect, 0.3, 0.8);
      s.position.set(-inward * 0.75, 0, 0);
      node.group.add(s);
    } else if (k % 4 === 1 && tagIndex < TAGS.length * 2) {
      const tag = TAGS[tagIndex++ % TAGS.length];
      const color = tag.kind === "introduced" ? PALETTE.smell : PALETTE.fixed;
      const { texture, aspect } = labelTexture(tag.text, { color, border: color, size: 28 });
      const s = sprite(texture, aspect, 0.42, 0);
      s.position.set(inward * (0.55 + (aspect * 0.42) / 2), 0.02, 0);
      node.group.add(s);
      node.tag = { sprite: s, kind: tag.kind };
    }
  });

  /* ---------- floating editor windows ---------- */
  const windows: { mesh: THREE.Mesh; baseY: number; phase: number; rotY: number; fade: number }[] = [];
  const winCount = small ? 3 : CODE_WINDOWS.length;
  for (let w = 0; w < winCount; w++) {
    const { texture, aspect } = codeWindowTexture(CODE_WINDOWS[w]);
    const width = 5.4;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, width / aspect),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }),
    );
    // Windows float toward the middle of the screen, behind the graph: the graph sits at the
    // end edge (right in LTR, left in RTL), so "toward the middle" is -x in LTR and +x in RTL.
    const side = document.documentElement.dir === "rtl" ? 1 : -1;
    const y = LENGTH * (0.5 - (w + 0.6) / (winCount + 0.4));
    const rotY = -side * 0.35;
    mesh.position.set(side * (2.8 + (w % 2) * 1.8 + rnd() * 0.6), y, -2 - (w % 2) * 1.6);
    mesh.rotation.set(0, rotY, 0);
    scene.add(mesh);
    windows.push({ mesh, baseY: y, phase: rnd() * Math.PI * 2, rotY, fade: 0.7 });
  }

  /* ---------- floating code glyphs ---------- */
  const glyphSystems: THREE.Points[] = [];
  const perGlyph = small ? 18 : 40;
  GLYPHS.forEach((g, k) => {
    const positions = new Float32Array(perGlyph * 3);
    for (let i = 0; i < perGlyph; i++) {
      positions[i * 3] = (rnd() - 0.5) * 34;
      positions[i * 3 + 1] = (rnd() - 0.5) * LENGTH * 1.25;
      positions[i * 3 + 2] = -3 - rnd() * 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const color = PALETTE.glyphs[k % 3];
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      map: glyphTexture(g, color), size: 0.55, transparent: true, opacity: 0.35, depthWrite: false,
    }));
    scene.add(pts);
    glyphSystems.push(pts);
  });

  /* ---------- the diff scanner ---------- */
  const scanner = new THREE.Group();
  const bed = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 7),
    new THREE.MeshBasicMaterial({ map: scanTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  bed.rotation.x = -Math.PI / 2;
  const edge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(7, 7)),
    new THREE.LineBasicMaterial({ color: PALETTE.lens, transparent: true, opacity: 0.6 }),
  );
  edge.rotation.x = -Math.PI / 2;
  const scanLabel = labelTexture("git diff -w -M -C", { color: PALETTE.lens, border: PALETTE.lens, size: 26 });
  const scanSprite = sprite(scanLabel.texture, scanLabel.aspect, 0.4);
  scanSprite.position.set(0, 0.35, 3.5);
  scanner.add(bed, edge, scanSprite);
  scene.add(scanner);

  /* ---------- sizing, input, loop ---------- */
  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  resize();

  const mouse = { x: 0, y: 0 }, smooth = { x: 0, y: 0 };
  const onPointer = (e: PointerEvent) => {
    mouse.x = e.clientX / window.innerWidth - 0.5;
    mouse.y = e.clientY / window.innerHeight - 0.5;
  };
  let progress = 0, target = 0, raf = 0;
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    target = max > 0 ? window.scrollY / max : 0;
    if (reduce) requestAnimationFrame(frame);
  };

  // Page text boxes in document coordinates; refreshed on resize and periodically (fonts, GSAP reveals).
  const TEXT = "h1,h2,h3,p,li,pre,.eyebrow,.chip,.btn,.palette,.glass,.rule,.cmd,.tabs,.limits";
  let textRects: { l: number; t: number; r: number; b: number }[] = [];
  const measureText = () => {
    textRects = [...document.querySelectorAll(".page " + TEXT.split(",").join(",.page "))].map((el) => {
      const r = el.getBoundingClientRect();
      return { l: r.left, t: r.top + window.scrollY, r: r.right, b: r.bottom + window.scrollY };
    }).filter((r) => r.r > r.l && r.b > r.t);
  };
  measureText();
  const remeasure = window.setInterval(measureText, 1500);
  const corner = new THREE.Vector3();
  const hitsText = (pts: THREE.Vector3[]) => {
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const p of pts) {
      p.project(camera);
      if (p.z > 1) return false; // behind the camera
      const x = (p.x + 1) / 2 * window.innerWidth, y = (1 - p.y) / 2 * window.innerHeight + window.scrollY;
      l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y);
    }
    const pad = 12;
    return textRects.some((q) => q.l < r + pad && q.r > l - pad && q.t < b + pad && q.b > t - pad);
  };
  const overlapsText = (mesh: THREE.Mesh) => {
    const { width, height } = (mesh.geometry as THREE.PlaneGeometry).parameters;
    return hitsText([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) =>
      mesh.localToWorld(corner.set((sx * width) / 2, (sy * height) / 2, 0)).clone()));
  };
  // Sprites face the camera, so their corners lie along the camera's right/up axes.
  const camRight = new THREE.Vector3(), camUp = new THREE.Vector3();
  const spriteOverlapsText = (s: THREE.Sprite) => {
    s.getWorldPosition(corner);
    camRight.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(s.scale.x / 2);
    camUp.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(s.scale.y / 2);
    return hitsText([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) =>
      corner.clone().addScaledVector(camRight, sx).addScaledVector(camUp, sy)));
  };

  const UP = new THREE.Vector3(0, 1, 0);
  const screenRight = new THREE.Vector3(), camPos = new THREE.Vector3(), look = new THREE.Vector3(), lookNow = new THREE.Vector3();
  const hot = new THREE.Color(PALETTE.hot);
  const timer = new THREE.Timer();
  let first = true;
  let scanFade = 1;

  function frame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05), time = timer.getElapsed();
    progress += (target - progress) * (reduce ? 1 : Math.min(1, dt * 3.5));
    smooth.x += (mouse.x - smooth.x) * 0.05;
    smooth.y += (mouse.y - smooth.y) * 0.05;

    const scanT = 0.03 + progress * 0.94;
    const sp = mainPoint(scanT);
    scanner.position.set(0, sp.y, 0);
    (edge.material as THREE.LineBasicMaterial).opacity = 0.45 + Math.sin(time * 3) * 0.15;

    // The "git diff" label only lives in the hero: it shakes in short bursts, fades out once you
    // scroll past the first screen, and hides whenever it would sit on top of page text.
    const burst = time % 2.6;
    const shake = reduce || burst > 0.5 ? 0 : Math.sin(burst * 55) * (1 - burst / 0.5);
    // In LTR the camera orbit puts the label on the palette's side; nudge it toward the screen edge.
    const labelX = document.documentElement.dir === "rtl" ? 0 : 1.6;
    scanSprite.position.set(labelX + shake * 0.06, 0.35, 3.5);
    scanSprite.material.rotation = shake * 0.035;
    const inHero = Math.max(0, 1 - window.scrollY / (window.innerHeight * 0.5));
    const clear = spriteOverlapsText(scanSprite) ? 0 : 1;
    scanFade += (inHero * clear - scanFade) * (reduce ? 1 : Math.min(1, dt * 8));
    scanSprite.material.opacity = scanFade;
    scanSprite.visible = scanFade > 0.01;

    // commits the scanner has reached light up and reveal their rule hits
    for (const n of nodes) {
      const d = n.y - sp.y; // positive = already scanned (above)
      const near = Math.max(0, 1 - Math.abs(d) / 2.2);
      n.ring.color.copy(n.base).lerp(hot, near * 0.6);
      n.core.color.setHex(near > 0.4 ? PALETTE.coreHot : PALETTE.core);
      n.group.scale.setScalar((n.group.userData.base ??= n.group.scale.x) * (1 + near * 0.5));
      if (n.tag) {
        const shown = d > -1.2 ? Math.min(1, (d + 1.2) / 1.2) : 0;
        n.tag.sprite.material.opacity = shown * (d > 8 ? Math.max(0.25, 1 - (d - 8) / 10) : 1);
      }
      n.group.quaternion.copy(camera.quaternion);
    }

    camera.updateMatrixWorld();
    for (const w of windows) {
      w.mesh.position.y = w.baseY + (reduce ? 0 : Math.sin(time * 0.5 + w.phase) * 0.25);
      w.mesh.rotation.y = w.rotY + (reduce ? 0 : Math.sin(time * 0.3 + w.phase) * 0.05) + smooth.x * 0.15;
      // Hide a window while it sits behind page text, so copy never lands on a dark editor.
      const target = overlapsText(w.mesh) ? 0 : 0.7;
      w.fade += (target - w.fade) * (reduce ? 1 : Math.min(1, dt * 8));
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = w.fade;
      w.mesh.visible = w.fade > 0.01;
    }
    glyphSystems.forEach((g, k) => { g.position.y = reduce ? 0 : Math.sin(time * 0.15 + k) * 0.6; });

    // Stay close to front-on so branches fan out sideways instead of lining up behind main.
    const orbit = 0.2 + progress * 0.6 + smooth.x * 0.4;
    const dist = small ? 12 : 9.5;
    camPos.set(Math.sin(orbit) * dist, sp.y + 2.4 - smooth.y * 1.5, Math.cos(orbit) * dist);
    // Keep the graph on the side opposite the hero copy, which sits at the start edge.
    const side = small ? 0 : document.documentElement.dir === "rtl" ? 2.8 : -2.8;
    screenRight.subVectors(sp, camPos).cross(UP).normalize();
    look.copy(sp).addScaledVector(screenRight, side);
    look.y -= 0.8;
    if (first) { camera.position.copy(camPos); lookNow.copy(look); first = false; }
    camera.position.lerp(camPos, reduce ? 1 : 0.08);
    lookNow.lerp(look, reduce ? 1 : 0.06);
    camera.lookAt(lookNow);

    renderer.render(scene, camera);
    if (!reduce) raf = requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("resize", measureText);
  window.addEventListener("pointermove", onPointer);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  frame();

  return () => {
    cancelAnimationFrame(raf);
    window.clearInterval(remeasure);
    window.removeEventListener("resize", resize);
    window.removeEventListener("resize", measureText);
    window.removeEventListener("pointermove", onPointer);
    window.removeEventListener("scroll", onScroll);
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.LineSegments || obj instanceof THREE.Sprite) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m: THREE.Material & { map?: THREE.Texture | null }) => { m.map?.dispose(); m.dispose(); });
      }
    });
    renderer.dispose();
  };
}
