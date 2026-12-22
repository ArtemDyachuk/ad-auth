import type { AuthEmailDelivery } from "@ad-auth/server";

export const deliverDevelopmentEmail: AuthEmailDelivery = async ({ kind, to, url }) => {
  if (process.env.NODE_ENV !== "development") {
    throw new Error("Development mail requires next dev.");
  }
  console.info("[Playground mail]", kind, to, url);
};
