import { useState } from "react";
import { Search, X, Menu, Bookmark } from "lucide-react";
import type { MediaType } from "../types/media.ts";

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

  const selectCategory = (cat: NavCategory) => {
    onSelectCategory(cat);
    onSearchChange("");
    setMobileMenuOpen(false);
    setSearchOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-black/[0.08] bg-white/95 backdrop-blur-xl sm:h-[60px]">
      <div className="mx-auto flex h-full w-full items-center gap-6 px-4 sm:px-7 lg:px-9">
        <a
          href="/"
          onClick={(event) => {
            if (!event.ctrlKey && !event.metaKey && !event.shiftKey) {
              event.preventDefault();
              selectCategory("all");
            }
          }}
          className="flex h-[42px] w-[58px] shrink-0 flex-col items-start justify-center overflow-visible text-[#1d1d1f] no-underline select-none"
          style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
          aria-label="SHUHART Home"
          title="SHUHART"
        >
          <span className="relative left-[5px] block origin-left scale-x-[0.8] text-[17px] font-bold leading-[0.9] tracking-[-0.075em]">
            ART
          </span>
          <span className="relative left-[5px] block origin-left scale-x-[0.88] text-[17px] font-medium leading-[0.9] tracking-[-0.085em]">
            shuh
          </span>
        </a>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main Navigation">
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
                    ? "bg-black/[0.06] text-[#1d1d1f] shadow-inner shadow-black/[0.03]"
                    : "text-[#6e6e73] hover:bg-black/[0.05] hover:text-[#1d1d1f]")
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
            <div className="flex w-52 items-center gap-2 border-b border-black/25 py-1.5 sm:w-64 lg:w-72">
              <Search className="h-4 w-4 shrink-0 text-[#6e6e73]" aria-hidden="true" />
              <input
                autoFocus
                type="search"
                placeholder="Search movies, shows, anime"
                value={searchQuery}
                onChange={(event) => onSearchChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    onSearchChange("");
                    setSearchOpen(false);
                  }
                }}
                className="min-w-0 flex-1 bg-transparent text-sm text-[#1d1d1f] outline-none placeholder:text-[#86868b]"
                aria-label="Search movies, shows and anime"
              />
              <button
                type="button"
                onClick={() => {
                  onSearchChange("");
                  setSearchOpen(false);
                }}
                className="rounded-full p-1 text-[#6e6e73] transition hover:bg-black/[0.05] hover:text-[#1d1d1f]"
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
              className="rounded-full p-2 text-[#1d1d1f] transition hover:bg-black/[0.05]"
              aria-label="Open search"
              title="Search"
            >
              <Search className="h-5 w-5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => selectCategory("continue")}
            className={
              "ml-1 rounded-full p-2 transition hover:bg-white/10 " +
              (currentCategory === "continue" ? "text-[#1d1d1f] bg-black/[0.06]" : "text-[#6e6e73] hover:text-[#1d1d1f]")
            }
            aria-label="Continue Watching"
            title="Continue Watching"
            aria-current={currentCategory === "continue" ? "page" : undefined}
          >
            <Bookmark className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="ml-2 rounded-lg p-2 text-[#1d1d1f] transition hover:bg-black/[0.05] md:hidden"
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          className="space-y-1 border-b border-black/[0.08] bg-white px-4 py-3 shadow-xl md:hidden"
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
                    ? "bg-black/[0.06] text-[#1d1d1f]"
                    : "text-[#6e6e73] hover:bg-black/[0.04] hover:text-[#1d1d1f]")
                }
                aria-current={active ? "page" : undefined}
              >
                {cat.label}
              </a>
            );
          })}
          <button
            type="button"
            onClick={() => selectCategory("continue")}
            className={
              "flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-semibold transition-colors " +
              (currentCategory === "continue" ? "bg-black/[0.06] text-[#1d1d1f]" : "text-[#6e6e73] hover:bg-black/[0.04] hover:text-[#1d1d1f]")
            }
          >
            <Bookmark className="h-4 w-4" />
            Continue Watching
          </button>
        </nav>
      )}
    </header>
  );
};
