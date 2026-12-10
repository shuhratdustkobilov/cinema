import { ShieldAlert, Cloud, Radio, Code2 } from "lucide-react";

export const Footer: React.FC = () => {
  return (
    <footer
      className="mt-20 pt-12 pb-8 text-xs"
      style={{
        borderTop: "1px solid #E5E5EA",
        background: "#FBFBFB",
        backdropFilter: "blur(12px)",
        color: "#6E6E73",
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div
          className="p-6 rounded-2xl space-y-3"
          style={{
            background: "#FAFAFA",
            border: "1px solid #E5E5EA",
          }}
        >
          <div
            className="flex items-center gap-2 text-sm font-semibold"
            style={{ color: "#6E6E73" }}
          >
            <ShieldAlert className="w-4 h-4" aria-hidden="true" />
            <span>Disclaimer & Entertainment Use Only</span>
          </div>
          <p className="text-[#6e6e73] leading-relaxed text-xs">
            <strong className="text-[#1d1d1f]">Vi-Play</strong> is an open-source
            demonstration application built exclusively for{" "}
            <strong className="text-[#1d1d1f]">
              entertainment and educational purposes
            </strong>
            . Vi-Play does not host, stream, scrape, upload, or store media
            files on its servers. All metadata and stream indices are provided
            by third-party external providers via your self-hosted Vyla API
            gateway. Users are responsible for ensuring compliance with all
            applicable local copyright and licensing regulations in their
            jurisdiction.
          </p>
        </div>

        {/* TMDB attribution required for poster and film metadata usage */}
        <section
          id="credits"
          className="flex items-center gap-3 rounded-2xl p-4"
          style={{ background: "#FAFAFA", border: "1px solid #E5E5EA" }}
          aria-label="TMDB credits"
        >
          <a
            href="https://www.themoviedb.org/about/logos-attribution"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0"
            aria-label="TMDB official logo and attribution guidelines"
          >
            <img
              src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_square_2-d537fb228cf3ded904ef09b136fe3fec72548ebc1fea3fbbd1ad9e36364db38b.svg"
              alt="TMDB"
              width={42}
              height={42}
              loading="lazy"
              className="h-[42px] w-[42px] object-contain"
            />
          </a>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#1d1d1f]">
              Film posters and metadata
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#6e6e73]">
              Movie posters and film metadata are sourced from{" "}
              <a
                href="https://www.themoviedb.org/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#1d1d1f] underline underline-offset-2"
              >
                The Movie Database (TMDB)
              </a>
              .
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#86868b]">
              This product uses the TMDB API but is not endorsed or certified by TMDB.
            </p>
          </div>
        </section>

        {/* Internal Link Columns for Crawlers & Navigation */}
        <div
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 py-6 text-xs"
          style={{ borderTop: "1px solid #E5E5EA" }}
        >
          <div>
            <h3 className="font-semibold text-[#1d1d1f] uppercase tracking-wider text-[11px] mb-3">
              Explore Catalog
            </h3>
            <ul className="space-y-2 text-[#6e6e73]">
              <li>
                <a href="/" className="hover:text-[#1d1d1f] transition-colors">
                  Home Catalog
                </a>
              </li>
              <li>
                <a
                  href="/movies"
                  className="hover:text-[#1d1d1f] transition-colors"
                >
                  HD Movies
                </a>
              </li>
              <li>
                <a href="/tv" className="hover:text-[#1d1d1f] transition-colors">
                  TV Series
                </a>
              </li>
              <li>
                <a href="/anime" className="hover:text-[#1d1d1f] transition-colors">
                  Anime Series & Films
                </a>
              </li>
              <li>
                <a
                  href="/watchlist"
                  className="hover:text-[#1d1d1f] transition-colors"
                >
                  Personal Watchlist
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-semibold text-[#1d1d1f] uppercase tracking-wider text-[11px] mb-3">
              Popular Genres
            </h3>
            <ul className="space-y-2 text-[#6e6e73]">
              <li>
                <a
                  href="/movies"
                  className="hover:text-[#1d1d1f] transition-colors"
                >
                  Action & Adventure
                </a>
              </li>
              <li>
                <a
                  href="/movies"
                  className="hover:text-[#1d1d1f] transition-colors"
                >
                  Sci-Fi & Fantasy
                </a>
              </li>
              <li>
                <a href="/tv" className="hover:text-[#1d1d1f] transition-colors">
                  Drama & Crime
                </a>
              </li>
              <li>
                <a href="/anime" className="hover:text-[#1d1d1f] transition-colors">
                  Shonen & Japanese Animation
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-semibold text-[#1d1d1f] uppercase tracking-wider text-[11px] mb-3">
              Partner Network
            </h3>
            <ul className="space-y-2 text-[#6e6e73]">
              <li>
                <a
                  href="https://mstream.eu.cc/"
                  target="_blank"
                  rel="noopener"
                  className="hover:text-[#1d1d1f] transition-colors"
                  title="MStream — Free Movies and TV Shows"
                >
                  MStream (Movies & TV)
                </a>
              </li>
              <li>
                <a
                  href="https://aniyume.qzz.io/"
                  target="_blank"
                  rel="noopener"
                  className="hover:text-[#1d1d1f] transition-colors"
                  title="Aniyume — HD Anime Streaming"
                >
                  Aniyume (Anime)
                </a>
              </li>
              <li>
                <a
                  href="https://aenime.qzz.io/"
                  target="_blank"
                  rel="noopener"
                  className="hover:text-[#1d1d1f] transition-colors"
                  title="Aenime — Online Anime Streaming"
                >
                  Aenime (Anime Streams)
                </a>
              </li>
              <li>
                <a
                  href="https://panelrift.eu.cc/"
                  target="_blank"
                  rel="noopener"
                  className="hover:text-[#1d1d1f] transition-colors"
                  title="Panelrift — Free Online Manhwa Reading Platform"
                >
                  Panelrift (Manhwa Reader)
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-semibold text-[#1d1d1f] uppercase tracking-wider text-[11px] mb-3">
              Platform & AI Index
            </h3>
            <ul className="space-y-2 text-[#6e6e73]">
              <li>
                <a
                  href="/llms.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#1d1d1f] transition-colors"
                >
                  llms.txt (AI Search)
                </a>
              </li>
              <li>
                <a
                  href="/llms-full.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#1d1d1f] transition-colors"
                >
                  llms-full.txt
                </a>
              </li>
              <li>
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#1d1d1f] transition-colors"
                >
                  Sitemap XML
                </a>
              </li>
              <li>
                <a
                  href="/robots.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#1d1d1f] transition-colors"
                >
                  Robots TXT
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-semibold text-[#1d1d1f] uppercase tracking-wider text-[11px] mb-3">
              Edge Infrastructure
            </h3>
            <ul className="space-y-2 text-[#6e6e73]">
              <li>Cloudflare Pages Edge</li>
              <li>Serverless Worker Gateway</li>
              <li>HLS.js Adaptive Streaming</li>
              <li>Multi-Provider Scrapers</li>
            </ul>
          </div>
        </div>

        {/* Brand row */}
        <div
          className="flex flex-col sm:flex-row items-center justify-between gap-6 pt-4"
          style={{ borderTop: "1px solid rgba(0,0,0,0.08)" }}
        >
          <div className="flex items-center gap-2.5">
            <a
              href="/"
              className="w-7 h-7 rounded-lg flex items-center justify-center overflow-hidden no-underline transition-all hover:scale-105"
              style={{
                background: "#F5F5F7",
                border: "1px solid #E5E5EA",
                boxShadow: "0 0 10px var(--color-accent-glow)",
              }}
              title="Vi-Play Home"
            >
              <img
                src="/favicon-96x96.png"
                alt="Vi-Play Logo"
                width={20}
                height={20}
                className="w-5 h-5 object-contain"
                onError={(e) => {
                  e.currentTarget.src = "/favicon-32x32.png";
                }}
              />
            </a>
            <a href="/" className="font-bold text-[#1d1d1f] text-base no-underline">
              Vi-<span style={{ color: "var(--color-accent)" }}>Play</span>
            </a>
            <span className="text-[#86868b]">|</span>
            <span className="text-[#6e6e73]">Movies · TV Shows · Anime</span>
          </div>

          {/* Stack badges */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6e6e73]">
            <span
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg"
              style={{
                background: "#F5F5F7",
                border: "1px solid #E5E5EA",
              }}
            >
              <Cloud className="w-3 h-3 text-orange-400" aria-hidden="true" />
              Cloudflare Pages
            </span>
            <span
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg"
              style={{
                background: "#F5F5F7",
                border: "1px solid #E5E5EA",
              }}
            >
              <Code2 className="w-3 h-3 text-amber-400" aria-hidden="true" />
              Worker Gateway
            </span>
            <span
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg"
              style={{
                background: "#F5F5F7",
                border: "1px solid #E5E5EA",
              }}
            >
              <Radio
                className="w-3 h-3"
                style={{ color: "var(--color-accent)" }}
                aria-hidden="true"
              />
              Vyla HLS Engine
            </span>
          </div>
        </div>

        {/* Copyright */}
        <div className="text-center text-[#86868b] text-[11px] pt-2">
          <p>
            © {new Date().getFullYear()} Vi-Play · For Entertainment Purposes
            Only · All Rights Reserved
          </p>
        </div>
      </div>
    </footer>
  );
};
