"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Logo, LogoMark } from "@/components/brand";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  Chip,
  CodeBlock,
  ConfirmDialog,
  CopyButton,
  DescriptionList,
  Drawer,
  Dropdown,
  EmptyState,
  ENVELOPE_STATUS,
  Field,
  FileDrop,
  Kbd,
  KpiCard,
  Message,
  Modal,
  PageHeader,
  Pagination,
  PasswordStrength,
  QrCode,
  QuotaBar,
  RadioGroup,
  RelativeTime,
  SearchInput,
  Section,
  SegmentedControl,
  SIGNER_STATUS,
  Skeleton,
  Spinner,
  StatusBadge,
  Stepper,
  Switch,
  Table,
  TableContainer,
  TableEmptyRow,
  Tabs,
  TagInput,
  Td,
  Th,
  Tooltip,
  useToast,
  type EnvelopeStatus,
  type SignerStatus,
} from "@/components/ui";
import { formatBytes, formatDate, formatDateTime, formatRelative, formatRon, plural } from "@/lib/client/format";

const GROUPS = [
  ["brand", "Marcă"],
  ["actions", "Butoane"],
  ["status", "Badge-uri și chip-uri"],
  ["feedback", "Mesaje, toast, tooltip"],
  ["forms", "Formulare"],
  ["choice", "Alegeri"],
  ["nav", "Navigare"],
  ["overlays", "Overlay-uri"],
  ["layout", "Structură"],
  ["data", "Date"],
  ["table", "Tabel"],
  ["misc", "Diverse"],
  ["format", "Formatare"],
] as const;

function Group({ id, title, children, note }: { id: string; title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 border-t border-line pt-8">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold tracking-[-0.01em]">{title}</h2>
        {note && <p className="text-sm text-muted">{note}</p>}
      </div>
      <div className="flex flex-col gap-6">{children}</div>
    </section>
  );
}

function Demo({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className="min-w-0">
      <div className="mono mb-2 text-xs text-faint">{label}</div>
      <div className={className ?? "flex flex-wrap items-center gap-2"}>{children}</div>
    </div>
  );
}

const ROWS: Array<{ title: string; to: string; status: EnvelopeStatus; signers: string; at: number }> = [
  { title: "Contract de prestări servicii — Alfa Construct SRL", to: "Ioana Marinescu", status: "sent", signers: "1 / 2", at: -1000 * 60 * 14 },
  { title: "Proces-verbal de predare-primire", to: "Mihai Dobre", status: "completed", signers: "2 / 2", at: -1000 * 60 * 60 * 26 },
  { title: "Ofertă comercială Q1", to: "Ana Popa", status: "declined", signers: "0 / 1", at: -1000 * 60 * 60 * 24 * 4 },
  { title: "Act adițional nr. 3", to: "—", status: "draft", signers: "0 / 3", at: -1000 * 60 * 60 * 24 * 12 },
];

export function KitchenSink() {
  const toast = useToast();
  const [modal, setModal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [confirmTyped, setConfirmTyped] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [seg, setSeg] = useState("all");
  const [tab, setTab] = useState("details");
  const [tags, setTags] = useState<string[]>(["contracte", "2026"]);
  const [files, setFiles] = useState<File[]>([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(3);
  const [step, setStep] = useState(1);
  const [pwd, setPwd] = useState("Parola2026");
  const [msg, setMsg] = useState("");
  const [now] = useState(() => Date.now());

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 sm:px-8">
      <PageHeader
        breadcrumb={[{ label: "Dezvoltare", href: "/dev/ui" }, { label: "Kit UI" }]}
        title="Kit UI DeAcord"
        description="Toate componentele din src/components/ui, în toate stările. Pagina există doar în dezvoltare. Importă din @/components/ui."
        actions={
          <>
            <Button href="/dev/ui/shell" variant="default">
              Previzualizare cadru aplicație
            </Button>
            <Button href="/login" variant="ghost">
              Autentificare
            </Button>
          </>
        }
      />

      <nav aria-label="Grupuri" className="mb-10 flex flex-wrap gap-1.5">
        {GROUPS.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="chip">
            {label}
          </a>
        ))}
      </nav>

      <div className="flex flex-col gap-12">
        <Group id="brand" title="Marcă" note="Logo · LogoMark (src/components/brand.tsx)">
          <Demo label="<Logo size='sm' | 'md' | 'lg' />" className="flex flex-wrap items-center gap-8">
            <Logo size="sm" href={null} />
            <Logo size="md" href={null} />
            <Logo size="lg" href={null} />
            <Logo size="md" markOnly href={null} />
          </Demo>
          <Demo label="<LogoMark size={16|20|32|64|128} />" className="flex flex-wrap items-end gap-5">
            {[16, 20, 32, 64, 128].map((s) => (
              <LogoMark key={s} size={s} />
            ))}
            <span className="paper flex items-center gap-3 p-3">
              <LogoMark size={16} />
              <LogoMark size={32} />
            </span>
          </Demo>
        </Group>

        <Group id="actions" title="Butoane" note="variant · size · loading · href · block · leading/trailing">
          <Demo label="variant (size md = 32px)">
            <Button>Implicit</Button>
            <Button variant="primary">Trimite la semnat</Button>
            <Button variant="ghost">Anulează</Button>
            <Button variant="danger">Anulează plicul</Button>
          </Demo>
          <Demo label="size sm · md · lg · xl">
            <Button size="sm">Mic</Button>
            <Button size="md">Mediu</Button>
            <Button size="lg" variant="primary">
              Mare
            </Button>
            <Button size="xl" variant="primary" trailing={<span aria-hidden>→</span>}>
              Foarte mare
            </Button>
          </Demo>
          <Demo label="stări: loading · disabled · href · link extern">
            <Button loading variant="primary">
              Se trimite
            </Button>
            <Button loading>Se salvează</Button>
            <Button disabled>Dezactivat</Button>
            <Button variant="primary" disabled>
              Primar dezactivat
            </Button>
            <Button href="/app">Link intern</Button>
            <Button href="https://example.com" variant="ghost" trailing={<span aria-hidden>↗</span>}>
              Link extern
            </Button>
          </Demo>
          <Demo label="block" className="max-w-sm">
            <Button variant="primary" block size="lg">
              Lățime completă
            </Button>
          </Demo>
        </Group>

        <Group id="status" title="Badge-uri și chip-uri">
          <Demo label="<Badge tone>">
            <Badge>Neutru</Badge>
            <Badge tone="accent">Accent</Badge>
            <Badge tone="ok">OK</Badge>
            <Badge tone="warn">Atenție</Badge>
            <Badge tone="danger">Eroare</Badge>
            <Badge tone="pillar">Pilon</Badge>
            <Badge tone="accent" uppercase={false}>
              fără uppercase
            </Badge>
          </Demo>
          <Demo label="<StatusBadge kind='envelope'> — ENVELOPE_STATUS">
            {(Object.keys(ENVELOPE_STATUS) as EnvelopeStatus[]).map((s) => (
              <StatusBadge key={s} kind="envelope" status={s} />
            ))}
          </Demo>
          <Demo label="<StatusBadge kind='signer'> — SIGNER_STATUS">
            {(Object.keys(SIGNER_STATUS) as SignerStatus[]).map((s) => (
              <StatusBadge key={s} kind="signer" status={s} />
            ))}
          </Demo>
          <Demo label="<Chip> · active · onRemove · static">
            <Chip onClick={() => {}}>Filtru</Chip>
            <Chip active onClick={() => {}}>
              Activ
            </Chip>
            <Chip onRemove={() => toast.info("Etichetă eliminată")}>contracte</Chip>
            <Chip as="static">static</Chip>
          </Demo>
        </Group>

        <Group id="feedback" title="Mesaje, toast, tooltip">
          <div className="grid gap-3 md:grid-cols-2">
            <Message tone="info">Plicul se trimite după ce adaugi cel puțin un semnatar.</Message>
            <Message tone="ok">Setările au fost salvate.</Message>
            <Message tone="warn" title="Ai folosit 4 din 5 plicuri luna aceasta">
              Treci pe Business pentru plicuri nelimitate.
            </Message>
            <Message
              tone="error"
              title="Nu am putut trimite plicul"
              action={
                <Button size="sm" variant="danger">
                  Reîncearcă
                </Button>
              }
            >
              Serverul de email nu a răspuns.
            </Message>
            <Message tone="info" onDismiss={() => toast.info("Mesaj închis")}>
              Mesaj cu buton de închidere.
            </Message>
          </div>
          <Demo label="useToast(): success · error · info · warn · show({ action })">
            <Button onClick={() => toast.success("Plic trimis", "2 semnatari au primit linkul pe email.")}>Succes</Button>
            <Button onClick={() => toast.error("Trimiterea a eșuat", "Verifică adresa de email a semnatarului.")}>Eroare</Button>
            <Button onClick={() => toast.info("Reamintire programată pentru mâine, 09:00")}>Info</Button>
            <Button onClick={() => toast.warn("Trialul se termină în 3 zile")}>Atenție</Button>
            <Button
              onClick={() =>
                toast.show({ title: "Plic anulat", tone: "info", action: { label: "Anulează", onClick: () => toast.success("Restaurat") } })
              }
            >
              Cu acțiune
            </Button>
          </Demo>
          <Demo label="<Tooltip content>">
            <Tooltip content="Semnătură avansată: semnatarul confirmă cu un cod OTP primit pe telefon.">
              <Button variant="ghost">Ce e semnătura avansată?</Button>
            </Tooltip>
            <Tooltip content="Jos" side="bottom">
              <Button size="sm">Tooltip jos</Button>
            </Tooltip>
          </Demo>
        </Group>

        <Group id="forms" title="Formulare" note="Field (input · textarea · select) · SearchInput · TagInput · FileDrop · PasswordStrength">
          <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
            <Field label="Titlul documentului" placeholder="Contract de prestări servicii" hint="Apare în emailul primit de semnatari." />
            <Field label="Email" type="email" defaultValue="ana@" error="Adresa de email nu pare validă." />
            <Field label="Firmă" optional placeholder="Demo SRL" />
            <Field label="Parolă" type="password" revealable defaultValue="secret123" labelAside={<a className="link">Ai uitat parola?</a>} />
            <Field
              as="textarea"
              label="Mesaj pentru semnatari"
              counter
              maxLength={280}
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              placeholder="Bună ziua, vă rog să semnați contractul atașat."
            />
            <div className="flex flex-col gap-5">
              <Field
                as="select"
                label="Reamintire automată"
                defaultValue="3"
                options={[
                  { value: "0", label: "Fără reamintiri" },
                  { value: "1", label: "Zilnic" },
                  { value: "3", label: "La 3 zile" },
                  { value: "7", label: "Săptămânal" },
                ]}
              />
              <Field label="Dezactivat" disabled defaultValue="Nu poate fi editat" />
            </div>
            <Field label="Size sm (32px)" size="sm" placeholder="sm" />
            <Field label="Size lg (44px)" size="lg" placeholder="lg" />
          </div>
          <Demo label="Input sm + Button md aliniate (32px)" className="flex max-w-md items-center gap-2">
            <SearchInput size="sm" placeholder="Caută documente…" onSearch={setQuery} shortcut="/" className="flex-1" />
            <Button>Filtre</Button>
          </Demo>
          <p className="-mt-3 text-xs text-muted">
            onSearch (debounced): <span className="mono text-text">{JSON.stringify(query)}</span>
          </p>
          <Demo label="<SearchInput size='md' />" className="max-w-md">
            <SearchInput placeholder="Caută după titlu, semnatar sau email" className="w-full" />
          </Demo>
          <Demo label="<TagInput> — Enter sau virgulă adaugă; Backspace șterge" className="max-w-md">
            <TagInput value={tags} onChange={setTags} suggestions={["HR", "vânzări", "furnizori"]} maxTags={6} className="w-full" label="Etichete" />
          </Demo>
          <Demo label="<FileDrop accept='.pdf' multiple maxSizeMb={15}>" className="max-w-xl">
            <FileDrop files={files} onFilesChange={setFiles} accept=".pdf,application/pdf" multiple maxSizeMb={15} maxFiles={10} className="w-full" />
          </Demo>
          <Demo label="<PasswordStrength>" className="flex max-w-sm flex-col gap-2">
            <Field label="Parolă nouă" type="password" revealable value={pwd} onChange={(e) => setPwd(e.target.value)} className="w-full" />
            <PasswordStrength password={pwd} className="w-full" />
          </Demo>
        </Group>

        <Group id="choice" title="Alegeri" note="Checkbox · Switch · RadioGroup">
          <div className="grid gap-8 md:grid-cols-2">
            <div className="flex flex-col gap-3">
              <Checkbox label="Trimite-mi o copie a documentului semnat" defaultChecked />
              <Checkbox label="Ordine de semnare" description="Fiecare semnatar primește linkul după ce semnează cel dinainte." />
              <Checkbox label="Nedeterminat" indeterminate readOnly />
              <Checkbox label="Dezactivat" disabled />
            </div>
            <div className="flex flex-col gap-4">
              <Switch label="Notificări pe email" defaultChecked />
              <Switch label="Semnătură avansată implicit" description="Semnatarii confirmă cu un cod OTP." />
              <Switch label="Rând de setări (layout='between')" description="Eticheta stânga, comutatorul dreapta." layout="between" defaultChecked />
              <Switch label="Dezactivat" disabled />
            </div>
            <RadioGroup
              name="level"
              label="Nivel de semnătură"
              defaultValue="simple"
              options={[
                { value: "simple", label: "Simplă", description: "Semnătură desenată sau tastată." },
                { value: "advanced", label: "Avansată", description: "Plus cod OTP pe SMS sau email.", aside: <Badge tone="accent">Pro</Badge> },
                { value: "qes", label: "Calificată", description: "Nu e disponibilă în DeAcord.", disabled: true },
              ]}
            />
            <RadioGroup
              name="billing"
              label="Facturare"
              variant="cards"
              defaultValue="yearly"
              options={[
                { value: "monthly", label: "Lunar", description: "39 RON / utilizator / lună" },
                { value: "yearly", label: "Anual", description: "31 RON / utilizator / lună", aside: <Badge tone="ok">−20%</Badge> },
              ]}
            />
          </div>
        </Group>

        <Group id="nav" title="Navigare" note="SegmentedControl · Tabs · Stepper · Pagination">
          <Demo label="<SegmentedControl> (radiogroup, săgeți ← →)">
            <SegmentedControl
              label="Filtru status"
              value={seg}
              onValueChange={setSeg}
              options={[
                { value: "all", label: "Toate", count: 128 },
                { value: "sent", label: "În semnare", count: 12 },
                { value: "completed", label: "Semnate", count: 109 },
                { value: "draft", label: "Ciorne", count: 7 },
              ]}
            />
            <SegmentedControl
              label="Perioadă"
              size="sm"
              value="30"
              options={[
                { value: "7", label: "7 zile", href: "/dev/ui?p=7" },
                { value: "30", label: "30 de zile", href: "/dev/ui?p=30" },
                { value: "365", label: "1 an", href: "/dev/ui?p=365" },
              ]}
            />
          </Demo>
          <Demo label="<Tabs> cu panouri" className="block">
            <Tabs
              label="Detalii plic"
              value={tab}
              onValueChange={setTab}
              items={[
                { value: "details", label: "Detalii", content: <p className="text-muted">Panoul „Detalii”.</p> },
                { value: "signers", label: "Semnatari", count: 3, content: <p className="text-muted">Panoul „Semnatari”.</p> },
                { value: "audit", label: "Jurnal de audit", content: <p className="text-muted">Panoul „Jurnal”.</p> },
                { value: "api", label: "Webhooks", badge: <Badge tone="accent">Pro</Badge>, content: <p className="text-muted">Panoul „Webhooks”.</p> },
              ]}
            />
          </Demo>
          <Demo label="<Tabs> cu href (sub-pagini)" className="block">
            <Tabs
              label="Setări"
              value="security"
              items={[
                { value: "profile", label: "Profil", href: "/dev/ui#nav" },
                { value: "security", label: "Securitate", href: "/dev/ui#nav" },
                { value: "sessions", label: "Sesiuni", href: "/dev/ui#nav" },
              ]}
            />
          </Demo>
          <Demo label="<Stepper current onStepClick>" className="block">
            <Stepper
              current={step}
              onStepClick={setStep}
              steps={[{ label: "Documente" }, { label: "Semnatari" }, { label: "Câmpuri" }, { label: "Trimitere" }]}
            />
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))}>
                ← Înapoi
              </Button>
              <Button size="sm" variant="primary" onClick={() => setStep((s) => Math.min(3, s + 1))}>
                Continuă →
              </Button>
            </div>
          </Demo>
          <Demo label="<Pagination page pageCount total pageSize>" className="block">
            <Pagination page={page} pageCount={12} total={287} pageSize={25} onPageChange={setPage} />
          </Demo>
        </Group>

        <Group id="overlays" title="Overlay-uri" note="Modal · ConfirmDialog · Drawer · Dropdown — Esc, Tab blocat, click pe scrim">
          <Demo label="deschide">
            <Button onClick={() => setModal(true)}>Modal</Button>
            <Button variant="danger" onClick={() => setConfirm(true)}>
              ConfirmDialog
            </Button>
            <Button onClick={() => setConfirmTyped(true)}>ConfirmDialog cu text</Button>
            <Button onClick={() => setDrawer(true)}>Drawer</Button>
            <Dropdown
              trigger={<Button>Acțiuni ▾</Button>}
              items={[
                { label: "Descarcă PDF-ul semnat", onSelect: () => toast.info("Descărcare") },
                { label: "Trimite reamintire", description: "Doar semnatarilor care nu au semnat", onSelect: () => toast.success("Reamintire trimisă") },
                { label: "Duplică", meta: "D", onSelect: () => {} },
                { label: "Dezactivat", disabled: true },
                { type: "separator" },
                { label: "Anulează plicul", tone: "danger", onSelect: () => setConfirm(true) },
              ]}
            />
            <Dropdown
              align="end"
              label="Organizații"
              trigger={<Button variant="ghost">Organizație ▾</Button>}
              items={[
                { type: "label", label: "Organizațiile tale" },
                { label: "Demo SRL", meta: "Proprietar", checked: true },
                { label: "Alfa Construct SRL", meta: "Membru", checked: false },
              ]}
            />
          </Demo>
          <Modal
            open={modal}
            onClose={() => setModal(false)}
            title="Adaugă semnatar"
            description="Primește linkul de semnare pe canalul ales."
            footer={
              <>
                <Button onClick={() => setModal(false)}>Anulează</Button>
                <Button variant="primary" onClick={() => setModal(false)}>
                  Adaugă
                </Button>
              </>
            }
          >
            <div className="flex flex-col gap-4">
              <Field label="Nume" placeholder="Ioana Marinescu" />
              <Field label="Email" type="email" placeholder="ioana@firma.ro" />
              <Field as="select" label="Canal" options={[{ value: "email", label: "Email" }, { value: "sms", label: "SMS" }, { value: "wa", label: "WhatsApp" }]} />
            </div>
          </Modal>
          <ConfirmDialog
            open={confirm}
            onClose={() => setConfirm(false)}
            onConfirm={() => new Promise((r) => setTimeout(r, 800))}
            title="Anulezi plicul?"
            description="Semnatarii nu mai pot semna. Semnăturile deja colectate rămân în jurnalul de audit."
            confirmLabel="Anulează plicul"
            cancelLabel="Renunță"
          />
          <ConfirmDialog
            open={confirmTyped}
            onClose={() => setConfirmTyped(false)}
            onConfirm={() => Promise.reject(new Error("Nu ai drepturi pentru această acțiune."))}
            title="Ștergi organizația?"
            description="Toate documentele, șabloanele și cheile API vor fi șterse definitiv."
            confirmLabel="Șterge definitiv"
            confirmText="Demo SRL"
          />
          <Drawer
            open={drawer}
            onClose={() => setDrawer(false)}
            title="Filtre"
            description="Restrânge lista de documente."
            footer={
              <>
                <Button variant="ghost" onClick={() => setDrawer(false)}>
                  Resetează
                </Button>
                <Button variant="primary" onClick={() => setDrawer(false)}>
                  Aplică
                </Button>
              </>
            }
          >
            <div className="flex flex-col gap-5">
              <Field as="select" label="Status" options={[{ value: "", label: "Toate" }, { value: "sent", label: "În semnare" }]} />
              <TagInput value={tags} onChange={setTags} label="Etichete" />
              <Checkbox label="Doar documentele mele" />
            </div>
          </Drawer>
        </Group>

        <Group id="layout" title="Structură" note="PageHeader · Card · Section · EmptyState">
          <div className="card p-5">
            <PageHeader
              className="!mb-0"
              back={{ href: "/dev/ui", label: "Documente" }}
              title="Contract de prestări servicii — Alfa Construct SRL"
              meta={
                <>
                  <StatusBadge kind="envelope" status="sent" />
                  <span>Trimis {formatRelative(now - 7200000, now)}</span>
                  <span aria-hidden>·</span>
                  <span>2 semnatari</span>
                </>
              }
              actions={
                <>
                  <Button>Trimite reamintire</Button>
                  <Button variant="primary">Descarcă</Button>
                </>
              }
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Card
              title="Date de facturare"
              description="Apar pe facturile emise."
              actions={<Button size="sm">Editează</Button>}
              footer={
                <>
                  <Button variant="ghost">Anulează</Button>
                  <Button variant="primary">Salvează</Button>
                </>
              }
            >
              <DescriptionList
                items={[
                  { term: "Firmă", detail: "Demo SRL" },
                  { term: "CUI", detail: <span className="num">RO12345678</span> },
                  { term: "Adresă", detail: "Str. Exemplu 10, București" },
                ]}
              />
            </Card>
            <Card padding="none" title="Card fără padding" description="Pentru liste și tabele.">
              <ul className="divide-y divide-line">
                {["Ioana Marinescu", "Mihai Dobre", "Ana Popa"].map((n, i) => (
                  <li key={n} className="flex items-center gap-3 px-4 py-2.5">
                    <Avatar name={n} />
                    <span className="flex-1 truncate">{n}</span>
                    <StatusBadge kind="signer" status={(["signed", "viewed", "notified"] as const)[i]} />
                  </li>
                ))}
              </ul>
            </Card>
          </div>
          <Section title="Section (eyebrow)" description="Grupare fără suprafață." actions={<Button size="sm" variant="ghost">Vezi tot →</Button>}>
            <div className="grid gap-3 sm:grid-cols-3">
              <KpiCard label="Trimise luna aceasta" value="48" delta={12} deltaSuffix=" față de noiembrie" />
              <KpiCard label="Timp median de semnare" value="3 h 20 min" delta={-18} deltaSuffix="%" invertDelta />
              <KpiCard label="Trimiteri API" value="37" sub="din 50 incluse" aside={<Badge tone="accent">Pro</Badge>} />
            </div>
          </Section>
          <EmptyState
            title="Niciun document încă"
            description="Încarcă un PDF, adaugă semnatarii și trimite-l la semnat. Durează câteva minute."
            action={
              <>
                <Button variant="primary" href="/app/new">
                  Trimite la semnat
                </Button>
                <Button variant="ghost" href="/app/templates">
                  Pornește de la un șablon
                </Button>
              </>
            }
            footnote={<Link href="/docs/ghid-semnare" className="link">Cum funcționează →</Link>}
          />
        </Group>

        <Group id="data" title="Date" note="KpiCard · QuotaBar · DescriptionList · Skeleton">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <QuotaBar label="Plicuri luna aceasta" value={2} max={5} />
              <QuotaBar label="Plicuri luna aceasta" value={4} max={5} />
              <QuotaBar label="Plicuri luna aceasta" value={5} max={5} />
              <QuotaBar label="Plicuri luna aceasta" value={48} max={null} />
            </div>
            <DescriptionList
              layout="grid"
              columns={2}
              items={[
                { term: "Creat", detail: formatDateTime(now - 86400000 * 3) },
                { term: "Expiră", detail: formatDate(now + 86400000 * 27) },
                { term: "Nivel", detail: "Avansată (OTP)" },
                { term: "Hash SHA-256", detail: <span className="mono break-all text-xs">9f2c…a41e</span> },
              ]}
            />
            <div className="card flex flex-col gap-3 p-4">
              <Skeleton width="40%" height={14} />
              <Skeleton lines={3} />
            </div>
            <div className="flex items-center gap-4">
              <Skeleton width={28} height={28} rounded="full" />
              <Skeleton width={120} height={32} rounded="md" />
              <Spinner />
              <Spinner size="lg" className="text-accent" />
            </div>
          </div>
        </Group>

        <Group id="table" title="Tabel" note="TableContainer · Table stack · Th · Td · TableEmptyRow — sub 640px rândurile se stivuiesc">
          <TableContainer
            title="Documente recente"
            actions={<SearchInput size="sm" placeholder="Caută…" className="w-56 max-sm:w-full" />}
            footer={<Pagination page={1} pageCount={3} total={64} pageSize={25} onPageChange={() => {}} />}
          >
            <Table stack>
              <thead>
                <tr>
                  <Th>Document</Th>
                  <Th>Status</Th>
                  <Th align="right">Semnături</Th>
                  <Th align="right">Actualizat</Th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r.title}>
                    <Td primary>
                      <Link href="/dev/ui#table" className="block font-semibold hover:text-accent">
                        {r.title}
                      </Link>
                      <span className="text-sm text-muted">{r.to}</span>
                    </Td>
                    <Td label="Status">
                      <StatusBadge kind="envelope" status={r.status} />
                    </Td>
                    <Td label="Semnături" align="right" numeric>
                      {r.signers}
                    </Td>
                    <Td label="Actualizat" align="right" muted>
                      <RelativeTime date={now + r.at} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableContainer>
          <TableContainer>
            <Table minWidth={560}>
              <thead>
                <tr>
                  <Th>Cheie</Th>
                  <Th>Mod</Th>
                  <Th align="right">Ultima folosire</Th>
                </tr>
              </thead>
              <tbody>
                <TableEmptyRow colSpan={3}>Nicio cheie API încă.</TableEmptyRow>
              </tbody>
            </Table>
          </TableContainer>
        </Group>

        <Group id="misc" title="Diverse" note="CopyButton · CodeBlock · QrCode · Kbd · Avatar · RelativeTime">
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
            <div className="flex min-w-0 flex-col gap-4">
              <Demo label="<CopyButton value>">
                <code className="mono truncate">deacord_test_demo_key…0001</code>
                <CopyButton value="deacord_test_demo_key_for_agents_0000000000000001" />
              </Demo>
              <CodeBlock
                language="bash"
                code={`curl https://deacord.eu/api/v1/envelopes \\\n  -H "Authorization: Bearer $DEACORD_API_KEY" \\\n  -F file=@contract.pdf \\\n  -F 'signers=[{"name":"Ioana Marinescu","email":"ioana@firma.ro"}]'`}
              />
              <Demo label="<Kbd> · <Avatar>">
                <Kbd>Esc</Kbd>
                <Kbd>⌘</Kbd>
                <Kbd>K</Kbd>
                <Kbd>/</Kbd>
                <Avatar name="Ana Demo" size="sm" />
                <Avatar name="Ioana Marinescu" />
                <Avatar name="ștefan țăranu" size="lg" />
              </Demo>
            </div>
            <Demo label="<QrCode value> (TOTP)" className="flex flex-col items-start gap-2">
              <QrCode value="otpauth://totp/DeAcord:demo%40deacord.eu?secret=JBSWY3DPEHPK3PXP&issuer=DeAcord" label="Cod QR pentru aplicația de autentificare" />
              <span className="text-xs text-muted">Scanează cu aplicația de autentificare.</span>
            </Demo>
          </div>
        </Group>

        <Group id="format" title="Formatare" note="@/lib/client/format — ora României">
          <DescriptionList
            items={[
              { term: "formatDate(now)", detail: formatDate(now) },
              { term: "formatDate(now, { style: 'long' })", detail: formatDate(now, { style: "long" }) },
              { term: "formatDateTime(now)", detail: formatDateTime(now) },
              { term: "formatRelative(−3 min)", detail: formatRelative(now - 180000, now) },
              { term: "formatRelative(−5 h)", detail: formatRelative(now - 5 * 3600000, now) },
              { term: "formatRelative(−4 zile)", detail: formatRelative(now - 4 * 86400000, now) },
              { term: "formatRelative(+9 zile)", detail: formatRelative(now + 9 * 86400000, now) },
              { term: "formatBytes(1_482_000)", detail: formatBytes(1482000) },
              { term: "formatRon(39) · formatRon(0.8)", detail: `${formatRon(39, { perMonth: true })} · ${formatRon(0.8)}` },
              { term: "plural 1 · 2 · 20 · 101 · 120", detail: [1, 2, 20, 101, 120].map((n) => plural(n, "document", "documente")).join(" · ") },
            ]}
          />
        </Group>
      </div>
    </div>
  );
}
