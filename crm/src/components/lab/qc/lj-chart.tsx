export type LjPoint = { label: string; sdi: number; violated: boolean; warned: boolean }

/** Levey–Jennings chart. y is SDI scaled to concentration: SDI × SD + mean. */
export function LjChart({ points, mean, sd, unit }: { points: LjPoint[]; mean: number; sd: number; unit: string }) {
  const W = 760, H = 320, L = 56, R = 60, T = 14, B = 34
  const x = (i: number) => L + (points.length > 1 ? (i / (points.length - 1)) * (W - L - R) : (W - L - R) / 2)
  const y = (z: number) => T + ((3.6 - z) / 7.2) * (H - T - B)
  const val = (z: number) => (mean + z * sd).toFixed(2)
  const lines = [
    { z: 0, c: "#16a34a", d: "", t: "mean" },
    ...[1, 2, 3].flatMap((k) => [k, -k].map((z) => ({ z, c: k === 1 ? "#9ca3af" : k === 2 ? "#d97706" : "#dc2626", d: "4 3", t: `${z > 0 ? "+" : "−"}${k}SD` }))),
  ]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-4xl rounded-lg border bg-background" role="img" aria-label="Levey-Jennings chart">
      {lines.map((l) => (
        <g key={l.t}>
          <line x1={L} x2={W - R} y1={y(l.z)} y2={y(l.z)} stroke={l.c} strokeDasharray={l.d} strokeWidth={l.z === 0 ? 1.5 : 1} />
          <text x={W - R + 4} y={y(l.z) + 3} fontSize="10" fill={l.c}>{l.t}</text>
          <text x={L - 4} y={y(l.z) + 3} fontSize="10" textAnchor="end" fill="#6b7280">{val(l.z)}</text>
        </g>
      ))}
      <polyline fill="none" stroke="#2563eb" strokeWidth="1.2" points={points.map((p, i) => `${x(i)},${y(Math.max(-3.6, Math.min(3.6, p.sdi)))}`).join(" ")} />
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(Math.max(-3.6, Math.min(3.6, p.sdi)))} r="4" fill={p.violated ? "#dc2626" : p.warned ? "#d97706" : "#2563eb"}>
          <title>{`${p.label}: SDI ${p.sdi.toFixed(2)}`}</title>
        </circle>
      ))}
      {points.map((p, i) => (points.length <= 15 || i % 3 === 0) && (
        <text key={`x${i}`} x={x(i)} y={H - B + 14} fontSize="9" textAnchor="middle" fill="#6b7280">{i + 1}</text>
      ))}
      <text x={(L + W - R) / 2} y={H - 4} fontSize="10" textAnchor="middle" fill="#6b7280">Run order (oldest → newest)</text>
      <text x={12} y={H / 2} fontSize="10" textAnchor="middle" fill="#6b7280" transform={`rotate(-90 12 ${H / 2})`}>Value{unit ? ` (${unit})` : ""}</text>
    </svg>
  )
}
