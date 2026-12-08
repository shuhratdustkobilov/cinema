(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const STORE_LIST = 'shuhart-watchlist-v2';
  const STORE_RECENT = 'shuhart-recent-v2';
  const state = { filter: 'all', search: '', sort: 'featured', current: null, watchlistOnly: false };
  const films = Array.isArray(window.SHUHART_FILMS) ? window.SHUHART_FILMS : [];
  const heroFilm = films.find(f => f.featured) || films[0];
  const grid = $('#film-grid');
  const modal = $('#film-modal');
  let toastTimer;
  let moviPlayerPromise = null;

  const readStore = key => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
  const saveStore = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
  const watchlist = () => readStore(STORE_LIST);
  const recent = () => readStore(STORE_RECENT);
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const safeUrl = value => { try { const u = new URL(value, location.href); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
  const isSaved = id => watchlist().includes(id);
  const formatCount = n => `${String(n).padStart(2, '0')} ${n === 1 ? 'TITLE' : 'TITLES'}`;

  function toast(message) {
    const el = $('#toast'); el.textContent = message; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2300);
  }
  function updateWatchlistCount() { $('#watchlist-count').textContent = watchlist().length; }

  function setHero(film) {
    if (!film) return;
    $('#hero-backdrop').style.backgroundImage = `url("${safeUrl(film.backdrop || film.poster)}")`;
    $('#hero-kicker').textContent = `A FILM BY ${String(film.director || 'SHUHART').toUpperCase()}`;
    $('#hero-title').innerHTML = film.title.includes(': ') ? `${escapeHtml(film.title.split(': ')[0])}:<br><em>${escapeHtml(film.title.split(': ').slice(1).join(': '))}</em>` : escapeHtml(film.title);
    $('#hero-meta').innerHTML = [film.year, film.runtime, (film.genres || []).slice(0, 2).join(' · ')].map((v, i) => `${i ? '<i></i>' : ''}<span>${escapeHtml(v)}</span>`).join('') + `<i></i><span class="rating">★ ${escapeHtml(film.rating)}</span>`;
    $('#hero-description').textContent = film.note || film.description;
    $('#hero-watch').onclick = () => openFilm(film.id, true);
    $('#hero-details').onclick = () => openFilm(film.id, false);
  }

  function cardTemplate(film) {
    const poster = safeUrl(film.poster);
    return `<article class="film-card" data-id="${escapeHtml(film.id)}" tabindex="0" role="button" aria-label="Open ${escapeHtml(film.title)} details">
      <div class="poster-wrap">
        <div class="poster-image" style="background-image:url('${poster}')"></div>
        <span class="poster-overline">SHUHART / SELECTED</span><span class="poster-rating">★ ${escapeHtml(film.rating)}</span>
        <div class="poster-copy"><strong>${escapeHtml(film.title)}</strong><small>${escapeHtml(film.year)} · ${(film.genres || []).slice(0, 2).map(escapeHtml).join(' / ')}</small></div>
        <div class="poster-hover"><span class="poster-play"><svg viewBox="0 0 24 24"><path d="m8 5 11 7-11 7z"></path></svg></span></div>
      </div>
      <div class="card-meta"><div><h3>${escapeHtml(film.title)}</h3><p>${escapeHtml(film.director || 'Director not listed')}</p></div><span class="card-meta-year">${escapeHtml(film.year)}</span></div>
      <div class="card-tags">${(film.genres || []).slice(0, 2).map(g => `<span>${escapeHtml(g)}</span>`).join('')}</div>
    </article>`;
  }

  function visibleFilms() {
    let list = [...films];
    if (state.watchlistOnly) list = list.filter(f => isSaved(f.id));
    if (state.filter !== 'all') list = list.filter(f => (f.genres || []).includes(state.filter) || (state.filter === 'Series' && f.type === 'Series'));
    if (state.search.trim()) {
      const q = state.search.trim().toLowerCase();
      list = list.filter(f => [f.title, f.originalTitle, f.director, f.country, ...(f.cast || '').split(','), ...(f.genres || [])].join(' ').toLowerCase().includes(q));
    }
    if (state.sort === 'rating') list.sort((a, b) => Number(b.rating) - Number(a.rating));
    if (state.sort === 'newest') list.sort((a, b) => b.year - a.year);
    if (state.sort === 'oldest') list.sort((a, b) => a.year - b.year);
    return list;
  }

  function renderFilms() {
    const list = visibleFilms();
    grid.innerHTML = list.map(cardTemplate).join('');
    $('#results-count').textContent = formatCount(list.length);
    $('#results-label').textContent = state.watchlistOnly ? 'YOUR WATCHLIST' : state.search ? 'SEARCH RESULTS' : 'EDITOR’S SELECTION';
    $('#empty-state').hidden = list.length > 0;
    grid.hidden = list.length === 0;
    $$('.film-card', grid).forEach(card => {
      const open = () => openFilm(card.dataset.id, false);
      card.addEventListener('click', open);
      card.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } });
    });
    renderContinue();
  }

  function rememberFilm(id) {
    saveStore(STORE_RECENT, [id, ...recent().filter(item => item !== id)].slice(0, 8));
    renderContinue();
  }

  function renderContinue() {
    const ids = recent().filter(id => films.some(f => f.id === id));
    const section = $('#continue-section');
    if (!ids.length) { section.hidden = true; return; }
    section.hidden = false;
    $('#continue-row').innerHTML = ids.slice(0, 4).map(id => {
      const film = films.find(f => f.id === id);
      return `<button class="continue-item" data-id="${escapeHtml(id)}"><span class="continue-thumb" style="background-image:url('${safeUrl(film.backdrop || film.poster)}')"></span><span class="continue-text"><strong>${escapeHtml(film.title)}</strong><small>${escapeHtml(film.year)} · Open details</small></span></button>`;
    }).join('');
    $$('.continue-item').forEach(button => button.addEventListener('click', () => openFilm(button.dataset.id, false)));
  }

  function loadMoviPlayer() {
    if (window.customElements?.get('movi-player')) return Promise.resolve();
    if (moviPlayerPromise) return moviPlayerPromise;
    moviPlayerPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.type = 'module';
      script.src = 'https://moviplayer.com/dist/element.js';
      script.async = true;
      let settled = false;
      const timer = setTimeout(() => { if (!window.customElements?.get('movi-player') && !settled) { settled = true; reject(new Error('MoviPlayer could not be loaded. Check your connection and try again.')); } }, 20000);
      script.onload = () => {
        if (!window.customElements?.whenDefined) { clearTimeout(timer); settled = true; reject(new Error('This browser does not support the required player component.')); return; }
        window.customElements.whenDefined('movi-player').then(() => { if (!settled) { settled = true; clearTimeout(timer); resolve(); } }).catch(error => { if (!settled) { settled = true; clearTimeout(timer); reject(error); } });
      };
      script.onerror = () => { if (!settled) { settled = true; clearTimeout(timer); reject(new Error('Could not download MoviPlayer from its CDN.')); } };
      document.head.appendChild(script);
    }).catch(error => { moviPlayerPromise = null; throw error; });
    return moviPlayerPromise;
  }

  function appendTracks(player, film) {
    const tracks = Array.isArray(film.subtitles) ? [...film.subtitles] : [];
    if (film.subtitleUrl) tracks.unshift({ src: film.subtitleUrl, label: film.subtitleLabel || 'English', srclang: film.subtitleLang || 'en' });
    tracks.forEach((item, index) => {
      const src = safeUrl(item.src || item.url); if (!src) return;
      const track = document.createElement('track'); track.kind = 'subtitles'; track.src = src;
      track.label = item.label || `Subtitle ${index + 1}`; track.srclang = item.srclang || item.lang || 'en';
      if ((item.format || '').toLowerCase() === 'srt' || /\.srt(?:$|[?#])/i.test(src)) track.setAttribute('data-format', 'srt');
      if (item.default || (index === 0 && !tracks.some(t => t.default))) track.default = true;
      player.appendChild(track);
    });
    (Array.isArray(film.audioTracks) ? film.audioTracks : []).forEach((audio, index) => {
      const src = safeUrl(audio.src || audio.url); if (!src) return;
      const el = document.createElement('source'); el.src = src; el.type = audio.type || 'audio/mp4';
      el.setAttribute('kind', 'audio'); el.setAttribute('srclang', audio.srclang || 'und'); el.setAttribute('label', audio.label || `Audio ${index + 1}`);
      if (audio.default) el.setAttribute('default', ''); player.appendChild(el);
    });
    (Array.isArray(film.videoSources) ? film.videoSources : []).forEach((quality, index) => {
      const src = safeUrl(quality.src || quality.url); if (!src) return;
      const el = document.createElement('source'); el.src = src; el.type = quality.type || 'video/mp4';
      if (quality.height) el.setAttribute('data-height', String(quality.height));
      if (quality.label) el.setAttribute('data-label', quality.label);
      if (quality.default || index === 0) el.setAttribute('data-default', ''); player.appendChild(el);
    });
  }

  function nativeFallback(film, url, isHls, shell, note, source, reason) {
    const video = document.createElement('video'); video.controls = true; video.playsInline = true; video.preload = 'metadata';
    video.poster = safeUrl(film.backdrop || film.poster); video.setAttribute('controlsList', 'nodownload');
    if (isHls && !video.canPlayType('application/vnd.apple.mpegurl')) {
      const script = document.createElement('script'); script.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js';
      script.onload = () => { if (window.Hls?.isSupported()) { const hls = new Hls(); hls.loadSource(url); hls.attachMedia(video); } else note.textContent = 'This browser cannot play the HLS stream.'; };
      script.onerror = () => { note.textContent = 'The HLS playback library could not be loaded.'; }; document.head.appendChild(script);
    } else video.src = url;
    if (safeUrl(film.subtitleUrl)) { const track = document.createElement('track'); track.kind = 'subtitles'; track.label = film.subtitleLabel || 'English'; track.srclang = film.subtitleLang || 'en'; track.src = safeUrl(film.subtitleUrl); track.default = true; video.appendChild(track); }
    shell.replaceChildren(video); source.textContent = isHls ? 'HLS FALLBACK' : 'HTML5 FALLBACK';
    note.textContent = `${reason} The browser's native player is being used as a fallback.`;
  }

  async function buildPlayer(film) {
    const shell = $('#player-shell'), note = $('#player-note'), source = $('#player-source');
    shell.innerHTML = '';
    const url = safeUrl(film.videoUrl);
    if (!url) {
      shell.innerHTML = '<div class="player-placeholder"><span class="placeholder-play">▶</span><strong>Ready when you are</strong><p>No video source is attached to this title yet. Add an authorised pCloud share link or direct video URL in <code>films.js</code>.</p></div>';
      source.textContent = 'SOURCE NOT ADDED'; note.textContent = 'Playback is not available for this title yet.'; return;
    }
    const type = String(film.videoType || '').toLowerCase();
    if (type === 'pcloud' || /pcloud\.link\/publink\/show/i.test(url)) {
      const frame = document.createElement('iframe'); frame.src = url; frame.title = `${film.title} — pCloud player`;
      frame.allow = 'autoplay; fullscreen; picture-in-picture'; frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin'; frame.loading = 'lazy';
      shell.appendChild(frame); source.textContent = 'PCLOUD SOURCE';
      note.textContent = 'This title is playing in the pCloud embedded player. The provider controls its own branding and playback interface.'; return;
    }
    if (type === 'youtube' || /youtube\.com\/embed\/|youtu\.be\//i.test(url)) {
      let embed = url;
      if (url.includes('youtu.be/')) embed = `https://www.youtube-nocookie.com/embed/${url.split('youtu.be/')[1].split(/[?&]/)[0]}`;
      else if (url.includes('watch?v=')) embed = `https://www.youtube-nocookie.com/embed/${new URL(url).searchParams.get('v')}`;
      const frame = document.createElement('iframe'); frame.src = embed; frame.title = `${film.title} — video`;
      frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'; frame.allowFullscreen = true;
      shell.appendChild(frame); source.textContent = 'YOUTUBE SOURCE'; note.textContent = 'This video is playing in the provider’s embedded player.'; return;
    }
    const directType = ['movi', 'mp4', 'hls', 'mkv', 'webm', 'mov', 'avi', 'ts', 'dash'].includes(type);
    const directExt = /\.(mp4|m3u8|mkv|webm|mov|avi|ts|mpd|ism)(?:$|[?#])/i.test(url);
    if (directType || directExt) {
      const isHls = type === 'hls' || /\.m3u8(?:$|[?#])/i.test(url);
      const player = document.createElement('movi-player');
      const sources = Array.isArray(film.videoSources) ? film.videoSources.filter(item => safeUrl(item.src || item.url)) : [];
      if (!sources.length) player.setAttribute('src', url);
      player.setAttribute('controls', ''); player.setAttribute('theme', 'dark'); player.setAttribute('sw', 'auto');
      player.setAttribute('playsinline', ''); player.setAttribute('resume', ''); player.setAttribute('resumekey', `shuhart-${film.id}`);
      player.setAttribute('subtitlepicker', ''); player.setAttribute('objectfit', 'contain'); player.setAttribute('poster', safeUrl(film.backdrop || film.poster));
      player.style.width = '100%'; player.style.height = '100%'; player.style.aspectRatio = '16 / 9';
      player.style.setProperty('--movi-primary', '#b9a2f5');
      player.style.setProperty('--movi-chrome-fg', '#f0edf7');
      player.style.setProperty('--movi-surface', 'rgba(12,13,19,.98)');
      player.style.setProperty('--movi-btn-size', '40px');
      appendTracks(player, film);
      player.addEventListener('error', event => { const detail = event.detail?.message || event.detail || 'Playback failed.'; note.textContent = `Player error: ${String(detail).slice(0, 180)} Check CORS and HTTP Range support on the source.`; });
      shell.replaceChildren(player); source.textContent = 'SHUHART PLAYER'; note.textContent = 'Loading the player…';
      try {
        await loadMoviPlayer();
        if (state.current?.id === film.id && modal.classList.contains('open')) note.textContent = 'Subtitles, audio tracks, playback speed, resume and fullscreen controls are available where supported by the source.';
      } catch (error) {
        if (state.current?.id === film.id && modal.classList.contains('open')) nativeFallback(film, url, isHls, shell, note, source, error.message || 'MoviPlayer could not be loaded.');
      }
      return;
    }
    shell.innerHTML = '<div class="player-placeholder"><strong>Unsupported video source</strong><p>Use a pCloud share page, an embedded YouTube URL, or a direct MP4 / HLS / MKV / WebM URL.</p></div>';
    source.textContent = 'INVALID SOURCE'; note.textContent = 'Check the source type in films.js.';
  }

  function openFilm(id, jumpToPlayer = false) {
    const film = films.find(item => item.id === id); if (!film) return;
    state.current = film; rememberFilm(id);
    $('#modal-hero').style.backgroundImage = `url("${safeUrl(film.backdrop || film.poster)}")`;
    $('#modal-label').textContent = `${film.type === 'Series' ? 'SERIES GUIDE' : 'FILM GUIDE'} · ${film.year}`;
    $('#modal-title').textContent = film.title;
    $('#modal-meta').innerHTML = [film.year, (film.genres || []).slice(0, 3).join(' / '), film.runtime, `★ ${film.rating}`, film.country].map(v => `<span>${escapeHtml(v)}</span>`).join('');
    $('#modal-description').textContent = film.description;
    $('#detail-facts').innerHTML = `<span><b>Country</b> ${escapeHtml(film.country)}</span><span><b>Runtime</b> ${escapeHtml(film.runtime)}</span><span><b>Genres</b> ${escapeHtml((film.genres || []).join(', '))}</span><span><b>Rating</b> ★ ${escapeHtml(film.rating)}</span>`;
    $('#modal-director').innerHTML = `<b>Director</b> ${escapeHtml(film.director)}`;
    $('#modal-cast').innerHTML = `<b>Cast</b> ${escapeHtml(film.cast)}`;
    $('#modal-watchlist').textContent = isSaved(id) ? '✓ In my list' : '＋ Add to my list';
    $('#modal-watchlist').onclick = () => toggleWatchlist(id);
    $('#modal-watch').onclick = () => { $('#player-shell').scrollIntoView({ behavior: 'smooth', block: 'center' }); if (!safeUrl(film.videoUrl)) toast('No video source is linked to this title yet.'); };
    buildPlayer(film);
    modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden';
    if (jumpToPlayer) setTimeout(() => $('#player-shell').scrollIntoView({ behavior: 'smooth', block: 'center' }), 180);
  }

  function closeModal() {
    modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); document.body.style.overflow = '';
    $('#player-shell').innerHTML = '<div class="player-placeholder"><span class="placeholder-play">▶</span><strong>Playback paused</strong><p>Open this title again whenever you are ready to continue.</p></div>';
    state.current = null;
  }

  function toggleWatchlist(id) {
    let list = watchlist();
    if (list.includes(id)) { list = list.filter(item => item !== id); toast('Removed from your list.'); }
    else { list.push(id); toast('Added to your list.'); }
    saveStore(STORE_LIST, list); updateWatchlistCount();
    if (state.current?.id === id) $('#modal-watchlist').textContent = isSaved(id) ? '✓ In my list' : '＋ Add to my list';
    if (state.watchlistOnly) renderFilms();
  }

  function syncFilters(activeButton) {
    $$('.filter-pill').forEach(button => button.classList.toggle('is-active', button === activeButton));
  }
  $('#filter-row').addEventListener('click', event => {
    const button = event.target.closest('[data-filter]'); if (!button) return;
    state.filter = button.dataset.filter; state.watchlistOnly = false; syncFilters(button); renderFilms();
  });
  $('#search-input').addEventListener('input', event => { state.search = event.target.value; $('#inline-search').value = state.search; renderFilms(); });
  $('#inline-search').addEventListener('input', event => { state.search = event.target.value; $('#search-input').value = state.search; renderFilms(); });
  $('#sort-select').addEventListener('change', event => { state.sort = event.target.value; renderFilms(); });
  $('#search-toggle').addEventListener('click', () => {
    const drawer = $('#search-drawer'); drawer.classList.toggle('open');
    drawer.setAttribute('aria-hidden', drawer.classList.contains('open') ? 'false' : 'true');
    if (drawer.classList.contains('open')) $('#search-input').focus();
    else { $('#search-input').value = ''; $('#inline-search').value = ''; state.search = ''; renderFilms(); }
  });
  $('#search-close').addEventListener('click', () => $('#search-toggle').click());
  $('#search-input').addEventListener('keydown', event => { if (event.key === 'Escape') $('#search-toggle').click(); });
  $('#watchlist-toggle').addEventListener('click', () => {
    state.watchlistOnly = !state.watchlistOnly; state.filter = 'all';
    syncFilters($('.filter-pill[data-filter="all"]'));
    if (state.watchlistOnly) { $('#films').scrollIntoView({ behavior: 'smooth' }); toast('Showing your saved titles.'); }
    else toast('Showing the full collection.');
    renderFilms();
  });
  $('#clear-filters').addEventListener('click', () => {
    state.filter = 'all'; state.search = ''; state.watchlistOnly = false; $('#search-input').value = ''; $('#inline-search').value = ''; $('#sort-select').value = 'featured';
    syncFilters($('.filter-pill[data-filter="all"]')); renderFilms();
  });
  $$('.editorial-card').forEach(button => button.addEventListener('click', () => {
    state.filter = button.dataset.collection; state.watchlistOnly = false; syncFilters($(`.filter-pill[data-filter="${state.filter}"]`));
    $('#films').scrollIntoView({ behavior: 'smooth' }); renderFilms();
  }));
  $('#modal-close').addEventListener('click', closeModal);
  modal.addEventListener('click', event => { if (event.target === modal) closeModal(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && modal.classList.contains('open')) closeModal(); });
  $('#menu-toggle').addEventListener('click', () => $('#main-nav').classList.toggle('open'));
  $$('.nav-link').forEach(link => link.addEventListener('click', () => {
    $('#main-nav').classList.remove('open');
    if (link.dataset.navFilter) {
      state.filter = link.dataset.navFilter; state.watchlistOnly = false;
      syncFilters($(`.filter-pill[data-filter="${state.filter}"]`)); renderFilms();
    }
  }));

  updateWatchlistCount();
  if (heroFilm) setHero(heroFilm);
  renderFilms();
})();
