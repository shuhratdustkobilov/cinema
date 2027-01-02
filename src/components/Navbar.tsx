import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search, X, Bookmark, UserRound, LogOut, Check, Clock, Plus, Home, ChevronRight } from "lucide-react";
import { getMediaList } from "../services/tmdbApi.ts";
import type { MediaItem, MediaType } from "../types/media.ts";
import {
  getCurrentAccount,
  loginAccount,
  logoutAccount,
  registerAccount,
  type ShuhartAccount,
} from "../services/accountAuth.ts";


const uiWords: Record<string, [string,string]> = {
  "Movies":["Filmlar","Фильмы"],"Series":["Seriallar","Сериалы"],"Genres":["Janrlar","Жанры"],"Collections":["To‘plamlar","Коллекции"],"Search...":["Qidirish...","Поиск..."],"Sign In":["Kirish","Войти"],"Watchlist":["Tomosha ro‘yxati","Список просмотра"],"Continue Watching":["Tomoshani davom ettirish","Продолжить просмотр"],"Sign Out":["Chiqish","Выйти"],"Watch":["Tomosha qilish","Смотреть"],"Watch Now":["Hozir tomosha qilish","Смотреть сейчас"],"Trailer":["Treyler","Трейлер"],"Watched":["Ko‘rilgan","Просмотрено"],"Share":["Ulashish","Поделиться"],"Directed by":["Rejissyor","Режиссёр"],"Cast":["Aktyorlar","Актёры"],"Crew":["Ijodiy guruh","Съёмочная группа"],"Cast & Crew":["Aktyorlar va ijodiy guruh","Актёры и съёмочная группа"],"Details":["Tafsilotlar","Подробности"],"Related":["O‘xshash filmlar","Похожие фильмы"],"Language":["Til","Язык"],"Budget":["Byudjet","Бюджет"],"Revenue":["Daromad","Сборы"],"Countries":["Mamlakatlar","Страны"],"Release Date":["Chiqarilgan sana","Дата выхода"],"Production":["Studiyalar","Производство"],"Film Collection":["Filmlar to‘plami","Коллекция фильмов"],"Retry":["Qayta urinish","Повторить"],"Season":["Fasl","Сезон"],"Seasons":["Fasllar","Сезоны"],"Episode":["Qism","Серия"],"Episodes":["Qismlar","Серии"],"Now Showing":["Hozir namoyishda","Сейчас в показе"],"Loading cast…":["Aktyorlar yuklanmoqda…","Загрузка актёров…"],"Loading episodes…":["Qismlar yuklanmoqda…","Загрузка серий…"]};
function useUiLanguage() {
 const [lang,setLang] = useState<"EN"|"UZ"|"RU">(()=>{try {const v=localStorage.getItem("art-ui-language");return v==="UZ"||v==="RU"?v:"EN";}catch{return "EN";}});
 useEffect(()=>{const update=()=>{const v=localStorage.getItem("art-ui-language");setLang(v==="UZ"||v==="RU"?v:"EN");};window.addEventListener("art-language",update);return()=>window.removeEventListener("art-language",update);},[]);
 const t=(key:string)=>lang==="EN"?key:uiWords[key]?.[lang==="UZ"?0:1]||key;
 return {lang,t};
}

export type NavCategory = "all" | MediaType | "watchlist" | "continue" | "browse";

interface NavbarProps {
  lightPersonPage?: boolean;
  onAddMovie?: () => void;
  currentCategory: NavCategory;
  onSelectCategory: (cat: NavCategory) => void;
  searchQuery: string;
  catalogue?: MediaItem[];
  onOpenDetails?: (item: MediaItem) => void;
  scoreTitle?: (item: MediaItem, query: string) => number;
  onSearchChange: (query: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  lightPersonPage = false,
  onAddMovie,
  currentCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  catalogue = [], onOpenDetails, scoreTitle,
}) => {
  const {t}=useUiLanguage();
  const [profileOpen, setProfileOpen] = useState(false);
  const [homeMenuOpen, setHomeMenuOpen] = useState(false);
  const [detailStyle, setDetailStyle] = useState(() => { try { return localStorage.getItem("art-detail-style") || "2"; } catch { return "2"; } });
  const chooseDetailStyle = (style: string) => { try { localStorage.setItem("art-detail-style",style); } catch {} setDetailStyle(style); window.dispatchEvent(new Event("art-detail-style")); setHomeMenuOpen(false); setProfileOpen(false); };
  useEffect(() => { if (!profileOpen) setHomeMenuOpen(false); }, [profileOpen]);
  const profileRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!profileOpen) return;
    const outside = (event: PointerEvent) => { if (!profileRef.current?.contains(event.target as Node)) setProfileOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setProfileOpen(false); profileRef.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [profileOpen]);
  const [searchOpen, setSearchOpen] = useState(Boolean(searchQuery) || currentCategory === "browse");
  useEffect(() => { if (currentCategory === "browse") setSearchOpen(true); }, [currentCategory]);
  const searchRef = useRef<HTMLDivElement>(null);
  const [dropdownQuery,setDropdownQuery] = useState("");
  useEffect(()=>{
    if (!searchOpen) return;
    const close=(e:PointerEvent)=>{if(!searchRef.current?.contains(e.target as Node)){setSearchOpen(false);setDropdownQuery("");}};
    document.addEventListener("pointerdown",close);
    return ()=>document.removeEventListener("pointerdown",close);
  },[searchOpen]);
  const query = dropdownQuery.trim();
  const [remoteSearch,setRemoteSearch] = useState<{query:string;items:MediaItem[];failed:boolean}|null>(null);
  useEffect(()=>{
    if(!searchOpen || !query) {setRemoteSearch(null);return;}
    let active=true;
    setRemoteSearch(null);
    const timer=window.setTimeout(()=>{
      void getMediaList({category:"all",query,genre:"All"})
        .then(items=>{if(active)setRemoteSearch({query,items,failed:false});})
        .catch(()=>{if(active)setRemoteSearch({query,items:[],failed:true});});
    },300);
    return ()=>{active=false;window.clearTimeout(timer);};
  },[query,searchOpen]);
  const localMatches = query ? catalogue.filter(item=>(scoreTitle?.(item,query)||0)>0) : catalogue;
  const merged = new Map<string,MediaItem>();
  for(const item of [...localMatches,...(query && remoteSearch?.query===query?remoteSearch.items:[])]) {
    const key=(item.media_type || (item.type==="anime"?"tv":item.type))+":"+item.id;
    if(!merged.has(key))merged.set(key,item);
  }
  const dropdownItems = Array.from(merged.values()).sort((a,b)=>query?(scoreTitle?.(b,query)||0)-(scoreTitle?.(a,query)||0):0).slice(0,query?50:8);
  const searchPending=Boolean(query && remoteSearch?.query!==query);
  const [signInOpen, setSignInOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [pendingSignInPath, setPendingSignInPath] = useState<string | null>(null);
  const [account, setAccount] = useState<ShuhartAccount | null>(null);


  useEffect(() => {
    let active = true;
    const refresh = () => {
      void getCurrentAccount().then(current => {
        if (active) setAccount(current);
      });
    };
    const signedOut = () => { setAccount(null); setProfileOpen(false); };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("shuhart:account-logged-out", signedOut);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("shuhart:account-logged-out", signedOut);
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleOpenSignIn = (event: Event) => {
      const detail = (event as CustomEvent<{ nextPath?: string }>).detail;
      const nextPath = detail?.nextPath;
      setPendingSignInPath(
        typeof nextPath === "string" && nextPath.startsWith("/watch/")
          ? nextPath
          : null,
      );
      setAuthMode("login");
      setEmail("");
      setUsername("");
      setPassword("");
      setAuthError("");
      setSignInOpen(true);
    };

    const handleAccountUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ user?: ShuhartAccount }>).detail;
      if (detail?.user) setAccount(detail.user);
    };

    window.addEventListener("shuhart:open-sign-in", handleOpenSignIn);
    window.addEventListener("shuhart:account-updated", handleAccountUpdated);
    return () => {
      window.removeEventListener("shuhart:open-sign-in", handleOpenSignIn);
      window.removeEventListener("shuhart:account-updated", handleAccountUpdated);
    };
  }, []);

  useEffect(() => {
    if (!signInOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !authBusy) setSignInOpen(false);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [signInOpen, authBusy]);

  const openSignIn = () => {
    setProfileOpen(false);
    setPendingSignInPath(null);
    setAuthMode("login");
    setEmail("");
    setUsername("");
    setPassword("");
    setAuthError("");
    setSignInOpen(true);
  };

  const handleAuthSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError("");

    try {
      const signedInAccount =
        authMode === "register"
          ? await registerAccount(email, username, password)
          : await loginAccount(username, password);

      setAccount(signedInAccount);
      setPassword("");
      setSignInOpen(false);
      window.dispatchEvent(
        new CustomEvent("shuhart:account-updated", {
          detail: { user: signedInAccount },
        }),
      );

      if (pendingSignInPath) {
        window.location.assign(pendingSignInPath);
      }
      setPendingSignInPath(null);
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : "Kirish amalga oshmadi. Qayta urinib ko‘ring.",
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setProfileOpen(false);
    try {
      await logoutAccount();
      setAccount(null);
      window.dispatchEvent(new Event("shuhart:account-logged-out"));
    } catch (error) {
      console.error("SHUHART sign out failed:", error);
    }
  };

  const selectCategory = (cat: NavCategory) => {
    setProfileOpen(false);
    onSelectCategory(cat);
    onSearchChange("");
    setSearchOpen(false);
  };

  return (
    <>
      <style>{`#root .site-gradient-header { background: linear-gradient(to bottom, rgba(15, 15, 15, 0.85) 0%, transparent 100%); transition: background-color 200ms ease, backdrop-filter 200ms ease; } #root:has(.movie-detail-page) .site-gradient-header, #root:has(.now-showing-tone) .site-gradient-header { margin-bottom: -56px; } @media (min-width: 640px) { #root:has(.movie-detail-page) .site-gradient-header, #root:has(.now-showing-tone) .site-gradient-header { margin-bottom: -52px; } } #root .site-gradient-header[data-person-light="true"] { background: #fff; margin-bottom: 0; border-bottom: 1px solid #e5e5e5; } #root .site-gradient-header[data-person-light="true"] a { color: #454545; } #root .site-gradient-header[data-person-light="true"] a img { filter: brightness(0); } #root .site-gradient-header[data-person-light="true"] button[aria-label="Open search"], #root .site-gradient-header[data-person-light="true"] div:has(> input[type="search"]) { background: rgba(0,0,0,.06); color: #292929; border-color: rgba(0,0,0,.08); } #root .site-gradient-header[data-person-light="true"] div:has(> input[type="search"]) > :is(svg,input,button) { color: #292929; } #root .site-gradient-header[data-person-light="true"] input::placeholder { color: #555; } `}</style>
      <header data-person-light={lightPersonPage ? "true" : "false"} className="site-gradient-header static z-50 h-14 sm:h-[52px]" style={{ fontFamily: "var(--art-font-family)", letterSpacing: "normal" }}>
        <div className="relative z-50 mx-auto flex h-full items-center gap-3 sm:gap-6" style={{ width: "var(--catalog-width)", maxWidth: "calc(100vw - 32px)", boxSizing: "border-box", paddingInline: "0px" }}>
          <div className="flex shrink-0 items-center gap-2">
            <a
            href="/"
            onClick={(event) => {
              if (!event.ctrlKey && !event.metaKey && !event.shiftKey) {
                event.preventDefault();
                selectCategory("all");
              }
            }}
            className="flex h-10 w-auto shrink-0 items-center gap-2 whitespace-nowrap text-white/80 no-underline transition-colors hover:text-white select-none"
            style={{
              fontFamily: "var(--art-font-family)",
              fontSize: "14px",
              fontWeight: 400,
              letterSpacing: "normal",
            }}
            aria-label="ART Home"
            title="ART TV"
          >
            <svg viewBox="2.1 2.1 71.8 71.8" preserveAspectRatio="xMinYMid meet" aria-hidden="true" className="h-[27.4px] w-[27.4px] shrink-0" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="9.9" fill={lightPersonPage ? "#000" : "#fff"}/><circle cx="38" cy="12" r="9.9" fill={lightPersonPage ? "#000" : "#fff"}/><circle cx="64" cy="12" r="9.9" fill={lightPersonPage ? "#000" : "#fff"}/><g fill={lightPersonPage ? "#000" : "#fff"}><circle cx="38" cy="38" r="9.9"/><circle cx="64" cy="38" r="9.9"/><circle cx="38" cy="64" r="9.9"/><circle cx="64" cy="64" r="9.9"/></g></svg>
            </a>
            <a href="/movies" onClick={(event) => {
              if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
                event.preventDefault();
                selectCategory("movie");
              }
            }} className="flex h-10 items-center whitespace-nowrap text-[14px] font-medium text-white/70 no-underline transition-colors hover:text-white" aria-current={currentCategory === "movie" ? "page" : undefined}>
              CINEMA
            </a>
          </div>

          <div className="ml-auto flex shrink-0 items-center">
            <div ref={searchRef} className="relative">
            {searchOpen && account ? (
              <div className="flex h-11 w-[360px] max-w-[60vw] items-center gap-2 bg-white/60 px-3 backdrop-blur-md">
                <Search className={`h-4 w-4 shrink-0 text-white/70`} aria-hidden="true" />
                <input
                  autoFocus
                  type="search"
                  placeholder={t("Search...")}
                  value={dropdownQuery}
                  onChange={(event) => setDropdownQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setDropdownQuery("");
                      setSearchOpen(false);
                    }
                  }}
                  className={`min-w-0 flex-1 bg-transparent text-[15px] font-normal outline-none text-white placeholder:text-white/55`}
                  aria-label="Search movies, shows and anime"
                />
                <button
                  type="button"
                  onClick={() => {
                    setDropdownQuery("");
                    setSearchOpen(false);
                  }}
                  className="rounded-full p-1 text-white/70 transition hover:bg-white/[0.08] hover:text-white"
                  aria-label="Close search"
                  title="Close search"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => { if (!account) { openSignIn(); return; } setSearchOpen(true); }}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border-0 bg-white/[.08] backdrop-blur-md px-3.5 py-1.5 text-sm text-white/85 transition hover:bg-white/15 focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/60"
                aria-label="Open search"
                title="Search"
              >
                <Search className="h-[18px] w-[18px] shrink-0" strokeWidth={1.5} aria-hidden="true" /><span className="hidden sm:inline">{t("Search...")}</span>
              </button>
            )}

            {searchOpen && account && <div className="absolute right-0 top-full z-[60] w-full max-h-[70vh] overflow-y-auto bg-white p-3 text-[#222] shadow-lg">
              <p className="mb-2 text-xs text-[#888]">{dropdownQuery.trim()?"Results":"Suggested"}</p>
              {dropdownItems.map(item=><button key={item.type+":"+item.id} type="button" onClick={()=>{setSearchOpen(false);setDropdownQuery("");onOpenDetails?.(item);}} className="flex w-full items-center gap-3 py-0.5 text-left hover:bg-black/5">
                {item.poster_path ? <img src={item.poster_path.startsWith("http")?item.poster_path:"https://image.tmdb.org/t/p/w185"+item.poster_path} alt="" className="h-[60px] w-[40px] shrink-0 object-contain"/> : <span className="h-[60px] w-[40px] shrink-0 bg-neutral-200"/>}
                <span className="min-w-0"><span className="block truncate text-sm font-medium">{item.title}</span><span className="block truncate text-sm text-[#888]">{item.crew?.filter(p=>p.job==="Director").map(p=>p.name).filter((name,i,all)=>all.indexOf(name)===i).join(", ") || item.release_date?.slice(0,4)}</span></span>
              </button>)}
              {searchPending && <p role="status" className="py-3 text-sm text-[#888]">Searching…</p>}
              {!searchPending && remoteSearch?.query===query && remoteSearch.failed && <p role="status" className="py-3 text-sm text-[#888]">Search temporarily unavailable</p>}
              {!searchPending && !dropdownItems.length && !remoteSearch?.failed && <p className="py-3 text-sm text-[#888]">No results</p>}
            </div>}
            </div>

            <div ref={profileRef} className="relative ml-3 shrink-0">
              {account ? (
              <button type="button" aria-label="Profile" aria-expanded={profileOpen} aria-controls="profile-menu" title="Profile"
                onClick={() => setProfileOpen(open => !open)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-[11px] font-semibold text-white transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                <svg viewBox="0 0 64 64" className="h-full w-full text-white/90" fill="currentColor" aria-hidden="true"><circle cx="32" cy="23.5" r="9.5"/><path d="M16 46.5Q12 46.5 14 42Q18 34 32 34Q46 34 50 42Q52 46.5 48 46.5Z"/></svg>
              </button>
              ) : (
                <button type="button" onClick={openSignIn} className="flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[#007aff] px-3 text-[13px] font-normal text-white transition hover:bg-[#1685ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true"><circle cx="8" cy="4.5" r="2.7"/><path d="M2.5 13c0-3 2.4-4.7 5.5-4.7s5.5 1.7 5.5 4.7v.7h-11z"/></svg>
                  <span className="whitespace-nowrap">{t("Sign In")}</span>
                </button>
              )}
              {account && profileOpen && (
                <div id="profile-menu" className="absolute right-0 top-full z-50 mt-3 w-[190px] max-w-[calc(100vw-32px)] rounded-none bg-white py-1 text-[#777] shadow-[0_3px_12px_rgba(0,0,0,0.16)] tracking-normal">
                  <span aria-hidden="true" className="pointer-events-none absolute -top-2 right-[6px] h-0 w-0 border-x-[8px] border-b-[8px] border-x-transparent border-b-white" />
                  {account ? <>
                    <div className="flex items-center gap-2 border-b border-[#e9e9e9] px-4 py-3 text-[14px] font-normal"><UserRound size={16}/><span className="truncate">{account.username}</span><Check className="ml-auto text-green-600" size={16}/></div>
                    <div className="relative" onMouseEnter={() => setHomeMenuOpen(true)} onMouseLeave={() => setHomeMenuOpen(false)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHomeMenuOpen(false); }}>
                      <button type="button" aria-expanded={homeMenuOpen} aria-controls="profile-home-styles" onClick={() => setHomeMenuOpen(true)} className="flex w-full items-center gap-2 rounded-none px-4 py-2 text-left text-[14px] font-normal hover:bg-black/5"><Home className="h-4 w-4"/>Home<ChevronRight className="ml-auto h-4 w-4"/></button>
                      {homeMenuOpen && <div id="profile-home-styles" className="w-full bg-white py-1 shadow-[0_3px_12px_rgba(0,0,0,0.16)] sm:absolute sm:left-full sm:top-0 sm:w-[120px]">
                        {["1","2"].map(style => <button key={style} type="button" aria-pressed={detailStyle===style} onClick={() => chooseDetailStyle(style)} className="flex w-full items-center justify-between px-4 py-2 text-left text-[14px] font-normal hover:bg-black/5">Style {style}{detailStyle===style && <Check size={14} className="text-green-600"/>}</button>)}
                      </div>}
                    </div>
                    <button type="button" onClick={() => selectCategory("watchlist")} className="flex w-full items-center gap-2 rounded-none px-4 py-2 text-left text-[14px] font-normal hover:bg-black/5"><Bookmark className="h-4 w-4"/>{t("Watchlist")}</button>
                    <button type="button" onClick={() => selectCategory("continue")} className="flex w-full items-center gap-2 rounded-none px-4 py-2 text-left text-[14px] font-normal hover:bg-black/5"><Clock className="h-4 w-4"/>{t("Continue Watching")}</button>
                    {onAddMovie && <button type="button" onClick={() => { selectCategory("all"); onAddMovie(); }}
                      className="flex w-full items-center gap-2 rounded-none px-4 py-2 text-left text-[14px] font-normal hover:bg-black/5">
                      <Plus size={16}/> Add Movie
                    </button>}
                    <div className="border-t border-[#e9e9e9] mt-1 pt-1">
                      <button type="button" onClick={() => void handleSignOut()} className="flex w-full items-center gap-2 rounded-none px-4 py-2 text-left text-[14px] font-normal hover:bg-black/5"><LogOut className="h-4 w-4"/>{t("Sign Out")}</button>
                    </div>
                  </> : <button type="button" onClick={openSignIn} className="flex w-full items-center gap-2 rounded-none px-4 py-2 text-left text-[14px] font-normal hover:bg-black/5"><UserRound className="h-4 w-4"/>{t("Sign In")}</button>}
                </div>
              )}
            </div>


          </div>
        </div>


      </header>

      {signInOpen && createPortal((
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-black/65 px-4 py-8 backdrop-blur-[5px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !authBusy) setSignInOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="shuhart-sign-in-title"
            className="relative w-full max-w-[740px] rounded-[18px] bg-white px-6 pb-8 pt-9 text-center text-[#1d1d1f] shadow-[0_24px_90px_rgba(0,0,0,0.38)] sm:px-12 sm:pb-10 sm:pt-10"
          >
            <button
              type="button"
              onClick={() => !authBusy && setSignInOpen(false)}
              className="absolute left-5 top-5 flex h-9 w-9 items-center justify-center rounded-full bg-[#f0f0f2] text-[#68686d] transition hover:bg-[#e5e5e8] hover:text-black"
              aria-label="Close sign in"
              title="Close"
            >
              <X className="h-5 w-5" />
            </button>

{authBusy ? (
            <div
              className="flex min-h-[460px] w-full items-center justify-center"
              role="status"
              aria-live="polite"
              aria-label="Kirish tekshirilmoqda"
            >
              <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-[#dedee2] border-t-[#222226]" />
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[430px]">


              <h2
                id="shuhart-sign-in-title"
                className="text-[25px] font-semibold tracking-normal text-[#1d1d1f] sm:text-[29px]"
              >
                {authMode === "login" ? "Welcome to Art" : "Create your SHUHART Account"}
              </h2>
              <p className="mx-auto mt-2 max-w-full text-[15px] leading-6 text-[#77777d] sm:text-base">
                {authMode === "login"
                  ? "Enter your username and password to continue watching."
                  : "Add your email, choose a username and create a password."}
              </p>



              <div className="mx-auto mt-5 grid w-full grid-cols-1 rounded-lg bg-[#f1f2f4] p-1">
                <button type="button" onClick={() => { setAuthMode("login"); setAuthError(""); }} className="rounded-md py-2.5 text-sm font-semibold bg-white text-[#1d1d1f] shadow-sm">
                  Sign In
                </button>
              </div>

              <form
                onSubmit={handleAuthSubmit}
                className="mx-auto mt-4 flex w-full max-w-none flex-col gap-3"
              >
                {authMode === "register" && (
                  <>
                    <label className="sr-only" htmlFor="shuhart-email">Email address</label>
                    <input
                      id="shuhart-email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      required
                      placeholder="Email address"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className="h-[50px] w-full rounded-[10px] border border-[#b9b9bf] bg-white px-4 text-[15px] text-[#1d1d1f] outline-none transition placeholder:text-[#8b8b91] focus:border-[#007aff] focus:ring-2 focus:ring-[#007aff]/15"
                    />
                  </>
                )}
                <label className="sr-only" htmlFor="shuhart-username">
                  {authMode === "login" ? "Username or email" : "Username"}
                </label>
                <input
                  id="shuhart-username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  minLength={3}
                  maxLength={authMode === "login" ? 254 : 24}
                  required
                  autoFocus
                  placeholder={authMode === "login" ? "Username or Email" : "Username"}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className="h-[50px] w-full rounded-[10px] border border-[#b9b9bf] bg-white px-4 text-[15px] text-[#1d1d1f] outline-none transition placeholder:text-[#8b8b91] focus:border-[#007aff] focus:ring-2 focus:ring-[#007aff]/15"
                />
                <label className="sr-only" htmlFor="shuhart-password">Password</label>
                <input
                  id="shuhart-password"
                  type="password"
                  autoComplete={authMode === "register" ? "new-password" : "current-password"}
                  minLength={8}
                  maxLength={128}
                  required
                  placeholder="Password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="h-[50px] w-full rounded-[10px] border border-[#b9b9bf] bg-white px-4 text-[15px] text-[#1d1d1f] outline-none transition placeholder:text-[#8b8b91] focus:border-[#007aff] focus:ring-2 focus:ring-[#007aff]/15"
                />

                {authError && (
                  <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-left text-sm text-red-700">
                    {authError}
                  </p>
                )}

                <img
                  src="/account-people-mark.svg"
                  alt="Account"
                  className="mx-auto mb-1 mt-1 h-[40px] w-[58px] object-contain"
                />

                <button
                  type="submit"
                  disabled={authBusy}
                  className="mt-5 h-[48px] w-full max-w-[342px] self-center rounded-[9px] bg-[#007aff] text-[15px] font-normal text-white transition hover:bg-[#1685ff] active:bg-[#0066cc] disabled:cursor-wait disabled:opacity-60"
                >
                  {authMode === "login" ? "Sign In" : "Create Account"}
                </button>
              </form>
            </div>
          )}
          </section>
        </div>
      ), document.body)}
    </>
  );
};
