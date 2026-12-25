import { headers } from "next/headers";
import { getAuth, getSession } from "../../../auth";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null) as { password?: string } | null;
  const password = typeof body?.password === "string" ? body.password : "";
  if (!password) {
    return Response.json({ error: "Enter your current password." }, { status: 400 });
  }

  try {
    await getAuth().api.verifyPassword({
      headers: await headers(),
      body: { password },
    });
  } catch {
    return Response.json({ error: "Password is incorrect." }, { status: 400 });
  }

  return Response.json({ ok: true });
}
