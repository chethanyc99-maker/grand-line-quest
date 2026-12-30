/**
 * CrewRosterUI — Manages:
 * 1. Compact Crew Roster modal (equip up to 2 active crewmates + swap playable Luffy/Zoro/Sanji)
 * 2. 2 circular Crew Assist portrait buttons with SVG radial cooldown rings (Keys 1 & 2)
 * 3. "Crew Models (.glb)" tab inside the existing Model Swapper drawer (#war-models-drawer)
 */
export class CrewRosterUI {
  constructor(crewManager, companions, { onAssist, onPlayableChange, onPartyChange, onToast } = {}) {
    this.crew = crewManager;
    this.companions = companions;
    this.onAssist = onAssist || null;
    this.onPlayableChange = onPlayableChange || null;
    this.onPartyChange = onPartyChange || null;
    this.onToast = onToast || null;

    this.elModal = document.getElementById('crew-roster-modal');
    this.elGrid = document.getElementById('crew-roster-grid');
    this.elCount = document.getElementById('crew-roster-count');
    this.elPartySlots = document.getElementById('crew-active-slots');
    this.elPlayableBar = document.getElementById('crew-playable-bar');
    this.elAssistWrap = document.getElementById('crew-assist-wrap');
    this.elModelsList = document.getElementById('crew-models-list');
    this.elModelsDrawer = document.getElementById('war-models-drawer');
    this.elModelsBtn = document.getElementById('btn-war-models');
    this.elTabWar = document.getElementById('wm-tab-war');
    this.elTabCrew = document.getElementById('wm-tab-crew');
    this.elWarList = document.getElementById('war-models-list');

    this.slotEls = [0, 1].map((i) => ({
      btn: document.getElementById(`btn-crew-assist-${i}`),
      label: document.getElementById(`crew-assist-name-${i}`),
      initial: document.getElementById(`crew-assist-init-${i}`),
      ring: document.getElementById(`crew-assist-ring-${i}`),
      cd: document.getElementById(`crew-assist-cd-${i}`)
    }));
    this.modelStatusEls = {};

    this._bindEvents();
    this.renderCrewModelsList();
    this.renderAssistOrbs();
  }

  _bindEvents() {
    document.getElementById('btn-open-crew')?.addEventListener('click', () => this.open());
    document.getElementById('btn-map-crew')?.addEventListener('click', () => this.open());
    document.getElementById('btn-close-crew')?.addEventListener('click', () => this.close());
    this.elModal?.addEventListener('click', (e) => {
      if (e.target === this.elModal) this.close();
    });

    this.slotEls.forEach((slot, idx) => {
      slot.btn?.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.onAssist?.(idx);
      });
    });

    // Swapper Drawer Tabs (War Models vs Crew Models)
    this.elTabWar?.addEventListener('click', () => this.setModelTab('war'));
    this.elTabCrew?.addEventListener('click', () => this.setModelTab('crew'));
    document.getElementById('btn-crew-models-open')?.addEventListener('click', () => {
      this.close();
      this.elModelsDrawer?.classList.remove('hidden');
      this.setModelTab('crew');
    });
    // Ensure the top-right drawer button is accessible on any island when Crew tab is clicked
    this.elModelsBtn?.addEventListener('click', () => {
      if (this.elTabWar?.classList.contains('hidden')) {
        this.setModelTab('crew');
      }
    });
  }

  setModelTab(tab) {
    const isCrew = tab === 'crew';
    this.elTabCrew?.classList.toggle('active', isCrew);
    this.elTabWar?.classList.toggle('active', !isCrew);
    this.elModelsList?.classList.toggle('hidden', !isCrew);
    this.elWarList?.classList.toggle('hidden', isCrew);
  }

  open() {
    this.renderRoster();
    this.elModal?.classList.remove('hidden');
  }

  close() {
    this.elModal?.classList.add('hidden');
  }

  renderRoster() {
    const snap = this.crew.getSnapshot();
    if (this.elCount) this.elCount.textContent = `${snap.recruitedCount} / ${snap.totalCount} RECRUITED`;

    if (this.elPartySlots) {
      const names = snap.activeParty.map((id) => this.crew.getMember(id)?.shortName || id);
      this.elPartySlots.textContent = names.length
        ? `ACTIVE PARTY (2 MAX): ${names.join(' + ')}`
        : 'ACTIVE PARTY (2 MAX): None equipped';
    }

    // Optional Playable Swap Bar (Luffy / Zoro / Sanji)
    if (this.elPlayableBar) {
      this.elPlayableBar.innerHTML = '';
      const opts = [
        { id: 'luffy', label: 'Gear 5 Luffy', unlocked: true },
        { id: 'zoro', label: 'Zoro', unlocked: this.crew.isRecruited('zoro') },
        { id: 'sanji', label: 'Sanji', unlocked: this.crew.isRecruited('sanji') }
      ];
      for (const o of opts) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `crew-swap-chip ${snap.playableId === o.id ? 'active' : ''}`;
        b.disabled = !o.unlocked;
        b.textContent = o.unlocked ? o.label : `${o.label} (Locked)`;
        b.addEventListener('click', () => {
          this.crew.setPlayable(o.id);
          this.onPlayableChange?.(o.id);
          this.renderRoster();
        });
        this.elPlayableBar.appendChild(b);
      }
    }

    if (!this.elGrid) return;
    this.elGrid.innerHTML = '';
    for (const m of this.crew.getAll()) {
      const unlocked = this.crew.isRecruited(m.id);
      const slotIdx = snap.activeParty.indexOf(m.id);
      const equipped = slotIdx >= 0;

      const card = document.createElement('div');
      card.className = `crew-card ${unlocked ? 'unlocked' : 'locked'} ${equipped ? 'equipped' : ''}`;
      card.innerHTML = `
        <div class="crew-card-avatar" style="background:${unlocked ? m.accentColor : '#334155'}">${m.shortName[0]}</div>
        <div class="crew-card-body">
          <strong>${m.shortName}</strong>
          <small>${m.role} &bull; ${m.assistSkillName}</small>
          <span class="crew-card-unlock">${unlocked ? (equipped ? `SLOT ${slotIdx + 1} (KEY ${slotIdx + 1})` : `${m.cooldownSeconds}s CD`) : `Clear ${m.unlockSeasonId}`}</span>
        </div>
        <button type="button" class="crew-card-btn" ${unlocked ? '' : 'disabled'}>
          ${equipped ? 'UNEQUIP' : unlocked ? 'EQUIP' : 'LOCKED'}
        </button>
      `;
      const btn = card.querySelector('.crew-card-btn');
      btn?.addEventListener('click', () => {
        if (!unlocked) return;
        this.crew.toggleEquip(m.id);
        this.renderAssistOrbs();
        this.onPartyChange?.();
        this.renderRoster();
      });
      this.elGrid.appendChild(card);
    }
  }

  renderAssistOrbs() {
    const members = this.crew.getActivePartyMembers();
    this.elAssistWrap?.classList.toggle('hidden', members.length === 0);

    this.slotEls.forEach((slot, idx) => {
      const m = members[idx];
      if (!slot.btn) return;
      if (!m) {
        slot.btn.classList.add('hidden');
        return;
      }
      slot.btn.classList.remove('hidden');
      slot.btn.style.borderColor = m.accentColor;
      slot.btn.title = `Assist ${idx + 1}: ${m.shortName} — ${m.assistSkillName} (Key ${idx + 1})`;
      if (slot.initial) {
        slot.initial.textContent = m.shortName[0];
        slot.initial.style.background = m.accentColor;
      }
      if (slot.label) slot.label.textContent = `${m.shortName} [${idx + 1}]`;
    });
  }

  updateCooldownRings() {
    const members = this.crew.getActivePartyMembers();
    const CIRC = 2 * Math.PI * 22; // r = 22
    this.slotEls.forEach((slot, idx) => {
      const m = members[idx];
      if (!m || !slot.ring || !slot.cd) return;
      const rem = this.crew.getCooldown(idx);
      const ratio = Math.min(1, rem / Math.max(1, m.cooldownSeconds));
      slot.ring.style.strokeDasharray = `${CIRC}`;
      slot.ring.style.strokeDashoffset = `${CIRC * (1 - ratio)}`;
      slot.btn?.classList.toggle('on-cd', rem > 0.05);
      slot.cd.textContent = rem > 0.05 ? `${Math.ceil(rem)}` : '';
    });
  }

  renderCrewModelsList() {
    if (!this.elModelsList) return;
    this.elModelsList.innerHTML = '';
    for (const m of this.crew.getAll()) {
      const row = document.createElement('div');
      row.className = 'wm-row';
      row.innerHTML = `
        <div class="wm-info">
          <span class="wm-name">${m.shortName}</span>
          <span class="wm-pill procedural" id="cm-status-${m.id}">PROCEDURAL</span>
        </div>
        <div class="wm-actions">
          <label class="wm-btn">Upload<input type="file" accept=".glb,.gltf" hidden /></label>
          <button type="button" class="wm-btn wm-btn-rot" title="Rotate 90°">90°</button>
        </div>
      `;
      this.modelStatusEls[m.id] = row.querySelector(`#cm-status-${m.id}`);

      row.querySelector('input[type="file"]')?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        this.companions.swapMemberFile(m.id, file);
        this.onToast?.(`Loading ${file.name} for ${m.shortName}...`, false);
      });

      row.querySelector('.wm-btn-rot')?.addEventListener('click', () => {
        const deg = this.companions.rotateMember90(m.id);
        if (deg !== null) this.onToast?.(`${m.shortName} rotated to ${deg}°`, false);
        else this.onToast?.(`Equip ${m.shortName} first to align their model.`, true);
      });

      this.elModelsList.appendChild(row);
    }
  }

  updateModelStatus(crewId, info) {
    const el = this.modelStatusEls[crewId];
    if (!el || !info) return;
    el.textContent = info.status;
    el.classList.toggle('loaded', Boolean(info.loaded));
    el.classList.toggle('procedural', !info.loaded);
  }
}
