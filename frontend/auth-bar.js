// Shared Auth, RBAC & Session Helper for EcoCruz v2 Frontend
(function () {
  const TOKEN_KEY = 'ecocruz_token';
  const USER_KEY = 'ecocruz_user';
  let sbClient = null;

  function getConfig() {
    return window.ECO_CONFIG || {};
  }

  function getApiUrl() {
    return getConfig().API_URL || (['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://localhost:3001' : '');
  }

  function getSupabaseClient() {
    if (sbClient) return sbClient;
    const cfg = getConfig();
    if (
      !window.supabase ||
      !cfg.SUPABASE_URL ||
      cfg.SUPABASE_URL.includes('TU-PROYECTO') ||
      !cfg.SUPABASE_ANON_KEY ||
      cfg.SUPABASE_ANON_KEY.includes('tu-anon-key')
    ) {
      return null;
    }
    try {
      sbClient = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    } catch {
      sbClient = null;
    }
    return sbClient;
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }

  function getUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setSession(token, user) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  async function logout() {
    clearSession();
    const sb = getSupabaseClient();
    if (sb) {
      try {
        await sb.auth.signOut();
      } catch {
        // Ignore Supabase signOut errors so local logout always completes
      }
    }
  }

  async function authFetch(path, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (!(opts.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(getApiUrl() + path, { ...opts, headers });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const msg = Array.isArray(err.message) ? err.message.join(', ') : err.message;
      throw new Error(msg || `HTTP ${res.status}`);
    }
    return res;
  }

  async function fetchMeWithToken(token) {
    const res = await fetch(getApiUrl() + '/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    return res.json();
  }

  async function syncSupabaseSession() {
    const sb = getSupabaseClient();
    if (!sb) return null;
    try {
      const { data, error } = await sb.auth.getSession();
      const accessToken = !error && data?.session?.access_token;
      if (!accessToken) return null;
      const me = await fetchMeWithToken(accessToken);
      if (!me) return null;
      setSession(accessToken, me);
      return me;
    } catch {
      return null;
    }
  }

  async function refreshMe() {
    const hasOAuthParams =
      location.hash.includes('access_token=') ||
      new URLSearchParams(location.search).has('code');

    if (hasOAuthParams) {
      const oauthUser = await syncSupabaseSession();
      if (oauthUser) return oauthUser;
    }

    const token = getToken();
    if (token) {
      try {
        const me = await fetchMeWithToken(token);
        if (me) {
          setSession(token, me);
          return me;
        }
      } catch {
        // Fall through to clearSession / Supabase session sync
      }
      clearSession();
    }

    return syncSupabaseSession();
  }

  function roleBadgeLabel(u) {
    if (!u) return 'Invitado';
    const profile = (u.institutionProfile || '').toUpperCase();
    if (u.role === 'super_admin') return 'Super Admin';
    if (profile === 'BOMBEROS') return 'Bomberos SCZ';
    if (profile === 'SAGUAPAC') return 'SAGUAPAC';
    if (profile === 'EMACRUZ') return 'EMACRUZ';
    if (u.role === 'org_admin') return 'Admin Empresa';
    if (u.role === 'hse_supervisor') return 'Supervisor HSE';
    if (u.role === 'operator') return 'Operador Planta';
    return 'Ciudadano';
  }

  function renderNavBar(containerId, currentPage) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const u = getUser();

    const links = [{ href: 'index.html', label: 'Portal', show: true }];
    const canFire = !u || u.canManageIncidents;
    const canAdmin = u && u.canAccessAdmin;
    const isOp = u && (u.role === 'operator' || u.role === 'super_admin' || u.role === 'hse_supervisor');
    const sections = u ? (u.allowedSections || []) : [];

    if (canFire && (!u || sections.includes('incendio'))) {
      links.push({ href: 'incendios.html', label: 'Centro de Mando', show: true });
    }
    if (u && u.canManageIncidents && sections.includes('basura')) {
      links.push({ href: 'basura.html', label: 'Basura', show: true });
    }
    if (u && u.canManageIncidents && sections.includes('desague')) {
      links.push({ href: 'desagues.html', label: 'Desagües', show: true });
    }
    if (isOp) {
      links.push({ href: 'operator.html', label: 'Mis Tareas', show: true });
    }
    if (canAdmin) {
      links.push({ href: 'admin.html', label: 'Admin', show: true });
    }

    const navHtml = links
      .filter((l) => l.show)
      .map(
        (l) =>
          `<a class="btn${currentPage === l.href ? ' pri' : ''}" href="${l.href}" style="text-decoration:none;padding:6px 10px;font-size:12px">${l.label}</a>`,
      )
      .join('');

    const userHtml = u
      ? `<span class="who" style="font-size:12px"><b>${u.fullName || u.email}</b> · <span class="tag" style="padding:2px 8px;border-radius:999px;font-size:11px">${roleBadgeLabel(u)}</span></span>
         <a class="btn" href="login.html" style="text-decoration:none;padding:6px 10px;font-size:12px">Cambiar perfil</a>
         <button class="btn dark" id="ecoLogoutBtn" style="padding:6px 10px;font-size:12px">Cerrar sesión</button>`
      : `<a class="btn dark" href="login.html" style="text-decoration:none;padding:6px 10px;font-size:12px">Iniciar sesión</a>`;

    el.innerHTML = `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${navHtml}${userHtml}</div>`;

    const logoutBtn = document.getElementById('ecoLogoutBtn');
    if (logoutBtn) {
      logoutBtn.onclick = async () => {
        await logout();
        location.href = 'login.html';
      };
    }
  }

  window.ECO_AUTH = {
    getToken,
    getUser,
    getSupabaseClient,
    setSession,
    clearSession,
    logout,
    authFetch,
    syncSupabaseSession,
    refreshMe,
    roleBadgeLabel,
    renderNavBar,
  };
})();
