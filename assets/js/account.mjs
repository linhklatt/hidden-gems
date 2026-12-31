// Same-origin account API. The static demo has no account service and never
// enables credential fields or sends requests.
export const accountEnabled = document.querySelector('meta[name="hidden-gems-auth"]')?.content === "enabled";
export class ApiError extends Error {
  constructor(status,data){
    super(data?.error || "Account service is unavailable. Please try again.");
    this.status=status;this.collection=data?.collection;
  }
}
export async function accountRequest(path,method="GET",payload){
  if(!accountEnabled)throw new ApiError(503,{error:"Account sign-in is not available in the static preview."});
  const response=await fetch("/api/"+path,{
    method,credentials:"same-origin",cache:"no-store",
    ...(method==="GET"?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(payload||{})})
  });
  const data=await response.json().catch(()=>null);
  if(!response.ok||data===null)throw new ApiError(response.status,data);
  return data;
}
