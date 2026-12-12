import "../(marketing)/marketing.css";
import { DocsNav } from "@/components/docs-nav";
import { MarketingChrome } from "@/components/marketing/chrome";

export default function DocsLayout({ children }: LayoutProps<"/docs">) {
  return (
    <MarketingChrome>
      <div className="mk-container grid grid-cols-[minmax(0,1fr)] gap-10 pb-24 pt-10 md:pt-14 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16">
        <aside>
          <DocsNav />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </MarketingChrome>
  );
}
