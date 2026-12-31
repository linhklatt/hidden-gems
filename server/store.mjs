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
      password_hash TEXT NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_by_account ON sessions(account_id);
    CREATE TABLE IF NOT EXISTS collections (
      account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
      version INTEGER NOT NULL DEFAULT 0, saved TEXT NOT NULL DEFAULT '[]', custom TEXT NOT NULL DEFAULT '[]'
    );`);
  const statements={
    userByEmail:db.prepare("SELECT * FROM accounts WHERE email=?"),
    createUser:db.prepare("INSERT INTO accounts(id,name,email,password_hash,created_at) VALUES(?,?,?,?,?)"),
    createCollection:db.prepare("INSERT INTO collections(account_id) VALUES(?)"),
    getSession:db.prepare("SELECT a.id,a.name,a.email FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>?"),
    deleteSession:db.prepare("DELETE FROM sessions WHERE token_hash=?"),
    deleteExpired:db.prepare("DELETE FROM sessions WHERE expires_at<=?"),
    createSession:db.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)"),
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
    collection,
    saveCollection(id,value) {
      const safe=validateCollection(value);
      const result=statements.update.run(JSON.stringify(safe.saved),JSON.stringify(safe.custom),id,safe.version);
      if(result.changes!==1)return {conflict:true,collection:collection(id)};
      return {conflict:false,collection:collection(id)};
    }
  };
}
