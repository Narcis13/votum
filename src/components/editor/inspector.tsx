"use client";

import { useState } from "react";
import { Button, Checkbox, Select, cx } from "@/components/ui";
import { FIELD_META } from "@/components/envelopes/labels";
import type { PageSize } from "@/components/pdf/pdfjs";
import { minSize, mmToPct, pctToMm } from "./geometry";
import { PartySwatch, type PartyView } from "./sidebar";
import type { EditorField } from "./types";

const LABEL_PLACEHOLDER: Partial<Record<EditorField["type"], string>> = {
  text: "ex. CNP, Funcția, Nr. contract",
  checkbox: "ex. Sunt de acord cu termenii",
  attachment: "ex. Copie CI",
  stamp: "ex. Ștampila firmei",
};

function MmInput({
  label,
  valueMm,
  minMm,
  maxMm,
  onCommit,
}: {
  label: string;
  valueMm: number;
  minMm: number;
  maxMm: number;
  onCommit: (mm: number) => void;
}) {
  const shown = valueMm.toFixed(1).replace(".", ",");
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft == null) return;
    const n = Number(draft.replace(",", "."));
    setDraft(null);
    if (Number.isFinite(n)) onCommit(Math.min(maxMm, Math.max(minMm, n)));
  };
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-xs text-muted">{label}</span>
      <span className="relative">
        <input
          inputMode="decimal"
          className="input num h-8 py-0 pr-8 text-sm"
          value={draft ?? shown}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              setDraft(null);
            }
          }}
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-faint">mm</span>
      </span>
    </label>
  );
}

export type InspectorProps = {
  fields: EditorField[];
  parties: PartyView[];
  pageSize: PageSize | null;
  pageCount: number;
  onUpdate: (patch: Partial<EditorField>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onAllPages: () => void;
  onClose?: () => void;
  compact?: boolean;
};

/** Proprietățile câmpului selectat (sau acțiuni comune pentru selecția multiplă). */
export function Inspector({
  fields,
  parties,
  pageSize,
  pageCount,
  onUpdate,
  onDelete,
  onDuplicate,
  onAllPages,
  onClose,
  compact,
}: InspectorProps) {
  const first = fields[0];
  if (!first) return null;
  const multi = fields.length > 1;
  const samePartyId = fields.every((f) => f.partyId === first.partyId) ? first.partyId : "";
  const meta = FIELD_META[first.type];
  const party = parties.find((p) => p.id === first.partyId);
  const canLabel = !multi && ["text", "checkbox", "attachment", "stamp"].includes(first.type);
  const canRequire = !multi && ["text", "checkbox", "attachment", "stamp"].includes(first.type);

  return (
    <div className={cx("flex flex-col", compact ? "gap-3" : "gap-4")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="eyebrow">{multi ? "Selecție" : "Câmp selectat"}</div>
          <div className="mt-0.5 flex items-center gap-2 text-md font-semibold">
            {multi ? `${fields.length} câmpuri` : meta.label}
            {!multi && party && <PartySwatch hue={party.hue} tag={party.tag} size="sm" />}
          </div>
          {!multi && <div className="num mt-0.5 text-xs text-muted">Pagina {first.page} din {pageCount}</div>}
        </div>
        {onClose && (
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Închide proprietățile">
            Gata
          </Button>
        )}
      </div>

      <div className={cx("grid gap-3", compact && "sm:grid-cols-2")}>
        <label className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-muted">Completează</span>
          <Select
            size="sm"
            value={samePartyId}
            onChange={(e) => e.target.value && onUpdate({ partyId: e.target.value })}
            placeholder={samePartyId ? undefined : "Mai multe părți"}
            options={parties.map((p) => ({ value: p.id, label: p.label }))}
          />
        </label>

        {canLabel && (
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-xs text-muted">Etichetă pentru semnatar</span>
            <input
              className="input h-8 py-0 text-sm"
              maxLength={120}
              value={first.label ?? ""}
              placeholder={LABEL_PLACEHOLDER[first.type]}
              onChange={(e) => onUpdate({ label: e.target.value || null })}
            />
          </label>
        )}
      </div>

      {canRequire && (
        <Checkbox
          checked={first.required}
          onChange={(e) => onUpdate({ required: e.target.checked })}
          label="Obligatoriu"
          description={first.type === "checkbox" ? "Semnatarul nu poate semna fără să bifeze." : "Semnatarul trebuie să-l completeze."}
        />
      )}
      {!multi && !canRequire && (
        <p className="text-xs leading-snug text-muted">
          {first.type === "date"
            ? "Data semnării se completează automat."
            : first.type === "name"
              ? "Se completează cu numele semnatarului; îl poate corecta."
              : "Obligatoriu pentru semnatar."}
        </p>
      )}

      {!multi && pageSize && (
        <div className="grid grid-cols-2 gap-2">
          <MmInput
            label="Lățime"
            valueMm={pctToMm(first.width, pageSize.width)}
            minMm={pctToMm(minSize(first.type, pageSize).w, pageSize.width)}
            maxMm={pctToMm(100 - first.x, pageSize.width)}
            onCommit={(mm) => {
              const width = mmToPct(mm, pageSize.width);
              if (meta.square) {
                const height = Math.min(100 - first.y, (width * pageSize.width) / pageSize.height);
                onUpdate({ width: (height * pageSize.height) / pageSize.width, height });
              } else onUpdate({ width });
            }}
          />
          <MmInput
            label="Înălțime"
            valueMm={pctToMm(first.height, pageSize.height)}
            minMm={pctToMm(minSize(first.type, pageSize).h, pageSize.height)}
            maxMm={pctToMm(100 - first.y, pageSize.height)}
            onCommit={(mm) => {
              const height = mmToPct(mm, pageSize.height);
              if (meta.square) {
                const width = Math.min(100 - first.x, (height * pageSize.height) / pageSize.width);
                onUpdate({ height: (width * pageSize.width) / pageSize.height, width });
              } else onUpdate({ height });
            }}
          />
          <MmInput
            label="Din stânga"
            valueMm={pctToMm(first.x, pageSize.width)}
            minMm={0}
            maxMm={pctToMm(100 - first.width, pageSize.width)}
            onCommit={(mm) => onUpdate({ x: mmToPct(mm, pageSize.width) })}
          />
          <MmInput
            label="De sus"
            valueMm={pctToMm(first.y, pageSize.height)}
            minMm={0}
            maxMm={pctToMm(100 - first.height, pageSize.height)}
            onCommit={(mm) => onUpdate({ y: mmToPct(mm, pageSize.height) })}
          />
        </div>
      )}

      {!multi && first.type === "initials" && pageCount > 1 && (
        <Button size="sm" onClick={onAllPages} block>
          Aplică pe toate paginile
        </Button>
      )}

      <div className="flex gap-2">
        <Button size="sm" onClick={onDuplicate} className="flex-1">
          Duplică
        </Button>
        <Button size="sm" variant="danger" onClick={onDelete} className="flex-1">
          {multi ? "Șterge tot" : "Șterge"}
        </Button>
      </div>
    </div>
  );
}
