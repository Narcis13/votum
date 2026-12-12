import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand";
import { cx } from "@/components/ui/cx";
import type { SignSession } from "./types";

/** Antetul paginii de semnare: marca (fără link — nu scoatem omul din flux) + insigna de test. */
export function SignHeader({ testMode, right }: { testMode?: boolean; right?: ReactNode }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
        <Logo size="sm" href={null} />
        <div className="flex items-center gap-2">
          {testMode && (
            <span className="badge badge-warn" title="Plic de test: documentul final poartă filigranul TEST">
              Test
            </span>
          )}
          {right}
        </div>
      </div>
    </header>
  );
}

/** O linie onestă despre DeAcord, la finalul fluxului. */
export function AboutLine({ className }: { className?: string }) {
  return (
    <p className={cx("text-[13px] leading-relaxed text-faint", className)}>
      DeAcord este o platformă românească de semnătură electronică. Semnezi din browser, fără cont.{" "}
      <Link href="/" target="_top" className="link whitespace-nowrap">
        Despre DeAcord →
      </Link>
    </p>
  );
}

/** Lista semnatarilor (doar nume și status — API-ul nu expune contacte). */
export function SignerList({ session }: { session: SignSession }) {
  const signers = [...session.signers].sort((a, b) => a.orderIndex - b.orderIndex);
  const sequential = session.envelope.signingOrder === "sequential";
  const pending = signers.filter((s) => s.status !== "signed" && s.status !== "declined");
  const currentOrder = pending.length ? Math.min(...pending.map((s) => s.orderIndex)) : -1;
  if (!signers.length) return null;
  return (
    <ol className="flex flex-col divide-y divide-line rounded-lg border border-line" aria-label="Semnatari">
      {signers.map((s, i) => {
        const status =
          s.status === "signed"
            ? { text: "✓ a semnat", cls: "text-ok" }
            : s.status === "declined"
              ? { text: "a refuzat", cls: "text-danger" }
              : sequential && s.orderIndex === currentOrder && session.envelope.status === "sent"
                ? { text: s.isYou ? "e rândul tău" : "semnează acum", cls: "text-accent" }
                : { text: sequential ? "așteaptă" : "nu a semnat încă", cls: "text-muted" };
        return (
          <li key={i} className="flex min-h-12 items-center gap-3 px-3 py-2.5 text-[15px]">
            {sequential && <span className="num w-5 flex-none text-center text-[13px] text-faint">{i + 1}.</span>}
            <span className="min-w-0 flex-1 truncate">
              {s.name}
              {s.isYou && <span className="text-muted"> (tu)</span>}
            </span>
            <span className={cx("flex-none text-[14px]", status.cls)}>{status.text}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Container centrat pentru ecranele de stare. */
export function StateCard({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <main
      id="continut"
      className="mx-auto flex w-full max-w-[560px] flex-1 flex-col gap-6 px-4 pb-[max(32px,env(safe-area-inset-bottom))] pt-8 sm:px-6 sm:pt-14"
      data-testid={testId}
    >
      {children}
    </main>
  );
}

/** „Ana Demo · Demo SRL” */
export function senderLabel(session: SignSession) {
  const s = session.envelope.sender;
  return s.organization && s.organization !== s.name ? `${s.name} · ${s.organization}` : s.name;
}
