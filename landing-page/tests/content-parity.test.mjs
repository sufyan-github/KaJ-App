// Every piece of page copy must exist in both Bangla and English, with the same shape.
import assert from "node:assert/strict";
import test from "node:test";
import * as content from "../src/content.js";

const LANGS = ["bn", "en"];
const placeholders = (text) => [...text.matchAll(/\{[a-zA-Z]+\}/g)].map((m) => m[0]).sort();
const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

// Walks a bn value and its en counterpart side by side and returns every mismatch.
function compareShape(bn, en, path, problems) {
  if (Array.isArray(bn) || Array.isArray(en)) {
    if (!Array.isArray(bn) || !Array.isArray(en)) return problems.push(`${path}: array in one language only`);
    if (bn.length !== en.length) problems.push(`${path}: bn has ${bn.length} items, en has ${en.length}`);
    bn.slice(0, en.length).forEach((item, i) => compareShape(item, en[i], `${path}[${i}]`, problems));
    return problems;
  }
  if (isPlainObject(bn) || isPlainObject(en)) {
    if (!isPlainObject(bn) || !isPlainObject(en)) return problems.push(`${path}: object in one language only`);
    for (const key of Object.keys(bn)) if (!(key in en)) problems.push(`${path}.${key}: missing in en`);
    for (const key of Object.keys(en)) if (!(key in bn)) problems.push(`${path}.${key}: missing in bn`);
    for (const key of Object.keys(bn)) if (key in en) compareShape(bn[key], en[key], `${path}.${key}`, problems);
    return problems;
  }
  if (typeof bn !== typeof en) return problems.push(`${path}: bn is ${typeof bn}, en is ${typeof en}`);
  if (typeof bn === "string") {
    if (!bn.trim()) problems.push(`${path}: empty in bn`);
    if (!en.trim()) problems.push(`${path}: empty in en`);
    if (placeholders(bn).join() !== placeholders(en).join()) problems.push(`${path}: placeholders differ (${placeholders(bn)} vs ${placeholders(en)})`);
  }
  return problems;
}

// Finds every { bn, en } pair anywhere in the module's exports.
function bilingualPairs(value, path, found = []) {
  if (Array.isArray(value)) value.forEach((item, i) => bilingualPairs(item, `${path}[${i}]`, found));
  else if (isPlainObject(value)) {
    if (LANGS.some((lang) => lang in value)) found.push([path, value]);
    else for (const [key, child] of Object.entries(value)) bilingualPairs(child, `${path}.${key}`, found);
  }
  return found;
}

const pairs = bilingualPairs(Object.fromEntries(Object.entries(content)), "content");

test("finds the bilingual blocks to check", () => {
  const paths = pairs.map(([path]) => path);
  for (const expected of ["content.meta", "content.copy", "content.faqs", "content.pages.privacy", "content.pages.terms", "content.pages.delete-account"]) {
    assert.ok(paths.includes(expected), `expected ${expected} to be checked; found ${paths.join(", ")}`);
  }
});

test("every bn key has an en counterpart and vice versa", () => {
  const problems = [];
  for (const [path, value] of pairs) {
    for (const lang of LANGS) if (!(lang in value)) problems.push(`${path}: no ${lang} block`);
    if (LANGS.every((lang) => lang in value)) compareShape(value.bn, value.en, path, problems);
  }
  assert.deepEqual(problems, []);
});

test("navigation targets are the same section ids in both languages", () => {
  assert.deepEqual(content.copy.bn.nav.map(([id]) => id), content.copy.en.nav.map(([id]) => id));
});

test("the price is stated the same way everywhere, and never as VAT extra", () => {
  const text = JSON.stringify(content);
  assert.doesNotMatch(text, /\+ ভ্যাট|plus VAT|সম্পূরক/);
  assert.match(content.copy.bn.priceTitle, /২\.৭৮.*ভ্যাটসহ/);
  assert.match(content.copy.en.priceTitle, /2\.78.*VAT included/);
});

test("every place that explains the charge says that deleting the app does not stop it", () => {
  for (const lang of LANGS) {
    const warning = lang === "bn" ? /চার্জ বন্ধ হয় না|টাকা কাটা বন্ধ হয় না/ : /does not stop the charge/;
    assert.match(content.copy[lang].stopWarning, warning);
    assert.match(JSON.stringify(content.pages.terms[lang]), warning);
  }
});
