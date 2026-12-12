"use client";

import { useState } from "react";
import { COMPARE_GROUPS, HIGHLIGHT_PLAN, PLAN_ORDER, PLANS, type CompareValue, type PlanId } from "./pricing-data";
import { radioKeyDown } from "./radio-keys";

function Cell({ v }: { v: CompareValue }) {
  if (v === true)
    return (
      <span className="font-extrabold text-ok">
        ✓<span className="sr-only"> inclus</span>
      </span>
    );
  if (v === false)
    return (
      <span className="text-faint">
        —<span className="sr-only"> nu e inclus</span>
      </span>
    );
  return <span className="num">{v}</span>;
}

/** Comparația completă: tabel pe desktop, un plan odată pe mobil. */
export function CompareTable() {
  const [mobilePlan, setMobilePlan] = useState<PlanId>(HIGHLIGHT_PLAN);

  return (
    <>
      {/* desktop */}
      <div className="hidden md:block">
        <table className="mk-compare w-full table-fixed border-collapse text-[14px]">
          <caption className="sr-only">Comparația planurilor DeAcord</caption>
          <thead>
            <tr>
              <th scope="col" className="w-[36%] border-b border-line py-4 pr-4 text-left align-bottom">
                <span className="eyebrow">Funcționalitate</span>
              </th>
              {PLAN_ORDER.map((id) => (
                <th
                  key={id}
                  scope="col"
                  className={`w-[16%] border-b py-4 text-center align-bottom text-[15px] font-extrabold ${
                    id === HIGHLIGHT_PLAN ? "border-accent text-text" : "border-line"
                  }`}
                >
                  {PLANS[id].name}
                </th>
              ))}
            </tr>
          </thead>
          {COMPARE_GROUPS.map((g) => (
            <tbody key={g.title}>
              <tr>
                <th scope="colgroup" colSpan={5} className="pb-2 pt-9 text-left">
                  <span className="text-[13px] font-bold uppercase tracking-[0.06em] text-muted">{g.title}</span>
                </th>
              </tr>
              {g.rows.map((r) => (
                <tr key={r.label} className="border-t border-line transition-colors hover:bg-elev">
                  <th scope="row" className="py-3 pr-4 text-left">
                    {r.label}
                    {r.hint ? <span className="block text-[12px] text-faint">{r.hint}</span> : null}
                  </th>
                  {PLAN_ORDER.map((id) => (
                    <td key={id} className={`py-3 text-center ${id === HIGHLIGHT_PLAN ? "bg-accent-fill-soft" : ""}`}>
                      <Cell v={r.value(PLANS[id])} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>

      {/* mobil */}
      <div className="md:hidden">
        <div className="sticky top-[60px] z-[2] -mx-5 border-b border-line bg-bg px-5 py-3">
          <div role="radiogroup" aria-label="Alege planul de comparat" className="mk-seg w-full">
            {PLAN_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={mobilePlan === id}
                tabIndex={mobilePlan === id ? 0 : -1}
                onClick={() => setMobilePlan(id)}
                onKeyDown={(e) => radioKeyDown(e, PLAN_ORDER, mobilePlan, setMobilePlan)}
                className="flex-1 !px-2"
              >
                {PLANS[id].name}
              </button>
            ))}
          </div>
        </div>
        {COMPARE_GROUPS.map((g) => (
          <section key={g.title} className="mt-7">
            <h3 className="text-[13px] font-bold uppercase tracking-[0.06em] text-muted">{g.title}</h3>
            <dl className="mt-2 divide-y divide-line border-y border-line">
              {g.rows.map((r) => (
                <div key={r.label} className="flex items-baseline justify-between gap-4 py-3 text-[14px]">
                  <dt>
                    {r.label}
                    {r.hint ? <span className="block text-[12px] text-faint">{r.hint}</span> : null}
                  </dt>
                  <dd className="shrink-0 text-right">
                    <Cell v={r.value(PLANS[mobilePlan])} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </>
  );
}
