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
  const phone = /iPhone|iPod/i.test(navigator.userAgent || navigator.platform || '');
  const inApp = window.top !== window && window.name === 'pi-podcast-app';
  const embeddedPhone = phone && window.top !== window && !inApp;
  const reportSize = active => {
    if (inApp) window.parent.postMessage({type:'pi:video-fullscreen',active}, indexURL.origin);
  };
  const pending = new Map();
  let timer, refreshing = false;

  // O RSS em direto pode chegar ao navegador antes da geração da página estática.
  async function refreshIndex() {
    if (refreshing) return;
    clearTimeout(timer);
    timer = null;
    for (const [parent] of pending) {
      if (!parent.isConnected) pending.delete(parent);
    }
    if (!pending.size) return;
    if (!document.hidden && navigator.onLine !== false) {
      refreshing = true;
      try {
        const url = new URL(indexURL);
        url.searchParams.set('v', Math.floor(Date.now()/30000));
        const response = await fetch(url, {cache:'no-cache'});
        if (response.ok) {
          const index = await response.json();
          for (const [parent, {id,ready}] of pending) {
            if (!valid(index[id])) continue;
            videos.set(id, index[id]);
            pending.delete(parent);
            if (parent.isConnected) ready?.(index[id]);
          }
        }
      } catch (_) { /* O áudio mantém-se disponível sem acesso ao índice. */ }
      finally { refreshing = false; }
    }
    if (pending.size && !timer) {
      const viewing = [...pending.keys()].some(element => element.open);
      timer = setTimeout(refreshIndex, viewing ? 30000 : 180000);
    }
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
      if (event.defaultPrevented || panel.hidden) return;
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

  // Ampliar o mesmo leitor evita interromper o vídeo ao entrar e sair do ecrã total.
  function setupFullscreen(dialog, stage, expand, id, close) {
    const leave = document.createElement('button');
    leave.type = 'button';
    leave.className = 'video-exit';
    leave.textContent = 'Sair';
    leave.setAttribute('aria-label', 'Sair do ecrã total');
    leave.hidden = true;
    stage.append(leave);
    stage.tabIndex = -1;

    // O iframe do Spotify recebe os toques diretamente. A página só mostra
    // o botão de saída, sem colocar uma camada por cima do vídeo.
    let idleTimer;
    const reveal = () => {
      clearTimeout(idleTimer);
      stage.classList.toggle('video-idle',false);
      if (leave.hidden || !dialog.open) return;
      idleTimer = setTimeout(() => {
        if (document.activeElement === leave && leave.matches(':focus-visible')) return;
        stage.classList.toggle('video-idle',true);
      },3000);
    };
    stage.addEventListener('animationstart',event => {
      if (event.animationName === 'pi-controls-touch') reveal();
    });
    stage.addEventListener('pointermove',event => {
      if (event.pointerType === 'mouse') reveal();
    });
    stage.addEventListener('focusin',event => {
      if (event.target !== leave || leave.matches(':focus-visible')) reveal();
    });
    stage.addEventListener('keydown',reveal);
    window.addEventListener('resize',reveal);
    dialog.addEventListener('close',() => {
      clearTimeout(idleTimer);
      window.removeEventListener('resize',reveal);
    },{once:true});

    const current = () => document.fullscreenElement || document.webkitFullscreenElement;
    const setExpanded = active => {
      if (!dialog.open || dialog.classList.contains('video-expanded') === active) return;
      dialog.classList.toggle('video-expanded', active);
      leave.hidden = !active;
      reportSize(active);
      (active ? stage : expand).focus({preventScroll:true});
      reveal();
    };
    // O ecrã total nativo do Spotify é independente da ampliação da página.
    // Só uma saída do nosso próprio pedido nativo pode reduzir a janela.
    let nativeStage = false;
    const update = () => {
      if (current() === stage) {
        nativeStage = true;
        setExpanded(true);
      } else if (nativeStage && !current()) {
        nativeStage = false;
        setExpanded(false);
      }
    };
    const exit = async () => {
      if (!phone && current() === stage) {
        try {
          await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        } catch { /* O utilizador pode já ter saído com a tecla Esc. */ }
        if (current() === stage) return;
      }
      nativeStage = false;
      setExpanded(false);
    };
    expand.addEventListener('click', async () => {
      // O Google Sites não permite ampliar para além do seu próprio iframe.
      // Abrir no gesto do utilizador, antes de qualquer pedido assíncrono.
      if (embeddedPhone) {
        const page = new URL('../episodios/' + id + '/',indexURL);
        page.searchParams.set('video','ecra-total');
        let reader;
        try { reader = window.open(page.href,'_blank'); } catch { /* usar a área disponível */ }
        if (reader) {
          try { reader.opener = null; } catch { /* contexto já isolado */ }
          close.click();
          return;
        }
      }
      // No iPhone, a orientação só muda a geometria do leitor dentro da página.
      const request = !phone && (stage.requestFullscreen || stage.webkitRequestFullscreen);
      if (request) {
        try {
          await request.call(stage);
        } catch { /* Alguns navegadores só deixam ampliar dentro da página. */ }
      }
      setExpanded(true);
    });
    leave.addEventListener('click', event => {
      // Um toque na zona do botão invisível apenas o revela.
      if (event.detail && stage.classList.contains('video-idle')) return reveal();
      exit();
    });
    // Em páginas incorporadas, Esc deve primeiro regressar à janela de vídeo.
    dialog.addEventListener('cancel', event => {
      if (leave.hidden) return;
      event.preventDefault();
      exit();
    });
    if (!phone) {
      for (const name of ['fullscreenchange','webkitfullscreenchange']) {
        document.addEventListener(name, update);
        dialog.addEventListener('close', () => document.removeEventListener(name, update), {once:true});
      }
    }
    dialog.addEventListener('close', () => reportSize(false), {once:true});
    return setExpanded;
  }

  function showVideo(trigger, id, title, directLink, expanded = false) {
    const cardLink = trigger.closest('.episode-card')?.querySelector('a.card')?.href;
    const dialog = document.createElement('dialog');
    const native = typeof dialog.showModal === 'function';
    const spotifyId = videos.get(id);
    document.querySelectorAll('audio').forEach(audio => audio.pause());

    dialog.className = 'video-dialog';
    if (phone) dialog.classList.add('video-phone');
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
    const expand = document.createElement('button');
    expand.type = 'button';
    expand.className = 'video-expand';
    expand.textContent = 'Ecrã total';
    expand.hidden = !valid(spotifyId);
    head.append(heading, expand, close);

    const footer = document.createElement('div');
    footer.className = 'video-footer';
    const external = document.createElement('a');
    external.target = '_blank';
    external.rel = 'noopener noreferrer';
    external.textContent = 'Abrir no Spotify ↗';
    const makePlayer = code => {
      external.href = 'https://open.spotify.com/episode/' + code;
      const frame = document.createElement('iframe');
      frame.title = 'Vídeo no Spotify · ' + title;
      frame.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      frame.allowFullscreen = true;
      frame.src = 'https://open.spotify.com/embed/episode/' + code + '/video?utm_source=generator';
      return frame;
    };
    let player;
    if (valid(spotifyId)) {
      player = makePlayer(spotifyId);
    } else {
      // Durante a sincronização, só «Abrir no Spotify» pode sair do site.
      external.href = directLink;
      player = document.createElement('p');
      player.className = 'video-wait';
      player.setAttribute('role','status');
      player.textContent = 'O vídeo vai aparecer aqui assim que estiver disponível. Entretanto, podes ouvir o episódio no site.';
      pending.set(dialog, {id, ready(code) {
        if (!dialog.open) return;
        const frame = makePlayer(code);
        player.replaceWith(frame);
        player = frame;
        expand.hidden = false;
      }});
    }
    const audio = document.createElement('button');
    audio.type = 'button';
    audio.textContent = 'Ouvir no site';
    footer.append(external, audio);
    const stage = document.createElement('div');
    stage.className = 'video-stage';
    stage.append(player);
    dialog.append(head, stage, footer);
    const setExpanded = setupFullscreen(dialog, stage, expand, id, close);
    videoSharing(footer, dialog, title, id);
    document.body.append(dialog);

    const stopAudio = event => {
      if (dialog.open && event.target instanceof HTMLAudioElement) event.target.pause();
    };
    const dismiss = () => {
      pending.delete(dialog);
      player.remove();
      if (native) dialog.close();
      else dialog.dispatchEvent(new Event('close'));
    };
    document.addEventListener('play', stopAudio, true);
    dialog.addEventListener('close', () => {
      pending.delete(dialog);
      document.removeEventListener('play', stopAudio, true);
      dialog.remove();
      window.removeEventListener('pagehide', dismiss);
      if (trigger.isConnected && document.activeElement === document.body) {
        trigger.focus({preventScroll:true});
      }
    }, {once:true});
    dialog.addEventListener('click', event => {
      if (event.target !== dialog || dialog.classList.contains('video-expanded')) return;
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
    if (native) dialog.showModal();
    else {
      dialog.classList.add('video-legacy');
      dialog.setAttribute('role','dialog');
      dialog.setAttribute('open','');
      dialog.open = true;
      close.focus();
      dialog.addEventListener('keydown', event => {
        if (event.key === 'Escape' && dialog.dispatchEvent(new Event('cancel',{cancelable:true}))) dismiss();
      });
    }
    if (expanded && valid(spotifyId)) setExpanded(true);
    if (!valid(spotifyId)) refreshIndex();
  }

  function addButton(parent, id, title, directLink) {
    const button = document.createElement('button');
    button.className = 'episode-video';
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-label', 'Ver vídeo · ' + title);
    button.addEventListener('click', () => showVideo(button, id, title, directLink));
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon, 'Ver vídeo');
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
    // Só a vista própria pedida em «Ecrã total» abre ampliada. A partilha
    // continua a apontar para a página normal, sem reprodução automática.
    if (window.top === window && parent.classList.contains('download-area') &&
        location.search === '?video=ecra-total' && valid(videos.get(id))) {
      history.replaceState(history.state,'',location.pathname);
      showVideo(button,id,title,directLink,true);
    }
  }

  window.PI = window.PI || {};
  window.PI.addEpisodeVideo = (parent, id, title, link) => {
    if (!/^episodio-[a-f0-9]{20}$/.test(id)) return;
    const directLink = link || window.PI.unresolved?.[id];
    const code = /^https:\/\/open\.spotify\.com\/(?:intl-[a-zA-Z-]+\/)?(?:embed\/)?episode\/([a-zA-Z0-9]{22})(?:\/video)?\/?(?:[?#].*)?$/.exec(directLink)?.[1];
    if (code) videos.set(id,code);
    if (valid(videos.get(id))) return addButton(parent, id, title);
    if (/^https:\/\/(?:podcasters|creators)\.spotify\.com\/pod\/(?:show|profile)\/octavio-nuno\/episodes\/[a-zA-Z0-9_-]+$/.test(directLink)) {
      addButton(parent, id, title, directLink);
      pending.set(parent, {id});
    } else {
      pending.set(parent, {id,ready:()=>addButton(parent, id, title)});
    }
    if (!timer && !refreshing) timer = setTimeout(refreshIndex, 1000);
  };
})();
