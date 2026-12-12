import "../(marketing)/marketing.css";
import { MarketingChrome } from "@/components/marketing/chrome";

export default function VerifyLayout({ children }: LayoutProps<"/verify">) {
  return <MarketingChrome>{children}</MarketingChrome>;
}
