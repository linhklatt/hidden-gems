import test from "node:test";
import assert from "node:assert/strict";
import {PLACES,CATEGORIES,filterPlaces,toggleSaved,newPlace,normalizeLocal,readLocal,writeLocal} from "../assets/js/places.mjs";

test("curated fixtures have unique IDs, known categories, bounded map coordinates and source links",()=>{
  assert.equal(new Set(PLACES.map(p=>p.id)).size,PLACES.length);
  for(const p of PLACES){assert.ok(CATEGORIES.includes(p.category));assert.ok(p.lat>=32.48&&p.lat<=33.46);assert.ok(p.lng>=-117.65&&p.lng<=-116.85);assert.equal(new URL(p.url).protocol,"https:");}
});
test("search matches place and neighborhood, and combines with category",()=>{
  assert.equal(filterPlaces(PLACES,{query:"  BALBOA "}).length,2);
  assert.deepEqual(filterPlaces(PLACES,{query:"balboa",category:"Culture"}).map(p=>p.id),["japanese-garden"]);
  assert.equal(filterPlaces(PLACES,{query:"nonexistent"}).length,0);
});
test("saved filters compose with search and category",()=>{
  assert.deepEqual(filterPlaces(PLACES,{savedOnly:true,saved:["swamis","luigi"],category:"Coast"}).map(p=>p.id),["swamis"]);
});
test("saving and removing a bookmark does not mutate the original list",()=>{
  const before=["swamis"];assert.deepEqual(toggleSaved(before,"campfire"),["swamis","campfire"]);assert.deepEqual(toggleSaved(before,"swamis"),[]);assert.deepEqual(before,["swamis"]);
});
const fields={name:" Sample spot ",area:" North Park ",category:"Culture",address:"Sample address",description:"Personal note",lat:"",lng:""};
test("local submissions support missing coordinates without inventing a pin",()=>{
  const p=newPlace(fields,"local-test");assert.equal(p.name,"Sample spot");assert.equal(p.lat,null);assert.equal(p.lng,null);assert.equal(p.custom,true);assert.equal(p.url,null);
});
test("local submission validation rejects incomplete and distant coordinates",()=>{
  assert.throws(()=>newPlace({...fields,name:" "},"local-test"));
  assert.throws(()=>newPlace({...fields,lat:"32.7"},"local-test"));
  assert.throws(()=>newPlace({...fields,lat:"90",lng:"0"},"local-test"));
  assert.equal(newPlace({...fields,lat:"32.73",lng:"-117.15"},"local-test").lat,32.73);
});
test("malformed persisted entries are discarded and duplicate IDs are rejected",()=>{
  const p=newPlace(fields,"local-test");assert.equal(normalizeLocal([p,p,null,{...p,id:"swamis"},{...p,category:"invalid"}]).length,1);
  assert.deepEqual(normalizeLocal({bad:true}),[]);
});
test("broken or unavailable storage fails safely",()=>{
  const store={getItem:()=>"{",setItem:()=>{throw new Error("blocked")}};
  assert.deepEqual(readLocal(store,"key",[]),[]);assert.equal(writeLocal(store,"key",[]),false);
  assert.deepEqual(readLocal(null,"key",[]),[]);assert.equal(writeLocal(null,"key",[]),false);
});
