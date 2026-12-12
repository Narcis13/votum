"use client";

import Link from "next/link";
import { useEffect } from "react";
import {
  Badge,
  Button,
  EmptyState,
  KpiCard,
  Message,
  Skeleton,
  StatusBadge,
  Table,
  TableContainer,
  Td,
  Th,
  cx,
} from "@/components/ui";
import { LoadError, RowsSkeleton, downloadText } from "@/components/account/shared";
import { useResource } from "@/components/account/use-resource";
import { formatDateTime, formatNumber, formatRelative, plural } from "@/lib/client/format";
import { toCsv } from "./csv";

export type Batch = {
  id: string;
  name: string;
  templateId: string;
  templateName: string | null;
  status: "processing" | "done";
  total: number;
  created: number;
  failed: number;
  processed: number;
  errors: { row: number; error: string }[];
  createdBy: string;
  createdAt: string;
  envelopes?: { id: string; title: string; status: string; createdAt: string }[];
};

function Progress({ b, size = "md" }: { b: Batch; size?: "sm" | "md" }) {
  const pc = (n: number) => (b.total ? (n / b.total) * 100 : 0);
  return (
    <div
      className={cx("flex overflow-hidden rounded-full bg-hover", size === "sm" ? "h-1" : "h-1.5")}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={b.total}
      aria-valuenow={b.processed}
      aria-label={`${b.processed} din ${b.total} procesate`}
    >
      <div className="bg-ok transition-[width] duration-300" style={{ width: `${pc(b.created)}%` }} />
      <div className="bg-danger transition-[width] duration-300" style={{ width: `${pc(b.failed)}%` }} />
    </div>
  );
}

function BatchStatus({ b }: { b: Batch }) {
  if (b.status === "processing") return <Badge tone="accent">În lucru</Badge>;
  if (b.failed === 0) return <Badge tone="ok">Finalizată</Badge>;
  if (b.created === 0) return <Badge tone="danger">Eșuată</Badge>;
  return <Badge tone="warn">Cu erori</Badge>;
}

/* ------------------------------------------------------------------ lista */

export function BulkList() {
  const res = useResource<{ data: Batch[] }>("/api/v1/bulk");
  const processing = res.data?.data.some((b) => b.status === "processing");
  const reload = res.reload;
  useEffect(() => {
    if (!processing) return;
    const t = setInterval(() => void reload(), 2000);
    return () => clearInterval(t);
  }, [processing, reload]);

  if (res.error && !res.data) return <LoadError error={res.error} onRetry={res.reload} what="trimiterile" />;
  const list = res.data?.data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <ol className="grid gap-3 sm:grid-cols-3" aria-label="Cum funcționează">
        {[
          ["Alegi un șablon", "Documentul și rolurile semnatarilor, pregătite o singură dată."],
          ["Adaugi lista", "Un CSV, rânduri lipite din Excel sau completate direct — verificăm fiecare rând."],
          ["Trimitem plicurile", "Câte un plic separat pentru fiecare rând, urmărit individual."],
        ].map(([t, d], i) => (
          <li key={t} className="flex gap-3 rounded-lg border border-line px-4 py-3">
            <span className="num grid h-6 w-6 flex-none place-items-center rounded-full border border-line text-xs font-semibold text-muted">{i + 1}</span>
            <div>
              <div className="font-semibold">{t}</div>
              <p className="mt-0.5 text-sm text-muted">{d}</p>
            </div>
          </li>
        ))}
      </ol>

      <TableContainer title="Trimiterile anterioare">
        {res.loading ? (
          <RowsSkeleton rows={4} />
        ) : list.length === 0 ? (
          <EmptyState
            variant="plain"
            title="Nicio trimitere în masă încă"
            description="Prima ta trimitere apare aici, cu progresul și eventualele erori pe fiecare rând."
            action={
              <Button variant="primary" href="/app/bulk/new">
                Trimitere nouă
              </Button>
            }
          />
        ) : (
          <Table stack className="max-sm:!block" data-testid="bulk-batches">
            <thead>
              <tr>
                <Th>Trimitere</Th>
                <Th className="w-[120px]">Status</Th>
                <Th className="w-[220px]">Progres</Th>
                <Th className="w-[140px]">Creată</Th>
              </tr>
            </thead>
            <tbody>
              {list.map((b) => (
                <tr key={b.id} className="relative" data-testid="bulk-batch-row">
                  <Td primary>
                    <Link href={`/app/bulk/${b.id}`} className="font-medium after:absolute after:inset-0 hover:underline">
                      {b.name}
                    </Link>
                    <div className="text-xs text-muted">{b.templateName ?? "Șablon șters"}</div>
                  </Td>
                  <Td label="Status">
                    <BatchStatus b={b} />
                  </Td>
                  <Td label="Progres">
                    <div className="flex w-full flex-col gap-1.5 max-sm:max-w-[180px]">
                      <Progress b={b} size="sm" />
                      <span className="num text-xs text-muted">
                        {formatNumber(b.created)} trimise
                        {b.failed ? <span className="text-danger"> · {formatNumber(b.failed)} eșuate</span> : null} · din {formatNumber(b.total)}
                      </span>
                    </div>
                  </Td>
                  <Td label="Creată" muted>
                    <span title={formatDateTime(b.createdAt)}>{formatRelative(b.createdAt)}</span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </TableContainer>
    </div>
  );
}

/* --------------------------------------------------------------- progres */

export function BatchView({ id }: { id: string }) {
  const res = useResource<Batch>(`/api/v1/bulk/${id}`);
  const b = res.data;
  const processing = b?.status === "processing";
  const reload = res.reload;
  useEffect(() => {
    if (!processing) return;
    const t = setInterval(() => void reload(), 1500);
    return () => clearInterval(t);
  }, [processing, reload]);

  if (res.loading) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card h-[86px] p-4">
              <Skeleton width="40%" height={11} />
            </div>
          ))}
        </div>
        <Skeleton height={6} />
      </div>
    );
  }
  if (res.error && !b) return <LoadError error={res.error} onRetry={res.reload} what="trimiterea" />;
  if (!b) return null;

  const envelopes = b.envelopes ?? [];
  const pct = b.total ? Math.round((b.processed / b.total) * 100) : 0;

  function downloadErrors() {
    downloadText(
      `erori-${b!.name.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}.csv`,
      toCsv([["rand", "eroare"], ...b!.errors.map((e) => [String(e.row), e.error])]),
      "text/csv;charset=utf-8",
    );
  }

  return (
    <div className="flex flex-col gap-6" data-testid="bulk-batch" data-status={b.status}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <BatchStatus b={b} />
        {b.templateName && (
          <span>
            din{" "}
            <Link className="link" href={`/app/bulk/new?template=${b.templateId}`}>
              {b.templateName}
            </Link>
          </span>
        )}
        <span>· {formatDateTime(b.createdAt)}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Rânduri" value={formatNumber(b.total)} />
        <KpiCard label="Plicuri trimise" value={<span data-testid="bulk-created">{formatNumber(b.created)}</span>} />
        <KpiCard label="Eșuate" value={<span className={cx(b.failed && "text-danger")} data-testid="bulk-failed">{formatNumber(b.failed)}</span>} />
        <KpiCard label="Progres" value={`${pct}%`} sub={processing ? "se procesează…" : "gata"} />
      </div>
      <Progress b={b} />

      {processing && (
        <Message tone="info">Plicurile se creează unul câte unul. Poți închide pagina — trimiterea continuă pe server.</Message>
      )}

      {b.errors.length > 0 && (
        <TableContainer
          title={`Rânduri cu erori · ${formatNumber(b.errors.length)}`}
          actions={
            <Button size="sm" onClick={downloadErrors} data-testid="bulk-errors-csv">
              ↓ Descarcă erorile ca CSV
            </Button>
          }
        >
          <Table data-testid="bulk-errors">
            <thead>
              <tr>
                <Th className="w-[80px]" align="right">
                  Rând
                </Th>
                <Th>Eroare</Th>
              </tr>
            </thead>
            <tbody>
              {b.errors.map((e, i) => (
                <tr key={`${e.row}-${i}`}>
                  <Td align="right" numeric muted>
                    {e.row}
                  </Td>
                  <Td className="text-danger">{e.error}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableContainer>
      )}

      <TableContainer title={`Plicuri create · ${formatNumber(envelopes.length)}`}>
        {envelopes.length === 0 ? (
          <EmptyState
            variant="plain"
            title={processing ? "Se creează primele plicuri…" : "Niciun plic creat"}
            description={processing ? "Lista se actualizează automat." : "Toate rândurile au eșuat. Vezi erorile de mai sus, corectează lista și încearcă din nou."}
          />
        ) : (
          <Table stack className="max-sm:!block" data-testid="bulk-envelopes">
            <thead>
              <tr>
                <Th>Document</Th>
                <Th className="w-[140px]">Status</Th>
                <Th className="w-[140px]">Creat</Th>
              </tr>
            </thead>
            <tbody>
              {envelopes.map((e) => (
                <tr key={e.id} className="relative">
                  <Td primary>
                    <Link href={`/app/envelopes/${e.id}`} className="font-medium after:absolute after:inset-0 hover:underline" data-testid="bulk-envelope-link">
                      {e.title}
                    </Link>
                  </Td>
                  <Td label="Status">
                    <StatusBadge kind="envelope" status={e.status} />
                  </Td>
                  <Td label="Creat" muted>
                    {formatRelative(e.createdAt)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </TableContainer>

      {!processing && (
        <div className="flex flex-wrap gap-2">
          <Button href={`/app/bulk/new?template=${b.templateId}`} variant="primary">
            Trimitere nouă din același șablon
          </Button>
          <Button href="/app/bulk" variant="ghost">
            Toate trimiterile
          </Button>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {processing ? `${plural(b.processed, "rând procesat", "rânduri procesate")} din ${b.total}` : "Trimitere finalizată"}
      </p>
    </div>
  );
}
