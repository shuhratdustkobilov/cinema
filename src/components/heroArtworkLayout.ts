// Shared cinematic artwork geometry, based on the approved Bone Lake layout.
export const HERO_HEIGHT = "calc(clamp(420px, 30vw, 540px) + 56px)";
export const HERO_LEFT_MASK = "linear-gradient(to right, transparent 0%, rgba(0,0,0,.08) 5%, rgba(0,0,0,.25) 12%, rgba(0,0,0,.5) 20%, rgba(0,0,0,.75) 28%, rgba(0,0,0,.94) 36%, black 44%)";
export const HERO_BOTTOM = "linear-gradient(to top, var(--page-bg) 0%, var(--page-bg) 3.6%, color-mix(in srgb, var(--page-bg) 80%, transparent) 7%, color-mix(in srgb, var(--page-bg) 40%, transparent) 14%, transparent 23%)";
export const HERO_ART_CSS = `
.cinematic-hero { --hero-shell: min(84vw, 1600px, calc(100vw - 32px)); }
.cinematic-hero .cinematic-art { position: absolute; inset: 0 0 0 auto; width: var(--hero-shell); overflow: hidden; }
.cinematic-hero .cinematic-art > img { position: absolute; inset: 0 0 0 auto; margin-block: auto; width: auto; height: auto; max-width: 100%; max-height: 100%; object-fit: contain; object-position: right center; mask-image: ${HERO_LEFT_MASK}; -webkit-mask-image: ${HERO_LEFT_MASK}; }
@media (max-width: 767px) { .cinematic-hero { --hero-shell: calc(100vw - 32px); } }
@media (min-width: 1024px) { .cinematic-hero .cinematic-art { width: calc(var(--hero-shell) * .76); } }
`;
