"use client";

import { fieldId, makeField } from "@/components/editor/geometry";
import type { EditorField } from "@/components/editor/types";
import { openPdf } from "@/components/pdf/pdfjs";

/**
 * Plasează câte un câmp de semnătură pentru fiecare parte dată, pe ultima
 * pagină a ultimului document: două coloane, de jos în sus, cu margini de 8%.
 */
export async function autoPlaceSignatures(
  doc: { id: string; url: string },
  partyIds: string[],
  existing: EditorField[],
): Promise<EditorField[]> {
  const { pages } = await openPdf(doc.url);
  const pageNo = pages.length;
  const size = pages[pageNo - 1];
  const sample = makeField("signature", { id: "x", documentId: doc.id, partyId: "x", page: pageNo, cx: 50, cy: 50 }, size);
  const w = sample.width;
  const h = sample.height;
  const gapY = (14 / size.height) * 100; // ~5 mm
  const rows = Math.ceil(partyIds.length / 2);
  const bottom = 92;
  const placed: EditorField[] = partyIds.map((partyId, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = col === 0 ? 8 : 92 - w;
    const y = bottom - (rows - row) * (h + gapY) + gapY;
    return makeField(
      "signature",
      { id: fieldId(), documentId: doc.id, partyId, page: pageNo, cx: x + w / 2, cy: Math.max(h / 2, y + h / 2) },
      size,
    );
  });
  return [...existing, ...placed];
}
