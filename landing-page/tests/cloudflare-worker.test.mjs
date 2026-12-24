import assert from "node:assert/strict";
import test from "node:test";
import worker from "../worker/cloudflare.js";

const call = async (url, init) => {
  const seen = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (target, options) => { seen.push([String(target), options]); return new Response("card"); };
  try {
    return { response: await worker.fetch(new Request(url, init)), seen };
  } finally {
    globalThis.fetch = original;
  }
};

test("forwards a card to the API without the visitor's cookies", async () => {
  const { response, seen } = await call("https://example.test/card/Ab12_-", { headers: { "User-Agent": "Phone", Cookie: "a=b" } });
  assert.equal(response.status, 200);
  assert.equal(seen[0][0], "https://kaaj-api.onrender.com/card/Ab12_-");
  assert.deepEqual(seen[0][1].headers, { "User-Agent": "Phone" });
});

test("forwards nothing else", async () => {
  for (const path of ["/card/", "/card/a/b", "/card/..%2Fhealth", "/api/v1/jobs"]) {
    const { response, seen } = await call(`https://example.test${path}`);
    assert.equal(response.status, 404, path);
    assert.equal(seen.length, 0, path);
  }
  const { response, seen } = await call("https://example.test/card/abc", { method: "POST" });
  assert.equal(response.status, 405);
  assert.equal(seen.length, 0);
});
