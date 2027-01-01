// Run with Bun against a disposable migrated local PostgreSQL database only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { listPublished } from "../pages/api/mobile/v1/announcements";

const url = new URL(process.env.ANNOUNCEMENT_TEST_URL);
assert.equal(url.hostname,"localhost");
assert.ok(url.searchParams.get("host")?.endsWith("/.tmp/jt5"));
const client = new PrismaClient({datasources:{db:{url:url.href}}});
const rollback = new Error("rollback smoke rows");
try {
  await client.$transaction(async tx=>{
    await tx.$executeRaw`INSERT INTO app_announcements.post (id,title,body,published_at)
      SELECT gen_random_uuid(), 'item'||n, 'ข้อความ', now()-n*interval '1 minute' FROM generate_series(1,22) n`;
    await tx.$executeRaw`INSERT INTO app_announcements.post (id,title,body,published_at)
      VALUES (${randomUUID()}::uuid,'hidden','secret',NULL),(${randomUUID()}::uuid,'future','secret',now()+interval '1 hour')`;
    const items = await listPublished(tx);
    assert.deepEqual(items.map(i=>i.title),Array.from({length:20},(_,i)=>"item"+(i+1)));
    assert.deepEqual(Object.keys(items[0]).sort(),["body","id","link","publishedAt","title"]);
    throw rollback;
  });
} catch(e) {
  if(e!==rollback && e?.message!=="rollback smoke rows")throw e;
  console.log("Announcements visibility, ordering, limit and public fields passed.");
} finally {await client.$disconnect()}
