import { requireAdminSession } from "@/lib/admin-auth";
import { AdminDashboard } from "@/components/AdminDashboard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const authed = await requireAdminSession();
  return <AdminDashboard initiallyAuthed={authed} />;
}
