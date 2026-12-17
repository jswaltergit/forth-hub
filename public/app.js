// FORTH Hub: sign-in, the home screen, the activity feed and notifications.
(() => {
  const $ = (id) => document.getElementById(id);
  const views = ['boot', 'signin', 'home', 'decks'];
  const show = (name) => views.forEach((v) => { $(v).hidden = v !== name; });

  const api = async (path, opts = {}) => {
    const res = await fetch(path, {
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      ...opts,
    });
    let data = {};
    try { data = await res.json(); } catch {}
    return { ok: res.ok, status: res.status, data };
  };

  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function toast(text) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.textContent = text;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2400);
  }

  // ---------- Greeting, in FORTH's time zone ----------
  const TZ = 'America/New_York';
  const fmt = (opts, d = new Date()) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...opts }).format(d);
  function greet(name) {
    const hour = Number(fmt({ hour: 'numeric', hourCycle: 'h23' }));
    const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
    $('greeting').textContent = `Good ${part}, ${name}.`;
    $('today').textContent = fmt({ weekday: 'long', month: 'long', day: 'numeric' });
  }

  // "9:14 AM" today, "Yesterday", "Sat" this week, "Nov 21" before that.
  function when(iso) {
    const d = new Date(iso);
    const day = (x) => fmt({ year: 'numeric', month: '2-digit', day: '2-digit' }, x);
    const today = new Date();
    if (day(d) === day(today)) return fmt({ hour: 'numeric', minute: '2-digit' }, d);
    if (day(d) === day(new Date(today.getTime() - 864e5))) return 'Yesterday';
    if (today - d < 6 * 864e5) return fmt({ weekday: 'short' }, d);
    return fmt({ month: 'short', day: 'numeric' }, d);
  }

  // ---------- Add to Home Screen tip ----------
  function installTip() {
    let dismissed = false;
    try { dismissed = localStorage.getItem('hub.installTip') === 'off'; } catch {}
    $('install').hidden = standalone() || !isIOS || dismissed;
  }
  $('install-close').addEventListener('click', () => {
    $('install').hidden = true;
    try { localStorage.setItem('hub.installTip', 'off'); } catch {}
  });

  // ---------- Activity feed ----------
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    presentations: '<rect x="2.5" y="4" width="19" height="12" rx="1.5"/><path d="M12 16v4M8 20h8"/>',
    proposals: '<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z"/><path d="M14 2.5V8h5.5M8.5 13h7M8.5 17h4"/>',
    feedback: '<path d="M20.5 14.5a2 2 0 0 1-2 2H8l-4.5 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/>',
    invoices: '<path d="M6 2.5h12v19l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    viewed: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    good: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    bad: '<path d="M6 6l12 12M18 6L6 18"/>',
    share: '<path d="M12 3v12M7.5 7.5L12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  };
  const GOOD = new Set(['client_signed', 'completed', 'paid']);
  const BAD = new Set(['declined']);

  function icon(name) {
    // The markup is our own constant above, never data from the server.
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = ICONS[name];
    return svg;
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  async function share(ev) {
    const data = { title: ev.title, text: ev.subtitle || ev.title, url: ev.share_url };
    try {
      if (navigator.share) { await navigator.share(data); return; }
      await navigator.clipboard.writeText(ev.share_url);
      toast('Link copied');
    } catch (e) {
      if (e && e.name !== 'AbortError') toast('Couldn’t share that link');
    }
  }

  // Links into a FORTH tool go through the Hub, which signs you in on the way.
  function viaHub(url) {
    if (!url) return '#';
    try {
      const u = new URL(url);
      const tool = Object.keys(user.tools || {}).find((k) => user.tools[k] === u.origin);
      return tool ? `/go/${tool}?next=${encodeURIComponent(u.pathname + u.search + u.hash)}` : url;
    } catch { return '#'; }
  }

  function renderFeed(events, lastSeenId) {
    const list = $('feed');
    list.replaceChildren();
    for (const ev of events) {
      const li = el('li', 'feed-item');
      const kind = GOOD.has(ev.type) ? 'good' : BAD.has(ev.type) ? 'bad' : ev.type === 'viewed' ? 'viewed' : ev.source;
      const ic = el('span', 'feed-icon' + (kind === 'good' ? ' is-good' : kind === 'bad' ? ' is-bad' : ''));
      ic.appendChild(icon(ICONS[kind] ? kind : 'feedback'));
      li.appendChild(ic);

      const link = el('a', 'feed-link');
      link.href = viaHub(ev.url);
      const title = el('span', 'feed-title');
      if (ev.id > lastSeenId) {
        const dot = el('span', 'dot');
        dot.setAttribute('aria-label', 'New');
        title.appendChild(dot);
      }
      title.appendChild(document.createTextNode(ev.title));
      link.appendChild(title);
      link.appendChild(el('span', 'feed-sub', [ev.subtitle, when(ev.created_at)].filter(Boolean).join(' · ')));
      li.appendChild(link);

      if (ev.share_url) {
        const b = el('button', 'share');
        b.type = 'button';
        b.setAttribute('aria-label', `Share link: ${ev.subtitle || ev.title}`);
        b.appendChild(icon('share'));
        b.addEventListener('click', () => share(ev));
        li.appendChild(b);
      }
      list.appendChild(li);
    }
    $('empty').hidden = events.length > 0;
  }

  function renderCounts(counts, unseen) {
    document.querySelectorAll('.tile[data-source]').forEach((tile) => {
      const n = counts[tile.dataset.source] || 0;
      const badge = tile.querySelector('.badge');
      const sub = tile.querySelector('.tile-sub');
      badge.hidden = !n;
      badge.textContent = n > 99 ? '99+' : String(n);
      sub.textContent = n ? `${n} new` : sub.dataset.default;
      sub.classList.toggle('is-new', !!n);
      tile.setAttribute('aria-label', `${tile.querySelector('.tile-name').textContent}${n ? `, ${n} new` : ''}`);
    });
    $('new-count').hidden = !unseen;
    $('new-count').textContent = `${unseen} new`;
  }

  let loading = null;
  function loadFeed() {
    if (!user) return Promise.resolve();
    if (!loading) loading = fetchFeed().finally(() => { loading = null; });
    return loading;
  }
  async function fetchFeed() {
    const res = await api('/api/feed').catch(() => null);
    if (!res || !res.ok) {
      if (res && res.status === 401) { signedOut(); return; }
      $('feed-error').hidden = false;
      return;
    }
    $('feed-error').hidden = true;
    const { events, lastSeenId, counts, unseen } = res.data;
    renderFeed(events, lastSeenId);
    renderCounts(counts, unseen);
    // What you've now seen stops counting as new next time (the dots stay for this visit).
    if (events.length && events[0].id > lastSeenId) api('/api/seen', { method: 'POST', body: JSON.stringify({ id: events[0].id }) }).catch(() => {});
    if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {});
  }

  // ---------- Presentations list ----------
  function deckRow(title, line, href, shareUrl, shareLabel) {
    const row = el('div', 'deck-row');
    const a = el('a', 'deck-link');
    a.href = href;
    a.appendChild(el('span', 'deck-title', title));
    if (line) a.appendChild(el('span', 'deck-line', line));
    row.appendChild(a);
    const b = el('button', 'share');
    b.type = 'button';
    b.setAttribute('aria-label', `Share link: ${shareLabel}`);
    b.appendChild(icon('share'));
    b.addEventListener('click', () => share({ title: shareLabel, subtitle: shareLabel, share_url: shareUrl }));
    row.appendChild(b);
    return row;
  }

  async function loadDecks() {
    const list = $('decks-list');
    const status = $('decks-status');
    if (!list.childElementCount) { status.hidden = false; status.textContent = 'Loading presentations…'; }
    const res = await api('/api/presentations').catch(() => null);
    if (!res || !res.ok) {
      if (res && res.status === 401) { signedOut(); return; }
      status.hidden = false;
      status.textContent = (res && res.data.error) || 'Couldn’t load presentations.';
      return;
    }
    status.hidden = true;
    list.replaceChildren();
    for (const c of res.data.clients) {
      const section = el('section');
      const head = el('div', 'client-head');
      head.appendChild(el('h2', null, c.client));
      if (c.hub) {
        const hub = el('a', null, 'Client Page');
        hub.href = `/go/presentations?next=${encodeURIComponent('/' + c.hub.name + '/')}`;
        head.appendChild(hub);
      }
      section.appendChild(head);
      const card = el('div', 'client-card');
      for (const d of c.decks) {
        card.appendChild(deckRow(d.title, d.line, `/go/presentations?next=${encodeURIComponent('/' + d.folder + '/')}`, d.link, `${c.client} · ${d.title}`));
      }
      if (!c.decks.length && c.hub) card.appendChild(deckRow('Client Page', '', `/go/presentations?next=${encodeURIComponent('/' + c.hub.name + '/')}`, c.hub.link, c.client));
      section.appendChild(card);
      list.appendChild(section);
    }
    if (!res.data.clients.length) { status.hidden = false; status.textContent = 'No presentations yet.'; }
  }

  function openDecks(push = true) {
    if (push) history.pushState({ view: 'decks' }, '', '#presentations');
    show('decks');
    window.scrollTo(0, 0);
    loadDecks();
  }
  function closeDecks() {
    if (history.state && history.state.view === 'decks') history.back();
    else { history.replaceState(null, '', '/'); show('home'); }
  }
  document.querySelector('.tile[data-source=presentations]').addEventListener('click', (e) => { e.preventDefault(); openDecks(); });
  $('decks-back').addEventListener('click', closeDecks);
  window.addEventListener('popstate', () => {
    if (!user) return;
    if (history.state && history.state.view === 'decks') openDecks(false); else show('home');
  });

  // ---------- Pull to refresh ----------
  // Home-screen web apps on iPhone have no pull-to-refresh of their own.
  (() => {
    const ind = $('ptr');
    const THRESHOLD = 70, MAX = 110;
    let startY = null, pull = 0, busy = false;
    const active = () => user && (!$('home').hidden || !$('decks').hidden) && $('account').hidden;
    const place = (y, settle) => {
      ind.classList.toggle('is-settling', !!settle);
      ind.style.transform = `translateY(${y - 60}px) rotate(${Math.min(pull / THRESHOLD, 1) * 270}deg)`;
      ind.style.opacity = String(Math.min(y / THRESHOLD, 1));
    };
    document.addEventListener('touchstart', (e) => {
      if (busy || !active() || window.scrollY > 0 || e.touches.length !== 1) { startY = null; return; }
      startY = e.touches[0].clientY;
      pull = 0;
    }, { passive: true });
    document.addEventListener('touchmove', (e) => {
      if (startY == null) return;
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0 || window.scrollY > 0) { pull = 0; place(0); return; }
      pull = Math.min(MAX, dy * 0.5);
      place(pull);
    }, { passive: true });
    document.addEventListener('touchend', async () => {
      if (startY == null) return;
      startY = null;
      if (pull < THRESHOLD * 0.6) { pull = 0; place(0, true); return; }
      busy = true;
      place(56, true);
      ind.classList.add('is-loading');
      $('ptr-status').textContent = 'Refreshing';
      await Promise.all([
        !$('decks').hidden ? loadDecks() : loadFeed(),
        new Promise((r) => setTimeout(r, 500)),
      ]).catch(() => {});
      greet(user.name);
      ind.classList.remove('is-loading');
      pull = 0;
      place(0, true);
      $('ptr-status').textContent = 'Updated';
      busy = false;
    });
  })();

  // ---------- Notifications ----------
  const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const keyBytes = (b64) => {
    const s = b64.replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(s + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
  };

  async function currentSubscription() {
    const reg = await navigator.serviceWorker.ready;
    return reg.pushManager.getSubscription();
  }

  async function saveSubscription(sub) {
    const res = await api('/api/push', { method: 'POST', body: JSON.stringify({ subscription: sub.toJSON() }) });
    if (!res.ok) throw new Error(res.data.error || 'Couldn’t save this phone');
  }

  async function refreshNotifyCard() {
    const card = $('notify');
    const btn = $('notify-btn');
    $('test-push').hidden = true;
    // On iPhone, notifications only exist inside the Home Screen app.
    if (!pushSupported() || (isIOS && !standalone())) { card.hidden = true; return; }
    if (Notification.permission === 'denied') {
      $('notify-title').textContent = 'Notifications Are Off';
      $('notify-body').textContent = isIOS
        ? 'Turn them on in iPhone Settings → Notifications → FORTH.'
        : 'Allow notifications for this site in your browser settings.';
      btn.hidden = true;
      card.hidden = false;
      return;
    }
    const sub = Notification.permission === 'granted' ? await currentSubscription().catch(() => null) : null;
    if (sub) {
      card.hidden = true;
      $('test-push').hidden = false;
      saveSubscription(sub).catch(() => {}); // keep the server's copy fresh
      return;
    }
    $('notify-title').textContent = 'Get Notified';
    $('notify-body').textContent = 'Signed proposals, paid invoices and new feedback, straight to your lock screen.';
    btn.hidden = false;
    card.hidden = false;
  }

  $('notify-btn').addEventListener('click', async () => {
    const btn = $('notify-btn');
    btn.disabled = true;
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') { await refreshNotifyCard(); return; }
      const key = await api('/api/push');
      if (!key.ok) throw new Error(key.data.error || 'Notifications aren’t set up yet.');
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription())
        || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key.data.publicKey) }));
      await saveSubscription(sub);
      toast('Notifications are on');
    } catch (e) {
      toast(e.message || 'Couldn’t turn on notifications');
    } finally {
      btn.disabled = false;
      refreshNotifyCard();
    }
  });

  $('test-push').addEventListener('click', async () => {
    const status = $('test-push-status');
    status.hidden = false;
    status.textContent = 'Sending…';
    const res = await api('/api/push/test', { method: 'POST' }).catch(() => null);
    status.textContent = res && res.ok ? 'Sent. It should arrive in a few seconds.' : (res && res.data.error) || 'Couldn’t send it.';
  });

  // ---------- Signing in and out ----------
  let user = null;
  function enterHome(u) {
    user = u;
    greet(user.name);
    $('initials').textContent = user.name.slice(0, 1).toUpperCase();
    $('account-name').textContent = user.name;
    $('account-email').textContent = user.email;
    installTip();
    show('home');
    loadFeed();
    refreshNotifyCard().catch(() => {});
    if (location.hash === '#presentations') openDecks(false);
  }
  function signedOut() {
    user = null;
    $('account').hidden = true;
    $('feed').replaceChildren();
    show('signin');
  }

  const form = $('signin-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('signin-error');
    err.hidden = true;
    const email = form.email.value.trim();
    const password = form.password.value;
    if (!email || !password) {
      err.textContent = 'Enter your email and password.';
      err.hidden = false;
      return;
    }
    const btn = form.querySelector('button');
    btn.disabled = true;
    btn.textContent = 'Signing In…';
    const res = await api('/api/login', { method: 'POST', body: JSON.stringify({ email, password }) }).catch(() => null);
    btn.disabled = false;
    btn.textContent = 'Sign In';
    if (res && res.ok) {
      form.password.value = '';
      enterHome(res.data);
    } else {
      err.textContent = (res && res.data.error) || 'Couldn’t reach the Hub. Check your connection.';
      err.hidden = false;
    }
  });

  // Account sheet
  const sheet = $('account');
  const openSheet = () => { $('test-push-status').hidden = true; sheet.hidden = false; $('signout').focus(); };
  const closeSheet = () => { sheet.hidden = true; $('account-btn').focus(); };
  $('account-btn').addEventListener('click', openSheet);
  sheet.querySelectorAll('[data-close]').forEach((n) => n.addEventListener('click', closeSheet));
  sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
  $('signout').addEventListener('click', async () => {
    await api('/api/logout', { method: 'POST' }).catch(() => null);
    signedOut();
  });

  // Fresh greeting and activity whenever the app comes back to the front,
  // and every minute while it's open.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && user) { greet(user.name); loadFeed(); }
  });
  setInterval(() => { if (document.visibilityState === 'visible' && user) loadFeed(); }, 60000);

  // A notification arrived while the app is open.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'event') loadFeed(); });
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }

  // Start
  (async () => {
    const res = await api('/api/me').catch(() => null);
    if (res && res.ok) enterHome(res.data); else show('signin');
  })();
})();
