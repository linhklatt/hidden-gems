import {auth,db,actionSettings} from './client.mjs';
import {createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,updateProfile,signOut,EmailAuthProvider,reauthenticateWithCredential,deleteUser} from 'firebase/auth';
import {doc,getDoc,runTransaction,deleteDoc} from 'firebase/firestore/lite';
import {PLACES,normalizeLocal} from '../assets/js/places.mjs';

export const accountEnabled=true;
export class ApiError extends Error {
  constructor(status,message,collection){super(message);this.status=status;this.collection=collection;}
}
const blank=()=>({version:0,saved:[],custom:[]});
const notice={message:'If the address is eligible, check your email for a link. If it does not arrive, try password recovery or resend verification.'};
const builtins=new Set(PLACES.map(p=>p.id));
const userInfo=u=>({id:u.uid,name:u.displayName||'Explorer',email:u.email});
const ref=id=>doc(db,'collections',id);
let lastMailAttempt=0;
function validate(body){
  if(!Number.isSafeInteger(body?.version)||body.version<0||!Array.isArray(body.saved)||!Array.isArray(body.custom)||body.custom.length>50||body.saved.length>builtins.size+50)throw new ApiError(400,'Invalid collection.');
  const custom=normalizeLocal(body.custom),valid=new Set([...builtins,...custom.map(p=>p.id)]);
  if(custom.length!==body.custom.length||new Set(body.saved).size!==body.saved.length||body.saved.some(id=>!valid.has(id)))throw new ApiError(400,'Invalid collection.');
  const savedJson=JSON.stringify(body.saved),customJson=JSON.stringify(custom);
  if(savedJson.length>35000||customJson.length>60000)throw new ApiError(400,'Your collection is too large.');
  return {version:body.version,saved:body.saved,custom,savedJson,customJson};
}
function decode(snapshot){
  if(!snapshot.exists())return blank();
  try{const d=snapshot.data(); const valid=validate({version:d.version,saved:JSON.parse(d.savedJson),custom:JSON.parse(d.customJson)});return {version:valid.version,saved:valid.saved,custom:valid.custom};}
  catch{throw new ApiError(409,'Your stored collection needs repair; no data was overwritten.');}
}
async function verified(expected){
  await auth.authStateReady();
  const u=auth.currentUser;
  if(!u||!u.emailVerified)throw new ApiError(401,'Sign in with a verified email.');
  if(expected&&expected!==u.uid)throw new ApiError(409,'The signed-in account changed.');
  // Force refresh so password resets and revoked refresh tokens fail on the next operation.
  try{await u.getIdToken(true);}catch{await signOut(auth);throw new ApiError(401,'Your session has expired.');}
  if(auth.currentUser?.uid!==u.uid)throw new ApiError(409,'The signed-in account changed.');
  return u;
}
async function signedInData(u){
  const collection=decode(await getDoc(ref(u.uid)));
  if(auth.currentUser?.uid!==u.uid)throw new ApiError(409,'The signed-in account changed.');
  return {user:userInfo(u),collection};
}
function mailCooldown(){
  if(Date.now()-lastMailAttempt<60000)throw new ApiError(429,'Please wait one minute before requesting another email.');
  lastMailAttempt=Date.now();
}
function mapError(error){
  if(error instanceof ApiError)return error;
  if(['auth/too-many-requests','resource-exhausted'].includes(error?.code))return new ApiError(429,'Too many requests. Please try again later.');
  if(['auth/network-request-failed','unavailable','deadline-exceeded'].includes(error?.code))return new ApiError(503,'The account service is unavailable. Please try again.');
  return new ApiError(400,'Unable to complete this request. Check your details or try password recovery.');
}
export async function accountRequest(path,method='GET',payload={}){
  await auth.authStateReady();
  const email=String(payload.email||'').trim(),password=String(payload.password||'');
  try{
    switch(path){
      case 'session':{
        if(!auth.currentUser)return {user:null};
        if(!auth.currentUser.emailVerified){await signOut(auth);return {user:null};}
        return await signedInData(await verified());
      }
      case 'signup':{
        const name=String(payload.name||'').trim();
        if(!name||name.length>60||password.length<12||password.length>128)throw new ApiError(400,'Use a display name and a password of at least 12 characters.');
        mailCooldown();
        let u;
        try{
          u=(await createUserWithEmailAndPassword(auth,email,password)).user;
          await updateProfile(u,{displayName:name});
          await sendEmailVerification(u,actionSettings);
        }catch(e){if(e.code!=='auth/email-already-in-use')throw e;}
        finally{if(u&&auth.currentUser?.uid===u.uid)await signOut(auth);}
        return notice;
      }
      case 'login':{
        const u=(await signInWithEmailAndPassword(auth,email,password)).user;
        if(!u.emailVerified){await signOut(auth);throw new ApiError(403,'Verify your email first, or request a new verification link.');}
        try{return await signedInData(await verified(u.uid));}catch(e){await signOut(auth);throw e;}
      }
      case 'resend-verification':{
        mailCooldown();let u;
        try{
          u=(await signInWithEmailAndPassword(auth,email,password)).user;
          if(!u.emailVerified)await sendEmailVerification(u,actionSettings);
        }catch(e){if(!['auth/invalid-credential','auth/wrong-password','auth/user-not-found','auth/user-disabled'].includes(e.code))throw e;}
        finally{if(u&&auth.currentUser?.uid===u.uid)await signOut(auth);}
        return notice;
      }
      case 'forgot-password':{
        mailCooldown();
        try{await sendPasswordResetEmail(auth,email,actionSettings);}catch(e){if(e.code!=='auth/user-not-found')throw e;}
        return notice;
      }
      case 'logout':{
        if(auth.currentUser&&auth.currentUser.uid!==payload.accountId)throw new ApiError(409,'The signed-in account changed.');
        await signOut(auth);return {};
      }
      case 'delete-account':{
        const u=await verified(payload.accountId);
        await reauthenticateWithCredential(u,EmailAuthProvider.credential(u.email,password));
        if(auth.currentUser?.uid!==u.uid)throw new ApiError(409,'The signed-in account changed.');
        await deleteDoc(ref(u.uid));
        try{await deleteUser(u);}catch{throw new ApiError(503,'Your saved collection was deleted, but account removal failed. Please retry account deletion.');}
        return {};
      }
      case 'collection':{
        if(method!=='PUT')throw new ApiError(400,'Unsupported request.');
        const u=await verified(payload.accountId),next=validate(payload),target=ref(u.uid);
        return await runTransaction(db,async tx=>{
          const before=decode(await tx.get(target));
          if(before.version!==next.version)throw new ApiError(409,'The collection changed.',before);
          if(auth.currentUser?.uid!==u.uid)throw new ApiError(409,'The signed-in account changed.');
          const version=next.version+1;
          tx.set(target,{version,savedJson:next.savedJson,customJson:next.customJson});
          return {version,saved:next.saved,custom:next.custom};
        });
      }
      default:throw new ApiError(404,'Unknown account request.');
    }
  }catch(e){throw mapError(e);}
}
