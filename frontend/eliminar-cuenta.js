const form = document.getElementById('deletion-form');
const statusMessage = document.getElementById('deletion-status');
const accountMessage = document.getElementById('deletion-account');
const button = form.querySelector('button');
const config = window.ECO_CONFIG;
let confirmedAccount;

let client;
async function activeAccount() {
    const session = (await client?.auth.getSession().catch(() => null))?.data.session;
    const token = session?.access_token || localStorage.getItem('ecocruz_token');
    if (!token) throw new Error('Sin sesión');
    const response = await fetch(config.API_URL + '/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error('Sesión no disponible');
    const account = await response.json();
    if (!account.id || account.isDemo || !account.email) throw new Error('Sin cuenta real');
    return { id: account.id, email: account.email, token };
}

async function showAccount() {
  try {
    if (window.supabase && config.SUPABASE_URL && config.SUPABASE_ANON_KEY) {
      client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
    }
    confirmedAccount = await activeAccount();
    accountMessage.textContent = `Cuenta seleccionada: ${confirmedAccount.email}`;
    button.disabled = false;
  } catch {
    accountMessage.textContent = 'Inicia sesión en el portal ciudadano o institucional y vuelve a esta página.';
  }
}

void showAccount();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!confirmedAccount) return;
  button.disabled = true;
  statusMessage.textContent = '';
  try {
    const account = await activeAccount().catch(() => null);
    if (account?.id !== confirmedAccount.id || account.email !== confirmedAccount.email) {
      confirmedAccount = undefined;
      statusMessage.textContent = 'Tu sesión cambió. Recarga la página para confirmar la cuenta.';
      return;
    }
    const response = await fetch(config.API_URL + '/api/auth/account-deletion', {
      method: 'POST',
      headers: { Authorization: `Bearer ${account.token}` },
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
