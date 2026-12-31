import {readFileSync,writeFileSync,mkdirSync,cpSync,rmSync} from 'node:fs';
import {build} from 'esbuild';
const emulate=process.argv.includes('--emulator');
const conf=emulate?{apiKey:'demo-public-key',authDomain:'demo-hidden-gems.firebaseapp.com',projectId:'demo-hidden-gems',appId:'1:123456789:web:demo'}:JSON.parse(readFileSync('firebase.config.local.json','utf8'));
for(const key of ['apiKey','authDomain','projectId','appId'])if(typeof conf[key]!=='string'||!conf[key].trim())throw new Error('Missing Firebase web configuration: '+key);
if(!emulate&&conf.authDomain!==conf.projectId+'.firebaseapp.com')throw new Error('Use your Firebase project default auth domain.');
if(!emulate&&!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(conf.projectId))throw new Error('Replace placeholders with your real Firebase project ID.');
if(!emulate&&conf.projectId.startsWith('demo-'))throw new Error('Refusing to build production with emulator configuration.');
const dir='dist-firebase';
rmSync(dir,{recursive:true,force:true});mkdirSync(dir,{recursive:true});
cpSync('assets',dir+'/assets',{recursive:true});
for(const file of ['index.html','account-action.html','meetus.html','ourstory.html','submit.html']){
  let html=readFileSync(file,'utf8').replace('name="hidden-gems-auth" content="disabled"','name="hidden-gems-auth" content="enabled"');
  html=html.replace("connect-src 'self'","connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com"+(emulate?' http://127.0.0.1:9099 http://127.0.0.1:8080':''));
  if(file==='index.html')html=html.replace('strict-origin-when-cross-origin','no-referrer');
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
writeFileSync(ui,readFileSync(ui,'utf8').replace('needsPassword=signup||login;','needsPassword=signup||login||resend;').replace('Request a fresh verification link.','Enter your email and account password to request a fresh verification link.'));
console.log('Built '+(emulate?'loopback emulator':'Firebase hosting')+' artifact in '+dir);
