// Generate notices from the installed production dependency tree after npm ci.
// Review the result when dependencies change; package metadata is not legal advice.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
const output = [
  "Fulfill frontend - third-party notices",
  "Generated from installed production/shared dependencies in package-lock.json.",
  "Optional packages not installed on this platform are not included.",
  "Fulfill source is MIT-licensed under the repository LICENSE; the following notices apply to third-party code.",
];

for (const [location, info] of Object.entries(lock.packages)) {
  if (!location || info.dev) continue;
  const dir = path.join(root, location);
  if (!fs.existsSync(dir)) continue;
  const files = fs.readdirSync(dir).filter((name) =>
    /^(licen[cs]e|copying|notice)(\.|$)/i.test(name),
  ).sort();
  output.push(`\n${"=".repeat(72)}\n${location.replace(/^node_modules\//, "")} ${info.version} - ${info.license || "license unknown"}`);
  if (!files.length) {
    // These packages carry their complete MIT notice in their README.
    const readme = fs.readFileSync(path.join(dir, "README.md"), "utf8");
    const start = readme.search(/^License\s*\n[-=]+/im);
    if (start < 0) throw new Error(`No license notice found for ${location}`);
    output.push(`README.md (license section):\n${readme.slice(start).trim()}`);
  } else {
    for (const file of files) output.push(`${file}:\n${fs.readFileSync(path.join(dir, file), "utf8").trim()}`);
    if (location === "node_modules/@stellar/varial-sdk" && !files.some((name) => /^licen[cs]e/i.test(name))) {
      output.push(`Apache-2.0 license text (from @stellar/stellar-sdk):\n${fs.readFileSync(path.join(root, "node_modules/@stellar/stellar-sdk/LICENSE"), "utf8").trim()}`);
    }
  }
}

output.push("\n" + "=".repeat(72), "The Stellar logo in stellar.svg is from Simple Icons (CC0-1.0); Stellar's trademark policy applies. Fulfill's own mark is project artwork.");
fs.writeFileSync(path.join(root, "public/THIRD-PARTY-NOTICES.txt"), output.join("\n\n").replace(/\r\n/g, "\n") + "\n");
