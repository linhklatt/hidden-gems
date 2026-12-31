import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,rmSync,readFileSync,readdirSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {openStore} from "../server/store.mjs";
import {hashPassword,tokenHash} from "../server/security.mjs";
import {accountMessage,createFileMailer,createResendMailer} from "../server/mailer.mjs";

test("verification and recovery tokens are hashed, purpose-specific and expire",async()=>{
  const dir=mkdtempSync(path.join(tmpdir(),"hg-tokens-")),file=path.join(dir,"test.sqlite"),store=openStore(file);
  try{
    const a=store.createUser({name:"Test",email:"token@example.test",passwordHash:await hashPassword("Test passphrase 123")});
    const token=store.issueEmailToken(a.id,"verify");
    assert.ok(token);assert.equal(store.lookupEmailToken(token,"reset"),undefined);
    assert.equal(store.issueEmailToken(a.id,"verify"),null); // persisted resend cooldown
    const db=new DatabaseSync(file);
    const row=db.prepare("SELECT token_hash FROM email_tokens").get();assert.equal(row.token_hash,tokenHash(token));assert.notEqual(row.token_hash,token);
    db.prepare("UPDATE email_tokens SET expires_at=?").run(Date.now()-1);db.close();
    assert.equal(store.lookupEmailToken(token,"verify"),undefined);
    assert.equal(store.consumeEmailToken(token,"verify"),false);
    const another=store.issueEmailToken(a.id,"verify");assert.ok(another);
    assert.equal(store.consumeEmailToken(another,"verify"),true);
    assert.equal(store.consumeEmailToken(another,"verify"),false);
    assert.ok(store.findUser("token@example.test").email_verified_at);
  }finally{store.close();rmSync(dir,{recursive:true,force:true});}
});
test("mail adapters keep secrets out of the client and generate correct link emails",async()=>{
  const msg=accountMessage("reset","test@example.test","https://app.example/account-action.html#reset=TEST_TOKEN");
  assert.match(msg.subject,/Reset/);assert.match(msg.text,/30 minutes/);
  let called=false;
  const transport=createResendMailer({apiKey:"test-placeholder-key",from:"Hidden Gems <accounts@example.test>",fetcher:async(url,options)=>{
    called=true;assert.equal(url,"https://api.resend.com/emails");assert.equal(options.headers.Authorization,"Bearer test-placeholder-key");
    const b=JSON.parse(options.body);assert.deepEqual(b.to,["test@example.test"]);assert.match(b.text,/account-action.html#reset=/);
    return {ok:true};
  }});
  await transport.send(msg);assert.equal(called,true);
  const dir=mkdtempSync(path.join(tmpdir(),"hg-outbox-"));
  try{await createFileMailer(dir).send(msg);const file=readdirSync(dir)[0];assert.equal(JSON.parse(readFileSync(path.join(dir,file),"utf8")).to,msg.to);}finally{rmSync(dir,{recursive:true,force:true});}
});

test("production startup requires a verified-provider configuration and HTTPS origin",async()=>{
  const {createApp}=await import("../server/server.mjs");
  await assert.rejects(()=>createApp({dbPath:":memory:",secure:true,appOrigin:"http://example.test"}));
  await assert.rejects(()=>createApp({dbPath:":memory:",secure:true,appOrigin:"https://example.test"}));
});
test("the daily email budget persists and prevents exceeding the configured limit",async()=>{
  const s=openStore(":memory:");
  try{
    const hash=await hashPassword("Example passphrase 123");
    const a=s.createUser({name:"One",email:"one@example.test",passwordHash:hash}),b=s.createUser({name:"Two",email:"two@example.test",passwordHash:hash});
    assert.ok(s.issueEmailToken(a.id,"verify",1));
    assert.equal(s.issueEmailToken(b.id,"verify",1),null);
  }finally{s.close();}
});
test("legacy accounts preserve data but must verify and old sessions cannot revive",async()=>{
  const dir=mkdtempSync(path.join(tmpdir(),"hg-legacy-")),file=path.join(dir,"legacy.sqlite");
  const old=new DatabaseSync(file);
  const token="A".repeat(43),hash=await hashPassword("Legacy sample password 123");
  old.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY,name TEXT,email TEXT UNIQUE,password_hash TEXT,created_at INTEGER); CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,account_id TEXT,expires_at INTEGER); CREATE TABLE collections(account_id TEXT PRIMARY KEY,version INTEGER,saved TEXT,custom TEXT);");
  old.prepare("INSERT INTO accounts VALUES(?,?,?,?,?)").run("legacy","Legacy","legacy@example.test",hash,Date.now());
  old.prepare("INSERT INTO sessions VALUES(?,?,?)").run(tokenHash(token),"legacy",Date.now()+3600000);
  old.prepare("INSERT INTO collections VALUES(?,?,?,?)").run("legacy",1,'["swamis"]','[]');
  old.close();
  const store=openStore(file);
  try{
    assert.equal(store.findUser("legacy@example.test").email_verified_at,null);
    assert.equal(store.getSession(token),undefined);
    assert.deepEqual(store.collection("legacy").saved,["swamis"]);
    const verify=store.issueEmailToken("legacy","verify");assert.equal(store.consumeEmailToken(verify,"verify"),true);
    assert.equal(store.getSession(token),undefined);
  }finally{store.close();rmSync(dir,{recursive:true,force:true});}
});
