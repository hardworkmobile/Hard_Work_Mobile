import { PostForm } from "@/components/admin/PostForm";

import { requireStaffPage } from "@/lib/require-staff-page";
export const metadata = { title: "New Post — Shop Manager" };

export default async function NewPostPage() {
  await requireStaffPage();
  return <PostForm />;
}
