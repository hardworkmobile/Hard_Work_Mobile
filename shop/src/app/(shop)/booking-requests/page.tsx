import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { BookingRequestsClient } from "./BookingRequestsClient";

import { requireStaffPage } from "@/lib/require-staff-page";
export const metadata = { title: "Booking Requests" };

export default async function BookingRequestsPage() {
  await requireStaffPage();
  const session = await auth();
  if (!session) redirect("/login");

  return <BookingRequestsClient />;
}
