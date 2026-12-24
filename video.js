'use strict';

(() => {
  // Apenas a série principal. A Anchor também chama vídeo aos episódios de capa fixa.
  const visualEditions = new Set([569, 570]);
  function isVisualEdition(title) {
    const match = /^epis[oó]dio\s+(\d+)\b/iu.exec(title.trim());
    return Boolean(match && visualEditions.has(Number(match[1])));
  }

  const videos = new Map(Object.entries(window.PI?.spotifyIds || {}));
  const indexURL = new URL('spotify.json', document.currentScript.src);
  const pending = new Map();
  let timer;

  // O RSS em direto pode chegar ao navegador antes da geração da página estática.
  async function refreshIndex() {
    timer = null;
    for (const [parent] of pending) {
      if (!parent.isConnected) pending.delete(parent);
    }
    if (!pending.size) return;
    if (!document.hidden && navigator.onLine !== false) {
      try {
        const response = await fetch(indexURL, {cache:'no-cache'});
        if (response.ok) {
          const index = await response.json();
          for (const [parent, {id,title}] of pending) {
            if (!valid(index[id])) continue;
            videos.set(id, index[id]);
            pending.delete(parent);
            if (parent.isConnected) {
              parent.querySelector('.video-action')?.remove();
              addButton(parent, index[id], title);
            }
          }
        }
      } catch (_) { /* O áudio mantém-se disponível sem acesso ao índice. */ }
    }
    if (pending.size && !timer) timer = setTimeout(refreshIndex, 180000);
  }

  function valid(code) {
    return typeof code === 'string' && /^[A-Za-z0-9]{22}$/.test(code);
  }

  function showVideo(trigger, spotifyId, title) {
    const cardLink = trigger.closest('.episode-card')?.querySelector('a.card')?.href;
    const dialog = document.createElement('dialog');
    const episodeURL = 'https://open.spotify.com/episode/' + spotifyId;
    const playerURL = 'https://open.spotify.com/embed/episode/' + spotifyId + '/video';
    document.querySelectorAll('audio').forEach(audio => audio.pause());

    if (typeof dialog.showModal !== 'function') {
      window.open(playerURL, '_blank', 'noopener,noreferrer');
      return;
    }

    dialog.className = 'video-dialog';
    dialog.setAttribute('aria-labelledby', 'video-title');
    const head = document.createElement('div');
    head.className = 'video-heading';
    const heading = document.createElement('h2');
    heading.id = 'video-title';
    heading.textContent = title;
    const close = document.createElement('button');
    close.type = 'button';
    close.autofocus = true;
    close.textContent = 'Fechar';
    head.append(heading, close);

    const player = document.createElement('iframe');
    player.title = 'Vídeo no Spotify · ' + title;
    player.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    player.allowFullscreen = true;
    player.src = playerURL + '?utm_source=generator';

    const footer = document.createElement('div');
    footer.className = 'video-footer';
    const external = document.createElement('a');
    external.href = episodeURL;
    external.target = '_blank';
    external.rel = 'noopener noreferrer';
    external.textContent = 'Abrir no Spotify ↗';
    const audio = document.createElement('button');
    audio.type = 'button';
    audio.textContent = 'Ouvir no site';
    footer.append(external, audio);
    dialog.append(head, player, footer);
    document.body.append(dialog);

    const stopAudio = event => {
      if (dialog.open && event.target instanceof HTMLAudioElement) event.target.pause();
    };
    const dismiss = () => {
      player.remove();
      dialog.close();
    };
    document.addEventListener('play', stopAudio, true);
    dialog.addEventListener('close', () => {
      document.removeEventListener('play', stopAudio, true);
      dialog.remove();
      window.removeEventListener('pagehide', dismiss);
      if (trigger.isConnected && document.activeElement === document.body) {
        trigger.focus({preventScroll:true});
      }
    }, {once:true});
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
    });
    close.addEventListener('click', dismiss);
    external.addEventListener('click', dismiss);
    dialog.addEventListener('cancel', () => player.remove());
    audio.addEventListener('click', () => {
      dismiss();
      if (cardLink) {
        location.assign(cardLink);
      } else {
        document.getElementById('play')?.click();
      }
    });
    window.addEventListener('pagehide', dismiss, {once:true});
    dialog.showModal();
  }

  function addButton(parent, spotifyId, title, directLink) {
    const button = document.createElement(directLink ? 'a' : 'button');
    button.className = 'episode-video';
    if (directLink) {
      button.href = directLink;
      button.target = '_blank';
      button.rel = 'noopener noreferrer';
      button.setAttribute('aria-label', 'Ver vídeo no Spotify (abre noutro separador) · ' + title);
      button.addEventListener('click', () => document.querySelectorAll('audio').forEach(audio => audio.pause()));
    } else {
      button.type = 'button';
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-label', 'Ver vídeo · ' + title);
      button.addEventListener('click', () => showVideo(button, spotifyId, title));
    }
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon, directLink ? 'Ver vídeo ↗' : 'Ver vídeo');
    const group = document.createElement('div');
    group.className = 'video-action';
    group.append(button);
    if (isVisualEdition(title)) {
      const badge = document.createElement('span');
      badge.className = 'visual-edition';
      badge.textContent = 'Edição visual';
      group.append(badge);
    }
    if (parent.classList.contains('download-area')) parent.prepend(group);
    else parent.append(group);
  }

  window.PI = window.PI || {};
  window.PI.addEpisodeVideo = (parent, id, title, link) => {
    if (!/^episodio-[a-f0-9]{20}$/.test(id)) return;
    const code = videos.get(id);
    if (valid(code)) return addButton(parent, code, title);
    const directLink = link || window.PI.unresolved?.[id];
    if (/^https:\/\/(?:podcasters|creators)\.spotify\.com\/pod\/(?:show|profile)\/octavio-nuno\/episodes\/[a-zA-Z0-9_-]+$/.test(directLink)) {
      addButton(parent, null, title, directLink);
    }
    pending.set(parent, {id,title});
    if (!timer) timer = setTimeout(refreshIndex, 1000);
  };
})();
