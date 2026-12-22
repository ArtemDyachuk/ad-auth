"use server";
import { revokeSessionById } from "../../auth";

export async function revokeSession(id: string) {
  return revokeSessionById(id);
}
