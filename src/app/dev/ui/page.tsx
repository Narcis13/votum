import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { KitchenSink } from "./kitchen-sink";

export const metadata: Metadata = {
  title: "Kit UI",
  robots: { index: false, follow: false },
};

export default function DevUiPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <KitchenSink />;
}
