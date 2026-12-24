'use strict';

// Identificador permanente da página → identificador do episódio no Spotify.
// A seleção é editorial. O RSS também apresenta os episódios de capa fixa como áudio.
(() => {
  const videos = new Map([
    ['episodio-ece8baed06f1160adba8', '3JM2SMw8ZLEpHODfdGX0Zo'], // 507 · Na Tua Mão
  ]);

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

  window.PI = window.PI || {};
  window.PI.addEpisodeVideo = (parent, id, title) => {
    const spotifyId = videos.get(id);
    if (!spotifyId || !/^[A-Za-z0-9]{22}$/.test(spotifyId)) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'episode-video';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-label', 'Ver vídeo · ' + title);
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon, 'Ver vídeo');
    button.addEventListener('click', () => showVideo(button, spotifyId, title));
    if (parent.classList.contains('download-area')) parent.prepend(button);
    else parent.append(button);
  };
})();
