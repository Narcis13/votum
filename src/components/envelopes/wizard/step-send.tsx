"use client";

import { Badge, Button, CopyButton, Field, Message, Select, Switch, TagInput, cx } from "@/components/ui";
import { plural } from "@/lib/client/format";
import { FIELD_META, CHANNEL_LABEL, OTP_LABEL, contactLine, hueFor } from "../labels";
import type { EnvelopeDetail, PlanInfo } from "../types";
import { PartySwatch } from "@/components/editor/sidebar";
import { initials } from "@/components/ui";
import type { DraftDoc, DraftSettings, DraftSigner } from "./draft";
import type { EditorField } from "@/components/editor/types";
import { savedName } from "./draft";

const REMINDER_OPTIONS = [1, 2, 3, 5, 7, 14];

export function SendStep({
  settings,
  docs,
  signers,
  fields,
  plan,
  tagSuggestions,
  onSettings,
  problems,
  onAutoPlace,
  onGoTo,
}: {
  settings: DraftSettings;
  docs: DraftDoc[];
  signers: DraftSigner[];
  fields: EditorField[];
  plan: PlanInfo;
  tagSuggestions: string[];
  onSettings: (patch: Partial<DraftSettings>) => void;
  problems: Array<{ text: string; step: number }>;
  onAutoPlace: (keys: string[]) => void;
  onGoTo: (step: number) => void;
}) {
  const signing = signers.filter((s) => s.role === "signer");
  const missingSig = signing.filter((s) => !fields.some((f) => f.partyId === s.key && f.type === "signature"));
  const totalPages = docs.reduce((s, d) => s + d.pageCount, 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:gap-8">
      <div className="flex min-w-0 flex-col gap-5">
        <Field
          as="textarea"
          label="Mesaj pentru semnatari"
          optional
          rows={4}
          maxLength={2000}
          counter
          value={settings.message}
          onChange={(e) => onSettings({ message: e.target.value })}
          placeholder="Bună ziua, vă rog să semnați contractul atașat. Mulțumesc!"
          hint="Apare în invitație și pe pagina de semnare."
        />

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="env-tags" className="text-sm font-semibold text-muted">
              Etichete <span className="ml-1 font-normal text-faint">opțional</span>
            </label>
            {!plan.features.tags && <Badge tone="accent">{plan.unlocks.tags ?? "Business"}</Badge>}
          </div>
          <TagInput
            id="env-tags"
            value={settings.tags}
            onChange={(tags) => onSettings({ tags })}
            suggestions={tagSuggestions}
            maxTags={20}
            disabled={!plan.features.tags}
            placeholder={plan.features.tags ? "ex. HR, Clienți 2026 — Enter adaugă" : "Disponibile din planul Business"}
          />
          <p className="text-xs text-muted">Le folosești ca filtre în lista de documente.</p>
        </div>

        <div className="card flex flex-col divide-y divide-line">
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <Switch
              label="Reamintiri automate"
              description="Trimitem o reamintire celor care încă n-au semnat."
              checked={settings.reminderDays > 0}
              onCheckedChange={(on) => onSettings({ reminderDays: on ? 3 : 0 })}
            />
            {settings.reminderDays > 0 && (
              <Select
                size="sm"
                aria-label="Frecvența reamintirilor"
                className="sm:w-44"
                value={String(settings.reminderDays)}
                onChange={(e) => onSettings({ reminderDays: Number(e.target.value) })}
                options={[...new Set([...REMINDER_OPTIONS, settings.reminderDays])]
                  .sort((a, b) => a - b)
                  .map((n) => ({ value: String(n), label: n === 1 ? "în fiecare zi" : `la fiecare ${n} zile` }))}
              />
            )}
          </div>
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <Switch
              label="Termen de semnare"
              description="După termen, linkurile nu mai funcționează și plicul expiră."
              checked={settings.expiresInDays != null}
              onCheckedChange={(on) => onSettings({ expiresInDays: on ? 30 : null })}
            />
            {settings.expiresInDays != null && (
              <label className="flex items-center gap-2 text-sm text-muted">
                <input
                  type="number"
                  min={1}
                  max={365}
                  className="input num h-8 w-20 py-0 text-right"
                  value={settings.expiresInDays}
                  aria-label="Zile până la expirare"
                  onChange={(e) => {
                    const n = Math.round(Number(e.target.value));
                    if (Number.isFinite(n)) onSettings({ expiresInDays: Math.min(365, Math.max(1, n)) });
                  }}
                />
                zile de la trimitere
              </label>
            )}
          </div>
        </div>
      </div>

      <aside className="flex min-w-0 flex-col gap-4">
        <section className="card overflow-hidden" aria-labelledby="sum-h">
          <h2 id="sum-h" className="border-b border-line px-4 py-3 text-md font-semibold">
            Rezumat
          </h2>
          <div className="flex flex-col gap-4 p-4">
            <div>
              <div className="eyebrow mb-1.5">Documente</div>
              <ul className="flex flex-col gap-1">
                {docs.map((d, i) => (
                  <li key={d.id} className="flex items-baseline gap-2 text-sm">
                    <span className="num w-4 flex-none text-faint">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate" title={d.fileName}>
                      {d.fileName}
                    </span>
                    <span className="num flex-none text-xs text-muted">{d.pageCount} pag.</span>
                  </li>
                ))}
              </ul>
              {docs.length > 1 && <p className="num mt-1 text-xs text-muted">{plural(totalPages, "pagină", "pagini")} în total</p>}
            </div>

            <div>
              <div className="eyebrow mb-1.5">
                {settings.signingOrder === "sequential" ? "Semnatari, în ordine" : "Semnatari"} ·{" "}
                {settings.signatureLevel === "advanced" ? "semnătură avansată" : "semnătură simplă"}
              </div>
              <ul className="flex flex-col gap-2.5">
                {signers.map((s, i) => {
                  const own = fields.filter((f) => f.partyId === s.key);
                  const counts = new Map<string, number>();
                  for (const f of own) counts.set(f.type, (counts.get(f.type) ?? 0) + 1);
                  const signIndex = signing.findIndex((x) => x.key === s.key);
                  return (
                    <li key={s.key} className="flex items-start gap-2.5">
                      {s.role === "signer" ? (
                        <PartySwatch hue={hueFor(signIndex)} tag={initials(savedName(s) || "?")} />
                      ) : (
                        <span className="grid h-6 min-w-6 place-items-center rounded-[4px] border border-line text-[10px] text-muted">cc</span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-1.5 text-sm">
                          {settings.signingOrder === "sequential" && s.role === "signer" && (
                            <span className="num text-faint">{i + 1}.</span>
                          )}
                          <span className="truncate font-semibold">{savedName(s) || "Fără nume"}</span>
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {s.role === "cc"
                            ? `primește copie · ${contactLine(s) || "fără contact"}`
                            : `${CHANNEL_LABEL[s.channel]}${settings.signatureLevel === "advanced" && s.otpChannel ? ` · cod prin ${OTP_LABEL[s.otpChannel]}` : ""} · ${contactLine(s) || "fără contact"}`}
                        </span>
                        {s.role === "signer" && (
                          <span className={cx("block text-xs", own.length ? "text-muted" : "text-warn")}>
                            {own.length
                              ? [...counts.entries()].map(([t, n]) => `${n} ${FIELD_META[t as EditorField["type"]].label.toLowerCase()}`).join(" · ")
                              : "niciun câmp plasat"}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="text-xs text-muted">
              {settings.reminderDays > 0 ? `Reamintire ${settings.reminderDays === 1 ? "zilnică" : `la ${settings.reminderDays} zile`}` : "Fără reamintiri automate"}
              {" · "}
              {settings.expiresInDays ? `expiră la ${plural(settings.expiresInDays, "zi", "zile")} după trimitere` : "fără termen"}
            </div>
          </div>
        </section>

        {problems.length > 0 && (
          <Message tone="error" title="Înainte de trimitere">
            <ul className="mt-1 flex flex-col gap-1">
              {problems.map((p, i) => (
                <li key={i}>
                  {p.text}{" "}
                  <button type="button" className="cursor-pointer font-semibold underline underline-offset-2" onClick={() => onGoTo(p.step)}>
                    Corectează
                  </button>
                </li>
              ))}
            </ul>
          </Message>
        )}

        {missingSig.length > 0 && (
          <Message
            tone="warn"
            title={
              missingSig.length === 1
                ? `${savedName(missingSig[0]) || "Un semnatar"} nu are niciun câmp de semnătură`
                : `${missingSig.length} semnatari nu au câmp de semnătură`
            }
            action={
              <Button size="sm" onClick={() => onAutoPlace(missingSig.map((s) => s.key))}>
                Plasează automat
              </Button>
            }
          >
            {missingSig.length > 1 && <span className="block">{missingSig.map((s) => savedName(s) || "Fără nume").join(", ")}.</span>}
            Semnătura apare oricum în certificatul final; cu un câmp, apare și pe pagină. Plasarea automată o pune pe ultima pagină.
          </Message>
        )}
      </aside>
    </div>
  );
}

/** Ecranul de după trimitere: linkurile fiecărui semnatar și drumul spre plic. */
export function SentState({ detail, onNew }: { detail: EnvelopeDetail; onNew: () => void }) {
  const signing = [...detail.signers].filter((s) => s.role === "signer").sort((a, b) => a.orderIndex - b.orderIndex);
  const ccs = detail.signers.filter((s) => s.role === "cc");
  const sequential = detail.signingOrder === "sequential";
  const viaLink = signing.filter((s) => s.channel === "link");
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 py-2">
      <div>
        <div className="eyebrow text-ok">Trimis la semnat</div>
        <h1 className="mt-1 text-2xl font-bold leading-tight tracking-[-0.015em] text-pretty">{detail.title}</h1>
        <p className="mt-1.5 text-base text-muted">
          {sequential
            ? `${signing[0]?.name ?? "Primul semnatar"} a primit invitația; ceilalți o primesc pe rând, după fiecare semnătură.`
            : `${plural(signing.length, "semnatar a", "semnatari au")} primit invitația.`}
          {ccs.length > 0 && ` ${plural(ccs.length, "persoană primește", "persoane primesc")} copia finală.`}
        </p>
      </div>
      {viaLink.length > 0 && (
        <Message tone="info" title={viaLink.length === 1 ? `${viaLink[0].name} primește linkul doar de la tine` : "Unii semnatari primesc linkul doar de la tine"}>
          Copiază linkul și trimite-l pe canalul tău. Fiecare link e personal.
        </Message>
      )}
      <section className="card overflow-hidden" aria-label="Linkurile de semnare">
        <ul className="divide-y divide-line">
          {signing.map((s, i) => (
            <li key={s.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-1.5 font-semibold">
                  {sequential && <span className="num text-faint">{i + 1}.</span>}
                  <span className="truncate">{s.name}</span>
                </span>
                <span className="block truncate text-xs text-muted">
                  {CHANNEL_LABEL[s.channel as keyof typeof CHANNEL_LABEL] ?? s.channel} · {contactLine(s) || "fără contact"}
                  {sequential && !s.isCurrent ? " · primește linkul la rândul lui" : ""}
                </span>
              </span>
              {s.signUrl && (
                <span className="flex flex-none items-center gap-2">
                  <span className="mono hidden max-w-[180px] truncate text-xs text-faint md:inline" title={s.signUrl}>
                    {s.signUrl.replace(/^https?:\/\//, "")}
                  </span>
                  <CopyButton value={s.signUrl} label="Copiază linkul" />
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" href={`/app/envelopes/${detail.id}`}>
          Vezi documentul
        </Button>
        <Button onClick={onNew}>Trimite alt document</Button>
        <Button variant="ghost" href="/app">
          Înapoi la documente
        </Button>
      </div>
    </div>
  );
}
