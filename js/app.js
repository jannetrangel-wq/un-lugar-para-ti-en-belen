/**
 * Experiencia de las participantes — «Un lugar para ti en Belén»
 * Juntos Recordamos · 4 de diciembre de 2026
 */
(function () {
  'use strict';

  const state = {
    embedded: false,
    initialized: false,
    onStateChange: null,
    slug: null,
    userId: null,
    experience: null,
    spheres: [],
    participantName: '',
    myLetter: null,
    pendingSphere: null,
    viewMode: 'tree', // 'tree' | 'list'
    realtimeChannel: null,
    claiming: false,
    isRevealing: false,
    pendingRenderAfterReveal: false,
    ceremonyTimers: [],
    lastResetVersion: null,
    hasShownCollectiveHighlight: false
  };

  const els = {};
  let toastTimer = null;

  function cacheElements() {
    const ids = [
      'screen-loading',
      'screen-setup',
      'screen-missing-slug',
      'screen-welcome',
      'screen-tree',
      'loading-text',
      'setup-detail',
      'slug-form',
      'slug-input',
      'slug-error',
      'welcome-title',
      'name-form',
      'name-input',
      'name-error',
      'name-submit-btn',
      'tree-title',
      'greeting-line',
      'status-banner',
      'status-banner-title',
      'status-banner-text',
      'progress-text',
      'btn-view-tree',
      'btn-view-list',
      'tree-stage-wrapper',
      'tree-stage',
      'tree-twinkles',
      'spheres-layer',
      'ambient-motes',
      'spheres-list-wrapper',
      'spheres-list-grid',
      'my-letter-dock',
      'btn-open-my-letter',
      'collective-card',
      'modal-confirm',
      'confirm-sphere-name',
      'btn-confirm-claim',
      'btn-cancel-claim',
      'ceremony-overlay',
      'ceremony-particles',
      'ceremony-actor',
      'ceremony-actor-label',
      'modal-letter',
      'letter-paper',
      'letter-sphere-tag',
      'letter-special-emblem',
      'letter-salutation',
      'letter-title',
      'letter-body',
      'letter-purpose-text',
      'letter-provisional-note',
      'btn-save-letter',
      'btn-close-letter',
      'toast'
    ];
    ids.forEach((id) => {
      els[id] = document.getElementById(id);
    });
  }

  function showScreen(screenId) {
    ['screen-loading', 'screen-setup', 'screen-missing-slug', 'screen-welcome', 'screen-tree'].forEach(
      (id) => {
        if (els[id]) {
          els[id].hidden = id !== screenId;
        }
      }
    );
  }

  function showToast(message, durationMs = 4200) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, durationMs);
  }

  function buildTreeTwinkles() {
    const container = els['tree-twinkles'];
    if (!container || container.childElementCount > 0) return;
    const glints = (window.BelenTreeLayout && window.BelenTreeLayout.TREE_LIGHT_GLINTS) || [];
    glints.forEach((g) => {
      const span = document.createElement('span');
      span.className = `tree-glint tree-glint--${g.size || 'sm'}`;
      span.style.left = `${g.x}%`;
      span.style.top = `${g.y}%`;
      span.style.setProperty('--dur', `${g.dur}s`);
      span.style.setProperty('--delay', `${g.delay}s`);
      container.appendChild(span);
    });
  }

  function buildAmbientMotes() {
    if (!els['ambient-motes'] || els['ambient-motes'].childElementCount > 0) return;
    const positions = [
      { left: 22, top: 28, dur: 6.5, delay: 0.2 },
      { left: 76, top: 24, dur: 7.4, delay: 1.1 },
      { left: 48, top: 18, dur: 6.8, delay: 0.7 },
      { left: 31, top: 48, dur: 8.1, delay: 2.0 },
      { left: 68, top: 44, dur: 7.1, delay: 1.4 },
      { left: 19, top: 65, dur: 7.8, delay: 0.5 },
      { left: 82, top: 62, dur: 6.9, delay: 2.4 },
      { left: 44, top: 72, dur: 8.4, delay: 1.8 },
      { left: 58, top: 34, dur: 7.6, delay: 0.9 },
      { left: 37, top: 82, dur: 6.7, delay: 1.5 },
      { left: 63, top: 81, dur: 7.3, delay: 0.3 }
    ];
    positions.forEach((p) => {
      const span = document.createElement('span');
      span.className = 'mote';
      span.style.left = `${p.left}%`;
      span.style.top = `${p.top}%`;
      span.style.setProperty('--dur', `${p.dur}s`);
      span.style.setProperty('--delay', `${p.delay}s`);
      els['ambient-motes'].appendChild(span);
    });
  }

  function notifyEmbeddedHost() {
    if (typeof state.onStateChange === 'function') {
      try {
        state.onStateChange({
          slug: state.slug,
          experience: state.experience,
          participantName: state.participantName,
          hasMyLetter: Boolean(state.myLetter),
          mySphereLabel: state.myLetter ? state.myLetter.sphere_label : null
        });
      } catch (_) {}
    }
  }

  async function refreshState({ silent = false } = {}) {
    if (!state.slug) return;
    const requestedSlug = state.slug;
    const client = window.BelenSupabase.getClient();
    const { data, error } = await client.rpc('get_experience_state', {
      p_slug: requestedSlug
    });

    // Ignorar respuestas obsoletas si la anfitriona cambió de experiencia mientras cargaba
    if (requestedSlug !== state.slug) return;

    if (error) {
      if (!silent) showToast(window.BelenSupabase.translateError(error));
      return;
    }

    if (!data || !data.experience) {
      if (els['slug-error']) {
        els['slug-error'].textContent =
          'No encontramos una experiencia con ese enlace. Pide a la coordinadora el enlace de WhatsApp.';
      }
      if (!state.embedded) {
        showScreen('screen-missing-slug');
      }
      return;
    }

    const prevReset = state.lastResetVersion;
    const exp = data.experience;
    state.experience = exp;
    state.spheres = Array.isArray(data.spheres) ? data.spheres : [];
    state.myLetter = data.my_letter || null;
    state.lastResetVersion = exp.reset_version;

    // Detectar reinicio remoto realizado por la administradora
    if (prevReset !== null && exp.reset_version !== prevReset) {
      cancelCeremony();
      closeConfirmModal({ force: true });
      closeLetterModal();
      state.participantName = '';
      state.myLetter = null;
      state.hasShownCollectiveHighlight = false;
      if (els['name-input']) els['name-input'].value = '';
      const panelEl = document.getElementById('panel-my-participation');
      if (!state.embedded || (panelEl && !panelEl.hidden)) {
        showToast('La experiencia fue reiniciada. Por favor escribe tu nombre nuevamente.');
      }
      renderWelcome();
      showScreen('screen-welcome');
      notifyEmbeddedHost();
      return;
    }

    if (data.participant && data.participant.display_name) {
      state.participantName = data.participant.display_name;
    } else if (state.myLetter && state.myLetter.participant_name) {
      state.participantName = state.myLetter.participant_name;
    }

    notifyEmbeddedHost();

    // Durante la ceremonia de revelación, conservar los datos frescos sin interrumpir la secuencia
    if (state.isRevealing) {
      state.pendingRenderAfterReveal = true;
      return;
    }

    // Si ya tiene nombre registrado o carta reclamada, ir directo al árbol (recuperación tras recarga)
    if (state.participantName) {
      renderTreeScreen();
      showScreen('screen-tree');
    } else {
      renderWelcome();
      showScreen('screen-welcome');
    }
  }

  function subscribeRealtime(experienceId) {
    const client = window.BelenSupabase.getClient();
    if (state.realtimeChannel) {
      client.removeChannel(state.realtimeChannel);
      state.realtimeChannel = null;
    }

    let refreshDebounce = null;
    const scheduleRefresh = () => {
      clearTimeout(refreshDebounce);
      refreshDebounce = setTimeout(() => {
        refreshState({ silent: true });
      }, 140);
    };

    state.realtimeChannel = client
      .channel(`belen-exp-${experienceId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'experiences',
          filter: `id=eq.${experienceId}`
        },
        scheduleRefresh
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'spheres',
          filter: `experience_id=eq.${experienceId}`
        },
        scheduleRefresh
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setTimeout(() => refreshState({ silent: true }), 2000);
        }
      });
  }

  function renderWelcome() {
    if (state.experience && state.experience.title) {
      els['welcome-title'].textContent = state.experience.title;
    }
  }

  function renderTreeScreen() {
    const exp = state.experience;
    if (!exp) return;

    const total = state.spheres.length;
    const claimedCount = state.spheres.filter((s) => s.claimed).length;
    const allLit = total > 0 && claimedCount === total;
    const hasMyLetter = Boolean(state.myLetter);

    els['tree-title'].textContent = exp.title || 'Un lugar para ti en Belén';
    els['greeting-line'].textContent = `Bienvenida, ${state.participantName}`;
    els['progress-text'].textContent = `${claimedCount} de ${total} esferas iluminadas`;

    // Banner de estado
    const banner = els['status-banner'];
    banner.className = 'status-banner';

    if (exp.status === 'waiting') {
      banner.classList.add('status-banner--waiting');
      els['status-banner-title'].textContent =
        'En unos momentos comenzaremos juntas esta experiencia';
      els['status-banner-text'].textContent =
        'Cuando la coordinadora dé inicio, las esferas del árbol se habilitarán automáticamente en tu pantalla.';
    } else if (exp.status === 'paused') {
      banner.classList.add('status-banner--paused');
      els['status-banner-title'].textContent = 'Pausa en el encuentro';
      els['status-banner-text'].textContent = hasMyLetter
        ? 'Las nuevas selecciones están pausadas un momento, pero puedes seguir leyendo tu carta.'
        : 'En unos instantes reanudaremos la selección de esferas.';
    } else if (exp.status === 'completed' || allLit) {
      banner.classList.add('status-banner--completed');
      els['status-banner-title'].textContent = 'Todo el árbol está encendido';
      els['status-banner-text'].textContent =
        'Cada esfera brilla con un nombre y una bendición compartida.';
    } else if (hasMyLetter) {
      els['status-banner-title'].textContent = 'Tu esfera ya ilumina este árbol';
      els['status-banner-text'].textContent =
        'Acompaña con la mirada cómo se encienden las demás luces. Puedes abrir tu carta cuando quieras.';
    } else {
      els['status-banner-title'].textContent = 'Elige tu esfera en el árbol';
      els['status-banner-text'].textContent =
        'Toca cualquier esfera disponible para encenderla y recibir tu carta personal.';
    }

    // Densidad del árbol, calidez progresiva, destellos y máximo esplendor colectivo
    const stage = els['tree-stage'];
    const litRatio = total > 0 ? claimedCount / total : 0;
    stage.style.setProperty('--lit-ratio', litRatio.toFixed(3));
    stage.classList.toggle('is-dense', total > 12 && total <= 20);
    stage.classList.toggle('is-very-dense', total > 20);
    stage.classList.toggle('is-all-lit', allLit || exp.status === 'completed');

    buildTreeTwinkles();
    if (allLit || exp.status === 'completed') {
      buildAmbientMotes();
    }

    // Mostrar u ocultar cierre colectivo
    els['collective-card'].hidden = !(allLit || exp.status === 'completed');

    // Botón permanente para reabrir su propia carta
    els['my-letter-dock'].hidden = !hasMyLetter;
    if (hasMyLetter) {
      els['btn-open-my-letter'].textContent = `Abrir mi carta («${state.myLetter.sphere_label}»)`;
    }

    // Alternar vista árbol / lista
    els['tree-stage-wrapper'].hidden = state.viewMode !== 'tree';
    els['spheres-list-wrapper'].hidden = state.viewMode !== 'list';
    els['btn-view-tree'].classList.toggle('is-active', state.viewMode === 'tree');
    els['btn-view-list'].classList.toggle('is-active', state.viewMode === 'list');

    renderSpheresOnTree(exp.status, hasMyLetter);
    renderSpheresList(exp.status, hasMyLetter);
  }

  function renderSpheresOnTree(expStatus, hasMyLetter) {
    const container = els['spheres-layer'];
    container.textContent = '';

    const coords = window.BelenTreeLayout.computePositions(state.spheres.length);
    const canSelectNew = expStatus === 'active' && !hasMyLetter;

    state.spheres.forEach((sphere, idx) => {
      const pos = coords[idx] || { x: 50, y: 50 };
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sphere-node';
      btn.dataset.sphereId = sphere.id;
      btn.style.left = `${pos.x}%`;
      btn.style.top = `${pos.y}%`;

      if (sphere.is_mine) {
        btn.classList.add('sphere-node--lit', 'sphere-node--mine');
        btn.setAttribute('aria-label', `${sphere.label}, tu esfera elegida. Toca para abrir tu carta.`);
        btn.addEventListener('click', () => openMyLetter());
      } else if (sphere.claimed) {
        btn.classList.add('sphere-node--lit');
        btn.disabled = true;
        btn.setAttribute('aria-label', `${sphere.label}, iluminada por ${sphere.claimed_by_name}.`);
      } else {
        btn.classList.add('sphere-node--off');
        if (canSelectNew) {
          btn.classList.add('sphere-node--available');
          btn.setAttribute('aria-label', `${sphere.label}, disponible. Toca para elegir.`);
          btn.addEventListener('click', () => openConfirmModal(sphere));
        } else {
          btn.disabled = !hasMyLetter;
          btn.setAttribute('aria-label', `${sphere.label}, no disponible en este momento.`);
          if (hasMyLetter) {
            btn.addEventListener('click', () => {
              showToast('Ya elegiste tu esfera. Toca tu esfera iluminada o «Abrir mi carta».');
            });
          }
        }
      }

      const orbWrap = document.createElement('span');
      orbWrap.className = 'sphere-orb-wrap';

      const cap = document.createElement('span');
      cap.className = 'sphere-cap';

      const orb = document.createElement('span');
      orb.className = 'sphere-orb';

      orbWrap.appendChild(cap);
      orbWrap.appendChild(orb);

      const caption = document.createElement('span');
      caption.className = 'sphere-caption';

      const labelSpan = document.createElement('span');
      labelSpan.className = 'sphere-label-text';
      labelSpan.textContent = sphere.label;
      caption.appendChild(labelSpan);

      if (sphere.claimed && sphere.claimed_by_name) {
        const ownerSpan = document.createElement('span');
        ownerSpan.className = 'sphere-owner-text';
        ownerSpan.textContent = sphere.is_mine
          ? `✦ ${sphere.claimed_by_name}`
          : sphere.claimed_by_name;
        caption.appendChild(ownerSpan);
      }

      btn.appendChild(orbWrap);
      btn.appendChild(caption);
      container.appendChild(btn);
    });
  }

  function renderSpheresList(expStatus, hasMyLetter) {
    const grid = els['spheres-list-grid'];
    grid.textContent = '';

    const canSelectNew = expStatus === 'active' && !hasMyLetter;

    state.spheres.forEach((sphere) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'sphere-list-card';
      card.dataset.listSphereId = sphere.id;

      if (sphere.is_mine) {
        card.classList.add('sphere-list-card--mine');
        card.addEventListener('click', () => openMyLetter());
      } else if (sphere.claimed) {
        card.classList.add('sphere-list-card--lit');
        card.disabled = true;
      } else if (canSelectNew) {
        card.addEventListener('click', () => openConfirmModal(sphere));
      } else {
        card.disabled = true;
      }

      const dot = document.createElement('span');
      dot.className = 'list-orb-dot';

      const info = document.createElement('span');
      info.className = 'list-card-info';

      const title = document.createElement('span');
      title.className = 'list-card-title';
      title.textContent = sphere.label;

      const sub = document.createElement('span');
      sub.className = 'list-card-sub';
      if (sphere.is_mine) {
        sub.textContent = `Tu esfera · ${sphere.claimed_by_name} (toca para abrir tu carta)`;
      } else if (sphere.claimed) {
        sub.textContent = `Iluminada por ${sphere.claimed_by_name}`;
      } else if (canSelectNew) {
        sub.textContent = 'Disponible · Toca para elegir';
      } else if (expStatus === 'waiting') {
        sub.textContent = 'En espera de inicio';
      } else if (expStatus === 'paused') {
        sub.textContent = 'En pausa';
      } else {
        sub.textContent = 'Disponible para otras compañeras';
      }

      info.appendChild(title);
      info.appendChild(sub);
      card.appendChild(dot);
      card.appendChild(info);
      grid.appendChild(card);
    });
  }

  function openConfirmModal(sphere) {
    if (
      state.claiming ||
      state.isRevealing ||
      !state.experience ||
      state.experience.status !== 'active' ||
      state.myLetter
    ) {
      return;
    }
    state.pendingSphere = sphere;
    els['confirm-sphere-name'].textContent = `«${sphere.label}»`;
    els['btn-confirm-claim'].disabled = false;
    els['btn-confirm-claim'].textContent = 'Sí, elegir esta esfera';
    els['modal-confirm'].hidden = false;
  }

  function closeConfirmModal({ force = false } = {}) {
    if (state.claiming && !force) return;
    state.pendingSphere = null;
    els['modal-confirm'].hidden = true;
  }

  function captureSphereOrigin(sphereId) {
    const fallback = {
      x: window.innerWidth / 2,
      y: window.innerHeight * 0.46,
      size: 48
    };

    const treeEl = document.querySelector(`[data-sphere-id="${sphereId}"] .sphere-orb-wrap`);
    if (treeEl && !els['tree-stage-wrapper'].hidden) {
      const rect = treeEl.getBoundingClientRect();
      if (rect.width > 0 && rect.top >= -40 && rect.bottom <= window.innerHeight + 40) {
        return {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          size: Math.max(38, Math.min(54, Math.round(rect.width)))
        };
      }
    }

    const listEl = document.querySelector(`[data-list-sphere-id="${sphereId}"] .list-orb-dot`);
    if (listEl && !els['spheres-list-wrapper'].hidden) {
      const rect = listEl.getBoundingClientRect();
      if (rect.width > 0 && rect.top >= -40 && rect.bottom <= window.innerHeight + 40) {
        return {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          size: 42
        };
      }
    }

    return fallback;
  }

  function buildCeremonyParticles(isSpecial) {
    const container = els['ceremony-particles'];
    container.textContent = '';

    const count = isSpecial ? 20 : 14;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (i % 2 === 0 ? 0.14 : -0.1);
      const r1 = (isSpecial ? 78 : 66) + (i % 4) * 22;
      const r2 = r1 + (isSpecial ? 62 : 46);
      const tx = Math.round(Math.cos(angle) * r1);
      const ty = Math.round(Math.sin(angle) * r1);
      const tx2 = Math.round(Math.cos(angle) * r2);
      const ty2 = Math.round(Math.sin(angle) * r2 - 14);

      const mote = document.createElement('span');
      mote.className = 'ceremony-mote';
      mote.style.setProperty('--tx', `${tx}px`);
      mote.style.setProperty('--ty', `${ty}px`);
      mote.style.setProperty('--tx2', `${tx2}px`);
      mote.style.setProperty('--ty2', `${ty2}px`);
      mote.style.setProperty('--size', `${2.6 + (i % 3) * 1.1}px`);
      mote.style.setProperty('--dur', `${1550 + (i % 4) * 180}ms`);
      mote.style.setProperty('--delay', `${(i % 5) * 90}ms`);
      mote.style.setProperty('--alpha', isSpecial ? '0.9' : '0.78');
      container.appendChild(mote);
    }
  }

  function scheduleCeremonyStep(fn, delayMs) {
    const id = setTimeout(fn, delayMs);
    state.ceremonyTimers.push(id);
  }

  function cancelCeremony() {
    state.ceremonyTimers.forEach((id) => clearTimeout(id));
    state.ceremonyTimers = [];
    state.isRevealing = false;
    state.pendingRenderAfterReveal = false;

    const overlay = els['ceremony-overlay'];
    if (overlay) {
      overlay.hidden = true;
      overlay.className = 'ceremony-overlay';
    }
    if (els['modal-letter']) {
      els['modal-letter'].classList.remove('is-ceremony-entering');
    }
  }

  function playCeremonialReveal(letterData, origin) {
    const isSpecial = Boolean(letterData && letterData.letter && letterData.letter.is_special);
    const prefersReducedMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    state.isRevealing = true;
    document.body.classList.add('modal-open');

    const overlay = els['ceremony-overlay'];
    const actor = els['ceremony-actor'];
    overlay.className = isSpecial ? 'ceremony-overlay ceremony-overlay--special' : 'ceremony-overlay';
    els['ceremony-actor-label'].textContent = letterData.sphere_label || '';

    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight * 0.46;

    if (prefersReducedMotion) {
      actor.style.setProperty('--start-x', `${centerX}px`);
      actor.style.setProperty('--start-y', `${centerY}px`);
      actor.style.setProperty('--dx', '0px');
      actor.style.setProperty('--dy', '0px');
      actor.style.setProperty('--orb-size', '56px');
      els['ceremony-particles'].textContent = '';

      overlay.hidden = false;
      overlay.classList.add('phase-focus', 'phase-ignite');

      scheduleCeremonyStep(() => {
        renderTreeScreen();
        openLetterModal(letterData, { ceremonial: false });
        overlay.hidden = true;
        overlay.className = 'ceremony-overlay';
        state.isRevealing = false;
        if (state.pendingRenderAfterReveal) {
          state.pendingRenderAfterReveal = false;
          renderTreeScreen();
        }
      }, 680);
      return;
    }

    const dx = centerX - origin.x;
    const dy = centerY - origin.y;
    actor.style.setProperty('--start-x', `${origin.x}px`);
    actor.style.setProperty('--start-y', `${origin.y}px`);
    actor.style.setProperty('--dx', `${dx}px`);
    actor.style.setProperty('--dy', `${dy}px`);
    actor.style.setProperty('--orb-size', `${origin.size}px`);

    buildCeremonyParticles(isSpecial);
    overlay.hidden = false;

    // Forzar layout inicial antes de iniciar Etapa 1
    void overlay.offsetWidth;

    // Etapa 1 (0s -> 0.5s): Elección y atenuación suave del entorno
    requestAnimationFrame(() => {
      overlay.classList.add('phase-focus');
    });

    // Etapa 2 (0.5s -> 1.5s): Iluminación progresiva desde el interior de la esfera
    scheduleCeremonyStep(() => {
      overlay.classList.add('phase-ignite');
    }, 500);

    // Etapa 3 (1.5s -> 3.0s / 3.2s especial): Acercamiento sereno al centro + partículas doradas
    scheduleCeremonyStep(() => {
      overlay.classList.add('phase-approach');
    }, 1500);

    const revealAt = isSpecial ? 3200 : 3000;
    const crossfadeAt = isSpecial ? 3600 : 3350;
    const finishAt = isSpecial ? 4420 : 4150;

    // Etapa 4 (3.0s -> 4.0s): La esfera se disuelve en luz cálida que da paso a la carta
    scheduleCeremonyStep(() => {
      overlay.classList.add('phase-reveal');
    }, revealAt);

    scheduleCeremonyStep(() => {
      renderTreeScreen();
      openLetterModal(letterData, { ceremonial: true });
      overlay.classList.add('phase-fadeout');
    }, crossfadeAt);

    scheduleCeremonyStep(() => {
      overlay.hidden = true;
      overlay.className = 'ceremony-overlay';
      els['modal-letter'].classList.remove('is-ceremony-entering');
      state.ceremonyTimers = [];
      state.isRevealing = false;
      if (state.pendingRenderAfterReveal) {
        state.pendingRenderAfterReveal = false;
        renderTreeScreen();
      }
    }, finishAt);
  }

  async function confirmClaimSphere() {
    if (state.claiming || state.isRevealing || !state.pendingSphere || !state.experience) return;
    state.claiming = true;
    const sphereToClaim = state.pendingSphere;

    els['btn-confirm-claim'].disabled = true;
    els['btn-confirm-claim'].textContent = 'Confirmando tu esfera...';

    try {
      const client = window.BelenSupabase.getClient();
      const { data, error } = await client.rpc('claim_sphere', {
        p_experience_id: state.experience.id,
        p_sphere_id: sphereToClaim.id,
        p_display_name: state.participantName
      });

      if (error) {
        closeConfirmModal({ force: true });
        const msg = String(error.message || '');
        if (msg.includes('ALREADY_CLAIMED')) {
          await refreshState({ silent: true });
          if (state.myLetter) {
            showToast('Ya habías elegido tu esfera. Aquí está tu carta.');
            openLetterModal(state.myLetter, { ceremonial: false });
          }
        } else {
          showToast(window.BelenSupabase.translateError(error));
          await refreshState({ silent: true });
        }
        return;
      }

      // Confirmación exitosa del servidor: iniciar la ceremonia de 4 segundos
      state.myLetter = data;
      const origin = captureSphereOrigin(sphereToClaim.id);
      closeConfirmModal({ force: true });

      playCeremonialReveal(data, origin);
      // Sincronizar el árbol en segundo plano sin interrumpir la secuencia
      refreshState({ silent: true });
    } catch (err) {
      closeConfirmModal({ force: true });
      showToast(window.BelenSupabase.translateError(err));
    } finally {
      state.claiming = false;
    }
  }

  async function openMyLetter() {
    if (state.isRevealing) return;
    if (state.myLetter) {
      openLetterModal(state.myLetter, { ceremonial: false });
      return;
    }
    if (!state.experience) return;
    try {
      const client = window.BelenSupabase.getClient();
      const { data, error } = await client.rpc('get_my_letter', {
        p_experience_id: state.experience.id
      });
      if (error) throw error;
      if (data) {
        state.myLetter = data;
        openLetterModal(data, { ceremonial: false });
      }
    } catch (err) {
      showToast(window.BelenSupabase.translateError(err));
    }
  }

  function openLetterModal(letterData, { ceremonial = false } = {}) {
    if (!letterData || !letterData.letter) return;

    const isSpecial = Boolean(letterData.letter.is_special);
    els['letter-paper'].classList.toggle('letter-paper--special', isSpecial);
    els['letter-special-emblem'].hidden = !isSpecial;
    els['letter-sphere-tag'].textContent = `Esfera · ${letterData.sphere_label}`;
    els['letter-salutation'].textContent = `Querida ${letterData.participant_name}:`;
    els['letter-title'].textContent = letterData.letter.title;

    // Renderizar párrafos del cuerpo de manera segura
    els['letter-body'].textContent = '';
    const paragraphs = String(letterData.letter.body || '')
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    paragraphs.forEach((text) => {
      const p = document.createElement('p');
      p.textContent = text;
      els['letter-body'].appendChild(p);
    });

    // Renderizar párrafos de «Mi regalo para ti en 2027» preservando todos los saltos de párrafo
    els['letter-purpose-text'].textContent = '';
    const purposeParagraphs = String(letterData.letter.purpose_2027 || '')
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    purposeParagraphs.forEach((text) => {
      const p = document.createElement('p');
      p.textContent = text;
      els['letter-purpose-text'].appendChild(p);
    });

    els['letter-provisional-note'].hidden = !letterData.letter.is_provisional;

    els['modal-letter'].classList.toggle('is-ceremony-entering', ceremonial);
    document.body.classList.add('modal-open');
    els['modal-letter'].hidden = false;
    els['modal-letter'].scrollTop = 0;
  }

  function closeLetterModal() {
    if (state.isRevealing) return;
    els['modal-letter'].hidden = true;
    els['modal-letter'].classList.remove('is-ceremony-entering');
    document.body.classList.remove('modal-open');
  }

  async function handleSaveLetterImage() {
    if (!state.myLetter) return;
    const btn = els['btn-save-letter'];
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Preparando imagen...';
    try {
      const outcome = await window.BelenLetterImage.saveLetterAsImage(state.myLetter);
      if (outcome === 'downloaded') {
        showToast('Tu carta se guardó como imagen.');
      } else if (outcome === 'shared') {
        showToast('Tu carta está lista para guardarse o compartirse.');
      }
    } catch (err) {
      showToast('No se pudo guardar la imagen en este navegador. Puedes tomar una captura de pantalla.');
    } finally {
      btn.disabled = false;
      btn.textContent = originalText;
    }
  }

  async function handleNameSubmit(event) {
    event.preventDefault();
    const rawName = els['name-input'].value.trim().replace(/\s+/g, ' ');
    els['name-error'].textContent = '';

    if (rawName.length < 1 || rawName.length > 60) {
      els['name-error'].textContent = 'Por favor escribe tu nombre para continuar.';
      els['name-input'].focus();
      return;
    }

    els['name-submit-btn'].disabled = true;
    els['name-submit-btn'].textContent = 'Entrando al árbol...';

    try {
      const client = window.BelenSupabase.getClient();
      const { data, error } = await client.rpc('register_participant', {
        p_experience_id: state.experience.id,
        p_display_name: rawName
      });
      if (error) throw error;

      state.participantName = (data && data.display_name) || rawName;
      renderTreeScreen();
      showScreen('screen-tree');
      notifyEmbeddedHost();
    } catch (err) {
      els['name-error'].textContent = window.BelenSupabase.translateError(err);
    } finally {
      els['name-submit-btn'].disabled = false;
      els['name-submit-btn'].textContent = 'Entrar al árbol de Belén';
    }
  }

  async function handleSlugFormSubmit(event) {
    event.preventDefault();
    const raw = els['slug-input'].value.trim();
    els['slug-error'].textContent = '';
    if (!raw) {
      els['slug-error'].textContent = 'Escribe el código compartido por la coordinadora.';
      return;
    }

    // Permitir pegar el enlace completo o solo el código
    let slug = raw;
    try {
      const parsed = new URL(raw);
      const param = parsed.searchParams.get('e');
      if (param) slug = param.trim();
    } catch (_) {
      // Es un código directo
    }

    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('e', slug);
    window.history.replaceState({}, '', nextUrl.toString());
    state.slug = slug;
    await loadExperienceFlow();
  }

  async function loadExperienceFlow() {
    showScreen('screen-loading');
    if (els['loading-text']) {
      els['loading-text'].textContent = 'Preparando el árbol de Belén...';
    }

    try {
      const user = await window.BelenSupabase.ensureParticipantSession();
      state.userId = user.id;

      await refreshState();
      if (state.experience) {
        subscribeRealtime(state.experience.id);
      }
    } catch (err) {
      if (state.embedded) {
        showToast(window.BelenSupabase.translateError(err));
        return;
      }
      if (els['setup-detail']) {
        els['setup-detail'].textContent = window.BelenSupabase.translateError(err);
      }
      showScreen('screen-setup');
    }
  }

  function bindEvents() {
    if (els['name-form']) els['name-form'].addEventListener('submit', handleNameSubmit);
    if (els['slug-form']) els['slug-form'].addEventListener('submit', handleSlugFormSubmit);

    if (els['btn-view-tree']) {
      els['btn-view-tree'].addEventListener('click', () => {
        state.viewMode = 'tree';
        renderTreeScreen();
      });
    }
    if (els['btn-view-list']) {
      els['btn-view-list'].addEventListener('click', () => {
        state.viewMode = 'list';
        renderTreeScreen();
      });
    }

    if (els['btn-confirm-claim']) els['btn-confirm-claim'].addEventListener('click', confirmClaimSphere);
    if (els['btn-cancel-claim']) els['btn-cancel-claim'].addEventListener('click', () => closeConfirmModal());
    if (els['modal-confirm']) {
      els['modal-confirm'].addEventListener('click', (e) => {
        if (e.target === els['modal-confirm']) closeConfirmModal();
      });
    }

    if (els['btn-open-my-letter']) els['btn-open-my-letter'].addEventListener('click', openMyLetter);
    if (els['btn-close-letter']) els['btn-close-letter'].addEventListener('click', closeLetterModal);
    if (els['btn-save-letter']) els['btn-save-letter'].addEventListener('click', handleSaveLetterImage);
    if (els['modal-letter']) {
      els['modal-letter'].addEventListener('click', (e) => {
        if (e.target === els['modal-letter']) closeLetterModal();
      });
    }

    // Recuperar sincronización ante desconexiones temporales o bloqueo de celular
    window.addEventListener('online', () => {
      if (state.slug && state.experience) {
        refreshState({ silent: true });
        subscribeRealtime(state.experience.id);
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.slug && state.experience) {
        refreshState({ silent: true });
      }
    });
  }

  function resetEmbeddedState() {
    cancelCeremony();
    closeConfirmModal({ force: true });
    closeLetterModal();

    if (state.realtimeChannel) {
      try {
        window.BelenSupabase.getClient().removeChannel(state.realtimeChannel);
      } catch (_) {}
      state.realtimeChannel = null;
    }

    state.slug = null;
    state.experience = null;
    state.spheres = [];
    state.participantName = '';
    state.myLetter = null;
    state.lastResetVersion = null;
    state.hasShownCollectiveHighlight = false;
    if (els['name-input']) els['name-input'].value = '';
    if (els['name-error']) els['name-error'].textContent = '';

    ['screen-loading', 'screen-welcome', 'screen-tree'].forEach((id) => {
      if (els[id]) els[id].hidden = true;
    });
    notifyEmbeddedHost();
  }

  function mountEmbedded({ onStateChange = null } = {}) {
    state.embedded = true;
    state.onStateChange = onStateChange;
    if (!state.initialized) {
      cacheElements();
      bindEvents();
      state.initialized = true;
    }
  }

  async function loadEmbeddedSlug(slug) {
    if (!state.initialized) {
      mountEmbedded();
    }
    const cleanSlug = String(slug || '').trim();
    if (!cleanSlug) {
      resetEmbeddedState();
      return;
    }

    // Si ya estamos en esta misma experiencia, refrescar estado sin reiniciar ni cortar la ceremonia
    if (cleanSlug === state.slug) {
      if (state.experience) {
        await refreshState({ silent: true });
      }
      return;
    }

    // Al cambiar a otra experiencia independiente, limpiar estado local antes de cargar
    resetEmbeddedState();
    state.slug = cleanSlug;
    await loadExperienceFlow();
  }

  async function init() {
    if (document.body && document.body.dataset.participantMode === 'embedded') {
      return;
    }

    cacheElements();
    bindEvents();
    state.initialized = true;

    if (!window.BelenSupabase.isConfigured()) {
      els['setup-detail'].textContent =
        'Completa config.js con la URL y clave pública de tu proyecto Supabase para activar la sincronización real.';
      showScreen('screen-setup');
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const slug = (params.get('e') || '').trim();

    if (!slug) {
      showScreen('screen-missing-slug');
      return;
    }

    state.slug = slug;
    await loadExperienceFlow();
  }

  window.BelenParticipantApp = {
    mountEmbedded,
    loadSlug: loadEmbeddedSlug,
    refresh: () => refreshState({ silent: true }),
    reset: resetEmbeddedState
  };

  document.addEventListener('DOMContentLoaded', init);
})();
