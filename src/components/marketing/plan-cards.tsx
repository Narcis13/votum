import Link from "next/link";
import {
  ctaLabel,
  fmt,
  HIGHLIGHT_PLAN,
  PLAN_ORDER,
  PLANS,
  planHighlights,
  signupHref,
  yearlySavingsPct,
  yearlyTotal,
  type Plan,
} from "./pricing-data";

export type Billing = "yearly" | "monthly";

function Price({ plan, billing }: { plan: Plan; billing: Billing }) {
  if (plan.priceMonthly == null) {
    return (
      <div>
        <p className="text-[40px] font-extrabold leading-none tracking-[-0.03em]">La cerere</p>
        <p className="mt-2 text-[13px] text-muted">ofertă pentru volumul tău</p>
      </div>
    );
  }
  const value = billing === "yearly" ? (plan.priceYearly ?? 0) : plan.priceMonthly;
  const total = yearlyTotal(plan) ?? 0;
  return (
    <div>
      <p className="flex items-baseline gap-1.5">
        <span className="num text-[44px] font-extrabold leading-none tracking-[-0.04em]" data-testid={`price-${plan.id}`}>
          {fmt(value)}
        </span>
        <span className="text-[15px] font-semibold">lei</span>
        <span className="text-[13px] text-muted">/ utilizator / lună</span>
      </p>
      <p className="num mt-2 text-[13px] text-muted">
        {value === 0
          ? "gratuit · fără card"
          : billing === "yearly"
            ? `${fmt(total)} lei / utilizator / an · fără TVA`
            : "facturat lunar · fără TVA"}
      </p>
    </div>
  );
}

export function PlanCards({ billing, compact = false }: { billing: Billing; compact?: boolean }) {
  return (
    <div className="mk-hairgrid sm:grid-cols-2 xl:grid-cols-4">
      {PLAN_ORDER.map((id) => {
        const plan = PLANS[id];
        const hi = id === HIGHLIGHT_PLAN;
        const save = yearlySavingsPct(plan);
        const items = planHighlights(plan);
        return (
          <article
            key={id}
            className={`relative flex flex-col p-6 ${hi ? "z-[1] outline outline-1 -outline-offset-1 outline-accent" : ""}`}
            aria-label={`Planul ${plan.name}`}
          >
            <div className="flex min-h-[22px] items-center justify-between gap-2">
              <h3 className="text-[18px] font-extrabold tracking-[-0.01em]">{plan.name}</h3>
              {hi ? (
                <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-accent">Recomandat</span>
              ) : billing === "yearly" && save > 0 ? (
                <span className="num text-[12px] text-muted">−{save}% anual</span>
              ) : null}
            </div>
            <p className="mt-2 min-h-[44px] text-[14px] leading-snug text-muted">{plan.tagline}</p>
            <div className="mt-6">
              <Price plan={plan} billing={billing} />
            </div>
            <Link
              href={signupHref(plan)}
              className={`btn mk-btn mt-6 w-full ${hi ? "btn-primary" : ""}`}
            >
              {ctaLabel(plan)}
            </Link>
            {!compact ? (
              <ul className="mk-checks mt-7 text-[14px] text-muted">
                {items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
