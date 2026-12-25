import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { createPortal } from "react-dom";
import { Search, X, Bookmark, UserRound, LogOut, Check, Clock, LockKeyhole, Plus } from "lucide-react";
import type { MediaType } from "../types/media.ts";
import {
  adultProfileRequest, isAdultProfile, selectStandardProfile,
  getCurrentAccount,
  loginAccount,
  logoutAccount,
  registerAccount,
  type ShuhartAccount,
} from "../services/accountAuth.ts";


const uiWords: Record<string, [string,string]> = {
  "My Profile":["Mening profilim","Мой профиль"], "Adult Profile":["Kattalar profili","Взрослый профиль"],
  "Create PIN":["PIN yaratish","Создать PIN"], "Enter PIN":["PIN kiriting","Введите PIN"],
  "Confirm PIN":["PINni takrorlang","Повторите PIN"], "Account password":["Hisob paroli","Пароль аккаунта"],
  "Cancel":["Bekor qilish","Отмена"], "Unlock":["Ochish","Открыть"],
  "PINs do not match":["PINlar mos kelmadi","PIN не совпадают"],
  "Try again in 15 minutes":["15 daqiqadan so‘ng qayta urining","Повторите через 15 минут"],
  "Incorrect PIN or password":["PIN yoki parol noto‘g‘ri","Неверный PIN или пароль"],
  "Profile unavailable":["Profilni ochib bo‘lmadi","Профиль недоступен"],
  "Movies":["Filmlar","Фильмы"],"Series":["Seriallar","Сериалы"],"Genres":["Janrlar","Жанры"],"Collections":["To‘plamlar","Коллекции"],"Search...":["Qidirish...","Поиск..."],"Sign In":["Kirish","Войти"],"Watchlist":["Tomosha ro‘yxati","Список просмотра"],"Continue Watching":["Tomoshani davom ettirish","Продолжить просмотр"],"Sign Out":["Chiqish","Выйти"],"Watch":["Tomosha qilish","Смотреть"],"Watch Now":["Hozir tomosha qilish","Смотреть сейчас"],"Trailer":["Treyler","Трейлер"],"Watched":["Ko‘rilgan","Просмотрено"],"Share":["Ulashish","Поделиться"],"Directed by":["Rejissyor","Режиссёр"],"Cast":["Aktyorlar","Актёры"],"Crew":["Ijodiy guruh","Съёмочная группа"],"Cast & Crew":["Aktyorlar va ijodiy guruh","Актёры и съёмочная группа"],"Details":["Tafsilotlar","Подробности"],"Related":["O‘xshash filmlar","Похожие фильмы"],"Language":["Til","Язык"],"Budget":["Byudjet","Бюджет"],"Revenue":["Daromad","Сборы"],"Countries":["Mamlakatlar","Страны"],"Release Date":["Chiqarilgan sana","Дата выхода"],"Production":["Studiyalar","Производство"],"Film Collection":["Filmlar to‘plami","Коллекция фильмов"],"Retry":["Qayta urinish","Повторить"],"Season":["Fasl","Сезон"],"Seasons":["Fasllar","Сезоны"],"Episode":["Qism","Серия"],"Episodes":["Qismlar","Серии"],"Now Showing":["Hozir namoyishda","Сейчас в показе"],"Loading cast…":["Aktyorlar yuklanmoqda…","Загрузка актёров…"],"Loading episodes…":["Qismlar yuklanmoqda…","Загрузка серий…"]};
function useUiLanguage() {
 const [lang,setLang] = useState<"EN"|"UZ"|"RU">(()=>{try {const v=localStorage.getItem("art-ui-language");return v==="UZ"||v==="RU"?v:"EN";}catch{return "EN";}});
 useEffect(()=>{const update=()=>{const v=localStorage.getItem("art-ui-language");setLang(v==="UZ"||v==="RU"?v:"EN");};window.addEventListener("art-language",update);return()=>window.removeEventListener("art-language",update);},[]);
 const t=(key:string)=>lang==="EN"?key:uiWords[key]?.[lang==="UZ"?0:1]||key;
 return {lang,t};
}

export type NavCategory = "all" | MediaType | "watchlist" | "continue" | "browse";

interface NavbarProps {
  onAddMovie?: () => void;
  currentCategory: NavCategory;
  onSelectCategory: (cat: NavCategory) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onAddMovie,
  currentCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
}) => {
  const { pathname } = useLocation();
  const {t}=useUiLanguage();
  const isDetail = /^\/(movie|tv|anime)\/\d+(?:\/|$)/.test(pathname);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => { const update = () => setScrolled(window.scrollY > 8); update(); window.addEventListener("scroll", update, {passive:true}); return () => window.removeEventListener("scroll", update); }, []);
  const [adultActive, setAdultActive] = useState(isAdultProfile);
  const [pinMode, setPinMode] = useState<"setup"|"unlock"|"loading"|"failed"|null>(null);
  const [pinError, setPinError] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const pinDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const sync = () => setAdultActive(isAdultProfile());
    window.addEventListener("shuhart:library-scope-changed", sync);
    return () => window.removeEventListener("shuhart:library-scope-changed", sync);
  }, []);
  const [profileOpen, setProfileOpen] = useState(false);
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
    void getCurrentAccount().then((current) => {
      if (active) setAccount(current);
    });
    return () => {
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

  const openAdult = async () => {
    if (!account || adultActive) return;
    setProfileOpen(false);
    setPinError("");
    setPinMode("loading");
    pinDialog.current?.showModal();
    try {
      const configured = await adultProfileRequest(account,"status");
      setPinMode(configured ? "unlock" : "setup");
    } catch { setPinMode("failed"); }
  };

  const selectCategory = (cat: NavCategory) => {
    setProfileOpen(false);
    onSelectCategory(cat);
    onSearchChange("");
    setSearchOpen(false);
  };

  return (
    <>
      {account && createPortal(
        <dialog ref={pinDialog} aria-labelledby="adult-title" onCancel={e => { if (pinBusy) e.preventDefault(); }}
          onClose={() => setPinMode(null)}
          className="fixed m-auto w-[min(360px,92vw)] rounded-2xl bg-white p-6 text-[#171719] shadow-xl backdrop:bg-black/65">
          <h2 id="adult-title" className="mb-4 flex items-center gap-2 text-lg font-semibold"><LockKeyhole size={18}/>{t("Adult Profile")} · 18+</h2>
          <form className="grid gap-3" onSubmit={async e => {
            e.preventDefault();
            if (pinBusy || !account || (pinMode !== "setup" && pinMode !== "unlock")) return;
            const fields = new FormData(e.currentTarget);
            const pin = String(fields.get("pin"));
            if (pinMode === "setup" && pin !== fields.get("repeat")) return setPinError("PINs do not match");
            setPinBusy(true);
            setPinError("");
            try {
              await adultProfileRequest(account,pinMode,pin,String(fields.get("password") || ""));
              pinDialog.current?.close();
              selectCategory("all");
            } catch (err) {
              const code = err instanceof Error ? err.message : "";
              setPinError(code === "429" ? "Try again in 15 minutes" : code === "403" ? "Incorrect PIN or password" : "Profile unavailable");
            } finally { setPinBusy(false); }
          }}>
            {pinMode === "loading" && <p role="status">…</p>}
            {pinMode === "failed" && <p role="alert">{t("Profile unavailable")}</p>}
            {(pinMode === "setup" || pinMode === "unlock") && <>
              {pinMode === "setup" && <input required type="password" name="password" autoComplete="current-password" aria-label={t("Account password")} placeholder={t("Account password")} className="rounded-xl border border-black/20 p-3"/>}
              {(pinMode === "setup" ? ["pin","repeat"] : ["pin"]).map(name => (
                <label key={name} className="text-sm">{t(name === "repeat" ? "Confirm PIN" : pinMode === "setup" ? "Create PIN" : "Enter PIN")}
                  <input name={name} required type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" placeholder="••••" className="mt-1 block w-full rounded-xl border border-black/20 p-3 text-center text-xl tracking-[.5em]"/>
                </label>
              ))}
              {pinError && <p role="alert" className="text-sm text-red-700">{t(pinError)}</p>}
              <button disabled={pinBusy} className="rounded-full bg-black py-3 text-sm font-medium text-white">{pinBusy ? "…" : t(pinMode === "setup" ? "Create PIN" : "Unlock")}</button>
            </>}
            <button type="button" disabled={pinBusy} onClick={() => pinDialog.current?.close()} className="py-2 text-sm">{t("Cancel")}</button>
          </form>
        </dialog>,document.body)}
      <style>{`#root:has(.movie-detail-page) .film-overlay-header { position: fixed; inset: 0 0 auto; background: linear-gradient(to bottom, rgba(15, 15, 15, 0.85) 0%, transparent 100%); transition: background-color 200ms ease, backdrop-filter 200ms ease; } #root:has(.movie-detail-page) .film-overlay-header[data-scrolled="true"] { background: color-mix(in srgb, var(--film-header-tone, #14181B) 82%, transparent); backdrop-filter: blur(16px); } #root:not(:has(.movie-detail-page)) .film-overlay-header { background: #14181B; }`}</style>
      <header data-scrolled={scrolled ? "true" : "false"} className={`sticky top-0 z-50 h-14 sm:h-[52px] ${isDetail && !searchQuery.trim() ? "film-overlay-header" : "bg-[#14181B]"}`} style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Helvetica Neue", Arial, sans-serif', letterSpacing: "-0.015em" }}>
        <div className="relative mx-auto flex h-full items-center gap-3 sm:gap-6" style={{ width: isDetail ? "100%" : "var(--catalog-width)", maxWidth: isDetail ? "1320px" : "calc(100vw - 32px)", boxSizing: "border-box", paddingInline: isDetail ? "24px" : "0px" }}>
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
              fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Helvetica Neue", Arial, sans-serif',
              fontSize: "14px",
              fontWeight: 400,
              letterSpacing: "-0.015em",
            }}
            aria-label="ART TV Home"
            title="ART TV"
          >
            <img src="/art-tv-mark.svg" alt="" aria-hidden="true" className="h-[29px] w-[36px] shrink-0 object-contain" />
            <span className="text-[14px] font-normal text-white/70">Cinema</span>
          </a>

          {!isDetail && <nav className="absolute left-1/2 flex -translate-x-1/2 items-center" aria-label="Main Navigation">
            <a href="/movies" onClick={(event) => {
              if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
                event.preventDefault();
                selectCategory("movie");
              }
            }} className="whitespace-nowrap text-[13px] font-semibold leading-tight text-white no-underline transition-opacity hover:opacity-80 sm:text-[17px]" aria-current={currentCategory === "movie" ? "page" : undefined}>
              Now Showing
            </a>
          </nav>}

          <div className="ml-auto flex shrink-0 items-center">
            {searchOpen && account ? (
              <div className={`flex h-8 w-[172px] max-w-[30vw] sm:max-w-[36vw] items-center gap-2 rounded-full border px-3 focus-within:ring-1 focus-within:ring-white/50 ${isDetail ? "border-white/15 bg-black/45 backdrop-blur-md text-white/80" : "border-white/10 bg-white/5 backdrop-blur-sm"}`}>
                <Search className={`h-4 w-4 shrink-0 ${isDetail ? "text-white/80" : "text-white/70"}`} aria-hidden="true" />
                <input
                  autoFocus
                  type="search"
                  placeholder={t("Search...")}
                  value={searchQuery}
                  onChange={(event) => onSearchChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      onSearchChange("");
                      setSearchOpen(false);
                    }
                  }}
                  className={`min-w-0 flex-1 bg-transparent text-[15px] font-normal outline-none ${isDetail ? "text-white/80 placeholder:text-white/80" : "text-white placeholder:text-white/55"}`}
                  aria-label="Search movies, shows and anime"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange("");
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
                onClick={() => { if (!account) { openSignIn(); return; } selectCategory("browse"); setSearchOpen(true); }}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border-0 bg-white/[.08] backdrop-blur-md px-3.5 py-1.5 text-sm text-white/85 transition hover:bg-white/15 focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/60"
                aria-label="Open search"
                title="Search"
              >
                <Search className="h-[18px] w-[18px] shrink-0" strokeWidth={1.5} aria-hidden="true" /><span className="hidden sm:inline">{t("Search...")}</span>
              </button>
            )}

            <div ref={profileRef} className="relative ml-3 shrink-0">
              {account ? (
              <button type="button" aria-label="Profile" aria-expanded={profileOpen} aria-controls="profile-menu" title="Profile"
                onClick={() => setProfileOpen(open => !open)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-[#7e91b2] text-[11px] font-semibold text-white transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                <svg viewBox="0 0 64 64" className="h-full w-full" fill="white" aria-hidden="true"><circle cx="32" cy="23.5" r="9.5"/><path d="M16 46.5Q12 46.5 14 42Q18 34 32 34Q46 34 50 42Q52 46.5 48 46.5Z"/></svg>
              </button>
              ) : (
                <button type="button" onClick={openSignIn} className="flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[#007aff] px-3 text-[13px] font-semibold text-white transition hover:bg-[#1685ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true"><circle cx="8" cy="4.5" r="2.7"/><path d="M2.5 13c0-3 2.4-4.7 5.5-4.7s5.5 1.7 5.5 4.7v.7h-11z"/></svg>
                  <span className="whitespace-nowrap">{t("Sign In")}</span>
                </button>
              )}
              {account && profileOpen && (
                <div id="profile-menu" className="absolute right-0 top-full z-50 mt-2 w-[238px] overflow-hidden rounded-[16px] border border-black/10 bg-white p-1 text-[#252525] shadow-[0_8px_30px_rgba(0,0,0,0.18)] backdrop-blur-2xl backdrop-saturate-150">
                  {account ? <>
                    <button type="button" title={account.username} aria-pressed={!adultActive} onClick={() => {
                      if (adultActive) { selectStandardProfile(); selectCategory("all"); }
                      else setProfileOpen(false);
                    }} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-3 text-sm hover:bg-black/5">
                      <UserRound size={16}/>{t("My Profile")}{!adultActive && <Check className="ml-auto text-green-600" size={16}/>}
                    </button>
                    <button type="button" onClick={() => selectCategory("watchlist")} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-3 text-left text-sm hover:bg-black/5"><Bookmark className="h-4 w-4"/>{t("Watchlist")}</button>
                    <button type="button" onClick={() => selectCategory("continue")} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-3 text-left text-sm hover:bg-black/5"><Clock className="h-4 w-4"/>{t("Continue Watching")}</button>
                    <div className="my-1 border-t border-black/10 pt-1">
                      <button type="button" aria-pressed={adultActive} onClick={() => void openAdult()} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-3 text-sm font-semibold hover:bg-black/5">
                        <LockKeyhole size={16}/>{t("Adult Profile")}{adultActive && <Check size={15} className="text-green-600"/>}
                        <span className="ml-auto rounded-full bg-black/5 px-2 py-0.5 text-xs">18+</span>
                      </button>
                    </div>
                    {adultActive && onAddMovie && <button type="button" onClick={() => { selectCategory("all"); onAddMovie(); }}
                      className="flex w-full items-center gap-3 rounded-lg px-2.5 py-3 text-sm font-semibold hover:bg-black/5">
                      <Plus size={16}/> Add Movie
                    </button>}
                    <div className="border-t border-black/10">
                      <button type="button" onClick={() => void handleSignOut()} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-3 text-left text-sm text-[#c52232] hover:bg-black/5"><LogOut className="h-4 w-4"/>{t("Sign Out")}</button>
                    </div>
                  </> : <button type="button" onClick={openSignIn} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-3 text-left text-sm hover:bg-black/5"><UserRound className="h-4 w-4"/>{t("Sign In")}</button>}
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
                className="text-[25px] font-semibold tracking-[-0.035em] text-[#1d1d1f] sm:text-[29px]"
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
                  className="mt-5 h-[48px] w-full max-w-[342px] self-center rounded-[9px] bg-[#007aff] text-[15px] font-semibold text-white transition hover:bg-[#1685ff] active:bg-[#0066cc] disabled:cursor-wait disabled:opacity-60"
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
