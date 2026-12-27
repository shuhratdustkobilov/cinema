// Shared cinematic artwork geometry, based on the approved Bone Lake layout.
export const HERO_HEIGHT = "calc(clamp(420px, 30vw, 540px) + 56px)";
export const HERO_LEFT_MASK = "linear-gradient(to right, transparent 0%, transparent 3%, rgba(0,0,0,.025) 7%, rgba(0,0,0,.10) 12%, rgba(0,0,0,.25) 18%, rgba(0,0,0,.5) 25%, rgba(0,0,0,.75) 32%, rgba(0,0,0,.90) 38%, rgba(0,0,0,.975) 44%, black 49%)";
export const HERO_BOTTOM = "linear-gradient(to top, var(--page-bg) 0%, var(--page-bg) 4%, color-mix(in srgb, var(--page-bg) 98%, transparent) 8%, color-mix(in srgb, var(--page-bg) 90%, transparent) 14%, color-mix(in srgb, var(--page-bg) 72%, transparent) 21%, color-mix(in srgb, var(--page-bg) 45%, transparent) 29%, color-mix(in srgb, var(--page-bg) 18%, transparent) 37%, color-mix(in srgb, var(--page-bg) 3%, transparent) 45%, transparent 50%)";
export const HERO_ART_CSS = `
.cinematic-hero { --hero-shell: min(84vw, 1600px, calc(100vw - 32px)); }
.cinematic-hero .cinematic-art { position: absolute; inset: 0 0 0 auto; width: var(--hero-shell); overflow: hidden; mask-image: ${HERO_LEFT_MASK}; }
.cinematic-hero .cinematic-art > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 20%; }
@media (max-width: 767px) { .cinematic-hero { --hero-shell: calc(100vw - 32px); } }
@media (min-width: 1024px) { .cinematic-hero .cinematic-art { width: calc(var(--hero-shell) * .76); } }
`;
