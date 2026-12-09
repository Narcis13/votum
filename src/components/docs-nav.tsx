import Link from "next/link";
import { Logo } from "./brand";

const links = [
  { href: "/docs", label: "Prezentare" },
  { href: "/docs/ghid-semnare", label: "Ghid semnare" },
  { href: "/docs/api", label: "API" },
  { href: "/verify", label: "Verifică" },
];

export function DocsHeader({ active }: { active?: string }) {
  return (
    <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
      <Logo />
      <nav className="flex flex-wrap items-center gap-2 text-sm">
        {links.map((l) => {
          const on = active === l.href;
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`rounded-full px-3 py-1.5 transition ${
                on
                  ? "bg-ink text-white"
                  : "bg-white/70 text-ink-soft hover:bg-white"
              }`}
            >
              {l.label}
            </Link>
          );
        })}
        <Link href="/app" className="btn-ghost focus-ring ml-1 px-3 py-1.5">
          Aplicație
        </Link>
      </nav>
    </header>
  );
}
