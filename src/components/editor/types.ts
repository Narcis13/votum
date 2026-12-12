import type { FieldType } from "@/components/envelopes/types";

export type { FieldType };

/** Un document din editor (PDF-ul original, normalizat de server). */
export type EditorDocument = { id: string; name: string; url: string; pageCount: number };

/** O parte care completează câmpuri: semnatar (plic) sau rol (șablon). */
export type EditorParty = { id: string; label: string; /** rând secundar, ex. emailul */ hint?: string };

/**
 * Un câmp. Coordonatele sunt procente (0–100) din pagina vizuală,
 * origine stânga-sus, `page` de la 1 — exact ce primește backendul.
 */
export type EditorField = {
  id: string;
  documentId: string;
  partyId: string;
  type: FieldType;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  required: boolean;
  label: string | null;
};

export type Rect = { x: number; y: number; width: number; height: number };
