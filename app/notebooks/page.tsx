import { redirect } from "next/navigation";
import { NotebookShelf } from "@/components/notebook-shelf";
import { getCurrentUser } from "@/lib/auth";

export default async function NotebooksPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  return <NotebookShelf name={user.name} email={user.email} />;
}
