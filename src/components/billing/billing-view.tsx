"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  Message,
  QuotaBar,
  SegmentedControl,
  Skeleton,
  cx,
  useToast,
} from "@/components/ui";
import { LoadError } from "@/components/account/shared";
import { useResource } from "@/components/account/use-resource";
import { ApiError, api, errorMessage } from "@/lib/client/api";
import { daysUntil, formatDate, formatNumber, formatRon, plural } from "@/lib/client/format";

/* ------------------------------------------------------------------ tipuri */

type PlanId = "personal" | "business" | "pro" | "enterprise";
type Cycle = "monthly" | "yearly";

type Plan = {
  id: PlanId;
  name: string;
  tagline: string;
  priceMonthly: number | null;
  priceYearly: number | null;
  limits: {
    envelopesPerMonth: number | null;
    signersPerEnvelope: number;
    documentsPerEnvelope: number;
    maxFileMb: number;
    templates: number | null;
    apiSendsIncluded: number;
  };
  features: Record<FeatureKey, boolean>;
};

type FeatureKey =
  | "signingOrder"
  | "smsWhatsapp"
  | "advancedSignature"
  | "bulkSend"
  | "teams"
  | "api"
  | "webhooks"
  | "editAfterSend"
  | "tags"
  | "branding"
  | "prioritySupport";

type Usage = {
  envelopesThisMonth: number;
  apiSendsThisMonth: number;
  templates: number;
  members: number;
  pendingInvitations: number;
  seats: number;
  limits: { envelopesPerMonth: number | null; apiSendsIncluded: number; templates: number | null };
  apiOverage: number;
};

type Current = {
  plan: PlanId;
  planStatus: "trialing" | "active" | "past_due" | "canceled" | "free" | string;
  billingCycle: Cycle | null;
  seats: number;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  hasSubscription: boolean;
  hasCustomer: boolean;
};

type Billing = {
  mode: "dev" | "stripe" | "disabled";
  plans: Plan[];
  current: Current;
  effectivePlan: PlanId;
  usage: Usage;
  trialDays: number;
  apiOverageRon: number;
  contactEmail: string;
  canManage: boolean;
};

const ORDER: PlanId[] = ["personal", "business", "pro", "enterprise"];

const FEATURE_LABEL: Record<FeatureKey, string> = {
  signingOrder: "Ordine de semnare",
  smsWhatsapp: "Invitații prin SMS și WhatsApp",
  advancedSignature: "Semnătură avansată cu cod OTP",
  bulkSend: "Trimitere în masă",
  teams: "Echipe și roluri",
  api: "API",
  webhooks: "Webhook-uri",
  editAfterSend: "Modificare după trimitere",
  tags: "Etichete pe documente",
  branding: "Branding propriu",
  prioritySupport: "Suport prioritar",
};

/** Ce pierzi concret, formulat pentru confirmare. */
const FEATURE_LOSS: Partial<Record<FeatureKey, string>> = {
  signingOrder: "Semnatarii nu mai pot fi puși să semneze pe rând.",
  smsWhatsapp: "Semnatarii pot fi invitați doar prin email sau link.",
  advancedSignature: "Plicurile noi nu mai pot cere semnătură avansată cu cod OTP.",
  bulkSend: "Trimiterea în masă nu mai e disponibilă.",
  teams: "Nu mai poți invita colegi noi în organizație.",
  api: "Cheile API vor răspunde cu 402 până revii la un plan cu API.",
  webhooks: "Nu mai poți crea sau modifica webhook-uri.",
  editAfterSend: "Plicurile trimise nu mai pot fi modificate.",
  tags: "Nu mai poți adăuga etichete pe documente.",
  branding: "Emailurile și pagina de semnare revin la aspectul DeAcord.",
  prioritySupport: "Suportul revine la timpii de răspuns standard.",
};

const KEY_FEATURES: FeatureKey[] = ["signingOrder", "smsWhatsapp", "advancedSignature", "bulkSend", "teams", "api", "branding"];

function unitPrice(p: Plan, cycle: Cycle) {
  return cycle === "yearly" ? p.priceYearly : p.priceMonthly;
}

function rank(id: PlanId) {
  return ORDER.indexOf(id);
}

function lossesFor(from: Plan, to: Plan, usage: Usage): string[] {
  const out: string[] = [];
  const l = to.limits;
  if (l.envelopesPerMonth != null && (from.limits.envelopesPerMonth == null || from.limits.envelopesPerMonth > l.envelopesPerMonth)) {
    out.push(`Cel mult ${plural(l.envelopesPerMonth, "plic", "plicuri")} pe lună (luna aceasta ai trimis ${formatNumber(usage.envelopesThisMonth)}).`);
  }
  if (l.templates != null && (from.limits.templates == null || from.limits.templates > l.templates)) {
    out.push(
      `Cel mult ${plural(l.templates, "șablon activ", "șabloane active")}${usage.templates > l.templates ? ` — ai ${formatNumber(usage.templates)}; nu mai poți crea altele` : ""}.`,
    );
  }
  if (l.signersPerEnvelope < from.limits.signersPerEnvelope) out.push(`Cel mult ${plural(l.signersPerEnvelope, "semnatar", "semnatari")} pe plic.`);
  if (l.documentsPerEnvelope < from.limits.documentsPerEnvelope) out.push(`Cel mult ${plural(l.documentsPerEnvelope, "document", "documente")} pe plic.`);
  if (l.maxFileMb < from.limits.maxFileMb) out.push(`Fișiere de cel mult ${l.maxFileMb} MB.`);
  for (const k of Object.keys(FEATURE_LOSS) as FeatureKey[]) {
    if (from.features[k] && !to.features[k]) out.push(FEATURE_LOSS[k]!);
  }
  return out;
}

/* ---------------------------------------------------------------- pagina */

export function BillingView({ checkout }: { checkout: "success" | "cancel" | null }) {
  const router = useRouter();
  const toast = useToast();
  const res = useResource<Billing>("/api/account/billing");
  const [banner, setBanner] = useState(checkout);
  const handled = useRef(false);
  const reloadBilling = res.reload;

  useEffect(() => {
    if (!checkout || handled.current) return;
    handled.current = true;
    if (checkout === "success") toast.success("Plata a fost confirmată", "Abonamentul se activează în câteva secunde.");
    else toast.info("Plata a fost anulată", "Nu s-a perceput nimic.");
    router.replace("/app/settings/billing", { scroll: false });
    if (checkout === "success") {
      // webhook-ul Stripe poate ajunge cu o mică întârziere
      const t = setTimeout(() => {
        void reloadBilling();
        router.refresh();
      }, 2500);
      return () => clearTimeout(t);
    }
  }, [checkout, router, toast, reloadBilling]);

  const b = res.data;

  return (
    <div className="flex flex-col gap-6">
      {banner === "success" && (
        <Message tone="ok" title="Plata a fost confirmată" onDismiss={() => setBanner(null)}>
          Mulțumim! Abonamentul se activează imediat ce procesatorul de plăți confirmă tranzacția — de obicei în câteva secunde.
        </Message>
      )}
      {banner === "cancel" && (
        <Message tone="info" title="Plata a fost anulată" onDismiss={() => setBanner(null)}>
          Nu s-a perceput nimic, iar planul a rămas neschimbat.
        </Message>
      )}

      {res.loading ? (
        <BillingSkeleton />
      ) : res.error && !b ? (
        <LoadError error={res.error} onRetry={res.reload} what="abonamentul" />
      ) : b ? (
        <BillingBody
          b={b}
          onChanged={async () => {
            await res.reload();
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function BillingSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Se încarcă abonamentul">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card flex h-[212px] flex-col gap-3 p-4">
          <Skeleton width="30%" height={11} />
          <Skeleton width="45%" height={24} />
          <Skeleton width="60%" height={12} />
        </div>
        <div className="card flex h-[212px] flex-col gap-4 p-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={22} />
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card h-[380px] p-4">
            <Skeleton width="40%" height={14} />
          </div>
        ))}
      </div>
    </div>
  );
}

function statusBadge(c: Current, effective: PlanId) {
  if (c.planStatus === "trialing") {
    return effective === "personal" ? <Badge tone="warn">Perioadă de probă încheiată</Badge> : <Badge tone="accent">Perioadă de probă</Badge>;
  }
  if (c.planStatus === "active") return <Badge tone="ok">Activ</Badge>;
  if (c.planStatus === "past_due") return <Badge tone="warn">Plată restantă</Badge>;
  if (c.planStatus === "canceled") return <Badge>Anulat</Badge>;
  return <Badge>Gratuit</Badge>;
}

function BillingBody({ b, onChanged }: { b: Billing; onChanged: () => Promise<void> }) {
  const toast = useToast();
  const { current, usage } = b;
  const plans = Object.fromEntries(b.plans.map((p) => [p.id, p])) as Record<PlanId, Plan>;
  const effective = plans[b.effectivePlan] ?? plans.personal;
  const stored = plans[current.plan] ?? plans.personal;
  const minSeats = Math.max(1, usage.members + usage.pendingInvitations);
  const [cycle, setCycle] = useState<Cycle>(current.billingCycle ?? "monthly");
  const [seats, setSeats] = useState(Math.max(current.seats, minSeats));
  const [seatsError, setSeatsError] = useState<string | null>(null);
  const [busy, setBusy] = useState<PlanId | "cancel" | "portal" | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ to: Plan } | "cancel" | null>(null);

  const trialing = current.planStatus === "trialing";
  const trialLeft = current.trialEndsAt ? daysUntil(current.trialEndsAt) : 0;
  const trialExpired = trialing && b.effectivePlan === "personal";
  const paidActive = current.plan !== "personal" && (current.planStatus === "active" || current.planStatus === "past_due");

  async function change(to: Plan) {
    setBusy(to.id);
    setSeatsError(null);
    setUnavailable(null);
    try {
      const body = to.id === "personal" ? { plan: to.id } : { plan: to.id, cycle, seats };
      const out = await api<{ mode: string; url?: string; updated?: boolean; downgraded?: boolean }>("/api/account/billing/change", { json: body });
      if (out.url) {
        window.location.assign(out.url);
        return;
      }
      if (out.downgraded) toast.success("Ai trecut la Personal", "Planul gratuit se aplică de acum.");
      else
        toast.success(
          `Ai trecut la ${to.name}`,
          `${cycle === "yearly" ? "Anual" : "Lunar"} · ${plural(seats, "loc", "locuri")}${out.mode === "dev" ? " · mod dezvoltare, fără plată reală" : ""}`,
        );
      await onChanged();
    } catch (e) {
      if (e instanceof ApiError && e.code === "seats_below_members") setSeatsError(e.message);
      else if (e instanceof ApiError && (e.status === 503 || e.code === "billing_unavailable")) setUnavailable(e.message);
      else toast.error("Nu am putut schimba planul", errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function portal() {
    setBusy("portal");
    try {
      const out = await api<{ url: string }>("/api/account/billing/portal", { method: "POST" });
      window.location.assign(out.url);
    } catch (e) {
      toast.error("Nu am putut deschide portalul", errorMessage(e));
      setBusy(null);
    }
  }

  const currentPrice = unitPrice(stored, current.billingCycle ?? "monthly");

  return (
    <>
      {b.mode === "dev" && (
        <Message tone="info" title="Mod dezvoltare — fără plată reală">
          Stripe nu este configurat pe acest server, așa că schimbările de plan se aplică imediat, fără card.
        </Message>
      )}
      {b.mode === "disabled" && (
        <Message tone="warn" title="Plata online nu este configurată încă">
          Scrie-ne la{" "}
          <a className="link" href={`mailto:${b.contactEmail}`}>
            {b.contactEmail}
          </a>{" "}
          și activăm abonamentul manual. Trecerea la Personal funcționează oricând.
        </Message>
      )}
      {unavailable && (
        <Message tone="warn" title="Schimbarea nu se poate face online" onDismiss={() => setUnavailable(null)}>
          {unavailable}
        </Message>
      )}
      {current.planStatus === "past_due" && (
        <Message
          tone="warn"
          title="Ultima plată nu a reușit"
          action={
            b.mode === "stripe" && current.hasCustomer && b.canManage ? (
              <Button size="sm" onClick={portal} loading={busy === "portal"}>
                Actualizează plata
              </Button>
            ) : undefined
          }
        >
          Actualizează metoda de plată ca să păstrezi funcțiile planului {stored.name}.
        </Message>
      )}
      {trialExpired && (
        <Message tone="warn" title={`Perioada de probă ${stored.name} s-a încheiat`}>
          Organizația funcționează acum pe planul Personal. Alege un plan ca să recapeți echipa, API-ul și trimiterea în masă.
        </Message>
      )}
      {!b.canManage && (
        <Message tone="info">Doar proprietarul sau un administrator al organizației poate schimba planul. Tu vezi planul și consumul.</Message>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Plan curent */}
        <section className="card flex flex-col" aria-labelledby="current-plan">
          <div className="flex-1 p-4">
            <div className="eyebrow">Planul curent</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              <h2 id="current-plan" className="text-2xl font-bold leading-tight tracking-[-0.015em]" data-testid="current-plan-name">
                {trialExpired ? effective.name : stored.name}
              </h2>
              {statusBadge(current, b.effectivePlan)}
            </div>
            <p className="mt-1 text-sm text-muted">{(trialExpired ? effective : stored).tagline}</p>

            {trialing && !trialExpired && (
              <div className="mt-4">
                <QuotaBar
                  value={b.trialDays - trialLeft}
                  max={b.trialDays}
                  label="Perioadă de probă"
                  valueLabel={`${plural(trialLeft, "zi rămasă", "zile rămase")} · până pe ${formatDate(current.trialEndsAt!, { withYear: false })}`}
                  warnAt={0.75}
                />
                <p className="mt-2 text-xs text-muted">La final treci automat pe Personal (gratuit), dacă nu alegi un plan. Nu îți cerem cardul.</p>
              </div>
            )}

            {paidActive && (
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                <div>
                  <dt className="eyebrow">Facturare</dt>
                  <dd className="mt-0.5">{current.billingCycle === "yearly" ? "Anuală" : "Lunară"}</dd>
                </div>
                <div>
                  <dt className="eyebrow">Locuri</dt>
                  <dd className="num mt-0.5">{current.seats}</dd>
                </div>
                <div>
                  <dt className="eyebrow">{current.billingCycle === "yearly" ? "Total pe an" : "Total pe lună"}</dt>
                  <dd className="num mt-0.5">
                    {currentPrice != null
                      ? formatRon(currentPrice * current.seats * (current.billingCycle === "yearly" ? 12 : 1))
                      : "ofertă"}
                  </dd>
                </div>
                {current.currentPeriodEnd && (
                  <div className="col-span-2 sm:col-span-3">
                    <dt className="eyebrow">Următoarea reînnoire</dt>
                    <dd className="mt-0.5">{formatDate(current.currentPeriodEnd, { style: "long" })}</dd>
                  </div>
                )}
              </dl>
            )}
            {current.plan === "personal" && !trialing && (
              <p className="mt-4 text-sm text-muted">Gratuit, fără card. Treci oricând la un plan plătit pentru documente nelimitate.</p>
            )}
          </div>
          {(b.mode === "stripe" && current.hasCustomer && b.canManage) && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
              <span className="text-xs text-muted">Facturi, card și date de facturare, în portalul Stripe.</span>
              <Button size="sm" onClick={portal} loading={busy === "portal"}>
                Facturi și plată
              </Button>
            </div>
          )}
        </section>

        {/* Consum */}
        <section className="card p-4" aria-labelledby="usage-title">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="usage-title" className="text-md font-semibold">
              Consumul lunii
            </h2>
            <span className="text-xs text-muted">se resetează pe 1, ora României</span>
          </div>
          <div className="mt-4 flex flex-col gap-4">
            <QuotaBar label="Plicuri trimise" value={usage.envelopesThisMonth} max={usage.limits.envelopesPerMonth} />
            <QuotaBar
              label="Trimiteri prin API"
              value={usage.apiSendsThisMonth}
              max={usage.limits.apiSendsIncluded > 0 ? usage.limits.apiSendsIncluded : null}
              valueLabel={
                usage.limits.apiSendsIncluded > 0
                  ? `${formatNumber(usage.apiSendsThisMonth)} / ${formatNumber(usage.limits.apiSendsIncluded)} incluse`
                  : usage.apiSendsThisMonth > 0
                    ? formatNumber(usage.apiSendsThisMonth)
                    : "neincluse în plan"
              }
              warnAt={0.9}
            />
            {usage.apiOverage > 0 && (
              <p className="-mt-2 text-xs text-warn">
                {plural(usage.apiOverage, "trimitere", "trimiteri")} peste cele incluse · {formatRon(usage.apiOverage * b.apiOverageRon)} facturați separat
              </p>
            )}
            <QuotaBar label="Șabloane active" value={usage.templates} max={usage.limits.templates} />
            <QuotaBar
              label="Locuri folosite"
              value={usage.members + usage.pendingInvitations}
              max={usage.seats}
              valueLabel={`${usage.members + usage.pendingInvitations} / ${usage.seats}${usage.pendingInvitations ? ` (${plural(usage.pendingInvitations, "invitație", "invitații")})` : ""}`}
            />
          </div>
        </section>
      </div>

      {/* Alegerea planului */}
      <section aria-labelledby="plans-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 id="plans-title" className="text-lg font-semibold">
              {b.canManage ? "Schimbă planul" : "Planuri"}
            </h2>
            <p className="mt-0.5 text-sm text-muted">Prețuri în RON, fără TVA, per utilizator. Schimbi sau renunți oricând.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl
              label="Ciclu de facturare"
              value={cycle}
              onValueChange={(v) => setCycle(v as Cycle)}
              options={[
                { value: "monthly", label: "Lunar" },
                { value: "yearly", label: "Anual · −20%" },
              ]}
            />
            <SeatsStepper value={seats} min={minSeats} onChange={(n) => { setSeats(n); setSeatsError(null); }} disabled={!b.canManage} />
          </div>
        </div>
        {seatsError ? (
          <p className="text-xs text-danger" role="alert">{seatsError}</p>
        ) : (
          <p className="text-xs text-muted">
            {plural(usage.members, "membru", "membri")}
            {usage.pendingInvitations ? ` și ${plural(usage.pendingInvitations, "invitație", "invitații")} în așteptare` : ""} · minimum {plural(minSeats, "loc", "locuri")} pe planurile plătite.
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="plan-cards">
          {b.plans.map((p) => (
            <PlanCard
              key={p.id}
              plan={p}
              cycle={cycle}
              seats={seats}
              b={b}
              busy={busy === p.id}
              disabled={busy !== null}
              onChoose={() => {
                if (rank(p.id) < rank(b.effectivePlan) || p.id === "personal") setConfirm({ to: p });
                else void change(p);
              }}
            />
          ))}
        </div>
      </section>

      {paidActive && b.canManage && (
        <section className="flex flex-col gap-3 rounded-lg border border-line px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold">Anulează abonamentul</h2>
            <p className="mt-0.5 text-sm text-muted">
              {b.mode === "stripe"
                ? `Rămâi pe ${stored.name} până la finalul perioadei plătite${current.currentPeriodEnd ? ` (${formatDate(current.currentPeriodEnd)})` : ""}, apoi treci pe Personal.`
                : "Treci pe planul Personal (gratuit). Documentele și jurnalele de audit rămân."}
            </p>
          </div>
          <Button variant="danger" size="sm" className="flex-none self-start sm:self-auto" onClick={() => setConfirm("cancel")}>
            Anulează abonamentul
          </Button>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={
          confirm === "cancel"
            ? "Anulezi abonamentul?"
            : confirm
              ? `Treci la ${confirm.to.name}?`
              : ""
        }
        description={
          confirm === "cancel"
            ? b.mode === "stripe"
              ? `Abonamentul rămâne activ până pe ${current.currentPeriodEnd ? formatDate(current.currentPeriodEnd) : "finalul perioadei"}. După aceea:`
              : "Treci imediat pe Personal. De acum:"
            : confirm
              ? "Documentele trimise, semnate și jurnalele de audit rămân neatinse. Se schimbă doar ce poți face de acum:"
              : undefined
        }
        confirmLabel={confirm === "cancel" ? "Anulează abonamentul" : confirm ? `Treci la ${confirm.to.name}` : "Confirmă"}
        onConfirm={async () => {
          if (confirm === "cancel") {
            const out = await api<{ cancelAtPeriodEnd: boolean }>("/api/account/billing/cancel", { method: "POST" });
            toast.success(out.cancelAtPeriodEnd ? "Abonamentul se va încheia la finalul perioadei" : "Abonament anulat", out.cancelAtPeriodEnd ? undefined : "Ești acum pe planul Personal.");
            await onChanged();
          } else if (confirm) {
            await change(confirm.to);
          }
        }}
      >
        <ConsequenceList items={lossesFor(effective, confirm === "cancel" ? plans.personal : confirm ? confirm.to : effective, usage)} />
      </ConfirmDialog>
    </>
  );
}

function ConsequenceList({ items }: { items: string[] }) {
  if (items.length === 0) return <p className="text-sm text-muted">Nu pierzi nicio funcție pe care o folosești acum.</p>;
  return (
    <ul className="flex flex-col gap-1.5 rounded-lg border border-line bg-bg px-3.5 py-3 text-sm" data-testid="downgrade-consequences">
      {items.map((t) => (
        <li key={t} className="flex gap-2.5">
          <span aria-hidden className="w-3 flex-none text-center text-danger">
            ✕
          </span>
          <span className="text-pretty">{t}</span>
        </li>
      ))}
    </ul>
  );
}

function SeatsStepper({ value, min, onChange, disabled }: { value: number; min: number; onChange: (n: number) => void; disabled?: boolean }) {
  const clamp = (n: number) => Math.min(500, Math.max(min, Number.isFinite(n) ? Math.round(n) : min));
  const btn =
    "grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[15px] leading-none text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-muted" id="seats-label">
        Locuri
      </span>
      <div className="inline-flex items-center gap-0.5 rounded-full border border-line bg-bg p-0.5" role="group" aria-labelledby="seats-label">
        <button type="button" className={btn} aria-label="Mai puține locuri" disabled={disabled || value <= min} onClick={() => onChange(clamp(value - 1))}>
          −
        </button>
        <input
          type="number"
          inputMode="numeric"
          min={min}
          max={500}
          value={value}
          disabled={disabled}
          aria-label="Număr de locuri"
          data-testid="seats-input"
          onChange={(e) => onChange(clamp(Number(e.target.value)))}
          className="num h-7 w-10 bg-transparent text-center text-sm font-semibold outline-none [appearance:textfield] focus-visible:rounded focus-visible:outline-1 focus-visible:outline-accent [&::-webkit-inner-spin-button]:appearance-none"
        />
        <button type="button" className={btn} aria-label="Mai multe locuri" disabled={disabled || value >= 500} onClick={() => onChange(clamp(value + 1))}>
          +
        </button>
      </div>
    </div>
  );
}

function PlanCard({
  plan: p,
  cycle,
  seats,
  b,
  busy,
  disabled,
  onChoose,
}: {
  plan: Plan;
  cycle: Cycle;
  seats: number;
  b: Billing;
  busy: boolean;
  disabled: boolean;
  onChoose: () => void;
}) {
  const { current } = b;
  const isEffective = b.effectivePlan === p.id;
  const trialing = current.planStatus === "trialing" && b.effectivePlan !== "personal";
  const price = unitPrice(p, cycle);
  const paid = p.priceMonthly != null && p.priceMonthly > 0;
  const sameSettings = current.billingCycle === cycle && current.seats === seats;
  const currentExact = isEffective && !trialing && (p.id === "personal" || (current.planStatus !== "canceled" && sameSettings));
  const higher = rank(p.id) > rank(b.effectivePlan);

  let action: ReactNode;
  if (p.id === "enterprise") {
    action = (
      <Button block href={`mailto:${b.contactEmail}?subject=${encodeURIComponent("DeAcord Enterprise")}`}>
        Contactează-ne
      </Button>
    );
  } else if (currentExact) {
    action = (
      <Button block disabled>
        Planul curent
      </Button>
    );
  } else if (!b.canManage) {
    action = (
      <Button block disabled title="Doar proprietarul sau un administrator poate schimba planul">
        {higher ? `Treci la ${p.name}` : "Indisponibil"}
      </Button>
    );
  } else if (b.mode === "disabled" && paid) {
    action = (
      <Button block href={`mailto:${b.contactEmail}?subject=${encodeURIComponent(`Abonament ${p.name}`)}`}>
        Scrie-ne
      </Button>
    );
  } else {
    const label = isEffective
      ? trialing
        ? `Activează ${p.name}`
        : "Actualizează abonamentul"
      : `Treci la ${p.name}`;
    action = (
      <Button block variant={higher || isEffective ? "primary" : "default"} loading={busy} disabled={disabled && !busy} onClick={onChoose} data-testid={`choose-${p.id}`}>
        {label}
      </Button>
    );
  }

  const L = p.limits;
  return (
    <article
      className={cx("card flex min-w-0 flex-col", isEffective && "border-accent/60")}
      aria-label={`Plan ${p.name}`}
      data-testid={`plan-${p.id}`}
    >
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">{p.name}</h3>
          {isEffective && <Badge tone="accent">{trialing ? "În probă" : "Curent"}</Badge>}
        </div>
        <p className="mt-1 min-h-[34px] text-sm text-muted text-pretty">{p.tagline}</p>

        <div className="mt-4 min-h-[72px]">
          {price == null ? (
            <>
              <div className="text-kpi font-bold leading-tight">Ofertă</div>
              <div className="mt-1 text-xs text-muted">personalizată, după volum</div>
            </>
          ) : price === 0 ? (
            <>
              <div className="num text-kpi font-bold leading-tight">0 RON</div>
              <div className="mt-1 text-xs text-muted">gratuit, un singur utilizator</div>
            </>
          ) : (
            <>
              <div className="flex items-baseline gap-1.5">
                <span className="num text-kpi font-bold leading-tight" data-testid={`price-${p.id}`}>
                  {formatRon(price)}
                </span>
                <span className="text-xs text-muted">/ utilizator / lună</span>
              </div>
              <div className="num mt-1 text-xs text-muted">
                {cycle === "yearly" ? (
                  <>
                    {formatRon(price * 12 * seats)} / an pentru {plural(seats, "loc", "locuri")}
                    {p.priceMonthly ? <span className="text-ok"> · economisești {formatRon((p.priceMonthly - price) * 12 * seats)}</span> : null}
                  </>
                ) : (
                  <>
                    {formatRon(price * seats)} / lună pentru {plural(seats, "loc", "locuri")}
                  </>
                )}
              </div>
            </>
          )}
        </div>

        <ul className="mt-4 flex flex-col gap-1.5 border-t border-line pt-3.5 text-sm">
          <Limit label="Plicuri / lună" value={L.envelopesPerMonth == null ? "nelimitate" : formatNumber(L.envelopesPerMonth)} />
          <Limit label="Semnatari / plic" value={formatNumber(L.signersPerEnvelope)} />
          <Limit label="Documente / plic" value={`${L.documentsPerEnvelope} · ${L.maxFileMb} MB`} />
          <Limit label="Șabloane" value={L.templates == null ? "nelimitate" : formatNumber(L.templates)} />
          <Limit label="Trimiteri API incluse" value={L.apiSendsIncluded ? formatNumber(L.apiSendsIncluded) : "—"} />
        </ul>
        <ul className="mt-3 flex flex-col gap-1 text-sm">
          {KEY_FEATURES.map((k) => (
            <li key={k} className={cx("flex items-baseline gap-2", p.features[k] ? "text-text" : "text-faint")}>
              <span aria-hidden className={cx("w-3 flex-none text-center text-xs", p.features[k] ? "text-ok" : "")}>
                {p.features[k] ? "✓" : "—"}
              </span>
              <span>
                {FEATURE_LABEL[k]}
                <span className="sr-only">{p.features[k] ? " — inclus" : " — neinclus"}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="px-4 pb-4">{action}</div>
    </article>
  );
}

function Limit({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex items-baseline justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className="num text-right">{value}</span>
    </li>
  );
}
