import { MongoClient } from "mongodb";
import { expect, test } from "@playwright/test";
import {
  readMailbox,
  alert,
  formByButton,
  openPasswordSignIn,
  registerAccount,
  signIn,
  signOut,
  status,
  totp,
  waitForMail,
} from "./helpers.ts";

const password = "example-password1";
const nextPassword = "replacement-password1";
const resetPassword = "reset-password1";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const client = new MongoClient("mongodb://127.0.0.1:27017");
  await client.connect();
  await client.db("ad_auth_e2e").dropDatabase();
  await client.close();
});

test("signed-out account pages stay closed", async ({ page, request }) => {
  await page.goto("/account");
  await expect(page).toHaveURL("/");
  expect((await request.get("/api/me")).status()).toBe(401);
});

test("playground checklist", async ({ page, browser }) => {
  const email = `e2e-${Date.now()}@example.org`;
  const changedEmail = `e2e-changed-${Date.now()}@example.org`;
  const registrationURL = await registerAccount(page, email, password);

  await page.goto(registrationURL);
  await expect(alert(page)).toContainText("invalid or expired");

  await signIn(page, email, password);
  await expect(page).toHaveURL("/account");
  await expect(page.getByText(email)).toBeVisible();

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signIn(otherPage, email, password);
  await expect(otherPage).toHaveURL("/account");

  await page.goto("/account/security");
  await page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Sign out" }) }).getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Sign out" }) })).toHaveCount(0);
  await expect.poll(async () => {
    await otherPage.goto("/account");
    return new URL(otherPage.url()).pathname;
  }).toBe("/");
  await other.close();

  await page.goto("/account/settings");
  await page.getByLabel("New email address").fill(changedEmail);
  await page.getByRole("button", { name: "Request email change" }).click();
  await expect(status(page, "Check the new address")).toBeVisible();
  const changeMail = await waitForMail("verify-email-change", changedEmail);
  await page.goto(changeMail.url!);
  await expect(status(page, "Email change complete")).toBeVisible();
  await expect(page.getByText(email)).toHaveCount(0);

  const remaining = await browser.newContext();
  const remainingPage = await remaining.newPage();
  await signIn(remainingPage, changedEmail, password);
  await expect(remainingPage).toHaveURL("/account");

  await page.goto("/account/security");
  await page.getByRole("button", { name: "Change", exact: true }).click();
  await page.getByLabel("Current password").fill(password);
  await page.getByLabel("New password").fill(nextPassword);
  await page.getByLabel("Confirm password").fill(nextPassword);
  await page.locator("#change-password-form").getByRole("button", { name: "Change password" }).click();
  await expect(status(page, "other sessions have been signed out")).toBeVisible();
  await remainingPage.goto("/account");
  await expect(remainingPage).toHaveURL("/");
  await remaining.close();

  await signOut(page);
  await expect(page).toHaveURL("/");

  const beforeReset = (await readMailbox()).length;
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(changedEmail);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(status(page, "Check your email")).toBeVisible();
  const resetMail = await waitForMail("reset-password", changedEmail, beforeReset);
  await page.goto(resetMail.url!);
  await page.getByLabel("New password").fill(resetPassword);
  await page.getByLabel("Confirm password").fill(resetPassword);
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(status(page, "Password reset")).toBeVisible();
  await page.goto(resetMail.url!);
  await expect(alert(page)).toContainText("invalid, or expired");

  await signIn(page, changedEmail, resetPassword);
  await expect(page).toHaveURL("/account");

  await page.goto("/account/security");
  await page.getByRole("button", { name: "Set up" }).click();
  await formByButton(page, "Continue").getByLabel("Current password").fill(resetPassword);
  await page.getByRole("button", { name: "Continue" }).click();
  const secret = ((await page.getByRole("button", { name: "Copy setup key" }).locator("xpath=..").locator("p").textContent()) ?? "").replace(/\s+/g, "");
  expect(secret.length).toBeGreaterThan(8);
  await page.getByLabel("Enter authenticator code").fill(totp(secret));
  await page.getByRole("button", { name: "Confirm and continue" }).click();
  const backup = (await page.locator("li code").first().textContent())?.trim() ?? "";
  expect(backup.length).toBeGreaterThan(4);
  await page.getByRole("button", { name: "I saved these codes" }).click();
  await expect(status(page, "Authenticator app is on")).toBeVisible();

  await signOut(page);
  await signIn(page, changedEmail, resetPassword);
  await expect(page).toHaveURL("/two-factor");
  await page.getByLabel("Verification code").fill(totp(secret));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL("/account");

  await signOut(page);
  await signIn(page, changedEmail, resetPassword);
  await expect(page).toHaveURL("/two-factor");
  await page.getByRole("button", { name: "Lost your authenticator? Use a backup code" }).click();
  await page.getByLabel("Backup code").fill(backup);
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL("/account");

  await page.goto("/account/security");
  await page.getByRole("button", { name: "Turn off authenticator" }).click();
  await page.getByRole("dialog").getByLabel("Current password").fill(resetPassword);
  await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Turn off authenticator?" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Turn off" }).click();
  await expect(status(page, "Authenticator app is off")).toBeVisible();

  const client = await page.context().newCDPSession(page);
  await client.send("WebAuthn.enable");
  await client.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(status(page, "Passkey added")).toBeVisible();
  await signOut(page);
  await page.getByRole("button", { name: "Passkey" }).click();
  await expect(page).toHaveURL("/account");

  await page.goto("/account/settings");
  await page.getByLabel("Current password").fill(resetPassword);
  await page.getByLabel("I confirm that I want to permanently delete my account.").check();
  await page.getByRole("button", { name: "Permanently delete account" }).click();
  await expect(page).toHaveURL("/");
  await page.waitForTimeout(11_000);
  await openPasswordSignIn(page);
  await page.getByLabel("Email").fill(changedEmail);
  await page.getByLabel("Password", { exact: true }).fill(resetPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(alert(page, "incorrect")).toBeVisible();
});

test("custom Google callback forwards to Better Auth", async ({ request }) => {
  const response = await request.get("/api/auth/google/callback", { maxRedirects: 0 });
  expect([302, 303, 400, 401]).toContain(response.status());
});
