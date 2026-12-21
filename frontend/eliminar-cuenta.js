const form = document.getElementById('deletion-form');
const statusMessage = document.getElementById('deletion-status');
const accountMessage = document.getElementById('deletion-account');
const button = form.querySelector('button');
const config = window.ECO_CONFIG;
let confirmedAccount;

async function citizenSession() {
  const { data } = await client.auth.getSession();
  return data.session;
}

let client;
async function showAccount() {
  try {
    client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
    const session = await citizenSession();
    if (!session?.user.email) throw new Error('Sin sesión');
    const response = await fetch(config.API_URL + '/api/auth/me', {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (!response.ok) throw new Error('Sesión no disponible');
    const account = await response.json();
    if (!account.id || account.isDemo || !account.email) throw new Error('Sin cuenta real');
    confirmedAccount = { id: session.user.id, email: account.email };
    accountMessage.textContent = `Cuenta seleccionada: ${confirmedAccount.email}`;
    button.disabled = false;
  } catch {
    accountMessage.textContent = 'Inicia sesión con Google en el portal ciudadano y vuelve a esta página.';
  }
}

void showAccount();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!confirmedAccount) return;
  button.disabled = true;
  statusMessage.textContent = '';
  try {
    const session = await citizenSession();
    if (session?.user.id !== confirmedAccount.id || session.user.email?.toLowerCase() !== confirmedAccount.email.toLowerCase()) {
      confirmedAccount = undefined;
      statusMessage.textContent = 'Tu sesión cambió. Recarga la página para confirmar la cuenta.';
      return;
    }
    const response = await fetch(config.API_URL + '/api/auth/account-deletion', {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (!response.ok) throw new Error('No se recibió confirmación');
    const request = await response.json();
    if (request.status !== 'pending') throw new Error('No se recibió confirmación');
    statusMessage.textContent = `Solicitud para ${confirmedAccount.email} registrada y pendiente de revisión.`;
    form.reset();
  } catch {
    statusMessage.textContent = 'No se pudo confirmar la solicitud. Intenta nuevamente.';
  } finally {
    button.disabled = !confirmedAccount;
  }
});
