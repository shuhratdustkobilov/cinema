import type { FC } from "react";

interface AwardNominee {
  id: string;
  title: string;
  image: string;
  awardCount: string;
  showCategory: string;
  performer: string;
  performerCategory: string;
  imagePosition?: string;
}

// The wording follows the supplied Awards shelf reference.
const nominees: AwardNominee[] = [
  {
    id: "slow-horses",
    title: "Slow Horses",
    image:
      "https://universalextras.co.uk/files/2025/10/Slow-Horses-Series-5-2025-TV-Series-Poster-Uni-versal-Extras.png",
    awardCount: "3 Golden Globes",
    showCategory: "Best Drama Series",
    performer: "Gary Oldman",
    performerCategory: "Best Actor in a Drama Series",
    imagePosition: "center 28%",
  },
  {
    id: "margos-got-money-troubles",
    title: "Margo's Got Money Troubles",
    image: "https://data2.nssmag.com/images/galleries/47510/margo-money-troubles.webp",
    awardCount: "3 Golden Globes",
    showCategory: "Best Comedy Series",
    performer: "Elle Fanning",
    performerCategory: "Best Actress in a Comedy Series",
    imagePosition: "center 35%",
  },
  {
    id: "widows-bay",
    title: "Widow's Bay",
    image:
      "https://cf-images.assettype.com/indulgexpress/2026-06-19/2c4j13xy/HP.jpg?auto=format%2Ccompress&w=1024",
    awardCount: "3 Golden Globes",
    showCategory: "Best Comedy Series",
    performer: "Matthew Rhys",
    performerCategory: "Best Actor in a Comedy Series",
    imagePosition: "center 28%",
  },
  {
    id: "shrinking",
    title: "Shrinking",
    image:
      "https://www.apple.com/tv-pr/articles/2025/12/apple-tv-unveils-trailer-for-season-three-of-its-emmy-award-nominated-comedy-shrinkingcreated-by-bill-lawrence-brett-goldstein-and-jason-segel/images/big-image/big-image-01/123025_Shrinking_S3_Trailer_Announcement_Big_Image_01_big_image_post.jpg.large_2x.jpg",
    awardCount: "3 Critics Choice Awards",
    showCategory: "Best Comedy Series",
    performer: "Jason Segel",
    performerCategory: "Best Actor in a Comedy Series",
    imagePosition: "center 25%",
  },
];

export const AwardsRow: FC = () => (
  <section className="mb-10 sm:mb-12" aria-labelledby="awards-row-title">
    <h2
      id="awards-row-title"
      className="mb-3 px-1 text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#1d1d1f]"
    >
      2027 Award Nominees
    </h2>

    <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto px-1 pb-1 scrollbar-none">
      {nominees.map((nominee) => (
        <article
          key={nominee.id}
          className="group relative aspect-[4/5] min-w-[250px] shrink-0 snap-start overflow-hidden rounded-[17px] border border-black/[0.06] bg-[#17191d] shadow-sm"
          style={{ width: "clamp(250px, 23vw, 310px)" }}
          aria-label={`${nominee.title}, ${nominee.awardCount}, ${nominee.performer}`}
        >
          <img
            src={nominee.image}
            alt={nominee.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
            style={{ objectPosition: nominee.imagePosition }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/10 to-black/90"
          />

          <div className="absolute inset-x-4 bottom-5 z-10 text-center text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">
            <p className="text-[9px] font-bold uppercase tracking-[0.28em] text-white/90">
              2027 Nominee
            </p>
            <p className="mt-2 text-[19px] leading-tight font-semibold tracking-[-0.035em] sm:text-[21px]">
              {nominee.awardCount}
            </p>
            <p className="mt-1 text-[11px] leading-snug font-medium text-white/95">
              {nominee.showCategory}
            </p>
            <p className="mt-3 text-[12px] leading-tight font-medium">
              {nominee.performer}
            </p>
            <p className="mt-0.5 text-[10px] leading-snug text-white/90">
              {nominee.performerCategory}
            </p>
          </div>
        </article>
      ))}
    </div>
  </section>
);
