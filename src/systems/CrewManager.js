import crewData from '../data/crew.json';

export const MAX_ACTIVE_PARTY = 2;

/**
 * CrewManager — Manages all 9 Straw Hat Crew members, season auto-recruitment,
 * DEMO unlock-all support, 2-slot active party limit, assist cooldowns,
 * and SaveManager persistence.
 */
export class CrewManager {
  constructor({ onChanged, onJoinToast } = {}) {
    this.roster = crewData;
    this.byId = new Map(crewData.map((c) => [c.id, c]));
    this.recruited = new Set();
    this.activeParty = []; // Up to 2 crew IDs
    this.playableId = 'luffy'; // 'luffy' | 'zoro' | 'sanji'
    this.demoUnlockAll = false;
    this.cooldowns = { 0: 0, 1: 0 };
    this.onChanged = onChanged || null;
    this.onJoinToast = onJoinToast || null;
  }

  getAll() {
    return this.roster;
  }

  getMember(id) {
    return this.byId.get(id) || null;
  }

  isRecruited(id) {
    return this.demoUnlockAll || this.recruited.has(id);
  }

  getRecruitedIds() {
    if (this.demoUnlockAll) return this.roster.map((c) => c.id);
    return Array.from(this.recruited);
  }

  getRecruitedCount() {
    return this.demoUnlockAll ? this.roster.length : this.recruited.size;
  }

  getActivePartyIds() {
    return this.activeParty.filter((id) => this.isRecruited(id)).slice(0, MAX_ACTIVE_PARTY);
  }

  getActivePartyMembers() {
    return this.getActivePartyIds().map((id) => this.byId.get(id)).filter(Boolean);
  }

  hydrate({ recruitedCrew = [], activeParty = [], demoUnlockAll = false, clearedSeasons = [] } = {}) {
    this.demoUnlockAll = Boolean(demoUnlockAll);
    this.recruited = new Set(Array.isArray(recruitedCrew) ? recruitedCrew.filter((id) => this.byId.has(id)) : []);

    // Auto-unlock any crew from previously cleared seasons (keeps older saves seamless!)
    if (Array.isArray(clearedSeasons)) {
      for (const sid of clearedSeasons) {
        for (const m of this.roster) {
          if (m.unlockSeasonId === sid) this.recruited.add(m.id);
        }
      }
    }

    // Default active party to Zoro + Chopper when available, else first recruited members
    const cleanParty = Array.isArray(activeParty)
      ? activeParty.filter((id) => this.byId.has(id) && this.isRecruited(id))
      : [];
    this.activeParty = [...new Set(cleanParty)].slice(0, MAX_ACTIVE_PARTY);

    if (this.activeParty.length === 0) {
      this._autoFillDefaultParty();
    }
    if (this.playableId !== 'luffy' && !this.isRecruited(this.playableId)) {
      this.playableId = 'luffy';
    }
    this.cooldowns = { 0: 0, 1: 0 };
    this.onChanged?.(this.getSnapshot());
  }

  _autoFillDefaultParty() {
    // Default equipped slots: Zoro & Sanji first when unlocked / Demo Unlock All is active!
    const preferred = ['zoro', 'sanji', 'chopper', 'nami', 'usopp', 'robin', 'franky', 'brook', 'jinbe'];
    for (const id of preferred) {
      if (this.activeParty.length >= MAX_ACTIVE_PARTY) break;
      if (this.isRecruited(id) && !this.activeParty.includes(id)) {
        this.activeParty.push(id);
      }
    }
  }

  setDemoUnlockAll(enabled) {
    this.demoUnlockAll = Boolean(enabled);
    if (this.demoUnlockAll && this.activeParty.length < MAX_ACTIVE_PARTY) {
      this._autoFillDefaultParty();
    }
    if (!this.demoUnlockAll) {
      this.activeParty = this.activeParty.filter((id) => this.recruited.has(id));
      if (this.playableId !== 'luffy' && !this.recruited.has(this.playableId)) {
        this.playableId = 'luffy';
      }
    }
    this.onChanged?.(this.getSnapshot());
  }

  /**
   * Auto-recruits any Straw Hat member tied to the cleared seasonId.
   * Returns array of newly joined crew member objects.
   */
  unlockForSeason(seasonId) {
    const newlyJoined = [];
    for (const member of this.roster) {
      if (member.unlockSeasonId === seasonId && !this.recruited.has(member.id)) {
        this.recruited.add(member.id);
        newlyJoined.push(member);
      }
    }
    if (newlyJoined.length > 0) {
      if (this.activeParty.length < MAX_ACTIVE_PARTY) {
        this._autoFillDefaultParty();
      }
      const names = newlyJoined.map((m) => m.shortName).join(', ');
      this.onJoinToast?.(`NEW CREWMATE JOINED! ${names}`, newlyJoined[0]);
      this.onChanged?.(this.getSnapshot());
    }
    return newlyJoined;
  }

  toggleEquip(id) {
    if (!this.byId.has(id) || !this.isRecruited(id)) return false;
    const idx = this.activeParty.indexOf(id);
    if (idx >= 0) {
      this.activeParty.splice(idx, 1);
      if (this.playableId === id) this.playableId = 'luffy';
    } else {
      if (this.activeParty.length >= MAX_ACTIVE_PARTY) {
        // Replace oldest slot (slot 1) so equipping is always 1 click
        const dropped = this.activeParty.shift();
        if (this.playableId === dropped) this.playableId = 'luffy';
      }
      this.activeParty.push(id);
    }
    this.cooldowns = { 0: 0, 1: 0 };
    this.onChanged?.(this.getSnapshot());
    return true;
  }

  setPlayable(id) {
    if (id === 'luffy') {
      this.playableId = 'luffy';
      this.onChanged?.(this.getSnapshot());
      return true;
    }
    const member = this.byId.get(id);
    if (!member || !member.playable || !this.isRecruited(id)) return false;
    this.playableId = id;
    this.onChanged?.(this.getSnapshot());
    return true;
  }

  cyclePlayable() {
    const options = ['luffy'];
    if (this.isRecruited('zoro')) options.push('zoro');
    if (this.isRecruited('sanji')) options.push('sanji');
    if (options.length <= 1) return 'luffy';
    const cur = options.indexOf(this.playableId);
    const next = options[(cur + 1) % options.length];
    this.setPlayable(next);
    return next;
  }

  getCooldown(slotIndex) {
    return Math.max(0, this.cooldowns[slotIndex] || 0);
  }

  startCooldown(slotIndex, seconds) {
    this.cooldowns[slotIndex] = Math.max(0, seconds);
  }

  tickCooldowns(dt) {
    if (this.cooldowns[0] > 0) this.cooldowns[0] = Math.max(0, this.cooldowns[0] - dt);
    if (this.cooldowns[1] > 0) this.cooldowns[1] = Math.max(0, this.cooldowns[1] - dt);
  }

  getPersistenceData() {
    return {
      recruitedCrew: Array.from(this.recruited),
      activeParty: this.activeParty.slice(0, MAX_ACTIVE_PARTY)
    };
  }

  getSnapshot() {
    return {
      recruitedIds: this.getRecruitedIds(),
      recruitedCount: this.getRecruitedCount(),
      totalCount: this.roster.length,
      activeParty: this.getActivePartyIds(),
      playableId: this.playableId
    };
  }
}
