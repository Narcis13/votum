"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, DescriptionList, Field, Message, Skeleton, useToast } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { plural } from "@/lib/client/format";
import { Dash, LoadError } from "./shared";
import type { Resource } from "./use-resource";

export type OrgData = {
  id: string;
  name: string;
  cui: string | null;
  address: string | null;
  plan: string;
  planStatus: string;
  billingCycle: string | null;
  seats: number;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  defaultReminderDays: number;
};

type Errors = { name?: string; cui?: string; address?: string; reminder?: string; form?: string };

function reminderText(days: number) {
  return days === 0 ? "Fără reamintiri automate" : `La fiecare ${plural(days, "zi", "zile")}`;
}

/** Datele organizației: editabile de proprietar / administrator, doar citire pentru membri. */
export function OrgCard({ resource, canManage }: { resource: Resource<{ org: OrgData }>; canManage: boolean }) {
  const org = resource.data?.org;
  if (resource.error && !org) {
    return (
      <section className="card p-4">
        <LoadError error={resource.error} onRetry={resource.reload} what="organizația" />
      </section>
    );
  }
  if (!org) {
    return (
      <section className="card flex flex-col gap-3 p-4" aria-busy="true" aria-label="Se încarcă organizația">
        <Skeleton width="40%" height={14} />
        <Skeleton height={12} />
        <Skeleton height={12} width="80%" />
        <Skeleton height={12} width="60%" />
      </section>
    );
  }
  if (!canManage) {
    return (
      <section className="card">
        <header className="px-4 pt-3.5">
          <h2 className="text-md font-semibold">Organizația</h2>
          <p className="mt-0.5 text-sm text-muted">Doar proprietarul sau un administrator poate modifica aceste date.</p>
        </header>
        <div className="p-4 pt-3">
          <DescriptionList
            termWidth="sm"
            items={[
              { term: "Nume", detail: org.name },
              { term: "CUI", detail: org.cui ?? <Dash /> },
              { term: "Adresă", detail: org.address ?? <Dash /> },
              { term: "Reamintiri", detail: reminderText(org.defaultReminderDays) },
            ]}
          />
        </div>
      </section>
    );
  }
  return <OrgForm key={JSON.stringify(org)} org={org} onSaved={(o) => resource.mutate(() => ({ org: o }))} />;
}

function OrgForm({ org, onSaved }: { org: OrgData; onSaved: (o: OrgData) => void }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(org.name);
  const [cui, setCui] = useState(org.cui ?? "");
  const [address, setAddress] = useState(org.address ?? "");
  const [reminder, setReminder] = useState(String(org.defaultReminderDays));
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  const dirty =
    name.trim() !== org.name ||
    (cui.trim() || null) !== (org.cui || null) ||
    (address.trim() || null) !== (org.address || null) ||
    reminder.trim() !== String(org.defaultReminderDays);

  function reset() {
    setName(org.name);
    setCui(org.cui ?? "");
    setAddress(org.address ?? "");
    setReminder(String(org.defaultReminderDays));
    setErrors({});
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!dirty || busy) return;
    const errs: Errors = {};
    if (!name.trim()) errs.name = "Numele organizației este obligatoriu.";
    if (cui.trim() && !/^(RO)?\s?\d{2,10}$/i.test(cui.trim())) errs.cui = "CUI invalid. Exemplu: RO12345678 sau 12345678.";
    const days = Number(reminder);
    if (!/^\d+$/.test(reminder.trim()) || days < 0 || days > 30) errs.reminder = "Între 0 și 30 de zile.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const res = await api<{ org: OrgData }>("/api/account/org", {
        method: "PATCH",
        json: { name: name.trim(), cui: cui.trim() || null, address: address.trim() || null, defaultReminderDays: days },
      });
      onSaved(res.org);
      toast.success("Datele organizației au fost salvate");
      if (res.org.name !== org.name) router.refresh();
    } catch (err) {
      const msg = errorMessage(err);
      if (/CUI/i.test(msg)) setErrors({ cui: msg.replace(/^cui:\s*/i, "") });
      else if (/defaultReminderDays|zile/i.test(msg)) setErrors({ reminder: msg.replace(/^defaultReminderDays:\s*/, "") });
      else setErrors({ form: msg });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} noValidate className="card" aria-label="Datele organizației">
      <header className="px-4 pt-3.5">
        <h2 className="text-md font-semibold">Organizația</h2>
        <p className="mt-0.5 text-sm text-muted">Datele firmei, vizibile tuturor membrilor.</p>
      </header>
      <div className="flex flex-col gap-3.5 p-4 pt-3">
        <Field
          label="Nume"
          maxLength={200}
          value={name}
          error={errors.name}
          onChange={(e) => {
            setName(e.target.value);
            if (errors.name) setErrors((x) => ({ ...x, name: undefined }));
          }}
        />
        <Field
          label="CUI"
          optional
          maxLength={20}
          placeholder="RO12345678"
          value={cui}
          error={errors.cui}
          onChange={(e) => {
            setCui(e.target.value);
            if (errors.cui) setErrors((x) => ({ ...x, cui: undefined }));
          }}
        />
        <Field
          as="textarea"
          label="Adresă"
          optional
          rows={2}
          maxLength={500}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
        <Field
          label="Reamintiri automate"
          type="number"
          inputMode="numeric"
          min={0}
          max={30}
          value={reminder}
          error={errors.reminder}
          hint="Zile între reamintirile trimise semnatarilor. 0 = oprite. Se aplică plicurilor noi."
          className="max-w-[220px]"
          onChange={(e) => {
            setReminder(e.target.value);
            if (errors.reminder) setErrors((x) => ({ ...x, reminder: undefined }));
          }}
        />
        {errors.form && <Message tone="error">{errors.form}</Message>}
      </div>
      <footer className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
        {dirty && !busy && (
          <Button variant="ghost" onClick={reset}>
            Renunță
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={!dirty} loading={busy}>
          Salvează
        </Button>
      </footer>
    </form>
  );
}
