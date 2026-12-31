import {mkdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {randomUUID} from "node:crypto";

export function accountMessage(purpose,to,link){
  const verify=purpose==="verify";
  return {
    to,subject:verify?"Verify your Hidden Gems email":"Reset your Hidden Gems password",
    text:verify?
      "Welcome to Hidden Gems! Verify your email using the link below and the password you chose when creating your account. This link expires in 24 hours.\n\n"+link+"\n\nIf you did not request this account, ignore this email.":
      "A password reset was requested for your Hidden Gems account. Use the link below to choose a new password. It expires in 30 minutes and can be used only once.\n\n"+link+"\n\nIf you did not request this reset, ignore this message."
  };
}

export function createResendMailer({apiKey,from,fetcher=fetch}={}){
  if(typeof apiKey!=="string"||!apiKey.trim()||typeof from!=="string"||!from.trim()||/[\r\n]/.test(from))throw new Error("RESEND_API_KEY and EMAIL_FROM are required.");
  return {
    mode:"resend",
    async send(message){
      // Use the verified, configured sender only. Never log message bodies or provider errors.
      const res=await fetcher("https://api.resend.com/emails",{
        method:"POST",headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json"},
        body:JSON.stringify({from,to:[message.to],subject:message.subject,text:message.text}),
        signal:AbortSignal.timeout(15000)
      });
      if(!res.ok)throw new Error("Email provider rejected the message.");
    }
  };
}

// Development only: mail goes to a private local directory, not an inbox.
// The server's static file allowlist excludes this location.
export function createFileMailer(directory){
  return {
    mode:"file",
    async send(message){
      await mkdir(directory,{recursive:true,mode:0o700});
      await writeFile(join(directory,Date.now()+"-"+randomUUID()+".json"),JSON.stringify(message,null,2),{mode:0o600,flag:"wx"});
    }
  };
}
