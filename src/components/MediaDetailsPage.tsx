import { getRelatedMedia } from "../services/tmdbApi.ts";
import { loadFranchise, readFranchise, type Franchise } from "../services/franchise.ts";
import { createPortal } from "react-dom";
import { API_BASE_URL } from "../services/vylaApi.ts";
import { getMediaDetails } from "../services/tmdbApi.ts";
import { TitleLogo } from "./TitleLogo.tsx";
import { fetchTmdbBackdrops, fetchCatalogArtwork } from "../services/tmdbImages.ts";
import { useLocation, useNavigate } from "react-router-dom";
import { buildMediaPath } from "../utils/slug.ts";
import { useEffect, useState, useRef, type FC } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Check,
  LockKeyhole,
} from "lucide-react";
import { accountStorageKey, isAccountResolved } from "../services/accountAuth.ts";
import type { MediaItem } from "../types/media.ts";

const BACKDROP_FOCUS: Record<string, string> = {
  "movie:28": "50% 65%", // Apocalypse Now
};

const CUSTOM_BACKDROPS: Record<number, string> = {
  238: "https://image.tmdb.org/t/p/original/ooYC2FG1SeQVVNtWL2pcobZnWIh.jpg",
};

// Load the object model lazily; the existing hero remains usable if inference fails.
type ArtworkBox = {boundingBox:DOMRectReadOnly};
type ArtworkDetector = {detect(image:HTMLImageElement):Promise<ArtworkBox[]>};
type DetectorConstructor = new(options?:{fastMode:boolean;maxDetectedFaces:number})=>ArtworkDetector;
type ObjectModel = {detect(image:HTMLImageElement,max?:number,minScore?:number):Promise<{bbox:number[];class:string;score:number}[]>};
let objectModel:Promise<ObjectModel>|undefined;
function loadObjectModel():Promise<ObjectModel>{
  if(!objectModel) objectModel=(async()=>{
    const tfUrl="https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/+esm";
    const modelUrl="https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/+esm";
    const tf=await import(/* @vite-ignore */ tfUrl);
    await tf.ready();
    const coco=await import(/* @vite-ignore */ modelUrl);
    return coco.load({base:"lite_mobilenet_v2"}) as Promise<ObjectModel>;
  })().catch(error=>{objectModel=undefined;throw error;});
  return objectModel;
}
async function rankHeroComposition(candidates:string[],focus:string):Promise<{url?:string;review:boolean;score:number;focus?:string}>{
  const api=globalThis as unknown as {FaceDetector?:DetectorConstructor;TextDetector?:DetectorConstructor};
  try{
    const model=await loadObjectModel().catch(()=>undefined);
    const faceDetector=api.FaceDetector?new api.FaceDetector({fastMode:true,maxDetectedFaces:30}):undefined;
    const textDetector=api.TextDetector?new api.TextDetector():undefined;
    const results:{url:string;score:number;review:boolean;focus?:string;safe?:boolean}[]=[];
    for(const url of candidates){
      try{
        const image=new Image();image.crossOrigin="anonymous";image.src=url.replace("/original/","/w780/");
        await image.decode();
        const objects=await model?.detect(image,40,.45).catch(()=>[])||[];
        const faces=await faceDetector?.detect(image).catch(()=>[])||[];
        const texts=await textDetector?.detect(image).catch(()=>[])||[];
        const W=1920,H=590,boxW=W*.76;
        const scale=Math.max(boxW/image.naturalWidth,H/image.naturalHeight);
        const [fx,initialY]=focus.split(" ").map(v=>parseFloat(v)/100);
        for(const fy of [...new Set([initialY,0,.1,.2,.35,.5,.65,.8,1])]){
        const ox=W-boxW+(boxW-image.naturalWidth*scale)*fx;
        const oy=(H-image.naturalHeight*scale)*fy;
        const map=(x:number,y:number,w:number,h:number)=>({x:(ox+x*scale)/W,y:(oy+y*scale)/H,r:(ox+(x+w)*scale)/W,d:(oy+(y+h)*scale)/H});
        const subjects=objects.filter(o=>o.class==="person"||o.bbox[2]*o.bbox[3]>image.naturalWidth*image.naturalHeight*.035).map(o=>map(o.bbox[0],o.bbox[1],o.bbox[2],o.bbox[3]));
        const faceBoxes=faces.map(({boundingBox:b})=>map(b.x,b.y,b.width,b.height));
        const textBoxes=texts.map(({boundingBox:b})=>map(b.x,b.y,b.width,b.height));
        const all=[...subjects,...faceBoxes,...textBoxes];
        const fraction=(test:(b:ReturnType<typeof map>)=>boolean)=>all.length?all.filter(test).length/all.length:0;
        let score=30*fraction(b=>b.x>=.52&&b.r<=.87)+25*fraction(b=>b.x>=.52)+15*fraction(b=>b.y>=.10)+15*fraction(b=>b.r<=.87)+10*fraction(b=>b.d<=.75);
        const heads=[...faceBoxes.map(b=>({...b,y:b.y-(b.d-b.y)*.35})),...objects.filter(o=>o.class==="person").map(o=>map(o.bbox[0],o.bbox[1],o.bbox[2],o.bbox[3]*.24))];
        const safe=heads.length>0&&heads.every(b=>b.y>=Math.max(.10,76/H)&&b.d<=1&&b.x>=.52&&b.r<=.87);
        // Sample the rendered crop: quiet natural margins, not artificial black padding.
        const canvas=document.createElement("canvas");canvas.width=192;canvas.height=59;
        const ctx=canvas.getContext("2d",{willReadFrequently:true});
        if(ctx){
          ctx.drawImage(image,ox/10,oy/10,image.naturalWidth*scale/10,image.naturalHeight*scale/10);
          const pixels=ctx.getImageData(0,0,192,59).data;
          const energy=(x0:number,x1:number,y0:number,y1:number)=>{
            let sum=0,n=0,lit=0;
            for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
              const i=(y*192+x)*4,j=i+4;
              sum+=Math.abs(pixels[i]-pixels[j])+Math.abs(pixels[i+1]-pixels[j+1])+Math.abs(pixels[i+2]-pixels[j+2]);
              if(Math.max(pixels[i],pixels[i+1],pixels[i+2])>25)lit++;
              n++;
            }
            return {edge:sum/Math.max(1,n)/3,lit:lit/Math.max(1,n)};
          };
          const top=energy(50,190,0,8),left=energy(48,99,9,40),right=energy(168,190,9,40),center=energy(100,166,9,40);
          score+=Math.max(0,25-top.edge*2)+Math.max(0,15-left.edge)+Math.max(0,10-right.edge)+Math.min(10,center.edge)+10*top.lit;
          score-=heads.filter(b=>b.y<76/H).length*80;
        }
        results.push({url,score,review:true,safe,focus:`${fx*100}% ${fy*100}%`});
        }
      }catch{results.push({url,score:0,review:true});}
    }
    return results.sort((a,b)=>Number(!!b.safe)-Number(!!a.safe)||b.score-a.score)[0]||{review:true,score:0};
  }catch{return {url:candidates[0],review:true,score:0};}
}

interface MediaDetailsPageProps {
  item: MediaItem;
  onClose: () => void;
  onPlay: (item: MediaItem, season?: number, episode?: number) => void;
  isWatchlisted: boolean;
  onToggleWatchlist: (id: number, item?: MediaItem) => void;
}

function formatRuntime(minutes?: number): string | null {
  if (!minutes || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return hours && remaining
    ? `${hours}h ${remaining}m`
    : hours
      ? `${hours}h`
      : `${remaining}m`;
}

function displayDate(value?: string): string | null {
  if (!value) return null;
  const date = new Date(value + "T00:00:00");
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

function formatMoney(value?: number): string | null {
  if (!value || value <= 0) return null;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}


const uiWords: Record<string, [string,string]> = {"Movies":["Filmlar","Фильмы"],"Series":["Seriallar","Сериалы"],"Genres":["Janrlar","Жанры"],"Collections":["To‘plamlar","Коллекции"],"Search...":["Qidirish...","Поиск..."],"Sign In":["Kirish","Войти"],"Watchlist":["Tomosha ro‘yxati","Список просмотра"],"Continue Watching":["Tomoshani davom ettirish","Продолжить просмотр"],"Sign Out":["Chiqish","Выйти"],"Watch":["Tomosha qilish","Смотреть"],"Watch Now":["Hozir tomosha qilish","Смотреть сейчас"],"Trailer":["Treyler","Трейлер"],"Watched":["Ko‘rilgan","Просмотрено"],"Share":["Ulashish","Поделиться"],"Directed by":["Rejissyor","Режиссёр"],"Cast":["Aktyorlar","Актёры"],"Crew":["Ijodiy guruh","Съёмочная группа"],"Cast & Crew":["Aktyorlar va ijodiy guruh","Актёры и съёмочная группа"],"Details":["Tafsilotlar","Подробности"],"Related":["O‘xshash filmlar","Похожие фильмы"],"Language":["Til","Язык"],"Budget":["Byudjet","Бюджет"],"Revenue":["Daromad","Сборы"],"Countries":["Mamlakatlar","Страны"],"Release Date":["Chiqarilgan sana","Дата выхода"],"Production":["Studiyalar","Производство"],"Film Collection":["Filmlar to‘plami","Коллекция фильмов"],"Retry":["Qayta urinish","Повторить"],"Season":["Fasl","Сезон"],"Seasons":["Fasllar","Сезоны"],"Episode":["Qism","Серия"],"Episodes":["Qismlar","Серии"],"Now Showing":["Hozir namoyishda","Сейчас в показе"],"Loading cast…":["Aktyorlar yuklanmoqda…","Загрузка актёров…"],"Loading episodes…":["Qismlar yuklanmoqda…","Загрузка серий…"]};
function useUiLanguage() {
 const [lang,setLang] = useState<"EN"|"UZ"|"RU">(()=>{try {const v=localStorage.getItem("art-ui-language");return v==="UZ"||v==="RU"?v:"EN";}catch{return "EN";}});
 useEffect(()=>{const update=()=>{const v=localStorage.getItem("art-ui-language");setLang(v==="UZ"||v==="RU"?v:"EN");};window.addEventListener("art-language",update);return()=>window.removeEventListener("art-language",update);},[]);
 const t=(key:string)=>lang==="EN"?key:uiWords[key]?.[lang==="UZ"?0:1]||key;
 return {lang,t};
}

export const MediaDetailsPage: FC<MediaDetailsPageProps> = ({
  item,
  onPlay,
  isWatchlisted,
  onToggleWatchlist,
}) => {
  const {t}=useUiLanguage();
  const [portfolioGroup, setPortfolioGroup] = useState<{title:string;items:MediaItem[]} | null>(null);
  useEffect(() => { if (!portfolioGroup) return; const close = (e: KeyboardEvent) => { if (e.key === "Escape") setPortfolioGroup(null); }; window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close); }, [portfolioGroup]);
  const location = useLocation();
  const navigate = useNavigate();
  const franchiseType = item.type === "tv" || item.media_type === "tv" ? "tv" : "movie";
  const [franchise, setFranchise] = useState<Franchise|null>(()=>readFranchise(item.id,franchiseType));
  useEffect(() => {
    let active = true;
    setFranchise(readFranchise(item.id,franchiseType));
    void loadFranchise(item.id,franchiseType).then(data=>{if(active && data) setFranchise(data);});
    return ()=>{active=false;};
  }, [item.id,franchiseType]);
  const franchiseParts = franchise?.key === ((item.type === "tv" || item.media_type === "tv" ? "tv" : "movie") + ":" + item.id) ? [...franchise.results].sort((a,b) => (a.release_date || "9999").localeCompare(b.release_date || "9999") || a.id-b.id) : [];

  const openCredit = (x: MediaItem) => {
    setPortfolioGroup(null);
    setPersonState(null);
    navigate(buildMediaPath(x.type, x.id, x.title));
  };
  type PersonLink = {id:number;name:string;profile_path?:string};
  const personParams = new URLSearchParams(location.search);
  const personId = personParams.get("person");
  const personName = personParams.get("name") || "Actor";
  const [person, setPersonState] = useState<PersonLink | null>(() => personId && /^\d{1,12}$/.test(personId) ? {id:Number(personId),name:personName} : null);
  useEffect(() => {
    const selected = location.state?.heroPerson as PersonLink | undefined;
    setPersonState(personId && /^\d{1,12}$/.test(personId) ? (selected?.id === Number(personId) ? selected : {id:Number(personId),name:personName}) : null);
  }, [personId, personName, location.key]);
  const setPerson = (selected: PersonLink | null) => {
    const params = new URLSearchParams(location.search);
    if (selected) { params.set("person", String(selected.id)); params.set("name", selected.name); }
    else { params.delete("person"); params.delete("name"); }
    navigate({pathname:location.pathname,search:params.toString() ? "?" + params.toString() : ""}, {state:selected ? {heroPerson:selected} : null});
  };
  const [profile, setProfile] = useState<{name?:string;social?:Partial<Record<"facebook"|"twitter"|"instagram"|"tiktok",string|null>>;biography?:string;profile_path?:string;birthday?:string;deathday?:string;place_of_birth?:string;known_for_department?:string;results:MediaItem[];groups?:{title:string;items:MediaItem[]}[]} | null>(null);
  const [awards, setAwards] = useState<{id:number;wins:number;nominations:number} | null>(null);
  const [awardsError, setAwardsError] = useState(false);
  useEffect(() => {
    setAwards(null); setAwardsError(false);
    if (!person || !Number.isSafeInteger(person.id)) return;
    const controller = new AbortController();
    fetch(API_BASE_URL + "/api/person-awards?id=" + person.id, {signal:controller.signal})
      .then(r=>{if(!r.ok) throw Error("Unavailable"); return r.json();})
      .then(data=>{if(!controller.signal.aborted && data.id===person.id && data.source==="TMDB" && Number.isSafeInteger(data.wins) && Number.isSafeInteger(data.nominations)) setAwards(data); else if(!controller.signal.aborted) setAwardsError(true);})
      .catch(()=>{if(!controller.signal.aborted) setAwardsError(true);});
    return ()=>controller.abort();
  }, [person]);
  const [personError, setPersonError] = useState(false);
  const [personRetry, setPersonRetry] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const castRail = useRef<HTMLDivElement>(null);
  const [castOpen, setCastOpen] = useState(false);
  const castCloseRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { setCastOpen(false); }, [item.id, item.type]);
  useEffect(() => {
    if (!castOpen) return;
    const previous = document.body.style.overflow;
    const trigger = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    castCloseRef.current?.focus();
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") setCastOpen(false); };
    window.addEventListener("keydown", close);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", close); trigger?.focus(); };
  }, [castOpen]);
  const customBackdrop = franchiseType === "movie" ? CUSTOM_BACKDROPS[item.id] : undefined;
  const heroKey = `${item.type}:${item.media_type || ""}:${item.id}`;
  type HeroArt = {key:string; backdrop?:string; logo?:string; focus?:string; expires?:number};
  const readHeroArt = (): HeroArt | null => {
    try {
      const v = JSON.parse(localStorage.getItem("art-hero-v9:"+heroKey) || "null") as HeroArt | null;
      return v?.key === heroKey ? v : null;
    } catch { return null; }
  };
  const [preferredArt, setPreferredArt] = useState<HeroArt | null>(readHeroArt);
  useEffect(() => {
    let active = true;
    const cached = readHeroArt();
    setPreferredArt(cached);
    if (cached?.expires && cached.expires > Date.now()) return;
    const preload = async (url?: string, existing?: string) => {
      if (!url || url === existing) return url;
      const image = new Image();
      image.src = url;
      try { await image.decode(); return url; } catch { return undefined; }
    };
    const curated = (kind: "logo" | "backdrop") => {
      const type = item.media_type === "tv" || item.type === "tv" ? "tv" : "movie";
      return API_BASE_URL + "/api/curated-artwork?" + new URLSearchParams({id: String(item.id), type, kind});
    };
    let selectedFocus:string|undefined;
    void Promise.all([
      (fetchTmdbBackdrops(item).catch(()=>[] as string[]).then(async candidates => {
        const result=await rankHeroComposition([...new Set([...(customBackdrop?[customBackdrop]:[]),...candidates])],BACKDROP_FOCUS[`${franchiseType}:${item.id}`]||"50% 20%");
        selectedFocus=result.focus;
        if(active) try {
          const key="art-needs-review-v1";
          const records=JSON.parse(localStorage.getItem(key)||"{}");
          records[heroKey]={id:item.id,type:franchiseType,title:item.title,score:result.score,reason:"Object and background analysis not verified",backdrop:result.url};
          localStorage.setItem(key,JSON.stringify(records));
        }catch{/* storage unavailable */}
        return preload(result.url,cached?.backdrop||item.backdrop_path);
      })).catch(() => undefined),
      preload(curated("logo")).then(value => value || fetchCatalogArtwork(item).then(artwork => preload(artwork.logo, cached?.logo || item.logo_path))).catch(() => undefined),
    ]).then(([backdrop,logo]) => {
      if (!active || (!backdrop && !logo)) return;
      const next = {key:heroKey, backdrop:backdrop || customBackdrop || item.backdrop_path, logo:logo || cached?.logo, focus:selectedFocus, expires:Date.now()+3600000};
      setPreferredArt(next);
      try { localStorage.setItem("art-hero-v9:"+heroKey,JSON.stringify(next)); } catch { /* storage unavailable */ }
    });
    return () => { active = false; };
  }, [heroKey]);
  const heroBackdrop = (preferredArt?.key === heroKey ? preferredArt.backdrop : undefined) || customBackdrop || item.backdrop_path;
  const heroLogo = (preferredArt?.key === heroKey ? preferredArt.logo : undefined) || item.logo_path;
  const ambientPoster = item.poster_path?.startsWith("/") ? "https://image.tmdb.org/t/p/w342"+item.poster_path : item.poster_path;
  const toneKey = "art-tone-v3:"+heroBackdrop+":"+ambientPoster;
  const [artTone, setArtTone] = useState<{key:string;color:string} | null>(null);
  const readTone = (key:string) => {
    try { const color = localStorage.getItem(key); return color && /^#[0-9a-f]{6}$/i.test(color) ? color : null; } catch { return null; }
  };
  const pageTone = (artTone?.key === toneKey ? artTone.color : readTone(toneKey)) || "#202020";
  useEffect(() => {
    if (readTone(toneKey)) return;
    let active = true;
    const analyze = (url?:string):Promise<string|null> => new Promise(resolve => {
      if (!url) { resolve(null); return; }
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onerror = () => resolve(null);
      image.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width=64; canvas.height=40;
          const ctx=canvas.getContext("2d");
          if (!ctx) { resolve(null); return; }
          ctx.drawImage(image,0,0,64,40);
          const pixels=ctx.getImageData(0,0,64,40).data;
          const bins=Array.from({length:36},()=>({a:0,b:0,w:0}));
          const linear=(v:number)=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;};
          let count=0;
          for(let i=0;i<pixels.length;i+=4){
            if(pixels[i+3]<128) continue;
            const r=linear(pixels[i]),g=linear(pixels[i+1]),b=linear(pixels[i+2]);
            const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
            const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
            const n=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
            const L=.2104542553*l+.793617785*m-.0040720468*n;
            const A=1.9779984951*l-2.428592205*m+.4505937099*n;
            const B=.0259040371*l+.7827717662*m-.808675766*n;
            const C=Math.hypot(A,B);
            if(L<.16||L>.92||C<.025) continue;
            count++;
            const h=(Math.atan2(B,A)*180/Math.PI+360)%360;
            const bin=bins[Math.floor(h/10)];
            const w=Math.min(C,.16);
            bin.a+=A*w;bin.b+=B*w;bin.w+=w;
          }
          if(count<64){resolve(null);return;}
          const best=bins.sort((a,b)=>b.w-a.w)[0];
          const h=Math.atan2(best.b,best.a);
          const L=.24,C=.045,A=C*Math.cos(h),B=C*Math.sin(h);
          const l=(L+.3963377774*A+.2158037573*B)**3;
          const m=(L-.1055613458*A-.0638541728*B)**3;
          const n=(L-.0894841775*A-1.291485548*B)**3;
          const rgb=[4.0767416621*l-3.3077115913*m+.2309699292*n,-1.2684380046*l+2.6097574011*m-.3413193965*n,-.0041960863*l-.7034186147*m+1.707614701*n];
          resolve("#"+rgb.map(v=>Math.round(255*Math.max(0,Math.min(1,v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055))).toString(16).padStart(2,"0")).join(""));
        } catch { resolve(null); }
      };
      image.src=url;
    });
    void (async()=>{
      const color=await analyze(heroBackdrop)||await analyze(ambientPoster)||"#202020";
      if(active){setArtTone({key:toneKey,color});try{localStorage.setItem(toneKey,color);}catch{/* storage unavailable */}}
    })();
    return ()=>{active=false;};
  }, [heroBackdrop, ambientPoster, toneKey]);

  const posterAccentUrl = item.poster_path?.startsWith("/") ? "https://image.tmdb.org/t/p/w342"+item.poster_path : item.poster_path;
  const [posterTone, setPosterTone] = useState<{url:string;color:string} | null>(null);
  const readPosterTone = (url?: string) => {
    try { const color = localStorage.getItem("art-poster-accent-v1:"+url); return color && /^#[0-9a-f]{6}$/i.test(color) ? color : null; } catch { return null; }
  };
  const accentColor = (item.type !== "tv" && item.media_type !== "tv" && item.id === 238) ? "#d4a65e" : (posterTone?.url === posterAccentUrl ? posterTone.color : readPosterTone(posterAccentUrl)) || "#b5b5b5";
  useEffect(() => {
    const url = posterAccentUrl;
    if (!url || readPosterTone(url)) return;
    let active = true;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      if (!active) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 48; canvas.height = 32;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(image, 0, 0, 48, 32);
        const pixels = ctx.getImageData(0, 0, 48, 32).data;
        const bins = new Map<number, {r:number;g:number;b:number;weight:number}>();
        for (let i=0;i<pixels.length;i+=4) {
          const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
          const hi=Math.max(r,g,b),lo=Math.min(r,g,b);
          if (pixels[i+3]<128 || hi<30 || hi-lo<12) continue;
          const weight=Math.pow((hi-lo)/255, 1.5);
          const key=(r>>5)*64+(g>>5)*8+(b>>5);
          const bin=bins.get(key) || {r:0,g:0,b:0,weight:0};
          bin.r+=r*weight; bin.g+=g*weight; bin.b+=b*weight; bin.weight+=weight;
          bins.set(key,bin);
        }
        const best=Array.from(bins.values()).sort((a,b)=>b.weight-a.weight)[0];
        if (!best) return;
        const rgb=[best.r,best.g,best.b].map(v=>v/best.weight);
        const [r,g,b]=rgb.map(v=>v/255);
        const hi=Math.max(r,g,b), lo=Math.min(r,g,b), delta=hi-lo;
        const hue=delta===0?0:60*(hi===r?((g-b)/delta+6)%6:hi===g?(b-r)/delta+2:(r-g)/delta+4);
        const saturation=0.65, lightness=0.68;
        const chroma=(1-Math.abs(2*lightness-1))*saturation;
        const x=chroma*(1-Math.abs((hue/60)%2-1));
        const channels=hue<60?[chroma,x,0]:hue<120?[x,chroma,0]:hue<180?[0,chroma,x]:hue<240?[0,x,chroma]:hue<300?[x,0,chroma]:[chroma,0,x];
        const color="#"+channels.map(v=>Math.round((v+lightness-chroma/2)*255).toString(16).padStart(2,"0")).join("");
        if (active) { setPosterTone({url,color}); try { localStorage.setItem("art-poster-accent-v1:"+url,color); } catch { /* storage unavailable */ } }
      } catch { /* Cross-origin or unavailable artwork: keep neutral fallback. */ }
    };
    image.src=url;
    return () => { active=false; image.onload=null; };
  }, [posterAccentUrl]);

  const [extraCredits, setExtraCredits] = useState<{key:string;item:MediaItem} | null>(null);
  const [creditsLoading, setCreditsLoading] = useState(false);
  const creditsKey = `${item.type}:${item.media_type || ""}:${item.id}`;
  const loadCredits = async () => {
    setCreditsLoading(true);
    try {
      const result = await getMediaDetails(item.id, item.type, item.media_type, true);
      if (result) setExtraCredits({key:creditsKey,item:result});
    } finally { setCreditsLoading(false); }
  };
  useEffect(() => {
    if (!item.cast?.length || !item.crew?.some(p=>p.job?.trim().toLowerCase()==="director")) void loadCredits().catch(() => {});
  }, [creditsKey, item.cast?.length, item.crew?.length]);
  const castMembers = item.cast?.length ? item.cast : extraCredits?.key === creditsKey ? extraCredits.item.cast : undefined;
  const crewMembers = item.crew?.length ? item.crew : extraCredits?.key === creditsKey ? extraCredits.item.crew : undefined;

  useEffect(() => {
    if (!person) return;
    const style = document.createElement("style");
    style.textContent = "html, body { scrollbar-width: none !important; } html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; }";
    document.head.appendChild(style);
    return () => style.remove();
  }, [person]);
  useEffect(() => {
    if (!person) return;
    const controller = new AbortController();
    setProfile(null); setPersonError(false); setExpanded(false);
    window.scrollTo(0,0);
    const load = async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (controller.signal.aborted) return;
        try {
          const r = await fetch(API_BASE_URL + "/api/person?id=" + person.id + "&v=5", {signal:controller.signal, cache:"no-cache"});
          if (!r.ok) throw Error("Unavailable");
          const data = await r.json();
          if (!Array.isArray(data.results)) throw Error("Invalid response");
          if (!controller.signal.aborted) setProfile(data);
          return;
        } catch {
          if (controller.signal.aborted) return;
          if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 1200));
        }
      }
      if (!controller.signal.aborted) setPersonError(true);
    };
    void load();
    return () => controller.abort();
  }, [person, personRetry]);
  const [signedIn, setSignedIn] = useState<boolean | null>(() => isAccountResolved() ? accountStorageKey("watch") !== null : null);
  useEffect(() => {
    const refresh = () => setSignedIn(isAccountResolved() ? accountStorageKey("watch") !== null : null);
    window.addEventListener("shuhart:library-scope-changed", refresh);
    refresh();
    return () => window.removeEventListener("shuhart:library-scope-changed", refresh);
  }, []);
  const watchedKey = accountStorageKey("watched:" + (item.media_type || item.type) + ":" + item.id);
  const [watched, setWatched] = useState(false);
  useEffect(() => { setWatched(Boolean(watchedKey && localStorage.getItem(watchedKey) === "1")); }, [watchedKey, item.id]);
  const toggleWatched = () => {
    if (!watchedKey) { window.dispatchEvent(new CustomEvent("shuhart:open-sign-in")); return; }
    if (watched) localStorage.removeItem(watchedKey); else localStorage.setItem(watchedKey, "1");
    setWatched(!watched);
  };
  const isSeries = item.media_type === "tv" || item.type === "tv";
  const [seasonNumber, setSeasonNumber] = useState(1);
  const episodeRail = useRef<HTMLDivElement>(null);
  const seasonRail = useRef<HTMLDivElement>(null);
  const projectsRail = useRef<HTMLDivElement>(null);
  const [related, setRelated] = useState<{id:number;items:MediaItem[]}>({id:0,items:[]});
  useEffect(() => {
    if (isSeries) return;
    let active = true;
    void getRelatedMedia(item.id,"movie").then(items => {
      if (active) setRelated({id:item.id,items});
    }).catch(()=>{});
    return ()=>{active=false;};
  }, [item.id,isSeries]);
  useEffect(()=>{projectsRail.current?.scrollTo({left:0});},[item.id]);
  const collectionIds = new Set(franchiseParts.filter(p=>(p.type || "movie")==="movie").map(p=>p.id));
  const relatedItems = related.id===item.id ? related.items.filter((p,i,all)=>p.id!==item.id && !collectionIds.has(p.id) && !!p.poster_path && all.findIndex(x=>x.id===p.id)===i) : [];
  const seasons = (item.seasons || []).filter(s => s.season_number > 0).sort((a,b)=>a.season_number-b.season_number);
  const selectedSeason = seasons.find(s => s.season_number === seasonNumber) || seasons[0];
  type EpisodeList = NonNullable<NonNullable<MediaItem["seasons"]>[number]["episodes"]>;
  const [seasonCache, setSeasonCache] = useState<Record<string, EpisodeList>>({});
  const [seasonRetry, setSeasonRetry] = useState(0);
  const [seasonError, setSeasonError] = useState("");
  const activeSeason = selectedSeason?.season_number;
  const seasonKey = item.id + ":" + activeSeason;
  const episodes = selectedSeason?.episodes?.length ? selectedSeason.episodes : seasonCache[seasonKey] || [];
  useEffect(() => {
    if (!(item.media_type === "tv" || item.type === "tv") || activeSeason === undefined || episodes.length) return;
    const controller = new AbortController();
    setSeasonError("");
    fetch(API_BASE_URL + "/api/season?" + new URLSearchParams({id:String(item.id),season:String(activeSeason)}), {signal:controller.signal})
      .then(r => { if (!r.ok) throw Error("Season unavailable"); return r.json(); })
      .then(data => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(data?.result?.episodes) || !data.result.episodes.length) throw Error("No episodes");
        setSeasonCache(previous => ({...previous,[seasonKey]:data.result.episodes}));
      })
      .catch(() => { if (!controller.signal.aborted) setSeasonError(seasonKey); });
    return () => controller.abort();
  }, [item.id,item.type,item.media_type,activeSeason,seasonKey,episodes.length,seasonRetry]);
  useEffect(() => { setSeasonNumber(1); }, [item.id]);
  useEffect(() => { episodeRail.current?.scrollTo({left:0}); }, [seasonNumber, item.id]);
  const [kpRating, setKpRating] = useState<{rating:number;votes:number|null}|null>(null);
  const [heroRatings, setHeroRatings] = useState<{key:string;critics?:number;letterboxd?:number;metacritic?:number;rating?:number;votes?:number}>({key:""});
  const ratingsKey = (isSeries ? "tv" : "movie") + ":" + item.id;
  useEffect(() => {
    const controller = new AbortController();
    setHeroRatings({key:ratingsKey});
    setKpRating(null);
    const query = "?id=" + encodeURIComponent(String(item.id)) + "&type=" + (isSeries ? "tv" : "movie");
    fetch("/api/kinopoisk-rating"+query,{credentials:"same-origin",signal:controller.signal}).then(r=>r.ok?r.json():null).then(data=>{if(!controller.signal.aborted && typeof data?.rating==="number" && data.rating>0 && data.rating<=10) setKpRating({rating:data.rating,votes:Number.isSafeInteger(data.votes) && data.votes>=0 ? data.votes : null});}).catch(()=>{});
    for (const endpoint of ["rt-rating"]) {
      fetch("/api/" + endpoint + query,{signal:controller.signal,credentials:"same-origin"})
        .then(r=>r.ok?r.json():null).then(data=>{
          if(controller.signal.aborted || !data) return;
          if(data.source==="MDBList" && typeof data.critics==="number" && data.critics>=0 && data.critics<=100) setHeroRatings(prev=>({...prev,key:ratingsKey,critics:data.critics}));
          if(data.source==="MDBList" && typeof data.letterboxd==="number" && data.letterboxd>0 && data.letterboxd<=5) setHeroRatings(prev=>({...prev,key:ratingsKey,letterboxd:data.letterboxd}));
          if(data.source==="MDBList" && typeof data.metacritic==="number" && data.metacritic>=0 && data.metacritic<=100) setHeroRatings(prev=>({...prev,key:ratingsKey,metacritic:data.metacritic}));
          if(data.source==="MDBList" && Number.isFinite(data.rating) && (data.votes === null || Number.isFinite(data.votes))) setHeroRatings(prev=>({...prev,key:ratingsKey,rating:data.rating,votes:data.votes ?? undefined}));
        }).catch(()=>{});
    }
    return ()=>controller.abort();
  },[ratingsKey,item.id,isSeries]);
  const ratings = heroRatings.key===ratingsKey ? heroRatings : null;
  const directors = [...(item.crew || []), ...(extraCredits?.key === creditsKey ? extraCredits.item.crew || [] : [])].filter(p=>p.job?.trim().toLowerCase()==="director" && p.id && p.name).filter((p,i,all)=>all.findIndex(q=>q.id===p.id)===i).slice(0,3);
  const runtime = formatRuntime(item.runtime);
  const year = item.release_date?.slice(0, 4) || item.year;
  const budget = formatMoney(item.budget);
  const revenue = formatMoney(item.revenue);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [item.id]);

  const play = () => {
    if (isSeries) onPlay(item, 1, 1);
    else onPlay(item);
  };

  if (person) return (
    <div className="min-h-screen bg-white text-[#1d1d1f]">
      <section className="relative isolate overflow-hidden bg-[#ded5d0] px-6 pb-6 pt-16 sm:pt-14">
        <div className="absolute inset-x-0 top-0 -z-10 h-[calc(100%+120px)] scale-125 bg-cover bg-center opacity-25 blur-[80px]" style={{backgroundImage: (profile?.profile_path || person.profile_path) ? `url("${profile?.profile_path || person.profile_path}")` : undefined}}/>
        <button type="button" onClick={() => setPerson(null)} className="absolute left-5 top-4 flex items-center gap-2 text-sm"><ArrowLeft size={18}/> Back</button>
        <div className="mx-auto grid w-full max-w-[1552px] grid-cols-1 items-start justify-items-center gap-6 sm:grid-cols-[160px_minmax(0,650px)] sm:justify-items-stretch sm:gap-8">
          <div className="flex w-40 shrink-0 flex-col items-center">
          <div className="flex h-40 w-40 shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-300 text-4xl">{(profile?.profile_path || person.profile_path) ? <img src={profile?.profile_path || person.profile_path} alt={person.name} className="h-full w-full object-cover object-[center_20%]"/> : person.name[0]}</div>
          <div className="mt-4 flex min-h-[21px] items-center justify-center gap-4">
            {([
              ["facebook","Facebook","https://www.facebook.com/","M14 8h3V4h-3c-3 0-5 2-5 5v3H6v4h3v8h4v-8h3l1-4h-4V9c0-1 .4-1 1-1Z"],
              ["twitter","Twitter","https://twitter.com/","M23 4.5a9 9 0 0 1-2.6.7A4.5 4.5 0 0 0 22.4 3a9 9 0 0 1-2.9 1.1A4.5 4.5 0 0 0 12 8.2 12.8 12.8 0 0 1 2.7 3.5a4.5 4.5 0 0 0 1.4 6 4.5 4.5 0 0 1-2-.6 4.5 4.5 0 0 0 3.6 4.5 4.5 4.5 0 0 1-2 .1 4.5 4.5 0 0 0 4.2 3.1A9 9 0 0 1 1 18.5 12.7 12.7 0 0 0 20.6 7.8V7A9 9 0 0 0 23 4.5Z"],
              ["instagram","Instagram","https://www.instagram.com/","M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5Zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm5.5-3a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z"],
              ["tiktok","TikTok","https://www.tiktok.com/@","M14 2h4c0 3 2 5 5 5v4c-2 0-4-.6-5-1.6V17a7 7 0 1 1-7-7v4a3 3 0 1 0 3 3Z"]
            ] as const).map(([key,label,base,path])=>{
              const handle=profile?.social?.[key]?.trim().replace(/^@/,"");
              if(!handle || !/^[a-zA-Z0-9_.-]+$/.test(handle)) return null;
              return <a key={key} href={base+encodeURIComponent(handle)} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className="text-[#1d1d1f] transition-opacity hover:opacity-60"><svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d={path}/></svg></a>;
            })}
          </div>
          </div>
          <div className="min-w-0 w-full text-center sm:text-left"><h1 className="text-3xl font-bold leading-tight">{profile?.name || person.name}</h1>
            <p className={expanded ? "mt-2 text-sm leading-relaxed whitespace-pre-line" : "mt-2 line-clamp-4 text-sm leading-relaxed"}>{profile?.biography || (personError ? "Biography unavailable." : profile ? "No biography available." : "Loading…")}</p>
            {personError && <button type="button" onClick={() => setPersonRetry(v => v + 1)} className="mt-2 text-sm underline">{t("Retry")}</button>}
            {profile?.biography && <button onClick={() => setExpanded(!expanded)} className="text-xs font-semibold text-blue-600">{expanded ? "LESS" : "MORE"}</button>}
          </div>
        </div>
      </section>
      <div className="mx-auto max-w-[1600px] space-y-10 px-6 py-10">
        {profile && <section className="grid items-center gap-8 lg:grid-cols-[minmax(280px,380px)_minmax(0,1fr)]"><div>
          <h2 className="mb-4 text-lg font-semibold">Personal Information</h2>
          <dl className="grid grid-cols-[minmax(110px,160px)_1fr] gap-x-5 gap-y-2 text-sm">
            {[
              ["Career", profile.known_for_department === "Acting" ? "Actor" : profile.known_for_department],
              ["Date of Birth", displayDate(profile.birthday)],
              ["Place of Birth", profile.place_of_birth],
              ["Date of Death", displayDate(profile.deathday)],
              ["Age", (() => { if (!profile.birthday) return null; const b = new Date(profile.birthday+"T00:00:00"); const d = profile.deathday ? new Date(profile.deathday+"T00:00:00") : new Date(); const age = d.getFullYear()-b.getFullYear()-(d.getMonth()<b.getMonth() || (d.getMonth()===b.getMonth() && d.getDate()<b.getDate()) ? 1 : 0); return Number.isFinite(age) && age>=0 ? String(age) : null; })()],
            ].filter(([,value]) => Boolean(value)).map(([label,value]) => <div key={label} className="contents"><dt className="font-semibold">{label}</dt><dd className="text-zinc-600">{value}</dd></div>)}
          </dl>
          </div>
          <a href={`https://www.themoviedb.org/person/${person.id}`} target="_blank" rel="noopener noreferrer" className="relative flex min-h-[72px] max-w-[920px] flex-wrap items-center gap-x-6 gap-y-2 overflow-hidden rounded-xl bg-gradient-to-r from-[#092a3b] to-[#07556b] px-6 py-4 pr-16 text-white transition hover:brightness-110">
            <span className="font-serif text-3xl tracking-tight">✦AWARDS</span>
            <span className="text-sm font-medium">{awards?.id===person.id ? awards.wins+" Wins · "+awards.nominations+" Nominations" : awardsError ? "View on TMDB" : "Loading awards…"}</span>
            <span aria-hidden="true" className="text-2xl">⟶</span>
            <span aria-hidden="true" className="absolute right-6 top-1 text-4xl text-white/80">✦</span>
          </a>
        </section>}
        {(profile?.groups || (["movie","tv"] as const).map(type => ({title:type==="movie"?"Movies":"Shows",items:(profile?.results||[]).filter(x=>(x.media_type||x.type)===type)}))).filter(g=>g.items.length).map(group => (
          <section key={group.title}>
            <h2 className="mb-4 text-lg font-semibold"><button type="button" onClick={() => setPortfolioGroup(group)} className="inline-flex items-center gap-1">{group.title}<ChevronRight size={18} className="text-zinc-400"/></button></h2>
            <p className="-mt-3 mb-4 text-xs text-zinc-500">{(() => {
              const movies = group.items.filter(x => (x.media_type || x.type) === "movie").length;
              const shows = group.items.length - movies;
              return [movies ? movies + (movies === 1 ? " movie" : " movies") : "", shows ? shows + (shows === 1 ? " show" : " shows") : ""].filter(Boolean).join(" · ");
            })()}</p>
            <div className="relative group/rail">
            <div className="flex gap-4 overflow-x-auto pb-2 [&::-webkit-scrollbar]:hidden" style={{scrollbarWidth:"none"}}>
              {group.items.map(x => <button key={(x.media_type||x.type)+":"+x.id} type="button" onClick={() => openCredit(x)} className="w-[calc((100%-32px)/3)] shrink-0 overflow-hidden rounded-xl text-left sm:w-[calc((100%-64px)/5)] lg:w-[calc((100%-112px)/8)]"><img src={x.poster_path} alt={x.title} loading="lazy" className="aspect-[2/3] w-full object-cover"/><span className="sr-only">{x.title}</span></button>)}
            </div>
            </div>
          </section>
        ))}
      </div>
      {portfolioGroup && <div role="dialog" aria-modal="true" aria-label={portfolioGroup.title} onClick={(event) => { if (event.target === event.currentTarget) setPortfolioGroup(null); }} className="fixed inset-0 z-[9999] overflow-y-auto bg-[#141619]/95 text-white backdrop-blur-2xl [&::-webkit-scrollbar]:hidden" style={{scrollbarWidth:"none"}}>
        <div className="mx-auto w-[calc(100%-48px)] max-w-[1152px] py-8">
          <button type="button" aria-label="Close portfolio" onClick={() => setPortfolioGroup(null)} className="mb-6 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-2xl">×</button>
          <h2 className="mb-6 text-2xl font-semibold">{portfolioGroup.title}</h2>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
            {portfolioGroup.items.map(x => <button key={(x.media_type||x.type)+":"+x.id} type="button" onClick={() => openCredit(x)} className="overflow-hidden rounded-xl text-left"><img src={x.poster_path} alt={x.title} loading="lazy" className="aspect-[2/3] w-full object-cover"/><span className="sr-only">{x.title}</span></button>)}
          </div>
        </div>
      </div>}
    </div>
  );
  return (
    <div className="movie-detail-page w-full flex-1 text-[#e5e9ed]" style={{background: "radial-gradient(ellipse 85% 620px at 75% 0%, color-mix(in srgb, var(--film-accent) 9%, transparent), transparent), var(--ambient-bg)", transition:"background-color 350ms ease"}}>
      <style>{`body:has(.movie-detail-page), #root:has(.movie-detail-page) { background: ${pageTone}; --film-header-tone: ${pageTone}; --page-bg: ${pageTone}; --ambient-bg: var(--page-bg); --film-accent: ${accentColor}; } .movie-detail-page button:hover:not(:disabled) { color: var(--film-accent); } .movie-detail-page button[aria-pressed="true"] > span:first-child { color: var(--film-accent); border-color: var(--film-accent); } .movie-detail-page #film-collection button[aria-current="page"] { background: color-mix(in srgb, var(--film-accent) 14%, transparent); color: var(--film-accent); } .movie-detail-page #film-collection button:hover:not(:disabled) { background: color-mix(in srgb, var(--film-accent) 9%, transparent); } .movie-detail-information { color: #e5e9ed; } .movie-detail-information :is([class*="text-[#171719]"], [class*="text-[#202024]"], [class*="text-[#252529]"], [class*="text-[#1d1d1f]"]) { color: #e5e9ed; } .movie-detail-information :is([class*="text-[#66666b]"], [class*="text-[#55555b]"], [class*="text-[#44444a]"], [class*="text-[#77777d]"], [class*="text-zinc-500"]) { color: #aabbcc; } .movie-detail-information [class*="border-[#e5e5ea]"] { border-color: rgba(255,255,255,.15); }`}</style>
      {/* Cinematic title hero: only this area uses a dark image overlay. */}
      <div className="relative w-full overflow-hidden" style={{width:"100%"}}>
      <section className="relative flex items-stretch" style={{minHeight:"calc(clamp(420px, 30vw, 540px) + 56px)"}}>
        <div className="pointer-events-none absolute inset-y-0 right-0 z-0 w-full overflow-hidden lg:w-[76%]">
          {heroBackdrop && (
            <img
              src={heroBackdrop}
              alt=""
              className="block h-full w-full object-cover"
              style={{objectPosition: (preferredArt?.key === heroKey ? preferredArt.focus : undefined) || BACKDROP_FOCUS[`${franchiseType}:${item.id}`] || "50% 20%"}}
              loading="eager"
              decoding="async"
            />
          )}
        </div>


        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-[1] w-full lg:w-[70%]" style={{background:`linear-gradient(to right, ${pageTone} 0%, ${pageTone} 42%, ${pageTone}cc 58%, ${pageTone}66 78%, ${pageTone}00 100%)`}} />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-[40%]" style={{background:`linear-gradient(to top, var(--ambient-bg) 0%, transparent 100%)`}} />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-[20%]" style={{background:"linear-gradient(to bottom, rgba(0,0,0,0.45), transparent)"}} />
        <div className="relative z-10 mx-auto flex w-full max-w-[1320px] flex-col items-start gap-4 lg:flex-row lg:items-stretch lg:justify-between" style={{paddingLeft:"24px",paddingRight:"24px",paddingBottom:"28px",paddingTop:"calc(56px + 24px)"}}>
          <div className="flex w-full max-w-[390px] flex-col justify-end lg:w-[38%]">
            <div className="w-fit max-w-full">
            {String(item.id) === "597" && item.type === "movie" ? (
              <img
                src="https://upload.wikimedia.org/wikipedia/commons/e/e5/Titanic_%281997_film%29_logo.svg"
                alt={item.title}
                className="mb-3 h-auto w-[280px] max-w-full max-h-[90px] object-contain object-left"
                loading="eager"
                onError={e => { e.currentTarget.style.display = "none"; e.currentTarget.nextElementSibling?.classList.remove("hidden"); }}
              />
            ) : heroLogo ? (
              <img
                src={heroLogo}
                alt={item.title}
                className="mb-3 h-auto w-[280px] max-w-full max-h-[90px] object-contain object-left"
                loading="eager"
              />
            ) : (
              <h1 className="mb-3 w-full text-3xl font-black leading-[0.98] tracking-[-0.045em] text-white drop-shadow-2xl">
                <TitleLogo item={item} className="max-h-[90px] max-w-[min(280px,100%)]" />
              </h1>
            )}

            {String(item.id) === "597" && item.type === "movie" && <h1 className="hidden mb-5 text-5xl font-serif tracking-widest text-white">TITANIC</h1>}
            <div className="flex w-fit min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium text-white/85">
              {item.certification && <><span className="rounded-md border border-white/35 px-1.5 py-0.5">{item.certification}</span>{(year || runtime || item.genres.length > 0 || ratings?.rating != null) && <span aria-hidden="true">·</span>}</>}
              {year && <span>{year}</span>}
              {runtime && <>{year && <span aria-hidden="true">·</span>}<span>{runtime}</span></>}
              {item.genres.filter(g=>g!=="Anime").slice(0,3).length>0 && <>{(year || runtime) && <span aria-hidden="true">·</span>}<span>{item.genres.filter(g=>g!=="Anime").slice(0,3).map((g,i)=><span key={g}>{i>0?", ":""}<button type="button" onClick={()=>navigate((isSeries?"/tv":"/movies")+"?genre="+encodeURIComponent(g))} className="hover:underline focus-visible:underline">{g==="Science Fiction"?"Sci-Fi":g}</button></span>)}</span></>}
              {ratings?.rating != null && ratings.rating > 0 && ratings.rating <= 10 && <><span aria-hidden="true">·</span><span className="inline-flex items-center gap-1 whitespace-nowrap" title={`IMDb ${ratings.rating.toFixed(1)}/10`}><span className="rounded-[2px] bg-[#f5c518] px-0.5 text-[10px] font-black leading-[16px] tracking-tight text-black">IMDb</span>{ratings.rating.toFixed(1)}</span></>}
            </div>
          {(item.overview || directors.length > 0) && (
            <div className="mt-2 w-full max-w-[390px] min-w-0">
              {item.overview && <p className="text-[13px] leading-[19px] text-white/85">{item.overview}</p>}
              {directors.length > 0 && <p className="mt-2 flex flex-wrap items-baseline gap-x-1 text-left text-[13px] font-medium text-white/75"><span>{t("Directed by")}</span>{directors.map((p,i)=><button type="button" key={p.id} onClick={()=>setPerson(p)} className="whitespace-nowrap hover:text-white hover:underline">{p.name}{i<directors.length-1?",":""}</button>)}</p>}
            </div>
          )}
            </div>
            <div className="mt-3 flex w-full flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={play}
                style={{ visibility: signedIn === null ? "hidden" : "visible", backgroundColor: "#ffffff", color: "#000000", transition: "none" }}
              disabled={signedIn === null}
              className="inline-flex shrink-0 items-center justify-center gap-3 rounded-full bg-white px-6 py-2 text-[13px] font-bold text-black active:scale-[0.98]"
              >
                {signedIn ? <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden="true"><path d="M2 1l13 7-13 7z"/></svg> : <LockKeyhole className="h-4 w-4" aria-hidden="true" />}
                {signedIn ? t("Watch") : t("Watch Now")}
              </button>

              <button type="button" onClick={() => onToggleWatchlist(item.id, item)} aria-pressed={isWatchlisted} aria-label={t("Watchlist")} className="group/action relative flex shrink-0 items-center text-white/85">
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 backdrop-blur-md bg-white/[0.12] hover:bg-white/20">{isWatchlisted ? <Check className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}</span>
                <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/90 px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover/action:opacity-100 group-focus-visible/action:opacity-100">{t("Watchlist")}</span>
              </button>
              
              <button type="button" aria-pressed={watched} onClick={toggleWatched} aria-label={t("Watched")} className="group/action relative flex shrink-0 items-center text-white/85">
                <span className={"flex h-9 w-9 items-center justify-center rounded-full border border-white/10 backdrop-blur-md hover:bg-white/20 " + (watched ? "bg-white/30" : "bg-white/[0.12]")}><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="10"/><path d="m7 12 3 3 7-7"/></svg></span><span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/90 px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover/action:opacity-100 group-focus-visible/action:opacity-100">{t("Watched")}</span>
              </button>
            </div>




          </div>
        </div>
      </section>
      </div>

      {(
        <section aria-label="Cast and crew" className="group/cast relative z-10 mx-auto overflow-visible pb-2 pt-0" style={{width:"100%",maxWidth:"1320px",paddingInline:"24px",background:"transparent",color:"#e5e9ed"}}>
          <h2 className="mb-3 flex items-center">
            <button type="button" aria-label="View all cast and crew" aria-haspopup="dialog" onClick={() => setCastOpen(true)} className="inline-flex items-center gap-1 text-xl font-semibold text-left">
              {t("Cast")} <ChevronRight size={17} className="text-white/50 transition hover:text-white/90" aria-hidden="true"/>
            </button>
          </h2>
          {!(castMembers?.length || crewMembers?.length) && <div className="py-4 text-sm text-[#aabbcc]">{creditsLoading ? "Loading cast…" : <>Cast information is temporarily unavailable. <button type="button" className="underline" onClick={() => void loadCredits().catch(() => {})}>{t("Retry")}</button></>}</div>}
          {castOpen && createPortal(
            <div role="dialog" aria-modal="true" aria-label="Cast and crew" className="fixed inset-0 z-[9999] overflow-y-auto text-white backdrop-blur-2xl" style={{background:`linear-gradient(180deg, ${pageTone}e8, #171719f2)`}} onClick={e => { if (e.target === e.currentTarget) setCastOpen(false); }}>
              <div className="mx-auto w-full max-w-[1400px] px-5 pb-12 pt-6">
                <div className="mb-8 flex items-center justify-between gap-4"><h2 className="text-2xl font-semibold">{t("Cast & Crew")}</h2><button ref={castCloseRef} type="button" aria-label="Close cast and crew" onClick={() => setCastOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-2xl hover:bg-white/25">×</button></div>
                {[{title:t("Cast"),members:(castMembers || []).map(p => ({...p,role:p.character}))},{title:t("Crew"),members:(crewMembers || []).map(p => ({...p,profile_path:undefined,role:p.job}))}].filter(group => group.members.length > 0).map(group => (
                <section key={group.title} className="mb-9" aria-label={group.title}>
                <h3 className="mb-4 text-lg font-semibold">{group.title}</h3>
                <div className="grid grid-cols-3 gap-x-4 gap-y-5 sm:grid-cols-4 lg:grid-cols-8">
                  {group.members.filter((p,i,a)=>a.findIndex(q=>q.id===p.id && q.role===p.role)===i).map(p => (
                    <button key={`${p.id}:${p.role}`} type="button" onClick={() => {setCastOpen(false);setPerson(p);}} className="min-w-0 text-center transition hover:brightness-110">
                      <div className="relative mx-auto aspect-square w-full max-w-[160px] overflow-hidden rounded-full bg-white/10">{p.profile_path ? <img src={p.profile_path.startsWith("/") ? "https://image.tmdb.org/t/p/w500"+p.profile_path : p.profile_path} alt={p.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover object-[center_20%] grayscale transition-[filter] duration-300 hover:grayscale-0"/> : <svg viewBox="0 0 64 64" className="h-full w-full bg-[#303030] p-[22%] text-white/35" fill="currentColor" aria-hidden="true"><circle cx="32" cy="20" r="12"/><path d="M8 60v-7a24 24 0 0 1 48 0v7z"/></svg>}</div>
                      <span className="mt-2 block text-xs font-medium leading-tight">{p.name}</span>{p.role?.trim() && p.role.trim().toLowerCase()!==p.name.trim().toLowerCase() && <span className="block text-xs leading-tight text-white/70">{p.role}</span>}
                    </button>
                  ))}
                </div>
                </section>))}
              </div>
            </div>, document.body)}
          <div className="group/cast relative [container-type:inline-size]"><div ref={castRail} onScroll={e=>{const el=e.currentTarget;el.style.webkitMaskImage=el.style.maskImage=el.scrollLeft+el.clientWidth<el.scrollWidth-2?"linear-gradient(to right, black 94%, transparent 100%)":"none";}} className="flex gap-4 overflow-x-auto pb-0 scrollbar-none snap-x snap-mandatory" style={{WebkitMaskImage:(castMembers?.length||0)>3?"linear-gradient(to right, black 94%, transparent 100%)":"none",maskImage:(castMembers?.length||0)>3?"linear-gradient(to right, black 94%, transparent 100%)":"none"}}>
            {(castMembers || []).map(p => ({...p,role:p.character})).filter((p,i,a)=>a.findIndex(q=>q.id===p.id)===i).map(p => (
              <button type="button" key={p.id} onClick={() => setPerson(p)} className="w-[calc((100%_-_40px)/3.3)] shrink-0 snap-start self-start text-center sm:w-[calc((100%_-_72px)/5.3)] lg:w-[calc((100%_-_120px)/8.3)]">
                <div className="mx-auto flex aspect-square w-full max-w-[162px] items-center justify-center overflow-hidden rounded-full border-0 bg-white/10 text-3xl text-white/60">{p.profile_path ? <img src={p.profile_path.startsWith("/") ? "https://image.tmdb.org/t/p/w500"+p.profile_path : p.profile_path.replace(/(image\.tmdb\.org\/t\/p\/)w(?:185|342)\//, "$1w500/")} alt={p.name} loading="lazy" decoding="async" className="h-full w-full object-cover object-[center_20%] grayscale transition-[filter] duration-300 hover:grayscale-0"/> : <svg viewBox="0 0 64 64" className="h-full w-full bg-[#303030] p-[22%] text-white/35" fill="currentColor" aria-hidden="true"><circle cx="32" cy="20" r="12"/><path d="M8 60v-7a24 24 0 0 1 48 0v7z"/></svg>}</div>
                <span className="mt-2 block truncate text-[14px] font-semibold leading-[18px] text-white/95">{p.name}</span>{p.role?.trim() && p.role.trim().toLowerCase()!==p.name.trim().toLowerCase() && <span className="block truncate text-[12px] font-semibold leading-[16px] text-white/70">{p.role}</span>}
              </button>
            ))}
          </div>
        {(castMembers?.length||0)>3 && <><button type="button" aria-label="Previous cast" onClick={()=>castRail.current?.scrollBy({left:-(castRail.current?.clientWidth||0),behavior:"smooth"})} className="absolute -left-8 top-[min(81px,calc((100cqw_-_40px)/6.6))] sm:top-[min(81px,calc((100cqw_-_72px)/10.6))] lg:top-[min(81px,calc((100cqw_-_120px)/16.6))] z-10 hidden h-14 w-6 -translate-y-1/2 items-center justify-center rounded-md bg-white/10 text-white/65 opacity-0 transition-opacity hover:bg-white/20 hover:text-white focus-visible:opacity-100 group-hover/cast:opacity-100 lg:flex"><ChevronLeft size={24}/></button><button type="button" aria-label="Next cast" onClick={()=>castRail.current?.scrollBy({left:castRail.current?.clientWidth||0,behavior:"smooth"})} className="absolute -right-8 top-[min(81px,calc((100cqw_-_40px)/6.6))] sm:top-[min(81px,calc((100cqw_-_72px)/10.6))] lg:top-[min(81px,calc((100cqw_-_120px)/16.6))] z-10 hidden h-14 w-6 -translate-y-1/2 items-center justify-center rounded-md bg-white/10 text-white/65 opacity-0 transition-opacity hover:bg-white/20 hover:text-white focus-visible:opacity-100 group-hover/cast:opacity-100 lg:flex"><ChevronRight size={24}/></button></>}
        </div></section>
      )}

      <div className="movie-detail-information mx-auto w-full max-w-[1320px] space-y-12 pb-20 pt-8" style={{paddingInline:"24px"}}>

        {isSeries && seasons.length > 0 && (
          <section aria-label="Seasons and episodes">
            <h2 className="mb-3 text-xl font-semibold text-white">{seasons.length} {seasons.length === 1 ? "Season" : "Seasons"}</h2>
            <div className="group/seasons relative mb-8">
              <div ref={seasonRail} className="flex snap-x snap-mandatory gap-4 overflow-x-auto scrollbar-none py-1">
                {seasons.map(season => (
                  <button key={season.season_number} type="button" aria-pressed={selectedSeason?.season_number === season.season_number} onClick={()=>setSeasonNumber(season.season_number)} className="w-[44%] shrink-0 snap-start text-left sm:w-[calc((100%_-_48px)/4)] lg:w-[calc((100%_-_80px)/6)]">
                    <div className={`relative aspect-[2/3] overflow-hidden rounded-lg bg-white/10 ring-inset transition ${selectedSeason?.season_number === season.season_number ? "ring-2 ring-white" : "hover:ring-2 hover:ring-white/50"}`}>
                      {season.poster_path ? <img src={season.poster_path.startsWith("/") ? "https://image.tmdb.org/t/p/w500"+season.poster_path : season.poster_path} alt={`Season ${season.season_number} poster`} loading="eager" decoding="async" className="absolute inset-0 h-full w-full object-cover"/> : <div className="absolute inset-0 flex items-center justify-center text-xl font-semibold text-white/70">Season {season.season_number}</div>}
                      {selectedSeason?.season_number === season.season_number && <span className="pointer-events-none absolute inset-0 rounded-lg border-2 border-white"/>}
                    </div>
                    <span className="mt-2 block text-sm font-semibold text-white">Season {season.season_number}</span>
                    <span className="block text-xs text-white/65">{season.episode_count} {season.episode_count === 1 ? "Episode" : "Episodes"}</span>
                  </button>
                ))}
              </div>
              {seasons.length > 1 && <>
                <button type="button" aria-label="Previous seasons" onClick={()=>seasonRail.current?.scrollBy({left:-(seasonRail.current?.clientWidth||0),behavior:"smooth"})} className="absolute left-2 top-[45%] hidden -translate-y-1/2 rounded-full bg-white/85 p-1 text-black lg:group-hover/seasons:block lg:focus-visible:block"><ChevronLeft size={20}/></button>
                <button type="button" aria-label="Next seasons" onClick={()=>seasonRail.current?.scrollBy({left:seasonRail.current?.clientWidth||0,behavior:"smooth"})} className="absolute right-2 top-[45%] hidden -translate-y-1/2 rounded-full bg-white/85 p-1 text-black lg:group-hover/seasons:block lg:focus-visible:block"><ChevronRight size={20}/></button>
              </>}
            </div>
            <h3 className="mb-3 text-base font-semibold text-white">Season {selectedSeason?.season_number} Episodes</h3>
            <div className="relative">
              <div ref={episodeRail} className="flex gap-5 overflow-x-auto scrollbar-none snap-x snap-mandatory">
                {episodes.map(ep => (
                  <button key={ep.episode_number} type="button" onClick={() => onPlay(item, selectedSeason?.season_number ?? 1, ep.episode_number)} className="relative isolate aspect-[1.3] w-[76%] shrink-0 snap-start overflow-hidden rounded-xl bg-[#15191d] text-left text-white sm:w-[calc((100%_-_40px)/3)] xl:w-[calc((100%_-_80px)/5)]">
                    <img src={ep.still_path ? (ep.still_path.startsWith("/") ? "https://image.tmdb.org/t/p/w780"+ep.still_path : ep.still_path) : item.backdrop_path} alt="" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover"/>
                    <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/55 to-transparent"/>
                    <span className="absolute inset-x-3 bottom-3">
                      <span className="block text-[10px] font-semibold uppercase opacity-80">Episode {ep.episode_number}</span>
                      <span className="block truncate text-sm font-semibold">{ep.name}</span>
                      {ep.runtime ? <span className="mt-1 block text-xs opacity-80">{ep.runtime}m</span> : null}
                    </span>
                  </button>
                ))}
              </div>
              {episodes.length > 0 && <>
                <button type="button" aria-label="Previous episodes" onClick={() => episodeRail.current?.scrollBy({left: -(episodeRail.current?.clientWidth || 0),behavior:"smooth"})} className="absolute -left-8 top-1/2 hidden -translate-y-1/2 text-zinc-500 lg:block"><ChevronLeft size={28}/></button>
                <button type="button" aria-label="Next episodes" onClick={() => episodeRail.current?.scrollBy({left: episodeRail.current?.clientWidth || 0,behavior:"smooth"})} className="absolute -right-8 top-1/2 hidden -translate-y-1/2 text-zinc-500 lg:block"><ChevronRight size={28}/></button>
              </>}
              {episodes.length === 0 && <div className="text-sm text-zinc-500">{seasonError === seasonKey ? <><span>Episode information is unavailable. </span><button type="button" onClick={() => setSeasonRetry(n=>n+1)} className="underline">{t("Retry")}</button></> : "Loading episodes…"}</div>}
            </div>
          </section>
        )}

        {/* Poster, overview, cast and TMDB details at the bottom of the page. */}
        <section className={`grid items-start gap-5 ${franchiseParts.length > 1 ? "xl:grid-cols-[minmax(0,1fr)_minmax(380px,36%)]" : ""}`}>
          <div className="grid min-w-0 self-start gap-7 rounded-xl border border-white/[.06] bg-white/[.05] p-5 lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-8">
          <div className="mx-auto w-full max-w-[180px] self-start lg:mx-0">
            <div>
          <div className="overflow-hidden rounded-[5px] border border-white/15 bg-black/10">
            <img
              src={item.poster_path}
              alt={`${item.title} poster`}
              loading="lazy"
              className="block aspect-[2/3] w-full object-cover"
            />
          </div>
            </div>
          </div>

          <div className="min-w-0">
            <h2 className="text-xl font-semibold text-white">{t("Details")}</h2>
            <div aria-label="Details and ratings" className="mt-1.5 flex w-full flex-wrap items-center justify-start gap-x-4 gap-y-1 text-xs font-semibold text-white/95">
              {ratings?.letterboxd != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title={`Letterboxd ${ratings.letterboxd.toFixed(1)}/5`}><span aria-hidden="true" className="inline-flex h-4 items-center gap-[1px]"><span className="h-2.5 w-2.5 rounded-full bg-[#ff8000]"/><span className="h-2.5 w-2.5 rounded-full bg-[#00e054]"/><span className="h-2.5 w-2.5 rounded-full bg-[#40bcf4]"/></span>{ratings.letterboxd.toFixed(1)}/5</span>}
              {kpRating != null ? <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap" title={`Kinopoisk ${kpRating.rating.toFixed(1)}/10${kpRating.votes != null ? ` · ${kpRating.votes.toLocaleString("en-US")} votes` : ""}`}><span className="text-[12px] leading-4 font-bold text-[#ff6600]">КП</span>{kpRating.rating.toFixed(1)}{kpRating.votes != null && <span className="font-normal text-white/70">({kpRating.votes >= 1000000 ? (Math.floor(kpRating.votes / 100000) / 10).toFixed(1).replace(/\.0$/, "") + "M" : kpRating.votes >= 1000 ? Math.floor(kpRating.votes / 1000) + "K" : kpRating.votes})</span>}</span> : <span className="inline-flex items-center gap-1 whitespace-nowrap" title="Kinopoisk rating unavailable"><span className="text-[12px] font-bold text-[#ff6600]">КП</span><span className="text-white/45">—</span></span>}
              {Number.isFinite(item.vote_average) && item.vote_average > 0 && item.vote_average <= 10 && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-inherit font-semibold" title="TMDB user rating"><svg aria-hidden="true" viewBox="0 0 32 18" className="h-4 w-7"><text x="0" y="8" fill="#90cea1" fontSize="8" fontWeight="800">TM</text><rect x="15" y="2" width="16" height="5" rx="2.5" fill="#01b4e4"/><rect x="0" y="10" width="16" height="5" rx="2.5" fill="#90cea1"/><text x="18" y="16" fill="#01b4e4" fontSize="8" fontWeight="800">DB</text></svg>{item.vote_average.toFixed(1)}</span>}
              {ratings?.metacritic != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title={`Metacritic ${ratings.metacritic}/100`}><img src="https://www.metacritic.com/a/img/favicon.svg" alt="" className="h-4 w-4 object-contain" />{ratings.metacritic}</span>}
              {ratings?.critics != null && <span title="Rotten Tomatoes Tomatometer">{ratings.critics>=60?"🍅":"✳️"} {ratings.critics}%</span>}
            </div>



            {item.tagline && (
              <p className="mt-5 text-sm italic text-[#66666b]">“{item.tagline}”</p>
            )}



            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-[minmax(160px,220px)_1fr] sm:gap-x-10">
              {[
                [t("Language"), item.spoken_languages?.length ? item.spoken_languages.join(" · ") : item.original_language],
                [t("Budget"), budget],
                [t("Revenue"), revenue],
                [t("Countries"), item.production_countries?.join(" · ")],
                [t("Release Date"), (() => {
                  const raw = item.release_date || item.first_air_date;
                  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
                  const date = new Date(raw + "T00:00:00Z");
                  return Number.isFinite(date.getTime()) ? date.toLocaleDateString("en-US", {month:"long", day:"numeric", year:"numeric", timeZone:"UTC"}) : null;
                })()],
                [t("Production"), item.production_companies?.filter(Boolean).slice(0,2).join(" · ")],
              ].map(([label,value]) => (
                <div key={label} className="min-w-0">
                  <p className="text-xs text-[#77777d]">{label}</p>
                  <p className="mt-0.5 break-words text-sm leading-5 text-[#252529]">{value || "—"}</p>
                </div>
              ))}
            </div>
          </div>

          </div>
          {franchiseParts.length > 1 && (
            <aside id="film-collection" className="min-w-0 self-start rounded-xl border border-white/[.06] bg-white/[.05] p-5">
              <h3 className="mb-3 text-lg font-semibold text-white">{franchise?.name || t("Film Collection")}</h3>
              <div className="divide-y divide-white/15">
                {franchiseParts.map((part,index) => (
                  <button key={(part.type || "movie")+":"+part.id} type="button" aria-current={(part.id === item.id && (part.type || "movie") === (item.type === "tv" || item.media_type === "tv" ? "tv" : "movie")) ? "page" : undefined} disabled={!!part.externalUrl || !Number.isSafeInteger(part.id) || part.id<=0} title={part.externalUrl || part.id<=0 ? "Film page not yet available" : undefined} onClick={() => { if (part.externalUrl || !Number.isSafeInteger(part.id) || part.id<=0) return; if (part.id !== item.id || (part.type || "movie") !== (item.type === "tv" || item.media_type === "tv" ? "tv" : "movie")) navigate(buildMediaPath(part.type || "movie",part.id,part.title)); }} className={`grid w-full grid-cols-[14px_40px_minmax(0,1fr)_32px_44px] items-center gap-2 rounded-md px-1 py-2 text-left text-xs ${(part.id === item.id && (part.type || "movie") === (item.type === "tv" || item.media_type === "tv" ? "tv" : "movie")) ? "bg-white/[.08] font-bold text-white" : "text-white/75 hover:text-white"}`}>
                    <span className="text-white/60">{(part.id === item.id && (part.type || "movie") === (item.type === "tv" || item.media_type === "tv" ? "tv" : "movie")) ? "▶" : index+1}</span>
                    {part.poster_path ? <img src={part.poster_path.startsWith("/")?"https://image.tmdb.org/t/p/w185"+part.poster_path:part.poster_path} alt="" className="h-[60px] w-10 rounded object-cover" loading="lazy"/> : <span/>}<span className="min-w-0 whitespace-normal break-words text-[13px] leading-[18px]" title={part.title}>{part.title}</span>
                    <span className="text-right text-white/60">{part.release_date.slice(0,4) || "—"}</span>
                    <span className={"text-right font-semibold "+(part.vote_average<=0?"text-white/60":"text-[var(--film-accent)]")}>{part.vote_average > 0 ? "★ "+part.vote_average.toFixed(1) : "—"}</span>
                  </button>
                ))}
              </div>
            </aside>
          )}

        </section>

        {!isSeries && relatedItems.length > 0 && (
          <section aria-label="Related" className="mx-auto w-full max-w-[1320px]">
            <h2 className="mb-4 text-xl font-semibold text-white">{t("Related")}</h2>
            <div className="group/projects relative">
              <div ref={projectsRail} className="flex gap-4 overflow-x-auto scrollbar-none snap-x snap-mandatory pb-1">
                {relatedItems.map(part=>(
                  <button key={part.id} type="button" aria-label={part.title} onClick={()=>navigate(buildMediaPath("movie",part.id,part.title))} className="group/card relative text-left w-[calc((100%_-_16px)/2)] shrink-0 snap-start rounded-xl transition hover:brightness-110 sm:w-[calc((100%_-_48px)/4)] lg:w-[calc((100%_-_80px)/6)]">
                    <img src={part.poster_path!.startsWith("/")?"https://image.tmdb.org/t/p/w500"+part.poster_path:part.poster_path!} alt={part.title} loading="eager" decoding="async" className="aspect-[2/3] w-full rounded-xl border border-white/[.08] object-cover transition-transform group-hover/card:scale-[1.03]"/>
                  <span className="mt-2 block text-left text-white"><span className="block truncate text-sm font-semibold">{part.title}</span><span className="block text-xs text-white/80">{part.release_date?.slice(0,4)}{part.vote_average>0 ? " · TMDB "+part.vote_average.toFixed(1):""}</span></span></button>
                ))}
              </div>
              {relatedItems.length>6 && <><button type="button" aria-label="Previous related movies" onClick={()=>projectsRail.current?.scrollBy({left:-(projectsRail.current?.clientWidth||0),behavior:"smooth"})} className="absolute -left-8 top-1/2 hidden h-14 w-6 -translate-y-1/2 items-center justify-center rounded-md bg-white/10 text-white/65 opacity-0 transition-opacity hover:bg-white/20 hover:text-white focus-visible:opacity-100 group-hover/projects:opacity-100 lg:flex"><ChevronLeft size={24}/></button><button type="button" aria-label="Next related movies" onClick={()=>projectsRail.current?.scrollBy({left:projectsRail.current?.clientWidth||0,behavior:"smooth"})} className="absolute -right-8 top-1/2 hidden h-14 w-6 -translate-y-1/2 items-center justify-center rounded-md bg-white/10 text-white/65 opacity-0 transition-opacity hover:bg-white/20 hover:text-white focus-visible:opacity-100 group-hover/projects:opacity-100 lg:flex"><ChevronRight size={24}/></button></>}
            </div>
          </section>
        )}





      </div>
    </div>
  );
};
