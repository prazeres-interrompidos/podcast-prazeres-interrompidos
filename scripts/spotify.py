"""Resolve as ligações públicas do nosso RSS uma vez por episódio."""
import json
import re
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from threading import Event
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, HTTPRedirectHandler, build_opener, urlopen

PUBLIC_INDEX = 'https://prazeres-interrompidos.github.io/podcast-prazeres-interrompidos/assets/spotify.json'
HEADERS = {'User-Agent': 'PrazeresInterrompidos/1.1 (+https://www.prazeresinterrompidos.pt/)'}
ARCHIVE = {
    'episodio-778895a5b4252d6e0eaa': '05Qd0VQwb77zSyaQxbiQMA',
    'episodio-ece8baed06f1160adba8': '3JM2SMw8ZLEpHODfdGX0Zo',
    'episodio-e50677c6cdc4bbce062e': '3qTIwx22tBaYaNeZKgHpLu',
}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def spotify_id(link):
    match = re.fullmatch(r'https://open\.spotify\.com/(?:intl-[a-zA-Z-]+/)?episode/([A-Za-z0-9]{22})/?(?:[?#].*)?', link)
    return match[1] if match else None


def allowed(link):
    parsed = urlsplit(link)
    return (parsed.scheme == 'https' and
            parsed.netloc in {'podcasters.spotify.com', 'creators.spotify.com', 'anchor.fm'} and
            parsed.path.startswith(('/pod/show/octavio-nuno/episodes/', '/octavio-nuno/episodes/')))


def resolve(link, stop, deadline):
    opener = build_opener(NoRedirect)
    for _ in range(5):
        if stop.is_set() or time.monotonic() > deadline:
            return None, 'pendente'
        code = spotify_id(link)
        if code:
            return code, 'ok'
        if not allowed(link):
            return None, 'sem destino de episódio'
        try:
            with opener.open(Request(link, headers=HEADERS), timeout=7) as response:
                # Algumas páginas antigas indicam o destino em vez de redirecionar.
                page = response.read(150000).decode('utf-8', 'replace')
                codes = set(re.findall(r'https://open\.spotify\.com/episode/([a-zA-Z0-9]{22})\b', page))
                if len(codes) == 1:
                    return codes.pop(), 'ok'
                return None, 'sem destino único'
        except HTTPError as exc:
            with exc:
                if exc.code in (301, 302, 303, 307, 308) and exc.headers.get('Location'):
                    link = urljoin(link, exc.headers['Location'])
                    continue
                if exc.code in (403, 429):
                    stop.set()
                return None, 'HTTP ' + str(exc.code)
    return None, 'redirecionamentos'


def index_spotify(links, online=True):
    ids = dict(ARCHIVE)
    if online:
        try:
            request = Request(PUBLIC_INDEX + '?v=' + str(time.time_ns()), headers=HEADERS)
            with urlopen(request, timeout=10) as response:
                cache = json.load(response)
            for key, code in cache.items():
                if key in links and isinstance(code, str) and re.fullmatch('[a-zA-Z0-9]{22}', code):
                    ids.setdefault(key, code)
        except Exception as exc:
            print('Sem índice Spotify anterior:', type(exc).__name__, flush=True)
    for key, link in links.items():
        code = spotify_id(link)
        if code:
            ids[key] = code
    queue = [key for key, link in links.items() if key not in ids and link]
    print('Spotify: a consultar', len(queue), 'de', len(links), 'ligações.', flush=True)
    stop = Event()
    deadline = time.monotonic() + 210
    def lookup(key):
        try:
            return resolve(links[key], stop, deadline)
        except Exception as exc:
            return None, type(exc).__name__
    if online and queue:
        results = Counter()
        with ThreadPoolExecutor(max_workers=5) as pool:
            for n, (key, (code, status)) in enumerate(zip(queue, pool.map(lookup, queue)), 1):
                results[status] += 1
                if code:
                    ids[key] = code
                if n % 100 == 0:
                    print('Spotify:', n, dict(results), flush=True)
        print('Resolução de ligações Spotify:', dict(results))
    index = {key: ids[key] for key in links if key in ids}
    print('Spotify:', len(index), 'episódios identificados em', len(links), flush=True)
    return index
