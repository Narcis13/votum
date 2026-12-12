"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Logo } from "@/components/brand";
import { Avatar, Badge, Button, Caret, Drawer, Dropdown, cx, useToast } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { plural } from "@/lib/client/format";

import { ROLE_LABEL, type ShellRole } from "./roles";

export { ROLE_LABEL, type ShellRole };

export type ShellOrg = { id: string; name: string; role: ShellRole };

export type ShellBilling =
  | { kind: "trial"; daysLeft: number; totalDays: number; planName: string }
  | { kind: "trial-expired"; planName: string }
  | { kind: "past-due"; planName: string }
  | { kind: "active"; planName: string }
  | { kind: "free"; planName: string };

export type AppShellFrameProps = {
  user: { name: string; email: string };
  org: { id: string; name: string };
  role: ShellRole;
  /** Toate organizațiile utilizatorului (pentru comutator). */
  orgs: ShellOrg[];
  /** Funcționalitățile planului efectiv — itemii Pro primesc badge „PRO” dacă lipsesc. */
  features: { bulkSend: boolean; teams: boolean; api: boolean };
  billing: ShellBilling;
  children: ReactNode;
};

type NavItem = { href: string; label: string; pro?: keyof AppShellFrameProps["features"] };

const NAV_MAIN: NavItem[] = [
  { href: "/app", label: "Documente" },
  { href: "/app/templates", label: "Șabloane" },
  { href: "/app/bulk", label: "Trimitere în masă", pro: "bulkSend" },
  { href: "/app/team", label: "Echipă", pro: "teams" },
];
const NAV_SETTINGS: NavItem[] = [
  { href: "/app/settings", label: "Profil și securitate" },
  { href: "/app/settings/api", label: "API și webhooks", pro: "api" },
  { href: "/app/settings/billing", label: "Abonament" },
  { href: "/app/outbox", label: "Mesaje trimise" },
];
const ALL = [...NAV_MAIN, ...NAV_SETTINGS];

/** Itemul activ = cel cu cel mai lung href care se potrivește cu ruta curentă. */
function activeHref(pathname: string) {
  let best: string | null = null;
  for (const it of ALL) {
    if (pathname === it.href || pathname.startsWith(`${it.href}/`)) {
      if (!best || it.href.length > best.length) best = it.href;
    }
  }
  return best;
}

function NavLink({ item, active, locked, onNavigate }: { item: NavItem; active: boolean; locked: boolean; onNavigate?: () => void }) {
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex h-8 items-center justify-between gap-2 rounded-md px-2.5 text-base transition-colors duration-[120ms]",
        active ? "bg-accent-fill font-semibold text-accent" : "text-muted hover:bg-hover hover:text-text",
      )}
    >
      <span className="truncate">{item.label}</span>
      {locked && (
        <Badge tone={active ? "accent" : "neutral"} className="px-[5px] text-[9px]" title="Disponibil în planul Pro">
          Pro
        </Badge>
      )}
    </Link>
  );
}

function OrgSwitcher({ org, role, orgs }: Pick<AppShellFrameProps, "org" | "role" | "orgs">) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const body = (
    <>
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-base font-semibold leading-tight text-text">{org.name}</span>
        <span className="block truncate text-xs leading-tight text-muted">{ROLE_LABEL[role]}</span>
      </span>
      {orgs.length > 1 && (
        <span aria-hidden className="flex-none text-[10px] text-muted">
          {busy ? <span className="spinner" /> : <Caret />}
        </span>
      )}
    </>
  );
  const base = "flex w-full items-center gap-2 rounded-md border border-line px-2.5 py-[7px]";

  if (orgs.length <= 1) {
    return <div className="flex w-full items-center gap-2 px-2.5 py-1">{body}</div>;
  }

  async function switchTo(target: ShellOrg) {
    if (target.id === org.id) return;
    setBusy(true);
    try {
      await api("/api/account/switch-org", { json: { orgId: target.id } });
      router.refresh();
      toast.success(`Ai trecut la ${target.name}`);
    } catch (e) {
      toast.error("Nu am putut schimba organizația", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dropdown
      label="Organizații"
      minWidth="trigger"
      items={[
        { type: "label", label: "Organizațiile tale" },
        ...orgs.map((o) => ({
          key: o.id,
          label: o.name,
          meta: ROLE_LABEL[o.role],
          checked: o.id === org.id,
          onSelect: () => switchTo(o),
        })),
      ]}
      trigger={
        <button
          type="button"
          aria-label={`Organizația activă: ${org.name}. Schimbă organizația`}
          className={cx(base, "cursor-pointer transition-colors duration-[120ms] hover:border-line-strong hover:bg-hover")}
        >
          {body}
        </button>
      }
    />
  );
}

function PlanBlock({ billing, onNavigate }: { billing: ShellBilling; onNavigate?: () => void }) {
  let tone: "accent" | "warn" | "neutral" = "neutral";
  let line: ReactNode;
  let cta: string | null = null;
  switch (billing.kind) {
    case "trial":
      tone = "accent";
      line = (
        <>
          Trial {billing.planName} · <span className="num">{plural(billing.daysLeft, "zi rămasă", "zile rămase")}</span>
        </>
      );
      cta = "Alege un plan";
      break;
    case "trial-expired":
      tone = "warn";
      line = <>Trialul Pro a expirat · ești pe {billing.planName}</>;
      cta = "Alege un plan";
      break;
    case "past-due":
      tone = "warn";
      line = <>Plată restantă · plan {billing.planName}</>;
      cta = "Actualizează plata";
      break;
    case "active":
      line = <>Plan {billing.planName}</>;
      break;
    case "free":
      line = <>Plan {billing.planName} · gratuit</>;
      cta = "Vezi planurile";
      break;
  }
  if (billing.kind === "active") {
    return (
      <Link
        href="/app/settings/billing"
        onClick={onNavigate}
        className="flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text"
      >
        <span>Plan</span>
        <Badge tone="accent">{billing.planName}</Badge>
      </Link>
    );
  }
  return (
    <Link
      href="/app/settings/billing"
      onClick={onNavigate}
      className={cx(
        "group block rounded-md border px-2.5 py-2 transition-colors duration-[120ms]",
        tone === "warn" ? "border-warn/35 bg-warn-fill hover:border-warn/60" : "border-line hover:border-line-strong hover:bg-hover",
      )}
    >
      <span className={cx("block text-xs leading-snug", tone === "warn" ? "text-warn" : "text-text")}>{line}</span>
      {billing.kind === "trial" && (
        <span className="quota mt-1.5 block" aria-hidden>
          <span style={{ width: `${Math.max(4, (1 - billing.daysLeft / billing.totalDays) * 100)}%` }} />
        </span>
      )}
      {cta && (
        <span
          className={cx(
            "mt-1 block text-xs font-semibold",
            tone === "warn" ? "text-warn" : "text-accent group-hover:text-accent-hover",
          )}
        >
          {cta} <span aria-hidden>→</span>
        </span>
      )}
    </Link>
  );
}

function UserMenu({ user }: { user: AppShellFrameProps["user"] }) {
  const toast = useToast();
  async function logout() {
    try {
      await api("/api/auth/logout", { method: "POST", redirectOn401: false });
    } catch (e) {
      toast.error("Deconectarea nu a reușit", errorMessage(e));
      return;
    }
    window.location.assign("/login");
  }
  return (
    <Dropdown
      side="top"
      minWidth="trigger"
      label="Cont"
      items={[
        { label: "Profil și securitate", href: "/app/settings" },
        { label: "Ghid de utilizare", href: "/docs/ghid-semnare" },
        { label: "Documentație API", href: "/docs/api" },
        { type: "separator" },
        { label: "Deconectare", onSelect: logout },
      ]}
      trigger={
        <button
          type="button"
          aria-label={`Contul tău: ${user.name}`}
          className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors duration-[120ms] hover:bg-hover aria-expanded:bg-hover"
        >
          <Avatar name={user.name} size="md" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-semibold leading-tight">{user.name}</span>
            <span className="block truncate text-xs leading-tight text-muted">{user.email}</span>
          </span>
          <Caret direction="up" className="text-muted" />
        </button>
      }
    />
  );
}

function SidebarContent({
  props,
  pathname,
  onNavigate,
  onClose,
}: {
  props: AppShellFrameProps;
  pathname: string;
  onNavigate?: () => void;
  onClose?: () => void;
}) {
  const active = activeHref(pathname);
  const nav = (items: NavItem[]) => (
    <ul className="flex flex-col gap-px">
      {items.map((it) => (
        <li key={it.href}>
          <NavLink
            item={it}
            active={active === it.href}
            locked={Boolean(it.pro && !props.features[it.pro])}
            onNavigate={onNavigate}
          />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 flex-none items-center justify-between px-4">
        <Logo size="sm" href="/app" />
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Închide meniul"
            className="-mr-1.5 grid h-7 w-7 cursor-pointer place-items-center rounded-md text-[11px] text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text"
          >
            ✕
          </button>
        )}
      </div>
      <div className="flex flex-none flex-col gap-2.5 px-3 pb-3 pt-1">
        <OrgSwitcher org={props.org} role={props.role} orgs={props.orgs} />
        <Button variant="primary" href="/app/new" block onClick={onNavigate}>
          Trimite la semnat
        </Button>
      </div>
      <nav aria-label="Navigare principală" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {nav(NAV_MAIN)}
        <div className="eyebrow mb-1.5 mt-5 px-2.5 text-[10px]">Setări</div>
        {nav(NAV_SETTINGS)}
      </nav>
      <div className="flex flex-none flex-col gap-2 border-t border-line px-3 pb-3 pt-3">
        <PlanBlock billing={props.billing} onNavigate={onNavigate} />
        <UserMenu user={props.user} />
      </div>
    </div>
  );
}

/**
 * Cadrul zonei autentificate: rail fix 208px pe desktop (≥768px), bară sus + sertar pe mobil.
 * Conținutul paginii: max 1120px, padding adaptiv. Pagina începe cu <PageHeader>.
 */
export function AppShellFrame(props: AppShellFrameProps) {
  const pathname = usePathname() ?? "/app";
  const [menuOpen, setMenuOpen] = useState(false);
  const close = () => setMenuOpen(false);

  return (
    <div className="flex min-h-screen w-full flex-col md:pl-[208px]">
      <a href="#main" className="skip-link">
        Sari la conținut
      </a>

      <aside
        aria-label="Bara laterală"
        className="fixed inset-y-0 left-0 z-30 hidden w-[208px] border-r border-line bg-elev md:block"
      >
        <SidebarContent props={props} pathname={pathname} />
      </aside>

      <header className="sticky top-0 z-30 flex h-12 flex-none items-center justify-between gap-3 border-b border-line bg-bg px-4 md:hidden">
        <Logo size="sm" href="/app" />
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setMenuOpen(true)}
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            className="text-text"
          >
            Meniu
          </Button>
        </div>
      </header>
      <Drawer open={menuOpen} onClose={close} side="left" width={288} ariaLabel="Meniu">
        <SidebarContent props={props} pathname={pathname} onNavigate={close} onClose={close} />
      </Drawer>

      <main id="main" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-[1120px] flex-1 px-4 pb-16 pt-6 outline-none sm:px-6 md:px-8 md:pt-8">
        {props.children}
      </main>
    </div>
  );
}
