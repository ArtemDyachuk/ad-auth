import type { AuthConfig, AuthEmailContent } from "@ad-auth/core";

export type Deliver = (to: string, content: AuthEmailContent) => Promise<void>;

export type CreatedAuth = {
  $context: Promise<{
    secretConfig: unknown;
    adapter: {
      findOne: (input: { model: string; where: { field: string; value: string }[] }) => Promise<{
        secret?: string;
        backupCodes?: string;
      } | null>;
      delete: (input: { model: string; where: { field: string; value: string }[] }) => Promise<unknown>;
      deleteMany: (input: { model: string; where: { field: string; value: string }[] }) => Promise<unknown>;
    };
    internalAdapter: {
      updateUser: (id: string, data: { twoFactorEnabled: boolean }) => Promise<unknown>;
    };
  }>;
};

export type AuthRuntime = {
  config: AuthConfig;
  hostname: string;
  origin: string;
  email: AuthConfig["email"];
  registrationURL: URL | undefined;
  redactTokens: boolean;
  bindPasswordReset: boolean;
  restrictSignUp: boolean;
  passkeysEnabled: boolean;
  twoFactorPath: string;
  created: { auth?: CreatedAuth };
  previousAddresses: WeakMap<object, string>;
  deliver: Deliver;
};
