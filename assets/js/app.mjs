import {PLACES,CATEGORIES,STATES,REGIONS,stateName,stateRegion,filterPlaces,toggleSaved,newPlace,readLocal,writeLocal,normalizeLocal} from "./places.mjs";
import {stateShapes} from "./us-geography.mjs";
import {accountEnabled,accountRequest} from "./account.mjs";
const byId=id=>document.getElementById(id);
function create(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
let storage;
try{storage=window.localStorage;}catch{storage=null;}
const SAVE_KEY="hg-v2-favorites",CUSTOM_KEY="hg-v2-local-places";
let custom=normalizeLocal(readLocal(storage,CUSTOM_KEY,[]));
let savedRaw=readLocal(storage,SAVE_KEY,[]);
let saved=Array.isArray(savedRaw)?[...new Set(savedRaw.filter(x=>typeof x==="string"))]:[];
let account=null,collectionVersion=0,accountBusy=accountEnabled,savingCollection=false;
let selected=PLACES[0].id,category="All",state="All",region="All",savedOnly=false,visible=[],pageLimit=24;
const all=()=>[...PLACES,...custom];
const get=id=>all().find(p=>p.id===id);
saved=saved.filter(id=>!!get(id));
let guestCollection={saved:[...saved],custom:[...custom]};
const assets=Object.freeze({coast:"coast",park:"park",market:"market",garden:"garden",camp:"camp"});
let map=null,streetLayer=null,streetActive=false,markers=new Map(),mapReady=false,stateLayer=null,grouped=false;
const stateLayers=new Map();
function setMapStatus(message){byId("map-status").textContent=message;}
function statusText(){
  return (grouped?"State counts — choose a cluster, boundary or state filter to see individual pins. ":"Individual pins are approximate; use official sites for access. ")+(streetActive?"Street tiles: OpenStreetMap.":"Alaska and Hawaii are available through the state filter.");
}
function updateMapLabel(){
  byId("map-title").textContent=state!=="All"?stateName(state):region!=="All"?region+" region":"United States";
  byId("map-mode").textContent=(streetActive?"Street map":"U.S. overview")+" · "+(grouped?"state counts":"approximate pins");
  setMapStatus(statusText());
}
function stateStyle(f){const code=f.properties.state,active=(state==="All"||code===state)&&(region==="All"||f.properties.region===region);return {color:"#abbfa8",weight:1.1,fillColor:state===code?"#b0c9a4":active?"#e6e5cc":"#e9ece6",fillOpacity:active?.90:.50,opacity:.85};}
function chooseState(ab){state=ab;region=stateRegion(ab);updateGeoOptions();render(true);byId("explore").scrollIntoView({behavior:"auto",block:"start"});}
function initializeMap(){
  if(!window.L){byId("map").hidden=true;byId("map-fallback").classList.add("visible");byId("street").disabled=true;byId("reset-map").disabled=true;return;}
  try{
    map=L.map("map",{minZoom:2,maxZoom:17,zoomSnap:0.25,zoomDelta:0.5,zoomControl:true,scrollWheelZoom:false,attributionControl:true}).setView([39,-97],4);
    map.createPane("states");map.getPane("states").style.zIndex=190;
    stateLayer=L.geoJSON(stateShapes,{pane:"states",style:stateStyle,onEachFeature:(feature,layer)=>{
      stateLayers.set(feature.properties.state,layer); layer.on("click",()=>chooseState(feature.properties.state));layer.bindTooltip(document.createTextNode(feature.properties.name),{sticky:true});
    }}).addTo(map);
    mapReady=true;
  }catch {byId("map").hidden=true;byId("map-fallback").classList.add("visible");byId("street").disabled=true;byId("reset-map").disabled=true;}
}
function pinIcon(selected,index){
  return L.divIcon({className:"map-pin"+(selected?" selected":""),html:String(index+1),iconSize:selected?[34,34]:[28,28],iconAnchor:selected?[17,17]:[14,14]});
}
function stateIcon(count,active){
  return L.divIcon({className:"state-count"+(active?" selected":""),html:String(count),iconSize:[30,30],iconAnchor:[15,15]});
}
function fitMap(){
  if(!mapReady)return;
  let list=visible.filter(p=>p.lat!=null);
  // Continental overview avoids an enormous Pacific extent; Alaska/Hawaii remain selectable.
  if(state==="All"&&list.some(p=>p.state!=="AK"&&p.state!=="HI"))list=list.filter(p=>p.state!=="AK"&&p.state!=="HI");
  const points=list.map(p=>[p.lat,p.lng]);
  if(points.length>1)map.fitBounds(points,{padding:[28,28],maxZoom:12,animate:false});
  else if(points.length===1)map.setView(points[0],streetActive?13:6.5,{animate:false});
  else map.setView([39,-97],4,{animate:false});
}
function drawMarkers(shouldFit=false){
  if(!mapReady)return;
  for(const marker of markers.values())marker.remove();
  markers.clear();
  stateLayer.setStyle(stateStyle);
  grouped=state==="All"&&visible.filter(p=>p.lat!=null).length>40;
  if(grouped){
    const groups=new Map();for(const p of visible){if(p.lat==null)continue;const g=groups.get(p.state)||[];g.push(p);groups.set(p.state,g);}
    for(const [ab,group] of groups){const bounds=stateLayers.get(ab)?.getBounds(),pos=ab==="AK"||ab==="HI"||!bounds?[group[0].lat,group[0].lng]:bounds.getCenter();
      const count=group.length, marker=L.marker(pos,{icon:stateIcon(count,get(selected)?.state===ab),title:stateName(ab)+": "+count+" destinations",alt:stateName(ab)+": "+count+" destinations",keyboard:true}).addTo(map);
      marker.on("click",()=>chooseState(ab));marker.bindTooltip(document.createTextNode(stateName(ab)+" • "+count+" destinations"),{direction:"top"});
      marker.groupCount=count;markers.set("state:"+ab,marker);
    }
  }else{
    visible.forEach((p,i)=>{if(p.lat==null)return;
      const marker=L.marker([p.lat,p.lng],{icon:pinIcon(p.id===selected,i),title:p.name,alt:p.name,keyboard:true}).addTo(map);
      marker.on("click",()=>selectPlace(p.id,true,false));marker.bindTooltip(document.createTextNode(p.name),{direction:"top"});markers.set(p.id,marker);
    });
  }
  updateMapLabel();if(shouldFit)fitMap();
}
function updatePins(){
  if(!mapReady)return;
  if(grouped){for(const [key,marker] of markers){marker.setIcon(stateIcon(marker.groupCount,get(selected)?.state===key.slice(6)));}return;}
  visible.forEach((p,i)=>{const marker=markers.get(p.id);if(marker){marker.setIcon(pinIcon(p.id===selected,i));marker.setZIndexOffset(p.id===selected?500:0)}});
}
function setStreet(enable){
  if(!mapReady)return;
  if(streetLayer){streetLayer.remove();streetLayer=null;}
  streetActive=enable;
  byId("street").setAttribute("aria-pressed",String(enable));
  byId("street").textContent=enable?"U.S. overview":"Street map";
  updateMapLabel();
  if(!enable){fitMap();return;}
  streetLayer=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',maxZoom:19,keepBuffer:1});
  streetLayer.once("tileerror",()=>{setStreet(false);setMapStatus("Street map is unavailable. The local U.S. overview and place list are still usable.");});
  streetLayer.addTo(map);fitMap();
}
function updateGeoOptions(){
  byId("region").replaceChildren(new Option("All regions","All"),...REGIONS.map(x=>new Option(x,x)));byId("region").value=region;
  const opts=STATES.filter(s=>region==="All"||s.region===region);
  if(!opts.some(s=>s.code===state))state="All";
  byId("state").replaceChildren(new Option("All states","All"),...opts.map(s=>new Option(s.name,s.code)));byId("state").value=state;
}
function updateChips(){
  byId("chips").replaceChildren(...["All",...CATEGORIES].map(c=>{const b=create("button","chip",c==="All"?"All gems":c);b.type="button";b.setAttribute("aria-pressed",String(c===category));b.addEventListener("click",()=>{category=c;render();byId("chips").querySelector('[aria-pressed="true"]')?.focus();});return b;}));
}
function updateNav(){
  byId("saved-count").textContent=saved.length;
  byId("saved-nav").classList.toggle("current",savedOnly);byId("explore-nav").classList.toggle("current",!savedOnly);
  byId("saved-nav").setAttribute("aria-pressed",String(savedOnly));byId("explore-nav").setAttribute("aria-pressed",String(!savedOnly));
  byId("view-title").replaceChildren(document.createTextNode(savedOnly?"Your saved gems":"Explore the gems"),create("span",null,"."));
  byId("view-sub").textContent=savedOnly?(account?"Your private account collection.":"Your guest collection, saved only in this browser."):"National Park Service destinations across all 50 states and D.C., plus local markets and California finds. No live ratings or availability.";
}
function card(p,i){
  const item=create("article","place"+(p.id===selected?" current":""));item.dataset.id=p.id;
  const select=create("button","place-select");select.type="button";select.setAttribute("aria-label","View "+p.name);select.setAttribute("aria-pressed",String(p.id===selected));
  const img=create("img","place-img");img.src="assets/art/"+assets[p.art]+".svg";img.alt="";img.width=91;img.height=79;
  const info=create("span","place-info");
  info.append(create("span","place-label",String(i+1).padStart(2,"0")+" · "+p.category),create("span","place-name",p.name),create("span","place-area",p.area+(p.area===stateName(p.state)?"":" · "+stateName(p.state))+(p.custom?" · Your gem":"")));
  select.append(img,info);select.addEventListener("click",()=>selectPlace(p.id,true,true));
  const liked=saved.includes(p.id),fav=create("button","favorite",liked?"♥":"♡");fav.type="button";fav.disabled=accountBusy||savingCollection;fav.setAttribute("aria-pressed",String(liked));fav.setAttribute("aria-label",(liked?"Remove ":"Save ")+p.name+(liked?" from saved gems":""));
  fav.addEventListener("click",async()=>{const okay=await persistCollection(toggleSaved(saved,p.id),custom);if(okay)render(false,false);const buttons=[...byId("places").querySelectorAll(".place")];buttons.find(x=>x.dataset.id===p.id)?.querySelector(".favorite")?.focus();});
  item.append(select,fav);return item;
}
function renderDetails(){
  const el=byId("details");el.replaceChildren();
  const p=get(selected);
  if(!p){el.append(create("p",null,"Select a matching place to view its details."));return;}
  const left=create("div"),h=create("div","detail-heading");
  left.append(create("span","tag",p.category+(p.custom?" · Local entry":"")),create("h3",null,p.name));h.append(left);
  el.append(h,create("p",null,p.description),create("p",null,p.address));
  const actions=create("div","detail-actions");
  if(p.url){const a=create("a",null,"Official website ↗");a.href=p.url;a.target="_blank";a.rel="noopener noreferrer";actions.append(a);}
  if(p.lat!==null){const a=create("a",null,"Open full map ↗");a.href="https://www.openstreetmap.org/?mlat="+encodeURIComponent(p.lat)+"&mlon="+encodeURIComponent(p.lng)+"#map=15/"+p.lat+"/"+p.lng;a.target="_blank";a.rel="noopener noreferrer";actions.append(a);}
  else actions.append(create("span","fine","No map coordinates added."));
  if(p.custom){const del=create("button","text-button custom-remove","Delete personal gem");del.type="button";del.disabled=accountBusy||savingCollection;del.addEventListener("click",async()=>{if(!confirm("Remove this gem from your personal collection?"))return;if(await persistCollection(saved.filter(x=>x!==p.id),custom.filter(x=>x.id!==p.id)))render(true);});actions.append(del);}
  el.append(actions);
}
function selectPlace(id,pan,scroll){
  if(!visible.some(p=>p.id===id))return;
  selected=id;
  if(visible.findIndex(p=>p.id===id)>=pageLimit){pageLimit=visible.findIndex(p=>p.id===id)+1;renderList();}
  for(const item of byId("places").querySelectorAll(".place")){item.classList.toggle("current",item.dataset.id===id);item.querySelector(".place-select").setAttribute("aria-pressed",String(item.dataset.id===id));}
  renderDetails();updatePins();
  const p=get(id);
  if(pan&&mapReady&&p.lat!==null){if(grouped){map.panTo([p.lat,p.lng],{animate:false});}else map.panTo([p.lat,p.lng],{animate:false});}
  if(scroll&&window.matchMedia("(max-width:680px)").matches)byId("details").scrollIntoView({behavior:"auto",block:"nearest"});
}
function renderList(){
  const rows=visible.slice(0,pageLimit).map(card);
  byId("places").replaceChildren(...(rows.length?rows:[create("div","empty",savedOnly?"No saved places match. Try clearing your filters or save a gem from Explore.":"No places match your search. Try a different state, category or search term.")]));
  byId("more").hidden=visible.length<=pageLimit;byId("more").textContent="Show more places ("+Math.max(0,visible.length-pageLimit)+" remaining)";
}
function render(shouldFit=true,resetLimit=true){
  if(resetLimit)pageLimit=24;
  visible=filterPlaces(all(),{query:byId("search").value,category,state,region,savedOnly,saved});
  if(!visible.some(p=>p.id===selected))selected=visible[0]?.id??null;
  updateNav();updateChips();
  byId("count").textContent=visible.length+" "+(visible.length===1?"gem":"gems")+" found";
  byId("surprise").disabled=visible.length===0;
  renderList();drawMarkers(shouldFit);renderDetails();
}
function changeView(only){savedOnly=only;category="All";state="All";region="All";updateGeoOptions();byId("search").value="";render(true);byId("explore").scrollIntoView({behavior:"auto"});}
byId("region").addEventListener("change",()=>{region=byId("region").value;state="All";updateGeoOptions();render(true)});
byId("state").addEventListener("change",()=>{state=byId("state").value;render(true)});
byId("more").addEventListener("click",()=>{pageLimit+=24;renderList()});
byId("search").addEventListener("input",()=>render(true));
byId("clear").addEventListener("click",()=>{category="All";region="All";state="All";updateGeoOptions();byId("search").value="";render(true);byId("search").focus()});
byId("explore-nav").addEventListener("click",()=>changeView(false));byId("saved-nav").addEventListener("click",()=>changeView(true));
byId("surprise").addEventListener("click",()=>{const alternatives=visible.filter(p=>p.id!==selected);const list=alternatives.length?alternatives:visible;if(list.length){const p=list[Math.floor(Math.random()*list.length)];selectPlace(p.id,true,true);[...byId("places").children].find(n=>n.dataset.id===p.id)?.scrollIntoView({block:"nearest",behavior:"auto"});}});
byId("street").addEventListener("click",()=>setStreet(!streetActive));byId("reset-map").addEventListener("click",fitMap);
const dialog=byId("add-dialog"),form=byId("add-form");
byId("form-category").replaceChildren(...CATEGORIES.map(x=>new Option(x,x)));
byId("form-state").replaceChildren(new Option("Choose a state",""),...STATES.map(x=>new Option(x.name,x.code)));
function openForm(){byId("form-error").textContent="";if(state!=="All")byId("form-state").value=state;dialog.showModal();}
byId("add-nav").addEventListener("click",openForm);byId("add-bottom").addEventListener("click",openForm);
byId("close-dialog").addEventListener("click",()=>dialog.close());byId("cancel-dialog").addEventListener("click",()=>dialog.close());
form.addEventListener("submit",async e=>{
  e.preventDefault();
  try{
    if(custom.length>=50)throw new Error("You can save up to 50 local gems. Remove an older entry first.");
    const id="local-"+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+"-"+Math.random().toString(36).slice(2));
    const item=newPlace(Object.fromEntries(new FormData(form)),id);
    const ok=await persistCollection(toggleSaved(saved,id),[...custom,item]);
    if(!ok){byId("form-error").textContent="Could not save your gem. Review the message above the collection and try again.";return;}
    form.reset();dialog.close();category="All";savedOnly=false;state=item.state;region=stateRegion(state);updateGeoOptions();byId("search").value="";selected=id;render();selectPlace(id,true,true);
  }catch(error){byId("form-error").textContent=error.message;}
});
updateGeoOptions();initializeMap();render();
if(location.hash==="#add")openForm();

// Account state is scoped to the current server session. Guest data is kept
// separate and is never copied into an account without an explicit import.
const signInDialog=byId("sign-in-dialog"),signInButton=byId("sign-in"),authForm=byId("auth-form");
let authMode='login';
function collectionStatus(message,error=false){const el=byId("collection-status");el.textContent=message;el.dataset.error=String(error);}
function setMutationsDisabled(){
  const disabled=accountBusy||savingCollection;
  for(const id of ["add-nav","add-bottom","sign-in"])byId(id).disabled=disabled;
  for(const el of document.querySelectorAll(".favorite,.custom-remove,#add-form button[type=submit]"))el.disabled=disabled;
}
function assignCollection(c){custom=normalizeLocal(c?.custom||[]);saved=Array.isArray(c?.saved)?[...new Set(c.saved.filter(id=>!!get(id)))]:[];collectionVersion=c?.version??0;}
function useGuest(){account=null;assignCollection(guestCollection);byId("sign-in-label").textContent="Sign in";updateAuthDialog();render(true);}
function useAccount(data){
  if(!data?.user||!data?.collection)throw new Error("Invalid account response.");
  account=data.user;assignCollection(data.collection);byId("sign-in-label").textContent="Account";
  updateAuthDialog();render(true);
}
async function persistCollection(nextSaved,nextCustom){
  if(accountBusy||savingCollection)return false;
  if(!account){
    saved=[...nextSaved];custom=[...nextCustom];guestCollection={saved:[...saved],custom:[...custom]};
    const savedOk=writeLocal(storage,SAVE_KEY,saved),customOk=writeLocal(storage,CUSTOM_KEY,custom);const ok=savedOk&&customOk;
    collectionStatus(ok?"Saved to this browser.":"Browser storage is unavailable; your guest collection lasts for this session.",!ok);return true;
  }
  savingCollection=true;setMutationsDisabled();collectionStatus("Saving your collection…");
  try{
    const value=await accountRequest("collection","PUT",{accountId:account.id,version:collectionVersion,saved:nextSaved,custom:nextCustom});
    assignCollection(value);collectionStatus("Saved to your account.");return true;
  }catch(error){
    if(error.status===409&&error.collection){assignCollection(error.collection);render(true);collectionStatus("Your collection changed in another tab. Latest account data loaded; try the change again.",true);}
    else if(error.status===401){useGuest();collectionStatus("Your session expired. Sign in and try again; your guest collection is separate.",true);}
    else if(error.status===409){useGuest();collectionStatus("Your signed-in account changed in another tab. Reload before making account changes.",true);}
    else collectionStatus("Could not save to your account. No change was made; please try again.",true);
    return false;
  }finally{savingCollection=false;setMutationsDisabled();}
}
function updateAuthDialog(){
  const active=accountEnabled&&!account,signup=authMode==="signup",login=authMode==="login",forgot=authMode==="forgot",resend=authMode==="resend",needsPassword=signup||login||resend;
  byId("auth-guest-message").hidden=accountEnabled||!!account;
  authForm.hidden=!active;
  byId("account-panel").hidden=!account;
  byId("continue-guest").hidden=!!account;
  byId("signin-title").textContent=account?"Your Hidden Gems account":!active?"Welcome to Hidden Gems":signup?"Create your account":forgot?"Reset your password":resend?"Verify your email":"Welcome to Hidden Gems";
  byId("auth-name-label").hidden=!signup||!active;
  byId("auth-name").disabled=!active||!signup||accountBusy;
  byId("auth-name").required=signup&&active;
  byId("auth-email").disabled=!active||accountBusy;
  byId("auth-password-label").hidden=!needsPassword||!active;
  byId("auth-password").disabled=!active||!needsPassword||accountBusy;
  byId("auth-password").required=needsPassword&&active;
  byId("auth-password").autocomplete=signup?"new-password":"current-password";
  byId("auth-password").placeholder=signup?"At least 12 characters":"Your password";
  byId("auth-password").minLength=signup?12:1;
  byId("auth-submit").disabled=!active||accountBusy;
  byId("auth-submit").textContent=accountBusy?"Please wait…":signup?"Create account":forgot||resend?"Send email link":"Sign in";
  byId("auth-form-copy").textContent=signup?"Create a private account, then verify your email before signing in. Use at least 12 characters. Only follow account emails that you requested.":forgot?"Enter your email to request a password recovery link.":resend?"Enter your email and account password to request a fresh verification link.": "Sign in to access your private saved collection. Guest bookmarks remain separate.";
  byId("auth-switch").disabled=accountBusy;
  byId("auth-switch").textContent=login?"New here? Create account":"Back to sign in";
  byId("account-links").hidden=!login;
  byId("forgot-password").disabled=accountBusy;byId("resend-verification").disabled=accountBusy;
  if(account){byId("account-name").textContent=account.name;byId("account-email").textContent=account.email;}
  byId("sign-out").disabled=accountBusy;
  byId("close-sign-in").disabled=accountBusy;
  byId("continue-guest").disabled=accountBusy;
}
function changeAuthMode(next){authMode=next;byId("auth-error").textContent="";byId("auth-notice").textContent="";byId("auth-password").value="";updateAuthDialog();}
signInButton.addEventListener("click",()=>{
  authForm.reset();changeAuthMode("login");byId("account-error").textContent="";signInDialog.showModal();
});
byId("auth-switch").addEventListener("click",()=>changeAuthMode(authMode==="login"?"signup":"login"));
byId("forgot-password").addEventListener("click",()=>changeAuthMode("forgot"));
byId("resend-verification").addEventListener("click",()=>changeAuthMode("resend"));
authForm.addEventListener("submit",async e=>{
  e.preventDefault();
  if(!accountEnabled||account||accountBusy)return;
  if(!authForm.reportValidity())return;
  const values=Object.fromEntries(new FormData(authForm)),mode=authMode;
  accountBusy=true;updateAuthDialog();setMutationsDisabled();byId("auth-error").textContent="";byId("auth-notice").textContent="";
  try{
    const endpoint={signup:"signup",login:"login",forgot:"forgot-password",resend:"resend-verification"}[mode];
    const data=await accountRequest(endpoint,"POST",values);
    if(mode==="login"){
      useAccount(data);authForm.reset();signInDialog.close();
      collectionStatus("Signed in. Changes are saved to your private account.");
    }else{
      // Signup and recovery are completed through email, never an automatic session.
      authMode="login";byId("auth-notice").textContent=data.message;
    }
  }catch(err){byId("auth-error").textContent=err.message||"Unable to complete this request. Please try again.";}
  finally{byId("auth-password").value="";accountBusy=false;updateAuthDialog();setMutationsDisabled();}
});
byId("sign-out").addEventListener("click",async()=>{
  if(!account||accountBusy||savingCollection)return;
  accountBusy=true;updateAuthDialog();setMutationsDisabled();byId("account-error").textContent="";
  try{await accountRequest("logout","POST",{accountId:account.id});useGuest();signInDialog.close();collectionStatus("Signed out. You're browsing as a guest.");}
  catch{byId("account-error").textContent="Sign out failed. Please try again.";}
  finally{accountBusy=false;updateAuthDialog();setMutationsDisabled();}
});
function closeAccountDialog(){if(!accountBusy)signInDialog.close();}
byId("close-sign-in").addEventListener("click",closeAccountDialog);
byId("continue-guest").addEventListener("click",closeAccountDialog);
signInDialog.addEventListener("cancel",e=>{if(accountBusy)e.preventDefault();});
signInDialog.addEventListener("close",()=>{authForm.reset();byId("auth-error").textContent="";byId("auth-notice").textContent="";signInButton.focus();});
async function restoreSession(){
  if(!accountEnabled){accountBusy=false;updateAuthDialog();setMutationsDisabled();return;}
  setMutationsDisabled();
  try{const data=await accountRequest("session");if(data.user){useAccount(data);collectionStatus("Signed in. Changes are saved to your private account.");}}
  catch{collectionStatus("Account service is unavailable. Guest mode is still available.",true);}
  finally{accountBusy=false;updateAuthDialog();setMutationsDisabled();}
}
restoreSession().then(()=>{if(location.hash==="#signin"&&!account&&!accountBusy)signInButton.click();});

byId('delete-account-form').addEventListener('submit',async e=>{
    e.preventDefault();if(!account||accountBusy||savingCollection)return;
    if(!confirm('Permanently delete your Hidden Gems account and saved collection?'))return;
    const input=byId('delete-account-password');accountBusy=true;updateAuthDialog();setMutationsDisabled();
    byId('account-error').textContent='';
    try{await accountRequest('delete-account','POST',{accountId:account.id,password:input.value});useGuest();signInDialog.close();collectionStatus('Your account and cloud collection were deleted.');}
    catch(error){byId('account-error').textContent=error.message;}
    finally{input.value='';accountBusy=false;updateAuthDialog();setMutationsDisabled();}
  });
