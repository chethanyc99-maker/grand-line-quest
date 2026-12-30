import {
  GoogleAuthProvider,
  FacebookAuthProvider,
  signInWithPopup,
  signInAnonymously,
  linkWithPopup,
  signOut,
  onAuthStateChanged as fbOnAuthStateChanged
} from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../config/firebase.js';

const LOCAL_GUEST_KEY = 'grandline_local_guest_profile_v1';
const LOCAL_ACCOUNTS_KEY = 'grandline_local_accounts_v1';
const LOCAL_SESSION_KEY = 'grandline_local_session_v1';

/**
 * Generates a deterministic UID from provider + lowercased email so signing out
 * and signing back in with the same email always restores that exact player's record.
 */
export function makeDeterministicUid(provider, email) {
  const cleanProvider = (provider || 'google').toLowerCase();
  const cleanEmail = (email || '').trim().toLowerCase();
  const input = `${cleanProvider}:${cleanEmail}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  return `local_${cleanProvider}_${hex}`;
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage errors
  }
}

function makeLocalGuest() {
  const existing = readJson(LOCAL_GUEST_KEY, null);
  if (existing?.uid) return existing;
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  const idPart = Math.random().toString(36).slice(2, 10);
  const guest = {
    uid: `guest_${idPart}`,
    displayName: `Guest Pirate #${digits}`,
    email: null,
    photoURL: null,
    provider: 'guest',
    isLocalGuest: true,
    isLocalMode: true
  };
  writeJson(LOCAL_GUEST_KEY, guest);
  return guest;
}

function normalizeFirebaseUser(fbUser) {
  if (!fbUser) return null;
  let provider = 'guest';
  if (!fbUser.isAnonymous && Array.isArray(fbUser.providerData) && fbUser.providerData.length > 0) {
    const pid = fbUser.providerData[0].providerId || '';
    if (pid.includes('google')) provider = 'google';
    else if (pid.includes('facebook')) provider = 'facebook';
  }
  const digits = (fbUser.uid || '0000').slice(-4).toUpperCase();
  return {
    uid: fbUser.uid,
    displayName: fbUser.displayName || (provider === 'guest' ? `Guest Pirate #${digits}` : 'Straw Hat Captain'),
    email: fbUser.email || null,
    photoURL: fbUser.photoURL || null,
    provider,
    isLocalGuest: false,
    isLocalMode: false
  };
}

/**
 * AuthManager — Seamless Dual-Mode Auth:
 * - Cloud Mode (when valid Firebase .env keys exist): Google/Facebook popups + Anonymous + linkWithPopup
 * - Local Account Mode (when .env keys are empty/placeholder): Saved multi-account picker with
 *   deterministic UIDs (provider + email) and full Guest-to-Account record migration
 */
export class AuthManager {
  constructor() {
    this.isCloudMode = Boolean(isFirebaseConfigured && auth);
    this.currentUser = null;
    this._listeners = new Set();
    this._unsubFirebase = null;

    if (this.isCloudMode) {
      this._unsubFirebase = fbOnAuthStateChanged(auth, (fbUser) => {
        if (fbUser) {
          this.currentUser = normalizeFirebaseUser(fbUser);
        } else {
          this.currentUser = readJson(LOCAL_SESSION_KEY, null);
        }
        this._emit();
      });
    } else {
      // Restore returning local session (Google/Facebook/Guest) automatically on reload;
      // onAuthStateChanged() invokes newly registered listeners synchronously with currentUser.
      this.currentUser = readJson(LOCAL_SESSION_KEY, null);
    }
  }

  _setLocalSession(user) {
    try {
      if (user) localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
      else localStorage.removeItem(LOCAL_SESSION_KEY);
    } catch {
      // ignore
    }
  }

  getSavedLocalAccounts(provider = null) {
    const all = readJson(LOCAL_ACCOUNTS_KEY, []);
    if (!Array.isArray(all)) return [];
    if (!provider) return all;
    return all.filter((acc) => acc.provider === provider);
  }

  _upsertLocalAccount(user) {
    const all = this.getSavedLocalAccounts();
    const idx = all.findIndex((a) => a.uid === user.uid);
    const entry = {
      uid: user.uid,
      displayName: user.displayName,
      email: user.email,
      provider: user.provider,
      photoURL: user.photoURL || null,
      lastUsedAt: new Date().toISOString()
    };
    if (idx >= 0) all[idx] = entry;
    else all.unshift(entry);
    writeJson(LOCAL_ACCOUNTS_KEY, all.slice(0, 12));
  }

  _emit() {
    for (const cb of this._listeners) {
      try {
        cb(this.currentUser);
      } catch (err) {
        console.error('[AuthManager] Listener error:', err);
      }
    }
  }

  onAuthStateChanged(callback) {
    this._listeners.add(callback);
    callback(this.currentUser);
    return () => this._listeners.delete(callback);
  }

  async loginWithGoogle() {
    if (!this.isCloudMode) {
      return { ok: false, needsLocalPicker: true, provider: 'google' };
    }
    try {
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      this._setLocalSession(null);
      this.currentUser = normalizeFirebaseUser(cred.user);
      this._emit();
      return { ok: true, user: this.currentUser };
    } catch (err) {
      return { ok: false, error: this._friendlyError(err, 'Google') };
    }
  }

  async loginWithFacebook() {
    if (!this.isCloudMode) {
      return { ok: false, needsLocalPicker: true, provider: 'facebook' };
    }
    try {
      const cred = await signInWithPopup(auth, new FacebookAuthProvider());
      this._setLocalSession(null);
      this.currentUser = normalizeFirebaseUser(cred.user);
      this._emit();
      return { ok: true, user: this.currentUser };
    } catch (err) {
      if (err?.code === 'auth/account-exists-with-different-credential') {
        return {
          ok: false,
          error: 'This email is already registered with Google. Please sign in with Google instead.'
        };
      }
      return { ok: false, error: this._friendlyError(err, 'Facebook') };
    }
  }

  loginWithLocalAccount({ provider = 'google', displayName = '', email = '' }) {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
    const cleanName = (displayName || '').trim() || cleanEmail.split('@')[0];
    const uid = makeDeterministicUid(provider, cleanEmail);
    const user = {
      uid,
      displayName: cleanName,
      email: cleanEmail,
      photoURL: null,
      provider,
      isLocalGuest: false,
      isLocalMode: true
    };
    this._upsertLocalAccount(user);
    this._setLocalSession(user);
    this.currentUser = user;
    this._emit();
    return { ok: true, user };
  }

  async loginAsGuest() {
    if (this.isCloudMode) {
      try {
        const cred = await signInAnonymously(auth);
        this._setLocalSession(null);
        this.currentUser = normalizeFirebaseUser(cred.user);
        this._emit();
        return { ok: true, user: this.currentUser };
      } catch (err) {
        console.warn('[AuthManager] Anonymous auth unavailable — using local Guest:', err?.message || err);
      }
    }
    const guest = makeLocalGuest();
    this._setLocalSession(guest);
    this.currentUser = guest;
    this._emit();
    return { ok: true, user: guest };
  }

  async upgradeGuestAccount(providerName = 'google', localDetails = null) {
    if (this.isCloudMode && auth?.currentUser) {
      const provider =
        providerName === 'facebook' ? new FacebookAuthProvider() : new GoogleAuthProvider();
      try {
        const cred = await linkWithPopup(auth.currentUser, provider);
        this.currentUser = normalizeFirebaseUser(cred.user);
        this._emit();
        return { ok: true, user: this.currentUser };
      } catch (err) {
        if (err?.code === 'auth/account-exists-with-different-credential') {
          return {
            ok: false,
            error: 'That email is already linked to another account. Please sign in directly with Google.'
          };
        }
        return { ok: false, error: this._friendlyError(err, providerName === 'facebook' ? 'Facebook' : 'Google') };
      }
    }

    // Local Mode upgrade: create deterministic account & return oldUid so SaveManager migrates progress!
    if (!localDetails) {
      return { ok: false, needsLocalPicker: true, provider: providerName, isUpgrade: true };
    }
    const oldUid = this.currentUser?.uid || null;
    const res = this.loginWithLocalAccount({
      provider: providerName,
      displayName: localDetails.displayName,
      email: localDetails.email
    });
    if (res.ok) {
      return { ...res, migratedFromUid: oldUid };
    }
    return res;
  }

  async logout() {
    this._setLocalSession(null);
    if (this.isCloudMode && auth) {
      try {
        await signOut(auth);
      } catch (err) {
        console.warn('[AuthManager] signOut error:', err?.message || err);
      }
    }
    this.currentUser = null;
    this._emit();
  }

  _friendlyError(err, label) {
    const code = err?.code || '';
    if (code === 'auth/invalid-api-key' || code === 'auth/api-key-not-valid.-please-pass-a-valid-api-key.') {
      return 'Invalid Firebase API key in .env. Update .env or remove placeholder values to use Local Save Mode.';
    }
    if (code === 'auth/popup-closed-by-user') return `${label} sign-in popup was closed.`;
    if (code === 'auth/popup-blocked') return 'Sign-in popup was blocked by the browser. Please allow popups.';
    if (code === 'auth/unauthorized-domain') return 'Domain not authorized in Firebase Console (add localhost).';
    if (code === 'auth/operation-not-allowed') return `${label} sign-in is not enabled in Firebase Console.`;
    return err?.message || `${label} sign-in failed.`;
  }

  dispose() {
    this._unsubFirebase?.();
    this._listeners.clear();
  }
}
