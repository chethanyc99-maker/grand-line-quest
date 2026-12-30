/**
 * Collapsible Live Java OOP & Syllabus Telemetry HUD
 * Displays live OPBR combat interfaces, Haki method triggers,
 * SeasonState, Inventory<RoadPoneglyph>, CombatThreadManager ticks, and Exceptions.
 */
export class JavaOopHud {
  constructor() {
    this.panel = document.getElementById('oop-hud-panel');
    this.toggleBtn = document.getElementById('btn-oop-toggle');

    this.chipMovable = document.getElementById('iface-movable');
    this.chipAttackable = document.getElementById('iface-attackable');
    this.chipHaki = document.getElementById('iface-haki');
    this.chipCapturable = document.getElementById('iface-capturable');

    this.elLastMethod = document.getElementById('oop-last-method');
    this.elEnum = document.getElementById('oop-enum-state');
    this.elSeasonId = document.getElementById('oop-season-id');
    this.elGenerics = document.getElementById('oop-generics');
    this.elAutobox = document.getElementById('oop-autobox');
    this.elCombatTick = document.getElementById('thread-combat');
    this.elAiTick = document.getElementById('thread-ai');
    this.elFlagTick = document.getElementById('thread-flag');
    this.elBattleTick = document.getElementById('thread-battle');
    this.elCrowdTick = document.getElementById('thread-crowd');
    this.elBattlePhase = document.getElementById('oop-battle-phase');
    this.elBattleCounts = document.getElementById('oop-battle-counts');
    this.elCrewRoster = document.getElementById('oop-crew-roster');
    this.elCrewParty = document.getElementById('oop-crew-party');
    this.elConsole = document.getElementById('oop-exception-log');

    this.collapsed = true;
    this.lastMethodText = 'Idle';
    this.atkPulse = 0;
    this.hakiPulse = 0;
    this.capPulse = 0;
    this.combatTicks = 0;
    this.aiTicks = 0;
    this.flagTicks = 0;
    this.battleTicks = 0;
    this.crowdUnitsText = '0 units';
    this.battleTelemetry = null;
    this.tickTimer = 0;

    if (this.toggleBtn && this.panel) {
      this.toggleBtn.addEventListener('click', () => {
        this.collapsed = !this.collapsed;
        this.panel.classList.toggle('hidden', this.collapsed);
        this.toggleBtn.classList.toggle('pill-active', !this.collapsed);
      });
    }
  }

  triggerMethod(sig) {
    this.lastMethodText = sig;
    if (this.elLastMethod) this.elLastMethod.textContent = sig;
    if (sig.includes('Attackable')) this.atkPulse = 0.7;
    if (sig.includes('HakiUser')) this.hakiPulse = 1.1;
    if (sig.includes('Capturable')) this.capPulse = 1.2;
    if (sig.includes('Assistable')) this.crewPulse = 1.0;
  }

  logException(outerType, message, causeType = null, causeMessage = null) {
    if (!this.elConsole) return;
    if (this.elConsole.firstElementChild?.classList.contains('log-ok')) {
      this.elConsole.innerHTML = '';
    }
    const entry = document.createElement('div');
    entry.className = 'log-entry log-err';
    const timeStr = new Date().toLocaleTimeString([], {
      hour12: false,
      minute: '2-digit',
      second: '2-digit'
    });
    entry.innerHTML =
      `[${timeStr}] <strong>${outerType}</strong>: ${message}` +
      (causeType ? `<span class="log-cause">Caused by: ${causeType}: ${causeMessage}</span>` : '');
    this.elConsole.prepend(entry);
    while (this.elConsole.children.length > 6) {
      this.elConsole.lastElementChild.remove();
    }
  }

  update(dt, { isMoving, seasonId, seasonState, poneglyphCount, koCount, clearedSeasons, marineford, crew }) {
    if (this.atkPulse > 0) this.atkPulse -= dt;
    if (this.hakiPulse > 0) this.hakiPulse -= dt;
    if (this.capPulse > 0) this.capPulse -= dt;
    if (this.crewPulse > 0) this.crewPulse -= dt;

    this.chipMovable?.classList.toggle('active', Boolean(isMoving));
    this.chipAttackable?.classList.toggle('active', this.atkPulse > 0);
    this.chipHaki?.classList.toggle('active', this.hakiPulse > 0);
    this.chipCapturable?.classList.toggle('active', this.capPulse > 0);

    if (this.elEnum) this.elEnum.textContent = `SeasonState.${seasonState}`;
    if (this.elSeasonId) this.elSeasonId.textContent = seasonId;
    if (this.elGenerics) this.elGenerics.textContent = `Inventory<RP>: ${poneglyphCount}/4`;
    if (this.elAutobox) this.elAutobox.textContent = `KO=${koCount}, cleared=${clearedSeasons}`;
    if (crew) {
      if (this.elCrewRoster) this.elCrewRoster.textContent = `CrewRoster<Pirate>: ${crew.recruitedCount}/${crew.totalCount}`;
      if (this.elCrewParty) this.elCrewParty.textContent = crew.activeParty.length ? crew.activeParty.join(', ') : 'none';
    }

    if (marineford) {
      this.battleTelemetry = marineford;
      if (this.elBattlePhase) this.elBattlePhase.textContent = `WarStage.${marineford.phase}`;
      if (this.elBattleCounts) {
        const bossTxt = marineford.bossMaxHp > 0 ? ` | Boss:${marineford.bossHp}/${marineford.bossMaxHp}` : '';
        this.elBattleCounts.textContent = `Allies:${marineford.allies} Marines:${marineford.marines}${bossTxt}`;
      }
      if (this.elBattleTick) this.elBattleTick.textContent = `#${marineford.ticks}`;
      this.crowdUnitsText = `${marineford.crowdUnits || 0} instanced units / ${marineford.crowdDraws || 0} draw calls`;
      if (this.elCrowdTick) this.elCrowdTick.textContent = this.crowdUnitsText;
    } else {
      this.battleTelemetry = null;
      this.crowdUnitsText = '0 units';
    }

    this.tickTimer += dt;
    if (this.tickTimer >= 0.25) {
      this.tickTimer = 0;
      this.combatTicks += 4;
      this.aiTicks += 2;
      this.flagTicks += 1;
      if (marineford) this.battleTicks = marineford.ticks;
      if (this.elCombatTick) this.elCombatTick.textContent = `#${this.combatTicks}`;
      if (this.elAiTick) this.elAiTick.textContent = `#${this.aiTicks}`;
      if (this.elFlagTick) this.elFlagTick.textContent = `#${this.flagTicks}`;
    }
  }
}
