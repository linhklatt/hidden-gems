import {STATES,NATIONAL_PLACES} from "./national-places.mjs";
export {STATES};
export const REGIONS = Object.freeze(["Northeast","Midwest","South","West"]);
// Small curated San Diego-area fixture; no live ratings, reviews or business hours.
// Coordinates are approximate pins for exploration, not routing or navigation.
export const CATEGORIES = Object.freeze(["Coast", "Food & drink", "Outdoors", "Culture", "Landmarks"]);
const LOCAL_PLACES = Object.freeze([
  { id:"swamis", name:"Swami’s Beach", area:"Encinitas", category:"Coast", address:"1298 S Coast Hwy 101, Encinitas", lat:33.035, lng:-117.293, description:"Ocean views, coastal character and a historic surf break.", url:"https://www.encinitasca.gov/government/departments/parks-recreation-cultural-arts/parks-beaches-trails/beaches", art:"coast", label:"Coastal escape" },
  { id:"liberty-market", name:"Liberty Public Market", area:"Point Loma", category:"Food & drink", address:"2820 Historic Decatur Rd, San Diego", lat:32.740, lng:-117.211, description:"A historic Liberty Station food hall with a collection of local vendors.", url:"https://libertypublicmarketsd.com/", art:"market", label:"Local flavors" },
  { id:"morley-field", name:"Morley Field Disc Golf", area:"Balboa Park", category:"Outdoors", address:"3090 Pershing Dr, San Diego", lat:32.734, lng:-117.129, description:"A long-running disc golf course tucked into Balboa Park.", url:"https://www.morleyfield.com/", art:"park", label:"Get outside" },
  { id:"campfire", name:"Campfire", area:"Carlsbad", category:"Food & drink", address:"2725 State St, Carlsbad", lat:33.161, lng:-117.350, description:"California-inspired cooking centered around gathering by a fire.", url:"https://www.thisiscampfire.com/about", art:"camp", label:"Local flavors" },
  { id:"luigi", name:"Pizzeria Luigi", area:"Golden Hill", category:"Food & drink", address:"1137 25th St, San Diego", lat:32.718, lng:-117.140, description:"The original Golden Hill neighborhood pizza shop, opened in 2004.", url:"https://pizzerialuigi.com/locations", art:"market", label:"Local flavors" },
  { id:"japanese-garden", name:"Japanese Friendship Garden", area:"Balboa Park", category:"Culture", address:"2215 Pan American Rd, San Diego", lat:32.729, lng:-117.151, description:"A landscaped Japanese garden and museum celebrating cultural exchange.", url:"https://www.niwa.org/visit", art:"garden", label:"Slow down" },
  { id:"mission-bay", name:"Mission Bay Park", area:"Mission Bay", category:"Outdoors", address:"Mission Bay Park, San Diego", lat:32.784, lng:-117.219, description:"A waterside park with paths, picnic areas and open green space.", url:"https://www.sandiego.gov/park-and-recreation/parks/regional/missionbay", art:"coast", label:"Get outside" },
  { id:"torrey-gliderport", name:"Torrey Pines Gliderport", area:"La Jolla", category:"Coast", address:"2800 Torrey Pines Scenic Dr, La Jolla", lat:32.890, lng:-117.251, description:"A city-owned gliderport overlooking the Pacific coastline. Stay in designated areas.", url:"https://www.sandiego.gov/planning/programs/parkplanning/tpcitypark", art:"park", label:"Coastal escape" },
].map(p=>Object.freeze({...p,state:"CA",source:"Local collection"})));
const MARKETS = Object.freeze([
  {id:"pike-place",name:"Pike Place Market",area:"Seattle",state:"WA",address:"1st Ave & Pike St, Seattle",lat:47.609,lng:-122.342,description:"Historic downtown public market with farmers and local merchants.",url:"https://www.pikeplacemarket.org/about-pike-place-market/market-visitor-faq/"},
  {id:"denver-market",name:"Denver Central Market",area:"Denver",state:"CO",address:"2669 Larimer St, Denver",lat:39.759,lng:-104.985,description:"A food market with a collection of independent vendors.",url:"https://www.denvercentralmarket.com/"},
  {id:"chelsea-market",name:"Chelsea Market",area:"New York City",state:"NY",address:"75 Ninth Ave, New York",lat:40.742,lng:-74.006,description:"An indoor market between 15th and 16th streets in Manhattan.",url:"https://www.chelseamarket.com/visit"},
  {id:"boston-market",name:"Boston Public Market",area:"Boston",state:"MA",address:"100 Hanover St, Boston",lat:42.363,lng:-71.057,description:"An indoor market focused on New England food producers and artisans.",url:"https://bostonpublicmarket.org/visit/"},
  {id:"chicago-market",name:"Chicago French Market",area:"Chicago",state:"IL",address:"131 N Clinton St, Chicago",lat:41.885,lng:-87.641,description:"A European-inspired indoor marketplace in the West Loop.",url:"https://frenchmarketchicago.com/about/"},
  {id:"milwaukee-market",name:"Milwaukee Public Market",area:"Milwaukee",state:"WI",address:"400 N Water St, Milwaukee",lat:43.032,lng:-87.908,description:"Independent food merchants in Milwaukee's Historic Third Ward.",url:"https://milwaukeepublicmarket.org/about-us/about-us"},
  {id:"nola-market",name:"French Market",area:"New Orleans",state:"LA",address:"French Market District, New Orleans",lat:29.963,lng:-90.059,description:"A historic market district with food vendors and a flea market.",url:"https://www.frenchmarket.org/visitor-info/"},
  {id:"nashville-market",name:"Nashville Farmers' Market",area:"Nashville",state:"TN",address:"900 Rosa L Parks Blvd, Nashville",lat:36.170,lng:-86.789,description:"A community market near Bicentennial Capitol Mall State Park.",url:"https://www.nashvillefarmersmarket.org/hours-and-directions"},
].map(p=>Object.freeze({...p,category:"Food & drink",art:"market",label:"Local flavors",source:"Local collection"})));
export const PLACES = Object.freeze([...NATIONAL_PLACES.slice(0,3),...MARKETS.slice(0,2),...NATIONAL_PLACES.slice(3,10),...LOCAL_PLACES,...MARKETS.slice(2),...NATIONAL_PLACES.slice(10)]);
const stateInfo = Object.fromEntries(STATES.map(s=>[s.code,s]));
export const stateName = code=>stateInfo[code]?.name||code;
export const stateRegion = code=>stateInfo[code]?.region||"";
export const clean = (s,max=160) => typeof s==="string" ? s.trim().slice(0,max) : "";
export function filterPlaces(places,{query="",category="All",state="All",region="All",savedOnly=false,saved=[]}={}) {
  const q=clean(query).toLowerCase();
  return places.filter(p=>(category==="All"||category===p.category)&&(state==="All"||state===p.state)&&(region==="All"||region===stateRegion(p.state))&&(!savedOnly||saved.includes(p.id))&&(!q||[p.name,p.area,p.category,p.address,p.description,stateName(p.state),p.state,stateRegion(p.state)].join(" ").toLowerCase().includes(q)));
}
export function toggleSaved(saved,id){return saved.includes(id)?saved.filter(x=>x!==id):[...saved,id];}
export function newPlace(fields,id) {
  const name=clean(fields.name,80),area=clean(fields.area,80),address=clean(fields.address,120),description=clean(fields.description,240);
  if(!name||!area||!address||!description||!CATEGORIES.includes(fields.category)||!stateInfo[fields.state])throw new Error("Complete all required fields.");
  const a=clean(fields.lat),b=clean(fields.lng);
  if((a&&!b)||(!a&&b))throw new Error("Enter both map coordinates, or leave both empty.");
  const lat=a?Number(a):null,lng=b?Number(b):null;
  if(lat!==null&&(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<18||lat>72||!((lng>=-180&&lng<=-65)||(fields.state==="AK"&&lng>=170&&lng<=180))))throw new Error("Enter approximate coordinates within the United States.");
  return {id,name,area,state:fields.state,category:fields.category,address,description,lat,lng,url:null,art:fields.category==="Food & drink"?"market":fields.category==="Culture"?"garden":fields.category==="Coast"?"coast":"park",label:"Your local gem",custom:true};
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
    try{const entry=newPlace({...p,state:p.state||"CA",lat:p.lat==null?"":String(p.lat),lng:p.lng==null?"":String(p.lng)},p.id);ids.add(p.id);return [entry];}catch{return [];}
  });
}
