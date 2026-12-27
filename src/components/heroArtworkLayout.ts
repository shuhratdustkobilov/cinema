// Shared cinematic artwork geometry, based on the approved Bone Lake layout.
export const HERO_HEIGHT = "calc(clamp(420px, 30vw, 540px) + 56px)";
export const HERO_LEFT_MASK = "linear-gradient(to right, transparent 0%, rgba(0,0,0,.08) 5%, rgba(0,0,0,.25) 12%, rgba(0,0,0,.5) 20%, rgba(0,0,0,.75) 28%, rgba(0,0,0,.94) 36%, black 44%)";
export const HERO_BOTTOM = "transparent";
const HERO_VERTICAL_MASK = "linear-gradient(to top, transparent 0%, transparent 3.6%, rgba(0,0,0,.2) 13.5%, rgba(0,0,0,.6) 29.25%, black 45%)";
const HERO_ORGANIC_MASK = "radial-gradient(ellipse 85% 100% at 76% 18%, black 45%, rgba(0,0,0,.97) 58%, rgba(0,0,0,.82) 70%, rgba(0,0,0,.48) 83%, transparent 100%)";
export const HERO_ART_CSS = `
.cinematic-hero { --hero-shell: min(84vw, 1600px, calc(100vw - 32px)); }
.cinematic-hero .cinematic-art { position: absolute; inset: 0 0 0 auto; width: var(--hero-shell); overflow: hidden; mask-image: ${HERO_LEFT_MASK}, ${HERO_VERTICAL_MASK}, ${HERO_ORGANIC_MASK}; mask-composite: intersect; }
.cinematic-hero .cinematic-art > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 20%; }
@media (max-width: 767px) { .cinematic-hero { --hero-shell: calc(100vw - 32px); } }
@media (min-width: 1024px) { .cinematic-hero .cinematic-art { width: calc(var(--hero-shell) * .76); } }
`;
