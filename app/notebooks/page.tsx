import { redirect } from "next/navigation";
import { NotebookShelf } from "@/components/notebook-shelf";
import { getCurrentUser } from "@/lib/auth";
import { getNotebooksForUser } from "@/lib/notebooks";

export default async function NotebooksPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const notebooks = await getNotebooksForUser(user.id);

  return (
    <NotebookShelf
      email={user.email}
      name={user.name}
      notebooks={notebooks.map((notebook) => ({
        id: notebook.id,
        name: notebook.name,
        template: notebook.template,
        coverImage: notebook.coverKey
          ? `/api/notebooks/cover?key=${encodeURIComponent(notebook.coverKey)}`
          : notebook.coverUrl,
      }))}
    />
  );
}
