import { $, h, icon } from './ui.js';

export function createPlayer(guideSong, setSpinning) {
  const toggle = $('#sound-toggle'),
    status = $('#player-status');
  let media = null,
    current = null,
    mode = 'off',
    phase = 'idle';
  let guideTimer = 0,
    toastTimer = 0,
    second = 0,
    request = 0;
  const isActive = () => phase === 'loading' || phase === 'playing';

  function message(copy, song) {
    clearTimeout(toastTimer);
    status.replaceChildren(copy);
    if (song?.url)
      status.append(
        ' ',
        h('a', { href: song.url, target: '_blank', rel: 'noopener' }, 'Open in Apple Music')
      );
    const dialog = document.querySelector('dialog[open]');
    (dialog || document.body).append(status);
    status.hidden = false;
    toastTimer = setTimeout(() => {
      status.hidden = true;
    }, 6000);
  }
  function paint() {
    const audible = mode === 'guide' || isActive();
    toggle.setAttribute('aria-pressed', String(audible));
    toggle.setAttribute('aria-label', audible ? 'Turn sound off' : 'Turn audio guide on');
    toggle.querySelector('span').textContent = audible ? 'Sound on' : 'Sound off';
    toggle.title =
      current && isActive()
        ? current.title + ' · ' + current.artist
        : 'Audio guide for the entrance, tracks and calendar';
    const now = document.querySelector('.top-track');
    now.textContent =
      current && isActive() ? current.title + ' · 0:' + String(second).padStart(2, '0') : 'Tracklist';
    now.href = current && isActive() && current.key.startsWith('m') ? '#room-months' : '#room-songs';
    setSpinning(phase === 'playing');
    for (const button of document.querySelectorAll('[data-preview]')) {
      const mine = current?.key === button.dataset.preview,
        active = mine && isActive();
      const time = '0:' + String(second).padStart(2, '0');
      let action = 'Preview',
        label = button.disabled ? 'Preview unavailable' : 'Play preview';
      if (active) {
        action = 'Pause';
        label = phase === 'loading' ? 'Loading…' : 'Pause · ' + time;
      } else if (mine && phase === 'paused') {
        action = 'Resume';
        label = 'Resume · ' + time;
      }
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-label', action + ' ' + button.dataset.title);
      button.querySelector('use').setAttribute('href', active ? '#pause' : '#play');
      button.querySelector('span').textContent = label;
    }
  }
  function detach() {
    ++request;
    const old = media;
    media = null;
    if (old) {
      old.pause();
      old.removeAttribute('src');
      old.load();
    }
    phase = 'idle';
    current = null;
    second = 0;
  }
  function stop() {
    clearTimeout(guideTimer);
    mode = 'off';
    detach();
    paint();
  }
  function fail(element, song) {
    if (media !== element) return;
    stop();
    message('This preview could not play.', song);
  }
  function playElement(element, song) {
    const ticket = ++request;
    phase = 'loading';
    paint();
    element.play().catch(() => {
      if (request === ticket) fail(element, song);
    });
  }
  function start(song) {
    clearTimeout(guideTimer);
    if (!song?.preview) {
      detach();
      paint();
      return;
    }
    if (current?.key === song.key && media) {
      if (!isActive()) playElement(media, song);
      return;
    }
    detach();
    status.hidden = true;
    const element = new Audio();
    element.preload = 'none';
    element.volume = 0.83;
    current = song;
    media = element;
    const ours = () => media === element;
    function finish() {
      if (!ours()) return;
      if (mode === 'manual') mode = 'off';
      detach();
      paint();
    }
    element.addEventListener('playing', () => {
      if (ours() && !element.paused) {
        phase = 'playing';
        paint();
      }
    });
    element.addEventListener('timeupdate', () => {
      if (!ours()) return;
      if (element.currentTime >= 30) {
        finish();
        return;
      }
      const value = Math.floor(element.currentTime);
      if (second !== value) {
        second = value;
        paint();
      }
    });
    element.addEventListener('ended', finish);
    element.addEventListener('error', () => fail(element, song));
    element.src = song.preview;
    playElement(element, song);
  }
  function manual(song) {
    if (current?.key === song.key && isActive()) {
      ++request;
      clearTimeout(guideTimer);
      mode = 'off';
      phase = 'paused';
      media.pause();
      paint();
      return;
    }
    mode = 'manual';
    start(song);
  }
  function preview(song) {
    return h(
      'button',
      {
        type: 'button',
        class: 'preview-button',
        'data-preview': song.key,
        'data-title': song.title,
        disabled: !song.preview,
        'aria-label': 'Preview ' + song.title,
        onClick: () => manual(song),
      },
      icon('play'),
      h('span', {}, 'Play preview')
    );
  }
  function follow(immediate = false) {
    clearTimeout(guideTimer);
    if (mode !== 'guide') return;
    const load = () => {
      if (mode === 'guide') start(guideSong());
    };
    if (immediate) load();
    else guideTimer = setTimeout(load, 260);
  }
  toggle.addEventListener('click', () => {
    if (mode === 'guide' || isActive()) {
      stop();
      return;
    }
    mode = 'guide';
    follow(true);
    if (!current) message('Audio guide on. Previews play in the tracklist and calendar.');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && isActive()) stop();
  });
  window.addEventListener('pagehide', stop);
  return {
    preview,
    paint,
    follow,
    selection(song) {
      if (mode === 'guide' || (mode === 'manual' && isActive())) start(song);
    },
  };
}
