import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Search, X, Menu, Bookmark, UserRound, LogOut } from "lucide-react";
import type { MediaType } from "../types/media.ts";
import {
  getCurrentAccount,
  loginAccount,
  logoutAccount,
  registerAccount,
  type ShuhartAccount,
} from "../services/accountAuth.ts";

export type NavCategory = "all" | MediaType | "watchlist" | "continue";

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(Boolean(searchQuery));
  const [signInOpen, setSignInOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [pendingSignInPath, setPendingSignInPath] = useState<string | null>(null);
  const [account, setAccount] = useState<ShuhartAccount | null>(null);

  const categories: {
    id: NavCategory;
    label: string;
    href: string;
  }[] = [
    { id: "all", label: "Home", href: "/" },
    { id: "movie", label: "Movies", href: "/movies" },
    { id: "tv", label: "TV Shows", href: "/tv" },
    { id: "anime", label: "Anime", href: "/anime" },
  ];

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
    try {
      await logoutAccount();
      setAccount(null);
      window.dispatchEvent(new Event("shuhart:account-logged-out"));
    } catch (error) {
      console.error("SHUHART sign out failed:", error);
    }
  };

  const selectCategory = (cat: NavCategory) => {
    onSelectCategory(cat);
    onSearchChange("");
    setMobileMenuOpen(false);
    setSearchOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 h-14 border-b border-white/[0.10] bg-[#000000] backdrop-blur-xl sm:h-[60px]">
        <div className="shuhart-content-shell relative flex h-full items-center gap-6">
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
              fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif',
              fontSize: "13px",
              fontWeight: 500,
              letterSpacing: "-0.015em",
            }}
            aria-label="ART TV Home"
            title="ART TV"
          >
            <img src="/art-tv-mark.svg" alt="" aria-hidden="true" className="h-[29px] w-[36px] shrink-0 object-contain" />
            <span>TV</span>
          </a>

          <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 md:flex" aria-label="Main Navigation">
            {categories.map((cat) => {
              const active = currentCategory === cat.id && !searchQuery;
              return (
                <a
                  key={cat.id}
                  href={cat.href}
                  onClick={(event) => {
                    if (!event.ctrlKey && !event.metaKey && !event.shiftKey) {
                      event.preventDefault();
                      selectCategory(cat.id);
                    }
                  }}
                  className={
                    "rounded-lg px-3.5 py-2 text-[14px] font-semibold no-underline transition-colors lg:px-4 " +
                    (active
                      ? "bg-white/[0.14] text-white shadow-inner shadow-white/[0.04]"
                      : "text-white/75 hover:bg-white/[0.08] hover:text-white")
                  }
                  aria-current={active ? "page" : undefined}
                >
                  {cat.label}
                </a>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center">
            {searchOpen ? (
              <div className="flex h-7 w-[172px] max-w-[36vw] items-center gap-1.5 rounded-[4px] border border-white/80 bg-black px-1.5">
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
                  className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/55"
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
                onClick={() => setSearchOpen(true)}
                className="flex h-7 w-[172px] max-w-[36vw] items-center gap-1.5 rounded-[4px] border border-white/80 bg-black px-1.5 text-sm text-white/55 transition hover:border-white"
                aria-label="Open search"
                title="Search"
              >
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Search</span>
              </button>
            )}

            {account && (
              <button
                type="button"
                onClick={() => selectCategory("continue")}
                className={
                  "ml-1 rounded-full p-2 transition hover:bg-white/[0.08] " +
                  (currentCategory === "continue" ? "text-white bg-white/[0.14]" : "text-white/75 hover:text-white")
                }
                aria-label="Continue Watching"
                title="Continue Watching"
                aria-current={currentCategory === "continue" ? "page" : undefined}
              >
                <Bookmark className="h-5 w-5" />
              </button>
            )}

            {account ? (
              <div className="ml-3 flex items-center gap-2">
                <span className="hidden max-w-[120px] truncate text-[13px] font-medium text-white/85 sm:block">
                  {account.username}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/20 px-3 text-[13px] font-semibold text-white transition hover:bg-white/10"
                  title="Sign Out"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={openSignIn}
                className="ml-3 inline-flex h-9 items-center gap-1.5 rounded-md bg-[#007AFF] px-3.5 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#1685ff] active:bg-[#0066cc]"
                aria-label="Sign In"
                title="Sign In"
              >
                <UserRound className="h-4 w-4" aria-hidden="true" />
                <span>Sign In</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="ml-2 rounded-lg p-2 text-white transition hover:bg-white/[0.08] md:hidden"
              aria-label="Toggle menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            className="space-y-1 border-b border-white/[0.10] bg-[#000000] px-4 py-3 shadow-xl md:hidden"
            aria-label="Mobile Navigation"
          >
            {categories.map((cat) => {
              const active = currentCategory === cat.id && !searchQuery;
              return (
                <a
                  key={cat.id}
                  href={cat.href}
                  onClick={(event) => {
                    if (!event.ctrlKey && !event.metaKey && !event.shiftKey) {
                      event.preventDefault();
                      selectCategory(cat.id);
                    }
                  }}
                  className={
                    "block rounded-lg px-4 py-3 text-sm font-semibold no-underline transition-colors " +
                    (active
                      ? "bg-white/[0.14] text-white"
                      : "text-white/75 hover:bg-white/[0.08] hover:text-white")
                  }
                  aria-current={active ? "page" : undefined}
                >
                  {cat.label}
                </a>
              );
            })}
            {account && (
              <button
                type="button"
                onClick={() => selectCategory("continue")}
                className={
                  "flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-semibold transition-colors " +
                  (currentCategory === "continue" ? "bg-white/[0.14] text-white" : "text-white/75 hover:bg-white/[0.08] hover:text-white")
                }
              >
                <Bookmark className="h-4 w-4" />
                Continue Watching
              </button>
            )}
            {account && (
              <div className="flex items-center justify-between px-4 py-3 text-sm text-white/80">
                <span>{account.username}</span>
                <button type="button" onClick={() => void handleSignOut()} className="font-semibold">
                  Sign Out
                </button>
              </div>
            )}
          </nav>
        )}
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

              <div className="mx-auto mt-5 grid w-full grid-cols-2 rounded-lg bg-[#f1f2f4] p-1">
                <button
                  type="button"
                  onClick={() => { setAuthMode("login"); setAuthError(""); }}
                  className={"rounded-md py-2.5 text-sm font-semibold transition " + (authMode === "login" ? "bg-white text-[#1d1d1f] shadow-sm" : "text-[#77777d]")}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthMode("register"); setAuthError(""); }}
                  className={"rounded-md py-2.5 text-sm font-semibold transition " + (authMode === "register" ? "bg-white text-[#1d1d1f] shadow-sm" : "text-[#77777d]")}
                >
                  Sign Up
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
