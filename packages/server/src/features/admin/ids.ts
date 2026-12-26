import { ObjectId } from "mongodb";

export function userIdValues(userId: string): Array<string | ObjectId> {
  const values: Array<string | ObjectId> = [userId];
  if (ObjectId.isValid(userId) && String(new ObjectId(userId)) === userId) {
    values.push(new ObjectId(userId));
  }
  return values;
}

export function userIdFilter(userId: string) {
  return { $in: userIdValues(userId) };
}

export function asIso(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (typeof value === "string" && value.trim()) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
}

export function asStringId(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "toString" in value) return String(value);
  return "";
}

export function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
