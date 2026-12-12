import assert from "node:assert/strict";
import { mock } from "bun:test";
import { createCanvas, loadImage } from "canvas";
import { PHOTO_ORIGIN, PHOTO_PUBLIC_PREFIX } from "../server/photos/source-contract.ts";
import { pedigreeRenderingConfig } from "../server/renderer/position-config/config.ts";

const base = PHOTO_ORIGIN + PHOTO_PUBLIC_PREFIX;
const legacy = base + "buffalo/363";
const published = base + "operations/" + "a".repeat(64) + "/12345678-1234-1234-1234-123456789abc/source.jpg";
const row = {
  tokenId: 363n, microchip: "000000000000363", name: "ทดสอบ",
  birthday: new Date("2024-01-01"), updatedAt: "1700000000", image: legacy,
};
const certificate = {
  isActive: true, updatedAt: new Date(), no: 1, ownerName: "ทดสอบ", approvers: [],
};
mock.module(new URL("../server/prisma.ts", import.meta.url).pathname, () => ({
  prisma: {
    pedigree: { findUnique: async () => row },
    certificate: { findUnique: async () => certificate },
  },
}));
const { renderPedigree } = await import("../server/renderer/renderer.ts");
const render = () => renderPedigree(row.microchip, String(row.tokenId));

const photo = createCanvas(16, 16);
const ctx = photo.getContext("2d");
ctx.fillStyle = "#1577ac";
ctx.fillRect(0, 0, 16, 16);
const bytes = photo.toBuffer();
const success = () => new Response(bytes);
const originalFetch = globalThis.fetch;
const urls = [];
let respond = success;
globalThis.fetch = async (url, options) => {
  urls.push(url);
  assert.equal(options.redirect, "error");
  assert.ok(options.signal);
  return respond();
};

async function checkPhoto() {
  const img = await loadImage(Buffer.from(await render(), "base64"));
  const { x, y, width, height } = pedigreeRenderingConfig.imageInfo;
  const result = createCanvas(img.width, img.height).getContext("2d");
  result.drawImage(img, 0, 0);
  assert.deepEqual([...result.getImageData(x + width / 2, y + height / 2, 1, 1).data], [21, 119, 172, 255]);
}

try {
  await checkPhoto();
  assert.equal(new URL(urls.pop()).pathname, PHOTO_PUBLIC_PREFIX + "buffalo/363.jpg");
  row.image = published;
  await checkPhoto();
  assert.deepEqual(urls.splice(0), [published]);

  respond = () => urls.length === 1 ? new Response(null, { status: 503 }) : success();
  await checkPhoto();
  assert.deepEqual(urls.splice(0), [published, published]);

  for (const [reply, attempts] of [
    [() => new Response(null, { status: 404 }), 1],
    [() => new Response("not an image"), 2],
    [() => { throw new Error("network timeout"); }, 2],
  ]) {
    respond = reply;
    await assert.rejects(render(), /Certificate rendering failed/);
    assert.deepEqual(urls.splice(0), Array(attempts).fill(published));
  }

  for (const invalid of [null, published + ".jpg", base + "buffalo/364", "https://example.org/image.jpg"]) {
    row.image = invalid;
    await assert.rejects(render(), /Certificate rendering failed/);
  }
  certificate.isActive = false;
  assert.equal(await render(), null);
  assert.deepEqual(urls, []);
  console.log("PASS certificate pixels, legacy and published URLs, retry, missing or unsafe photos, inactive certificate");
} finally {
  globalThis.fetch = originalFetch;
}
