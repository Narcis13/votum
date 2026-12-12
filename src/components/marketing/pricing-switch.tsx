"use client";

import { useState } from "react";
import { PlanCards, type Billing } from "./plan-cards";
import { maxYearlySavingsPct } from "./pricing-data";
import { radioKeyDown } from "./radio-keys";

const BILLING_IDS = ["yearly", "monthly"] as const;

export function PricingSwitch() {
  const [billing, setBilling] = useState<Billing>("yearly");
  return (
    <div>
      <div className="flex flex-wrap items-center gap-4">
        <div role="radiogroup" aria-label="Perioada de facturare" className="mk-seg">
          {(
            [
              ["yearly", "Anual"],
              ["monthly", "Lunar"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={billing === id}
              tabIndex={billing === id ? 0 : -1}
              data-testid={`billing-${id}`}
              onClick={() => setBilling(id)}
              onKeyDown={(e) => radioKeyDown(e, BILLING_IDS, billing, setBilling)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-[14px] text-muted">
          Plata anuală: până la <span className="num font-semibold text-text">{maxYearlySavingsPct()}%</span> mai puțin.
          Prețuri fără TVA.
        </p>
      </div>
      <div className="mt-8">
        <PlanCards billing={billing} />
      </div>
    </div>
  );
}
