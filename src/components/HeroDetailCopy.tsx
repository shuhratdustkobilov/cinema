import { TitleLogo } from "./TitleLogo.tsx";
import { Bookmark, Check, LockKeyhole } from "lucide-react";
import type { MediaItem } from "../types/media.ts";
import { useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
type Person = NonNullable<MediaItem["crew"]>[number];
interface Props { compactDetail?:boolean; editorialHero?:boolean; item:MediaItem; heroLogo?:string|null; darkLogo?:string|null; year?:string|number|null; runtime?:string|null; ratings?:{rating?:number|null}|null; isSeries:boolean; overviewOpen:boolean; setOverviewOpen:Dispatch<SetStateAction<boolean>>; directors:Person[]; setPerson:(p:Person)=>void; t:(s:string)=>string; play:()=>void; signedIn:boolean|null; isWatchlisted:boolean; onToggleWatchlist:(id:number,item:MediaItem)=>void; watched:boolean; toggleWatched:()=>void; }
export function HeroDetailCopy({compactDetail=false,editorialHero=false,item,heroLogo,darkLogo,year,runtime,ratings,isSeries,overviewOpen,setOverviewOpen,directors,setPerson,t,play,signedIn,isWatchlisted,onToggleWatchlist,watched,toggleWatched}:Props){
const navigate=useNavigate();
const overviewRef=useRef<HTMLParagraphElement>(null);
const [overflow,setOverflow]=useState(false);
useEffect(()=>{const el=overviewRef.current;if(!el||overviewOpen)return;const measure=()=>setOverflow(el.scrollHeight>el.clientHeight+1);measure();const observer=new ResizeObserver(measure);observer.observe(el);void document.fonts.ready.then(measure);return ()=>observer.disconnect();},[item.overview,overviewOpen]);
return <>
<style>{`.art-watch-minimal.art-watch-minimal { background: #B88A25 !important; color: #fff !important; border: 1px solid #B88A25 !important; width:180px !important; height:44px !important; transition: none !important; } .art-watch-minimal.art-watch-minimal:focus-visible { outline: 2px solid white; outline-offset: 3px; } @media (hover: hover) and (pointer: fine) { .art-watch-minimal.art-watch-minimal:hover { background: #A4781D !important; border-color: #A4781D !important; color: #fff !important; } }`}</style>
            <div className="w-fit max-w-full">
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
            <div className={`flex w-full min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-normal ${compactDetail ? "art-film-meta" : "text-white/85"}`}>
              {item.certification && <><span className="rounded-md border border-white/35 px-1.5 py-0.5">{item.certification}</span>{(year || runtime || item.genres.length > 0 || ratings?.rating != null) && <span aria-hidden="true">·</span>}</>}
              {year && <span>{year}</span>}
              {runtime && <>{year && <span aria-hidden="true">·</span>}<span>{runtime}</span></>}
              {item.genres.filter(g=>g!=="Anime").slice(0,3).length>0 && <>{(year || runtime) && <span aria-hidden="true">·</span>}<span className="min-w-0" title={item.genres.join(", ")}>{item.genres.filter(g=>g!=="Anime").slice(0,3).map((g,i)=><span key={g}>{i>0?", ":""}<button type="button" onClick={()=>navigate((isSeries?"/tv":"/movies")+"?genre="+encodeURIComponent(g))} className="hover:underline focus-visible:underline">{g==="Science Fiction"?"Sci-Fi":g}</button></span>)}</span></>}
              {ratings?.rating != null && ratings.rating > 0 && ratings.rating <= 10 && <><span aria-hidden="true">·</span><span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" title={`IMDb ${ratings.rating.toFixed(1)}/10`}><span className="rounded-[2px] bg-[#f5c518] px-0.5 text-[10px] font-black leading-[16px] tracking-tight text-black">IMDb</span>{ratings.rating.toFixed(1)}</span></>}
            </div>
            </div>
          {(item.overview || directors.length > 0) && (
            <div className={editorialHero ? "mt-5 w-full max-w-[500px] min-w-0" : compactDetail ? "mt-5 w-full max-w-[560px] min-w-0" : "mt-5 w-full max-w-[720px] min-w-0"}>
              {item.overview && <><p ref={overviewRef} className={`[text-wrap:pretty] font-normal ${compactDetail ? "art-film-description" : "text-[16px] leading-[1.45] text-[#E5E3E0]"} ${overviewOpen ? "" : "line-clamp-3"}`}>{item.overview}</p>{(overflow || overviewOpen) && <button type="button" aria-expanded={overviewOpen} onClick={()=>setOverviewOpen(v=>!v)} className={editorialHero ? "mt-2 rounded-md border border-white/25 bg-white/10 px-3 py-1 text-[13px] font-normal text-white hover:bg-white/20" : compactDetail ? "mt-1 text-[13px] font-medium art-film-more hover:underline" : "mt-1 text-[13px] font-normal text-white/70 hover:text-white"}>{overviewOpen?"Less":"More"}</button>}</>}
              {directors.length > 0 && <p className={`mt-2 flex flex-wrap items-baseline gap-x-1 text-left text-[14px] font-normal ${compactDetail ? "art-film-meta" : "text-[#E5E3E0]/85"}`}><span>{t("Directed by")}</span>{directors.map((p,i)=><button type="button" key={p.id} onClick={()=>setPerson(p)} className="whitespace-nowrap font-normal hover:text-white hover:underline">{p.name}{i<directors.length-1?",":""}</button>)}</p>}
            </div>
          )}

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
                <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 backdrop-blur-md bg-black/45 hover:bg-black/65">{isWatchlisted ? <Check className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}</span>
                <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/90 px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover/action:opacity-100 group-focus-visible/action:opacity-100">{t("Watchlist")}</span>
              </button>
              
              <button type="button" aria-pressed={watched} onClick={toggleWatched} aria-label={watched ? "Mark as unwatched" : "Mark as watched"} className="group/action relative flex shrink-0 items-center text-white/85">
                <span className={"flex h-11 w-11 items-center justify-center rounded-full border border-white/10 backdrop-blur-md hover:bg-black/65 " + (watched ? "bg-black/70" : "bg-black/45")}><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="10"/><path d="m7 12 3 3 7-7"/></svg></span><span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/90 px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover/action:opacity-100 group-focus-visible/action:opacity-100">{t("Watched")}</span>
              </button>
            </div>

</>;
}
