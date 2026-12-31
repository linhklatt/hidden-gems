import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {DatabaseSync} from "node:sqlite";
import {createApp} from "../server/server.mjs";
import {hashPassword,verifyPassword,sessionCookie,normalizeEmail,validPassword} from "../server/security.mjs";
import {openStore,validateCollection} from "../server/store.mjs";
import {PLACES,newPlace} from "../assets/js/places.mjs";
const pass="Sample passphrase 123";

test("scrypt password hashes use different salts and reject incorrect passwords",async()=>{
  const a=await hashPassword(pass),b=await hashPassword(pass);
  assert.notEqual(a,b);assert.ok(!a.includes(pass));assert.equal(await verifyPassword(pass,a),true);assert.equal(await verifyPassword("wrong password",a),false);
  assert.equal(await verifyPassword(pass,"scrypt-v1$bad$bad"),false);
  assert.equal(normalizeEmail(" Sample@Example.Test "),"sample@example.test");
  assert.equal(validPassword("short"),false);assert.equal(validPassword(pass),true);
});
test("session tokens are random, server-side hashed and revoked sessions rejected",async()=>{
  const s=openStore(":memory:");
  try{const user=s.createUser({name:"Sample",email:"sample@example.test",passwordHash:await hashPassword(pass)});
    const v=s.issueEmailToken(user.id,"verify");assert.ok(s.consumeEmailToken(v,"verify"));const t=s.newSession(user.id),t2=s.newSession(user.id);assert.notEqual(t,t2);assert.equal(s.getSession(t)?.id,user.id);
    assert.equal(s.getSession("not-a-token"),undefined);s.deleteSession(t);assert.equal(s.getSession(t),undefined);
    const cookie=sessionCookie("__Host-hg_session",t2,true);assert.match(cookie,/HttpOnly/);assert.match(cookie,/SameSite=Strict/);assert.match(cookie,/; Secure/);assert.match(cookie,/Path=\//);
  }finally{s.close();}
});
test("collection validator rejects unknown favorites, invalid geometry and duplicate IDs",()=>{
  assert.throws(()=>validateCollection({version:0,saved:["unknown"],custom:[]}));
  assert.throws(()=>validateCollection({version:0,saved:[PLACES[0].id,PLACES[0].id],custom:[]}));
  assert.throws(()=>validateCollection({version:0,saved:[],custom:[{id:"local-bad",name:"Bad"}]}));
  const custom=newPlace({name:"Fictional café",area:"Example",state:"OR",category:"Food & drink",address:"Public sample",description:"My note",lat:"",lng:""},"local-test");
  assert.equal(validateCollection({version:0,saved:[custom.id],custom:[custom]}).custom[0].id,custom.id);
});
test("local API creates accounts, authenticates and isolates persistent collections",async()=>{
  const dir=mkdtempSync(path.join(tmpdir(),"hg-auth-")),dbPath=path.join(dir,"test.sqlite");
  let server;const sent=[];
  async function launch(){
    server=await createApp({dbPath,mailer:{mode:"test",send:async message=>{sent.push(message);}}});
    await new Promise(r=>server.listen(0,"127.0.0.1",r));
    return "http://127.0.0.1:"+server.address().port;
  }
  async function stop(){if(server?.listening)await new Promise(r=>server.close(r));}
  try{
    let base=await launch();
    async function api(endpoint,method="GET",body,cookie,origin=base){
      const r=await fetch(base+"/api/"+endpoint,{
        method,headers:{...(cookie?{Cookie:cookie}:{}),...(method!=="GET"?{"Content-Type":"application/json",Origin:origin}:{})},
        ...(method!=="GET"?{body:JSON.stringify(body||{})}:{})
      });
      return {status:r.status,data:await r.json(),cookie:r.headers.get("set-cookie")?.split(";")[0],headers:r.headers};
    }
    assert.equal((await api("collection")).status,401);
    assert.equal((await api("login","POST",{email:"sample@example.test",password:pass},null,"https://evil.example")).status,403);
    assert.equal((await api("signup","POST",{name:"One",email:"one@example.test",password:"short"})).status,400);
    function takeToken(email,purpose){const message=sent.findLast(x=>x.to===email&&x.text.includes("#"+purpose+"="));assert.ok(message,"expected mail");return new URL(message.text.match(/https?:\/\/[^\s]+/)[0]).hash.split("=")[1];}
    const registration=await api("signup","POST",{name:"One",email:"one@example.test",password:pass});
    assert.equal(registration.status,202);assert.equal(registration.cookie,undefined);assert.equal(registration.headers.get("cache-control"),"no-store");
    assert.equal((await api("login","POST",{email:"one@example.test",password:pass})).status,403);
    const verification=takeToken("one@example.test","verify");
    assert.equal((await api("verify-email","POST",{token:verification,password:"wrong password"})).status,400);
    assert.equal((await api("verify-email","POST",{token:verification,password:pass})).status,200);
    assert.equal((await api("verify-email","POST",{token:verification,password:pass})).status,400);
    const a=await api("login","POST",{email:"one@example.test",password:pass});
    assert.equal(a.status,200);assert.ok(a.cookie);assert.match(a.headers.get("set-cookie"),/HttpOnly; SameSite=Strict/);assert.equal(a.data.user.name,"One");assert.equal(a.data.collection.version,0);
    const dupe=await api("signup","POST",{name:"Duplicate",email:"one@example.test",password:"different password 123"});assert.equal(dupe.status,202);assert.deepEqual(dupe.data,registration.data);
    const gem=newPlace({name:"Sample place",area:"Test area",state:"OR",category:"Culture",address:"Sample address",description:"<script>unsafe text</script>",lat:"",lng:""},"local-one");
    const id=PLACES[0].id;
    let update=await api("collection","PUT",{accountId:a.data.user.id,version:0,saved:[id,gem.id],custom:[gem]},a.cookie);
    assert.equal(update.status,200);assert.equal(update.data.version,1);assert.equal(update.data.custom[0].description,gem.description);
    let stale=await api("collection","PUT",{accountId:a.data.user.id,version:0,saved:[],custom:[]},a.cookie);assert.equal(stale.status,409);assert.equal(stale.data.collection.version,1);
    const second=await api("signup","POST",{name:"Two",email:"two@example.test",password:pass});
    assert.equal(second.status,202);assert.equal((await api("verify-email","POST",{token:takeToken("two@example.test","verify"),password:pass})).status,200);
    const b=await api("login","POST",{email:"two@example.test",password:pass});
    assert.equal(b.status,200);assert.deepEqual(b.data.collection.saved,[]);
    assert.equal((await api("collection","GET",null,b.cookie)).data.custom.length,0);
    assert.equal((await api("collection","PUT",{accountId:b.data.user.id,version:0,saved:[gem.id],custom:[]},b.cookie)).status,400);
    // Stale browser tabs must never overwrite or sign out another user.
    assert.equal((await api("collection","PUT",{accountId:a.data.user.id,version:0,saved:[id],custom:[]},b.cookie)).status,409);
    assert.equal((await api("logout","POST",{accountId:a.data.user.id},b.cookie)).status,409);
    assert.deepEqual((await api("collection","GET",null,b.cookie)).data.saved,[]);
    const logout=await api("logout","POST",{accountId:a.data.user.id},a.cookie);
    assert.equal(logout.status,200);assert.match(logout.headers.get("set-cookie"),/Max-Age=0/);
    assert.equal((await api("collection","GET",null,a.cookie)).status,401);
    assert.equal((await api("login","POST",{email:"one@example.test",password:"bad password"})).status,401);
    const login=await api("login","POST",{email:"ONE@example.test",password:pass});
    assert.equal(login.status,200);assert.notEqual(login.cookie,a.cookie);assert.deepEqual(login.data.collection.saved,[id,gem.id]);
    const recovery=await api("forgot-password","POST",{email:"one@example.test"});
    const unknown=await api("forgot-password","POST",{email:"nonexistent@example.test"});
    assert.equal(recovery.status,202);assert.deepEqual(unknown.data,recovery.data);
    const resetToken=takeToken("one@example.test","reset"),newPassword="New sample password 456";
    assert.equal((await api("reset-password","POST",{token:resetToken,password:"short"})).status,400);
    assert.equal((await api("reset-password","POST",{token:resetToken,password:newPassword})).status,200);
    assert.equal((await api("reset-password","POST",{token:resetToken,password:pass})).status,400);
    assert.equal((await api("collection","GET",null,login.cookie)).status,401);
    assert.equal((await api("login","POST",{email:"one@example.test",password:pass})).status,401);
    const afterReset=await api("login","POST",{email:"one@example.test",password:newPassword});assert.equal(afterReset.status,200);assert.deepEqual(afterReset.data.collection.saved,[id,gem.id]);
    const health=await fetch(base+"/healthz");assert.equal(health.status,200);
    const index=await fetch(base+"/");assert.equal(index.status,200);assert.match(await index.text(),/name="hidden-gems-auth" content="enabled"/);
    assert.equal((await fetch(base+"/server/store.mjs")).status,404);
    assert.equal((await fetch(base+"/.data/hidden-gems.sqlite")).status,404);
    assert.equal((await fetch(base+"/assets/%2e%2e/server/store.mjs")).status,404);
    await stop();
    // Verify durable storage and hashed sessions/passwords on disk, not plaintext.
    const db=new DatabaseSync(dbPath);
    const row=db.prepare("SELECT password_hash FROM accounts WHERE email=?").get("one@example.test");
    const session=db.prepare("SELECT token_hash,expires_at FROM sessions ORDER BY expires_at DESC LIMIT 1").get();
    assert.ok(row.password_hash.startsWith("scrypt-v1$"));assert.ok(!row.password_hash.includes(pass));assert.match(session.token_hash,/^[a-f0-9]{64}$/);assert.ok(!afterReset.cookie.includes(session.token_hash));
    db.close();
    base=await launch();
    const persisted=await api("session","GET",null,afterReset.cookie);
    assert.equal(persisted.status,200);assert.equal(persisted.data.user.name,"One");assert.deepEqual(persisted.data.collection.saved,[id,gem.id]);
    assert.equal((await api("session","GET",null,b.cookie)).data.user.name,"Two");
    // A past expiration invalidates the otherwise valid cookie.
    const expiryDb=new DatabaseSync(dbPath);
    expiryDb.prepare("UPDATE sessions SET expires_at=?").run(Date.now()-1);
    expiryDb.close();
    assert.equal((await api("session","GET",null,afterReset.cookie)).data.user,null);
    assert.equal((await api("collection","GET",null,afterReset.cookie)).status,401);
    // Requests with too many attempts are rate-limited even for unknown accounts.
    for(let i=0;i<8;i++){assert.equal((await api("login","POST",{email:"unknown@example.test",password:"wrong password"})).status,401);}
    assert.equal((await api("login","POST",{email:"unknown@example.test",password:"wrong password"})).status,429);

  }finally{await stop();rmSync(dir,{recursive:true,force:true});}
});
