import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const workspaceNames = ["core", "email", "server", "nextjs", "react"];
const output = resolve(process.argv[2] ?? "dist/release");
const nextVersion = process.argv[3];
mkdirSync(output, { recursive: true });

const packed = JSON.parse(execFileSync("npm", [
  "pack", "--json", "--pack-destination", output,
  ...workspaceNames.flatMap((name) => ["--workspace", "@ad-auth/" + name]),
], { encoding: "utf8" }));

const consumer = mkdtempSync(join(tmpdir(), "ad-auth-consumer-"));
const manifest = JSON.parse(readFileSync("apps/playground/package.json", "utf8"));
for (const packageInfo of packed) {
  manifest.dependencies[packageInfo.name] = "file:" + join(output, packageInfo.filename);
}
if (nextVersion) manifest.dependencies.next = nextVersion;

const root = JSON.parse(readFileSync("package.json", "utf8"));
manifest.devDependencies = Object.fromEntries(
  Object.entries(root.devDependencies).filter(([name]) => name === "typescript" || name.startsWith("@types/")),
);
for (const path of ["app", "next.config.mjs"]) {
  cpSync(join("apps/playground", path), join(consumer, path), { recursive: true });
}
writeFileSync(join(consumer, "package.json"), JSON.stringify(manifest, null, 2) + "\n");
writeFileSync(join(consumer, "tsconfig.json"), JSON.stringify({
  compilerOptions: {
    target: "ES2023",
    lib: ["ES2023", "DOM", "DOM.Iterable"],
    module: "esnext",
    moduleResolution: "bundler",
    jsx: "react-jsx",
    allowImportingTsExtensions: true,
    skipLibCheck: true,
    noEmit: true,
    strict: true,
  },
}, null, 2) + "\n");
console.log("Building consumer from installed tarballs in " + consumer);
for (const args of [["install", "--no-audit", "--no-fund"], ["run", "build"]]) {
  execFileSync("npm", args, { cwd: consumer, stdio: "inherit" });
}
console.log("Verified packages in " + output);
