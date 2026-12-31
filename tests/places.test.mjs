import test from "node:test";
import assert from "node:assert/strict";
import {PLACES,STATES,CATEGORIES,REGIONS,filterPlaces,toggleSaved,newPlace,normalizeLocal,readLocal,writeLocal,stateName,stateRegion} from "../assets/js/places.mjs";
import {stateShapes} from "../assets/js/us-geography.mjs";

test("national fixtures cover every US state and DC with unique IDs and official sources",()=>{
  assert.equal(STATES.length,51);assert.equal(new Set(PLACES.map(p=>p.id)).size,PLACES.length);
  assert.equal(new Set(PLACES.map(p=>p.state)).size,51);assert.equal(stateShapes.features.length,51);
  assert.ok(PLACES.length>400);
  for(const p of PLACES){assert.ok(CATEGORIES.includes(p.category));assert.ok(p.lat>=18&&p.lat<=72);assert.ok(p.lng>=-180&&p.lng<=-65);assert.equal(new URL(p.url).protocol,"https:");assert.ok(REGIONS.includes(stateRegion(p.state)));}
});
test("search matches place, neighborhood and state, and combines with category",()=>{
  assert.ok(filterPlaces(PLACES,{query:"  BALBOA ",state:"CA"}).length>=2);
  assert.ok(filterPlaces(PLACES,{query:"balboa",category:"Culture",state:"CA"}).some(p=>p.id==="japanese-garden"));
  assert.equal(filterPlaces(PLACES,{query:"nonexistent"}).length,0);
  assert.ok(filterPlaces(PLACES,{query:"Rhode Island",state:"RI"}).length>=1);
});
test("regions, state and category filters combine",()=>{
 const west=filterPlaces(PLACES,{region:"West"});assert.ok(west.length>0);assert.ok(west.every(p=>stateRegion(p.state)==="West"));
 const hi=filterPlaces(PLACES,{region:"West",state:"HI"});assert.ok(hi.length>0);assert.ok(hi.every(p=>p.state==="HI"));
 assert.deepEqual(filterPlaces(PLACES,{region:"South",state:"HI"}),[]);
 assert.equal(stateName("DE"),"Delaware");
});
test("saved filters compose with search, category and state",()=>{
  assert.deepEqual(filterPlaces(PLACES,{savedOnly:true,saved:["swamis","luigi"],category:"Coast",state:"CA"}).map(p=>p.id),["swamis"]);
});
test("saving and removing a bookmark does not mutate the original list",()=>{
  const before=["swamis"];assert.deepEqual(toggleSaved(before,"campfire"),["swamis","campfire"]);assert.deepEqual(toggleSaved(before,"swamis"),[]);assert.deepEqual(before,["swamis"]);
});
const fields={name:" Sample spot ",area:" Portland ",state:"OR",category:"Culture",address:"Sample address",description:"Personal note",lat:"",lng:""};
test("local entries can be added anywhere in US without fabricating a map pin",()=>{
  const p=newPlace(fields,"local-test");assert.equal(p.name,"Sample spot");assert.equal(p.state,"OR");assert.equal(p.lat,null);assert.equal(p.lng,null);assert.equal(p.custom,true);assert.equal(p.url,null);
});
test("local submission validation rejects invalid state, incomplete and distant coordinates",()=>{
  assert.throws(()=>newPlace({...fields,name:" "},"local-test"));
  assert.throws(()=>newPlace({...fields,state:"ZZ"},"local-test"));
  assert.throws(()=>newPlace({...fields,lat:"32.7"},"local-test"));
  assert.throws(()=>newPlace({...fields,lat:"90",lng:"0"},"local-test"));
  assert.equal(newPlace({...fields,lat:"45.52",lng:"-122.68"},"local-test").lat,45.52);
  assert.equal(newPlace({...fields,state:"AK",lat:"52.9",lng:"172"},"local-ak").lng,172);
});
test("malformed persisted entries are discarded, duplicate IDs rejected and legacy gems migrate to CA",()=>{
  const p=newPlace(fields,"local-test");assert.equal(normalizeLocal([p,p,null,{...p,id:"swamis"},{...p,category:"invalid"}]).length,1);
  assert.deepEqual(normalizeLocal({bad:true}),[]);
  const {state,...old}=p;assert.equal(normalizeLocal([old])[0].state,"CA");
});
test("broken or unavailable storage fails safely",()=>{
  const store={getItem:()=>"{",setItem:()=>{throw new Error("blocked")}};
  assert.deepEqual(readLocal(store,"key",[]),[]);assert.equal(writeLocal(store,"key",[]),false);
  assert.deepEqual(readLocal(null,"key",[]),[]);assert.equal(writeLocal(null,"key",[]),false);
});
