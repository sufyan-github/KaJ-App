// Writes a real HTML file for each legal page, so /privacy has its own title and
// description before any script runs, and works on any static host.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pages } from "../src/content.js";

const SITE = "https://kaajapp.abusufyan.online/";
const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist/client");
const home = readFileSync(path.join(client, "index.html"), "utf8");

export function pageHtml(html, name) {
  const { title, intro } = pages[name].bn;
  const replaceOne = (text, pattern, value) => {
    if (!pattern.test(text)) throw new Error(`index.html has no ${pattern}`);
    return text.replace(pattern, value);
  };
  let result = replaceOne(html, /<title>.*?<\/title>/, `<title>${title} | KAAJ</title>`);
  result = replaceOne(result, /(<meta name="description" content=")[^"]*/, `$1${intro}`);
  result = replaceOne(result, /(<link rel="canonical" href=")[^"]*/, `$1${SITE}${name}`);
  return result.replace(/\s*<link rel="alternate" hreflang[^>]*>/g, "");
}

for (const name of Object.keys(pages)) writeFileSync(path.join(client, `${name}.html`), pageHtml(home, name));
console.log(`Wrote ${Object.keys(pages).join(", ")}`);
