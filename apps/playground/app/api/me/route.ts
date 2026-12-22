import { getSession } from "../../auth";

export async function GET() {
  const session = await getSession();
  const headers = { "Cache-Control": "private, no-store" };
  if (!session)
    return Response.json({ error: "Unauthorized" }, { status: 401, headers });
  const { id, name, email } = session.user;
  return Response.json({ id, name, email }, { headers });
}
