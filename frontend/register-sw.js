if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => {
    console.warn('No se pudo habilitar la página sin conexión.', error);
  });
}
