const el = id => document.getElementById(id);
const cfg = window.ECO_CONFIG;
const client = window.supabase?.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
let busy = false;
let loadedPreferences;

async function getToken() {
  const session = (await client?.auth.getSession())?.data.session;
  return session?.access_token || localStorage.getItem('ecocruz_token');
}

async function api(path, options = {}, token = null) {
  const response = await fetch(cfg.API_URL + '/api/rewards' + path, {
    ...options,
    cache: 'no-store',
    headers: { ...(token && { Authorization: 'Bearer ' + token }),
      ...(options.body && { 'Content-Type': 'application/json' }) },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const error = new Error(typeof payload.message === 'string' ? payload.message : 'Operación no disponible.');
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function list(id, rows, render) {
  el(id).replaceChildren(...rows.map(row => {
    const item = document.createElement('li');
    item.textContent = render(row, item);
    return item;
  }));
}

async function refresh() {
  const token = await getToken();
  const [catalog, ranking, account] = await Promise.all([
    api('/catalog'), api('/leaderboard'), api('/me', {}, token).catch(error => {
      if (error.status !== 401 && error.status !== 403) throw error;
      return null;
    }),
  ]);
  el('own').hidden = !account;
  if (!account) {
    loadedPreferences = undefined;
    el('history').replaceChildren();
    el('redemptions').replaceChildren();
    el('balance').textContent = '';
  } else {
    el('balance').textContent = account.balance + ' puntos disponibles' +
      (account.profile ? ' · Alias público: ' + account.profile.alias : '');
    const categories = account.profile?.preferences ?? [];
    const key = JSON.stringify(categories);
    if (loadedPreferences !== key) {
      for (const input of el('preferences').querySelectorAll('input')) input.checked = categories.includes(input.value);
      loadedPreferences = key;
    }
    list('history', account.history, entry => new Date(entry.createdAt).toLocaleDateString('es-BO') + ' · ' + entry.points);
    list('redemptions', account.redemptions, entry => entry.rewardName + ' · ' + entry.pointsCost + ' puntos · ' +
      ({pending:'Pendiente',approved:'Aprobado',delivered:'Entregado',rejected:'Rechazado'})[entry.status]);
  }
  list('leaderboard', ranking, row => row.alias + ' · ' + row.points + ' puntos');
  el('catalog').replaceChildren(...catalog.map(row => {
    const item = document.createElement('li');
    item.textContent = row.name + ' · ' + row.pointsCost + ' puntos · ' + row.stock + ' disponibles ';
    const photo = row.photoUrl;
    if (photo?.startsWith('https://')) {
      const link = document.createElement('a');
      link.href = photo; link.rel = 'noreferrer'; link.textContent = 'Foto';
      item.append(link);
    }
    if (account) {
      const key = `ecocruz:reward-request:${account.accountId}:${row.id}`;
      const pending = localStorage.getItem(key);
      const button = document.createElement('button');
      button.textContent = pending ? 'Confirmar solicitud anterior' : 'Solicitar canje';
      button.disabled = !pending && (row.stock < 1 || account.balance < row.pointsCost);
      button.onclick = () => {
        if (busy) return;
        void send('/redemptions', 'POST', { rewardId: row.id }, { key, token });
      };
      item.append(button);
    }
    return item;
  }));
}

async function send(path, method, body, pending) {
  if (busy) return;
  busy = true;
  try {
    const token = await getToken();
    if (pending) {
      if (token !== pending.token) throw new Error('Tu sesión cambió. Recarga el catálogo antes de continuar.');
      body.requestId = localStorage.getItem(pending.key) ?? crypto.randomUUID();
      localStorage.setItem(pending.key, body.requestId);
    }
    await api(path, { method, body: JSON.stringify(body) }, token);
    if (pending && localStorage.getItem(pending.key) === body.requestId) localStorage.removeItem(pending.key);
    el('status').textContent = pending ? 'Canje solicitado.' : 'Preferencias guardadas.';
    await refresh();
  } catch (error) {
    if (pending && error.status === 409 && localStorage.getItem(pending.key) === body.requestId) localStorage.removeItem(pending.key);
    el('status').textContent = error.message;
  } finally { busy = false; }
}

el('preferences').onsubmit = event => {
  event.preventDefault();
  void send('/me/preferences', 'PUT', { categories: new FormData(event.currentTarget).getAll('category') });
};
const tick = () => {
  if (!document.hidden && !busy) void refresh().catch(error => { el('status').textContent = error.message; });
};
document.addEventListener('visibilitychange', tick);
setInterval(tick, 20_000);
tick();
