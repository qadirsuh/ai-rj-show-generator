import { useMemo, type CSSProperties } from "react";

/** Twinkling night-sky stars behind the whole app (same look as /agent-flow). Decorative only. */
export function Starfield({ count = 90 }: { count?: number }) {
  const stars = useMemo(
    () =>
      Array.from({ length: count }, () => {
        const size = Math.random() < 0.85 ? 1 + Math.random() * 1.2 : 2 + Math.random() * 1.5;
        return {
          left: `${Math.random() * 100}%`,
          top: `${Math.random() * 100}%`,
          size,
          opacity: (0.25 + Math.random() * 0.6).toFixed(2),
          duration: `${(3 + Math.random() * 5).toFixed(1)}s`,
          delay: `-${(Math.random() * 6).toFixed(1)}s`,
        };
      }),
    [count]
  );

  return (
    <div className="app-stars" aria-hidden="true">
      {stars.map((s, i) => (
        <span
          key={i}
          className="app-star"
          style={
            {
              left: s.left,
              top: s.top,
              width: s.size,
              height: s.size,
              "--o": s.opacity,
              "--d": s.duration,
              "--delay": s.delay,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
