import Link from "next/link";
import { Logo } from "./brand";
import { LogoutButton } from "./logout-button";

export function AppShell({
  userName,
  children,
}: {
  userName: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-line/80 bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 md:px-8">
          <div className="flex items-center gap-8">
            <Logo />
            <nav className="hidden gap-5 text-sm text-ink-soft md:flex">
              <Link href="/app" className="hover:text-ink">
                Documente
              </Link>
              <Link href="/app/new" className="hover:text-ink">
                Trimite la semnat
              </Link>
              <Link href="/docs/ghid-semnare" className="hover:text-ink">
                Ghid
              </Link>
              <Link href="/docs/api" className="hover:text-ink">
                API
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-muted sm:inline">{userName}</span>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-5 py-8 md:px-8">{children}</main>
    </div>
  );
}
