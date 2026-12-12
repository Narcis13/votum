"use client";

import { useRef, type ReactNode, type RefObject } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { cx } from "@/components/ui";
import { PdfCanvas } from "./pdf-canvas";
import { useInView } from "./use-pdf";

export type PdfPageProps = {
  doc: PDFDocumentProxy;
  pageNumber: number;
  /** Lățimea CSS a paginii; înălțimea rezultă din raportul paginii. */
  width: number;
  /** Raportul înălțime / lățime al paginii. */
  ratio: number;
  /** Containerul care derulează (pentru randare leneșă). */
  scrollRoot?: RefObject<HTMLElement | null> | null;
  /** Straturi peste pagină (câmpuri), poziționate în procente. */
  children?: ReactNode;
  className?: string;
  /** Atribute pe elementul paginii (ex. data-page pentru editor). */
  dataAttrs?: Record<string, string | number>;
  pageRef?: (el: HTMLDivElement | null) => void;
};

/** Pagină albă (singura suprafață albă) cu canvasul pdf.js randat doar când e aproape de ecran. */
export function PdfPage({ doc, pageNumber, width, ratio, scrollRoot = null, children, className, dataAttrs, pageRef }: PdfPageProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const active = useInView(ref, scrollRoot, "120% 0px");
  return (
    <div
      ref={(el) => {
        ref.current = el;
        pageRef?.(el);
      }}
      {...Object.fromEntries(Object.entries(dataAttrs ?? {}).map(([k, v]) => [k, String(v)]))}
      className={cx("paper relative flex-none select-none overflow-hidden", className)}
      style={{ width, height: Math.round(width * ratio) }}
    >
      <span aria-hidden className="num absolute inset-0 grid place-items-center text-xs text-faint">
        {pageNumber}
      </span>
      <PdfCanvas doc={doc} pageNumber={pageNumber} cssWidth={width} active={active} />
      {children}
    </div>
  );
}
