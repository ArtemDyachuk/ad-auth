const config = {
  transpilePackages: [
    "@ad-auth/core",
    "@ad-auth/email",
    "@ad-auth/server",
    "@ad-auth/react",
    "@ad-auth/nextjs",
  ],
  serverExternalPackages: ["mongodb"],
  logging: { incomingRequests: false, serverFunctions: false, browserToTerminal: false },
  async headers() {
    return [{
      source: "/:path*",
      headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
    }];
  },
};
export default config;
