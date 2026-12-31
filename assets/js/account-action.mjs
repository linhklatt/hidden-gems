import {accountEnabled,accountRequest} from "./account.mjs";
const byId=id=>document.getElementById(id);

// Tokens are kept in the URL fragment, never in query parameters. Remove the
// fragment immediately and retain the token only in this page's memory.
const match=location.hash.match(/^#(verify|reset)=([A-Za-z0-9_-]{43})$/);
let purpose=match?.[1],token=match?.[2];
if(location.hash)history.replaceState(null,"",location.pathname);
const form=byId("action-form"),password=byId("action-password"),confirm=byId("confirm-password"),submit=byId("action-submit");
const resetting=purpose==="reset";
function feedback(text,success){const el=byId("action-feedback");el.textContent=text;el.dataset.success=String(success);}
if(accountEnabled&&token){
  byId("action-title").textContent=resetting?"Choose a new password":"Verify your email";
  byId("action-copy").textContent=resetting?"Create a new password of at least 12 characters. Your old sessions will be signed out.":"Confirm the password you chose when you created your account. This prevents anyone else from activating an account in your name.";
  byId("action-password-label").firstChild.textContent=resetting?"New password":"Account password";
  password.disabled=false;password.minLength=resetting?12:1;password.autocomplete=resetting?"new-password":"current-password";
  byId("confirm-label").hidden=!resetting;confirm.disabled=!resetting;confirm.required=resetting;
  submit.disabled=false;submit.textContent=resetting?"Reset password":"Verify email";form.hidden=false;
}else{
  feedback("This link is missing or invalid, or the account server is not enabled. Return to sign in to request another link.",false);
}
form.addEventListener("submit",async e=>{
  e.preventDefault();if(!token||submit.disabled)return;
  if(resetting&&password.value!==confirm.value){feedback("The passwords do not match.",false);return;}
  submit.disabled=true;password.disabled=true;confirm.disabled=true;
  try{
    const data=await accountRequest(resetting?"reset-password":"verify-email","POST",{token,password:password.value});
    token=null;form.reset();form.hidden=true;byId("action-title").textContent=resetting?"Password updated":"Email verified";
    byId("action-copy").textContent=resetting?"Your previous sessions are revoked. Sign in with your new password.":"Your account is verified. You can now sign in.";
    feedback(data.message,true);
  }catch(error){feedback(error.message||"Could not complete this request.",false);password.disabled=false;confirm.disabled=!resetting;submit.disabled=false;}
  finally{password.value="";confirm.value="";}
});
