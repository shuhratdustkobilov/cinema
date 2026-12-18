import { API_BASE_URL } from "../services/vylaApi.ts";
import { getMediaDetails } from "../services/tmdbApi.ts";
import { TitleLogo } from "./TitleLogo.tsx";
import { useLocation } from "react-router-dom";
import { useEffect, useState, useRef, type FC } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Check,
  Clapperboard,
  Play,
  LockKeyhole,
  Star,
  Globe2,
} from "lucide-react";
import { accountStorageKey, isAccountResolved } from "../services/accountAuth.ts";
import type { MediaItem } from "../types/media.ts";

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

export const MediaDetailsPage: FC<MediaDetailsPageProps> = ({
  item,
  onPlay,
  isWatchlisted,
  onToggleWatchlist,
}) => {
  const artwork = item.backdrop_path || item.poster_path;
  const [palette, setPalette] = useState<{src:string;rgb:string} | null>(null);
  useEffect(() => {
    if (!artwork) return;
    let cancelled = false;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 48; canvas.height = 32;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(image, 0, 0, 48, 32);
        const pixels = ctx.getImageData(0, 0, 48, 32).data;
        const bins = new Map<number, {r:number;g:number;b:number;weight:number}>();
        for (let i = 0; i < pixels.length; i += 4) {
          const r = pixels[i], g = pixels[i+1], b = pixels[i+2];
          const hi = Math.max(r,g,b), lo = Math.min(r,g,b);
          if (pixels[i+3] < 128 || hi < 32 || hi > 245 || hi-lo < 15) continue;
          const weight = Math.sqrt((hi-lo)/255) * Math.min(1, hi/65) * (hi > 180 ? 0.55 : 1);
          const key = (r>>5)*64+(g>>5)*8+(b>>5);
          const bin = bins.get(key) || {r:0,g:0,b:0,weight:0};
          bin.r += r*weight; bin.g += g*weight; bin.b += b*weight; bin.weight += weight;
          bins.set(key,bin);
        }
        const best = [...bins.values()].sort((a,b)=>b.weight-a.weight)[0];
        if (!best || cancelled) return;
        const channels = [best.r,best.g,best.b].map(v=>v/best.weight);
        // Preserve the artwork hue; saturated blues can be brighter than warm hues
        // at the same perceived luminance, while white text stays readable.
        const peak = Math.max(...channels);
        const luminance = 0.2126*channels[0]+0.7152*channels[1]+0.0722*channels[2];
        const scale = Math.min(1.35, 145/peak, 65/Math.max(1,luminance));
        setPalette({src:artwork,rgb:channels.map(v=>Math.round(v*scale)).join(",")});
      } catch { /* Cross-origin images may not allow pixel access. */ }
    };
    image.src = artwork;
    return () => { cancelled = true; image.onload = null; };
  }, [artwork]);
  const heroRgb = palette?.src === artwork && palette ? palette.rgb : "16,15,28";
  const [portfolioGroup, setPortfolioGroup] = useState<{title:string;items:MediaItem[]} | null>(null);
  useEffect(() => { if (!portfolioGroup) return; const close = (e: KeyboardEvent) => { if (e.key === "Escape") setPortfolioGroup(null); }; window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close); }, [portfolioGroup]);
  const location = useLocation();
  const [person, setPerson] = useState<{id:number;name:string;profile_path?:string} | null>(() => location.state?.heroPerson ?? null);
  useEffect(() => { setPerson(location.state?.heroPerson ?? null); }, [location.key]);
  const [profile, setProfile] = useState<{social?:Partial<Record<"facebook"|"twitter"|"instagram"|"tiktok",string|null>>;biography?:string;profile_path?:string;birthday?:string;deathday?:string;place_of_birth?:string;known_for_department?:string;results:MediaItem[];groups?:{title:string;items:MediaItem[]}[]} | null>(null);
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
  const [expanded, setExpanded] = useState(false);
  const [credit, setCredit] = useState<MediaItem | null>(null);
  const castRail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!person || credit) return;
    const style = document.createElement("style");
    style.textContent = "html, body { scrollbar-width: none !important; } html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; }";
    document.head.appendChild(style);
    return () => style.remove();
  }, [person, credit]);
  useEffect(() => {
    if (!person) return;
    const controller = new AbortController();
    setProfile(null); setPersonError(false); setExpanded(false);
    window.scrollTo(0,0);
    fetch(API_BASE_URL + "/api/person?id=" + person.id + "&v=4", {signal:controller.signal, cache:"no-cache"})
      .then(r => {if (!r.ok) throw Error("Unavailable"); return r.json();})
      .then(data => {if (!controller.signal.aborted) setProfile(data);})
      .catch(() => {if (!controller.signal.aborted) setPersonError(true);});
    return () => controller.abort();
  }, [person]);
  const [signedIn, setSignedIn] = useState<boolean | null>(() => isAccountResolved() ? accountStorageKey("watch") !== null : null);
  useEffect(() => {
    const refresh = () => setSignedIn(isAccountResolved() ? accountStorageKey("watch") !== null : null);
    window.addEventListener("shuhart:library-scope-changed", refresh);
    refresh();
    return () => window.removeEventListener("shuhart:library-scope-changed", refresh);
  }, []);
  const watchedKey = accountStorageKey("watched:" + (item.media_type || item.type) + ":" + item.id);
  const [watched, setWatched] = useState(false);
  const [shareStatus, setShareStatus] = useState("");
  useEffect(() => { setWatched(Boolean(watchedKey && localStorage.getItem(watchedKey) === "1")); setShareStatus(""); }, [watchedKey, item.id]);
  const toggleWatched = () => {
    if (!watchedKey) { window.dispatchEvent(new CustomEvent("shuhart:open-sign-in")); return; }
    if (watched) localStorage.removeItem(watchedKey); else localStorage.setItem(watchedKey, "1");
    setWatched(!watched);
  };
  const trailer = (item.videos || []).filter(v => v.site === "YouTube" && v.type === "Trailer" && /^[a-zA-Z0-9_-]{11}$/.test(v.key)).sort((a,b) => Number(Boolean(b.official)) - Number(Boolean(a.official)))[0];
  const isSeries = item.media_type === "tv" || item.type === "tv";
  const [seasonNumber, setSeasonNumber] = useState(1);
  const episodeRail = useRef<HTMLDivElement>(null);
  const seasons = (item.seasons || []).filter(s => s.season_number > 0);
  const selectedSeason = seasons.find(s => s.season_number === seasonNumber) || seasons[0];
  const episodes = selectedSeason?.episodes || [];
  useEffect(() => { setSeasonNumber(1); }, [item.id]);
  useEffect(() => { episodeRail.current?.scrollTo({left:0}); }, [seasonNumber, item.id]);
  const [kpRating, setKpRating] = useState<{rating:number;votes:number|null}|null>(null);
  const [heroRatings, setHeroRatings] = useState<{key:string;critics?:number;letterboxd?:number;metacritic?:number;rating?:number;votes?:number}>({key:""});
  const heroKey = (isSeries ? "tv" : "movie") + ":" + item.id;
  useEffect(() => {
    const controller = new AbortController();
    setHeroRatings({key:heroKey});
    setKpRating(null);
    const query = "?id=" + encodeURIComponent(String(item.id)) + "&type=" + (isSeries ? "tv" : "movie");
    fetch("/api/kinopoisk-rating"+query,{credentials:"same-origin",signal:controller.signal}).then(r=>r.ok?r.json():null).then(data=>{if(!controller.signal.aborted && typeof data?.rating==="number" && data.rating>0 && data.rating<=10) setKpRating({rating:data.rating,votes:Number.isSafeInteger(data.votes) && data.votes>=0 ? data.votes : null});}).catch(()=>{});
    for (const endpoint of ["rt-rating"]) {
      fetch("/api/" + endpoint + query,{signal:controller.signal,credentials:"same-origin"})
        .then(r=>r.ok?r.json():null).then(data=>{
          if(controller.signal.aborted || !data) return;
          if(data.source==="MDBList" && typeof data.critics==="number" && data.critics>=0 && data.critics<=100) setHeroRatings(prev=>({...prev,key:heroKey,critics:data.critics}));
          if(data.source==="MDBList" && typeof data.letterboxd==="number" && data.letterboxd>0 && data.letterboxd<=5) setHeroRatings(prev=>({...prev,key:heroKey,letterboxd:data.letterboxd}));
          if(data.source==="MDBList" && typeof data.metacritic==="number" && data.metacritic>=0 && data.metacritic<=100) setHeroRatings(prev=>({...prev,key:heroKey,metacritic:data.metacritic}));
          if(data.source==="MDBList" && Number.isFinite(data.rating) && (data.votes === null || Number.isFinite(data.votes))) setHeroRatings(prev=>({...prev,key:heroKey,rating:data.rating,votes:data.votes ?? undefined}));
        }).catch(()=>{});
    }
    return ()=>controller.abort();
  },[heroKey,item.id,isSeries]);
  const ratings = heroRatings.key===heroKey ? heroRatings : null;
  const starring = (item.cast || []).filter(p=>p.id && p.name).slice(0,3);
  const directors = (item.crew || []).filter(p=>p.job==="Director" && p.id && p.name).filter((p,i,all)=>all.findIndex(q=>q.id===p.id)===i).slice(0,3);
  const runtime = formatRuntime(item.runtime);
  const releaseDate = displayDate(item.release_date);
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

  if (credit) return <MediaDetailsPage item={credit} onClose={() => setCredit(null)} onPlay={onPlay} isWatchlisted={false} onToggleWatchlist={onToggleWatchlist}/>;
  if (person) return (
    <div className="min-h-screen bg-white text-[#1d1d1f]">
      <section className="relative isolate overflow-hidden bg-[#ded5d0] px-6 py-16">
        <div className="absolute inset-x-0 top-0 -z-10 h-[calc(100%+120px)] scale-125 bg-cover bg-center opacity-25 blur-[80px]" style={{backgroundImage: person.profile_path ? `url("${person.profile_path}")` : undefined}}/>
        <button type="button" onClick={() => setPerson(null)} className="absolute left-5 top-4 flex items-center gap-2 text-sm"><ArrowLeft size={18}/> Back</button>
        <div className="mx-auto flex max-w-[850px] flex-col items-center gap-8 sm:flex-row">
          <div className="relative shrink-0">
          <div className="flex h-40 w-40 shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-300 text-4xl">{(profile?.profile_path || person.profile_path) ? <img src={profile?.profile_path || person.profile_path} alt={person.name} className="h-full w-full object-cover object-[center_42%]"/> : person.name[0]}</div>
          <div className="absolute left-0 right-0 top-full mt-4 flex items-center justify-center gap-4">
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
          <div><h1 className="text-3xl font-bold">{person.name}</h1>
            <p className={expanded ? "mt-2 text-sm leading-relaxed whitespace-pre-line" : "mt-2 line-clamp-4 text-sm leading-relaxed"}>{profile?.biography || (personError ? "Biography unavailable." : profile ? "No biography available." : "Loading…")}</p>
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
              {group.items.map(x => <button key={(x.media_type||x.type)+":"+x.id} type="button" onClick={async () => setCredit(await getMediaDetails(x.id,x.type,x.media_type) || x)} className="w-[calc((100%-32px)/3)] shrink-0 overflow-hidden rounded-xl text-left sm:w-[calc((100%-64px)/5)] lg:w-[calc((100%-112px)/8)]"><img src={x.poster_path} alt={x.title} loading="lazy" className="aspect-[2/3] w-full object-cover"/><span className="sr-only">{x.title}</span></button>)}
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
            {portfolioGroup.items.map(x => <button key={(x.media_type||x.type)+":"+x.id} type="button" onClick={async () => {setPortfolioGroup(null); setCredit(await getMediaDetails(x.id,x.type,x.media_type) || x);}} className="overflow-hidden rounded-xl text-left"><img src={x.poster_path} alt={x.title} loading="lazy" className="aspect-[2/3] w-full object-cover"/><span className="sr-only">{x.title}</span></button>)}
          </div>
        </div>
      </div>}
    </div>
  );
  return (
    <div className="w-full bg-white text-[#1d1d1f]">
      {/* Cinematic title hero: only this area uses a dark image overlay. */}
      <div className="relative isolate mx-auto overflow-hidden rounded-xl ring-1 ring-inset ring-white/15" style={{backgroundColor:`rgb(${heroRgb})`,width:"min(var(--catalog-width, 78vw), 1600px)",maxWidth:"100%"}}>
      <section className="relative flex items-start" style={{minHeight:"clamp(500px, 33vw, 580px)"}}>
        <div className="absolute inset-x-0 top-0 -z-40 h-[calc(100%+120px)]" style={{background: `rgb(${heroRgb})`}} />
        <div className="absolute inset-x-0 top-0 -z-30 h-[calc(100%+120px)] overflow-hidden lg:left-[24%]">
          {item.backdrop_path && (
            <img
              src={item.backdrop_path}
              alt=""
              className="h-full w-full object-cover object-top lg:translate-x-[16%]"
              style={{maskImage:"linear-gradient(90deg, transparent 0%, black 32%, black 100%), linear-gradient(180deg, black 0%, black calc(100% - 220px), transparent 100%)",WebkitMaskImage:"linear-gradient(90deg, transparent 0%, black 32%, black 100%), linear-gradient(180deg, black 0%, black calc(100% - 220px), transparent 100%)",maskComposite:"intersect",WebkitMaskComposite:"source-in"}}
              loading="eager"
              decoding="async"
            />
          )}
        </div>
        <div className="absolute inset-x-0 top-0 -z-20 h-[calc(100%+120px)]" style={{background:`linear-gradient(90deg, rgb(${heroRgb}) 0%, rgb(${heroRgb}) 30%, rgba(${heroRgb},0.94) 36%, rgba(${heroRgb},0.55) 49%, transparent 72%)`}} />
        <div className="absolute inset-0 -z-10" style={{background:`linear-gradient(0deg, rgb(${heroRgb}) 0%, rgba(${heroRgb},0.85) 12%, rgba(${heroRgb},0.32) 30%, transparent 55%)`}} />


        <div className="relative flex w-full flex-col items-start gap-4 lg:flex-row lg:items-end lg:justify-between" style={{paddingLeft:"clamp(1.5rem, 3.35vw, 4rem)",paddingRight:"clamp(1.5rem, 3.35vw, 4rem)",paddingBottom:"40px",paddingTop:"28px"}}>
          <div className="w-full max-w-[44rem] lg:w-[49%]">
            {item.logo_path ? (
              <img
                src={item.logo_path}
                alt={item.title}
                className="mb-5 h-[100px] w-[400px] max-w-full object-contain object-left brightness-0 invert"
                loading="eager"
              />
            ) : (
              <h1 className="mb-5 max-w-[400px] text-4xl font-black leading-[0.98] tracking-[-0.045em] text-white drop-shadow-2xl">
                <TitleLogo item={item} className="max-h-[100px] max-w-full brightness-0 invert" />
              </h1>
            )}

            <div className="mb-2 flex flex-wrap items-center gap-3 text-[13px] font-semibold text-white/85">
              {item.certification && <span className="rounded-md border border-white/35 px-1.5 py-1">{item.certification}</span>}
              {year && <span>{year}</span>}
              {runtime && <span>{runtime}</span>}
              <span>{item.genres.filter(g=>g!=="Anime").slice(0,3).join(", ")}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12px] font-semibold text-white/90">
              {ratings?.rating != null && <span className="inline-flex items-center gap-1 whitespace-nowrap font-normal" title="IMDb rating and votes"><span className="text-[#f5c518]">★</span>{ratings.rating.toFixed(1)} {ratings.votes != null && <span>({new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(ratings.votes)})</span>}</span>}
            {kpRating != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title="Kinopoisk"><span className="font-bold text-[#ff6600]">КП</span>{kpRating.rating.toFixed(1)} {kpRating.votes != null && <span className="font-normal">({new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(kpRating.votes)})</span>}</span>}
              {ratings?.critics != null && <span title="Rotten Tomatoes Tomatometer">{ratings.critics>=60?"🍅":"✳️"} {ratings.critics}%</span>}
              {ratings?.letterboxd != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title="Letterboxd rating"><span aria-hidden="true" className="inline-flex gap-[1px]"><span className="h-2 w-2 rounded-full bg-[#ff8000]"/><span className="h-2 w-2 rounded-full bg-[#00e054]"/><span className="h-2 w-2 rounded-full bg-[#40bcf4]"/></span>{ratings.letterboxd.toFixed(1)}/5</span>}
            {ratings?.metacritic != null && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title="Metacritic"><span className="rounded-sm px-1 py-0.5 text-[10px] font-bold leading-none" style={{backgroundColor:ratings.metacritic>=61?"#66cc33":ratings.metacritic>=40?"#ffcc33":"#ff0000",color:"#111"}}>{ratings.metacritic}</span><span>Metacritic</span></span>}
            </div>
            <div className="mt-7 w-full max-w-[288px]">
              <button
                type="button"
                onClick={play}
                style={{ visibility: signedIn === null ? "hidden" : "visible", backgroundColor: "#ffffff", color: "#000000", transition: "none" }}
              disabled={signedIn === null}
              className="inline-flex h-11 w-full items-center justify-center gap-3 rounded-full bg-white px-5 text-[14px] font-bold text-black active:scale-[0.98]"
              >
                {signedIn ? <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden="true"><path d="M2 1l13 7-13 7z"/></svg> : <LockKeyhole className="h-4 w-4" aria-hidden="true" />}
                {signedIn ? "Watch" : "Watch Now"}
              </button>
            </div>
            <div className="mt-4 flex flex-wrap items-start gap-2">
              <button type="button" onClick={() => onToggleWatchlist(item.id, item)} className="flex w-14 flex-col items-center gap-1 text-center text-[11px] leading-tight text-white/75">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">{isWatchlisted ? <Check className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}</span>
                {isWatchlisted ? "In Watchlist" : "Add to Watchlist"}
              </button>
              <button type="button" disabled={!trailer} title={trailer ? "Watch Trailer" : "Trailer unavailable"} onClick={() => { if (trailer) window.open("https://www.youtube.com/watch?v=" + trailer.key, "_blank", "noopener,noreferrer"); }} className="flex w-16 flex-col items-center gap-1 text-center text-[11px] leading-tight text-white/75 disabled:opacity-40">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><Clapperboard className="h-5 w-5" /></span>Watch Trailer
              </button>
              <button type="button" aria-pressed={watched} onClick={toggleWatched} className="flex w-16 flex-col items-center gap-1 text-center text-[11px] leading-tight text-white/75">
                <span className={"flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/20 " + (watched ? "bg-white/30" : "bg-white/10")}><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="10"/><path d="m7 12 3 3 7-7"/></svg></span>{watched ? "Watched" : "Mark as Watched"}
              </button>
              <button type="button" onClick={async()=>{try{if(navigator.share) await navigator.share({title:item.title,url:window.location.href});else { await navigator.clipboard.writeText(window.location.href); setShareStatus("Link copied"); }}catch{}}} className="flex w-14 flex-col items-center gap-1 text-center text-[11px] leading-tight text-white/75">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M12 16V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2"/></svg></span>Share This Movie
              </button>
            </div>
            {shareStatus && <p role="status" className="mt-2 text-xs text-white/75">{shareStatus}</p>}
            <div className="mt-7">
            <p className="max-w-[44rem] line-clamp-4 text-[14px] leading-[1.35] text-zinc-200">
              {item.overview}
            </p>

            </div>
            {directors.length > 0 && <p className="mt-3 flex flex-wrap items-baseline gap-x-1 text-[12px] text-white/65"><span>Directed by</span>{directors.map((p,i)=><button type="button" key={p.id} onClick={()=>setPerson(p)} className="whitespace-nowrap hover:underline">{p.name}{i<directors.length-1?",":""}</button>)}</p>}
            {starring.length > 0 && <p className="mt-1 flex flex-wrap items-baseline gap-x-1 text-[12px] text-white/65"><span>Starring</span>{starring.map((p,i)=><button type="button" key={p.id} onClick={()=>setPerson(p)} className="whitespace-nowrap hover:underline">{p.name}{i<starring.length-1?",":""}</button>)}</p>}
          </div>
        </div>
      </section>

      {((item.cast?.length || 0) + (item.crew?.length || 0)) > 0 && (
        <section aria-label="Cast and crew" className="group/cast relative z-10 mx-auto -mt-12 overflow-hidden rounded-t-[32px] px-5 pb-4 pt-4 text-white sm:px-8 lg:px-16" style={{width:"100%",background:`linear-gradient(180deg, rgba(${heroRgb},0) 0px, rgb(${heroRgb}) 48px)` ,backgroundColor:"transparent",backgroundImage:`linear-gradient(rgba(0,0,0,0.36), rgba(0,0,0,0.36)), linear-gradient(180deg, rgba(${heroRgb},0.25) 0px, rgb(${heroRgb}) 48px)`}}>
          <h2 className="mb-3">
            <button type="button" onClick={() => castRail.current?.scrollBy({left:castRail.current.clientWidth,behavior:"smooth"})} className="flex items-center gap-2 text-left text-xl font-semibold">Cast of {item.title}<ChevronRight size={20}/></button>
          </h2>
          <div ref={castRail} className="flex gap-4 overflow-x-auto pb-2 scrollbar-none snap-x snap-mandatory">
            {[...(item.cast || []).map(p => ({...p,role:p.character})), ...(item.crew || []).map(p => ({...p,profile_path:undefined,role:p.job}))].filter((p,i,a)=>a.findIndex(q=>q.id===p.id)===i).map(p => (
              <button type="button" key={p.id} onClick={() => setPerson(p)} className="w-[calc((100%_-_32px)/3)] shrink-0 snap-start text-center sm:w-[calc((100%_-_64px)/5)] lg:w-[calc((100%_-_112px)/8)]">
                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-full bg-white/10 text-3xl text-white/60">{p.profile_path ? <img src={p.profile_path.startsWith("/") ? "https://image.tmdb.org/t/p/w342"+p.profile_path : p.profile_path} alt={p.name} loading="lazy" className="h-full w-full object-cover object-[center_42%]"/> : p.name[0]}</div>
                <span className="mt-2 block text-sm font-medium leading-tight">{p.name}</span><span className="mt-1 block text-xs leading-tight text-white/65">{p.role}</span>
              </button>
            ))}
          </div>
          <button type="button" aria-label="Previous cast members" onClick={() => castRail.current?.scrollBy({left:-(castRail.current?.clientWidth || 0),behavior:"smooth"})} className="absolute left-1 top-1/2 rounded-full bg-black/30 p-1 text-white opacity-0 transition-opacity duration-200 group-hover/cast:opacity-100 group-focus-within/cast:opacity-100 [@media(hover:none)]:opacity-100"><ChevronLeft size={24}/></button>
          <button type="button" aria-label="Next cast members" onClick={() => castRail.current?.scrollBy({left:castRail.current.clientWidth,behavior:"smooth"})} className="absolute right-1 top-1/2 rounded-full bg-black/30 p-1 text-white opacity-0 transition-opacity duration-200 group-hover/cast:opacity-100 group-focus-within/cast:opacity-100 [@media(hover:none)]:opacity-100"><ChevronRight size={24}/></button>
        </section>
      )}

      </div>

      <div className="mx-auto max-w-[1600px] space-y-12 px-5 pb-20 pt-8 sm:px-10 lg:px-16">
        {isSeries && seasons.length > 0 && (
          <section aria-label="Seasons and episodes">
            <select aria-label="Select season" value={selectedSeason?.season_number ?? 1} onChange={e => setSeasonNumber(Number(e.target.value))} className="mb-4 cursor-pointer bg-transparent text-lg font-semibold text-[#1d1d1f]">
              {seasons.map(s => <option key={s.season_number} value={s.season_number}>Season {s.season_number}</option>)}
            </select>
            <div className="relative">
              <div ref={episodeRail} className="flex gap-5 overflow-x-auto scrollbar-none snap-x snap-mandatory">
                {episodes.map(ep => (
                  <button key={ep.episode_number} type="button" onClick={() => onPlay(item, selectedSeason?.season_number ?? 1, ep.episode_number)} className="relative isolate aspect-[1.3] w-[76%] shrink-0 snap-start overflow-hidden rounded-xl bg-[#15191d] text-left text-white sm:w-[calc((100%_-_40px)/3)] xl:w-[calc((100%_-_80px)/5)]">
                    <img src={ep.still_path ? (ep.still_path.startsWith("/") ? "https://image.tmdb.org/t/p/w780"+ep.still_path : ep.still_path) : item.backdrop_path} alt="" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover"/>
                    <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/55 to-transparent"/>
                    <span className="absolute inset-x-3 bottom-3">
                      <span className="block text-[10px] font-semibold uppercase opacity-80">Episode {ep.episode_number}</span>
                      <span className="block truncate text-sm font-semibold">{ep.name}</span>
                      <span className="mt-1 block line-clamp-2 text-xs leading-tight opacity-80">{ep.overview}</span>
                      {ep.runtime ? <span className="mt-1 block text-xs opacity-80">{ep.runtime}m</span> : null}
                    </span>
                  </button>
                ))}
              </div>
              {episodes.length > 0 && <>
                <button type="button" aria-label="Previous episodes" onClick={() => episodeRail.current?.scrollBy({left: -(episodeRail.current?.clientWidth || 0),behavior:"smooth"})} className="absolute -left-8 top-1/2 hidden -translate-y-1/2 text-zinc-500 lg:block"><ChevronLeft size={28}/></button>
                <button type="button" aria-label="Next episodes" onClick={() => episodeRail.current?.scrollBy({left: episodeRail.current?.clientWidth || 0,behavior:"smooth"})} className="absolute -right-8 top-1/2 hidden -translate-y-1/2 text-zinc-500 lg:block"><ChevronRight size={28}/></button>
              </>}
              {episodes.length === 0 && <p className="text-sm text-zinc-500">Episode information is unavailable.</p>}
            </div>
          </section>
        )}
        {/* Poster, overview, cast and TMDB details at the bottom of the page. */}
        <section className="grid gap-7 border-t border-[#e5e5ea] pt-8 lg:grid-cols-[190px_minmax(0,1fr)_240px] lg:gap-8">
          <div className="mx-auto w-[170px] self-start shrink-0 overflow-hidden rounded-lg border border-[#e5e5ea] bg-white shadow-sm sm:w-[190px] lg:mx-0">
            <img
              src={item.poster_path}
              alt={`${item.title} poster`}
              loading="lazy"
              className="aspect-[2/3] w-full object-cover"
            />
            <button
              type="button"
              onClick={play}
              className="flex w-full items-center justify-center gap-2 bg-[#062b49] px-3 py-3 text-white transition hover:bg-[#0a3d65]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-[9px] font-black">
                ART
              </span>
              <span className="flex-1 text-left">
                <span className="block text-[10px] font-medium text-white/65">Now Streaming</span>
                <span className="block text-xs font-semibold">Watch Now</span>
              </span>
              <Play className="h-3.5 w-3.5 fill-current" />
            </button>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <h2 className="text-2xl font-bold leading-tight tracking-tight text-[#171719]">
                {item.title}
              </h2>
              {year && <span className="text-lg text-[#66666b]">({year})</span>}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[#55555b]">
              {item.certification && (
                <span className="rounded border border-[#b9b9bf] px-1.5 py-0.5 font-semibold">
                  {item.certification}
                </span>
              )}
              {releaseDate && <span>{releaseDate}</span>}
              {item.genres.filter((genre) => genre !== "Anime").length > 0 && (
                <span>{item.genres.filter((genre) => genre !== "Anime").join(", ")}</span>
              )}
              {runtime && <span>{runtime}</span>}
            </div>

            {item.vote_average > 0 && (
              <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#eff7f2] px-3 py-1.5 text-xs font-semibold text-[#16613e]">
                <Star className="h-3.5 w-3.5 fill-current" />
                TMDB score {item.vote_average.toFixed(1)} / 10
                {item.vote_count ? (
                  <span className="font-normal text-[#668171]">
                    · {item.vote_count.toLocaleString()} votes
                  </span>
                ) : null}
              </div>
            )}

            {item.tagline && (
              <p className="mt-5 text-sm italic text-[#66666b]">“{item.tagline}”</p>
            )}

            <div className="mt-4">
              <h3 className="text-sm font-bold text-[#202024]">Overview</h3>
              <p className="mt-1.5 text-sm leading-6 text-[#44444a]">
                {item.overview || "No synopsis is available on TMDB."}
              </p>
            </div>

            {(item.crew?.length || 0) > 0 && (
              <div className="mt-5 flex flex-wrap gap-x-8 gap-y-3 border-t border-[#e5e5ea] pt-4">
                {(item.crew || [])
                  .filter((person) =>
                    ["Director", "Creator", "Writer", "Screenplay", "Story", "Original Music Composer", "Composer", "Music"].includes(person.job),
                  )
                  .map((person, index) => (
                    <button type="button" onClick={() => setPerson(person)} key={`${person.id}-${person.job}-${index}`} className="text-left hover:underline focus-visible:outline focus-visible:outline-blue-500">
                      <p className="text-xs font-semibold text-[#252529]">{person.name}</p>
                      <p className="mt-1 text-[11px] text-[#77777d]">{person.job}</p>
                    </button>
                  ))}
              </div>
            )}
          </div>

          <aside className="space-y-4 border-t border-[#e5e5ea] pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-1">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[#252529]">
              <Clapperboard className="h-4 w-4 text-[#007aff]" />
              TMDB Information
            </div>
            {item.status && (
              <div>
                <p className="text-xs text-[#77777d]">Status</p>
                <p className="mt-0.5 text-sm text-[#252529]">{item.status}</p>
              </div>
            )}
            {item.original_language && (
              <div>
                <p className="text-xs text-[#77777d]">Original Language</p>
                <p className="mt-0.5 text-sm uppercase text-[#252529]">{item.original_language}</p>
              </div>
            )}
            {budget && (
              <div>
                <p className="text-xs text-[#77777d]">Budget</p>
                <p className="mt-0.5 text-sm text-[#252529]">{budget}</p>
              </div>
            )}
            {revenue && (
              <div>
                <p className="text-xs text-[#77777d]">Revenue</p>
                <p className="mt-0.5 text-sm text-[#252529]">{revenue}</p>
              </div>
            )}
            {item.production_companies && item.production_companies.length > 0 && (
              <div>
                <p className="text-xs text-[#77777d]">Production Companies</p>
                <p className="mt-0.5 text-sm leading-5 text-[#252529]">
                  {item.production_companies.join(" · ")}
                </p>
              </div>
            )}
            {item.production_countries && item.production_countries.length > 0 && (
              <div>
                <p className="text-xs text-[#77777d]">Countries</p>
                <p className="mt-0.5 text-sm leading-5 text-[#252529]">
                  {item.production_countries.join(" · ")}
                </p>
              </div>
            )}
            {item.homepage && (
              <a
                href={item.homepage}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#007aff] hover:text-[#0066cc]"
              >
                <Globe2 className="h-3.5 w-3.5" />
                Official Website
              </a>
            )}
          </aside>
        </section>




      </div>
    </div>
  );
};
