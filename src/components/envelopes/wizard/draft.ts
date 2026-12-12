"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, ApiError, errorMessage } from "@/lib/client/api";
import type { EditorField } from "@/components/editor/types";
import type { EnvelopeDetail } from "../types";
import { docsFromDetail, signersPayload, type DraftDoc, type DraftSettings, type DraftSigner, type DraftState, type SaveStatus } from "./draft-state";

export * from "./draft-state";

type Dirty = { settings: Set<keyof DraftSettings>; people: boolean };

/**
 * Starea ciornei + salvare automată (PATCH debounced, câte o cerere pe rând).
 * Nimic nu se pierde: la demontare / închiderea tab-ului salvarea pendinte
 * pleacă cu `keepalive`.
 */
export function useEnvelopeDraft(initial: DraftState, opts: { tagsAllowed: boolean }) {
  const [state, setState] = useState<DraftState>(initial);
  const [status, setStatus] = useState<SaveStatus>({ kind: "idle" });
  const ref = useRef(state);
  const dirty = useRef<Dirty>({ settings: new Set(), people: false });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inflight = useRef<Promise<boolean> | null>(null);
  const again = useRef(false);
  const tagsAllowed = opts.tagsAllowed;
  const saveRef = useRef<() => Promise<boolean>>(() => Promise.resolve(true));

  // `ref` e mereu ultima stare (actualizată sincron), ca încărcările și salvările
  // pornite între două randări să vadă plicul deja creat.
  const apply = useCallback((fn: (s: DraftState) => DraftState) => {
    const next = fn(ref.current);
    ref.current = next;
    setState(next);
  }, []);
  const get = useCallback(() => ref.current, []);

  const buildPayload = useCallback(
    (d: Dirty) => {
      const s = ref.current;
      const body: Record<string, unknown> = {};
      for (const k of d.settings) {
        if (k === "tags" && !tagsAllowed) continue;
        if (k === "title" && !s.settings.title.trim()) continue;
        body[k] = k === "title" ? s.settings.title.trim() : s.settings[k];
      }
      let sentKeys: string[] = [];
      if (d.people) {
        const p = signersPayload(s);
        body.signers = p.signers;
        body.fields = p.fields;
        sentKeys = p.sentKeys;
      }
      return { body, sentKeys };
    },
    [tagsAllowed],
  );

  const save = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current);
    const envId = ref.current.envelopeId;
    if (!envId) return Promise.resolve(true);
    if (inflight.current) {
      again.current = true;
      return inflight.current.then(() => (inflight.current ? inflight.current : saveRef.current()));
    }
    const d = dirty.current;
    if (!d.people && d.settings.size === 0) {
      setStatus((st) => (st.kind === "pending" ? { kind: "saved", at: Date.now() } : st));
      return Promise.resolve(true);
    }
    dirty.current = { settings: new Set(), people: false };
    const { body, sentKeys } = buildPayload(d);
    if (Object.keys(body).length === 0) return Promise.resolve(true);
    setStatus({ kind: "saving" });
    const run = (async () => {
      try {
        const detail = await api<EnvelopeDetail>(`/api/v1/envelopes/${envId}`, { method: "PATCH", json: body });
        if (sentKeys.length) {
          const server = [...detail.signers].sort((a, b) => a.orderIndex - b.orderIndex);
          const map = new Map(sentKeys.map((k, i) => [k, server[i]?.id ?? null]));
          apply((s) => ({
            ...s,
            signers: s.signers.map((x) => (map.has(x.key) ? { ...x, serverId: map.get(x.key) ?? x.serverId } : x)),
          }));
        }
        const pending = dirty.current.people || dirty.current.settings.size > 0;
        setStatus(pending ? { kind: "pending" } : { kind: "saved", at: Date.now() });
        return true;
      } catch (e) {
        // repune ce n-a plecat, ca să reîncercăm
        for (const k of d.settings) dirty.current.settings.add(k);
        dirty.current.people = dirty.current.people || d.people;
        setStatus({
          kind: "error",
          message: errorMessage(e, "Modificările nu s-au salvat."),
          planLimit: e instanceof ApiError && e.isPlanLimit,
        });
        return false;
      }
    })();
    inflight.current = run.finally(() => {
      inflight.current = null;
      if (again.current) {
        again.current = false;
        void saveRef.current();
      }
    });
    return inflight.current;
  }, [apply, buildPayload]);
  useLayoutEffect(() => {
    saveRef.current = save;
  });

  const schedule = useCallback(
    (ms = 1200) => {
      clearTimeout(timer.current);
      setStatus((st) => (st.kind === "saving" ? st : { kind: "pending" }));
      timer.current = setTimeout(() => void save(), ms);
    },
    [save],
  );

  const setSettings = useCallback(
    (patch: Partial<DraftSettings>) => {
      apply((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
      for (const k of Object.keys(patch) as Array<keyof DraftSettings>) dirty.current.settings.add(k);
      schedule(patch.title !== undefined || patch.message !== undefined ? 1500 : 600);
    },
    [apply, schedule],
  );

  const setSigners = useCallback(
    (fn: (list: DraftSigner[]) => DraftSigner[]) => {
      apply((s) => {
        const signers = fn(s.signers);
        const signing = new Set(signers.filter((x) => x.role === "signer").map((x) => x.key));
        // câmpurile semnatarilor eliminați sau trecuți pe „primește copie” dispar
        return { ...s, signers, fields: s.fields.filter((f) => signing.has(f.partyId)) };
      });
      dirty.current.people = true;
      schedule(1200);
    },
    [apply, schedule],
  );

  const setFields = useCallback(
    (fields: EditorField[]) => {
      apply((s) => ({ ...s, fields }));
      dirty.current.people = true;
      schedule(1500);
    },
    [apply, schedule],
  );

  /** După o încărcare / creare: documentele (și id-ul plicului) vin de la server. */
  const attach = useCallback(
    (detail: EnvelopeDetail) => {
      const created = !ref.current.envelopeId;
      apply((s) => ({
        ...s,
        envelopeId: detail.id,
        docs: docsFromDetail(detail),
        fields: s.fields.filter((f) => detail.documents.some((d) => d.id === f.documentId)),
      }));
      if (created) {
        // ce s-a completat înainte de creare pleacă în următorul PATCH
        const s = ref.current.settings;
        if (s.message) dirty.current.settings.add("message");
        if (s.tags.length) dirty.current.settings.add("tags");
        if (ref.current.signers.length) dirty.current.people = true;
        if (dirty.current.people || dirty.current.settings.size) schedule(300);
        else setStatus({ kind: "saved", at: Date.now() });
      }
    },
    [apply, schedule],
  );

  const setDocs = useCallback((docs: DraftDoc[]) => apply((s) => ({ ...s, docs })), [apply]);

  // la demontare / închiderea paginii: ce e nesalvat pleacă cu keepalive
  useEffect(() => {
    const flushBeacon = () => {
      const d = dirty.current;
      const envId = ref.current.envelopeId;
      if (!envId || (!d.people && d.settings.size === 0)) return;
      const { body } = buildPayload(d);
      dirty.current = { settings: new Set(), people: false };
      try {
        void fetch(`/api/v1/envelopes/${envId}`, {
          method: "PATCH",
          keepalive: true,
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      } catch {
        // nimic de făcut
      }
    };
    window.addEventListener("pagehide", flushBeacon);
    return () => {
      window.removeEventListener("pagehide", flushBeacon);
      clearTimeout(timer.current);
      flushBeacon();
    };
  }, [buildPayload]);

  const hasUnsaved = () => dirty.current.people || dirty.current.settings.size > 0 || Boolean(inflight.current);

  return { state, get, status, setSettings, setSigners, setFields, attach, setDocs, save, hasUnsaved, apply };
}
