import { headers } from "next/headers";
import { passwordIssue } from "@ad-auth/server";
import { getAuth, getSession } from "../../../auth";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null) as { password?: string } | null;
  const password = typeof body?.password === "string" ? body.password : "";
  const issue = passwordIssue(password, session.user.email);
  if (issue) {
    return Response.json({ error: issue }, { status: 400 });
  }

  try {
    await getAuth().api.setPassword({
      headers: await headers(),
      body: { newPassword: password },
    });
  } catch {
    return Response.json({ error: "Could not add a password. Try again." }, { status: 400 });
  }

  return Response.json({ ok: true });
}
