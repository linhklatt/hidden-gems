import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,getDocs,collection} from 'firebase/firestore';
let env;
const valid={version:1,savedJson:'[]',customJson:'[]'};
before(async()=>{
  env=await initializeTestEnvironment({projectId:'demo-hidden-gems',firestore:{host:'127.0.0.1',port:8080,rules:readFileSync('firestore.rules','utf8')}});
  await env.clearFirestore();
});
after(async()=>{await env?.cleanup();});
const db=(id,verified=true)=>env.authenticatedContext(id,{email_verified:verified}).firestore();
test('only verified owner can create and read a private collection',async()=>{
  const own=doc(db('alice'),'collections','alice');
  await assertFails(setDoc(doc(db('alice',false),'collections','alice'),valid));
  await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(),'collections','alice'),valid));
  await assertSucceeds(setDoc(own,valid));
  assert.deepEqual((await assertSucceeds(getDoc(own))).data(),valid);
  await assertFails(getDoc(doc(db('bob'),'collections','alice')));
  await assertFails(updateDoc(doc(db('bob'),'collections','alice'),{version:2}));
  await assertFails(deleteDoc(doc(db('bob'),'collections','alice')));
  await assertFails(getDoc(doc(db('alice',false),'collections','alice')));
  await assertFails(getDocs(collection(db('alice'),'collections')));
});
test('version, schema, type and size limits enforced by database',async()=>{
  const r=doc(db('alice'),'collections','alice');
  await assertFails(updateDoc(r,{version:1}));
  await assertFails(updateDoc(r,{version:5}));
  await assertFails(updateDoc(r,{version:2,privateAdmin:true}));
  await assertFails(updateDoc(r,{version:2,savedJson:[]}));
  await assertFails(updateDoc(r,{version:2,customJson:'x'.repeat(60001)}));
  await assertFails(updateDoc(r,{version:2,savedJson:'x'.repeat(35001)}));
  await assertSucceeds(updateDoc(r,{version:2,savedJson:'["nps-test"]'}));
  assert.equal((await getDoc(r)).data().version,2);
});
test('all other paths denied and only owner can delete',async()=>{
  await assertFails(setDoc(doc(db('alice'),'other','alice'),valid));
  await assertFails(getDoc(doc(db('alice'),'other','alice')));
  await assertFails(setDoc(doc(db('alice'),'collections','bob'),valid));
  await assertSucceeds(deleteDoc(doc(db('alice'),'collections','alice')));
});
