import {randomBytes, scrypt, timingSafeEqual, createHash} from "node:crypto";
import {promisify} from "node:util";

const derive = promisify(scrypt);
const PARAMETERS = {N: 32768, r: 8, p: 3, maxmem: 96 * 1024 * 1024};
const KEY_LENGTH = 64;
export const SESSION_SECONDS = 7 * 24 * 60 * 60;
const TOKEN_PATTERN = /^[a-zA-Z0-9_-]{43}$/;

export function normalizeEmail(value) {
  if(typeof value !== "string") return null;
  const email=value.trim().toLowerCase();
  return email.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
export function validPassword(value) {
  return typeof value==="string" && value.length>=12 && value.length<=128 && Buffer.byteLength(value,"utf8")<=512;
}
export function validName(value) {
  return typeof value==="string" && value.trim().length>=1 && value.trim().length<=60;
}
export async function hashPassword(password) {
  const salt=randomBytes(16);
  const key=await derive(password,salt,KEY_LENGTH,PARAMETERS);
  return "scrypt-v1$"+salt.toString("base64url")+"$"+key.toString("base64url");
}
export async function verifyPassword(password, stored) {
  if(typeof stored!=="string" || typeof password!=="string" || Buffer.byteLength(password,"utf8")>512) return false;
  const [scheme, saltEncoded, keyEncoded, extra]=stored.split("$");
  if(scheme!=="scrypt-v1"||extra!==undefined||!saltEncoded||!keyEncoded) return false;
  const salt=Buffer.from(saltEncoded,"base64url"), expected=Buffer.from(keyEncoded,"base64url");
  if(salt.length!==16||expected.length!==KEY_LENGTH)return false;
  const actual=await derive(password,salt,KEY_LENGTH,PARAMETERS);
  return timingSafeEqual(actual,expected);
}
export function createSessionToken(){return randomBytes(32).toString("base64url");}
export function tokenHash(token){return TOKEN_PATTERN.test(token||"")?createHash("sha256").update(token).digest("hex"):null;}
export function readSessionCookie(header,name){
  if(typeof header!=="string")return null;
  const tokens=header.split(";").map(part=>part.trim()).filter(part=>part.startsWith(name+"=")).map(part=>part.slice(name.length+1));
  return tokens.length===1&&TOKEN_PATTERN.test(tokens[0])?tokens[0]:null;
}
export function sessionCookie(name,token,secure,clear=false){
  return name+"="+(clear?"":token)+"; Path=/; HttpOnly; SameSite=Strict; Max-Age="+(clear?0:SESSION_SECONDS)+(secure?"; Secure":"");
}
