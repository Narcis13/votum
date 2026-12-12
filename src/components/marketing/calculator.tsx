"use client";

import { useId, useMemo, useState } from "react";
import type { Plan, PlanId } from "@/lib/plans";
import { cheapestPlanFor, fmt, PLANS } from "./pricing-data";
import { radioKeyDown } from "./radio-keys";

const PLAN_CHOICES = ["auto", "business", "pro"] as const;

type Assumptions = {
  printCost: number;
  courierShare: number;
  courierCost: number;
  paperMinutes: number;
  digitalMinutes: number;
  hourlyCost: number;
};

const DEFAULTS: Assumptions = {
  printCost: 3,
  courierShare: 30,
  courierCost: 25,
  paperMinutes: 20,
  digitalMinutes: 3,
  hourlyCost: 50,
};

const ASSUMPTION_FIELDS: Array<{ key: keyof Assumptions; label: string; hint: string; unit: string; max: number; step: number }> = [
  { key: "printCost", label: "Tipărire, hârtie, scanare", hint: "per document: 2 exemplare a câte 5 pagini", unit: "lei", max: 100, step: 0.5 },
  { key: "courierShare", label: "Documente trimise prin curier", hint: "restul se semnează pe loc", unit: "%", max: 100, step: 5 },
  { key: "courierCost", label: "Cost curier", hint: "per trimitere", unit: "lei", max: 200, step: 1 },
  { key: "paperMinutes", label: "Timp de lucru pe hârtie", hint: "tipărit, semnat, scanat, urmărit, arhivat", unit: "min", max: 240, step: 1 },
  { key: "digitalMinutes", label: "Timp de lucru cu DeAcord", hint: "încărcat, plasat câmpuri, trimis", unit: "min", max: 60, step: 1 },
  { key: "hourlyCost", label: "Costul unei ore de lucru", hint: "salariu cu taxe, estimat", unit: "lei/h", max: 500, step: 5 },
];

function clamp(n: number, min: number, max: number) {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function NumberField({
  label,
  hint,
  unit,
  value,
  onChange,
  min = 0,
  max,
  step,
}: {
  label: string;
  hint: string;
  unit: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max: number;
  step: number;
}) {
  const id = useId();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_116px] items-center gap-3 py-3">
      <label htmlFor={id} className="min-w-0">
        <span className="block text-[14px] text-text">{label}</span>
        <span className="block text-[12px] text-faint">{hint}</span>
      </label>
      <div className="relative">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(clamp(parseFloat(e.target.value), min, max))}
          className="mk-num-input has-unit"
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[12px] text-faint">{unit}</span>
      </div>
    </div>
  );
}

function Slider({
  label,
  value,
  onChange,
  min,
  max,
  unit,
  testId,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  unit: string;
  testId: string;
}) {
  const id = useId();
  const fill = `${((value - min) / (max - min)) * 100}%`;
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <label htmlFor={`${id}-n`} className="text-[14px] font-semibold">
          {label}
        </label>
        <div className="flex items-baseline gap-1.5">
          <input
            id={`${id}-n`}
            data-testid={testId}
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            value={value}
            onChange={(e) => onChange(clamp(Math.round(parseFloat(e.target.value)), min, max))}
            className="mk-num-input !min-h-[36px] w-[84px] !text-[18px] font-bold"
          />
          <span className="text-[13px] text-muted">{unit}</span>
        </div>
      </div>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mk-range mt-2"
        style={{ ["--fill" as string]: fill }}
      />
      <div className="num flex justify-between text-[11px] text-faint">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

function Line({ label, formula, value, strong = false }: { label: string; formula: string; value: number; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-2 ${strong ? "" : "text-muted"}`}>
      <div className="min-w-0">
        <span className={strong ? "font-semibold text-text" : "text-text"}>{label}</span>
        <span className="num block text-[12px] text-faint">{formula}</span>
      </div>
      <span className="num shrink-0 font-semibold text-text">{fmt(Math.round(value), false)} lei</span>
    </div>
  );
}

export function CostCalculator() {
  const [docs, setDocs] = useState(40);
  const [senders, setSenders] = useState(2);
  const [planChoice, setPlanChoice] = useState<"auto" | PlanId>("auto");
  const [a, setA] = useState<Assumptions>(DEFAULTS);

  const r = useMemo(() => {
    const plan: Plan = planChoice === "auto" ? cheapestPlanFor(docs, senders) : PLANS[planChoice];
    const material = docs * a.printCost;
    const courierDocs = docs * (a.courierShare / 100);
    const courier = courierDocs * a.courierCost;
    const paperTime = ((docs * a.paperMinutes) / 60) * a.hourlyCost;
    const paperTotal = material + courier + paperTime;
    const planCost = (plan.priceYearly ?? 0) * senders;
    const digitalTime = ((docs * a.digitalMinutes) / 60) * a.hourlyCost;
    const digitalTotal = planCost + digitalTime;
    const hoursSaved = (docs * Math.max(0, a.paperMinutes - a.digitalMinutes)) / 60;
    const fitsVolume = plan.limits.envelopesPerMonth == null || docs <= plan.limits.envelopesPerMonth;
    return { plan, material, courierDocs, courier, paperTime, paperTotal, planCost, digitalTime, digitalTotal, hoursSaved, fitsVolume };
  }, [docs, senders, planChoice, a]);

  const diff = r.paperTotal - r.digitalTotal;
  const maxTotal = Math.max(r.paperTotal, r.digitalTotal, 1);

  return (
    <div className="grid gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* intrări */}
      <div className="bg-bg p-5 sm:p-7">
        <div className="space-y-7">
          <Slider label="Documente pe lună" value={docs} onChange={setDocs} min={1} max={500} unit="doc." testId="calc-docs" />
          <Slider label="Persoane care trimit" value={senders} onChange={setSenders} min={1} max={50} unit="pers." testId="calc-senders" />
        </div>

        <div className="mt-8">
          <p className="eyebrow">Ipotezele noastre · le poți schimba</p>
          <div className="mt-1 divide-y divide-line border-b border-line">
            {ASSUMPTION_FIELDS.map((f) => (
              <NumberField
                key={f.key}
                label={f.label}
                hint={f.hint}
                unit={f.unit}
                max={f.max}
                step={f.step}
                value={a[f.key]}
                onChange={(n) => setA((prev) => ({ ...prev, [f.key]: n }))}
              />
            ))}
          </div>
          <button type="button" className="btn btn-ghost btn-sm mt-3 -ml-2" onClick={() => setA(DEFAULTS)}>
            Revino la ipotezele inițiale
          </button>
        </div>
      </div>

      {/* rezultat */}
      <div className="flex flex-col bg-elev p-5 sm:p-7" aria-live="polite">
        <p className="eyebrow">Diferența estimată pe lună</p>
        <p className="num mt-2 text-[44px] font-extrabold leading-none tracking-[-0.03em] sm:text-[56px]" data-testid="calc-diff">
          {diff >= 0 ? "" : "−"}
          {fmt(Math.abs(Math.round(diff)), false)} lei
        </p>
        <p className="mt-2 text-[14px] text-muted">
          {diff >= 0 ? (
            <>
              ≈ <span className="num text-text">{fmt(Math.round(diff * 12), false)} lei</span> pe an și{" "}
              <span className="num text-text">{fmt(Math.round(r.hoursSaved), false)} ore</span> de lucru recuperate în fiecare lună.
            </>
          ) : (
            <>La volumul ăsta, hârtia iese mai ieftin. Merită DeAcord doar dacă viteza și dovezile contează pentru tine.</>
          )}
        </p>

        {/* bare */}
        <div className="mt-7 space-y-4" aria-hidden>
          {[
            { k: "Pe hârtie", v: r.paperTotal, c: "bg-line-strong" },
            { k: `Cu DeAcord ${r.plan.name}`, v: r.digitalTotal, c: "bg-accent" },
          ].map((b) => (
            <div key={b.k}>
              <div className="flex justify-between text-[13px]">
                <span className="text-muted">{b.k}</span>
                <span className="num font-semibold">{fmt(Math.round(b.v), false)} lei / lună</span>
              </div>
              <div className="mk-bar mt-1.5">
                <span className={b.c} style={{ width: `${(b.v / maxTotal) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <div>
            <p className="text-[13px] font-semibold">Pe hârtie</p>
            <div className="mt-1 divide-y divide-line text-[14px]">
              <Line label="Tipărire și scanare" formula={`${docs} × ${fmt(a.printCost)} lei`} value={r.material} />
              <Line label="Curier" formula={`${fmt(Math.round(r.courierDocs * 10) / 10)} × ${fmt(a.courierCost)} lei`} value={r.courier} />
              <Line label="Timp de lucru" formula={`${docs} × ${fmt(a.paperMinutes)} min × ${fmt(a.hourlyCost)} lei/h`} value={r.paperTime} />
              <Line label="Total" formula="pe lună" value={r.paperTotal} strong />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold">Cu DeAcord</p>
              <div className="flex gap-1" role="radiogroup" aria-label="Planul folosit în calcul">
                {PLAN_CHOICES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={planChoice === id}
                    tabIndex={planChoice === id ? 0 : -1}
                    onClick={() => setPlanChoice(id)}
                    onKeyDown={(e) => radioKeyDown(e, PLAN_CHOICES, planChoice, setPlanChoice)}
                    className={`chip ${planChoice === id ? "chip-active" : ""}`}
                  >
                    {id === "auto" ? "Auto" : PLANS[id].name}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-1 divide-y divide-line text-[14px]">
              <Line
                label={`Plan ${r.plan.name}`}
                formula={`${senders} × ${fmt(r.plan.priceYearly ?? 0)} lei, plată anuală`}
                value={r.planCost}
              />
              <Line label="Timp de lucru" formula={`${docs} × ${fmt(a.digitalMinutes)} min × ${fmt(a.hourlyCost)} lei/h`} value={r.digitalTime} />
              <Line label="Total" formula="pe lună" value={r.digitalTotal} strong />
            </div>
            {!r.fitsVolume ? (
              <p className="msg msg-warn mt-3 text-[12px]">
                Planul {r.plan.name} include {r.plan.limits.envelopesPerMonth} plicuri pe lună. Alege un plan mai mare.
              </p>
            ) : null}
          </div>
        </div>

        <p className="mt-auto pt-7 text-[12px] leading-relaxed text-faint">
          Estimare orientativă, nu ofertă. Prețuri fără TVA, din lista de prețuri curentă. „Auto” alege cel mai ieftin plan
          care acoperă volumul; planul gratuit e calculat pentru o singură persoană.
        </p>
      </div>
    </div>
  );
}
