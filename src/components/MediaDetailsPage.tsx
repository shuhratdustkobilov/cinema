import { HERO_HEIGHT, HERO_BOTTOM, HERO_ART_CSS } from "./heroArtworkLayout";
import { HeroDetailCopy } from "./HeroDetailCopy.tsx";
import { analyzeAmbientArtwork } from "../services/ambientArtwork.ts";
import { getRelatedMedia } from "../services/tmdbApi.ts";
import { loadFranchise, readFranchise, type Franchise } from "../services/franchise.ts";
import { createPortal } from "react-dom";
import { API_BASE_URL } from "../services/vylaApi.ts";
import { getMediaDetails } from "../services/tmdbApi.ts";
import { fetchTmdbBackdrops, fetchCatalogArtwork } from "../services/tmdbImages.ts";
import { useLocation, useNavigate } from "react-router-dom";
import { buildMediaPath } from "../utils/slug.ts";
import { useEffect, useState, useRef, type FC } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { accountStorageKey, isAccountResolved } from "../services/accountAuth.ts";
import type { MediaItem } from "../types/media.ts";

const BACKDROP_FOCUS: Record<string, string> = {
  "movie:28": "50% 65%", // Apocalypse Now
};

const CUSTOM_BACKDROPS: Record<number, string> = {
  238: "https://image.tmdb.org/t/p/original/ooYC2FG1SeQVVNtWL2pcobZnWIh.jpg",
};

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
  type PersonCredit = MediaItem & {personRole?:string;personPopularity?:number;personRating?:number;personGenres?:number[]};
  const [profile, setProfile] = useState<{name?:string;social?:Partial<Record<"facebook"|"twitter"|"instagram"|"tiktok",string|null>>;biography?:string;profile_path?:string;birthday?:string;deathday?:string;place_of_birth?:string;known_for_department?:string;results:PersonCredit[];groups?:{title:string;items:PersonCredit[]}[]} | null>(null);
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
  const [personTab,setPersonTab]=useState("Movies");
  const [personSort,setPersonSort]=useState("Popular");
  const [shareLabel,setShareLabel]=useState("Share");
  const [personTone,setPersonTone]=useState("#0d0f12");
  const personPortrait=profile?.profile_path || person?.profile_path;
  const locationUrl=()=>window.location.href;
  useEffect(()=>{setPersonTab("Movies");setPersonSort("Popular");setShareLabel("Share");},[person?.id]);
  useEffect(()=>{
    setPersonTone("#0d0f12");
    if(!personPortrait)return;
    let active=true;
    const image=new Image();image.crossOrigin="anonymous";
    image.onload=()=>{try{
      const canvas=document.createElement("canvas");canvas.width=40;canvas.height=50;
      const ctx=canvas.getContext("2d");if(!ctx)return;
      ctx.drawImage(image,0,0,40,50);
      const data=ctx.getImageData(0,0,40,50).data;
      const bins=new Map<number,number>();
      for(let i=0;i<data.length;i+=4){if(data[i+3]<128)continue;const k=(data[i]>>5)*64+(data[i+1]>>5)*8+(data[i+2]>>5);bins.set(k,(bins.get(k)||0)+1);}
      const best=[...bins].sort((a,b)=>b[1]-a[1])[0];if(!best)return;
      const k=best[0],r=((k>>6)*32+16)/255,g=(((k>>3)&7)*32+16)/255,b=((k&7)*32+16)/255;
      const hi=Math.max(r,g,b),lo=Math.min(r,g,b),delta=hi-lo,l=(hi+lo)/2;
      const h=delta===0?0:60*(hi===r?((g-b)/delta+6)%6:hi===g?(b-r)/delta+2:(r-g)/delta+4);
      const sat=delta===0?0:delta/(1-Math.abs(2*l-1));
      if(active)setPersonTone(`hsl(${h} ${Math.min(30,sat*100)}% ${Math.max(16,Math.min(20,l*100))}% / 0.4)`);
    }catch{/* neutral background */}};
    image.src=personPortrait;return()=>{active=false;image.onload=null;};
  },[personPortrait]);
  const personAge=(()=>{if(!profile?.birthday)return null;const b=new Date(profile.birthday+"T00:00:00"),d=profile.deathday?new Date(profile.deathday+"T00:00:00"):new Date();const age=d.getFullYear()-b.getFullYear()-Number(d.getMonth()<b.getMonth()||(d.getMonth()===b.getMonth()&&d.getDate()<b.getDate()));return Number.isFinite(age)&&age>=0?age:null;})();
  const sourceGroups=profile?.groups || ["Movies","Shows"].map(title=>({title,items:(profile?.results||[]).filter(x=>(x.media_type||x.type)===(title==="Movies"?"movie":"tv"))}));
  const uniqueCredits=(items:PersonCredit[])=>[...new Map(items.map(x=>[(x.media_type||x.type)+":"+x.id,x])).values()];
  const personGroups=["Movies","TV Shows"].map(title=>({title,items:uniqueCredits(sourceGroups.filter(g=>g.title===(title==="Movies"?"Movies":"Shows")).flatMap(g=>g.items)).filter(x=>! /\b(self|himself|herself)\b/i.test(x.personRole||"") && (title!=="TV Shows"||!x.personGenres?.some(id=>id===10767||id===10763)))})).filter(g=>g.items.length);
  const activePersonGroup=personGroups.find(g=>g.title===personTab)||personGroups[0];
  const personItems=[...(activePersonGroup?.items||[])].sort((a,b)=>personSort==="Newest"?String(b.release_date||b.year||"").localeCompare(String(a.release_date||a.year||"")):personSort==="Oldest"?String(a.release_date||a.year||"9999").localeCompare(String(b.release_date||b.year||"9999")):personSort==="Rating"?(b.personRating||0)-(a.personRating||0):(b.personPopularity||0)-(a.personPopularity||0));
  const knownFor=uniqueCredits(personGroups.flatMap(g=>g.items)).filter(x=>!!x.poster_path).sort((a,b)=>(b.personPopularity||0)-(a.personPopularity||0)||(b.personRating||0)-(a.personRating||0)).slice(0,7);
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
  type HeroArt = {key:string; backdrop?:string; logo?:string; expires?:number};
  const readHeroArt = (): HeroArt | null => {
    try {
      const v = JSON.parse(localStorage.getItem("art-hero-v3:"+heroKey) || "null") as HeroArt | null;
      return v?.key === heroKey ? v : null;
    } catch { return null; }
  };
  const [overviewOpen,setOverviewOpen] = useState(false);
  useEffect(()=>setOverviewOpen(false),[heroKey]);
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
    void Promise.all([
      (customBackdrop ? preload(customBackdrop) : fetchTmdbBackdrops(item).then(candidates => preload(candidates[0], cached?.backdrop || item.backdrop_path))).catch(() => undefined),
      preload(curated("logo")).then(value => value || fetchCatalogArtwork(item).then(artwork => preload(artwork.logo, cached?.logo || item.logo_path))).catch(() => undefined),
    ]).then(([backdrop,logo]) => {
      if (!active || (!backdrop && !logo)) return;
      const next = {key:heroKey, backdrop:backdrop || item.backdrop_path, logo:logo || cached?.logo, expires:Date.now()+3600000};
      setPreferredArt(next);
      try { localStorage.setItem("art-hero-v3:"+heroKey,JSON.stringify(next)); } catch { /* storage unavailable */ }
    });
    return () => { active = false; };
  }, [heroKey]);
  const heroBackdrop = item.backdrop_path || customBackdrop || (preferredArt?.key === heroKey ? preferredArt.backdrop : undefined);
  const heroLogo = (preferredArt?.key === heroKey ? preferredArt.logo : undefined) || item.logo_path;
  const [darkLogo,setDarkLogo]=useState<string|null>(null);
  useEffect(()=>{
    if(!heroLogo)return;
    let active=true;
    const image=new Image();image.crossOrigin="anonymous";
    image.onload=()=>{try{const canvas=document.createElement("canvas");canvas.width=64;canvas.height=32;const ctx=canvas.getContext("2d");if(!ctx)return;ctx.drawImage(image,0,0,64,32);const d=ctx.getImageData(0,0,64,32).data;let sum=0,n=0;for(let i=0;i<d.length;i+=4){if(d[i+3]<128)continue;sum+=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];n++;}if(active&&n&&sum/n<100)setDarkLogo(heroLogo);}catch{/* keep original */}};
    image.src=heroLogo;return()=>{active=false;};
  },[heroLogo]);
  const ambientPoster = item.poster_path?.startsWith("/") ? "https://image.tmdb.org/t/p/w342"+item.poster_path : item.poster_path;
  const toneKey = "art-tone-v20:"+heroBackdrop+":"+ambientPoster;
  const [artTone, setArtTone] = useState<{key:string;color:string} | null>(null);
  const readTone = (key:string) => {
    try { const color = localStorage.getItem(key); return color && /^#[0-9a-f]{6}$/i.test(color) ? color : null; } catch { return null; }
  };
  const pageTone = (artTone?.key === toneKey ? artTone.color : readTone(toneKey)) || "#141414";
  useEffect(() => {
    if (readTone(toneKey)) return;
    let active = true;
    void (async()=>{
      const color=await analyzeAmbientArtwork(heroBackdrop, true)||await analyzeAmbientArtwork(ambientPoster, true)||"#141414";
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
  const isPartWatched = (type:string,id:number) => {
    if (!signedIn) return false;
    if (id===item.id && type===((item.media_type || item.type)==="tv"?"tv":"movie")) return watched;
    try { const key=accountStorageKey("watched:"+type+":"+id); return !!key && localStorage.getItem(key)==="1"; } catch { return false; }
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
    <div className="min-h-screen text-[#f4f4f5]" style={{background:`radial-gradient(ellipse 65% 450px at 25% 0%, ${personTone} 0%, transparent 100%) #0d0f12`}}>
      <div className="mx-auto pb-16 pt-5" style={{width:"var(--catalog-width)",maxWidth:"calc(100vw - 32px)"}}>
        <button type="button" onClick={()=>setPerson(null)} className="mb-7 flex items-center gap-2 text-sm text-white/70 hover:text-white"><ArrowLeft size={18}/> Back</button>
        <section className="flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-8">
          <div className="flex h-[180px] w-[180px] shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/[.08] bg-white/5 text-4xl">{personPortrait ? <img src={personPortrait} alt={person.name} className="h-full w-full object-cover object-top"/> : person.name[0]}</div>
          <div className="min-w-0 max-w-[850px]">
            <h1 className="text-3xl font-medium tracking-tight sm:text-[40px] sm:leading-tight">{profile?.name || person.name}</h1>
            <p className="mt-2 text-sm text-white/[.75]">{[profile?.known_for_department==="Acting"?"Actor":profile?.known_for_department,profile?.birthday ? displayDate(profile.birthday)+(personAge===null?"":" ("+personAge+")") : null,profile?.place_of_birth,profile?.deathday ? "Died "+displayDate(profile.deathday):null].filter(Boolean).join(" · ")}</p>
            <p className={expanded?"mt-4 whitespace-pre-line text-base leading-relaxed text-white/90":"mt-4 line-clamp-3 text-base leading-relaxed text-white/90"}>{profile?.biography || (personError?"Biography unavailable.":profile?"No biography available.":"Loading…")}</p>
            {profile?.biography && <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)} className="mt-1 text-sm text-white/[.75] hover:text-white">{expanded?"Read less":"Read more"}</button>}
            {personError && <button type="button" onClick={()=>setPersonRetry(v=>v+1)} className="mt-2 text-sm underline">{t("Retry")}</button>}
            <div className="mt-5 flex flex-wrap gap-3">
              <a href={`https://www.themoviedb.org/person/${person.id}`} target="_blank" rel="noopener noreferrer" className="rounded-full border border-white/[.08] bg-white/[.06] px-4 py-2 text-sm hover:bg-white/10" title={awards?.id===person.id ? awards.wins+" Wins · "+awards.nominations+" Nominations":awardsError?"View on TMDB":undefined}>Awards on TMDB ↗</a>
              <button type="button" onClick={async()=>{try{if(navigator.share){await navigator.share({title:person.name,url:locationUrl()});}else{await navigator.clipboard.writeText(locationUrl());setShareLabel("Copied");}}catch{setShareLabel("Share");}}} className="rounded-full border border-white/[.08] bg-white/[.06] px-4 py-2 text-sm hover:bg-white/10">{shareLabel}</button>
            </div>
          </div>
        </section>
        {knownFor.length>0 && <section className="mt-10" aria-label="Known For">
          <h2 className="mb-4 text-xl font-medium tracking-tight">Known For</h2>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">{knownFor.map(x=><button key={(x.media_type||x.type)+":"+x.id} type="button" onClick={()=>openCredit(x)} className="group min-w-0 text-left"><div className="overflow-hidden rounded-[10px] border border-white/[.08]"><img src={x.poster_path} alt={x.title} loading="lazy" className="aspect-[2/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"/></div><div className="mt-2 line-clamp-2 min-h-[2.5em] text-[14px] text-[#f4f4f5]" title={x.title}>{x.title}</div><div className="truncate text-[12px] text-white/[.75]">{[x.release_date?.slice(0,4)||x.year,x.personRole].filter(Boolean).join(" · ")}</div></button>)}</div>
        </section>}
        <section className="mt-10" aria-label="Filmography">
          <h2 className="mb-4 text-xl font-medium tracking-tight">Filmography</h2>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/[.08] pb-4">
            <div className="flex flex-wrap gap-2" aria-label="Filmography">{personGroups.map(g=><button key={g.title} type="button" aria-pressed={activePersonGroup?.title===g.title} onClick={()=>setPersonTab(g.title)} className={`rounded-full border border-white/[.08] px-4 py-2 text-sm ${activePersonGroup?.title===g.title?"bg-[#f4f4f5] text-[#0d0f12]":"bg-white/[.04] text-white/70 hover:bg-white/10"}`}>{g.title} ({g.items.length})</button>)}</div>
            <select aria-label="Sort filmography" value={personSort} onChange={e=>setPersonSort(e.target.value)} className="rounded-full border border-white/[.08] bg-[#191b1e] px-4 py-2 text-sm text-[#f4f4f5]"><option>Popular</option><option>Newest</option><option>Oldest</option><option>Rating</option></select>
          </div>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">{personItems.map(x=><button key={(x.media_type||x.type)+":"+x.id} type="button" onClick={()=>openCredit(x)} className="group min-w-0 text-left"><div className="overflow-hidden rounded-[10px] border border-white/[.08]"><img src={x.poster_path} alt={x.title} loading="lazy" className="aspect-[2/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"/></div><div className="mt-2 line-clamp-2 min-h-[2.5em] text-[14px] text-[#f4f4f5]" title={x.title}>{x.title}</div><div className="truncate text-[12px] text-white/[.75]">{[x.release_date?.slice(0,4)||x.year,x.personRole].filter(Boolean).join(" · ")}</div></button>)}</div>
        </section>
      </div>
    </div>
  );
  return (
    <div className="movie-detail-page w-full flex-1 text-[#e5e9ed]" style={{background: "var(--ambient-bg)", transition:"background-color 350ms ease"}}>
      <style>{`body:has(.movie-detail-page), #root:has(.movie-detail-page) { background: ${pageTone}; --film-header-tone: ${pageTone}; --page-bg: ${pageTone}; --ambient-bg: var(--page-bg); --film-accent: ${accentColor}; } ${HERO_ART_CSS} .movie-detail-page button:hover:not(:disabled) { color: var(--film-accent); } .movie-detail-page button[aria-pressed="true"] > span:first-child { color: var(--film-accent); border-color: var(--film-accent); } .movie-detail-page #film-collection button[aria-current="page"] { background: color-mix(in srgb, var(--film-accent) 14%, transparent); color: var(--film-accent); } .movie-detail-page #film-collection button:hover:not(:disabled) { background: color-mix(in srgb, var(--film-accent) 9%, transparent); } .movie-detail-information { color: #e5e9ed; } .movie-detail-information :is([class*="text-[#171719]"], [class*="text-[#202024]"], [class*="text-[#252529]"], [class*="text-[#1d1d1f]"]) { color: #e5e9ed; } .movie-detail-information :is([class*="text-[#66666b]"], [class*="text-[#55555b]"], [class*="text-[#44444a]"], [class*="text-[#77777d]"], [class*="text-zinc-500"]) { color: #aabbcc; } .movie-detail-information [class*="border-[#e5e5ea]"] { border-color: rgba(255,255,255,.15); }`}</style>
      {/* Cinematic title hero: only this area uses a dark image overlay. */}
      <div className="relative w-full overflow-hidden" style={{width:"100%"}}>
      <section className="detail-hero-shell cinematic-hero relative flex items-stretch" style={{minHeight:HERO_HEIGHT}}>
        <div className="pointer-events-none absolute inset-y-0 right-0 z-0 cinematic-art">
          {heroBackdrop && (
            <img
              src={heroBackdrop}
              alt=""
              className="block h-full w-full object-cover"
              style={{objectPosition: BACKDROP_FOCUS[`${franchiseType}:${item.id}`] || "50% 20%"}}
              loading="eager"
              decoding="async"
            />
          )}
        </div>


        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1]" style={{background:HERO_BOTTOM}} />
        <div className="relative z-10 mx-auto flex flex-col items-start gap-4 lg:flex-row lg:items-stretch lg:justify-between" style={{width:"var(--catalog-width)",maxWidth:"calc(100vw - 32px)",paddingBottom:"28px",paddingTop:"calc(56px + 24px)"}}>
          <div className="flex w-full max-w-[720px] flex-col justify-end lg:w-[50%]">
<HeroDetailCopy {...{item,heroLogo,darkLogo,year,runtime,ratings,isSeries,overviewOpen,setOverviewOpen,directors,setPerson,t,play,signedIn,isWatchlisted,onToggleWatchlist,watched,toggleWatched}} />




          </div>
        </div>
      </section>
      </div>

      {(
        <section aria-label="Cast and crew" className="group/cast relative z-10 mx-auto overflow-visible pb-2 pt-0" style={{width:"var(--catalog-width)",maxWidth:"calc(100vw - 32px)",background:"transparent",color:"#e5e9ed"}}>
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

      <div className="movie-detail-information mx-auto space-y-12 pb-20 pt-8" style={{width:"var(--catalog-width)",maxWidth:"calc(100vw - 32px)"}}>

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
        <section className="grid min-w-0 items-start gap-6">
          <div className="grid min-w-0 self-start gap-7 rounded-xl border border-white/[.08] bg-white/[.05] p-5 lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-8">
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
            <div aria-label="Details and ratings" className="mt-1.5 flex w-full flex-wrap items-center justify-start gap-x-4 gap-y-1 text-[13px] font-semibold text-white/95">
              {ratings?.letterboxd != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title={`Letterboxd ${ratings.letterboxd.toFixed(1)}/5`}><span aria-hidden="true" className="inline-flex h-4 items-center gap-[1px]"><span className="h-2.5 w-2.5 rounded-full bg-[#ff8000]"/><span className="h-2.5 w-2.5 rounded-full bg-[#00e054]"/><span className="h-2.5 w-2.5 rounded-full bg-[#40bcf4]"/></span>{ratings.letterboxd.toFixed(1)}/5</span>}
              {kpRating != null ? <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap" title={`Kinopoisk ${kpRating.rating.toFixed(1)}/10${kpRating.votes != null ? ` · ${kpRating.votes.toLocaleString("en-US")} votes` : ""}`}><span className="text-[12px] leading-4 font-bold text-[#ff6600]">КП</span>{kpRating.rating.toFixed(1)}{kpRating.votes != null && <span className="font-normal text-white/70">({kpRating.votes >= 1000000 ? (Math.floor(kpRating.votes / 100000) / 10).toFixed(1).replace(/\.0$/, "") + "M" : kpRating.votes >= 1000 ? Math.floor(kpRating.votes / 1000) + "K" : kpRating.votes})</span>}</span> : <span className="inline-flex items-center gap-1 whitespace-nowrap" title="Kinopoisk rating unavailable"><span className="text-[12px] font-bold text-[#ff6600]">КП</span><span className="text-white/45">—</span></span>}
              {Number.isFinite(item.vote_average) && item.vote_average > 0 && item.vote_average <= 10 && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-inherit font-semibold" title="TMDB user rating"><svg aria-hidden="true" viewBox="0 0 32 18" className="h-4 w-7"><text x="0" y="8" fill="#90cea1" fontSize="8" fontWeight="800">TM</text><rect x="15" y="2" width="16" height="5" rx="2.5" fill="#01b4e4"/><rect x="0" y="10" width="16" height="5" rx="2.5" fill="#90cea1"/><text x="18" y="16" fill="#01b4e4" fontSize="8" fontWeight="800">DB</text></svg>{item.vote_average.toFixed(1)}</span>}
              {ratings?.metacritic != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title={`Metacritic ${ratings.metacritic}/100`}><img src="https://www.metacritic.com/a/img/favicon.svg" alt="" className="h-4 w-4 object-contain" />{ratings.metacritic}</span>}
              {ratings?.critics != null && <span title="Rotten Tomatoes Tomatometer">{ratings.critics>=60?"🍅":"✳️"} {ratings.critics}%</span>}
            </div>



            {item.tagline && (
              <p className="mt-5 text-sm italic text-white/70">“{item.tagline}”</p>
            )}



            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 xl:grid-cols-4 xl:gap-x-6">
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
                  <p className="text-[13px] text-white/70">{label}</p>
                  <p className="mt-0.5 break-words text-sm leading-5 text-[#252529]">{value || "—"}</p>
                </div>
              ))}
            </div>
          </div>

          </div>
          {franchiseParts.length > 1 && (
            <aside id="film-collection" className="min-w-0">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xl font-semibold text-white">{franchise?.name || t("Film Collection")}</h3>
                {signedIn && <span className="text-[13px] text-white/70">{franchiseParts.filter(part=>isPartWatched(part.type || "movie",part.id)).length}/{franchiseParts.length} {t("Watched")}</span>}
              </div>
              <div className="flex items-start gap-3 overflow-x-auto snap-x snap-mandatory pb-2">
                {franchiseParts.map((part,index) => {
                  const current=part.id===item.id && (part.type || "movie")===(isSeries?"tv":"movie");
                  const seen=isPartWatched(part.type || "movie",part.id);
                  return <button key={(part.type || "movie")+":"+part.id} type="button" aria-current={current?"page":undefined} disabled={!!part.externalUrl || !Number.isSafeInteger(part.id) || part.id<=0} title={part.externalUrl || part.id<=0 ? "Film page not yet available" : part.title} onClick={() => { if (part.externalUrl || !Number.isSafeInteger(part.id) || part.id<=0) return; if (part.id !== item.id || (part.type || "movie") !== (item.type === "tv" || item.media_type === "tv" ? "tv" : "movie")) navigate(buildMediaPath(part.type || "movie",part.id,part.title)); }} className="flex w-[150px] shrink-0 snap-start flex-col items-stretch self-start rounded-lg p-1 text-left sm:w-[180px] lg:w-[200px]">
                    <div className="relative aspect-[2/3] w-full shrink-0 overflow-hidden rounded-md bg-white/[.05]">
                      {part.poster_path && <img src={part.poster_path.startsWith("/")?"https://image.tmdb.org/t/p/w342"+part.poster_path:part.poster_path} alt={part.title} className="h-full w-full object-cover" loading="lazy"/>}
                      <span className="absolute left-1 top-1 rounded bg-black/75 px-1.5 py-0.5 text-xs text-white">{index+1}</span>
                      {seen && <span aria-label={t("Watched")} className="absolute right-1 top-1 rounded-full bg-black/80 px-1.5 text-white">✓</span>}
                    </div>
                    <span className={`mt-2 block text-[13px] font-semibold leading-4 ${current?"text-[#D4AF37]":"text-white"}`}>{part.title}</span>
                    <span className="mt-1 block text-[13px] text-white/70">{part.release_date?.slice(0,4) || "—"}{part.type==="tv"?" · TV":""}</span>
                    {part.vote_average>0 && <span className="block text-[13px] text-white/70">TMDB {part.vote_average.toFixed(1)}</span>}
                  </button>;
                })}
              </div>
            </aside>
          )}

        </section>

        {!isSeries && relatedItems.length > 0 && (
          <section aria-label="Related" className="mx-auto w-full">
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
