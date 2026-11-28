"use client";

import { useEffect, useRef } from "react";

/**
 * Decorative fixed layer behind every screen (furrow waves + thread nodes).
 * Purely presentational: aria-hidden, pointer-events none, gentle parallax.
 */
export function BackgroundLayer() {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const offset = -Math.min(window.scrollY * 0.08, 110);
      svg.style.transform = `translate3d(0, ${offset}px, 0)`;
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="bg-layer" aria-hidden="true">
      <svg ref={svgRef} viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" focusable="false">
        {/* Two large flat circles off the corners (RTL: Sage top inline-end, Sand bottom inline-start). */}
        <circle cx="-70" cy="-60" r="290" fill="#AAB883" opacity=".16" />
        <circle cx="1510" cy="960" r="330" fill="#CCBF9D" opacity=".22" />

        {/* Upper furrows */}
        <path d="M-40 150C260 96 520 206 820 152s470-40 700 24" fill="none" stroke="#CCBF9D" strokeWidth="1.2" opacity=".55" />
        <path d="M-40 236C280 186 540 288 840 238s450-30 680 30" fill="none" stroke="#CCBF9D" strokeWidth="1.2" opacity=".45" />

        {/* Lower furrows */}
        <path d="M-40 520C240 462 520 574 820 518s470-42 700 26" fill="none" stroke="#CCBF9D" strokeWidth="1.2" opacity=".55" />
        <path d="M-40 596C260 542 540 648 840 596s450-34 680 30" fill="none" stroke="#CCBF9D" strokeWidth="1.2" opacity=".5" />
        <path d="M-40 672C240 618 540 724 840 670s460-36 680 28" fill="none" stroke="#CCBF9D" strokeWidth="1.2" opacity=".45" />
        <path d="M-40 748C280 698 540 800 840 748s450-30 680 30" fill="none" stroke="#CCBF9D" strokeWidth="1.2" opacity=".4" />
        <path d="M-40 824C240 772 560 872 860 818s440-28 660 26" fill="none" stroke="#CCBF9D" strokeWidth="1.2" opacity=".35" />
        <path d="M-40 896C300 848 560 940 880 892s420-24 620 22" fill="none" stroke="#CCBF9D" strokeWidth="1.2" opacity=".3" />

        {/* Thread nodes */}
        <circle cx="352" cy="176" r="5" fill="#467048" opacity=".3" />
        <circle cx="884" cy="546" r="6" fill="#DEAE48" opacity=".55" />
        <circle cx="1188" cy="646" r="5" fill="#467048" opacity=".3" />
        <circle cx="266" cy="712" r="6" fill="#DEAE48" opacity=".55" />
        <circle cx="1042" cy="792" r="5" fill="#467048" opacity=".3" />
      </svg>
    </div>
  );
}
