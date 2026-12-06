// Configuración del frontend EcoCruz v2. Las claves "anon" de Supabase son públicas por diseño.
window.ECO_CONFIG = {
  // API del backend: en tu equipo usa localhost:3001; al desplegar, pon aquí la URL pública del backend
  // (por ejemplo 'https://api.tu-dominio.com') en PUBLIC_API_URL.
  PUBLIC_API_URL: '',
  API_URL: (['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://localhost:3001' : ''),
  SUPABASE_URL: 'https://ltshlmjvzstlxxeieigs.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx0c2hsbWp2enN0bHh4ZWllaWdzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1MjUyMDcsImV4cCI6MjExMjEwMTIwN30.F_gFYI0N3D6dJVuaXoCnJd0j8aZFqL4Rm8OYYEUvAC8',
  DEMO_ORG_CODE: 'ORG-AGRO-01',
  DEMO_ZONE_CODE: 'Z-AGRO-01',
  DEMO_FALLBACK: true,
  MAP_CENTER: [-17.7833, -63.1821], // Santa Cruz de la Sierra
  MAP_ZOOM: 13,
};
if (window.ECO_CONFIG.PUBLIC_API_URL && !['localhost', '127.0.0.1'].includes(location.hostname)) window.ECO_CONFIG.API_URL = window.ECO_CONFIG.PUBLIC_API_URL.replace(/\/+$/, '');
