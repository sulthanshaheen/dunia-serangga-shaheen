import { INSECT_SPECIES } from './insects.js?v=20';
import { OUTFIT_THEMES, HAT_STYLES, NET_STYLES } from './character.js?v=20';

const STAR_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 L14.8 8.9 L21.4 9.6 L16.4 14 L17.9 20.6 L12 17.2 L6.1 20.6 L7.6 14 L2.6 9.6 L9.2 8.9 Z" fill="#ffcf33" stroke="#2c2235" stroke-width="1.9" stroke-linejoin="round"/></svg>`;

// Drawn specimen icons: stand-ins until (or unless) the 3D portraits are rendered
const SPECIES_ICONS = {
  morpho: `<svg viewBox="0 0 48 48"><path d="M24 22 C16 10, 5 11, 7 22 C8 28, 17 28, 22 25 C15 29, 11 36, 17 38 C21 39, 23 32, 24 27 Z" fill="#38a3e8" stroke="#2c2235" stroke-width="2.4"/><path d="M24 22 C32 10, 43 11, 41 22 C40 28, 31 28, 26 25 C33 29, 37 36, 31 38 C27 39, 25 32, 24 27 Z" fill="#63c5ff" stroke="#2c2235" stroke-width="2.4"/><rect x="22" y="15" width="4" height="18" rx="2" fill="#2c2235"/></svg>`,
  ladybug: `<svg viewBox="0 0 48 48"><circle cx="24" cy="14" r="6" fill="#2c2235"/><ellipse cx="24" cy="27" rx="13" ry="14" fill="#e64942" stroke="#2c2235" stroke-width="2.5"/><line x1="24" y1="14" x2="24" y2="41" stroke="#2c2235" stroke-width="2.2"/><circle cx="18" cy="23" r="2.4" fill="#2c2235"/><circle cx="30" cy="23" r="2.4" fill="#2c2235"/><circle cx="17" cy="32" r="2.2" fill="#2c2235"/><circle cx="31" cy="32" r="2.2" fill="#2c2235"/></svg>`,
  dragonfly: `<svg viewBox="0 0 48 48"><ellipse cx="14" cy="18" rx="10" ry="3.5" transform="rotate(-14 14 18)" fill="#bceff0" stroke="#2c2235" stroke-width="2"/><ellipse cx="34" cy="18" rx="10" ry="3.5" transform="rotate(14 34 18)" fill="#bceff0" stroke="#2c2235" stroke-width="2"/><ellipse cx="15" cy="25" rx="8.5" ry="3" transform="rotate(10 15 25)" fill="#d6f8fa" stroke="#2c2235" stroke-width="2"/><ellipse cx="33" cy="25" rx="8.5" ry="3" transform="rotate(-10 33 25)" fill="#d6f8fa" stroke="#2c2235" stroke-width="2"/><rect x="22" y="13" width="4" height="26" rx="2" fill="#2ec4b6" stroke="#2c2235" stroke-width="2"/><circle cx="24" cy="12" r="4.5" fill="#3ae0d0" stroke="#2c2235" stroke-width="2"/></svg>`,
  grasshopper: `<svg viewBox="0 0 48 48"><path d="M10 31 Q24 18 38 23 Q32 33 14 33 Z" fill="#6ac458" stroke="#2c2235" stroke-width="2.4"/><circle cx="37" cy="22" r="5" fill="#7fd667" stroke="#2c2235" stroke-width="2.2"/><path d="M22 26 L16 14 L10 34" fill="none" stroke="#2c2235" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  firefly: `<svg viewBox="0 0 48 48"><circle cx="24" cy="32" r="10" fill="#fff07c" opacity="0.55"/><ellipse cx="16" cy="20" rx="8" ry="4" transform="rotate(-20 16 20)" fill="#fff5cc" stroke="#2c2235" stroke-width="2"/><ellipse cx="32" cy="20" rx="8" ry="4" transform="rotate(20 32 20)" fill="#fff5cc" stroke="#2c2235" stroke-width="2"/><ellipse cx="24" cy="22" rx="5.5" ry="9" fill="#3b3347" stroke="#2c2235" stroke-width="2"/><circle cx="24" cy="31" r="5.5" fill="#ffe45e" stroke="#2c2235" stroke-width="2"/></svg>`,
  rhino_beetle: `<svg viewBox="0 0 48 48"><path d="M24 17 Q24 7 31 8" fill="none" stroke="#3b1f12" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="18" r="6" fill="#4d2a18" stroke="#2c2235" stroke-width="2.2"/><ellipse cx="24" cy="30" rx="11" ry="12" fill="#7a4b32" stroke="#2c2235" stroke-width="2.4"/><line x1="24" y1="20" x2="24" y2="42" stroke="#2c2235" stroke-width="2"/></svg>`,
  orchid_mantis: `<svg viewBox="0 0 48 48"><ellipse cx="24" cy="31" rx="9" ry="10" fill="#ffb3cc" stroke="#2c2235" stroke-width="2.2"/><path d="M14 23 Q9 16 18 17" fill="#f57da8" stroke="#2c2235" stroke-width="2.2"/><path d="M34 23 Q39 16 30 17" fill="#f57da8" stroke="#2c2235" stroke-width="2.2"/><rect x="22" y="14" width="4" height="12" rx="2" fill="#fff0f5" stroke="#2c2235" stroke-width="2"/><polygon points="24,16 18,9 30,9" fill="#ffc4d8" stroke="#2c2235" stroke-width="2"/></svg>`,
  luna_moth: `<svg viewBox="0 0 48 48"><path d="M24 20 C14 8, 4 11, 7 22 C9 28, 17 27, 22 25 C16 29, 15 39, 13 42 C18 39, 22 33, 24 27 Z" fill="#ffd25a" stroke="#2c2235" stroke-width="2.2"/><path d="M24 20 C34 8, 44 11, 41 22 C39 28, 31 27, 26 25 C32 29, 33 39, 35 42 C30 39, 26 33, 24 27 Z" fill="#7ef2d4" stroke="#2c2235" stroke-width="2.2"/><rect x="22" y="14" width="4" height="16" rx="2" fill="#fff5d6" stroke="#2c2235" stroke-width="1.8"/></svg>`,
};

export function createUI(callbacks) {
  const el = {
    canvas: document.getElementById('game-canvas'),
    titleOverlay: document.getElementById('title-overlay'),
    btnStart: document.getElementById('btn-start'),
    zonePill: document.getElementById('zone-name'),
    progressText: document.getElementById('progress-text'),
    progressFill: document.getElementById('progress-fill'),
    totalCaughtText: document.getElementById('total-caught'),
    compassChip: document.getElementById('compass-chip'),
    compassText: document.getElementById('compass-text'),
    starChip: document.getElementById('star-chip'),
    starText: document.getElementById('star-text'),
    sneakBadge: document.getElementById('sneak-badge'),
    toast: document.getElementById('catch-toast'),
    toastIcon: document.getElementById('toast-icon'),
    toastTitle: document.getElementById('toast-title'),
    toastSub: document.getElementById('toast-sub'),
    toastTag: document.getElementById('toast-tag'),
    dialogueBox: document.getElementById('dialogue-box'),
    dialogueDot: document.getElementById('dialogue-dot'),
    dialogueSpeaker: document.getElementById('dialogue-speaker'),
    dialogueRole: document.getElementById('dialogue-role'),
    dialogueText: document.getElementById('dialogue-text'),
    guideModal: document.getElementById('guide-modal'),
    guideGrid: document.getElementById('guide-grid'),
    guideCount: document.getElementById('guide-count'),
    btnGuideOpen: document.getElementById('btn-guide'),
    btnGuideClose: document.getElementById('btn-guide-close'),
    btnResetSave: document.getElementById('btn-reset-save'),
    btnConfigOpen: document.getElementById('btn-config'),
    btnConfigClose: document.getElementById('btn-config-close'),
    configModal: document.getElementById('config-modal'),
    tabBtnOutfit: document.getElementById('tab-btn-outfit'),
    tabBtnAudio: document.getElementById('tab-btn-audio'),
    tabPanelOutfit: document.getElementById('tab-panel-outfit'),
    tabPanelAudio: document.getElementById('tab-panel-audio'),
    cfgOutfitList: document.getElementById('cfg-outfit-list'),
    cfgHatList: document.getElementById('cfg-hat-list'),
    cfgNetList: document.getElementById('cfg-net-list'),
    cfgAccGlasses: document.getElementById('cfg-acc-glasses'),
    cfgAccScarf: document.getElementById('cfg-acc-scarf'),
    cfgAccBackpack: document.getElementById('cfg-acc-backpack'),
    cfgVolMusic: document.getElementById('cfg-vol-music'),
    cfgVolAmbience: document.getElementById('cfg-vol-ambience'),
    cfgVolSfx: document.getElementById('cfg-vol-sfx'),
    valVolMusic: document.getElementById('val-vol-music'),
    valVolAmbience: document.getElementById('val-vol-ambience'),
    valVolSfx: document.getElementById('val-vol-sfx'),
    cfgAutoFollow: document.getElementById('cfg-auto-follow'),
    btnMute: document.getElementById('btn-mute'),
    iconSoundOn: document.getElementById('icon-sound-on'),
    iconSoundOff: document.getElementById('icon-sound-off'),
    victoryModal: document.getElementById('victory-modal'),
    btnVictoryContinue: document.getElementById('btn-victory-continue'),
    // Dynamic anywhere-on-screen touch joystick & mobile buttons
    dynJoystick: document.getElementById('dynamic-joystick'),
    dynKnob: document.getElementById('dyn-knob'),
    btnTouchCatch: document.getElementById('btn-touch-catch'),
    btnTouchSneak: document.getElementById('btn-touch-sneak'),
  };

  let portraits = {};
  const speciesIcon = (id) => (portraits[id] ? `<img src="${portraits[id]}" alt="">` : SPECIES_ICONS[id]);

  let toastTimer = null;
  let guideOpen = false;
  let configOpen = false;
  let configTab = 'outfit';
  let pinnedSpeciesId = null;

  // Messenger-style dynamic anywhere-on-screen touch joystick state
  const touchInput = { x: 0, y: 0, sneakToggle: false, autoSneak: false, active: false };
  let joyPointerId = null;
  let joyOrigin = { x: 0, y: 0 };
  const JOY_MAX_R = 48;

  function resetDynamicJoystick() {
    joyPointerId = null;
    touchInput.x = 0;
    touchInput.y = 0;
    touchInput.autoSneak = false;
    touchInput.active = false;
    if (el.dynJoystick) {
      el.dynJoystick.classList.remove('active', 'sneaking');
      el.dynJoystick.classList.add('hidden');
    }
    if (el.dynKnob) {
      el.dynKnob.style.transform = 'translate(0px, 0px)';
    }
  }

  function updateDynamicJoystick(cx, cy) {
    let dx = cx - joyOrigin.x;
    let dy = cy - joyOrigin.y;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_MAX_R) {
      dx = (dx / dist) * JOY_MAX_R;
      dy = (dy / dist) * JOY_MAX_R;
    }
    if (el.dynKnob) {
      el.dynKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    }
    const nx = dx / JOY_MAX_R;
    const ny = -dy / JOY_MAX_R;
    const mag = Math.hypot(nx, ny);

    // Deadzone for calm touch rest; gentle short drag = automatic slow sneak!
    if (mag < 0.09) {
      touchInput.x = 0;
      touchInput.y = 0;
      touchInput.autoSneak = false;
    } else {
      touchInput.x = nx;
      touchInput.y = ny;
      touchInput.autoSneak = mag < 0.48;
    }
    if (el.dynJoystick) {
      el.dynJoystick.classList.toggle('sneaking', touchInput.autoSneak || touchInput.sneakToggle);
    }
  }

  // Touch anywhere on the canvas to spawn the Messenger-style dynamic joystick!
  if (el.canvas) {
    el.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      if (callbacks.onUnlockAudio) callbacks.onUnlockAudio();
      if (callbacks.canUseTouchMove && !callbacks.canUseTouchMove()) return;
      if (joyPointerId !== null) return; // Ignore second finger while steering

      joyPointerId = e.pointerId;
      touchInput.active = true;
      joyOrigin = { x: e.clientX, y: e.clientY };

      if (el.dynJoystick) {
        el.dynJoystick.style.left = `${e.clientX}px`;
        el.dynJoystick.style.top = `${e.clientY}px`;
        el.dynJoystick.classList.remove('hidden');
        requestAnimationFrame(() => {
          if (joyPointerId === e.pointerId) el.dynJoystick.classList.add('active');
        });
      }
      if (el.dynKnob) el.dynKnob.style.transform = 'translate(0px, 0px)';
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyPointerId) return;
      updateDynamicJoystick(e.clientX, e.clientY);
    }, { passive: true });

    const endTouch = (e) => {
      if (e.pointerId !== joyPointerId) return;
      resetDynamicJoystick();
    };
    window.addEventListener('pointerup', endTouch);
    window.addEventListener('pointercancel', endTouch);
  }

  // Start button triggers smooth zoom transition
  el.btnStart.addEventListener('click', () => {
    el.titleOverlay.classList.add('zooming-out');
    setTimeout(() => el.titleOverlay.classList.add('hidden'), 560);
    callbacks.onStart();
  });

  // Field Guide open/close
  function setGuideOpen(open) {
    guideOpen = open;
    if (open) {
      setConfigOpen(false, true);
      resetDynamicJoystick();
    }
    el.guideModal.classList.toggle('hidden', !open);
    if (open) renderFieldGuide(lastCollection);
    callbacks.onUiSound();
  }

  // Unified Config Modal open/close & live controls
  function setConfigOpen(open, silent = false) {
    configOpen = open;
    if (open) {
      guideOpen = false;
      el.guideModal.classList.add('hidden');
      resetDynamicJoystick();
    }
    if (el.configModal) el.configModal.classList.toggle('hidden', !open);
    if (callbacks.onConfigToggle) callbacks.onConfigToggle(open, configTab);
    if (!silent) callbacks.onUiSound();
  }

  function setConfigTab(tab) {
    configTab = tab;
    const isOutfit = tab === 'outfit';
    if (el.tabBtnOutfit) {
      el.tabBtnOutfit.classList.toggle('active', isOutfit);
      el.tabBtnOutfit.setAttribute('aria-selected', String(isOutfit));
    }
    if (el.tabBtnAudio) {
      el.tabBtnAudio.classList.toggle('active', !isOutfit);
      el.tabBtnAudio.setAttribute('aria-selected', String(!isOutfit));
    }
    if (el.tabPanelOutfit) el.tabPanelOutfit.classList.toggle('hidden', !isOutfit);
    if (el.tabPanelAudio) el.tabPanelAudio.classList.toggle('hidden', isOutfit);
    if (callbacks.onConfigToggle && configOpen) callbacks.onConfigToggle(true, configTab);
    callbacks.onUiSound();
  }

  if (el.btnConfigOpen) el.btnConfigOpen.addEventListener('click', () => setConfigOpen(!configOpen));
  if (el.btnConfigClose) el.btnConfigClose.addEventListener('click', () => setConfigOpen(false));
  if (el.tabBtnOutfit) el.tabBtnOutfit.addEventListener('click', () => setConfigTab('outfit'));
  if (el.tabBtnAudio) el.tabBtnAudio.addEventListener('click', () => setConfigTab('audio'));

  // Build outfit, hat & net buttons ONCE so toggling accessories NEVER rebuilds DOM or resets scroll!
  const outfitBtns = new Map();
  const hatBtns = new Map();
  const netBtns = new Map();

  if (el.cfgOutfitList) {
    el.cfgOutfitList.innerHTML = '';
    for (const [id, theme] of Object.entries(OUTFIT_THEMES)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn';
      btn.innerHTML = `<span class="swatch-dot" style="background:linear-gradient(135deg, ${theme.swatch} 55%, ${theme.accent} 55%)"></span><span>${theme.label}</span>`;
      btn.addEventListener('click', () => {
        callbacks.onConfigChange({ appearance: { outfit: id } });
      });
      el.cfgOutfitList.appendChild(btn);
      outfitBtns.set(id, btn);
    }
  }

  if (el.cfgHatList) {
    el.cfgHatList.innerHTML = '';
    for (const h of HAT_STYLES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cfg-chip';
      btn.textContent = h.label;
      btn.addEventListener('click', () => {
        callbacks.onConfigChange({ appearance: { hat: h.id } });
      });
      el.cfgHatList.appendChild(btn);
      hatBtns.set(h.id, btn);
    }
  }

  if (el.cfgNetList) {
    el.cfgNetList.innerHTML = '';
    for (const [id, net] of Object.entries(NET_STYLES)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cfg-chip';
      btn.textContent = net.label;
      btn.addEventListener('click', () => {
        callbacks.onConfigChange({ appearance: { net: id } });
      });
      el.cfgNetList.appendChild(btn);
      netBtns.set(id, btn);
    }
  }

  function syncConfigUI(cfg) {
    for (const [id, btn] of outfitBtns) {
      btn.classList.toggle('active', cfg.appearance.outfit === id);
    }
    for (const [id, btn] of hatBtns) {
      btn.classList.toggle('active', cfg.appearance.hat === id);
    }
    for (const [id, btn] of netBtns) {
      btn.classList.toggle('active', cfg.appearance.net === id);
    }

    if (el.cfgAccGlasses) el.cfgAccGlasses.checked = Boolean(cfg.appearance.glasses);
    if (el.cfgAccScarf) el.cfgAccScarf.checked = Boolean(cfg.appearance.scarf);
    if (el.cfgAccBackpack) el.cfgAccBackpack.checked = Boolean(cfg.appearance.backpack);

    const mPct = Math.round((cfg.audio.music ?? 0.72) * 100);
    const aPct = Math.round((cfg.audio.ambience ?? 0.78) * 100);
    const sPct = Math.round((cfg.audio.sfx ?? 0.82) * 100);
    if (el.cfgVolMusic) el.cfgVolMusic.value = String(mPct);
    if (el.cfgVolAmbience) el.cfgVolAmbience.value = String(aPct);
    if (el.cfgVolSfx) el.cfgVolSfx.value = String(sPct);
    if (el.valVolMusic) el.valVolMusic.textContent = `${mPct}%`;
    if (el.valVolAmbience) el.valVolAmbience.textContent = `${aPct}%`;
    if (el.valVolSfx) el.valVolSfx.textContent = `${sPct}%`;
    if (el.cfgAutoFollow) el.cfgAutoFollow.checked = Boolean(cfg.autoFollow);
  }

  if (el.cfgAccGlasses) {
    el.cfgAccGlasses.addEventListener('change', (e) => {
      callbacks.onConfigChange({ appearance: { glasses: e.target.checked } });
    });
  }
  if (el.cfgAccScarf) {
    el.cfgAccScarf.addEventListener('change', (e) => {
      callbacks.onConfigChange({ appearance: { scarf: e.target.checked } });
    });
  }
  if (el.cfgAccBackpack) {
    el.cfgAccBackpack.addEventListener('change', (e) => {
      callbacks.onConfigChange({ appearance: { backpack: e.target.checked } });
    });
  }
  if (el.cfgVolMusic) {
    el.cfgVolMusic.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      if (el.valVolMusic) el.valVolMusic.textContent = `${v}%`;
      callbacks.onConfigChange({ audio: { music: v / 100 } }, { silent: true });
    });
  }
  if (el.cfgVolAmbience) {
    el.cfgVolAmbience.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      if (el.valVolAmbience) el.valVolAmbience.textContent = `${v}%`;
      callbacks.onConfigChange({ audio: { ambience: v / 100 } }, { silent: true });
    });
  }
  if (el.cfgVolSfx) {
    el.cfgVolSfx.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      if (el.valVolSfx) el.valVolSfx.textContent = `${v}%`;
      callbacks.onConfigChange({ audio: { sfx: v / 100 } }, { silent: true });
    });
    el.cfgVolSfx.addEventListener('change', () => callbacks.onUiSound());
  }
  if (el.cfgAutoFollow) {
    el.cfgAutoFollow.addEventListener('change', (e) => {
      callbacks.onConfigChange({ autoFollow: e.target.checked });
    });
  }

  el.btnGuideOpen.addEventListener('click', () => setGuideOpen(!guideOpen));
  el.btnGuideClose.addEventListener('click', () => setGuideOpen(false));
  if (el.btnResetSave) {
    el.btnResetSave.addEventListener('click', () => {
      if (callbacks.onResetSave) callbacks.onResetSave();
      renderFieldGuide({});
      callbacks.onUiSound();
    });
  }
  el.guideModal.addEventListener('click', (e) => {
    if (e.target === el.guideModal) setGuideOpen(false);
  });

  // Mute toggle (custom SVG icons)
  el.btnMute.addEventListener('click', () => {
    const muted = callbacks.onToggleMute();
    if (el.iconSoundOn) el.iconSoundOn.classList.toggle('hidden', muted);
    if (el.iconSoundOff) el.iconSoundOff.classList.toggle('hidden', !muted);
    el.btnMute.title = muted ? 'Nyalakan Suara' : 'Bisukan Suara';
  });

  // Victory continue
  el.btnVictoryContinue.addEventListener('click', () => {
    el.victoryModal.classList.add('hidden');
    callbacks.onUiSound();
  });

  // Mobile Catch & Sneak buttons
  if (el.btnTouchCatch) {
    el.btnTouchCatch.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      callbacks.onSwing();
    });
  }

  if (el.btnTouchSneak) {
    el.btnTouchSneak.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      touchInput.sneakToggle = !touchInput.sneakToggle;
      el.btnTouchSneak.classList.toggle('active', touchInput.sneakToggle);
      callbacks.onUiSound();
    });
  }

  let lastCollection = {};

  function renderFieldGuide(collection) {
    lastCollection = collection;
    const discoveredCount = Object.keys(collection).length;
    el.guideCount.textContent = `${discoveredCount} / ${INSECT_SPECIES.length} Spesies Ditemukan`;

    el.guideGrid.innerHTML = '';
    for (const sp of INSECT_SPECIES) {
      const count = collection[sp.id] || 0;
      const discovered = count > 0;
      const isPinned = pinnedSpeciesId === sp.id;

      const card = document.createElement('div');
      card.className = `guide-card ${discovered ? 'discovered' : 'locked'} ${isPinned ? 'pinned' : ''}`;
      card.innerHTML = `
        <div class="guide-icon" style="background:${discovered ? sp.badgeBg : '#e7e2d6'}">
          <div class="${discovered ? '' : 'silhouette'}">${speciesIcon(sp.id)}</div>
        </div>
        <div class="guide-info">
          <div class="guide-header">
            <span class="guide-name">${discovered ? sp.name : 'Spesies Belum Ditemukan'}</span>
            <span class="rarity-pill rarity-${sp.rarityKey}">${sp.rarity}</span>
          </div>
          <div class="guide-latin">${discovered ? sp.latin : 'Petunjuk Habitat'}</div>
          <div class="guide-habitat">Habitat: ${sp.habitat}</div>
          <div class="guide-fact">${discovered ? sp.fact : 'Jelajahi area habitatnya dan ayunkan jaring. Berjalan pelan untuk serangga yang mudah kaget.'}</div>
          <div class="guide-footer">
            <span class="guide-caught">${discovered ? `Tertangkap ${count} kali` : 'Belum tercatat'}</span>
            <button class="btn-track ${isPinned ? 'active' : ''}" data-species="${sp.id}">
              ${isPinned ? 'Sedang Dilacak' : 'Lacak Arah'}
            </button>
          </div>
        </div>
      `;

      const trackBtn = card.querySelector('.btn-track');
      trackBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        pinnedSpeciesId = pinnedSpeciesId === sp.id ? null : sp.id;
        callbacks.onUiSound();
        renderFieldGuide(collection);
      });

      el.guideGrid.appendChild(card);
    }
  }

  return {
    touchInput,

    isModalOpen() {
      return guideOpen || configOpen || !el.titleOverlay.classList.contains('hidden') || !el.victoryModal.classList.contains('hidden');
    },

    isConfigOpen() {
      return configOpen;
    },

    getPinnedSpeciesId() {
      return pinnedSpeciesId;
    },

    toggleGuide() {
      if (!el.titleOverlay.classList.contains('hidden')) return;
      setGuideOpen(!guideOpen);
    },

    toggleConfig() {
      if (!el.titleOverlay.classList.contains('hidden')) return;
      setConfigOpen(!configOpen);
    },

    closeAllModals() {
      if (guideOpen) setGuideOpen(false);
      if (configOpen) setConfigOpen(false);
    },

    syncConfigUI,

    updateZone(name) {
      if (el.zonePill.textContent !== name) {
        el.zonePill.textContent = name;
      }
    },

    updateSneakIndicator(sneaking) {
      if (el.sneakBadge) el.sneakBadge.classList.toggle('active', sneaking);
    },

    updateProgress(collection) {
      lastCollection = collection;
      const found = Object.keys(collection).length;
      const total = INSECT_SPECIES.length;
      const totalBugs = Object.values(collection).reduce((a, b) => a + b, 0);
      el.progressText.textContent = `${found} / ${total}`;
      el.progressFill.style.width = `${(found / total) * 100}%`;
      el.totalCaughtText.textContent = `${totalBugs} tertangkap`;
    },

    updateCompassHint(nearestInfo, pinnedId) {
      if (!nearestInfo) {
        el.compassChip.classList.add('hidden');
        return;
      }
      el.compassChip.classList.remove('hidden');
      const sp = nearestInfo.insect.species;
      const dist = Math.max(1, Math.round(nearestInfo.distanceMeters));
      const label = pinnedId ? sp.name : 'Serangga Baru';
      el.compassText.textContent = `${label} · ${dist}m`;
    },

    showCatchToast(species, isNew) {
      clearTimeout(toastTimer);
      el.toastIcon.innerHTML = speciesIcon(species.id);
      el.toastIcon.style.background = species.badgeBg;
      el.toastTitle.textContent = species.name;
      el.toastSub.textContent = `${species.latin} · ${species.rarity}`;
      el.toastTag.textContent = isNew ? 'SPESIES BARU' : 'Tertangkap';
      el.toastTag.className = `toast-tag ${isNew ? 'new' : ''}`;
      el.toast.classList.remove('hidden');
      el.toast.classList.add('show');
      toastTimer = setTimeout(() => {
        el.toast.classList.remove('show');
        setTimeout(() => el.toast.classList.add('hidden'), 260);
      }, isNew ? 3400 : 2100);
    },

    showStartledHint(species) {
      clearTimeout(toastTimer);
      el.toastIcon.innerHTML = speciesIcon(species.id);
      el.toastIcon.style.background = '#ffe3e3';
      el.toastTitle.textContent = `${species.name} kabur`;
      el.toastSub.textContent = 'Berjalan pelan (Shift / geser pelan) agar tidak kaget.';
      el.toastTag.textContent = 'Terkejut';
      el.toastTag.className = 'toast-tag warn';
      el.toast.classList.remove('hidden');
      el.toast.classList.add('show');
      toastTimer = setTimeout(() => {
        el.toast.classList.remove('show');
        setTimeout(() => el.toast.classList.add('hidden'), 260);
      }, 2600);
    },

    setPortraits(images) {
      portraits = images;
    },

    // Hidden stars found in the area Shaheen is exploring (null hides it)
    updateStarChip(status) {
      if (!el.starChip) return;
      el.starChip.classList.toggle('hidden', !status);
      if (!status) return;
      const text = `${status.count} / ${status.total}`;
      if (el.starText.textContent !== text) el.starText.textContent = text;
    },

    showStarToast(tag, title, sub) {
      clearTimeout(toastTimer);
      el.toastIcon.innerHTML = STAR_ICON;
      el.toastIcon.style.background = '#fff0bd';
      el.toastTitle.textContent = title;
      el.toastSub.textContent = sub;
      el.toastTag.textContent = tag;
      el.toastTag.className = 'toast-tag new';
      el.toast.classList.remove('hidden');
      el.toast.classList.add('show');
      toastTimer = setTimeout(() => {
        el.toast.classList.remove('show');
        setTimeout(() => el.toast.classList.add('hidden'), 260);
      }, 3000);
    },

    // Non-blocking automatic proximity villager greeting!
    showAutoDialogue(speaker, role, accent, text) {
      if (el.dialogueSpeaker) el.dialogueSpeaker.textContent = speaker;
      if (el.dialogueRole) el.dialogueRole.textContent = role;
      if (el.dialogueDot && accent) el.dialogueDot.style.background = accent;
      el.dialogueText.textContent = text;
      el.dialogueBox.classList.remove('hidden');
    },

    hideAutoDialogue() {
      el.dialogueBox.classList.add('hidden');
    },

    showVictory() {
      resetDynamicJoystick();
      el.victoryModal.classList.remove('hidden');
    },
  };
}
