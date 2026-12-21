const form = document.getElementById('deletion-form');
const statusMessage = document.getElementById('deletion-status');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  statusMessage.textContent = '';
  try {
    const user = await window.ECO_AUTH.refreshMe();
    if (!user?.id || user.isDemo) {
      statusMessage.textContent = 'Inicia sesión con tu cuenta real de EcoCruz para continuar.';
      return;
    }
    const response = await window.ECO_AUTH.authFetch('/api/auth/account-deletion', { method: 'POST' });
    const request = await response.json();
    if (request.status !== 'pending') throw new Error('No se recibió confirmación');
    statusMessage.textContent = 'Solicitud registrada y pendiente de revisión.';
    form.reset();
  } catch {
    statusMessage.textContent = 'No se pudo confirmar la solicitud. Intenta nuevamente.';
  } finally {
    button.disabled = false;
  }
});
