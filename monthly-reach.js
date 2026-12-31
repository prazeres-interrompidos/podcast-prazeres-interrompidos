// The Observatory publishes only verified, closed calendar months.
const REACH_URL = 'https://prazeres-interrompidos-apple-rankings.oct-nuno.chatgpt.site/api/reach/latest.json';
const FLAGS_URL = 'https://prazeres-interrompidos-apple-rankings.oct-nuno.chatgpt.site/flags/';
const monthClock = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'});
const labelFormat = new Intl.DateTimeFormat('pt-PT', {timeZone:'UTC',year:'numeric',month:'long'});

export function selectReach(data, now = new Date()) {
  if (data?.schema_version !== 1 || data.complete !== true || typeof data.month !== 'string' ||
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(data.month) || !Array.isArray(data.countries) ||
      !data.countries.length || data.countries.length > 250 ||
      data.countries.some(code => typeof code !== 'string' || !/^[A-Z]{2}$/.test(code))) return null;
  const current = Object.fromEntries(monthClock.formatToParts(now).map(p=>[p.type,p.value]));
  const today = `${current.year}-${current.month}-${current.day}`;
  const currentMonth = today.slice(0,7);
  const countries = [...new Set(data.countries)].sort();
  // One explicitly approved inaugural close: both sources cover 1–30 Dec 2026, 60 unique regions.
  const inaugural = data.month === '2026-12' && data.coverage_end === '2026-12-30' &&
    countries.length === 60 && today >= '2026-12-31';
  if (data.coverage_end !== undefined && !inaugural) return null;
  if (data.month < '2000-01' || data.month > currentMonth || (data.month === currentMonth && !inaugural)) return null;
  return inaugural ? {month:data.month,countries,coverage_end:data.coverage_end} : {month:data.month,countries};
}

export function monthLabel(month) {
  return labelFormat.format(new Date(`${month}-01T12:00:00Z`)).toLocaleUpperCase('pt-PT');
}

export function mountMonthlyReach(section) {
  const month = section.querySelector('[data-reach-month]');
  const flags = section.querySelector('[data-reach-flags]');
  let signature = '', shownMonth = '', loading = false;
  let names;
  try { names = new Intl.DisplayNames(['pt-PT'], {type:'region'}); } catch (_) { /* Accessible codes still identify the flags. */ }

  function hide() { section.hidden = true; flags.replaceChildren(); month.textContent = ''; signature = ''; shownMonth = ''; }
  function createFlag(code) {
    const name = names?.of(code) || code;
    const img = document.createElement('img');
    img.src = `${FLAGS_URL}${code.toLowerCase()}.png`;
    img.alt = name;
    img.width = 24;
    img.height = 16;
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    // Individual network failures never leave broken-image glyphs or raw country names on screen.
    img.addEventListener('error', () => {
      const fallback = document.createElement('span');
      fallback.className = 'monthly-reach__fallback';
      fallback.setAttribute('role','img');
      fallback.setAttribute('aria-label',name);
      fallback.textContent = String.fromCodePoint(...[...code].map(c=>0x1f1e6+c.charCodeAt(0)-65));
      img.replaceWith(fallback);
    }, {once:true});
    return img;
  }

  async function refresh() {
    if (loading) return;
    loading = true;
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(), 12000);
    try {
      const response = await fetch(`${REACH_URL}?v=${Math.floor(Date.now()/300000)}`, {
        cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal
      });
      if (!response.ok) {
        if (response.status === 404) hide();
        return;
      }
      const result = selectReach(await response.json());
      if (!result) { hide(); return; }
      // Do not roll back an already verified publication if an edge cache returns an older month.
      if (shownMonth && result.month < shownMonth) return;
      const next = JSON.stringify(result);
      if (next !== signature) {
        month.textContent = monthLabel(result.month);
        flags.replaceChildren(...result.countries.map(createFlag));
        signature = next;
        shownMonth = result.month;
      }
      section.hidden = false;
    } catch (_) {
      // A temporary connection failure retains the last valid result already shown.
    } finally { clearTimeout(timeout); loading = false; }
  }

  setInterval(()=>{if(!document.hidden) refresh();}, 300000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) refresh();});
  window.addEventListener('pageshow',refresh);
  window.addEventListener('online',refresh);
  refresh();
}

if (typeof document !== 'undefined') {
  document.querySelectorAll('[data-monthly-reach]').forEach(section=>{
    if (section.classList.contains('monthly-reach--app') && !document.documentElement.classList.contains('standalone-mode')) return;
    mountMonthlyReach(section);
  });
}
