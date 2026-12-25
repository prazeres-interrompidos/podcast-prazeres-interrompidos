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
              addButton(parent, id, index[id], title);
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

  function videoSharing(footer, dialog, title, id) {
    // O endereço é sempre o da página permanente, mesmo na lista filtrada ou na vista em direto.
    const pageURL = new URL('../episodios/' + id + '/', indexURL).href;
    const share = document.createElement('button');
    share.type = 'button';
    share.className = 'video-share-trigger';
    share.textContent = 'Partilhar episódio';
    share.setAttribute('aria-expanded','false');
    share.setAttribute('aria-controls','video-sharing');
    footer.append(share);
    const panel = document.createElement('div');
    panel.className = 'video-sharing';
    panel.id = 'video-sharing';
    panel.hidden = true;
    panel.setAttribute('role','group');
    panel.setAttribute('aria-label','Partilhar a página do episódio');
    const message = document.createElement('p');
    message.setAttribute('role','status');
    const label = 'Ligação para a página do episódio';
    message.textContent = label;
    const row = document.createElement('div');
    row.className = 'video-copy';
    const input = document.createElement('input');
    input.type = 'text';
    input.readOnly = true;
    input.setAttribute('aria-label','Ligação do episódio');
    input.value = pageURL;
    input.addEventListener('click',()=>input.select());
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'Copiar ligação';
    copy.addEventListener('click',async()=>{
      try {
        await navigator.clipboard.writeText(pageURL);
        message.textContent = 'Ligação copiada!';
      } catch {
        input.focus();
        input.select();
        message.textContent = 'Copia a ligação selecionada.';
      }
    });
    row.append(input,copy);
    const choices = document.createElement('div');
    choices.className = 'share-buttons';
    const encodedURL = encodeURIComponent(pageURL);
    const text = encodeURIComponent(title + '\n' + pageURL);
    const channels = [
      ['WhatsApp', 'https://wa.me/?text=' + text],
      ['Facebook', 'https://www.facebook.com/sharer/sharer.php?u=' + encodedURL],
      ['E-mail', 'mailto:?subject=' + encodeURIComponent(title) + '&body=' + text]
    ];
    for (const [name,href] of channels) {
      const link = document.createElement('a');
      link.textContent = name;
      link.href = href;
      if (!href.startsWith('mailto:')) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      choices.append(link);
    }
    if (window.moreShareOptions) {
      const more = document.createElement('button');
      more.type = 'button';
      more.textContent = 'Mais opções';
      choices.append(more);
      window.moreShareOptions(more,choices,()=>({title,url:pageURL}),channels.map(([name])=>name));
      more.addEventListener('click',()=>more.scrollIntoView({block:'nearest'}));
    }
    panel.append(message,row,choices);
    dialog.append(panel);
    dialog.addEventListener('cancel',event=>{
      if (panel.hidden) return;
      event.preventDefault();
      share.click();
      share.focus();
    });
    share.addEventListener('click',()=>{
      panel.hidden = !panel.hidden;
      share.setAttribute('aria-expanded',String(!panel.hidden));
      if (!panel.hidden) {
        message.textContent = label;
        copy.focus({preventScroll:true});
        panel.scrollIntoView({block:'nearest'});
      }
    });
  }

  function showVideo(trigger, spotifyId, title, id) {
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
    videoSharing(footer, dialog, title, id);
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
    dialog.addEventListener('cancel', event => { if (!event.defaultPrevented) player.remove(); });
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

  function addButton(parent, id, spotifyId, title, directLink) {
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
      button.addEventListener('click', () => showVideo(button, spotifyId, title, id));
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
    if (valid(code)) return addButton(parent, id, code, title);
    const directLink = link || window.PI.unresolved?.[id];
    if (/^https:\/\/(?:podcasters|creators)\.spotify\.com\/pod\/(?:show|profile)\/octavio-nuno\/episodes\/[a-zA-Z0-9_-]+$/.test(directLink)) {
      addButton(parent, id, null, title, directLink);
    }
    pending.set(parent, {id,title});
    if (!timer) timer = setTimeout(refreshIndex, 1000);
  };
})();
