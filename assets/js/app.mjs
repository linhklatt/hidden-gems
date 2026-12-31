import {PLACES,CATEGORIES,filterPlaces,toggleSaved,newPlace,readLocal,writeLocal,normalizeLocal} from "./places.mjs";
const byId=id=>document.getElementById(id);
function create(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
let storage;
try{storage=window.localStorage;}catch{storage=null;}
const SAVE_KEY="hg-v2-favorites",CUSTOM_KEY="hg-v2-local-places";
let custom=normalizeLocal(readLocal(storage,CUSTOM_KEY,[]));
let savedRaw=readLocal(storage,SAVE_KEY,[]);
let saved=Array.isArray(savedRaw)?[...new Set(savedRaw.filter(x=>typeof x==="string"))]:[];
let selected=PLACES[0].id,category="All",savedOnly=false,visible=[];
const all=()=>[...PLACES,...custom];
const get=id=>all().find(p=>p.id===id);
saved=saved.filter(id=>!!get(id));
const assets=Object.freeze({coast:"coast",park:"park",market:"market",garden:"garden",camp:"camp"});
let map=null,streetLayer=null,streetActive=false,markers=new Map(),mapReady=false;
const region=[[31.95,-118.7],[33.95,-115.7]];
function setMapStatus(message){byId("map-status").textContent=message;}
function initializeMap(){
  if(!window.L){byId("map").hidden=true;byId("map-fallback").classList.add("visible");byId("street").disabled=true;byId("reset-map").disabled=true;return;}
  try{
    map=L.map("map",{minZoom:8,maxZoom:17,zoomSnap:0.25,zoomDelta:0.5,zoomControl:true,scrollWheelZoom:false,attributionControl:true}).setView([32.91,-117.20],9);
    map.createPane("sketch");map.getPane("sketch").style.zIndex=190;
    L.imageOverlay("assets/art/region.svg",region,{pane:"sketch",interactive:false,alt:"Illustrated regional overview, not a navigation map"}).addTo(map);
    mapReady=true;
  }catch {byId("map").hidden=true;byId("map-fallback").classList.add("visible");byId("street").disabled=true;byId("reset-map").disabled=true;}
}
function pinIcon(selected,index){
  return L.divIcon({className:"map-pin"+(selected?" selected":""),html:String(index+1),iconSize:selected?[34,34]:[28,28],iconAnchor:selected?[17,17]:[14,14]});
}
function fitMap(){
  if(!mapReady)return;
  const points=visible.filter(p=>p.lat!=null).map(p=>[p.lat,p.lng]);
  if(points.length>1)map.fitBounds(points,{padding:[32,32],maxZoom:12,animate:false});
  else if(points.length===1)map.setView(points[0],streetActive?13:11,{animate:false});
  else map.setView([32.91,-117.20],9,{animate:false});
}
function drawMarkers(shouldFit=false){
  if(!mapReady)return;
  for(const marker of markers.values())marker.remove();
  markers.clear();
  visible.forEach((p,i)=>{
    if(p.lat==null)return;
    const marker=L.marker([p.lat,p.lng],{icon:pinIcon(p.id===selected,i),title:p.name,alt:p.name,keyboard:true}).addTo(map);
    marker.on("click",()=>selectPlace(p.id,true,false));
    marker.bindTooltip(document.createTextNode(p.name),{direction:"top"});
    markers.set(p.id,marker);
  });
  if(shouldFit)fitMap();
}
function updatePins(){
  if(!mapReady)return;
  visible.forEach((p,i)=>{const marker=markers.get(p.id);if(marker){marker.setIcon(pinIcon(p.id===selected,i));marker.setZIndexOffset(p.id===selected?500:0)}});
}
function setStreet(enable){
  if(!mapReady)return;
  if(streetLayer){streetLayer.remove();streetLayer=null;}
  streetActive=enable;
  byId("street").setAttribute("aria-pressed",String(enable));
  byId("street").textContent=enable?"Illustrated map":"Street map";
  byId("map-mode").textContent=enable?"Street map · approximate pins":"Illustrated overview · approximate pins";
  if(!enable){setMapStatus("Illustrated geography, not for navigation. Street map is optional.");fitMap();return;}
  setMapStatus("Street tiles supplied by OpenStreetMap. Place pins are approximate.");
  streetLayer=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',maxZoom:19,keepBuffer:1});
  streetLayer.once("tileerror",()=>{setStreet(false);setMapStatus("Street map is unavailable. The illustrated overview and place list are still usable.");});
  streetLayer.addTo(map);fitMap();
}
function updateChips(){
  byId("chips").replaceChildren(...["All",...CATEGORIES].map(c=>{const b=create("button","chip",c==="All"?"All gems":c);b.type="button";b.setAttribute("aria-pressed",String(c===category));b.addEventListener("click",()=>{category=c;render();byId("chips").querySelector('[aria-pressed="true"]')?.focus();});return b;}));
}
function updateNav(){
  byId("saved-count").textContent=saved.length;
  byId("saved-nav").classList.toggle("current",savedOnly);byId("explore-nav").classList.toggle("current",!savedOnly);
  byId("saved-nav").setAttribute("aria-pressed",String(savedOnly));byId("explore-nav").setAttribute("aria-pressed",String(!savedOnly));
  byId("view-title").replaceChildren(document.createTextNode(savedOnly?"Your saved gems":"Explore the gems"),create("span",null,"."));
  byId("view-sub").textContent=savedOnly?"Your personal collection, saved only in this browser.":"A curated sample of San Diego-area places, not live ratings or availability.";
}
function card(p,i){
  const item=create("article","place"+(p.id===selected?" current":""));item.dataset.id=p.id;
  const select=create("button","place-select");select.type="button";select.setAttribute("aria-label","View "+p.name);select.setAttribute("aria-pressed",String(p.id===selected));
  const img=create("img","place-img");img.src="assets/art/"+assets[p.art]+".svg";img.alt="";img.width=91;img.height=79;
  const info=create("span","place-info");
  info.append(create("span","place-label",String(i+1).padStart(2,"0")+" · "+p.category),create("span","place-name",p.name),create("span","place-area",p.area+(p.custom?" · Your gem":"")));
  select.append(img,info);select.addEventListener("click",()=>selectPlace(p.id,true,true));
  const liked=saved.includes(p.id),fav=create("button","favorite",liked?"♥":"♡");fav.type="button";fav.setAttribute("aria-pressed",String(liked));fav.setAttribute("aria-label",(liked?"Remove ":"Save ")+p.name+(liked?" from saved gems":""));
  fav.addEventListener("click",()=>{saved=toggleSaved(saved,p.id);const okay=writeLocal(storage,SAVE_KEY,saved);render(false);if(!okay)setMapStatus("Bookmarks could not be stored on this device; they remain available for this session.");const buttons=[...byId("places").querySelectorAll(".place")];buttons.find(x=>x.dataset.id===p.id)?.querySelector(".favorite")?.focus();});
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
  if(p.custom){const del=create("button","text-button custom-remove","Delete local gem");del.type="button";del.addEventListener("click",()=>{if(!confirm("Remove this gem from your local collection?"))return;custom=custom.filter(x=>x.id!==p.id);saved=saved.filter(x=>x!==p.id);writeLocal(storage,CUSTOM_KEY,custom);writeLocal(storage,SAVE_KEY,saved);render(true);});actions.append(del);}
  el.append(actions);
}
function selectPlace(id,pan,scroll){
  if(!visible.some(p=>p.id===id))return;
  selected=id;
  for(const item of byId("places").querySelectorAll(".place")){item.classList.toggle("current",item.dataset.id===id);item.querySelector(".place-select").setAttribute("aria-pressed",String(item.dataset.id===id));}
  renderDetails();updatePins();
  const p=get(id);
  if(pan&&mapReady&&p.lat!==null)map.panTo([p.lat,p.lng],{animate:false});
  if(scroll&&window.matchMedia("(max-width:680px)").matches)byId("details").scrollIntoView({behavior:"auto",block:"nearest"});
}
function render(shouldFit=true){
  visible=filterPlaces(all(),{query:byId("search").value,category,savedOnly,saved});
  if(!visible.some(p=>p.id===selected))selected=visible[0]?.id??null;
  updateNav();updateChips();
  byId("count").textContent=visible.length+" "+(visible.length===1?"gem":"gems")+" found";
  byId("surprise").disabled=visible.length===0;
  const rows=visible.map(card);
  byId("places").replaceChildren(...(rows.length?rows:[create("div","empty",savedOnly?"No saved places match. Try clearing your filters or save a gem from Explore.":"No places match your search. Try a different category or search term.")]));
  drawMarkers(shouldFit);renderDetails();
}
function changeView(only){savedOnly=only;category="All";byId("search").value="";render(true);byId("explore").scrollIntoView({behavior:"auto"});}
byId("search").addEventListener("input",()=>render(true));
byId("clear").addEventListener("click",()=>{category="All";byId("search").value="";render(true);byId("search").focus()});
byId("explore-nav").addEventListener("click",()=>changeView(false));byId("saved-nav").addEventListener("click",()=>changeView(true));
byId("surprise").addEventListener("click",()=>{const alternatives=visible.filter(p=>p.id!==selected);const list=alternatives.length?alternatives:visible;if(list.length){const p=list[Math.floor(Math.random()*list.length)];selectPlace(p.id,true,true);[...byId("places").children].find(n=>n.dataset.id===p.id)?.scrollIntoView({block:"nearest",behavior:"auto"});}});
byId("street").addEventListener("click",()=>setStreet(!streetActive));byId("reset-map").addEventListener("click",fitMap);
const dialog=byId("add-dialog"),form=byId("add-form");
byId("form-category").replaceChildren(...CATEGORIES.map(x=>new Option(x,x)));
function openForm(){byId("form-error").textContent="";dialog.showModal();}
byId("add-nav").addEventListener("click",openForm);byId("add-bottom").addEventListener("click",openForm);
byId("close-dialog").addEventListener("click",()=>dialog.close());byId("cancel-dialog").addEventListener("click",()=>dialog.close());
form.addEventListener("submit",e=>{
  e.preventDefault();
  try{
    if(custom.length>=50)throw new Error("You can save up to 50 local gems. Remove an older entry first.");
    const id="local-"+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+"-"+Math.random().toString(36).slice(2));
    const item=newPlace(Object.fromEntries(new FormData(form)),id);
    custom=[...custom,item];saved=toggleSaved(saved,id);const ok=writeLocal(storage,CUSTOM_KEY,custom)&&writeLocal(storage,SAVE_KEY,saved);
    form.reset();dialog.close();category="All";savedOnly=false;byId("search").value="";selected=id;render();selectPlace(id,true,true);
    if(!ok)setMapStatus("Local storage is unavailable; this gem is available for this session only.");
  }catch(error){byId("form-error").textContent=error.message;}
});
initializeMap();render();
if(location.hash==="#add")openForm();
