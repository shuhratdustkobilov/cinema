import { HERO_HEIGHT, HERO_BOTTOM, HERO_ART_CSS } from "./heroArtworkLayout";
import { HeroDetailCopy } from "./HeroDetailCopy.tsx";
import { analyzeAmbientArtwork, softenAmbientSurface } from "../services/ambientArtwork.ts";
import { loadFranchise, readFranchise, type Franchise } from "../services/franchise.ts";
import { createPortal } from "react-dom";
import { API_BASE_URL } from "../services/vylaApi.ts";
import { getMediaDetails } from "../services/tmdbApi.ts";
import { fetchTmdbBackdrops, fetchCatalogArtwork } from "../services/tmdbImages.ts";
import { useLocation, useNavigate } from "react-router-dom";
import { buildMediaPath } from "../utils/slug.ts";
import { useEffect, useState, useRef, type FC } from "react";
import {
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { accountStorageKey, isAccountResolved } from "../services/accountAuth.ts";
import type { MediaItem } from "../types/media.ts";

const BACKDROP_FOCUS: Record<string, string> = {
  "movie:62": "50% 20%",
  "movie:28": "50% 65%", // Apocalypse Now
};

const CUSTOM_BACKDROPS: Record<number, string> = {
  238: "https://image.tmdb.org/t/p/original/ooYC2FG1SeQVVNtWL2pcobZnWIh.jpg",
};

// Optional editorial overrides, keyed by TMDB media type and ID.
 // Use a textless landscape image URL (or TMDB file path); omit to select automatically.
const DETAIL_STILL_OVERRIDES: Record<string, string> = {
};

function CreditPoster({item,onUnavailable}: {item: MediaItem;onUnavailable:()=>void}) {
  const normalize = (url?: string) => url?.startsWith("/") ? "https://image.tmdb.org/t/p/w500"+url : url || "";
  const [src, setSrc] = useState(normalize(item.poster_path));
  const attempted = useRef(false);
  const recover = () => {
    if (attempted.current) { onUnavailable(); return; }
    attempted.current = true;
    void fetchCatalogArtwork(item).then(art => {
      const next = normalize(art.poster);
      if (next && next !== src) setSrc(next);
      else onUnavailable();
    }).catch(onUnavailable);
  };
  return <img src={src} alt={item.title} loading="lazy" className="aspect-[2/3] w-full object-cover" onError={recover}/>;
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
  const [unavailablePosters, setUnavailablePosters] = useState<Set<string>>(()=>new Set());
  const [portfolioRole, setPortfolioRole] = useState("Actor");
  const [portfolioSort, setPortfolioSort] = useState("popular");
  const [portfolioPeriod, setPortfolioPeriod] = useState("all");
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
    navigate(buildMediaPath(x.media_type || x.type, x.id, x.title));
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
  const [profile, setProfile] = useState<{name?:string;social?:Partial<Record<"facebook"|"twitter"|"instagram"|"tiktok",string|null>>;biography?:string;profile_path?:string;birthday?:string;deathday?:string;place_of_birth?:string;known_for_department?:string;roles?:string[];results:MediaItem[];groups?:{title:string;items:MediaItem[]}[]} | null>(null);
  const [personError, setPersonError] = useState(false);
  const [personRetry, setPersonRetry] = useState(0);
  const castRail = useRef<HTMLDivElement>(null);
  const [castEdges,setCastEdges]=useState({left:false,right:false});
  const syncCastEdges=(el:HTMLDivElement)=>{
    const bounds=el.getBoundingClientRect();
    el.querySelectorAll<HTMLElement>("[data-cast-card]").forEach(card=>{
      const rect=card.getBoundingClientRect();
      const visible=rect.left>=bounds.left-2 && rect.right<=bounds.right+2;
      card.querySelectorAll<HTMLElement>("[data-cast-caption]").forEach(caption=>{caption.style.visibility=visible?"visible":"hidden";});
    });
    setCastEdges({left:el.scrollLeft>2,right:el.scrollLeft+el.clientWidth<el.scrollWidth-2});
  };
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
  const isSeries = item.media_type === "tv" || item.type === "tv";
  const awardsMediaType = isSeries ? "tv" : "movie";
  const awardsKey = awardsMediaType + ":" + item.id;
  const [mediaAwards,setMediaAwards] = useState<{key:string;wins:number;nominations:number}|null>(null);
  useEffect(()=>{
    const controller = new AbortController();
    setMediaAwards(null);
    fetch(API_BASE_URL + "/api/media-awards?id=" + item.id + "&media_type=" + awardsMediaType,{signal:controller.signal})
      .then(response=>{if(!response.ok) throw Error("Awards unavailable");return response.json();})
      .then(data=>{if(!controller.signal.aborted && data.source==="TMDB" && data.id===item.id && data.mediaType===awardsMediaType && Number.isSafeInteger(data.wins) && data.wins>=0 && Number.isSafeInteger(data.nominations) && data.nominations>=0) setMediaAwards({key:awardsKey,wins:data.wins,nominations:data.nominations});})
      .catch(()=>{});
    return ()=>controller.abort();
  },[item.id,awardsMediaType,awardsKey]);

  const [detailStyle,setDetailStyle] = useState(() => { try { return localStorage.getItem("art-detail-style") || "2"; } catch { return "2"; } });
  useEffect(() => { const sync = () => { try { setDetailStyle(localStorage.getItem("art-detail-style") || "2"); } catch {} }; window.addEventListener("art-detail-style",sync); window.addEventListener("storage",sync); return () => { window.removeEventListener("art-detail-style",sync); window.removeEventListener("storage",sync); }; }, []);
  const expandedStyle = detailStyle === "2";
  const godfatherHero = expandedStyle && (isSeries || (franchiseType === "movie" && item.id === 238));
  const heroBackdrop = (expandedStyle && franchiseType === "movie" && item.id === 238 ? customBackdrop : undefined) || item.backdrop_path || customBackdrop || (preferredArt?.key === heroKey ? preferredArt.backdrop : undefined);
  const [detailArtwork, setDetailArtwork] = useState<{key:string; urls:string[]; index:number} | null>(null);
  const detailArtworkKey = heroKey + ":" + (heroBackdrop || "");
  useEffect(() => {
    let active = true;
    const imageId = (url?: string) => (url || "").split("?")[0].split("/").pop();
    const excluded = new Set([imageId(heroBackdrop), imageId(item.backdrop_path), imageId(customBackdrop)]);
    const manual = DETAIL_STILL_OVERRIDES[franchiseType + ":" + item.id];
    const override = manual?.startsWith("/") ? "https://image.tmdb.org/t/p/original" + manual : manual;
    void fetchTmdbBackdrops(item).then(candidates => {
      if (active) setDetailArtwork({key:detailArtworkKey, urls:[...new Set([...(override ? [override] : []), ...candidates])].filter(url => !excluded.has(imageId(url))), index:0});
    });
    return () => { active = false; };
  }, [detailArtworkKey, franchiseType, item.id, item.type, item.media_type, item.backdrop_path, customBackdrop, heroBackdrop]);
  const detailBackdrop = detailArtwork?.key === detailArtworkKey ? detailArtwork.urls[detailArtwork.index] : undefined;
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
  const toneKey = "art-tone-v22:"+heroBackdrop+":"+ambientPoster;
  const [artTone, setArtTone] = useState<{key:string;color:string} | null>(null);
  const readTone = (key:string) => {
    try { const color = localStorage.getItem(key); return color && /^#[0-9a-f]{6}$/i.test(color) ? color : null; } catch { return null; }
  };
  const pageTone = softenAmbientSurface((artTone?.key === toneKey ? artTone.color : readTone(toneKey)) || "#141414");
  useEffect(() => {
    if (readTone(toneKey)) return;
    let active = true;
    void (async()=>{
      const color=await analyzeAmbientArtwork(heroBackdrop, true, {heightOffset:-70, yOffset:35, focus: Number.parseFloat(BACKDROP_FOCUS[`${franchiseType}:${item.id}`]?.split(" ")[1] || "20")/100})||await analyzeAmbientArtwork(ambientPoster, true)||"#141414";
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
  useEffect(()=>{const el=castRail.current;if(!el)return;const sync=()=>syncCastEdges(el);sync();const observer=new ResizeObserver(sync);observer.observe(el);return()=>observer.disconnect();},[castMembers,person,item.id]);
  const crewMembers = item.crew?.length ? item.crew : extraCredits?.key === creditsKey ? extraCredits.item.crew : undefined;
  const principalCredits = new Map<number,{id:number;name:string;profile_path?:string;jobs:string[]}>();
  const principalJobs = ["Director","Creator","Screenplay","Story","Writer","Teleplay","Novel","Original Story","Characters"];
  for (const credit of [...(item.crew || []), ...(extraCredits?.key === creditsKey ? extraCredits.item.crew || [] : [])]) {
    const job = principalJobs.find(role=>role.toLowerCase()===credit.job?.trim().toLowerCase());
    if (!job || !credit.id || !credit.name) continue;
    const entry = principalCredits.get(credit.id) || {id:credit.id,name:credit.name,profile_path:credit.profile_path,jobs:[]};
    if (!entry.jobs.includes(job)) entry.jobs.push(job);
    principalCredits.set(credit.id,entry);
  }
  const principalPeople = Array.from(principalCredits.values()).map(entry=>({...entry,jobs:entry.jobs.sort((a,b)=>principalJobs.indexOf(a)-principalJobs.indexOf(b))})).sort((a,b)=>principalJobs.indexOf(a.jobs[0])-principalJobs.indexOf(b.jobs[0]));
  const [creditPortraits, setCreditPortraits] = useState<Record<number,string>>({});
  const missingPortraitIds = [...new Set([...(castMembers || []), ...(castOpen ? crewMembers || [] : [])].filter(p => p.id > 0 && !p.profile_path).map(p => p.id))].join(",");
  useEffect(() => {
    if (!missingPortraitIds) return;
    const controller = new AbortController();
    const ids = missingPortraitIds.split(",").map(Number);
    const resolvePortrait = async (id: number) => {
      const key = "art-credit-portrait-v1:" + id;
      let url = "";
      try { url = localStorage.getItem(key) || ""; } catch {}
      if (!url) {
        try {
          const response = await fetch(API_BASE_URL + "/api/person?id=" + id + "&v=5", {signal:controller.signal});
          if (!response.ok) return;
          const data = await response.json();
          if (typeof data.profile_path !== "string" || !data.profile_path) return;
          url = data.profile_path.startsWith("/") ? "https://image.tmdb.org/t/p/w500" + data.profile_path : data.profile_path;
          try { localStorage.setItem(key,url); } catch {}
        } catch { return; }
      }
      if (!controller.signal.aborted) setCreditPortraits(prev => prev[id] === url ? prev : {...prev,[id]:url});
    };
    let next = 0;
    const run = async () => { while (!controller.signal.aborted && next < ids.length) await resolvePortrait(ids[next++]); };
    void Promise.all(Array.from({length:Math.min(3,ids.length)},run));
    return () => controller.abort();
  }, [missingPortraitIds]);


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
    setProfile(null); setPersonError(false); setPortfolioRole("Actor"); setPortfolioSort("popular"); setPortfolioPeriod("all");
    window.scrollTo(0,0);
    const load = async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (controller.signal.aborted) return;
        try {
          const r = await fetch(API_BASE_URL + "/api/person?id=" + person.id + "&v=6", {signal:controller.signal, cache:"no-cache"});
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
  const [seasonNumber, setSeasonNumber] = useState(1);
  const episodeRail = useRef<HTMLDivElement>(null);
  const seasonRail = useRef<HTMLDivElement>(null);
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
  const budget = Number(item.budget) >= 1000 ? (expandedStyle) ? "$"+new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(Number(item.budget)) : formatMoney(item.budget) : null;
  const citizenKane = !isSeries && item.id === 15;
  const revenue = citizenKane ? "$1.97M" : Number(item.revenue) >= 1000 ? (expandedStyle) ? "$"+new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(Number(item.revenue)) : formatMoney(item.revenue) : null;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [item.id]);

  const play = () => {
    if (isSeries) onPlay(item, 1, 1);
    else onPlay(item);
  };

  const portfolioRoles = profile?.roles || [];
  const activeRole = portfolioRoles.includes(portfolioRole) ? portfolioRole : portfolioRoles[0] || "Actor";
  const roleGroups = profile?.groups || [];
  const rawPortfolioItems = roleGroups.find(g=>g.title===activeRole)?.items || (activeRole==="Actor" ? roleGroups.filter(g=>g.title==="Movies" || g.title==="Shows").flatMap(g=>g.items) : activeRole==="Voice" ? roleGroups.find(g=>g.title==="Voice Acting")?.items || [] : []);
  const portfolioItems = rawPortfolioItems.filter(x => {
    if (!x.poster_path?.trim() || unavailablePosters.has((x.media_type||x.type)+":"+x.id+":"+x.poster_path)) return false;
    if (activeRole === "Actor" && x.media_type === "tv" && x.genres?.some(g => /^(talk|reality|news|talk show|reality tv)$/i.test(g))) return false;
    if (portfolioPeriod === "all") return true;
    if (!x.release_date || !/^\d{4}-\d{2}-\d{2}$/.test(x.release_date)) return false;
    const released = new Date(x.release_date + "T00:00:00");
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (portfolioPeriod === "week") start.setDate(start.getDate() - (start.getDay()+6)%7);
    else if (portfolioPeriod === "month") start.setDate(1);
    else if (portfolioPeriod === "year") start.setMonth(0,1);
    return released >= start && released <= now;
  }).sort((a,b) => portfolioSort === "rating" ? (b.vote_average || 0)-(a.vote_average || 0) : portfolioSort === "new" ? (b.release_date || "").localeCompare(a.release_date || "") : portfolioSort === "old" ? (a.release_date || "9999").localeCompare(b.release_date || "9999") : 0);
  if (person) return (
    <div className="min-h-screen bg-[#E9E9E9] art-person-page">
      <section className="relative bg-white pb-5 pt-8 sm:pt-10">
        <div className="mx-auto grid grid-cols-1 items-start justify-items-center gap-6 sm:grid-cols-[240px_minmax(0,450px)] sm:justify-items-stretch sm:gap-[50px]" style={{width:"var(--catalog-width)",maxWidth:"calc(100vw - 32px)"}} data-layout="person-biography">
          <div className="flex w-full max-w-[240px] shrink-0 flex-col items-center">
          <div className="flex h-[285px] w-full shrink-0 items-center justify-center overflow-hidden bg-transparent text-4xl">{(profile?.profile_path || person.profile_path) ? <img src={profile?.profile_path || person.profile_path} alt={person.name} className="h-full w-full object-cover object-[center_20%]"/> : person.name[0]}</div>

          </div>
          <div className="flex min-h-[285px] min-w-0 w-full flex-col text-center sm:h-[285px] sm:text-left"><h1 className="text-[32px] sm:text-[40px] font-[500] uppercase leading-[1.15] text-[#666666]">{profile?.name || person.name}</h1>
            {(profile?.roles?.length || profile?.known_for_department) ? <div className="mt-2 flex flex-wrap justify-center gap-y-1 text-[14px] font-normal uppercase text-[#666666] sm:justify-start sm:flex-nowrap sm:overflow-x-auto sm:whitespace-nowrap [&::-webkit-scrollbar]:hidden">{(profile.roles?.length ? [...profile.roles].sort((a,b)=>{const rank=(r:string)=>r==="Actor"?0:r==="Voice"?1:2;return rank(a)-rank(b)}) : [profile.known_for_department === "Acting" ? "Actor" : profile.known_for_department === "Directing" ? "Director" : profile.known_for_department]).filter(Boolean).map((role,i)=><button type="button" key={role} aria-pressed={activeRole===role} onClick={()=>setPortfolioRole(role || "Actor")} className={(i ? "border-l border-[#ccc] px-[10px]" : "pr-[10px]")+" shrink-0 leading-[18px] "+(activeRole===role ? "underline underline-offset-4 text-[#555]" : "hover:text-[#222]")}>{role?.toUpperCase()}</button>)}</div> : null}
            <div className="mt-6 w-full min-h-0 text-left sm:flex-1 sm:overflow-y-auto">
              {profile ? <>
          <dl aria-label="Personal information" className="grid grid-cols-[minmax(100px,140px)_minmax(0,1fr)] gap-x-5 gap-y-1 text-sm">
            {[
              ["Career", profile.known_for_department === "Acting" ? "Actor" : profile.known_for_department],
              ["Date of Birth", displayDate(profile.birthday)],
              ["Place of Birth", profile.place_of_birth],
              ["Date of Death", displayDate(profile.deathday)],
              ["Age", (() => { if (!profile.birthday) return null; const b = new Date(profile.birthday+"T00:00:00"); const d = profile.deathday ? new Date(profile.deathday+"T00:00:00") : new Date(); const age = d.getFullYear()-b.getFullYear()-(d.getMonth()<b.getMonth() || (d.getMonth()===b.getMonth() && d.getDate()<b.getDate()) ? 1 : 0); return Number.isFinite(age) && age>=0 ? String(age) : null; })()],
            ].filter(([,value]) => Boolean(value)).map(([label,value]) => <div key={label} className="contents"><dt className="font-semibold">{label}</dt><dd className="break-words text-zinc-600">{value}</dd></div>)}
          </dl>
              </> : <p className="text-sm text-zinc-600">{personError ? "Personal information unavailable." : "Loading…"}</p>}
              {personError && <button type="button" onClick={() => setPersonRetry(v => v + 1)} className="mt-2 text-sm underline">{t("Retry")}</button>}
            </div>
          <div className="mt-auto flex w-full items-center justify-start gap-[18px] empty:hidden shrink-0 pb-[3px]">
            {([
              ["facebook","Facebook","https://www.facebook.com/","M2 2h20v20h-7v-8h3l.5-3H15V9c0-1 .5-1.5 1.5-1.5H19V4.8h-3c-3 0-4.5 1.7-4.5 4.5V11H9v3h2.5v8H2Z"],
              ["twitter","X","https://x.com/","M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-4.9-7.4L5.5 22H2.3l8.2-9.4L.8 2h6.5l4.5 6.8L18.9 2ZM17.8 20h1.7L6.2 4H4.4L17.8 20Z"],
              ["instagram","Instagram","https://www.instagram.com/","M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5Zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm5.5-3a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z"],
              ["tiktok","TikTok","https://www.tiktok.com/@","M14 2h4c0 3 2 5 5 5v4c-2 0-4-.6-5-1.6V17a7 7 0 1 1-7-7v4a3 3 0 1 0 3 3Z"]
            ] as const).map(([key,label,base,path])=>{
              const handle=profile?.social?.[key]?.trim().replace(/^@/,"");
              if(!handle || !/^[a-zA-Z0-9_.-]+$/.test(handle)) return null;
              return <a key={key} href={base+encodeURIComponent(handle)} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className="text-[#888888] transition-opacity hover:opacity-60"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d={path}/></svg></a>;
            })}
          </div>
          </div>
        </div>
      </section>
      <div className="mx-auto space-y-10 py-10" style={{width:"var(--catalog-width)",maxWidth:"calc(100vw - 32px)"}}>

        <section aria-label={activeRole+" filmography"}>
          <h2 className="mb-2 text-lg font-semibold">{activeRole}</h2>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500"><p>{profile ? portfolioItems.length+" titles" : personError ? "Portfolio unavailable." : "Loading…"}</p><div className="flex items-center gap-2"><span>Sort by:</span><select aria-label="Sort by" value={portfolioSort} onChange={e=>setPortfolioSort(e.target.value)} className="bg-transparent text-[#626262]"><option value="popular">Most Popular</option><option value="rating">Highest Rated</option><option value="new">Newest First</option><option value="old">Oldest First</option></select><select aria-label="Release period" title="Filter by release date" value={portfolioPeriod} onChange={e=>setPortfolioPeriod(e.target.value)} className="bg-transparent text-[#626262]"><option value="all">All Time</option><option value="week">This Week</option><option value="month">This Month</option><option value="year">This Year</option></select></div></div>
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-5 lg:grid-cols-8">
            {portfolioItems.map(x => <button key={(x.media_type||x.type)+":"+x.id} type="button" onClick={() => openCredit(x)} className="art-portrait-frame overflow-hidden text-left" title={x.title}><CreditPoster item={x} onUnavailable={()=>setUnavailablePosters(prev=>new Set(prev).add((x.media_type||x.type)+":"+x.id+":"+x.poster_path))}/><span className="sr-only">{x.title}</span></button>)}
          </div>
        </section>
      </div>
    </div>
  );
  return (
    <div data-godfather-hero={godfatherHero ? "true" : undefined} data-detail-style={expandedStyle ? "2" : "1"} data-film={expandedStyle ? "2001" : undefined} className="movie-detail-page w-full flex-1 text-[#e5e9ed]" style={{background: "var(--ambient-bg)", transition:"background-color 350ms ease"}}>
      <style>{`body:has(.movie-detail-page), #root:has(.movie-detail-page) { background: ${pageTone}; --film-header-tone: ${pageTone}; --page-bg: ${pageTone}; --ambient-bg: var(--page-bg); --film-accent: ${accentColor}; } ${HERO_ART_CSS} .movie-detail-page button:hover:not(:disabled) { color: var(--film-accent); } .movie-detail-page button[aria-pressed="true"] > span:first-child { color: var(--film-accent); border-color: var(--film-accent); } .movie-detail-page #film-collection button[aria-current="page"] { background: color-mix(in srgb, var(--film-accent) 14%, transparent); color: var(--film-accent); } .movie-detail-page #film-collection button:hover:not(:disabled) { background: color-mix(in srgb, var(--film-accent) 9%, transparent); } .movie-detail-information { color: #e5e9ed; } .movie-detail-information :is([class*="text-[#171719]"], [class*="text-[#202024]"], [class*="text-[#252529]"], [class*="text-[#1d1d1f]"]) { color: #e5e9ed; } .movie-detail-information :is([class*="text-[#66666b]"], [class*="text-[#55555b]"], [class*="text-[#44444a]"], [class*="text-[#77777d]"], [class*="text-zinc-500"]) { color: #aabbcc; } .movie-detail-information [class*="border-[#e5e5ea]"] { border-color: rgba(255,255,255,.15); }`}</style>
      {!expandedStyle && <style>{`[data-detail-style="1"] .art-watch-minimal.art-watch-minimal { background:transparent !important; border:1px solid white !important; width:auto !important; height:auto !important; min-height:32px; padding:6px 13px; font-size:12px; } [data-detail-style="1"] .art-watch-minimal.art-watch-minimal:hover { background:#ffffff20 !important; } [data-detail-style="1"] .detail-hero-shell [class*="bg-black/45"] { background:#ffffff1f; } [data-detail-style="1"] #film-collection button { padding:0; }`}</style>}
      {expandedStyle && <style>{`@import url('https://fonts.googleapis.com/css2?family=Jost:wght@500&display=swap');
[data-film="2001"] :is(h2,h3) { font-family:Jost,sans-serif; text-transform:uppercase; letter-spacing:.18em; font-weight:500; }
[data-film="2001"] .detail-hero-shell { min-height:calc(100vh - 70px) !important; min-height:calc(100svh - 70px) !important; }
[data-film="2001"] .cinematic-art { width:70% !important; left:auto !important; right:0 !important; mask-image:linear-gradient(to right,transparent 0%,#000 38%) !important; -webkit-mask-image:linear-gradient(to right,transparent 0%,#000 38%) !important; }
[data-film="2001"] .cinematic-art img { object-position:var(--hero-focus, center 20%) !important; }
[data-film="2001"] .detail-hero-shell > div[aria-hidden="true"] { background:linear-gradient(to top,var(--ambient-bg) 0%,color-mix(in srgb,var(--ambient-bg) 65%,transparent) 24%,transparent 60%),linear-gradient(to right,var(--ambient-bg) 0%,color-mix(in srgb,var(--ambient-bg) 80%,transparent) 25%,transparent 62%) !important; }
[data-film="2001"] .detail-hero-shell .art-film-meta { color:#CDC1BA !important; }
[data-film="2001"] .detail-hero-shell .art-film-description { color:#E6DDD7 !important; }
[data-film="2001"] #film-collection button[aria-current="page"] > span { padding-inline:0; }
[data-film="2001"] #film-collection button[aria-current="page"] > span:last-child { padding-bottom:0; }
[data-film="2001"] .odyssey-rating-name { color:#CDC1BA; width:44px; justify-content:center; }
[data-film="2001"] .odyssey-rating-name img { width:20px; height:20px; }
[data-film="2001"] .odyssey-rating-scores > div { min-width:64px; }
[data-film="2001"] .detail-hero-shell .art-watch-minimal.art-watch-minimal { background:#B88A25 !important; border-color:#B88A25 !important; min-height:44px; padding:0 24px; font-weight:600; }
[data-film="2001"] .detail-hero-shell .art-watch-minimal.art-watch-minimal:hover { background:#A4781D !important; border-color:#A4781D !important; }
[data-film="2001"] .detail-hero-shell .art-film-meta button { color:inherit; }
[data-film="2001"] .odyssey-ratings { display:flex; flex-wrap:wrap; gap:24px; max-width:100%; padding-bottom:0; }
[data-film="2001"] .odyssey-rating-group + .odyssey-rating-group { border-left:1px solid #ffffff40; padding-left:24px; }
[data-film="2001"] .odyssey-rating-label { font-family:Jost,sans-serif; font-size:12px; font-weight:600; letter-spacing:.22em; margin-bottom:8px; }
[data-film="2001"] .odyssey-rating-scores { display:flex; flex-wrap:wrap; gap:18px; }
[data-film="2001"] .odyssey-rating-number { font-size:26px; font-weight:600; line-height:1.15; white-space:nowrap; }
[data-film="2001"] .odyssey-rating-number small { font-size:14px; }
[data-film="2001"] .odyssey-rating-name { font-size:12px; margin-top:5px; color:#fff; }
@media(max-width:1023px) { [data-film="2001"] .odyssey-ratings { align-self:flex-start; gap:16px; } [data-film="2001"] .odyssey-rating-group + .odyssey-rating-group { border:0; padding-left:0; } [data-film="2001"] .odyssey-rating-scores { gap:16px; } }
[data-film="2001"] .detail-hero-shell button[aria-expanded] { border-radius:9999px !important; }
[data-film="2001"] .odyssey-rating-name { cursor:help; }
[data-film="2001"] .odyssey-rating-scores { gap:24px; }
[data-film="2001"] .odyssey-rating-scores > div { min-width:0; width:max-content; }
[data-film="2001"] .odyssey-rating-name { width:100%; height:18px; justify-content:flex-start; align-items:flex-start; margin-top:6px; }
[data-film="2001"] .odyssey-rating-name[aria-label="Rotten Tomatoes"] > span { font-size:18px; line-height:18px; }
[data-film="2001"] .odyssey-rating-name[aria-label="Metacritic"] img { height:18px; width:18px; }
[data-film="2001"] .odyssey-rating-name[aria-label="IMDb"] > span { height:17px; line-height:17px; }
[data-film="2001"] .odyssey-rating-name[aria-label="Letterboxd"] > span { height:14px; }
[data-film="2001"] .odyssey-rating-name[aria-label="Letterboxd"] > span > span { height:14px; width:14px; }
[data-film="2001"] .odyssey-rating-scores > div { display:flex; flex-direction:row-reverse; align-items:center; gap:8px; }
[data-film="2001"] .odyssey-rating-scores .odyssey-rating-name { width:auto; flex:none; margin-top:0; align-items:center; }
[data-film="2001"] #film-collection > .grid { margin-left:-8px; }
@media(min-width:1024px) { [data-film="2001"] .odyssey-ratings { margin-right:0; } }
@media(max-width:767px) { [data-film="2001"] .detail-hero-shell { min-height:100svh !important; } [data-film="2001"] .cinematic-art { width:100% !important; mask-image:none !important; -webkit-mask-image:none !important; } }`}</style>}
      {godfatherHero && <style>{`@media(min-width:768px){[data-godfather-hero="true"] .cinematic-art {width:100% !important;left:0 !important;mask-image:none !important;-webkit-mask-image:none !important;} [data-godfather-hero="true"] .cinematic-art img {object-position:center center !important;} [data-godfather-hero="true"] .detail-hero-shell > div[aria-hidden="true"] {background:linear-gradient(to top,var(--ambient-bg),transparent 65%),linear-gradient(to right,var(--ambient-bg),transparent 62%) !important;}}`}</style>}
      {expandedStyle && !isSeries && franchiseType === "movie" && item.id === 238 && <style>{`@media(min-width:768px){[data-godfather-hero="true"] .detail-hero-shell {min-height:100vh !important;min-height:100svh !important;} [data-godfather-hero="true"] .cinematic-art img {object-position:var(--hero-focus, center 20%) !important;}}`}</style>}
      {/* Cinematic title hero: only this area uses a dark image overlay. */}
      <div className="relative w-full overflow-hidden" style={{width:"100%"}}>
      <section className="detail-hero-shell cinematic-hero relative flex items-stretch" style={{minHeight:`calc(${HERO_HEIGHT} - 70px)`}}>
        <div className="pointer-events-none absolute inset-y-0 right-0 z-0 cinematic-art">
          {heroBackdrop && (
            <img
              src={heroBackdrop}
              alt=""
              className="block h-full w-full object-cover"
              style={{objectPosition: `50% calc(${BACKDROP_FOCUS[`${franchiseType}:${item.id}`]?.split(" ")[1] || "20%"} + 35px)`}}
              loading="eager"
              decoding="async"
            />
          )}
        </div>


        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1]" style={{background:HERO_BOTTOM}} />
        <div className="relative z-10 mx-auto flex flex-col items-start gap-4 lg:flex-row lg:items-stretch lg:justify-between" style={{width:"var(--catalog-width)",maxWidth:"calc(100vw - 32px)",paddingBottom:"28px",paddingTop:"calc(56px + 24px)"}}>
          <div className="flex w-full max-w-[720px] flex-col justify-end lg:w-[50%]">
<HeroDetailCopy compactDetail {...{item,heroLogo,darkLogo,year,runtime,ratings: ratings,isSeries,overviewOpen,setOverviewOpen,directors,setPerson,t,play,signedIn,isWatchlisted,onToggleWatchlist,watched,toggleWatched}} />




          </div>
          
        </div>
      </section>
      </div>

      {(
        <section aria-label="Cast and crew" className="group/cast relative z-10 mx-auto overflow-visible pb-2 pt-4" style={{width:"var(--catalog-width)",maxWidth:"calc(100vw - 32px)",background:"transparent",color:"#e5e9ed"}}>
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-white">{t("Cast & Crew")}</h2>
          </div>
          {!(castMembers?.length || crewMembers?.length) && <div className="py-4 text-sm text-[#aabbcc]">{creditsLoading ? "Loading cast…" : <>Cast information is temporarily unavailable. <button type="button" className="underline" onClick={() => void loadCredits().catch(() => {})}>{t("Retry")}</button></>}</div>}
          {castOpen && createPortal(
            <div role="dialog" aria-modal="true" aria-label="Cast and crew" className="fixed inset-0 z-[9999] overflow-y-auto text-white backdrop-blur-2xl" style={{background:`linear-gradient(180deg, ${pageTone}e8, #171719f2)`}} onClick={e => { if (e.target === e.currentTarget) setCastOpen(false); }}>
              <div className="mx-auto w-full max-w-[1400px] px-5 pb-12 pt-6">
                <div className="mb-8 flex items-center justify-between gap-4"><h2 className="text-2xl font-semibold">{t("Cast & Crew")}</h2><button ref={castCloseRef} type="button" aria-label="Close cast and crew" onClick={() => setCastOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-2xl hover:bg-white/25">×</button></div>
                {[{title:t("Cast"),members:(castMembers || []).map(p => ({...p,profile_path:p.profile_path || creditPortraits[p.id],role:p.character}))},{title:t("Crew"),members:(crewMembers || []).map(p => ({...p,profile_path:p.profile_path || creditPortraits[p.id],role:p.job}))}].filter(group => group.members.length > 0).map(group => (
                <section key={group.title} className="mb-9" aria-label={group.title}>
                <h3 className="mb-4 text-lg font-semibold">{group.title}</h3>
                <div className="grid grid-cols-3 gap-x-5 gap-y-5 sm:grid-cols-4 lg:grid-cols-8">
                  {group.members.filter((p,i,a)=>a.findIndex(q=>q.id===p.id && q.role===p.role)===i).map(p => (
                    <button key={`${p.id}:${p.role}`} type="button" onClick={() => {setCastOpen(false);setPerson(p);}} className="mx-auto w-full max-w-[136px] min-w-0 text-left transition-transform duration-200 hover:scale-[1.04] focus-visible:scale-[1.04]">
                      <div className="relative mx-auto aspect-[2/3] w-full max-w-[136px] overflow-hidden rounded-[6px] bg-transparent">{p.profile_path ? <img src={p.profile_path.startsWith("/") ? "https://image.tmdb.org/t/p/w500"+p.profile_path : p.profile_path} alt={p.name} loading="lazy" className="absolute inset-0 h-full w-full object-contain object-center [filter:grayscale(1)_sepia(.12)_brightness(.92)] transition-[filter] duration-300 hover:[filter:none]"/> : <svg viewBox="0 0 64 64" className="h-full w-full bg-white/5 p-[22%] text-white/35" fill="currentColor" aria-hidden="true"><circle cx="32" cy="20" r="12"/><path d="M8 60v-7a24 24 0 0 1 48 0v7z"/></svg>}</div>
                      <span className="mt-2 line-clamp-2 break-words text-[15px] font-semibold leading-5" title={p.name}>{p.name}</span>{group.title===t("Crew") && p.role && <span className="block text-[13px] text-white/70">{p.role}</span>}
                    </button>
                  ))}
                </div>
                </section>))}
              </div>
            </div>, document.body)}
          <div className="group/cast relative [container-type:inline-size]"><div ref={castRail} onScroll={e=>syncCastEdges(e.currentTarget)} className="flex gap-5 overflow-x-auto py-2 scrollbar-none snap-x snap-mandatory" style={{WebkitMaskImage:castEdges.right?"linear-gradient(to right, black 92%, transparent 99%)":"none",maskImage:castEdges.right?"linear-gradient(to right, black 92%, transparent 99%)":"none"}}>
            {(castMembers || []).map(p => ({...p,profile_path:p.profile_path || creditPortraits[p.id],role:p.character})).filter((p,i,a)=>a.findIndex(q=>q.id===p.id)===i).map(p => (
              <button type="button" key={p.id} onClick={() => setPerson(p)} data-cast-card className="w-[calc((100%_-_40px)/3.3)] max-w-[136px] shrink-0 snap-start self-start text-left transition-transform duration-200 hover:scale-[1.04] focus-visible:scale-[1.04] sm:w-[calc((100%_-_80px)/5.3)] lg:w-[calc((100%_-_140px)/8.3)]">
                <div className="mx-auto flex aspect-[2/3] w-full max-w-[136px] items-center justify-center overflow-hidden rounded-[6px] bg-transparent text-3xl text-white/60">{p.profile_path ? <img src={p.profile_path.startsWith("/") ? "https://image.tmdb.org/t/p/w500"+p.profile_path : p.profile_path.replace(/(image\.tmdb\.org\/t\/p\/)w(?:185|342)\//, "$1w500/")} alt={p.name} loading="lazy" decoding="async" className="h-full w-full object-contain object-center [filter:grayscale(1)_sepia(.12)_brightness(.92)] transition-[filter] duration-300 hover:[filter:none]"/> : <svg viewBox="0 0 64 64" className="h-full w-full bg-white/5 p-[22%] text-white/35" fill="currentColor" aria-hidden="true"><circle cx="32" cy="20" r="12"/><path d="M8 60v-7a24 24 0 0 1 48 0v7z"/></svg>}</div>
                <span data-cast-caption className="mt-2 line-clamp-2 break-words text-[16px] font-medium normal-case leading-5 text-white/95" title={p.name}>{p.name}</span>
                {(expandedStyle) && p.role && <span data-cast-caption className="mt-1 block text-[13px] leading-4 text-white/70">{p.role}</span>}
              </button>
            ))}
          </div>
        {<>{castEdges.left && <button type="button" aria-label="Previous cast" onClick={()=>castRail.current?.scrollBy({left:-(castRail.current?.clientWidth||0),behavior:"smooth"})} className="absolute left-2 top-[calc(8px+min(102px,(100cqw_-_40px)/4.4))] sm:top-[calc(8px+min(102px,(100cqw_-_80px)/7.0667))] lg:top-[calc(8px+min(102px,(100cqw_-_140px)/11.0667))] z-10 hidden h-14 w-6 -translate-y-1/2 items-center justify-center rounded-md bg-black/55 text-white/90 opacity-80 transition-opacity hover:bg-white/25 hover:opacity-100 focus-visible:opacity-100 group-hover/cast:opacity-100 lg:flex"><ChevronLeft size={24}/></button>}{castEdges.right && <button type="button" aria-label="Next cast" onClick={()=>castRail.current?.scrollBy({left:castRail.current?.clientWidth||0,behavior:"smooth"})} className="absolute right-2 top-[calc(8px+min(102px,(100cqw_-_40px)/4.4))] sm:top-[calc(8px+min(102px,(100cqw_-_80px)/7.0667))] lg:top-[calc(8px+min(102px,(100cqw_-_140px)/11.0667))] z-10 hidden h-14 w-6 -translate-y-1/2 items-center justify-center rounded-md bg-black/55 text-white/90 opacity-80 transition-opacity hover:bg-white/25 hover:opacity-100 focus-visible:opacity-100 group-hover/cast:opacity-100 lg:flex"><ChevronRight size={24}/></button>}</>}
        </div></section>
      )}

      <div className="movie-detail-information mx-auto space-y-12 pb-20 pt-10" style={{width:"var(--catalog-width)",maxWidth:"calc(100vw - 32px)"}}>

        {isSeries && seasons.length > 0 && (
          <section aria-label="Seasons and episodes">
            <h2 className="mb-3 text-xl font-semibold text-white">{seasons.length} {seasons.length === 1 ? "Season" : "Seasons"}</h2>
            <div className="group/seasons relative mb-8">
              <div ref={seasonRail} className="flex snap-x snap-mandatory gap-4 overflow-x-auto scrollbar-none py-1">
                {seasons.map(season => (
                  <button key={season.season_number} type="button" aria-pressed={selectedSeason?.season_number === season.season_number} onClick={()=>setSeasonNumber(season.season_number)} className="w-[44%] shrink-0 snap-start text-left sm:w-[calc((100%_-_48px)/4)] lg:w-[calc((100%_-_80px)/6)]">
                    <div className={`relative aspect-[2/3] art-portrait-frame overflow-hidden bg-white/10 ring-inset transition ${selectedSeason?.season_number === season.season_number ? "ring-2 ring-white" : "hover:ring-2 hover:ring-white/50"}`}>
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
          <div className={`grid isolate min-w-0 self-start items-stretch overflow-hidden rounded-xl [background-color:var(--detail-card-bg)] ${detailBackdrop ? "md:grid-cols-2" : item.poster_path ? "grid-cols-[minmax(0,1fr)_minmax(0,3fr)]" : ""}`} style={{"--detail-card-bg":"color-mix(in srgb, var(--ambient-bg) 95%, white 5%)"} as React.CSSProperties}>
          {!detailBackdrop && item.poster_path && <div className="flex min-w-0 items-start p-3 sm:p-5"><img src={item.poster_path.startsWith("/") ? "https://image.tmdb.org/t/p/w500"+item.poster_path : item.poster_path} alt={item.title} loading="lazy" className="h-auto w-full max-w-[180px] rounded-md object-contain" /></div>}
          <div className="flex min-w-0 flex-col self-stretch p-5 sm:p-6">
          {expandedStyle && <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-2 self-start text-white" aria-label="Film ratings">
            {[
              {name:"Rotten Tomatoes",value:ratings?.critics,suffix:"%"},
              {name:"Metacritic",value:ratings?.metacritic,suffix:"/100"},
              {name:"IMDb",value:ratings?.rating?.toFixed(1),suffix:"/10"},
              {name:"Letterboxd",value:ratings?.letterboxd?.toFixed(1),suffix:"/5"}
            ].map(score=><div key={score.name} className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap" title={score.name}><span className="inline-flex h-6 items-center" aria-label={score.name}>{score.name === "Letterboxd" ? <span aria-hidden="true" className="inline-flex h-4 items-center gap-[1px]"><span className="h-3.5 w-3.5 rounded-full bg-[#ff8000]"/><span className="h-3.5 w-3.5 rounded-full bg-[#00e054]"/><span className="h-3.5 w-3.5 rounded-full bg-[#40bcf4]"/></span> : score.name === "TMDB" ? <svg aria-hidden="true" viewBox="0 0 32 18" className="h-6 w-10"><text x="0" y="8" fill="#90cea1" fontSize="8" fontWeight="800">TM</text><rect x="15" y="2" width="16" height="5" rx="2.5" fill="#01b4e4"/><rect x="0" y="10" width="16" height="5" rx="2.5" fill="#90cea1"/><text x="18" y="16" fill="#01b4e4" fontSize="8" fontWeight="800">DB</text></svg> : score.name === "IMDb" ? <span className="rounded-[2px] bg-[#f5c518] px-1 text-[12px] font-black text-black">IMDb</span> : score.name === "Kinopoisk" ? <span className="text-[14px] font-bold text-[#ff6600]">КП</span> : score.name === "Metacritic" ? <img src="https://www.metacritic.com/a/img/favicon.svg" alt="Metacritic" className="h-6 w-6 object-contain"/> : <span aria-hidden="true" className="text-xl">{(ratings?.critics ?? 0)>=60?"🍅":"✳️"}</span>}</span><span className="text-[24px] font-semibold leading-none">{score.value ?? "—"}{score.value != null && <small className="text-[13px]">{score.suffix}</small>}</span></div>)}
          </div>}
            {(!expandedStyle) && <div aria-label="Details and ratings" className="mb-5 flex w-full flex-wrap items-center justify-start gap-x-6 gap-y-3 text-[20px] font-semibold text-white/95">
              {ratings?.letterboxd != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title={`Letterboxd ${ratings.letterboxd.toFixed(1)}/5`}><span aria-hidden="true" className="inline-flex h-4 items-center gap-[1px]"><span className="h-3.5 w-3.5 rounded-full bg-[#ff8000]"/><span className="h-3.5 w-3.5 rounded-full bg-[#00e054]"/><span className="h-3.5 w-3.5 rounded-full bg-[#40bcf4]"/></span>{ratings.letterboxd.toFixed(1)}/5</span>}
              {kpRating != null ? <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap" title={`Kinopoisk ${kpRating.rating.toFixed(1)}/10${kpRating.votes != null ? ` · ${kpRating.votes.toLocaleString("en-US")} votes` : ""}`}><span className="text-[12px] leading-4 font-bold text-[#ff6600]">КП</span>{kpRating.rating.toFixed(1)}{kpRating.votes != null && <span className="font-normal text-white/70">({kpRating.votes >= 1000000 ? (Math.floor(kpRating.votes / 100000) / 10).toFixed(1).replace(/\.0$/, "") + "M" : kpRating.votes >= 1000 ? Math.floor(kpRating.votes / 1000) + "K" : kpRating.votes})</span>}</span> : <span className="inline-flex items-center gap-1 whitespace-nowrap" title="Kinopoisk rating unavailable"><span className="text-[12px] font-bold text-[#ff6600]">КП</span><span className="text-white/45">—</span></span>}
              {Number.isFinite(item.vote_average) && item.vote_average > 0 && item.vote_average <= 10 && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-inherit font-semibold" title="TMDB user rating"><svg aria-hidden="true" viewBox="0 0 32 18" className="h-6 w-10"><text x="0" y="8" fill="#90cea1" fontSize="8" fontWeight="800">TM</text><rect x="15" y="2" width="16" height="5" rx="2.5" fill="#01b4e4"/><rect x="0" y="10" width="16" height="5" rx="2.5" fill="#90cea1"/><text x="18" y="16" fill="#01b4e4" fontSize="8" fontWeight="800">DB</text></svg>{item.vote_average.toFixed(1)}</span>}
              {ratings?.metacritic != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title={`Metacritic ${ratings.metacritic}/100`}><img src="https://www.metacritic.com/a/img/favicon.svg" alt="" className="h-6 w-6 object-contain" />{ratings.metacritic}</span>}
              {ratings?.critics != null && <span title="Rotten Tomatoes Tomatometer">{ratings.critics>=60?"🍅":"✳️"} {ratings.critics}%</span>}
            </div>}




            {item.tagline && (
              <p className="break-words text-sm italic text-white/70">“{item.tagline}”</p>
            )}



            <div className={`${item.tagline ? "mt-4" : ""} grid grid-cols-2 gap-x-4 gap-y-4`}>
              {[
                ...((expandedStyle) ? [[t("Budget"), budget],[t("Revenue"), revenue],[t("Language"), item.spoken_languages?.length ? item.spoken_languages.join(" · ") : item.original_language]] : [[t("Language"), item.spoken_languages?.length ? item.spoken_languages.join(" · ") : item.original_language],[t("Budget"), budget],[t("Revenue"), revenue]]),
                [t("Countries"), item.production_countries?.join(" · ")],
                [t("Release Date"), (() => {
                  const raw = item.release_date || item.first_air_date;
                  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
                  const date = new Date(raw + "T00:00:00Z");
                  return Number.isFinite(date.getTime()) ? date.toLocaleDateString("en-US", {month:"long", day:"numeric", year:"numeric", timeZone:"UTC"}) : null;
                })()],
                [t("Production"), item.production_companies?.filter(Boolean).slice(0,2).join(" · ")],
              ].filter(([,value]) => value && value !== "—").map(([label,value]) => (
                <div key={label} className="min-w-0">
                  <p className="text-[13px] text-white/70">{label}</p>
                  <p className="mt-0.5 break-words text-sm leading-5 text-[#252529]">{citizenKane && label === t("Revenue") ? <a href="https://www.boxofficemojo.com/title/tt0033467/" target="_blank" rel="noopener noreferrer" title="Box Office Mojo: reported worldwide gross, all releases ($1,973,662)" className="hover:underline">{value}</a> : value || "—"}</p>
                </div>

              ))}
            </div>

            {principalPeople.length > 0 && <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-white/15 pt-4">
              {principalPeople.map(p=><div key={p.id} className="min-w-0">
                <button type="button" onClick={()=>setPerson(p)} className="break-words text-left text-sm font-semibold text-white hover:underline">{p.name}</button>
                <p className="mt-0.5 break-words text-[13px] leading-5 text-white/70">{p.jobs.join(", ")}</p>
              </div>)}
            </div>}
            {mediaAwards?.key===awardsKey && <a href={`https://www.themoviedb.org/${awardsMediaType}/${item.id}`} target="_blank" rel="noopener noreferrer" className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/15 pt-4 text-white" title="View awards on TMDB">
              <span className="font-serif text-xl text-[#E8C477]">✦ AWARDS</span>
              <span className="text-sm">{mediaAwards.wins} Wins · {mediaAwards.nominations} Nominations</span>
              <ChevronRight size={18} className="ml-auto text-[#E8C477]" aria-hidden="true"/>
            </a>}
          </div>
          {detailBackdrop && <div className="relative order-first aspect-video min-w-0 overflow-hidden isolate [background-color:var(--detail-card-bg)] [mask-image:linear-gradient(to_bottom,#000_80%,transparent)] md:order-last md:aspect-auto md:min-h-[300px] md:[mask-image:linear-gradient(to_right,transparent,#000_20%)]" style={(expandedStyle) ? {minHeight:0} : undefined}>
            <img src={detailBackdrop} alt={item.title} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-[center_15%] mix-blend-lighten" onError={() => setDetailArtwork(current => current?.key === detailArtworkKey ? {...current, index:current.index+1} : current)} />
          </div>}
          </div>
          {franchiseParts.length > 1 && (
            <aside id="film-collection" className="min-w-0 mt-14">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xl font-semibold text-white">{franchise?.name || t("Film Collection")}</h3>
                {signedIn && <span className="text-[13px] text-white/70">{franchiseParts.filter(part=>isPartWatched(part.type || "movie",part.id)).length}/{franchiseParts.length} {t("Watched")}</span>}
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
                {franchiseParts.map((part,index) => {
                  const current=part.id===item.id && (part.type || "movie")===(isSeries?"tv":"movie");
                  const seen=isPartWatched(part.type || "movie",part.id);
                  return <button key={(part.type || "movie")+":"+part.id} type="button" aria-current={current?"page":undefined} disabled={!!part.externalUrl || !Number.isSafeInteger(part.id) || part.id<=0} title={part.externalUrl || part.id<=0 ? "Film page not yet available" : part.title} onClick={() => { if (part.externalUrl || !Number.isSafeInteger(part.id) || part.id<=0) return; if (part.id !== item.id || (part.type || "movie") !== (item.type === "tv" || item.media_type === "tv" ? "tv" : "movie")) navigate(buildMediaPath(part.type || "movie",part.id,part.title)); }} className="group/card relative flex min-w-0 flex-col items-stretch self-start rounded-xl p-2 text-left transition">
                    <div className="relative aspect-[2/3] w-full shrink-0 art-portrait-frame overflow-hidden bg-white/[.05]">
                      {part.poster_path && <img src={part.poster_path.startsWith("/")?"https://image.tmdb.org/t/p/w500"+part.poster_path:part.poster_path} alt={part.title} className="h-full w-full object-cover brightness-[.85] transition-[filter] group-hover/card:brightness-100" loading="lazy"/>}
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

        





      </div>
    </div>
  );
};
