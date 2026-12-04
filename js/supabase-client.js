/**
 * Cliente Supabase y utilidades de autenticación / errores en español.
 * Utiliza únicamente la URL pública y la clave anon/publishable de config.js.
 */
(function () {
  'use strict';

  const ERROR_MESSAGES = {
    AUTH_REQUIRED: 'No se pudo iniciar tu sesión segura. Recarga la página e inténtalo de nuevo.',
    INVALID_NAME: 'Por favor escribe tu nombre (entre 1 y 60 caracteres).',
    EXPERIENCE_NOT_FOUND: 'No encontramos esta experiencia. Verifica que el enlace de WhatsApp esté completo.',
    EXPERIENCE_NOT_STARTED: 'En unos momentos comenzaremos juntas esta experiencia.',
    EXPERIENCE_PAUSED: 'La experiencia está en pausa un momento. Pronto continuaremos.',
    EXPERIENCE_COMPLETED: 'Todas las esferas de este árbol ya han sido iluminadas.',
    EXPERIENCE_NOT_ACTIVE: 'En este momento no es posible elegir una esfera.',
    ALREADY_CLAIMED: 'Ya elegiste tu esfera en este árbol. Puedes volver a abrir tu carta cuando gustes.',
    SPHERE_NOT_FOUND: 'La esfera seleccionada no se encontró. Actualizaremos el árbol.',
    SPHERE_ALREADY_TAKEN: 'Esa esfera acaba de ser elegida por otra compañera. Por favor elige otra esfera disponible.',
    ASSIGNMENT_NOT_FOUND: 'No se encontró una carta para esta esfera. Avisa a la coordinadora.',
    UNAUTHORIZED: 'Esta cuenta no tiene permisos de administración.',
    INVALID_SPHERE_COUNT: 'El número de participantes debe estar entre 1 y 30.',
    SPECIAL_LETTER_MISSING: 'Falta la carta especial «Me quedo contigo» en el banco de cartas de Supabase.',
    INSUFFICIENT_LETTERS: 'No hay suficientes cartas ordinarias disponibles en el servidor para esa cantidad.',
    INSUFFICIENT_SPHERE_NAMES: 'Faltan nombres de esferas configurados en la base de datos.',
    INVALID_STATE_TRANSITION: 'Esa acción no corresponde al estado actual de la experiencia.',
    INVALID_ADD_COUNT: 'Indica al menos 1 esfera para agregar.',
    MAX_SPHERES_EXCEEDED: 'El máximo permitido por experiencia es de 30 esferas.'
  };

  function isConfigured() {
    const cfg = window.BELEN_CONFIG || {};
    const url = String(cfg.SUPABASE_URL || '').trim();
    const key = String(cfg.SUPABASE_PUBLISHABLE_KEY || '').trim();
    if (!url || !key) return false;
    if (url.includes('TU-PROYECTO') || key.includes('TU_CLAVE')) return false;
    return /^https?:\/\/.+/.test(url);
  }

  let cachedClient = null;

  function getClient() {
    if (cachedClient) return cachedClient;
    if (!isConfigured()) {
      throw new Error('SUPABASE_NOT_CONFIGURED');
    }
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      throw new Error('SUPABASE_SDK_MISSING');
    }
    const cfg = window.BELEN_CONFIG;
    cachedClient = window.supabase.createClient(
      cfg.SUPABASE_URL.trim(),
      cfg.SUPABASE_PUBLISHABLE_KEY.trim(),
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false
        },
        realtime: {
          params: {
            eventsPerSecond: 6
          }
        }
      }
    );
    return cachedClient;
  }

  /**
   * Garantiza una sesión persistente para la participante mediante
   * Supabase Anonymous Sign-Ins (sin pedir cuenta ni contraseña).
   */
  async function ensureParticipantSession() {
    const client = getClient();
    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    if (sessionErr) throw sessionErr;

    if (sessionData && sessionData.session && sessionData.session.user) {
      return sessionData.session.user;
    }

    const { data: anonData, error: anonErr } = await client.auth.signInAnonymously();
    if (anonErr) {
      if (String(anonErr.message || '').toLowerCase().includes('anonymous')) {
        const err = new Error('ANONYMOUS_AUTH_DISABLED');
        err.original = anonErr;
        throw err;
      }
      throw anonErr;
    }

    if (!anonData || !anonData.user) {
      throw new Error('AUTH_REQUIRED');
    }
    return anonData.user;
  }

  function translateError(error) {
    if (!error) return 'Ocurrió un inconveniente inesperado. Intenta de nuevo.';
    const msg = String(error.message || error.error_description || error);

    if (msg === 'SUPABASE_NOT_CONFIGURED') {
      return 'Falta configurar las credenciales públicas de Supabase en config.js.';
    }
    if (msg === 'SUPABASE_SDK_MISSING') {
      return 'No se pudo cargar la librería de conexión. Verifica tu conexión a internet.';
    }
    if (msg === 'ANONYMOUS_AUTH_DISABLED') {
      return 'Debes habilitar "Anonymous Sign-Ins" en Supabase (Authentication → Providers → Anonymous).';
    }

    for (const [code, friendly] of Object.entries(ERROR_MESSAGES)) {
      if (msg.includes(code)) {
        return friendly;
      }
    }

    if (msg.toLowerCase().includes('invalid login credentials')) {
      return 'Correo o contraseña incorrectos.';
    }
    if (msg.toLowerCase().includes('failed to fetch') || msg.toLowerCase().includes('network')) {
      return 'Parece que hay una pausa en la conexión a internet. Reconectando...';
    }

    return 'No se pudo completar la operación. Por favor intenta de nuevo.';
  }

  function getExperienceUrl(slug) {
    const base = new URL('./index.html', window.location.href);
    base.search = '';
    base.hash = '';
    base.searchParams.set('e', slug);
    return base.toString();
  }

  window.BelenSupabase = {
    isConfigured,
    getClient,
    ensureParticipantSession,
    translateError,
    getExperienceUrl
  };
})();
