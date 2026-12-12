import { redirect } from "next/navigation";

// Old password-reset links now lead to the code sign-in.
export default function Page() {
  redirect("/portal/login");
}
