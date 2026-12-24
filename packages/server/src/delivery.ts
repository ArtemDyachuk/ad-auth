import type { AuthConfig, AuthEmailContent } from "@ad-auth/core";

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createDeliver(config: AuthConfig) {
  const { email } = config;
  return async function deliver(to: string, content: AuthEmailContent) {
    if (!email) return;
    // Keep provider failures and their potentially sensitive details out of auth responses.
    const task = Promise.resolve().then(async () => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          await email.deliver({ ...content, to, appName: config.appName });
          return;
        } catch {
          if (attempt === 2) {
            console.error("Authentication email delivery failed.");
            return;
          }
          await wait(100 * (attempt + 1));
        }
      }
    });
    if (email.waitUntil) email.waitUntil(task);
    else await task;
  };
}
