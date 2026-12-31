import http from "node:http";
import {readFile,realpath,stat} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {openStore,RequestError} from "./store.mjs";
import {normalizeEmail,validPassword,validName,hashPassword,verifyPassword,sessionCookie,readSessionCookie} from "./security.mjs";

const APP_ROOT=fileURLToPath(new URL("../",import.meta.url));
const CSP="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const TYPES={".html":"text/html; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".txt":"text/plain; charset=utf-8"};
const MAX_BODY=128*1024;
function publicUser(user){return user?{id:user.id,name:user.name,email:user.email}:null;}
const sleepTooMany=()=>new RequestError(429,"Too many account requests. Please try again in a few minutes.");

class Limiter {
  constructor(max,windowMs){this.max=max;this.windowMs=windowMs;this.entries=new Map();}
  consume(key){
    const now=Date.now();
    if(this.entries.size>1000){for(const [k,v] of this.entries)if(v.until<=now)this.entries.delete(k);}
    let x=this.entries.get(key);
    if(!x||x.until<=now){
      if(!x&&this.entries.size>=5000)throw sleepTooMany();
      x={count:0,until:now+this.windowMs};this.entries.set(key,x);
    }
    if(++x.count>this.max)throw sleepTooMany();
  }
}
async function jsonBody(req){
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||""))throw new RequestError(415,"JSON is required.");
  if(Number(req.headers["content-length"])>MAX_BODY)throw new RequestError(413,"Request too large.");
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>MAX_BODY){req.resume();throw new RequestError(413,"Request too large.");}chunks.push(chunk);}
  try{return JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{throw new RequestError(400,"Invalid JSON.");}
}
function json(res,status,value){
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify(value));
}
function secureHeaders(res,secure){
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options","DENY");
  res.setHeader("Permissions-Policy","camera=(), microphone=(), geolocation=()");
  res.setHeader("Content-Security-Policy",CSP);
  if(secure)res.setHeader("Strict-Transport-Security","max-age=31536000");
}
export async function createApp({dbPath=path.join(APP_ROOT,".data","hidden-gems.sqlite"),appOrigin=null,secure=false}={}){
  if(secure&&(!appOrigin||new URL(appOrigin).protocol!=="https:"||new URL(appOrigin).origin!==appOrigin))throw new Error("HTTPS APP_ORIGIN is required for secure mode.");
  const store=openStore(dbPath);
  const cookieName=secure?"__Host-hg_session":"hg_session";
  const ipLimit=new Limiter(30,15*60*1000), emailLimit=new Limiter(8,15*60*1000), signupLimit=new Limiter(6,15*60*1000);
  let busyHashes=0;
  const dummyHash=await hashPassword("not-a-real-user-"+Math.random());
  async function limitedHash(fn){if(busyHashes>=4)throw sleepTooMany();busyHashes++;try{return await fn();}finally{busyHashes--;}}
  const server=http.createServer(async(req,res)=>{
    secureHeaders(res,secure);
    try{
      const requestUrl=new URL(req.url,"http://local.invalid"),pathname=decodeURIComponent(requestUrl.pathname),method=req.method;
      const token=readSessionCookie(req.headers.cookie,cookieName),user=store.getSession(token);
      if(pathname.startsWith("/api/")){
        res.setHeader("Cache-Control","no-store");
        if(method!=="GET"){
          const port=server.address()?.port;
          const origins=appOrigin?[appOrigin]:["http://localhost:"+port,"http://127.0.0.1:"+port];
          if(!origins.includes(req.headers.origin))throw new RequestError(403,"Request origin is not allowed.");
        }
        if(method==="GET"&&pathname==="/api/session"){
          return json(res,200,{user:publicUser(user),collection:user?store.collection(user.id):null});
        }
        if(method==="POST"&&["/api/signup","/api/login"].includes(pathname)){
          const ip=req.socket.remoteAddress||"unknown";
          ipLimit.consume(ip);
          const body=await jsonBody(req),email=normalizeEmail(body?.email),password=body?.password;
          if(!email||typeof password!=="string"||password.length>128||Buffer.byteLength(password,"utf8")>512)throw new RequestError(400,"Enter a valid email and password.");
          emailLimit.consume(email);
          let account;
          if(pathname==="/api/signup"){
            signupLimit.consume(ip);
            if(!validName(body?.name)||!validPassword(password))throw new RequestError(400,"Enter your name and a password of 12–128 characters.");
            const passwordHash=await limitedHash(()=>hashPassword(password));
            account=store.createUser({name:body.name.trim(),email,passwordHash});
          }else{
            const candidate=store.findUser(email);
            const valid=await limitedHash(()=>verifyPassword(password,candidate?.password_hash||dummyHash));
            if(!candidate||!valid)throw new RequestError(401,"Email or password is incorrect.");
            account=candidate;
          }
          store.deleteSession(token);
          const session=store.newSession(account.id);
          res.setHeader("Set-Cookie",sessionCookie(cookieName,session,secure));
          return json(res,pathname==="/api/signup"?201:200,{user:publicUser(account),collection:store.collection(account.id)});
        }
        if(method==="POST"&&pathname==="/api/logout"){
          const value=await jsonBody(req);
          if(user&&value?.accountId!==user.id)throw new RequestError(409,"Your session changed in another tab. Reload before signing out.");
          store.deleteSession(token);res.setHeader("Set-Cookie",sessionCookie(cookieName,"",secure,true));
          return json(res,200,{user:null});
        }
        if(pathname==="/api/collection"){
          if(!user)throw new RequestError(401,"Sign in to access your collection.");
          if(method==="GET")return json(res,200,store.collection(user.id));
          if(method==="PUT"){
            const value=await jsonBody(req);
            // A different account can sign in from another tab sharing this cookie.
            // Reject stale account writes rather than copying one user's collection into another.
            if(value?.accountId!==user.id)throw new RequestError(409,"Your session changed in another tab. Reload the app.");
            const r=store.saveCollection(user.id,value);
            return json(res,r.conflict?409:200,r.conflict?{error:"Your collection was updated elsewhere.",collection:r.collection}:r.collection);
          }
        }
        return json(res,404,{error:"Not found."});
      }
      if(method!=="GET"&&method!=="HEAD")throw new RequestError(405,"Method not allowed.");
      const name=pathname==="/"?"index.html":pathname.slice(1);
      if(!["index.html","meetus.html","ourstory.html","submit.html"].includes(name)&&!/^assets\/[a-zA-Z0-9._/-]+$/.test(name))throw new RequestError(404,"Not found.");
      const target=path.resolve(APP_ROOT,name);
      if(!target.startsWith(APP_ROOT)||name.split("/").some(s=>s.startsWith(".")))throw new RequestError(404,"Not found.");
      const type=TYPES[path.extname(name)];if(!type)throw new RequestError(404,"Not found.");
      let actual;
      try{actual=await realpath(target);if(!actual.startsWith(APP_ROOT)||!(await stat(actual)).isFile())throw new Error();}catch{throw new RequestError(404,"Not found.");}
      let content=await readFile(actual);
      if(name==="index.html")content=Buffer.from(content.toString("utf8").replace('name="hidden-gems-auth" content="disabled"','name="hidden-gems-auth" content="enabled"'));
      res.writeHead(200,{"Content-Type":type,"Cache-Control":name.endsWith(".html")?"no-store":"public, max-age=300","Content-Length":content.length});
      res.end(method==="HEAD"?undefined:content);
    }catch(error){
      if(res.headersSent||res.destroyed)return;
      if(error instanceof URIError)return json(res,400,{error:"Invalid request."});
      if(error instanceof RequestError)return json(res,error.status,{error:error.message});
      // Do not log credentials, session tokens or personal collection records.
      console.error("Hidden Gems request failed",error?.code||error?.name||"Error");
      return json(res,500,{error:"Something went wrong. Please try again."});
    }
  });
  server.headersTimeout=10000;server.requestTimeout=15000;server.keepAliveTimeout=5000;
  server.on("close",()=>store.close());
  return server;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||3000),secure=process.env.NODE_ENV==="production";
  if(!Number.isInteger(port)||port<1||port>65535)throw new Error("Invalid PORT");
  const host=process.env.HOST||"127.0.0.1";
  // Only loopback HTTP is permitted in this local development server.
  if(!secure&&!["127.0.0.1","localhost","::1"].includes(host))throw new Error("Use loopback for development; configure HTTPS for production.");
  const server=await createApp({dbPath:process.env.DB_PATH||undefined,appOrigin:process.env.APP_ORIGIN||null,secure});
  server.listen(port,host,()=>console.log("Hidden Gems listening at "+(process.env.APP_ORIGIN||"http://"+host+":"+port)));
}
