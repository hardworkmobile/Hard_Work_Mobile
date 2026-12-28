import type { Metadata } from "next";
import { PublicChrome } from "@/components/public/PublicChrome";
import { GoogleAds } from "@/components/public/GoogleAds";
import { buildMetadata } from "@/lib/seo";
import { RATE } from "@/lib/marketing";
import { ChatWidget } from "@/components/public/ChatWidget";
import { chatEnabled } from "@/lib/chat-assistant";

export const metadata: Metadata = buildMetadata({
  title: "Hard Work Mobile — Mobile Mechanic in Chester County, PA",
  description: `Mobile auto repair that comes to you across Chester County, PA. Diagnostics, brakes, engine, suspension, electrical & maintenance at ${RATE}.`,
  path: "/",
});

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-gray-900">
      <GoogleAds />
      <PublicChrome>{children}</PublicChrome>
      {/* Shown only once ANTHROPIC_API_KEY is set. */}
      {chatEnabled() && <ChatWidget />}
    </div>
  );
}
