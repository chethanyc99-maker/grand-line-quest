/**
 * AuthUI — Controls the clean Login Screen badge ("Local Save Mode" when offline)
 * and the provider-styled Local Account Picker popup (Google / Facebook) for
 * entering Name + Email or choosing a previously signed-in account.
 */
export class AuthUI {
  constructor(authManager, { onSignedIn, onUpgraded, onError }) {
    this.auth = authManager;
    this.onSignedIn = onSignedIn || null;
    this.onUpgraded = onUpgraded || null;
    this.onError = onError || null;

    this.activeProvider = 'google';
    this.isUpgradeMode = false;

    this.elModeBadge = document.getElementById('auth-mode-badge');
    this.elPicker = document.getElementById('local-auth-picker');
    this.elPickerCard = document.getElementById('local-picker-card');
    this.elPickerBrand = document.getElementById('local-picker-brand');
    this.elPickerTitle = document.getElementById('local-picker-title');
    this.elSavedSection = document.getElementById('local-saved-section');
    this.elSavedList = document.getElementById('local-saved-list');
    this.elForm = document.getElementById('local-auth-form');
    this.elNameInput = document.getElementById('local-auth-name');
    this.elEmailInput = document.getElementById('local-auth-email');
    this.elPickerError = document.getElementById('local-picker-error');
    this.elSubmitBtn = document.getElementById('local-auth-submit');
    this.elCancelBtn = document.getElementById('local-auth-cancel');

    this._updateModeBadge();
    this._bindEvents();
  }

  _updateModeBadge() {
    if (!this.elModeBadge) return;
    if (this.auth.isCloudMode) {
      this.elModeBadge.classList.add('hidden');
    } else {
      this.elModeBadge.textContent = 'Local Save Mode';
      this.elModeBadge.classList.remove('hidden');
    }
  }

  _bindEvents() {
    this.elCancelBtn?.addEventListener('click', () => this.closePicker());
    this.elPicker?.addEventListener('click', (e) => {
      if (e.target === this.elPicker) this.closePicker();
    });

    this.elForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const displayName = this.elNameInput?.value || '';
      const email = this.elEmailInput?.value || '';
      await this._completeLocal(displayName, email);
    });
  }

  openPicker(provider = 'google', isUpgradeMode = false) {
    this.activeProvider = provider;
    this.isUpgradeMode = Boolean(isUpgradeMode);
    if (!this.elPicker) return;

    const isFb = provider === 'facebook';
    this.elPickerCard?.classList.toggle('provider-facebook', isFb);
    this.elPickerCard?.classList.toggle('provider-google', !isFb);

    if (this.elPickerBrand) {
      this.elPickerBrand.textContent = isFb ? 'Facebook' : 'Google';
    }
    if (this.elPickerTitle) {
      this.elPickerTitle.textContent = isUpgradeMode
        ? `Link ${isFb ? 'Facebook' : 'Google'} Account`
        : `Sign in with ${isFb ? 'Facebook' : 'Google'}`;
    }
    if (this.elSubmitBtn) {
      this.elSubmitBtn.textContent = isUpgradeMode ? 'Link & Transfer Progress' : 'Continue';
    }
    if (this.elPickerError) {
      this.elPickerError.classList.add('hidden');
      this.elPickerError.textContent = '';
    }
    if (this.elNameInput) this.elNameInput.value = '';
    if (this.elEmailInput) this.elEmailInput.value = '';

    // Populate previously signed-in saved accounts for quick one-click login
    const saved = this.auth.getSavedLocalAccounts(provider);
    if (this.elSavedSection && this.elSavedList) {
      this.elSavedList.innerHTML = '';
      if (saved.length > 0 && !isUpgradeMode) {
        this.elSavedSection.classList.remove('hidden');
        for (const acc of saved) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'local-saved-item';
          const initial = (acc.displayName || 'P')[0].toUpperCase();
          btn.innerHTML = `
            <span class="local-saved-avatar">${initial}</span>
            <span class="local-saved-meta">
              <strong>${acc.displayName}</strong>
              <small>${acc.email}</small>
            </span>
          `;
          btn.addEventListener('click', async () => {
            await this._completeLocal(acc.displayName, acc.email);
          });
          this.elSavedList.appendChild(btn);
        }
      } else {
        this.elSavedSection.classList.add('hidden');
      }
    }

    this.elPicker.classList.remove('hidden');
    this.elEmailInput?.focus();
  }

  closePicker() {
    this.elPicker?.classList.add('hidden');
  }

  async _completeLocal(displayName, email) {
    let res;
    if (this.isUpgradeMode) {
      res = await this.auth.upgradeGuestAccount(this.activeProvider, { displayName, email });
    } else {
      res = this.auth.loginWithLocalAccount({
        provider: this.activeProvider,
        displayName,
        email
      });
    }

    if (!res?.ok) {
      if (this.elPickerError) {
        this.elPickerError.textContent = res?.error || 'Please enter a valid email.';
        this.elPickerError.classList.remove('hidden');
      }
      return;
    }

    this.closePicker();
    if (this.isUpgradeMode) {
      this.onUpgraded?.(res);
    } else {
      this.onSignedIn?.(res);
    }
  }

  async handleProviderClick(provider) {
    const res =
      provider === 'facebook'
        ? await this.auth.loginWithFacebook()
        : await this.auth.loginWithGoogle();
    if (res?.needsLocalPicker) {
      this.openPicker(provider, false);
      return;
    }
    if (!res?.ok) {
      this.onError?.(res?.error || 'Sign-in failed.');
      return;
    }
    this.onSignedIn?.(res);
  }

  async handleUpgradeClick(provider) {
    const res = await this.auth.upgradeGuestAccount(provider);
    if (res?.needsLocalPicker) {
      this.openPicker(provider, true);
      return;
    }
    if (!res?.ok) {
      this.onError?.(res?.error || 'Could not link account.');
      return;
    }
    this.onUpgraded?.(res);
  }
}
