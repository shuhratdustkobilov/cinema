import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LockKeyhole, Play, X } from "lucide-react";
import { movieRequest } from "../services/accountAuth.ts";
import { VideoPlayerModal } from "./VideoPlayerModal.tsx";

type Movie = {
  id:number; title:string; year:string; genres:string; overview:string; cast:string;
  video?:string; subtitles?:string; images:string[]; rating:string;
};

const scales = [
  ["rating","IMDb",10], ["letterboxd","Letterboxd",5], ["critics","Rotten Tomatoes",100],
  ["tmdb","TMDB",10], ["metacritic","Metacritic",100],
] as const;

function MovieRatings({id}:{id:number}) {
  const [scores,setScores] = useState<Record<string,unknown>>({});
  useEffect(()=>{
    const controller = new AbortController();
    const {signal} = controller;
    async function load() {
      const response = await movieRequest("?ratings="+id,{signal});
      const match = await response.json();
      if (signal.aborted || !match) return;
      setScores(match);
      if (!Number.isSafeInteger(match.tmdbId) || match.tmdbId <= 0) return;
      const extra = await fetch("/api/rt-rating?type=movie&id="+match.tmdbId,
        {credentials:"same-origin",cache:"no-store",signal});
      if (!extra.ok) return;
      const other = await extra.json();
      if (!signal.aborted) setScores({...other,tmdb:match.tmdb});
    }
    void load().catch(()=>{ /* Keep any ratings already available. */ });
    return ()=>controller.abort();
  },[id]);
  const labels = scales.flatMap(([key,label,max])=>{
    const raw = scores[key];
    if (typeof raw !== "number" && !(typeof raw === "string" && /^\d+(\.\d+)?$/.test(raw))) return [];
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > max || (n === 0 && max < 100)) return [];
    const value = key === "critics" ? n+"%" : Math.round(n*10)/10+"/"+max;
    return [<span key={key} className="whitespace-nowrap">{label} <strong>{value}</strong></span>];
  });
  return labels.length ? <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-white/90">{labels}</div> : null;
}

function Artwork({movie, kind, style}: {movie:Movie; kind:string; style:string}) {
  const key = movie.images.find(path => path.endsWith("/"+kind));
  const [url,setUrl] = useState("");
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!key || !ref.current) return;
    const controller = new AbortController();
    let objectUrl = "";
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      void movieRequest("?image="+encodeURIComponent(key), {signal:controller.signal})
        .then(response => response.blob()).then(blob => {
          if (controller.signal.aborted) return;
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        }).catch(()=>{});
    });
    observer.observe(ref.current);
    return () => { observer.disconnect(); controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  },[key]);
  return key ? <span ref={ref} className={style}>{url && <img alt="" className="h-full w-full object-contain" src={url}/>}</span> : null;
}

const field = "mt-1 block w-full rounded-xl border border-white/20 bg-white/5 px-3 py-2.5 text-sm text-white focus:border-white";

function Upload({close,saved}:{close:()=>void;saved:(movie:Movie)=>void}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  useEffect(()=>{ modal.current?.showModal(); },[]);
  return createPortal(<dialog ref={modal} onCancel={e=>{ e.preventDefault(); if (!busy) close(); }}
    aria-label="Manual Upload" className="fixed m-auto max-h-[90dvh] w-[min(580px,94vw)] overflow-auto rounded-3xl bg-[#17191e] p-6 text-white backdrop:bg-black/75">
    <div className="mb-5 flex items-center justify-between"><h2 className="text-xl font-semibold">Manual Upload · 18+</h2>
      <button disabled={busy} onClick={close} aria-label="Close"><X size={20}/></button></div>
    <form className="grid gap-4 text-sm" onSubmit={async e=>{
      e.preventDefault();
      if (busy) return;
      const data = new FormData(e.currentTarget);
      for (const name of ["poster","backdrop","logo"]) {
        const f = data.get(name);
        if (f instanceof File && f.size > 5242880) return setError("Maximum image size is 5 MB each.");
      }
      const video = String(data.get("video") || "").trim();
      if (video && !/^https:\/\/([a-z0-9-]+\.)*filedn\.eu\//i.test(video)) return setError("Use a pCloud filedn.eu direct link.");
      setBusy(true); setError("");
      try {
        const response = await movieRequest("",{method:"POST",body:data});
        const movie = await response.json();
        if (!movie.id) throw new Error();
        saved(movie);
      } catch { setError("Could not save. Check the images and direct links, then retry."); }
      finally { setBusy(false); }
    }}>
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <label>Title *<input required name="title" maxLength={180} className={field}/></label>
        <label>Year *<input required name="year" inputMode="numeric" pattern="[0-9]{4}" placeholder="2025" className={field}/></label>
      </div>
      <label>Genres<input name="genres" maxLength={300} className={field}/></label>
      <label>Overview<textarea name="overview" maxLength={5000} rows={3} className={field}/></label>
      <label>Cast<input name="cast" maxLength={1000} className={field}/></label>
      <fieldset className="grid gap-2"><legend className="mb-2 text-white/60">JPG, PNG, WebP · up to 5 MB each</legend>
        {["poster","backdrop","logo"].map(name=><label key={name} className="grid grid-cols-[6rem_1fr] items-center capitalize">{name}{name==="poster"?" *":""}
          <input className="min-w-0 text-xs file:mr-2 file:rounded-full file:bg-white/15 file:px-3 file:py-2" name={name} required={name==="poster"} type="file" accept="image/png,image/jpeg,image/webp"/></label>)}
      </fieldset>
      <label>pCloud video (optional)
        <input type="url" name="video" maxLength={2048} autoComplete="off" placeholder="https://filedn.eu/…" className={field}/></label>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      <button disabled={busy} className="rounded-full bg-white py-3 font-semibold text-black disabled:opacity-60">{busy?"Saving…":"Save Movie"}</button>
    </form>
  </dialog>,document.body);
}

export function PrivateMovies({query,adding,onDismiss}:{query:string;adding:boolean;onDismiss:()=>void}) {
  const [movies,setMovies] = useState<Movie[]>([]);
  const [selected,setSelected] = useState<Movie|null>(null);
  const [playing,setPlaying] = useState(false);
  const [failed,setFailed] = useState(false);
  const [retry,setRetry] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    setFailed(false);
    void movieRequest("",{signal:controller.signal}).then(r=>r.json()).then(data=>{
      if (!Array.isArray(data.movies)) throw new Error();
      if (!controller.signal.aborted) setMovies(previous => [...new Map<number,Movie>(
        [...previous,...data.movies].map(m=>[m.id,m] as const)).values()]);
    }).catch(()=>{ if (!controller.signal.aborted) setFailed(true); });
    return ()=>controller.abort();
  },[retry]);
  const visible = movies.filter(m=>[m.title,m.cast,m.genres,m.year].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    {adding && <Upload close={onDismiss} saved={movie=>{setMovies(items=>[movie,...items]);onDismiss();}}/>}
    {failed && <button className="m-6" onClick={()=>setRetry(n=>n+1)}>Private movies unavailable · Retry</button>}
    {visible.length>0 && <section className="mx-auto w-full max-w-[1440px] px-5 py-6 sm:px-10">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold"><LockKeyhole size={16}/> My Movies · 18+</h2>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
        {visible.map(m=><button type="button" className="min-w-0 text-left" key={m.id} onClick={()=>setSelected(m)}>
          <Artwork movie={m} kind="poster" style="block aspect-[2/3] overflow-hidden rounded-xl bg-white/5"/>
          <span className="mt-2 block truncate text-sm">{m.title}</span><span className="text-xs text-white/60">{m.year}</span>
        </button>)}
      </div>
    </section>}
    {selected && !playing && createPortal(<dialog ref={node=>{if(node && !node.open) node.showModal();}} onCancel={()=>setSelected(null)}
      aria-label={selected.title} className="fixed m-auto max-h-[90dvh] w-[min(620px,94vw)] overflow-auto rounded-3xl bg-[#17191e] text-white backdrop:bg-black/75">
      <button className="absolute right-4 top-4 rounded-full bg-black/70 p-2" aria-label="Close" onClick={()=>setSelected(null)}><X size={18}/></button>
      <Artwork movie={selected} kind="backdrop" style="block aspect-video"/>
      <div className="space-y-3 p-6 break-words">
        <Artwork movie={selected} kind="logo" style="block h-14 w-40"/>
        <h2 className="text-xl font-semibold">{selected.title}</h2>
        <p className="text-sm text-white/70">{selected.year} · {selected.rating} {selected.genres}</p>
        <MovieRatings key={selected.id} id={selected.id}/>
        {selected.video && <button className="flex items-center gap-2 rounded-full bg-white px-8 py-2 font-semibold text-black" onClick={()=>setPlaying(true)}><Play size={16}/> Watch</button>}
        <p>{selected.overview}</p>{selected.cast && <p className="text-sm text-white/70">Cast · {selected.cast}</p>}
      </div>
    </dialog>,document.body)}
    {playing && selected?.video && <VideoPlayerModal onClose={()=>setPlaying(false)} item={{
      id:-selected.id,type:"movie",title:selected.title,overview:selected.overview,video_url:selected.video,
      poster_path:"",backdrop_path:"",genres:selected.genres.split(","),release_date:selected.year,vote_average:0,
      subtitles:selected.subtitles?[{url:selected.subtitles,label:"Subtitles",language:"und"}]:[]
    }}/>}
  </>;
}
