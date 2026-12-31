// Small curated San Diego-area fixture; no live ratings, reviews or business hours.
// Coordinates are approximate pins for exploration, not routing or navigation.
export const CATEGORIES = Object.freeze(["Coast", "Food & drink", "Outdoors", "Culture"]);
export const PLACES = Object.freeze([
  { id:"swamis", name:"Swami’s Beach", area:"Encinitas", category:"Coast", address:"1298 S Coast Hwy 101, Encinitas", lat:33.035, lng:-117.293, description:"Ocean views, coastal character and a historic surf break.", url:"https://www.encinitasca.gov/government/departments/parks-recreation-cultural-arts/parks-beaches-trails/beaches", art:"coast", label:"Coastal escape" },
  { id:"liberty-market", name:"Liberty Public Market", area:"Point Loma", category:"Food & drink", address:"2820 Historic Decatur Rd, San Diego", lat:32.740, lng:-117.211, description:"A historic Liberty Station food hall with a collection of local vendors.", url:"https://libertypublicmarketsd.com/", art:"market", label:"Local flavors" },
  { id:"morley-field", name:"Morley Field Disc Golf", area:"Balboa Park", category:"Outdoors", address:"3090 Pershing Dr, San Diego", lat:32.734, lng:-117.129, description:"A long-running disc golf course tucked into Balboa Park.", url:"https://www.morleyfield.com/", art:"park", label:"Get outside" },
  { id:"campfire", name:"Campfire", area:"Carlsbad", category:"Food & drink", address:"2725 State St, Carlsbad", lat:33.161, lng:-117.350, description:"California-inspired cooking centered around gathering by a fire.", url:"https://www.thisiscampfire.com/about", art:"camp", label:"Local flavors" },
  { id:"luigi", name:"Pizzeria Luigi", area:"Golden Hill", category:"Food & drink", address:"1137 25th St, San Diego", lat:32.718, lng:-117.140, description:"The original Golden Hill neighborhood pizza shop, opened in 2004.", url:"https://pizzerialuigi.com/locations", art:"market", label:"Local flavors" },
  { id:"japanese-garden", name:"Japanese Friendship Garden", area:"Balboa Park", category:"Culture", address:"2215 Pan American Rd, San Diego", lat:32.729, lng:-117.151, description:"A landscaped Japanese garden and museum celebrating cultural exchange.", url:"https://www.niwa.org/visit", art:"garden", label:"Slow down" },
  { id:"mission-bay", name:"Mission Bay Park", area:"Mission Bay", category:"Outdoors", address:"Mission Bay Park, San Diego", lat:32.784, lng:-117.219, description:"A waterside park with paths, picnic areas and open green space.", url:"https://www.sandiego.gov/park-and-recreation/parks/regional/missionbay", art:"coast", label:"Get outside" },
  { id:"torrey-gliderport", name:"Torrey Pines Gliderport", area:"La Jolla", category:"Coast", address:"2800 Torrey Pines Scenic Dr, La Jolla", lat:32.890, lng:-117.251, description:"A city-owned gliderport overlooking the Pacific coastline. Stay in designated areas.", url:"https://www.sandiego.gov/planning/programs/parkplanning/tpcitypark", art:"park", label:"Coastal escape" },
].map(Object.freeze));
export const clean = (s,max=160) => typeof s==="string" ? s.trim().slice(0,max) : "";
export function filterPlaces(places,{query="",category="All",savedOnly=false,saved=[]}={}) {
  const q=clean(query).toLowerCase();
  return places.filter(p=>(category==="All"||category===p.category)&&(!savedOnly||saved.includes(p.id))&&(!q||[p.name,p.area,p.category,p.address,p.description].join(" ").toLowerCase().includes(q)));
}
export function toggleSaved(saved,id){return saved.includes(id)?saved.filter(x=>x!==id):[...saved,id];}
export function newPlace(fields,id) {
  const name=clean(fields.name,80),area=clean(fields.area,80),address=clean(fields.address,120),description=clean(fields.description,240);
  if(!name||!area||!address||!description||!CATEGORIES.includes(fields.category))throw new Error("Complete all required fields.");
  const a=clean(fields.lat),b=clean(fields.lng);
  if((a&&!b)||(!a&&b))throw new Error("Enter both map coordinates, or leave both empty.");
  const lat=a?Number(a):null,lng=b?Number(b):null;
  if(lat!==null&&(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<32.48||lat>33.46||lng< -117.65||lng> -116.85))throw new Error("Map coordinates must be in the San Diego region.");
  return {id,name,area,category:fields.category,address,description,lat,lng,url:null,art:fields.category==="Food & drink"?"market":fields.category==="Culture"?"garden":fields.category==="Coast"?"coast":"park",label:"Your local gem",custom:true};
}
export function readLocal(storage,key,fallback) {
  try {const value=storage.getItem(key);return value?JSON.parse(value):fallback;}catch{return fallback;}
}
export function writeLocal(storage,key,value) {
  try{storage.setItem(key,JSON.stringify(value));return true;}catch{return false;}
}
export function normalizeLocal(raw) {
  if(!Array.isArray(raw))return [];
  const ids=new Set(PLACES.map(p=>p.id));return raw.slice(0,50).flatMap(p=>{
    if(!p||typeof p.id!=="string"||!/^local-[a-z0-9-]{1,80}$/i.test(p.id)||ids.has(p.id))return [];
    try{const entry=newPlace({...p,lat:p.lat==null?"":String(p.lat),lng:p.lng==null?"":String(p.lng)},p.id);ids.add(p.id);return [entry];}catch{return [];}
  });
}
