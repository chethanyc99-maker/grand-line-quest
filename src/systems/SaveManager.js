import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase.js';

const RECORD_BACKUP_PREFIX = 'grandline_player_record_v1_';

export function createDefaultRecord(user = null) {
  return {
    uid: user?.uid || 'guest_local',
    displayName: user?.displayName || 'Guest Pirate #0000',
    email: user?.email || null,
    photoURL: user?.photoURL || null,
    provider: user?.provider || 'guest',
    currentSeasonId: 'S01',
    unlockedSeasons: ['S01'],
    clearedSeasons: [],
    poneglyphIds: [],
    roadPoneglyphs: 0,
    demoUnlockAll: false,
    recruitedCrew: [],
    activeParty: [],
    preferredStarterId: 'luffy',
    bountyScore: 0,
    totalKOs: 0,
    marinefordCleared: false,
    hasSeenIntroTrailer: false,
    bestTimes: {},
    updatedAt: new Date().toISOString()
  };
}

/**
 * SaveManager — Centralizes player gameplay records under Firestore `players/{uid}`
 * with mirrored per-UID localStorage backup, 1.5s debounce, immediate flush,
 * Guest-to-Account record transfer, and "Progress Saved" toast.
 */
export class SaveManager {
  constructor() {
    this.user = null;
    this.record = createDefaultRecord(null);
    this._debounceTimer = null;
    this._toastTimer = null;
    this._dirty = false;
    this.elSavedToast = document.getElementById('progress-saved-toast');
  }

  _backupKey(uid) {
    return `${RECORD_BACKUP_PREFIX}${uid || 'guest_local'}`;
  }

  _readLocal(uid) {
    try {
      const raw = localStorage.getItem(this._backupKey(uid));
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore storage errors
    }
    return null;
  }

  _writeLocal(record) {
    try {
      localStorage.setItem(this._backupKey(record.uid), JSON.stringify(record));
    } catch {
      // ignore storage errors
    }
  }

  _showSavedToast(text = 'Progress Saved') {
    if (!this.elSavedToast) return;
    this.elSavedToast.textContent = text;
    this.elSavedToast.classList.remove('hidden');
    this.elSavedToast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.elSavedToast?.classList.remove('show');
      this.elSavedToast?.classList.add('hidden');
    }, 1800);
  }

  /**
   * Migrates a Guest's saved record to a newly linked Google/Facebook account
   * (merging unlocked/cleared seasons and keeping the highest stats).
   */
  transferRecord(oldUid, newUser) {
    if (!newUser?.uid) return this.record;
    const oldRec = oldUid ? this._readLocal(oldUid) : this.record;
    const existingNew = this._readLocal(newUser.uid);
    const mergedUnlocked = new Set([
      'S01',
      ...(oldRec?.unlockedSeasons || []),
      ...(existingNew?.unlockedSeasons || [])
    ]);
    const mergedCleared = new Set([
      ...(oldRec?.clearedSeasons || []),
      ...(existingNew?.clearedSeasons || [])
    ]);
    const mergedPoneglyphs = new Set([
      ...(oldRec?.poneglyphIds || []),
      ...(existingNew?.poneglyphIds || [])
    ]);
    const mergedCrew = new Set([
      ...(oldRec?.recruitedCrew || []),
      ...(existingNew?.recruitedCrew || [])
    ]);
    const mergedTimes = { ...(existingNew?.bestTimes || {}), ...(oldRec?.bestTimes || {}) };

    this.user = newUser;
    this.record = {
      ...createDefaultRecord(newUser),
      ...(existingNew || {}),
      ...(oldRec || {}),
      uid: newUser.uid,
      displayName: newUser.displayName,
      email: newUser.email || null,
      photoURL: newUser.photoURL || null,
      provider: newUser.provider,
      unlockedSeasons: Array.from(mergedUnlocked),
      clearedSeasons: Array.from(mergedCleared),
      poneglyphIds: Array.from(mergedPoneglyphs),
      roadPoneglyphs: Math.min(4, mergedPoneglyphs.size),
      recruitedCrew: Array.from(mergedCrew),
      activeParty: (oldRec?.activeParty?.length ? oldRec.activeParty : existingNew?.activeParty || []).slice(0, 2),
      demoUnlockAll: Boolean(oldRec?.demoUnlockAll || existingNew?.demoUnlockAll),
      bountyScore: Math.max(oldRec?.bountyScore || 0, existingNew?.bountyScore || 0),
      totalKOs: Math.max(oldRec?.totalKOs || 0, existingNew?.totalKOs || 0),
      marinefordCleared: Boolean(oldRec?.marinefordCleared || existingNew?.marinefordCleared),
      hasSeenIntroTrailer: Boolean(oldRec?.hasSeenIntroTrailer || existingNew?.hasSeenIntroTrailer),
      bestTimes: mergedTimes,
      updatedAt: new Date().toISOString()
    };
    this._writeLocal(this.record);
    this._dirty = true;
    this._showSavedToast('Account Linked & Progress Saved');
    return this.record;
  }

  async loadRecord(user) {
    this.user = user;
    const defaults = createDefaultRecord(user);
    if (!user) {
      this.record = defaults;
      return this.record;
    }

    const localData = this._readLocal(user.uid);
    let remoteData = null;

    if (isFirebaseConfigured && db && !user.isLocalGuest && !user.isLocalMode) {
      try {
        const ref = doc(db, 'players', user.uid);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          remoteData = snap.data();
        }
      } catch (err) {
        console.warn('[SaveManager] Firestore load failed — using local backup:', err?.message || err);
      }
    }

    let chosen = localData;
    if (remoteData && localData) {
      const rt = Date.parse(remoteData.updatedAt || 0) || 0;
      const lt = Date.parse(localData.updatedAt || 0) || 0;
      chosen = rt >= lt ? remoteData : localData;
    } else if (remoteData) {
      chosen = remoteData;
    }

    this.record = {
      ...defaults,
      ...(chosen || {}),
      uid: user.uid,
      displayName: user.displayName || defaults.displayName,
      email: user.email || chosen?.email || null,
      photoURL: user.photoURL || null,
      provider: user.provider || defaults.provider,
      unlockedSeasons: Array.isArray(chosen?.unlockedSeasons) ? chosen.unlockedSeasons : ['S01'],
      clearedSeasons: Array.isArray(chosen?.clearedSeasons) ? chosen.clearedSeasons : [],
      poneglyphIds: Array.isArray(chosen?.poneglyphIds) ? chosen.poneglyphIds : [],
      recruitedCrew: Array.isArray(chosen?.recruitedCrew) ? chosen.recruitedCrew : [],
      activeParty: Array.isArray(chosen?.activeParty) ? chosen.activeParty.slice(0, 2) : [],
      preferredStarterId: typeof chosen?.preferredStarterId === 'string' ? chosen.preferredStarterId : 'luffy',
      demoUnlockAll: Boolean(chosen?.demoUnlockAll),
      hasSeenIntroTrailer: Boolean(chosen?.hasSeenIntroTrailer),
      bestTimes: chosen?.bestTimes && typeof chosen.bestTimes === 'object' ? chosen.bestTimes : {}
    };

    this._writeLocal(this.record);
    return this.record;
  }

  saveProgress(partial = {}, immediate = false) {
    this.record = {
      ...this.record,
      ...partial,
      uid: this.user?.uid || this.record.uid,
      displayName: this.user?.displayName || this.record.displayName,
      email: this.user?.email ?? this.record.email,
      photoURL: this.user?.photoURL ?? this.record.photoURL,
      provider: this.user?.provider || this.record.provider,
      updatedAt: new Date().toISOString()
    };
    this._dirty = true;
    this._writeLocal(this.record);

    if (immediate) {
      return this.flush(true);
    }
    clearTimeout(this._debounceTimer);
    this._debounceTimer = setTimeout(() => {
      this.flush(false);
    }, 1500);
    return Promise.resolve();
  }

  async flush(showToast = true) {
    clearTimeout(this._debounceTimer);
    this._debounceTimer = null;
    if (!this._dirty) return;
    this._dirty = false;

    this._writeLocal(this.record);

    let syncedCloud = false;
    if (isFirebaseConfigured && db && this.user && !this.user.isLocalGuest && !this.user.isLocalMode) {
      try {
        const ref = doc(db, 'players', this.user.uid);
        await setDoc(ref, this.record, { merge: true });
        syncedCloud = true;
      } catch (err) {
        console.warn('[SaveManager] Firestore write failed — local backup preserved:', err?.message || err);
      }
    }

    if (showToast) {
      this._showSavedToast(syncedCloud ? 'Progress Saved (Cloud)' : 'Progress Saved');
    }
  }
}
