import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,createUserWithEmailAndPassword,sendEmailVerification,checkActionCode,applyActionCode,signInWithEmailAndPassword,sendPasswordResetEmail,verifyPasswordResetCode,confirmPasswordReset,signOut} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,doc,setDoc,getDoc} from 'firebase/firestore/lite';
const projectId='demo-hidden-gems';
const codeFor=async(email,type)=>{
  const r=await fetch('http://127.0.0.1:9099/emulator/v1/projects/'+projectId+'/oobCodes');
  assert.equal(r.ok,true);
  return (await r.json()).oobCodes.find(x=>x.email===email&&x.requestType===type)?.oobCode;
};
test('managed authentication emulator: verification, per-user data and recovery',async()=>{
  const app=initializeApp({apiKey:'demo-public-key',projectId,appId:'demo'},'auth-flow-test');
  const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
  const db=getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8080);
  const email='verification-'+Date.now()+'@example.test',pw='temporary-secret-123',newPw='different-secret-456';
  try{
    const u=(await createUserWithEmailAndPassword(auth,email,pw)).user;
    assert.equal(u.emailVerified,false);
    const r=doc(db,'collections',u.uid);
    await assert.rejects(setDoc(r,{version:1,savedJson:'[]',customJson:'[]'}),/permission/i);
    await sendEmailVerification(u);
    const verifyCode=await codeFor(email,'VERIFY_EMAIL');
    assert.ok(verifyCode);
    assert.equal((await checkActionCode(auth,verifyCode)).data.email,email);
    await applyActionCode(auth,verifyCode);
    await assert.rejects(applyActionCode(auth,verifyCode));
    await signOut(auth);
    const verified=(await signInWithEmailAndPassword(auth,email,pw)).user;
    assert.equal(verified.emailVerified,true);
    await setDoc(r,{version:1,savedJson:'["test"]',customJson:'[]'});
    await signOut(auth);
    await sendPasswordResetEmail(auth,email);
    const resetCode=await codeFor(email,'PASSWORD_RESET');
    assert.ok(resetCode);
    assert.equal(await verifyPasswordResetCode(auth,resetCode),email);
    await confirmPasswordReset(auth,resetCode,newPw);
    await assert.rejects(confirmPasswordReset(auth,resetCode,pw));
    await assert.rejects(signInWithEmailAndPassword(auth,email,pw));
    assert.equal((await signInWithEmailAndPassword(auth,email,newPw)).user.uid,u.uid);
    assert.equal((await getDoc(r)).data().savedJson,'["test"]');
    await signOut(auth);
  }finally{await deleteApp(app);}
});
