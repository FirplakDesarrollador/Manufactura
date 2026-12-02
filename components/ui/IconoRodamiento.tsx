// Ícono de rodamiento (repuestos): aro exterior, aro interior y bolas entre ambos. Mismo trazo que los íconos lucide.
export default function IconoRodamiento({ size = 14, className = '' }: { size?: number; className?: string }) {
  const bolas = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4
    return { x: 12 + 6.25 * Math.cos(a), y: 12 + 6.25 * Math.sin(a) }
  })
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="2.5" />
      {bolas.map((b, i) => <circle key={i} cx={b.x.toFixed(2)} cy={b.y.toFixed(2)} r="1.3" fill="currentColor" stroke="none" />)}
    </svg>
  )
}
