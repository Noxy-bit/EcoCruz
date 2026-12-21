window.ecoVisiblePolling = (load, interval = 5000) => {
  let timer = null, active = false, loading = false, initialized = false;
  async function refresh() {
    if (!active || document.hidden || loading) return;
    loading = true;
    try { await load(!initialized); initialized = true; }
    finally { loading = false; }
  }
  function sync() {
    clearInterval(timer);
    timer = null;
    if (!active || document.hidden) return;
    void refresh();
    timer = setInterval(refresh, interval);
  }
  return {
    start() {
      if (active) return;
      active = true;
      document.addEventListener('visibilitychange', sync);
      sync();
    },
    stop() {
      active = false;
      initialized = false;
      document.removeEventListener('visibilitychange', sync);
      sync();
    },
  };
};
