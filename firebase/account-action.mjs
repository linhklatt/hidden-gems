import {auth} from './client.mjs';
import {checkActionCode,applyActionCode,verifyPasswordResetCode,confirmPasswordReset,signInWithEmailAndPassword,signOut} from 'firebase/auth';

const byId=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const mode=params.get('mode'),code=params.get('oobCode');
// Firebase's managed links use a query code. Strip it immediately and never
// honor untrusted continue URLs; this page sends no third-party referrers.
history.replaceState(null,'',location.pathname);
const resetting=mode==='resetPassword';
const form=byId('action-form'),password=byId('action-password'),confirm=byId('confirm-password'),submit=byId('action-submit');
let email,active=false;
function feedback(message,ok=false){const el=byId('action-feedback');el.textContent=message;el.dataset.success=String(ok);}
(async()=>{
  try{
    if(!code||!['verifyEmail','resetPassword'].includes(mode))throw Error();
    email=resetting?await verifyPasswordResetCode(auth,code):(await checkActionCode(auth,code)).data.email;
    if(!email)throw Error();
    byId('action-title').textContent=resetting?'Choose a new password':'Verify your email';
    byId('action-copy').textContent=resetting?'Choose a new password of at least 12 characters.':'Confirm the password you chose at signup. If you did not create this account, do not verify it.';
    byId('action-password-label').firstChild.textContent=resetting?'New password':'Account password';
    password.disabled=false;password.minLength=resetting?12:1;password.autocomplete=resetting?'new-password':'current-password';
    byId('confirm-label').hidden=!resetting;confirm.disabled=!resetting;confirm.required=resetting;
    submit.textContent=resetting?'Reset password':'Verify email';submit.disabled=false;form.hidden=false;active=true;
  }catch{feedback('This link is invalid or expired. Return to sign in to request a new one.');}
})();
form.addEventListener('submit',async e=>{
  e.preventDefault();if(!active||submit.disabled||!form.reportValidity())return;
  if(resetting&&password.value!==confirm.value){feedback('The passwords do not match.');return;}
  submit.disabled=true;password.disabled=true;confirm.disabled=true;
  try{
    await auth.authStateReady();
    if(resetting){if(password.value.length<12)throw Error();await confirmPasswordReset(auth,code,password.value);await signOut(auth);}
    else {
      const u=(await signInWithEmailAndPassword(auth,email,password.value)).user;
      try{await applyActionCode(auth,code);}finally{if(auth.currentUser?.uid===u.uid)await signOut(auth);}
    }
    active=false;form.reset();form.hidden=true;
    byId('action-title').textContent=resetting?'Password updated':'Email verified';
    byId('action-copy').textContent='Return to sign in to access your personal collection.';
    feedback(resetting?'Sign in with your new password.':'Your email is verified.',true);
  }catch{feedback('Could not complete this request. Check your password or request a new link.');password.disabled=false;confirm.disabled=!resetting;submit.disabled=false;}
  finally{password.value='';confirm.value='';}
});
