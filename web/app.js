// Дані календаря і памʼять відкритих подарунків. Сцену малює experience.js.
(() => {
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  const params = new URLSearchParams(location.search);
  const key = params.get('k') || store.get('advent-key') || '';
  if (params.get('k')) store.set('advent-key', key);
  const now = params.get('now'); // працює лише якщо на сервері ALLOW_TIME_TRAVEL=1
  const OPENED = 'garland-only-v2';
  let opened = new Set((window.ADVENT_BTNSW || window.ADVENT_BRKX || window.ADVENT_ATTSW) ? [] : JSON.parse(store.get(OPENED) || '[]'));
  let data = null;

  const fmtDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5);
  const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };
  const inDays = n => n <= 0 ? 'сьогодні' : n === 1 ? 'завтра' : `через ${n} ${plural(n, 'день', 'дні', 'днів')}`;

  async function load() {
    if (window.DEMO) return (data = window.DEMO.data());
    const q = new URLSearchParams({ k: key }); if (now) q.set('now', now);
    const res = await fetch('/api/days?' + q, { cache: 'no-store' });
    if (res.status === 401) throw Object.assign(new Error('no-access'), { code: 401 });
    if (!res.ok) throw new Error('bad');
    return (data = await res.json());
  }
  // part: 'bg' | 'gift' | 'decor' для ілюстрацій зі спрайтів
  function artUrl(day, part) {
    const a = day.secret && day.secret.art; if (!a) return null;
    if (part && typeof a !== 'object') return null;
    if (window.DEMO) { const d = window.DEMO.art(day.n); return part ? d && d[part] : (typeof d === 'string' ? d : null); }
    const q = new URLSearchParams({ k: key }); if (now) q.set('now', now);
    const u = part ? a[part] : (typeof a === 'string' ? a : null);
    return u ? u + '&' + q : null;
  }

  window.ADVENT = {
    load, artUrl, isLayered: day => !!(day.secret && day.secret.art && typeof day.secret.art === 'object'), fmtDate, inDays, daysBetween,
    get data() { return data; },
    isOpened: n => opened.has(n),
    markOpened(n) { opened.add(n); store.set(OPENED, JSON.stringify([...opened])); },
    reset() { opened = new Set(); store.set(OPENED, '[]'); },
    // наступний подарунок: найраніший відкритий за датою, але ще не розпакований
    pending() { return data ? data.days.find(d => d.unlocked && !opened.has(d.n)) || null : null; },
    openedDays() { return data ? data.days.filter(d => d.unlocked && opened.has(d.n)) : []; },
  };
})();
