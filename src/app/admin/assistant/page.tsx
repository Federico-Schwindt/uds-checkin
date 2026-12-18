import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { AssistantChat } from "@/app/assistant/chat";

export const dynamic = "force-dynamic";
export const metadata = { title: "Assistant | UDS Admin" };

export default async function AdminAssistantPage() {
  const session = await getSession();
  if (!session) redirect("/lock?next=/admin/assistant");
  if (session.role !== "admin") redirect("/assistant");
  return (
    <div className="space-y-5">
      <h1>Assistant</h1>
      <AssistantChat firstName={session.name.split(" ")[0]} admin />
    </div>
  );
}
