import Link from "next/link";
import { redirect } from "next/navigation";
import { Wrench } from "lucide-react";
import { auth } from "@/auth";
import { SignOutButton } from "@/components/portal/SignOutButton";

export default async function PortalDashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const user = session?.user as { name?: string; userType?: string } | undefined;
  if (!user || user.userType !== "customer") redirect("/portal/login");

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-[#1e2833] text-white print:hidden">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-[#d4af37]" />
            <span className="font-bold">Hard Work <span className="text-[#d4af37]">Mobile</span></span>
          </Link>
          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-gray-300 sm:inline">{user.name}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
