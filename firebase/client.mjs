// This module is bundled only into the Firebase hosting artifact.
// No Admin SDK, private credentials, or local database is shipped.
import {initializeApp} from 'firebase/app';
import {initializeAuth,browserSessionPersistence,connectAuthEmulator} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator} from 'firebase/firestore/lite';
import config from './config.generated.mjs';

export const app=initializeApp(config.firebase);
export const auth=initializeAuth(app,{persistence:browserSessionPersistence});
export const db=getFirestore(app);
export const emulator=config.emulator;
if(emulator){
  if(!['localhost','127.0.0.1'].includes(location.hostname))throw new Error('Emulator builds must run on loopback.');
  connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
  connectFirestoreEmulator(db,'127.0.0.1',8080);
}
export const actionSettings={url:new URL('./index.html#signin',location.href).href,handleCodeInApp:false};
