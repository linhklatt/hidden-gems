import {readFileSync,writeFileSync,mkdirSync,cpSync,rmSync} from 'node:fs';
import {build} from 'esbuild';
const emulate=process.argv.includes('--emulator');
const pages=process.argv.includes('--pages');
const guestOnly=process.argv.includes('--guest-only');
if(guestOnly&&!pages)throw new Error('Guest-only staging build is for Pages only.');
const conf=emulate?{apiKey:'demo-public-key',authDomain:'demo-hidden-gems.firebaseapp.com',projectId:'demo-hidden-gems',appId:'1:123456789:web:demo'}:JSON.parse(readFileSync('firebase.config.local.json','utf8'));
for(const key of ['apiKey','authDomain','projectId','appId'])if(typeof conf[key]!=='string'||!conf[key].trim())throw new Error('Missing Firebase web configuration: '+key);
if(!emulate&&conf.authDomain!==conf.projectId+'.firebaseapp.com')throw new Error('Use your Firebase project default auth domain.');
if(!emulate&&!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(conf.projectId))throw new Error('Replace placeholders with your real Firebase project ID.');
if(!emulate&&conf.projectId.startsWith('demo-'))throw new Error('Refusing to build production with emulator configuration.');
const dir=pages?'dist-pages':'dist-firebase';
rmSync(dir,{recursive:true,force:true});mkdirSync(dir,{recursive:true});
cpSync('assets',dir+'/assets',{recursive:true});
for(const file of ['index.html','account-action.html','meetus.html','ourstory.html','submit.html']){
  let html=readFileSync(file,'utf8').replace('name="hidden-gems-auth" content="disabled"','name="hidden-gems-auth" content="enabled"');
  html=html.replace("connect-src 'self'","connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com"+(emulate?' http://127.0.0.1:9099 http://127.0.0.1:8080':''));
  if(file==='index.html'){
    html=html.replace('strict-origin-when-cross-origin','no-referrer');
    html=html.replace('<meta name="theme-color"','<meta name="robots" content="noindex,nofollow"><meta name="theme-color"');
    html=html.replace('<p id="form-error" role="alert">','<p class="fine">Do not add sensitive personal information to this portfolio test.</p><p id="form-error" role="alert">');
    html=html.replace('Your saved destinations and personal gems belong to this account.','Your saved destinations and personal gems belong to this account. This portfolio test stores your email, display name, and private collection with Firebase. Do not add sensitive information. You can delete your account and collection below.');
    html=html.replace('<button type="button" id="sign-out" class="secondary">Sign out</button>','<button type="button" id="sign-out" class="secondary">Sign out</button><details id="delete-account-details"><summary>Delete account and data</summary><form id="delete-account-form" class="account-form" method="post"><p class="fine">Permanently delete your account and saved collection. Guest data is not affected.</p><label>Confirm your password<input id="delete-account-password" type="password" autocomplete="current-password" required maxlength="128"></label><button type="submit" class="secondary">Delete account permanently</button></form></details>');
    html=html.replace('View source on GitHub ↗</a>','View source on GitHub ↗</a><p class="fine">Public portfolio test · No analytics. Account and collection data are managed by Firebase; browse without signing in or remove your account from the Account menu.</p>');
    if(guestOnly){
      html=html.replace('name="hidden-gems-auth" content="enabled"','name="hidden-gems-auth" content="disabled"');
      html=html.replace('Account sign-in requires the Hidden Gems server.','Account testing is being prepared.');
    }
  }
  writeFileSync(dir+'/'+file,html);
}
const publicConfig=Object.fromEntries(['apiKey','authDomain','projectId','appId'].map(key=>[key,conf[key]]));
const configSource='export default '+JSON.stringify({firebase:publicConfig,emulator:emulate});
const configPlugin={name:'firebase-config',setup(b){
  b.onResolve({filter:/config\.generated\.mjs$/},()=>({path:'config',namespace:'config'}));
  b.onLoad({filter:/.*/,namespace:'config'},()=>({contents:configSource,loader:'js'}));
}};
await build({entryPoints:{account:'firebase/account.mjs','account-action':'firebase/account-action.mjs'},bundle:true,minify:true,format:'esm',platform:'browser',outdir:dir+'/assets/js',outExtension:{'.js':'.mjs'},plugins:[configPlugin],legalComments:'linked'});
// Preserve the original Node app. Only the generated hosting UI needs a
// password for requesting another verification email.
const ui=dir+'/assets/js/app.mjs';
writeFileSync(ui,readFileSync(ui,'utf8').replace('needsPassword=signup||login;','needsPassword=signup||login||resend;').replace('Request a fresh verification link.','Enter your email and account password to request a fresh verification link.').replace('Create a private account, then verify your email before signing in. Use at least 12 characters for your password.','Create a private account, then verify your email before signing in. Use at least 12 characters. Only follow account emails that you requested.'));
if(guestOnly){
  // Action handler remains available, but the landing page cannot collect credentials.
  cpSync('assets/js/account.mjs',dir+'/assets/js/account.mjs');
}
if(!guestOnly){
  const deleteListener=`byId('delete-account-form').addEventListener('submit',async e=>{
    e.preventDefault();if(!account||accountBusy||savingCollection)return;
    if(!confirm('Permanently delete your Hidden Gems account and saved collection?'))return;
    const input=byId('delete-account-password');accountBusy=true;updateAuthDialog();setMutationsDisabled();
    byId('account-error').textContent='';
    try{await accountRequest('delete-account','POST',{accountId:account.id,password:input.value});useGuest();signInDialog.close();collectionStatus('Your account and cloud collection were deleted.');}
    catch(error){byId('account-error').textContent=error.message;}
    finally{input.value='';accountBusy=false;updateAuthDialog();setMutationsDisabled();}
  });`;
  writeFileSync(ui,readFileSync(ui,'utf8')+'\n'+deleteListener+'\n');
}
if(pages){writeFileSync(dir+'/.nojekyll','');writeFileSync(dir+'/robots.txt','User-agent: *\nDisallow: /\n');}
console.log('Built '+(emulate?'loopback emulator':pages?'GitHub Pages':'Firebase hosting')+' artifact in '+dir);
