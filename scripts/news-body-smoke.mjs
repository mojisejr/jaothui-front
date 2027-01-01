import assert from "node:assert/strict";
import {client} from "../sanity/lib/client.ts";
import {getMobileNewsEvents} from "../server/mobile/news-events.ts";
import * as admin from "../server/admin/news-event-admin.service.ts";
import {newsEventAdminItemSchema} from "../server/admin/news-event-admin-contract.ts";
const item={_id:"fixture",title:"ข่าว",slug:"sample",excerpt:"ย่อ",body:"ย่อหน้าแรก\n\nย่อหน้าสอง",status:"published"};
let query="";
client.fetch=async(q)=>{query=q;return [item,{...item,_id:"legacy",body:null},{...item,_id:"invalid",body:{}}]};
const {items}=await getMobileNewsEvents();
assert.match(query,/status == "published"/);
assert.match(query,/drafts\.\*\*/);
assert.match(query,/\bbody\b/);
assert.equal(items[0].body,item.body);
assert.equal(items[1].body,null);
assert.equal(items[2].body,null);
const [record]=await admin.listNewsEventsForAdmin();
assert.match(query,/\bbody\b/);
assert.equal(newsEventAdminItemSchema.parse(record).body,item.body);
console.log("news-body contract OK");
let saved;
client.fetch=async()=>item;
client.patch=()=>({set(value){saved=value;return {commit:async()=>{}}}});
for(const body of [null,undefined,"","ข่าวฉบับเต็ม"]){
  await admin.updateNewsEventForAdmin(item._id,{...record,body});
  if(body==null)assert.equal(Object.hasOwn(saved,"body"),false);
  else assert.equal(saved.body,body||null);
}
console.log("legacy writes preserve existing text, explicit clear and edit OK");
