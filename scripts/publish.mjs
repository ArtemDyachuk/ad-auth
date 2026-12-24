import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const packages = [
  "packages/core",
  "packages/email",
  "packages/server",
  "packages/react",
  "packages/nextjs",
];

const dryRun = process.argv.includes("--dry-run");

function published(name, version) {
  try {
    const current = execFileSync("npm", ["view", `${name}@${version}`, "version"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
    return current === version;
  } catch {
    return false;
  }
}

for (const directory of packages) {
  const pkg = JSON.parse(readFileSync(resolve(directory, "package.json"), "utf8"));
  if (published(pkg.name, pkg.version)) {
    console.log(`skip ${pkg.name}@${pkg.version} (already published)`);
    continue;
  }

  console.log(`${dryRun ? "would publish" : "publish"} ${pkg.name}@${pkg.version}`);
  if (dryRun) continue;

  execFileSync("npm", ["publish", "--workspace", pkg.name, "--access", "public"], {
    stdio: "inherit",
  });
}
