// Copies the browser app (`flutter build web --base-href /app/`) into the site at /app/.
// Usage: node scripts/add-app.mjs <path to build/web>
import { cpSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const source = process.argv[2];
if (!source) throw new Error("Give the path of the Flutter build/web folder.");
if (!readFileSync(path.join(source, "index.html"), "utf8").includes('<base href="/app/">'))
  throw new Error("Build the app with --base-href /app/ first.");
const code = readFileSync(path.join(source, "main.dart.js"), "utf8");
if (/localhost:\d+\/api/.test(code)) throw new Error("This build talks to a local API. Build it for production.");

const target = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist/client/app");
rmSync(target, { recursive: true, force: true });
cpSync(source, target, { recursive: true, dereference: true });
console.log(`Copied the app to ${target}`);
