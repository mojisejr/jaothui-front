import assert from "node:assert/strict";
import { appleVersion, playVersion, publishedVersions } from "../server/mobile/store-versions.ts";
import endpoint from "../pages/api/mobile/v1/store-versions.ts";
const app = { bundleId: "com.jaothui.mobile", trackId: 6792759847, version: "1.0.11" };
const page = '<link rel="canonical" href="https://play.google.com/store/apps/details?id=com.jaothui.mobile&amp;hl=th">Version 9.9.9 "141":[[["1.0.10"]],[[[37]]]';
assert.equal(appleVersion({ results: [app] }), "1.0.11");
for (const item of [{ ...app, trackId: 1 }, { ...app, bundleId: "unknown" }, { ...app, version: "1.0.11-beta" }])
  assert.equal(appleVersion({ results: [item] }), null);
assert.equal(playVersion(page), "1.0.10");
for (const bad of [page + page, page.replace("mobile", "mobile.dev"), page.replace("141", "142"), page.replace("1.0.10", "1.0.10-beta")])
  assert.equal(playVersion(bad), null);
let calls = 0;
globalThis.fetch = async (url, options) => {
  calls++;
  assert.equal(options.redirect, "error");
  if (url.startsWith("https://itunes.apple.com/")) return Response.json({ results: [app] });
  assert.ok(url.startsWith("https://play.google.com/"));
  throw new Error("offline");
};
const [one, two] = await Promise.all([publishedVersions(), publishedVersions()]);
assert.deepEqual(one, {ios: "1.0.11", android: null});
assert.deepEqual(one, two);
assert.equal(calls, 2);
const res = {setHeader(){},status(n){this.code=n;return this;},json(value){this.value=value;}};
await endpoint({method:"GET",query:{url:"https://example.org"},headers:{}},res);
assert.equal(res.code,200);
assert.deepEqual(res.value.data,one);
await endpoint({method:"POST",headers:{}},res);
assert.equal(res.code,405);
assert.equal(calls,2);
console.log("OK • store version identity, fail-open, concurrency, cache, fixed destinations, GET only");
