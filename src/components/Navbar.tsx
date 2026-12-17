import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search, X, Bookmark, UserRound, LogOut, Check, Clock } from "lucide-react";
import type { MediaType } from "../types/media.ts";
import {
  getCurrentAccount,
  loginAccount,
  logoutAccount,
  registerAccount,
  type ShuhartAccount,
} from "../services/accountAuth.ts";

export type NavCategory = "all" | MediaType | "watchlist" | "continue" | "browse";

interface NavbarProps {
  currentCategory: NavCategory;
  onSelectCategory: (cat: NavCategory) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
}) => {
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

  const selectCategory = (cat: NavCategory) => {
    setProfileOpen(false);
    onSelectCategory(cat);
    onSearchChange("");
    setSearchOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 h-14 bg-[#14181B] sm:h-[52px]" style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Helvetica Neue", Arial, sans-serif', letterSpacing: "-0.015em" }}>
        <div className="relative mx-auto flex h-full items-center gap-3 sm:gap-6" style={{ width: "var(--catalog-width)", maxWidth: "calc(100vw - 32px)", boxSizing: "border-box", paddingInline: "0px" }}>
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
            <span className="text-[14px] font-normal text-white/70">Open TV</span>
          </a>

          <nav className="absolute left-1/2 flex -translate-x-1/2 items-center" aria-label="Main Navigation">
            <a href="/movies" onClick={(event) => {
              if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
                event.preventDefault();
                selectCategory("movie");
              }
            }} className="whitespace-nowrap text-[13px] font-semibold leading-tight text-white no-underline transition-opacity hover:opacity-80 sm:text-[17px]" aria-current={currentCategory === "movie" ? "page" : undefined}>
              Now Showing
            </a>
          </nav>

          <div className="ml-auto flex items-center">
            {searchOpen && account ? (
              <div className="flex h-7 w-[172px] max-w-[24vw] sm:max-w-[36vw] items-center gap-1.5 rounded-[4px] border border-white/80 bg-black px-1.5">
                <Search className="h-4 w-4 shrink-0 text-white/70" aria-hidden="true" />
                <input
                  autoFocus
                  type="search"
                  placeholder="Search"
                  value={searchQuery}
                  onChange={(event) => onSearchChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      onSearchChange("");
                      setSearchOpen(false);
                    }
                  }}
                  className="min-w-0 flex-1 bg-transparent text-[15px] font-normal text-white outline-none placeholder:text-white/55"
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
                className="flex h-7 w-[172px] max-w-[24vw] sm:max-w-[36vw] items-center gap-1.5 rounded-[4px] border border-white/80 bg-black px-1.5 text-[15px] font-normal text-white/55 transition hover:border-white"
                aria-label="Open search"
                title="Search"
              >
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Search</span>
              </button>
            )}

            <div ref={profileRef} className="relative ml-3 shrink-0">
              {account ? (
              <button type="button" aria-label="Profile" aria-expanded={profileOpen} aria-controls="profile-menu" title="Profile"
                onClick={() => setProfileOpen(open => !open)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-[#8295bc] text-[11px] font-semibold text-white transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                <img src="data:image/webp;base64,UklGRlQEAABXRUJQVlA4IEgEAACwEwCdASpAAEAAPrVMnUqnJKKhs/s8AOAWiWwAvRl41v525k9/5X15WM9tvPMB5unpd/yO+pegB0tn7b0K/m794ycKvR9Tqm1WVd/ef8hAppZZWK1D/PS+XP/muOfMpuwNJkPkR9rbR3/uryKm1grESBf9ocJAEFPtv5cXMtiUSvOnwrXrnGX5ThlkRgbN2E1rGFYqR9SPmTx+EUNgpLnrsGqpjzgAAP7+125LqS4Ejj8rJVMFIAE/e/ieVJn8Zmv5z8PvC0KrP19PqACjG8dSo3HiQ+fs5amqogkBsmpfiTiAcrO9bwA3Lt4cHp/F5RGZx3DrhnQW9O9tDjkXkxjnbrtz8p+srYNH96ySCb0AWKRbAipMgl0wHI2lV0w5JUy7HYhlfVKPqV4LVTjp9kwrNN49RP1eVivOPlFLmCKvmd/J7OrMb6F3waS2fsrETgLdZSAMGDdWXfdGy4CDheN9ZipY0FT+k+U1NhmVN7JcOn53T8oCOUFQTsfphH7BIoXNJQGi+GZZoh5vpo7NbHDoxv++ny2UkxSGgMGT9TGg5W+YK6uBazKZTRAYt/xMspsy4BjsvEpZWhBH16WMbTaCdip2qgH+DfPi3ilQpV6JfEQZ0glqBi6CML8mEIjvuV2pMng1OtwfVUZ/K0DwUiiVll5kz4sp8u5dues9o9K3ewHySUNhkLaZ4V/n6t/YHdL0v4r2Abh2/razxy8J+liqVfbsMKyBC+h/sDSx1FGv/QYiBz8mQWBzwHCholy+ETfAv+Zy9mVaOkRmCrGGRV5aya/Wc2RyIp9jju+m+fdkEWKiQZd7h/OrsXEve5rMqzfzlZ2HeIsSEeJXy9f2eq19/1BFTzDOG066gy13m0NXxxQrch43UYOxfqyffCZcsdnSLuehnxyk+BawQQGfCbo+3N81rQ6KBNT6XI3vIlg+V4LzU6IpiKXT/YG5gJ6munY/xhgmLXS0w2Z36rIXr/+SM+QSdDSDw8Zf/9XF/ifcTvGuzMxHzwypfdGPTKKDn4+PdffyQY7UWQWVEgttPG7/t1jock5k0TSGqzghmH+VOCmhg4VEZmjTjkdqeMQSVju/Qp+n/N7Bbfu/o0pqKxrPA9J/4yx1/i+hwNS6EB+worq+iCcFI2XWHoCFlOUItjCMv9OSnC2NR7eUymNZTs7GfThPsaD5P4TL9w4KTqj+rwp+u7NO3PmOjVSxU6dpDbYutOBw0LRVHdzrmLLJ5V+ovlBvrWqsG7WqRCTVT/Qe+ZftOl2unMfTXS9a3PBTzws77BWo/1SBOsOy/goClUt+pJxh+YzbegL+NJw1HpxcRh2W1riKWV0H2oK1jFXAZJLIkCVRJHdqXZoSetR5fY374H1ige+IZ6ts8gLVbGdK6VvWJdaDKOmu23rFAtuYzQZoILePxhhNjBl9+f74PE96z3CoaocmVzJ5yfJzCRWhtfn5G8lpuAAA" alt="" className="h-full w-full rounded-full object-cover" />
              </button>
              ) : (
                <button type="button" onClick={openSignIn} className="flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[#007aff] px-3 text-[13px] font-semibold text-white transition hover:bg-[#1685ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true"><circle cx="8" cy="4.5" r="2.7"/><path d="M2.5 13c0-3 2.4-4.7 5.5-4.7s5.5 1.7 5.5 4.7v.7h-11z"/></svg>
                  <span className="whitespace-nowrap">Sign In</span>
                </button>
              )}
              {account && profileOpen && (
                <div id="profile-menu" className="absolute right-0 top-full z-50 mt-2 w-[210px] overflow-hidden rounded-[14px] border border-black/10 bg-white/75 p-1 text-[#252525] shadow-[0_8px_30px_rgba(0,0,0,0.18)] backdrop-blur-2xl backdrop-saturate-150">
                  {account ? <>
                    <div className="flex items-center gap-2.5 border-b border-black/10 px-2.5 py-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#8295bc] text-[10px] font-semibold text-white">{account.username.trim().split(/[\s_.-]+/).map(part => part[0]).join("").slice(0,2).toUpperCase() || "U"}</span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{account.username}</span>
                      <span aria-label="Active account" className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#30c85a] text-white"><Check className="h-3 w-3" strokeWidth={3}/></span>
                    </div>
                    <button type="button" onClick={() => selectCategory("watchlist")} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-3 text-left text-sm hover:bg-black/5"><Bookmark className="h-4 w-4"/>Watchlist</button>
                    <button type="button" onClick={() => selectCategory("continue")} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-3 text-left text-sm hover:bg-black/5"><Clock className="h-4 w-4"/>Continue Watching</button>
                    <div className="border-t border-black/10">
                      <button type="button" onClick={() => void handleSignOut()} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-3 text-left text-sm text-[#c52232] hover:bg-black/5"><LogOut className="h-4 w-4"/>Sign Out</button>
                    </div>
                  </> : <button type="button" onClick={openSignIn} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-3 text-left text-sm hover:bg-black/5"><UserRound className="h-4 w-4"/>Sign In</button>}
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
