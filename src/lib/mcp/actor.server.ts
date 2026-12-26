// Bridge from an MCP ToolContext (verified OAuth token) to the app's Actor,
// so kernel dispatches from MCP carry the same org scoping as web requests.
import type { ToolContext } from "@lovable.dev/mcp-js";
import type { Actor } from "@/lib/session.server";
import { resolveActorBranchScope } from "@/lib/actor-branch-scope";

export async function actorFromToken(ctx: ToolContext): Promise<Actor> {
  const userId = ctx.getUserId();
  if (!userId) throw new Error("No user id on the verified token");

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabaseAdmin as any;

  const [{ data: membership, error }, { data: roleRows, error: roleError }] = await Promise.all([
    sb
      .from("organization_members")
      .select("organization_id, role, branch_scope")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
    sb.from("user_roles").select("role").eq("user_id", userId),
  ]);
  if (error || roleError) throw new Error("Organization membership or roles unavailable");
  if (!membership) throw new Error("User has no organization membership");

  const branchId = resolveActorBranchScope(membership.branch_scope);
  return {
    userId,
    organizationId: membership.organization_id as string,
    branchId,
    roles: ((roleRows ?? []) as Array<{ role: string }>).map((r) => r.role),
    orgRole: (membership.role as string) ?? "employee",
    correlationId: crypto.randomUUID(),
    ip: null,
    userAgent: "mcp",
  };
}
