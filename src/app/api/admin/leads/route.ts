import { NextResponse } from "next/server";
import { isAuthorizedRequest } from "@/lib/admin-auth";
import { leadStats, listLeads, type LeadStatus } from "@/lib/leads";

export async function GET(request: Request) {
  if (!(await isAuthorizedRequest(request))) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = (searchParams.get("status") || "all") as LeadStatus | "all";
  const q = searchParams.get("q") || undefined;

  const [leads, stats] = await Promise.all([
    listLeads({ status, q, limit: 200 }),
    leadStats(),
  ]);

  return NextResponse.json({ ok: true, leads, stats });
}
