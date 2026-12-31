import argparse,json,collections
from pathlib import Path
parser=argparse.ArgumentParser(description="Build offline Hidden Gems national data from converted GeoJSON sources.")
parser.add_argument("--centroids",required=True,type=Path,help="NPS boundary centroids, converted to WGS84 GeoJSON")
parser.add_argument("--states",required=True,type=Path,help="Simplified us-atlas state polygons, as WGS84 GeoJSON")
parser.add_argument("--version",default="2026-10-09",help="NPS dataset release date")
args=parser.parse_args()
output=Path(__file__).resolve().parents[1]/"assets"/"js"

# National boundaries and centroid data are from the sources documented in README.
groups={
"Northeast":"CT ME MA NH RI VT NJ NY PA",
"Midwest":"IL IN MI OH WI IA KS MN MO NE ND SD",
"South":"DE FL GA MD NC SC VA DC WV AL KY MS TN AR LA OK TX",
"West":"AZ CO ID MT NV NM UT WY AK CA HI OR WA"}
names="AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming"
states={part[:2]:part[3:] for part in names.split("|")}
region={ab:rg for rg,s in groups.items() for ab in s.split()}
byname={n:k for k,n in states.items()}
g=json.loads(args.states.read_text())
def rnd(val):
 if isinstance(val,list):return [rnd(x) for x in val]
 return round(val,3)
geo=[]
for f in g['features']:
 name=f['properties']['name']
 if name not in byname:continue
 k=byname[name];f['properties']={'state':k,'name':name,'region':region[k]};f['geometry']['coordinates']=rnd(f['geometry']['coordinates']);geo.append(f)
assert len(geo)==51,len(geo)
# Source geometry uses WGS84. State names are US Census classifications.
(output/'us-geography.mjs').write_text('// US Census cartographic boundaries via us-atlas (simplified, not for navigation)\nexport const stateShapes = '+json.dumps({'type':'FeatureCollection','features':geo},separators=(',',':'))+';\n')
state_info=[{'code':k,'name':v,'region':region[k]} for k,v in sorted(states.items(),key=lambda t:t[1])]
points=json.loads(args.centroids.read_text())['features']
items=[]
for f in points:
 p=f['properties'];st=p['STATE']
 if st not in states:continue
 n=p['UNIT_NAME'];code=p['UNIT_CODE'].lower(); typ=p['UNIT_TYPE'] or 'National Park Service site'
 lon,lat=f['geometry']['coordinates']
 # Classification is deliberately broad and based on the official designation, not reviews.
 if 'Seashore' in typ or 'Lakeshore' in typ:cat='Coast';art='coast'
 elif any(s in typ for s in ('Historic','Battlefield','Military','Memorial')):cat='Culture';art='garden'
 elif 'Monument' in typ or 'Other Designation' in typ:cat='Landmarks';art='park'
 else:cat='Outdoors';art='park'
 items.append({'id':'nps-'+code+'-'+str(p['AreaID']),'name':n,'area':states[st],'state':st,'category':cat,'address':states[st]+' · NPS boundary centroid','lat':round(lat,5),'lng':round(lon,5),'description':'National Park Service listing: '+typ+'. Check the official site for entrances, access and current visitor information.','url':'https://www.nps.gov/'+code+'/','art':art,'label':'NPS destination','source':'NPS','designation':typ})
assert {p['state'] for p in items}==set(states),{p['state'] for p in items}
assert len({p['id'] for p in items})==len(items)
# Prioritize a few geographically varied units for the initial national collection.
featured=['acad','arch','dena','hale','mora','ever','cuva','grsm','grca','yose']
def score(p):
 code=p['id'].split('-')[1]
 return (featured.index(code) if code in featured else 99,p['name'])
items=sorted(items,key=score)
print('National destinations',len(items),'states incl DC',len(set(x['state'] for x in items)),'categories',collections.Counter(x['category'] for x in items))
(output/'national-places.mjs').write_text('// Derived from NPS Administrative Boundaries Centroids, '+args.version+'; US states + DC. See README.\nexport const STATES = Object.freeze('+json.dumps(state_info,separators=(',',':'),ensure_ascii=False)+');\nexport const NATIONAL_PLACES = Object.freeze('+json.dumps(items,separators=(',',':'),ensure_ascii=False)+'.map(Object.freeze));\n')
