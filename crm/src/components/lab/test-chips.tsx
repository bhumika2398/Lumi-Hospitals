import Link from "next/link"

/** Test names as separate tags, so a long list reads at a glance instead of as one comma-run line. */
export function TestChips({ items }: { items: (string | { name: string; href?: string; note?: string })[] }) {
  return (
    <ul className="lab-chips">
      {items.map((item, i) => {
        const t = typeof item === "string" ? { name: item } : item
        return (
          <li key={`${t.name}-${i}`}>
            {"href" in t && t.href ? (
              <Link href={t.href} onClick={(e) => e.stopPropagation()} className="hover:underline">{t.name}</Link>
            ) : (
              t.name
            )}
            {"note" in t && t.note && <span className="lab-chip-note">{t.note}</span>}
          </li>
        )
      })}
    </ul>
  )
}
