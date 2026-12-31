import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const url=process.env.BUFFALO_QUOTA_TEST_DATABASE_URL;
if(!url) throw new Error("Local fixture URL required");
const local=new URL(url);
assert.equal(local.hostname,"127.0.0.1");
assert.equal(local.pathname,"/jaothui_rpc_quota_test");
const db=new PrismaClient({datasources:{db:{url}}});
const claim=async(priority="write",methods=1)=>{
  const [r]=await db.$queryRaw`SELECT * FROM buffalo_integrity.claim_rpc(${methods}::int,${priority},${randomUUID()}::uuid)`;
  return r;
};
try{
  const [marker]=await db.$queryRaw`SELECT current_database() AS name,shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=current_database()`;
  assert.deepEqual(marker,{name:"jaothui_rpc_quota_test",marker:"disposable-buffalo-quota-test"});
  const [privateTable]=await db.$queryRaw`SELECT relrowsecurity, NOT EXISTS (SELECT FROM pg_proc p, LATERAL aclexplode(p.proacl) a WHERE p.proname='claim_rpc' AND a.grantee=0) AS restricted FROM pg_class WHERE oid='buffalo_integrity.rpc_budget'::regclass`;
  assert.deepEqual(privateTable,{relrowsecurity:true,restricted:true});
  await db.$executeRaw`UPDATE buffalo_integrity.rpc_budget SET blocked_until=now()+interval '3 minutes',probe=NULL,probe_until=NULL`;
  assert.ok((await claim()).wait_ms>120000);
  await db.$executeRaw`UPDATE buffalo_integrity.rpc_budget SET blocked_until=now()-interval '1 s'`;
  const racers=await Promise.all(Array.from({length:12},()=>claim()));
  const winners=racers.filter(x=>x.wait_ms===0);
  assert.equal(winners.length,1);
  const token=winners[0].probe_id;
  assert.ok(token);
  await db.$executeRaw`UPDATE buffalo_integrity.rpc_budget SET probe_until=now()-interval '1 s'`;
  const replacement=await claim("signed");
  assert.ok(replacement.probe_id);
  assert.notEqual(token,replacement.probe_id);
  assert.equal(await db.$executeRaw`UPDATE buffalo_integrity.rpc_budget SET probe=NULL WHERE probe=${token}::uuid`,0);
  assert.ok((await claim()).wait_ms>0);
  await db.$transaction(async tx=>{
    await tx.$executeRaw`UPDATE buffalo_integrity.rpc_budget SET probe=NULL,blocked_until=NULL,probe_until=NULL,http_at=now(),methods_at=now()+interval '150 milliseconds'`;
    const [r]=await tx.$queryRaw`SELECT * FROM buffalo_integrity.claim_rpc(8,'lookup',gen_random_uuid())`;
    assert.ok(r.wait_ms>0);
    assert.equal(r.reserved,true);
    await tx.$executeRaw`UPDATE buffalo_integrity.rpc_budget SET methods_at=now()+interval '150 milliseconds'`;
    const [r2]=await tx.$queryRaw`SELECT * FROM buffalo_integrity.claim_rpc(8,'signed',gen_random_uuid())`;
    assert.equal(r2.wait_ms,0);
  });
  await assert.rejects(claim("write",9));
  await assert.rejects(claim("other"));
  console.log("PASS RLS, private function, cooldown, one probe across 12 contenders, lease expiry, stale response, method priority, invalid inputs");
}finally{await db.$disconnect()}
