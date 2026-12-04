/**
 * Panel de Administración — «Un lugar para ti en Belén»
 * Protegido mediante Supabase Auth + verificación en public.admin_users.
 * Nunca muestra ni consulta las asignaciones secretas de cartas.
 */
(function () {
  'use strict';

  const STATUS_LABELS = {
    waiting: 'En espera',
    active: 'Activa (selecciones abiertas)',
    paused: 'En pausa',
    completed: 'Completada (árbol encendido)'
  };

  const state = {
    adminEmail: '',
    letterBank: null,
    experiences: [],
    selectedExperienceId: null,
    activeTab: 'control', // 'control' | 'participation'
    hostHasLetter: false,
    hostSphereLabel: null,
    realtimeChannel: null
  };

  const els = {};
  let toastTimer = null;

  function cacheElements() {
    const ids = [
      'admin-loading',
      'admin-setup',
      'admin-login',
      'admin-unauthorized',
      'admin-dashboard',
      'tab-admin-control',
      'tab-my-participation',
      'participation-tab-dot',
      'participation-tab-label',
      'panel-admin-control',
      'panel-my-participation',
      'participation-bar-sub',
      'participation-empty',
      'participation-stage-inner',
      'btn-go-participation',
      'host-participation-cta-text',
      'btn-back-to-control',
      'btn-empty-go-control',
      'admin-user-bar',
      'admin-email-chip',
      'btn-logout',
      'btn-logout-unauth',
      'unauth-uid',
      'login-form',
      'login-email',
      'login-password',
      'login-error',
      'btn-login-submit',
      'bank-summary-text',
      'bank-provisional-alert',
      'create-form',
      'create-title',
      'create-count',
      'create-error',
      'btn-create-exp',
      'current-exp-card',
      'exp-title-heading',
      'exp-status-badge',
      'stat-available',
      'stat-claimed',
      'stat-total',
      'share-url-input',
      'btn-copy-link',
      'btn-share-whatsapp',
      'btn-start-exp',
      'btn-pause-exp',
      'btn-resume-exp',
      'btn-reset-exp',
      'add-spheres-form',
      'add-spheres-count',
      'add-spheres-hint',
      'btn-add-spheres',
      'admin-sphere-list',
      'sessions-list',
      'modal-reset-confirm',
      'btn-confirm-reset',
      'btn-cancel-reset',
      'toast'
    ];
    ids.forEach((id) => {
      els[id] = document.getElementById(id);
    });
  }

  function showView(viewId) {
    ['admin-loading', 'admin-setup', 'admin-login', 'admin-unauthorized', 'admin-dashboard'].forEach(
      (id) => {
        if (els[id]) els[id].hidden = id !== viewId;
      }
    );
    els['admin-user-bar'].hidden = viewId !== 'admin-dashboard';
  }

  function showToast(msg, duration = 4000) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, duration);
  }

  function getSelectedExperience() {
    if (!state.experiences.length) return null;
    const found = state.experiences.find((e) => e.id === state.selectedExperienceId);
    return found || state.experiences[0];
  }

  async function loadDashboard({ silent = false } = {}) {
    const client = window.BelenSupabase.getClient();
    const { data, error } = await client.rpc('admin_get_dashboard');
    if (error) {
      if (!silent) showToast(window.BelenSupabase.translateError(error));
      return;
    }

    state.letterBank = data.letter_bank || null;
    state.experiences = Array.isArray(data.experiences) ? data.experiences : [];

    if (!state.selectedExperienceId && state.experiences.length > 0) {
      state.selectedExperienceId = state.experiences[0].id;
    } else if (
      state.selectedExperienceId &&
      !state.experiences.some((e) => e.id === state.selectedExperienceId)
    ) {
      state.selectedExperienceId = state.experiences[0] ? state.experiences[0].id : null;
    }

    renderDashboard();
  }

  function subscribeAdminRealtime() {
    const client = window.BelenSupabase.getClient();
    if (state.realtimeChannel) {
      client.removeChannel(state.realtimeChannel);
      state.realtimeChannel = null;
    }

    let debounce = null;
    const schedule = () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => loadDashboard({ silent: true }), 180);
    };

    state.realtimeChannel = client
      .channel('belen-admin-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'experiences' }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'spheres' }, schedule)
      .subscribe();
  }

  function setActiveTab(tab) {
    state.activeTab = tab === 'participation' ? 'participation' : 'control';
    const isParticipation = state.activeTab === 'participation';

    els['tab-admin-control'].classList.toggle('is-active', !isParticipation);
    els['tab-admin-control'].setAttribute('aria-selected', String(!isParticipation));
    els['tab-my-participation'].classList.toggle('is-active', isParticipation);
    els['tab-my-participation'].setAttribute('aria-selected', String(isParticipation));

    els['panel-admin-control'].hidden = isParticipation;
    els['panel-my-participation'].hidden = !isParticipation;

    if (isParticipation) {
      const exp = getSelectedExperience();
      if (exp && window.BelenParticipantApp) {
        window.BelenParticipantApp.loadSlug(exp.slug);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateHostParticipationHints() {
    const exp = getSelectedExperience();
    const hasExp = Boolean(exp);

    els['participation-empty'].hidden = hasExp;
    els['participation-stage-inner'].hidden = !hasExp;

    if (!hasExp) {
      els['participation-bar-sub'].textContent = 'Sin experiencia seleccionada';
      els['participation-tab-dot'].hidden = true;
      els['participation-tab-label'].textContent = 'Mi participación';
      return;
    }

    const statusLabel = STATUS_LABELS[exp.status] || exp.status;
    els['participation-bar-sub'].textContent = `${exp.title} (${exp.slug}) · ${statusLabel}`;

    const showDot = state.hostHasLetter || exp.status === 'active';
    els['participation-tab-dot'].hidden = !showDot;
    els['participation-tab-label'].textContent = state.hostHasLetter
      ? 'Mi participación · Mi carta'
      : 'Mi participación';

    if (state.hostHasLetter) {
      els['host-participation-cta-text'].textContent = state.hostSphereLabel
        ? `Ya iluminaste tu esfera («${state.hostSphereLabel}»). Puedes volver a abrir tu carta aquí mismo.`
        : 'Ya iluminaste tu esfera en este árbol. Puedes volver a abrir tu carta aquí mismo.';
      els['btn-go-participation'].textContent = 'Ver mi esfera y mi carta';
    } else if (exp.status === 'active') {
      els['host-participation-cta-text'].textContent =
        'El encuentro está activo. Ya puedes entrar a elegir tu esfera y recibir tu carta.';
      els['btn-go-participation'].textContent = 'Elegir mi esfera';
    } else {
      els['host-participation-cta-text'].textContent =
        'Participa como anfitriona en este mismo árbol sin abrir otra ventana.';
      els['btn-go-participation'].textContent = 'Ir a mi participación';
    }
  }

  function syncEmbeddedParticipant() {
    if (!window.BelenParticipantApp) return;
    const exp = getSelectedExperience();
    if (!exp) {
      state.hostHasLetter = false;
      state.hostSphereLabel = null;
      window.BelenParticipantApp.reset();
    } else {
      window.BelenParticipantApp.loadSlug(exp.slug);
    }
    updateHostParticipationHints();
  }

  function renderDashboard() {
    els['admin-email-chip'].textContent = state.adminEmail || 'Administradora';

    // Resumen del banco de cartas (solo totales, sin revelar asignaciones)
    if (state.letterBank) {
      const b = state.letterBank;
      els['bank-summary-text'].textContent =
        `Banco en servidor: ${b.total_active} cartas activas (${b.ordinary_active} ordinarias + ${b.special_active} carta especial).`;
      els['bank-provisional-alert'].hidden = !(b.provisional_count > 0);
    }

    const exp = getSelectedExperience();
    els['current-exp-card'].hidden = !exp;

    if (exp) {
      els['exp-title-heading'].textContent = `${exp.title} (${exp.slug})`;

      const badge = els['exp-status-badge'];
      badge.className = `status-badge status-badge--${exp.status}`;
      badge.textContent = STATUS_LABELS[exp.status] || exp.status;

      els['stat-available'].textContent = String(exp.available_count);
      els['stat-claimed'].textContent = String(exp.claimed_count);
      els['stat-total'].textContent = String(exp.sphere_count);

      // Enlace compartible por WhatsApp
      const shareUrl = window.BelenSupabase.getExperienceUrl(exp.slug);
      els['share-url-input'].value = shareUrl;
      const waText = encodeURIComponent(
        `Te invitamos con mucho cariño a «Un lugar para ti en Belén» — Juntos Recordamos.\n\n«Después de una vida de dar tanto... esta Navidad, permítete recibir».\n\nAbre este enlace desde tu celular:\n${shareUrl}`
      );
      els['btn-share-whatsapp'].href = `https://wa.me/?text=${waText}`;

      // Visibilidad y estado de botones de control
      els['btn-start-exp'].hidden = exp.status !== 'waiting';
      els['btn-pause-exp'].hidden = exp.status !== 'active';
      els['btn-resume-exp'].hidden = exp.status !== 'paused';

      // Límite para agregar esferas
      const maxByLetters = state.letterBank
        ? Math.min(30, state.letterBank.total_active)
        : 30;
      const remainingCanAdd = Math.max(0, maxByLetters - exp.sphere_count);
      els['add-spheres-count'].max = String(Math.max(1, remainingCanAdd));
      if (Number(els['add-spheres-count'].value) > remainingCanAdd && remainingCanAdd > 0) {
        els['add-spheres-count'].value = String(remainingCanAdd);
      }
      els['btn-add-spheres'].disabled = remainingCanAdd === 0;
      els['add-spheres-hint'].textContent =
        remainingCanAdd > 0
          ? `Puedes agregar hasta ${remainingCanAdd} esfera(s) más (se asignarán solo cartas ordinarias disponibles, sin duplicar la carta especial ni alterar asignaciones previas).`
          : 'Se alcanzó el límite máximo de cartas disponibles para esta experiencia.';

      // Lista en tiempo real de esferas (sin mostrar cartas ni indicador especial)
      const list = els['admin-sphere-list'];
      list.textContent = '';
      (exp.spheres || []).forEach((s) => {
        const item = document.createElement('div');
        item.className = `admin-sphere-item${s.claimed ? ' is-claimed' : ''}`;

        const dot = document.createElement('span');
        dot.className = 'admin-sphere-dot';

        const meta = document.createElement('div');
        meta.className = 'admin-sphere-meta';

        const name = document.createElement('span');
        name.className = 'admin-sphere-name';
        name.textContent = `${s.position}. ${s.label}`;

        const owner = document.createElement('span');
        owner.className = 'admin-sphere-owner';
        owner.textContent = s.claimed ? `Elegida por: ${s.claimed_by_name}` : 'Disponible';

        meta.appendChild(name);
        meta.appendChild(owner);
        item.appendChild(dot);
        item.appendChild(meta);
        list.appendChild(item);
      });
    }

    // Lista de sesiones existentes para cambiar entre experiencias independientes
    const sessionsList = els['sessions-list'];
    sessionsList.textContent = '';
    if (state.experiences.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'section-sub';
      empty.textContent = 'Todavía no has creado ninguna experiencia. Usa el formulario superior para comenzar.';
      sessionsList.appendChild(empty);
    } else {
      state.experiences.forEach((item) => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = `session-row${exp && item.id === exp.id ? ' is-selected' : ''}`;
        row.addEventListener('click', () => {
          state.selectedExperienceId = item.id;
          renderDashboard();
        });

        const left = document.createElement('div');
        const strong = document.createElement('strong');
        strong.textContent = `${item.title} · ${item.slug}`;
        const small = document.createElement('div');
        small.style.fontSize = '0.86rem';
        small.style.color = 'rgba(248, 243, 232, 0.72)';
        small.textContent = `${item.claimed_count}/${item.sphere_count} iluminadas · ${
          STATUS_LABELS[item.status] || item.status
        }`;
        left.appendChild(strong);
        left.appendChild(small);

        const date = document.createElement('span');
        date.style.fontSize = '0.82rem';
        date.style.color = 'rgba(239, 211, 148, 0.8)';
        date.textContent = new Date(item.created_at).toLocaleDateString('es-MX', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit'
        });

        row.appendChild(left);
        row.appendChild(date);
        sessionsList.appendChild(row);
      });
    }

    syncEmbeddedParticipant();
  }

  async function checkAdminSession() {
    showView('admin-loading');
    try {
      const client = window.BelenSupabase.getClient();
      const { data: sessionData, error: sErr } = await client.auth.getSession();
      if (sErr) throw sErr;

      const session = sessionData && sessionData.session;
      if (!session || !session.user || session.user.is_anonymous) {
        showView('admin-login');
        return;
      }

      const { data: verify, error: vErr } = await client.rpc('admin_verify_session');
      if (vErr) throw vErr;

      if (!verify || !verify.is_admin) {
        els['unauth-uid'].textContent = session.user.id;
        showView('admin-unauthorized');
        return;
      }

      state.adminEmail = verify.email || session.user.email || '';
      if (window.BelenParticipantApp) {
        window.BelenParticipantApp.mountEmbedded({
          onStateChange: (info) => {
            state.hostHasLetter = Boolean(info && info.hasMyLetter);
            state.hostSphereLabel = info ? info.mySphereLabel : null;
            updateHostParticipationHints();
          }
        });
      }
      await loadDashboard();
      subscribeAdminRealtime();
      showView('admin-dashboard');
    } catch (err) {
      showToast(window.BelenSupabase.translateError(err));
      showView('admin-login');
    }
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();
    els['login-error'].textContent = '';
    const email = els['login-email'].value.trim();
    const password = els['login-password'].value;

    if (!email || !password) {
      els['login-error'].textContent = 'Ingresa tu correo y contraseña de administradora.';
      return;
    }

    els['btn-login-submit'].disabled = true;
    els['btn-login-submit'].textContent = 'Verificando...';

    try {
      const client = window.BelenSupabase.getClient();
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      els['login-password'].value = '';
      await checkAdminSession();
    } catch (err) {
      els['login-error'].textContent = window.BelenSupabase.translateError(err);
    } finally {
      els['btn-login-submit'].disabled = false;
      els['btn-login-submit'].textContent = 'Iniciar sesión';
    }
  }

  async function handleLogout() {
    try {
      const client = window.BelenSupabase.getClient();
      if (state.realtimeChannel) {
        client.removeChannel(state.realtimeChannel);
        state.realtimeChannel = null;
      }
      await client.auth.signOut();
    } catch (_) {}
    state.experiences = [];
    state.selectedExperienceId = null;
    state.hostHasLetter = false;
    state.hostSphereLabel = null;
    if (window.BelenParticipantApp) {
      window.BelenParticipantApp.reset();
    }
    setActiveTab('control');
    showView('admin-login');
  }

  async function handleCreateExperience(event) {
    event.preventDefault();
    els['create-error'].textContent = '';

    const count = parseInt(els['create-count'].value, 10);
    const title = els['create-title'].value.trim() || 'Un lugar para ti en Belén';

    if (Number.isNaN(count) || count < 1 || count > 30) {
      els['create-error'].textContent = 'Elige un número de participantes entre 1 y 30.';
      return;
    }

    els['btn-create-exp'].disabled = true;
    els['btn-create-exp'].textContent = 'Creando experiencia...';

    try {
      const client = window.BelenSupabase.getClient();
      const { data, error } = await client.rpc('admin_create_experience', {
        p_sphere_count: count,
        p_title: title
      });
      if (error) throw error;

      state.selectedExperienceId = data.id;
      await loadDashboard();
      showToast(`Experiencia creada con ${count} esferas en estado de espera.`);
    } catch (err) {
      els['create-error'].textContent = window.BelenSupabase.translateError(err);
    } finally {
      els['btn-create-exp'].disabled = false;
      els['btn-create-exp'].textContent = 'Crear nueva experiencia';
    }
  }

  async function handleStatusAction(action, successMsg) {
    const exp = getSelectedExperience();
    if (!exp) return;

    try {
      const client = window.BelenSupabase.getClient();
      const { error } = await client.rpc('admin_set_experience_status', {
        p_experience_id: exp.id,
        p_action: action
      });
      if (error) throw error;
      await loadDashboard();
      showToast(successMsg);
    } catch (err) {
      showToast(window.BelenSupabase.translateError(err));
    }
  }

  async function handleAddSpheres(event) {
    event.preventDefault();
    const exp = getSelectedExperience();
    if (!exp) return;

    const addCount = parseInt(els['add-spheres-count'].value, 10);
    if (Number.isNaN(addCount) || addCount < 1) {
      showToast('Indica al menos 1 esfera para agregar.');
      return;
    }

    els['btn-add-spheres'].disabled = true;
    try {
      const client = window.BelenSupabase.getClient();
      const { error } = await client.rpc('admin_add_spheres', {
        p_experience_id: exp.id,
        p_count_to_add: addCount
      });
      if (error) throw error;

      await loadDashboard();
      showToast(`Se agregaron ${addCount} esfera(s) nueva(s) sin modificar asignaciones previas.`);
    } catch (err) {
      showToast(window.BelenSupabase.translateError(err));
    } finally {
      els['btn-add-spheres'].disabled = false;
    }
  }

  async function handleConfirmReset() {
    const exp = getSelectedExperience();
    if (!exp) return;

    els['btn-confirm-reset'].disabled = true;
    els['btn-confirm-reset'].textContent = 'Reiniciando...';
    try {
      const client = window.BelenSupabase.getClient();
      const { error } = await client.rpc('admin_reset_experience', {
        p_experience_id: exp.id
      });
      if (error) throw error;

      els['modal-reset-confirm'].hidden = true;
      await loadDashboard();
      showToast('Experiencia reiniciada en estado de espera conservando las asignaciones originales.');
    } catch (err) {
      showToast(window.BelenSupabase.translateError(err));
    } finally {
      els['btn-confirm-reset'].disabled = false;
      els['btn-confirm-reset'].textContent = 'Sí, reiniciar experiencia';
    }
  }

  async function handleCopyLink() {
    const val = els['share-url-input'].value;
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      showToast('Enlace copiado. Ya puedes pegarlo en WhatsApp.');
    } catch (_) {
      els['share-url-input'].select();
      document.execCommand('copy');
      showToast('Enlace copiado.');
    }
  }

  function bindEvents() {
    els['login-form'].addEventListener('submit', handleLoginSubmit);
    els['btn-logout'].addEventListener('click', handleLogout);
    els['btn-logout-unauth'].addEventListener('click', handleLogout);
    els['tab-admin-control'].addEventListener('click', () => setActiveTab('control'));
    els['tab-my-participation'].addEventListener('click', () => setActiveTab('participation'));
    els['btn-go-participation'].addEventListener('click', () => setActiveTab('participation'));
    els['btn-back-to-control'].addEventListener('click', () => setActiveTab('control'));
    els['btn-empty-go-control'].addEventListener('click', () => setActiveTab('control'));
    els['create-form'].addEventListener('submit', handleCreateExperience);
    els['btn-copy-link'].addEventListener('click', handleCopyLink);

    els['btn-start-exp'].addEventListener('click', () =>
      handleStatusAction('start', 'Experiencia iniciada. Las participantes ya pueden elegir su esfera.')
    );
    els['btn-pause-exp'].addEventListener('click', () =>
      handleStatusAction('pause', 'Experiencia en pausa. Las cartas recibidas siguen disponibles.')
    );
    els['btn-resume-exp'].addEventListener('click', () =>
      handleStatusAction('resume', 'Experiencia reanudada.')
    );

    els['add-spheres-form'].addEventListener('submit', handleAddSpheres);

    els['btn-reset-exp'].addEventListener('click', () => {
      els['modal-reset-confirm'].hidden = false;
    });
    els['btn-cancel-reset'].addEventListener('click', () => {
      els['modal-reset-confirm'].hidden = true;
    });
    els['btn-confirm-reset'].addEventListener('click', handleConfirmReset);
    els['modal-reset-confirm'].addEventListener('click', (e) => {
      if (e.target === els['modal-reset-confirm']) {
        els['modal-reset-confirm'].hidden = true;
      }
    });
  }

  async function init() {
    cacheElements();
    bindEvents();

    if (!window.BelenSupabase.isConfigured()) {
      showView('admin-setup');
      return;
    }

    await checkAdminSession();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
