import Link from "next/link";
import type { Faq } from "./faq-data";

/** Întrebări frecvente: <details>/<summary> nativ, accesibil, fără JS. */
export function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="mk-faq">
      {items.map((f) => (
        <details key={f.q}>
          <summary>
            <span>{f.q}</span>
            <span aria-hidden className="mk-faq-sign">
              +
            </span>
          </summary>
          <div className="mk-faq-a">
            {f.a.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            {f.link ? (
              <p>
                <Link href={f.link.href} className="mk-link">
                  {f.link.label} →
                </Link>
              </p>
            ) : null}
          </div>
        </details>
      ))}
    </div>
  );
}
