const config = {
  transpilePackages: [
    "@ad-auth/core",
    "@ad-auth/server",
    "@ad-auth/react",
    "@ad-auth/nextjs",
  ],
  serverExternalPackages: ["mongodb"],
  async headers() {
    return [{
      source: "/:path*",
      headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
    }];
  },
};
export default config;
