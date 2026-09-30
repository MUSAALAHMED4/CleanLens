"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const isRTL = () => document.documentElement.dir === "rtl";

// Scroll-driven motion for the whole page. Sections render complete without it;
// every tween starts from a readable state and only adds depth and movement.
export default function ScrollAnimations() {
  useGSAP(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    gsap.from(".hero-copy > *, .hero-side > *", { y: 30, opacity: 0, duration: 0.9, stagger: 0.1, ease: "power3.out" });
    gsap.from("#palette", {
      rotateY: isRTL() ? -35 : 35, rotateX: 18, y: 40, opacity: 0, duration: 1.3, delay: 0.3,
      ease: "power3.out", clearProps: "transform,opacity",
    });

    gsap.utils.toArray<HTMLElement>(".reveal").forEach((el) => {
      gsap.fromTo(
        el,
        { rotateX: 14, y: 60, opacity: 0.4, transformPerspective: 900, transformOrigin: "50% 100%" },
        { rotateX: 0, y: 0, opacity: 1, ease: "none", scrollTrigger: { trigger: el, start: "top 95%", end: "top 62%", scrub: 0.6 } },
      );
    });

    gsap.from(".rule", {
      rotateY: isRTL() ? -40 : 40, z: -80, opacity: 0.35, stagger: 0.04, ease: "power2.out",
      scrollTrigger: { trigger: "#rulesGrid", start: "top 85%", end: "top 35%", scrub: 0.6 },
    });

    gsap.from("#weights .w-bar span", {
      scaleX: 0, stagger: 0.12, duration: 1.1, ease: "power3.out",
      scrollTrigger: { trigger: "#weights", start: "top 85%" },
    });

    const ring = document.getElementById("ringArc");
    if (ring) {
      gsap.from(ring, {
        attr: { "stroke-dashoffset": Number(ring.dataset.full) }, duration: 1.6, ease: "power3.out",
        scrollTrigger: { trigger: ring, start: "top 85%" },
      });
    }

    document.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
      const target = Number(el.dataset.count);
      const counter = { v: target === 0 ? 4 : 0 };
      ScrollTrigger.create({
        trigger: el, start: "top 85%", once: true,
        onEnter: () => gsap.to(counter, {
          v: target, duration: 1.4, ease: "power2.out",
          onUpdate: () => { el.textContent = String(Math.round(counter.v)); },
        }),
      });
    });

    // Pinned horizontal walk through the pipeline on wide screens.
    // RTL content overflows to the left, so the track moves right; LTR moves left.
    const mm = gsap.matchMedia();
    mm.add("(min-width: 901px)", () => {
      const track = document.getElementById("stepsTrack");
      if (!track?.parentElement) return;
      const wrap = track.parentElement;
      const dist = () => Math.max(0, track.scrollWidth - wrap.clientWidth);
      const tl = gsap.timeline({
        scrollTrigger: { trigger: "#stepsPin", start: "center center", end: () => `+=${dist() + 300}`, pin: true, scrub: 0.8, invalidateOnRefresh: true },
      });
      tl.fromTo(track, { x: 0 }, { x: () => (isRTL() ? dist() : -dist()), ease: "none" }, 0)
        .fromTo("#stepRail", { width: "0%" }, { width: "100%", ease: "none" }, 0);
      gsap.utils.toArray<HTMLElement>(".step").forEach((step, k) => {
        tl.fromTo(step, { rotateY: k ? (isRTL() ? -18 : 18) : 0, transformPerspective: 1000 }, { rotateY: 0, ease: "none", duration: 0.3 }, k * 0.18);
      });
    });
  });

  return null;
}
