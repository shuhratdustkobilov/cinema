import { API_BASE_URL } from "./vylaApi.ts";

export type Franchise = {key:string;name:string;results:{id:number;type?:"movie"|"tv";title:string;release_date:string;vote_average:number;externalUrl?:string;poster_path?:string;genre?:string}[]};
const memory = new Map<string,{data:Franchise;at:number}>();
const pending = new Map<string,Promise<Franchise|null>>();
const ttl = 86400000;
export function readFranchise(id:number,type:"movie"|"tv"): Franchise|null {
  const key = type+":"+id;
  const hit = memory.get(key);
  if (hit && Date.now()-hit.at<ttl) return hit.data;
  try {
    const stored = JSON.parse(localStorage.getItem("art-franchise-v2:"+key)||"null");
    if (stored?.data?.key===key && Array.isArray(stored.data.results) && Date.now()-stored.at<ttl) {
      memory.set(key,stored);
      return stored.data;
    }
  } catch {}
  return null;
}
export function loadFranchise(id:number,type:"movie"|"tv"):Promise<Franchise|null> {
  const key = type+":"+id;
  const existing = pending.get(key);
  if (existing) return existing;
  const cached = readFranchise(id,type);
  const hit = memory.get(key);
  if (cached && hit && Date.now()-hit.at<300000) return Promise.resolve(cached);
  const request = fetch(API_BASE_URL+"/api/franchise?"+new URLSearchParams({id:String(id),type}),{signal:AbortSignal.timeout(25000)})
    .then(r=>r.ok?r.json():null)
    .then(data=>{
      if (!Array.isArray(data?.results) || !data.results.length) return cached;
      if (cached && cached.results.length>data.results.length) return cached;
      const result:Franchise={key,name:data.name||"Film Collection",results:data.results};
      const entry={data:result,at:Date.now()};
      memory.set(key,entry);
      if (memory.size>150) memory.delete(memory.keys().next().value!);
      if (result.results.length>1) try {localStorage.setItem("art-franchise-v2:"+key,JSON.stringify(entry));} catch {}
      return result;
    }).catch(()=>cached).finally(()=>pending.delete(key));
  pending.set(key,request);
  return request;
}
