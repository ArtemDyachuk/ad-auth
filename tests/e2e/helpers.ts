import { createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";

export type MailMessage = {
  kind: string;
  to: string;
  url: string | null;
};

export function mailboxPath() {
  const path = process.env.AUTH_TEST_MAILBOX?.trim();
  if (!path) throw new Error("AUTH_TEST_MAILBOX is required for browser tests.");
  return path;
}

export async function readMailbox(): Promise<MailMessage[]> {
  try {
    const text = await readFile(mailboxPath(), "utf8");
    return text.split("\n").filter(Boolean).map((line) => JSON.parse(line) as MailMessage);
  } catch (error) {
    if ((error as { code?: string }).code === "ENOENT") return [];
    throw error;
  }
}

export async function waitForMail(kind: string, to: string, after = 0) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const messages = await readMailbox();
    const match = messages.slice(after).findLast((message) => message.kind === kind && message.to === to);
    if (match?.url) return match;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error("Timed out waiting for " + kind + " mail.");
}

export function alert(page: Page, text?: string) {
  const messages = page.locator("p[role='alert']");
  return text ? messages.filter({ hasText: text }) : messages;
}

export function status(page: Page, text?: string) {
  const messages = page.locator("p[role='status']");
  return text ? messages.filter({ hasText: text }) : messages;
}

export function formByButton(page: Page, name: string) {
  return page.locator("form").filter({ has: page.getByRole("button", { name, exact: true }) });
}

export async function openPasswordSignIn(page: Page) {
  if (!page.url().endsWith("/")) await page.goto("/");
  const toggle = page.getByRole("button", { name: "Password", exact: true });
  if (await toggle.isVisible() && await toggle.getAttribute("aria-expanded") !== "true") {
    await toggle.click();
  }
  await expect(page.getByLabel("Email")).toBeVisible();
}

export async function signOut(page: Page) {
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("/", { timeout: 10_000 });
}

let signIns = 0;

export async function signIn(page: Page, email: string, password: string) {
  signIns += 1;
  if (signIns > 1 && (signIns - 1) % 3 === 0) await page.waitForTimeout(11_000);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await openPasswordSignIn(page);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    const submit = page.getByRole("button", { name: "Sign in" });
    await expect(submit).toBeEnabled();
    await submit.click();
    const limited = page.locator("p[role='alert']").filter({ hasText: "Too many attempts" });
    const outcome = await Promise.race([
      page.waitForURL(/\/(account|two-factor)/, { timeout: 8_000 }).then(() => "ok" as const),
      limited.waitFor({ state: "visible", timeout: 8_000 }).then(() => "limited" as const),
    ]).catch(() => "other" as const);
    if (outcome === "limited") {
      await page.waitForTimeout(11_000);
      continue;
    }
    if (outcome === "ok") return;
  }
  throw new Error("Sign-in did not complete.");
}

export async function registerAccount(page: Page, email: string, password: string, name = "E2E reader") {
  const before = (await readMailbox()).length;
  await page.goto("/register");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send verification link" }).click();
  await expect(status(page, "Check your inbox")).toBeVisible();
  const mail = await waitForMail("register-email", email, before);
  await page.goto(mail.url!);
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("New password").fill(password);
  await page.getByRole("button", { name: "Set password" }).click();
  await expect(page).toHaveURL(/registered=1/);
  return mail.url!;
}

function decodeBase32(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const cleaned = secret.replace(/=+$/g, "").toUpperCase();
  let bits = "";
  for (const char of cleaned) {
    const value = alphabet.indexOf(char);
    if (value < 0) throw new Error("Invalid TOTP secret.");
    bits += value.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function totp(secret: string, at = Date.now()) {
  const counter = Math.floor(at / 1000 / 30);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", decodeBase32(secret)).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, "0");
}
