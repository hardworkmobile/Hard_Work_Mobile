import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";

// Every staff page calls this itself. A layout check alone isn't enough: layouts
// can be skipped on client-side navigation requests. Also turns away staff whose
// account was deactivated after they signed in.
export async function requireStaffPage() {
  const u = requireStaff(await auth());
  if (!u?.id) redirect("/login");
  const user = await prisma.user.findUnique({ where: { id: u.id }, select: { active: true } });
  if (!user?.active) redirect("/login");
  return u;
}
