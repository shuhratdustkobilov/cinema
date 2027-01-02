import { TitleLogo } from "./TitleLogo.tsx";
import { Bookmark, Check, LockKeyhole } from "lucide-react";
import type { MediaItem } from "../types/media.ts";
import { useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
type Person = NonNullable<MediaItem["crew"]>[number];
interface Props { compactDetail?:boolean; editorialHero?:boolean; item:MediaItem; heroLogo?:string|null; darkLogo?:string|null; year?:string|number|null; runtime?:string|null; ratings?:{rating?:number|null;letterboxd?:number|null;metacritic?:number|null}|null; isSeries:boolean; overviewOpen:boolean; setOverviewOpen:Dispatch<SetStateAction<boolean>>; directors:Person[]; setPerson:(p:Person)=>void; t:(s:string)=>string; play:()=>void; signedIn:boolean|null; isWatchlisted:boolean; onToggleWatchlist:(id:number,item:MediaItem)=>void; watched:boolean; toggleWatched:()=>void; }
export function HeroDetailCopy({compactDetail=false,item,heroLogo,darkLogo,year,runtime,ratings,isSeries,overviewOpen,setOverviewOpen,directors,setPerson,t,play,signedIn,isWatchlisted,onToggleWatchlist,watched,toggleWatched}:Props){
const navigate=useNavigate();
const overviewRef=useRef<HTMLParagraphElement>(null);
const [excerpt,setExcerpt]=useState<string|null>(null);
useEffect(()=>{
  const el=overviewRef.current;if(!el||overviewOpen)return;
  let active=true;
  const measure=()=>{
    if(!active||!el.clientWidth)return;
    const full=item.overview||"";
    const probe=el.cloneNode(false) as HTMLParagraphElement;
    Object.assign(probe.style,{position:"absolute",visibility:"hidden",pointerEvents:"none",width:el.clientWidth+"px",height:"auto",maxHeight:"none",display:"block"});
    el.parentElement?.appendChild(probe);
    const limit=parseFloat(getComputedStyle(el).lineHeight)*3+1;
    probe.textContent=full;
    if(probe.scrollHeight<=limit){setExcerpt(null);probe.remove();return;}
    const words=full.split(/\s+/);let lo=0,hi=words.length;
    while(lo<hi){const mid=Math.ceil((lo+hi)/2);probe.textContent=words.slice(0,mid).join(" ")+"… ";const more=document.createElement("span");more.textContent="More";more.style.fontWeight="600";more.style.whiteSpace="nowrap";probe.appendChild(more);if(probe.scrollHeight<=limit)lo=mid;else hi=mid-1;}
    setExcerpt(words.slice(0,lo).join(" ")+"…");probe.remove();
  };
  measure();const observer=new ResizeObserver(measure);observer.observe(el);void document.fonts.ready.then(measure);return ()=>{active=false;observer.disconnect();};
},[item.overview,overviewOpen]);

return <>
<style>{`.art-watch-minimal.art-watch-minimal { background: #B88A25 !important; color: #fff !important; border: 1px solid #B88A25 !important; width:180px !important; height:44px !important; transition: none !important; } .art-watch-minimal.art-watch-minimal:focus-visible { outline: 2px solid white; outline-offset: 3px; } @media (hover: hover) and (pointer: fine) { .art-watch-minimal.art-watch-minimal:hover { background: #A4781D !important; border-color: #A4781D !important; color: #fff !important; } }`}</style>
            <div className="w-fit max-w-full">
              {directors.length>0 && <div className="mb-3 flex flex-wrap gap-x-1 text-[#B88A25]">{directors.map((p,i)=><span key={p.id}>{i>0?", ":""}<button type="button" onClick={()=>setPerson(p)} style={{fontSize:"13px",fontWeight:600,letterSpacing:"1.2px",lineHeight:"18px",fontFamily:"inherit"}} className="uppercase hover:underline focus-visible:underline">{p.name}</button></span>)}</div>}
            {String(item.id) === "597" && item.type === "movie" ? (
              <img
                src="https://upload.wikimedia.org/wikipedia/commons/e/e5/Titanic_%281997_film%29_logo.svg"
                alt={item.title}
                className={`mb-6 h-auto w-[min(440px,100%)] max-w-full max-h-[140px] object-contain object-left ${compactDetail ? "art-film-logo" : ""}`}
                loading="eager"
                onError={e => { e.currentTarget.style.display = "none"; e.currentTarget.nextElementSibling?.classList.remove("hidden"); }}
              />
            ) : heroLogo ? (
              <img
                src={heroLogo}
                style={darkLogo===heroLogo?{filter:"brightness(0) invert(1)"}:undefined}
                alt={item.title}
                className={`mb-6 h-auto w-[min(440px,100%)] max-w-full max-h-[140px] object-contain object-left ${compactDetail ? "art-film-logo" : ""}`}
                loading="eager"
              />
            ) : (
              <h1 className={`mb-6 w-full text-4xl lg:text-5xl font-black leading-[0.98] tracking-normal drop-shadow-2xl ${compactDetail ? "art-film-title" : "text-white"}`}>
                <TitleLogo item={item} className="max-h-[140px] max-w-[min(440px,100%)]" />
              </h1>
            )}

            {String(item.id) === "597" && item.type === "movie" && <h1 className={`hidden mb-5 text-5xl font-serif tracking-widest ${compactDetail ? "art-film-title" : "text-white"}`}>TITANIC</h1>}
            <div className={`flex w-full min-w-0 max-w-full flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-normal ${compactDetail ? "art-film-meta" : "text-white/85"}`}>
              {year && <span>{year}</span>}
              {runtime && <span>{runtime}</span>}
              {item.genres.filter(g=>g!=="Anime").slice(0,3).length>0 && <span className="min-w-0" title={item.genres.join(", ")}>{item.genres.filter(g=>g!=="Anime").slice(0,3).map((g,i)=><span key={g}>{i>0?", ":""}<button type="button" onClick={()=>navigate((isSeries?"/tv":"/movies")+"?genre="+encodeURIComponent(g))} className="hover:underline focus-visible:underline">{g==="Science Fiction"?"Sci-Fi":g}</button></span>)}</span>}
              {item.certification && <span className="rounded-sm border border-white/35 px-1 leading-[17px]">{item.certification}</span>}
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-[24px] gap-y-2">
              {ratings?.rating != null && ratings.rating > 0 && ratings.rating <= 10 && <span className="inline-flex shrink-0 items-center gap-[6px] whitespace-nowrap text-[14px] font-medium text-white" title="IMDb"><span className="inline-flex h-[14px] items-center rounded-[2px] bg-[#F5C518] px-[3px] text-[10px] font-black leading-none text-black" aria-label="IMDb">IMDb</span>{ratings.rating.toFixed(1)}</span>}
              {ratings?.letterboxd != null && ratings.letterboxd > 0 && ratings.letterboxd <= 5 && <span className="inline-flex shrink-0 items-center gap-[6px] whitespace-nowrap text-[14px] font-medium text-white" title="Letterboxd"><span aria-label="Letterboxd" className="inline-flex items-center gap-px"><span className="h-[12px] w-[12px] rounded-full bg-[#ff8000]"/><span className="h-[12px] w-[12px] rounded-full bg-[#00e054]"/><span className="h-[12px] w-[12px] rounded-full bg-[#40bcf4]"/></span>{ratings.letterboxd.toFixed(1)}/5</span>}
              {ratings?.metacritic != null && ratings.metacritic >= 0 && ratings.metacritic <= 100 && <span className="inline-flex shrink-0 items-center gap-[6px] whitespace-nowrap text-[14px] font-medium text-white" title="Metacritic"><img src="https://www.metacritic.com/a/img/favicon.svg" alt="Metacritic" className="h-[16px] w-[16px] object-contain"/>{ratings.metacritic}</span>}
            </div>
            </div>
            <div className="mt-5 flex w-full flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={play}
                style={{ visibility: signedIn === null ? "hidden" : "visible" }}
              disabled={signedIn === null}
              className="art-watch-minimal inline-flex h-11 shrink-0 items-center justify-center gap-3 rounded-full px-[13px] py-[6px] text-[13px] leading-[18px] font-semibold uppercase active:scale-[0.98]"
              >
                {signedIn ? <svg viewBox="0 0 16 16" className="h-[10px] w-[10px]" fill="#ffffff" aria-hidden="true"><path d="M2 1l13 7-13 7z"/></svg> : <LockKeyhole className="h-[10px] w-[10px]" aria-hidden="true" />}
                {signedIn ? t("Watch") : t("Watch Now")}
              </button>

              <button type="button" onClick={() => onToggleWatchlist(item.id, item)} aria-pressed={isWatchlisted} aria-label={isWatchlisted ? "Remove from watchlist" : "Add to watchlist"} className="group/action relative flex shrink-0 items-center text-white/85">
                <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-transparent hover:bg-white/10">{isWatchlisted ? <Check className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}</span>
                <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/90 px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover/action:opacity-100 group-focus-visible/action:opacity-100">{t("Watchlist")}</span>
              </button>
              
              <button type="button" aria-pressed={watched} onClick={toggleWatched} aria-label={watched ? "Mark as unwatched" : "Mark as watched"} className="group/action relative flex shrink-0 items-center text-white/85">
                <span className={"flex h-11 w-11 items-center justify-center rounded-full border border-white/25 hover:bg-white/10 " + (watched ? "bg-white/15" : "bg-transparent")}><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="10"/><path d="m7 12 3 3 7-7"/></svg></span><span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/90 px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover/action:opacity-100 group-focus-visible/action:opacity-100">{t("Watched")}</span>
              </button>
            </div>

          {item.overview && (
            <div className="mt-10 w-full max-w-[500px] min-w-0">
              {item.overview && <p ref={overviewRef} className={`[text-wrap:pretty] font-normal ${compactDetail ? "art-film-description text-[15px] leading-[1.5]" : "text-[15px] leading-[1.5] text-[#E5E3E0]"}`}>{overviewOpen ? item.overview : excerpt ?? item.overview}{(excerpt!==null || overviewOpen) && <> <button type="button" aria-expanded={overviewOpen} onClick={()=>setOverviewOpen(v=>!v)} className="inline whitespace-nowrap font-semibold underline underline-offset-2 hover:text-white">{overviewOpen?"Less":"More"}</button></>}</p>}
            </div>
          )}


</>;
}
