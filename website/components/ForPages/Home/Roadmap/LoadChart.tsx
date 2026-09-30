// Illustrative load-test result: response time stays flat, then climbs past the safe limit.
const W = 360, H = 190, L = 44, R = 14, T = 16, B = 34;
const x = (users: number) => L + (users / 2000) * (W - L - R);
const y = (ms: number) => T + (1 - ms / 2000) * (H - T - B);
const CURVE: [number, number][] = [[0, 120], [300, 125], [600, 140], [900, 190], [1200, 320], [1400, 560], [1600, 980], [1800, 1560], [1950, 1950]];
const LIMIT = 1200;

function path(points: [number, number][]) {
  return points.map(([u, ms], i) => `${i ? "L" : "M"}${x(u).toFixed(1)} ${y(ms).toFixed(1)}`).join(" ");
}

export default function LoadChart({ users, latency, limit, example }: { users: string; latency: string; limit: string; example: string }) {
  const area = `${path(CURVE)} L${x(1950)} ${y(0)} L${x(0)} ${y(0)} Z`;
  return (
    <figure className="rm-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${example}: ${limit} ≈ ${LIMIT.toLocaleString("en")}`}>
        <defs>
          <linearGradient id="rmFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: "var(--lens)", stopOpacity: 0.28 }} />
            <stop offset="1" style={{ stopColor: "var(--lens)", stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        {[0, 500, 1000, 1500, 2000].map((ms) => (
          <line key={ms} x1={L} x2={W - R} y1={y(ms)} y2={y(ms)} className="rm-grid-line" />
        ))}
        {[0, 500, 1000, 1500, 2000].map((u) => (
          <text key={u} x={x(u)} y={H - 12} className="rm-tick" textAnchor="middle">{u ? `${u / 1000}k` : "0"}</text>
        ))}
        {[0, 1000, 2000].map((ms) => (
          <text key={ms} x={L - 8} y={y(ms) + 4} className="rm-tick" textAnchor="end">{ms ? `${ms / 1000}s` : "0"}</text>
        ))}
        <rect x={x(LIMIT)} y={T} width={W - R - x(LIMIT)} height={H - T - B} className="rm-danger" />
        <path d={area} fill="url(#rmFill)" />
        <path d={path(CURVE)} className="rm-curve" />
        <line x1={x(LIMIT)} x2={x(LIMIT)} y1={T} y2={H - B} className="rm-limit" />
        <circle cx={x(LIMIT)} cy={y(320)} r="5" className="rm-point" />
        <circle cx={x(LIMIT)} cy={y(320)} r="5" className="rm-point-pulse" />
      </svg>
      <figcaption>
        <span className="rm-legend"><i className="rm-sw-curve" />{latency}</span>
        <span className="rm-legend"><i className="rm-sw-limit" />{limit} ≈ <b className="ltr">1,200</b> {users}</span>
        <span className="rm-example">{example}</span>
      </figcaption>
    </figure>
  );
}
