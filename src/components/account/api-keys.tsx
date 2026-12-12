"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  CopyButton,
  EmptyState,
  Field,
  Message,
  Modal,
  RadioGroup,
  RelativeTime,
  Switch,
  Table,
  TableContainer,
  Td,
  Th,
  useToast,
} from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/client/format";
import { LoadError, RowsSkeleton } from "./shared";
import { useResource } from "./use-resource";

export type ApiKey = {
  id: string;
  name: string;
  mode: "live" | "test";
  prefix: string;
  createdBy: string;
  createdByName: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};

type Created = ApiKey & { key: string };

export function ModeBadge({ mode }: { mode: "live" | "test" }) {
  return mode === "live" ? (
    <Badge tone="ok" title="Plicuri reale, numărate în consumul lunar">
      Live
    </Badge>
  ) : (
    <Badge tone="warn" title="Plicuri de test: nu se numără, PDF-ul final are filigranul TEST">
      Test
    </Badge>
  );
}

/** Lista cheilor API + creare (cheia afișată o singură dată) + revocare. */
export function ApiKeysSection({ onCreated }: { onCreated?: () => void }) {
  const toast = useToast();
  const [showRevoked, setShowRevoked] = useState(false);
  const keys = useResource<{ data: ApiKey[] }>(`/api/account/api-keys${showRevoked ? "?includeRevoked=1" : ""}`);
  const [createOpen, setCreateOpen] = useState(false);
  const [revealed, setRevealed] = useState<Created | null>(null);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const list = keys.data?.data ?? [];
  const active = list.filter((k) => !k.revokedAt);

  return (
    <>
      <TableContainer
        title="Chei API"
        actions={
          <>
            <Switch label="Arată revocate" checked={showRevoked} onCheckedChange={setShowRevoked} className="text-sm text-muted" />
            <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)} data-testid="apikey-create-open">
              Cheie nouă
            </Button>
          </>
        }
      >
        {keys.loading ? (
          <RowsSkeleton rows={2} />
        ) : keys.error && !keys.data ? (
          <div className="p-4">
            <LoadError error={keys.error} onRetry={keys.reload} what="cheile API" />
          </div>
        ) : list.length === 0 ? (
          <EmptyState
            variant="plain"
            title="Nicio cheie API"
            description="Creează o cheie de test ca să încerci integrarea fără să consumi din plan, apoi una live pentru producție."
            action={
              <Button variant="primary" onClick={() => setCreateOpen(true)}>
                Creează prima cheie
              </Button>
            }
          />
        ) : (
          <Table stack className="max-sm:!block sm:min-w-[680px]" data-testid="apikeys-table">
            <thead>
              <tr>
                <Th>Nume</Th>
                <Th>Mod</Th>
                <Th>Cheie</Th>
                <Th>Creată</Th>
                <Th>Ultima folosire</Th>
                <Th align="right">
                  <span className="sr-only">Acțiuni</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {list.map((k) => (
                <tr key={k.id} className={k.revokedAt ? "opacity-55" : undefined} data-testid={`apikey-${k.name}`}>
                  <Td primary>
                    <span className="font-semibold">{k.name}</span>
                  </Td>
                  <Td label="Mod">
                    <ModeBadge mode={k.mode} />
                  </Td>
                  <Td label="Cheie">
                    <code className="mono whitespace-nowrap text-xs">{k.prefix}…</code>
                  </Td>
                  <Td label="Creată" muted>
                    <span className="whitespace-nowrap">{formatDate(k.createdAt)}</span>
                    {k.createdByName && <span className="block text-xs text-faint max-sm:inline max-sm:before:content-['_·_']">{k.createdByName}</span>}
                  </Td>
                  <Td label="Ultima folosire" muted className="whitespace-nowrap">
                    {k.lastUsedAt ? <RelativeTime date={k.lastUsedAt} /> : <span className="text-faint">niciodată</span>}
                  </Td>
                  <Td align="right" className="w-px whitespace-nowrap">
                    {k.revokedAt ? (
                      <Badge>Revocată {formatDate(k.revokedAt, { withYear: false })}</Badge>
                    ) : (
                      <Button size="sm" variant="ghost" className="hover:!text-danger" onClick={() => setRevoking(k)}>
                        Revocă
                      </Button>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {keys.data && active.length > 0 && (
          <p className="border-t border-line px-4 py-2.5 text-xs text-muted">
            Vezi doar începutul cheii. Cheia completă se afișează o singură dată, la creare; dacă o pierzi, creezi alta și o revoci pe cea veche.
          </p>
        )}
      </TableContainer>

      <CreateKeyModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(k) => {
          setCreateOpen(false);
          setRevealed(k);
          keys.mutate((prev) => ({ data: [stripKey(k), ...(prev?.data ?? [])] }));
          onCreated?.();
        }}
      />

      <RevealModal
        open={Boolean(revealed)}
        title="Cheia ta API"
        description={revealed ? `„${revealed.name}” · ${revealed.mode === "live" ? "live" : "test"}` : undefined}
        secret={revealed?.key ?? ""}
        envVar="DEACORD_KEY"
        onClose={() => setRevealed(null)}
      />

      <ConfirmDialog
        open={Boolean(revoking)}
        onClose={() => setRevoking(null)}
        title={`Revoci cheia „${revoking?.name ?? ""}”?`}
        description="Integrările care o folosesc primesc imediat 401. Acțiunea nu poate fi anulată."
        confirmLabel="Revocă cheia"
        onConfirm={async () => {
          if (!revoking) return;
          await api(`/api/account/api-keys/${encodeURIComponent(revoking.id)}`, { method: "DELETE" });
          toast.success("Cheie revocată", revoking.name);
          await keys.reload();
        }}
      />
    </>
  );
}

function stripKey(k: Created): ApiKey {
  // cheia în clar nu rămâne în starea listei
  const { key, ...rest } = k;
  void key;
  return rest;
}

/* ----------------------------------------------------------------- creare */

function CreateKeyModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (k: Created) => void }) {
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"live" | "test">("test");
  const [error, setError] = useState<{ name?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  function close() {
    if (busy) return;
    setName("");
    setMode("test");
    setError({});
    onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError({ name: "Dă un nume cheii, ca s-o recunoști (ex. „Integrare ERP”)." });
      nameRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const created = await api<Created>("/api/account/api-keys", { json: { name: name.trim(), mode } });
      setName("");
      setMode("test");
      setError({});
      onCreated(created);
    } catch (err) {
      setError({ form: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      dismissible={!busy}
      title="Cheie API nouă"
      description="Cheia acționează în numele organizației, cu acces la plicuri, șabloane și trimiteri în masă."
      initialFocusRef={nameRef}
      footer={
        <>
          <Button onClick={close} disabled={busy}>
            Anulează
          </Button>
          <Button type="submit" form="apikey-form" variant="primary" loading={busy}>
            Creează cheia
          </Button>
        </>
      }
    >
      <form id="apikey-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field
          ref={nameRef}
          label="Nume"
          maxLength={80}
          placeholder="Integrare ERP"
          value={name}
          error={error.name}
          hint="Doar pentru tine: ce sistem o folosește."
          onChange={(e) => {
            setName(e.target.value);
            if (error.name) setError({});
          }}
        />
        <RadioGroup
          name="apikey-mode"
          label="Mod"
          variant="cards"
          value={mode}
          onValueChange={(v) => setMode(v as "live" | "test")}
          options={[
            {
              value: "test",
              label: "Test",
              description: "Plicuri de probă: nu se numără în consum, PDF-ul final are filigranul TEST.",
              aside: <ModeBadge mode="test" />,
            },
            {
              value: "live",
              label: "Live",
              description: "Plicuri reale, cu valoare juridică, numărate în consumul lunar.",
              aside: <ModeBadge mode="live" />,
            },
          ]}
        />
        {error.form && <Message tone="error">{error.form}</Message>}
      </form>
    </Modal>
  );
}

/* ---------------------------------------------------- afișare o singură dată */

/** Afișează un secret o singură dată; după închidere nu mai e păstrat nicăieri. */
export function RevealModal({
  open,
  title,
  description,
  secret,
  envVar,
  note,
  onClose,
}: {
  open: boolean;
  title: string;
  description?: string;
  secret: string;
  envVar: string;
  note?: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  function close() {
    setCopied(false);
    onClose();
  }
  return (
    <Modal
      open={open}
      onClose={close}
      dismissible={false}
      hideClose
      title={title}
      description={description}
      footer={
        <Button variant={copied ? "primary" : "default"} onClick={close} data-testid="reveal-close">
          {copied ? "Gata, am salvat-o" : "Închide"}
        </Button>
      }
    >
      <div className="flex flex-col gap-3.5">
        <Message tone="warn" title="Copiaz-o acum — nu o vei mai vedea">
          {note ?? "Din motive de securitate păstrăm doar o amprentă a ei. Dacă o pierzi, creezi alta."}
        </Message>
        <div className="flex items-center gap-2 rounded-lg border border-line-strong bg-bg py-1.5 pl-3 pr-1.5">
          <code className="mono min-w-0 flex-1 bg-transparent p-0 text-[13px] [overflow-wrap:anywhere]" data-testid="revealed-secret">
            {secret}
          </code>
          <CopyButton value={secret} variant="primary" onCopied={() => setCopied(true)} />
        </div>
        <p className="text-xs text-muted">
          Păstreaz-o ca variabilă de mediu, de exemplu <code>{envVar}</code>, niciodată în codul sursă sau în browser.
        </p>
      </div>
    </Modal>
  );
}
