import {DatabaseSync} from "node:sqlite";
import {mkdirSync,chmodSync} from "node:fs";
import {dirname} from "node:path";
import {randomUUID} from "node:crypto";
import {createSessionToken,tokenHash,SESSION_SECONDS} from "./security.mjs";
import {PLACES,normalizeLocal} from "../assets/js/places.mjs";

const BUILTINS=new Set(PLACES.map(p=>p.id));
export class RequestError extends Error {
  constructor(status,message){super(message);this.status=status;}
}

export function validateCollection(body) {
  if(!body||typeof body!=="object"||!Number.isSafeInteger(body.version)||body.version<0||!Array.isArray(body.saved)||!Array.isArray(body.custom)||body.custom.length>50||body.saved.length>BUILTINS.size+50)
    throw new RequestError(400,"Invalid collection data.");
  const custom=normalizeLocal(body.custom);
  if(custom.length!==body.custom.length)throw new RequestError(400,"Some personal gems are invalid.");
  const valid=new Set([...BUILTINS,...custom.map(p=>p.id)]);
  if(body.saved.some(id=>typeof id!=="string"||!valid.has(id))||new Set(body.saved).size!==body.saved.length)
    throw new RequestError(400,"Invalid saved destination.");
  return {version:body.version,saved:[...body.saved],custom};
}

export function openStore(file){
  if(file!==":memory:")mkdirSync(dirname(file),{recursive:true,mode:0o700});
  const db=new DatabaseSync(file);
  if(file!==":memory:") {
    try{chmodSync(file,0o600);}catch{db.close();throw new Error("Could not secure database file permissions");}
    db.exec("PRAGMA journal_mode=WAL;");
  }
  db.exec(`PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL, created_at INTEGER NOT NULL, email_verified_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_by_account ON sessions(account_id);
    CREATE TABLE IF NOT EXISTS collections (
      account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
      version INTEGER NOT NULL DEFAULT 0, saved TEXT NOT NULL DEFAULT '[]', custom TEXT NOT NULL DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS email_tokens (
      token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL CHECK(purpose IN ('verify','reset')),
      created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS email_tokens_account ON email_tokens(account_id,purpose,created_at);
    CREATE TABLE IF NOT EXISTS email_events (
      id TEXT PRIMARY KEY, created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS email_events_time ON email_events(created_at);`);
  // Migrate earlier local accounts. Previously unverified identities do not
  // acquire verified status automatically, and their old sessions stop working.
  if(!db.prepare("PRAGMA table_info(accounts)").all().some(c=>c.name==="email_verified_at"))
    db.exec("BEGIN IMMEDIATE; ALTER TABLE accounts ADD COLUMN email_verified_at INTEGER; DELETE FROM sessions; COMMIT;");
  const statements={
    userByEmail:db.prepare("SELECT * FROM accounts WHERE email=?"),
    createUser:db.prepare("INSERT INTO accounts(id,name,email,password_hash,created_at) VALUES(?,?,?,?,?)"),
    createCollection:db.prepare("INSERT INTO collections(account_id) VALUES(?)"),
    getSession:db.prepare("SELECT a.id,a.name,a.email FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>? AND a.email_verified_at IS NOT NULL"),
    deleteSession:db.prepare("DELETE FROM sessions WHERE token_hash=?"),
    deleteExpired:db.prepare("DELETE FROM sessions WHERE expires_at<=?"),
    createSession:db.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)"),
    emailToken:db.prepare("SELECT t.account_id,a.email,a.password_hash,a.email_verified_at FROM email_tokens t JOIN accounts a ON a.id=t.account_id WHERE t.token_hash=? AND t.purpose=? AND t.expires_at>?"),
    latestToken:db.prepare("SELECT MAX(created_at) AS last FROM email_tokens WHERE account_id=? AND purpose=?"),
    createToken:db.prepare("INSERT INTO email_tokens(token_hash,account_id,purpose,created_at,expires_at) VALUES(?,?,?,?,?)"),
    deleteToken:db.prepare("DELETE FROM email_tokens WHERE token_hash=?"),
    purgeTokens:db.prepare("DELETE FROM email_tokens WHERE expires_at<=?"),
    purgeEvents:db.prepare("DELETE FROM email_events WHERE created_at<?"),
    countEvents:db.prepare("SELECT COUNT(*) AS count FROM email_events WHERE created_at>=?"),
    event:db.prepare("INSERT INTO email_events(id,created_at) VALUES(?,?)"),
    deleteAccountTokens:db.prepare("DELETE FROM email_tokens WHERE account_id=?"),
    revokeAccountSessions:db.prepare("DELETE FROM sessions WHERE account_id=?"),
    verifyAccount:db.prepare("UPDATE accounts SET email_verified_at=COALESCE(email_verified_at,?) WHERE id=?"),
    resetPassword:db.prepare("UPDATE accounts SET password_hash=?,email_verified_at=COALESCE(email_verified_at,?) WHERE id=?"),
    collection:db.prepare("SELECT version,saved,custom FROM collections WHERE account_id=?"),
    update:db.prepare("UPDATE collections SET version=version+1,saved=?,custom=? WHERE account_id=? AND version=?")
  };
  const collection=id=>{
    const row=statements.collection.get(id);
    if(!row)throw new RequestError(401,"Sign in to access your collection.");
    return {version:row.version,saved:JSON.parse(row.saved),custom:JSON.parse(row.custom)};
  };
  return {
    close:()=>db.close(),
    findUser:email=>statements.userByEmail.get(email),
    createUser({name,email,passwordHash}){
      const id=randomUUID();
      db.exec("BEGIN IMMEDIATE");
      try{
        statements.createUser.run(id,name,email,passwordHash,Date.now());
        statements.createCollection.run(id);
        db.exec("COMMIT");
        return {id,name,email};
      }catch(e){
        db.exec("ROLLBACK");
        if(e.code?.includes("CONSTRAINT")||e.errcode===2067||String(e.message).includes("UNIQUE constraint failed"))throw new RequestError(409,"An account could not be created with those details. If you already have an account, sign in.");
        throw e;
      }
    },
    getSession(token){const hash=tokenHash(token);return hash?statements.getSession.get(hash,Date.now()):undefined;},
    deleteSession(token){const hash=tokenHash(token);if(hash)statements.deleteSession.run(hash);},
    newSession(userId){
      statements.deleteExpired.run(Date.now());
      const token=createSessionToken();
      statements.createSession.run(tokenHash(token),userId,Date.now()+SESSION_SECONDS*1000);
      return token;
    },
    issueEmailToken(accountId,purpose,limit=90){
      if(!["verify","reset"].includes(purpose))throw new Error("Invalid email token purpose");
      const now=Date.now(),hashStart=now-24*60*60*1000;
      db.exec("BEGIN IMMEDIATE");
      try{
        statements.purgeTokens.run(now);statements.purgeEvents.run(hashStart);
        const last=statements.latestToken.get(accountId,purpose).last;
        if((last&&now-last<90*1000)||statements.countEvents.get(hashStart).count>=limit){db.exec("COMMIT");return null;}
        const token=createSessionToken(),ttl=purpose==="verify"?24*60*60*1000:30*60*1000;
        statements.createToken.run(tokenHash(token),accountId,purpose,now,now+ttl);
        statements.event.run(randomUUID(),now);db.exec("COMMIT");return token;
      }catch(e){db.exec("ROLLBACK");throw e;}
    },
    lookupEmailToken(token,purpose){const hash=tokenHash(token);return hash?statements.emailToken.get(hash,purpose,Date.now()):undefined;},
    invalidateEmailToken(token){const hash=tokenHash(token);if(hash)statements.deleteToken.run(hash);},
    consumeEmailToken(token,purpose,passwordHash=null){
      const hash=tokenHash(token);if(!hash)return false;
      db.exec("BEGIN IMMEDIATE");
      try{
        const row=statements.emailToken.get(hash,purpose,Date.now());
        if(!row||(purpose==="verify"&&row.email_verified_at!==null)){db.exec("COMMIT");return false;}
        const now=Date.now();
        if(purpose==="verify"){statements.verifyAccount.run(now,row.account_id);statements.revokeAccountSessions.run(row.account_id);}
        else if(purpose==="reset"&&passwordHash){statements.resetPassword.run(passwordHash,now,row.account_id);statements.revokeAccountSessions.run(row.account_id);}
        else throw new Error("Invalid token operation");
        statements.deleteAccountTokens.run(row.account_id);db.exec("COMMIT");return true;
      }catch(e){db.exec("ROLLBACK");throw e;}
    },
    collection,
    saveCollection(id,value) {
      const safe=validateCollection(value);
      const result=statements.update.run(JSON.stringify(safe.saved),JSON.stringify(safe.custom),id,safe.version);
      if(result.changes!==1)return {conflict:true,collection:collection(id)};
      return {conflict:false,collection:collection(id)};
    }
  };
}
