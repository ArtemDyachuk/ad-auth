export interface AuthConfig {
  appName: string;
  origin: string;
  secret: string;
  google: { clientId: string; clientSecret: string };
}

export function validateConfig(config: AuthConfig) {
  const url = new URL(config.origin);
  const local = url.protocol === "http:" && url.hostname === "localhost";
  if (url.origin !== config.origin || (!local && url.protocol !== "https:")) {
    throw new Error(
      "Expected an HTTPS origin or http://localhost with optional port",
    );
  }
  if (config.secret.trim().length < 32)
    throw new Error("Use a random secret of at least 32 characters");
  if (
    !config.appName.trim() ||
    !config.google.clientId.trim() ||
    !config.google.clientSecret.trim()
  ) {
    throw new Error("App name and Google credentials are required");
  }
  return url;
}
