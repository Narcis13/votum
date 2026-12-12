import "./marketing.css";
import { MarketingChrome } from "@/components/marketing/chrome";

export default function MarketingLayout({ children }: LayoutProps<"/">) {
  return <MarketingChrome>{children}</MarketingChrome>;
}
