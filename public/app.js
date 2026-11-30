// FORTH Hub: sign-in and the home screen.
(() => {
  const $ = (id) => document.getElementById(id);
  const views = ['boot', 'signin', 'home'];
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

  // Greeting in FORTH's time zone.
  const TZ = 'America/New_York';
  function greet(name) {
    const now = new Date();
    const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: TZ }).format(now));
    const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
    $('greeting').textContent = `Good ${part}, ${name}.`;
    $('today').textContent = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: TZ }).format(now);
  }

  // The "Add to Home Screen" tip: iPhone Safari only, not once installed, and
  // not after it's been dismissed.
  function installTip() {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    let dismissed = false;
    try { dismissed = localStorage.getItem('hub.installTip') === 'off'; } catch {}
    $('install').hidden = standalone || !ios || dismissed;
  }
  $('install-close').addEventListener('click', () => {
    $('install').hidden = true;
    try { localStorage.setItem('hub.installTip', 'off'); } catch {}
  });

  let user = null;
  function enterHome(u) {
    user = u;
    greet(user.name);
    $('initials').textContent = user.name.slice(0, 1).toUpperCase();
    $('account-name').textContent = user.name;
    $('account-email').textContent = user.email;
    installTip();
    show('home');
  }

  // Sign in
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
    btn.textContent = 'Signing in…';
    const res = await api('/api/login', { method: 'POST', body: JSON.stringify({ email, password }) }).catch(() => null);
    btn.disabled = false;
    btn.textContent = 'Sign in';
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
  const openSheet = () => { sheet.hidden = false; $('signout').focus(); };
  const closeSheet = () => { sheet.hidden = true; $('account-btn').focus(); };
  $('account-btn').addEventListener('click', openSheet);
  sheet.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', closeSheet));
  sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
  $('signout').addEventListener('click', async () => {
    await api('/api/logout', { method: 'POST' }).catch(() => null);
    sheet.hidden = true;
    user = null;
    show('signin');
  });

  // Refresh the greeting when the app comes back to the front.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && user && !$('home').hidden) greet(user.name);
  });

  // Start
  (async () => {
    const res = await api('/api/me').catch(() => null);
    if (res && res.ok) enterHome(res.data); else show('signin');
  })();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
})();
