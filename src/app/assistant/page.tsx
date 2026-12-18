import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/session";
import { AssistantChat } from "./chat";

export const dynamic = "force-dynamic";
export const metadata = { title: "Assistant | UDS" };

export default async function AssistantPage() {
  const session = await getSession();
  if (!session) redirect("/lock?next=/assistant");
  return (
    <AppShell session={session} active="/assistant">
      <AssistantChat firstName={session.name.split(" ")[0]} />
    </AppShell>
  );
}
