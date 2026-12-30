import { SeasonState } from '../world/LevelManager.js';

/**
 * Interactive 21-Node Parchment Grand Line Nautical Sea Map
 * - Renders S01..S21 + Bonus S22 Elbaph + Final Laugh Tale
 * - Displays LOCKED / UNLOCKED / CLEARED + crimson Road Poneglyph markers on S18-S21
 * - Includes DEMO: UNLOCK ALL SEASONS toggle & Reset Save button
 */
export class SeaMapUI {
  constructor(levelManager, campaignState, callbacks) {
    this.levels = levelManager;
    this.campaign = campaignState; // { unlockedIds: Set, clearedIds: Set, poneglyphIds: Set, demoUnlockAll: bool }
    this.callbacks = callbacks; // { onAutoVoyage, onManualSail, onLockedAttempt, onDemoToggle, onResetSave, onClose }

    this.selectedSeasonId = null;
    this.elModal = document.getElementById('sea-map-modal');
    this.elRoutePath = document.getElementById('map-route-path');
    this.elNodesLayer = document.getElementById('map-nodes-layer');
    this.elBeams = document.getElementById('map-crimson-beams');
    this.elSelName = document.getElementById('map-sel-name');
    this.elSelState = document.getElementById('map-sel-state');
    this.elSelMeta = document.getElementById('map-sel-meta');
    this.elSelDesc = document.getElementById('map-sel-desc');
    this.elBtnAuto = document.getElementById('btn-auto-voyage');
    this.elBtnManual = document.getElementById('btn-manual-steer');
    this.elBtnClose = document.getElementById('btn-close-map');
    this.elBtnDemo = document.getElementById('btn-demo-unlock');
    this.elBtnReset = document.getElementById('btn-reset-save');

    this._bindEvents();
  }

  _bindEvents() {
    this.elBtnClose.addEventListener('click', () => {
      this.close();
      this.callbacks.onClose?.();
    });

    this.elBtnAuto.addEventListener('click', () => {
      if (!this.selectedSeasonId) return;
      const id = this.selectedSeasonId;
      this.close();
      this.callbacks.onAutoVoyage?.(id);
    });

    this.elBtnManual.addEventListener('click', () => {
      if (!this.selectedSeasonId) return;
      const id = this.selectedSeasonId;
      this.close();
      this.callbacks.onManualSail?.(id);
    });

    this.elBtnDemo.addEventListener('click', () => {
      this.callbacks.onDemoToggle?.();
    });

    this.elBtnReset.addEventListener('click', () => {
      this.callbacks.onResetSave?.();
    });
  }

  open(currentSeasonId) {
    this.elModal.classList.remove('hidden');
    this.render(currentSeasonId);
  }

  close() {
    this.elModal.classList.add('hidden');
  }

  isOpen() {
    return !this.elModal.classList.contains('hidden');
  }

  isSeasonUnlocked(season) {
    if (this.campaign.demoUnlockAll) return true;
    if (season.isFinal) {
      return this.campaign.poneglyphIds.size >= 4;
    }
    return this.campaign.unlockedIds.has(season.id);
  }

  getDisplayBadge(season) {
    if (this.campaign.clearedIds.has(season.id)) return 'CLEARED';
    if (this.isSeasonUnlocked(season)) return 'UNLOCKED';
    return SeasonState.LOCKED;
  }

  render(currentSeasonId) {
    const seasons = this.levels.getAllSeasons();
    const mainRoute = seasons.filter((s) => !s.isBonus && !s.isFinal);

    // Build winding SVG route path S01 -> S21 -> Laugh Tale
    const d = mainRoute
      .map((s, idx) => `${idx === 0 ? 'M' : 'L'}${s.mapPos.x},${s.mapPos.y}`)
      .join(' ');
    this.elRoutePath.setAttribute('d', d);

    // Update Demo Toggle button
    this.elBtnDemo.textContent = `DEMO: UNLOCK ALL SEASONS [${this.campaign.demoUnlockAll ? 'ON' : 'OFF'}]`;
    this.elBtnDemo.classList.toggle('active', this.campaign.demoUnlockAll);

    // Show 4 crimson triangulation beams from S18-S21 to Laugh Tale when 4/4 Poneglyphs or Demo Unlock ON
    const showBeams = this.campaign.poneglyphIds.size >= 4 || this.campaign.demoUnlockAll;
    this.elBeams.classList.toggle('hidden', !showBeams);

    if (!this.selectedSeasonId) {
      const next = seasons.find(
        (s) => s.id !== currentSeasonId && this.isSeasonUnlocked(s) && !this.campaign.clearedIds.has(s.id)
      );
      this.selectedSeasonId = next ? next.id : currentSeasonId;
    }

    this.elNodesLayer.innerHTML = '';
    const svgNS = 'http://www.w3.org/2000/svg';

    seasons.forEach((s) => {
      const badge = this.getDisplayBadge(s);
      const locked = badge === 'LOCKED';
      const cleared = badge === 'CLEARED';
      const isCurrent = s.id === currentSeasonId;
      const isSelected = s.id === this.selectedSeasonId;
      const hasPoneglyph = s.rewardType === 'ROAD_PONEGLYPH';

      const g = document.createElementNS(svgNS, 'g');
      g.setAttribute('class', 'map-node');
      g.setAttribute('transform', `translate(${s.mapPos.x}, ${s.mapPos.y})`);

      if (isSelected) {
        const ring = document.createElementNS(svgNS, 'circle');
        ring.setAttribute('r', s.isFinal ? '22' : '17');
        ring.setAttribute('fill', 'none');
        ring.setAttribute('stroke', '#b91c1c');
        ring.setAttribute('stroke-width', '2.5');
        ring.setAttribute('stroke-dasharray', '4 3');
        g.appendChild(ring);
      }

      const circle = document.createElementNS(svgNS, 'circle');
      circle.setAttribute('r', s.isFinal ? '16' : '11.5');
      circle.setAttribute(
        'fill',
        locked
          ? '#8c7a62'
          : cleared
          ? '#15803d'
          : hasPoneglyph || s.isFinal
          ? '#c91c22'
          : s.isBonus
          ? '#7c3aed'
          : '#d97706'
      );
      circle.setAttribute('stroke', isCurrent ? '#fff3a1' : '#3a2310');
      circle.setAttribute('stroke-width', isCurrent ? '3' : '2');
      g.appendChild(circle);

      // Poneglyph crimson gem marker on S18-S21
      if (hasPoneglyph) {
        const pMark = document.createElementNS(svgNS, 'rect');
        pMark.setAttribute('x', '7');
        pMark.setAttribute('y', '-15');
        pMark.setAttribute('width', '9');
        pMark.setAttribute('height', '9');
        pMark.setAttribute('rx', '2');
        pMark.setAttribute('fill', this.campaign.poneglyphIds.has(s.id) ? '#ff2a3c' : '#fde047');
        pMark.setAttribute('stroke', '#3a2310');
        pMark.setAttribute('stroke-width', '1');
        g.appendChild(pMark);
      }

      const codeText = document.createElementNS(svgNS, 'text');
      codeText.setAttribute('y', '3.5');
      codeText.setAttribute('text-anchor', 'middle');
      codeText.setAttribute('font-size', s.isFinal ? '9.5' : '8');
      codeText.setAttribute('font-weight', 'bold');
      codeText.setAttribute('fill', '#ffffff');
      codeText.textContent = s.isFinal ? 'ONE' : s.id;
      g.appendChild(codeText);

      const label = document.createElementNS(svgNS, 'text');
      label.setAttribute('y', s.isFinal ? '27' : '22');
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('font-size', '9.2');
      label.setAttribute('font-weight', 'bold');
      label.setAttribute('fill', '#3a2310');
      label.textContent = isCurrent ? `${s.shortName} ★` : s.shortName;
      g.appendChild(label);

      g.addEventListener('click', () => {
        if (locked) {
          this.callbacks.onLockedAttempt?.(s);
          this._updateDetails(s, badge, isCurrent);
          return;
        }
        this.selectedSeasonId = s.id;
        this.render(currentSeasonId);
      });

      this.elNodesLayer.appendChild(g);
    });

    const sel = this.levels.getSeason(this.selectedSeasonId);
    this._updateDetails(sel, this.getDisplayBadge(sel), sel.id === currentSeasonId);
  }

  _updateDetails(season, badge, isCurrent) {
    this.elSelName.textContent = season.name;
    this.elSelState.textContent = badge;
    this.elSelMeta.textContent = `${season.biome} • ${season.puzzleType}${
      season.rewardType === 'ROAD_PONEGLYPH' ? ` • Poneglyph #${season.poneglyphNumber}` : ''
    }`;
    this.elSelDesc.textContent = season.description;

    const canSail = badge !== 'LOCKED' && !isCurrent;
    this.elBtnAuto.disabled = !canSail;
    this.elBtnManual.disabled = !canSail;
  }
}
