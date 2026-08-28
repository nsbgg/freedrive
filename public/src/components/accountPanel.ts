/**
 * Account Management Panel
 * Displays user profile and settings, manage connected accounts
 */

import { authManager, type AuthState } from "./auth.js";
import { t } from "../core/i18n.js";
import "./messageToast.js";

export class AccountPanel {
  private panel: HTMLElement | null = null;
  private unsubscribe: (() => void) | null = null;

  constructor() {
    this.createPanel();
    this.subscribeToAuthState();
    this.handleLinkingResult();
    window.addEventListener("languagechange", () => this.applyTranslations());
  }

  /**
   * Create the panel HTML structure
   */
  private createPanel(): void {
    const panel = document.createElement("div");
    panel.id = "account-panel";
    panel.className = "account-panel hidden";
    panel.innerHTML = `
      <div class="account-header">
        <h2>Account</h2>
        <button class="account-close-btn" aria-label="Close">&times;</button>
      </div>

      <div class="account-content">
        <!-- Authenticated View -->
        <div class="account-authenticated" style="display: none;">
          <div class="account-profile">
            <div class="profile-avatar-wrap">
              <button class="profile-avatar-button" type="button" aria-label="${t("accountChangeProfilePicture")}">
                <span class="profile-avatar"></span>
              </button>
              <input class="profile-picture-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden />
              <button class="profile-picture-remove" type="button">${t("accountRemoveProfilePicture")}</button>
            </div>
            <div class="profile-info">
              <h3 class="profile-name"></h3>
              <p class="profile-email"></p>
            </div>
          </div>

          <div class="account-settings-sync">
            <h4 class="account-settings-sync-title">${t("accountSettingsSync")}</h4>
            <p class="account-settings-sync-description">${t("accountSettingsSyncDescription")}</p>
            <ul class="synced-settings">
              <li data-setting="language">
                <span class="setting-label account-language-label">${t("accountLanguage")}</span>
                <span class="setting-value"></span>
              </li>
              <li data-setting="appearance">
                <span class="setting-label account-appearance-label">${t("accountAppearance")}</span>
                <span class="setting-value"></span>
              </li>
              <li data-setting="preferredView">
                <span class="setting-label account-map-style-label">${t("accountMapStyle")}</span>
                <span class="setting-value"></span>
              </li>
              <li data-setting="speedWarningEnabled">
                <span class="setting-label account-speed-warning-label">${t("accountSpeedWarning")}</span>
                <span class="setting-value"></span>
              </li>
              <li data-setting="estimateSpeedLimit">
                <span class="setting-label account-estimate-speed-limit-label">${t("accountEstimateSpeedLimit")}</span>
                <span class="setting-value"></span>
              </li>
              <li data-setting="terrainEnabled">
                <span class="setting-label">3D terrain</span>
                <span class="setting-value"></span>
              </li>
              <li data-setting="buildingsEnabled">
                <span class="setting-label">3D buildings</span>
                <span class="setting-value"></span>
              </li>
              <li data-setting="speedWarningOffsetKmh">
                <span class="setting-label account-speed-warning-offset-label">${t("accountSpeedWarningOffset")}</span>
                <span class="setting-value"></span>
              </li>
              <li data-setting="overpassEndpoint">
                <span class="setting-label account-overpass-endpoint-label">${t("accountOverpassEndpoint")}</span>
                <span class="setting-value"></span>
              </li>
              <li data-setting="overpassAccessClientId">
                <span class="setting-label account-overpass-client-id-label">${t("accountOverpassClientId")}</span>
                <span class="setting-value"></span>
              </li>
              <li data-setting="overpassAccessClientSecret">
                <span class="setting-label account-overpass-client-secret-label">${t("accountOverpassClientSecret")}</span>
                <span class="setting-value">••••••••</span>
              </li>
            </ul>
          </div>

          <div class="account-connected-accounts">
            <h4 class="account-connected-accounts-title">${t("accountConnectedAccounts")}</h4>
            <div class="oauth-providers">
              <button class="oauth-provider-btn google" data-provider="google">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                <span class="provider-status"></span>
              </button>
              <button class="oauth-provider-btn github" data-provider="github">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
                </svg>
                <span class="provider-status"></span>
              </button>
            </div>
          </div>

          <div class="account-actions">
            <button class="account-logout-btn">${t("accountLogout")}</button>
            <button class="account-delete-btn">${t("accountDelete")}</button>
          </div>
          <p class="account-action-error" role="alert" hidden></p>
        </div>

        <!-- Unauthenticated View -->
        <div class="account-unauthenticated">
          <p>Sign in to sync your settings across devices</p>
          <button class="account-login-btn">${t("accountSignIn")}</button>
          <p class="account-info">Your preferences, language, map style, and speed warning settings will be saved securely to your account.</p>
        </div>
      </div>
    `;

    document.body.appendChild(panel);
    this.panel = panel;
    this.attachListeners();
  }

  /**
   * Attach event listeners
   */
  private attachListeners(): void {
    if (!this.panel) return;

    // Close button
    this.panel
      .querySelector(".account-close-btn")
      ?.addEventListener("click", () => this.close());

    const pictureInput = this.panel.querySelector<HTMLInputElement>(
      ".profile-picture-input",
    );
    this.panel
      .querySelector(".profile-avatar-button")
      ?.addEventListener("click", () => pictureInput?.click());
    pictureInput?.addEventListener("change", () => {
      const file = pictureInput.files?.[0];
      if (file) void this.uploadProfilePicture(file);
      pictureInput.value = "";
    });
    this.panel
      .querySelector(".profile-picture-remove")
      ?.addEventListener("click", () => {
        void this.removeProfilePicture();
      });

    // Login button
    this.panel
      .querySelector(".account-login-btn")
      ?.addEventListener("click", () => {
        // Trigger auth modal open (will be handled by main app)
        window.dispatchEvent(new CustomEvent("openAuthModal", { detail: { mode: "login" } }));
        this.close();
      });

    // Logout button
    this.panel
      .querySelector(".account-logout-btn")
      ?.addEventListener("click", async () => {
        await authManager.logout();
        this.close();
      });

    // Delete account button
    this.panel
      .querySelector(".account-delete-btn")
      ?.addEventListener("click", async () => {
        if (!(await this.confirmAccountDeletion())) {
          return;
        }

        const button = this.panel?.querySelector(
          ".account-delete-btn",
        ) as HTMLButtonElement | null;
        if (button) button.disabled = true;

        try {
          await authManager.deleteAccount();
          this.close();
        } catch (error) {
          const errorMessage = this.panel?.querySelector(
            ".account-action-error",
          ) as HTMLElement | null;
          if (errorMessage) {
            errorMessage.textContent =
              (error as Error).message || "Account deletion failed";
            errorMessage.hidden = false;
          }
          if (button) button.disabled = false;
        }
      });

    // OAuth provider buttons
    this.panel.querySelectorAll(".oauth-provider-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const provider = (btn as HTMLElement).getAttribute("data-provider");
        if (provider === "google" || provider === "github") {
          window.location.href = `/api/auth/${provider}?mode=link`;
        }
      });
    });
  }

  private confirmAccountDeletion(): Promise<boolean> {
    const dialog = document.createElement("dialog");
    dialog.className = "account-delete-dialog";
    dialog.innerHTML = `
      <form method="dialog" class="account-delete-dialog-content">
        <h2>${t("accountDeleteTitle")}</h2>
        <p>${t("accountDeleteMessage")}</p>
        <div class="account-delete-dialog-actions">
          <button type="button" value="cancel" class="account-dialog-cancel">${t("accountCancel")}</button>
          <button type="submit" value="delete" class="account-dialog-confirm">${t("accountDeleteConfirm")}</button>
        </div>
      </form>
    `;
    document.body.appendChild(dialog);

    return new Promise((resolve) => {
      const finish = (confirmed: boolean) => {
        dialog.close();
        dialog.remove();
        resolve(confirmed);
      };

      dialog.addEventListener(
        "close",
        () => finish(dialog.returnValue === "delete"),
        { once: true },
      );
      dialog
        .querySelector(".account-dialog-cancel")
        ?.addEventListener("click", () => dialog.close("cancel"));
      dialog.showModal();
    });
  }

  /**
   * Subscribe to auth state changes
   */
  private subscribeToAuthState(): void {
    this.unsubscribe = authManager.subscribe((state: AuthState) => {
      this.updateUI(state);
    });
  }

  /**
   * Update UI based on auth state
   */
  private updateUI(state: AuthState): void {
    if (!this.panel) return;

    const authenticatedView = this.panel.querySelector(".account-authenticated") as HTMLElement;
    const unauthenticatedView = this.panel.querySelector(".account-unauthenticated") as HTMLElement;

    if (state.isAuthenticated && state.user) {
      authenticatedView.style.display = "block";
      unauthenticatedView.style.display = "none";

      // Update profile
      (this.panel.querySelector(".profile-name") as HTMLElement).textContent =
        state.user.displayName;
      (this.panel.querySelector(".profile-email") as HTMLElement).textContent =
        state.user.email;
      this.updateProfileAvatar(state.user);

      // Update settings display
      this.updateSettingsDisplay();
      this.updateConnectedAccounts(state.user);
    } else {
      authenticatedView.style.display = "none";
      unauthenticatedView.style.display = "block";
    }
  }

  private updateProfileAvatar(user: NonNullable<AuthState["user"]>): void {
    const avatar = this.panel?.querySelector<HTMLElement>(".profile-avatar");
    const removeButton = this.panel?.querySelector<HTMLElement>(
      ".profile-picture-remove",
    );
    if (!avatar) return;

    const name = user.displayName.trim() || user.email.split("@")[0] || "?";
    const parts = name.split(/\s+/).filter(Boolean);
    const initials = (parts.length > 1
      ? `${parts[0][0]}${parts[1][0]}`
      : name.slice(0, 2)
    ).toUpperCase();
    let hash = 0;
    for (const character of name) hash = (hash * 31 + character.charCodeAt(0)) | 0;
    const hue = Math.abs(hash) % 360;

    avatar.textContent = user.profilePicture ? "" : initials;
    avatar.style.backgroundImage = user.profilePicture
      ? `url(${user.profilePicture})`
      : `linear-gradient(135deg, hsl(${hue} 65% 45%), hsl(${(hue + 42) % 360} 65% 30%))`;
    avatar.classList.toggle("has-picture", Boolean(user.profilePicture));
    if (removeButton) removeButton.hidden = !user.profilePicture;
  }

  private async uploadProfilePicture(file: File): Promise<void> {
    if (file.size > 1024 * 1024) {
      this.showToast("error", "Profile picture must be smaller than 1 MB");
      return;
    }
    try {
      const picture = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      await authManager.updateProfilePicture(picture);
      this.showToast("success", "Profile picture uploaded successfully");
    } catch (error) {
      this.showToast("error", (error as Error).message || "Profile picture upload failed");
    }
  }

  private async removeProfilePicture(): Promise<void> {
    try {
      await authManager.updateProfilePicture(null);
      this.showToast("success", "Profile picture removed");
    } catch (error) {
      this.showToast("error", (error as Error).message || "Profile picture removal failed");
    }
  }

  private showToast(type: "success" | "info" | "error", message: string): void {
    const toast = document.createElement("message-toast");
    toast.setAttribute("data-type", type);
    toast.setAttribute("title", type[0].toUpperCase() + type.slice(1));
    toast.setAttribute("content", message);
    document.body.appendChild(toast);
  }

  private applyTranslations(): void {
    if (!this.panel) return;

    const setText = (selector: string, key: Parameters<typeof t>[0]) => {
      const root = selector.startsWith(".account-delete-dialog")
        ? document
        : this.panel;
      const element = root?.querySelector<HTMLElement>(selector);
      if (element) element.textContent = t(key);
    };

    setText(".account-logout-btn", "accountLogout");
    setText(".account-delete-btn", "accountDelete");
    setText(".account-login-btn", "accountSignIn");
    setText(".account-delete-dialog h2", "accountDeleteTitle");
    setText(".account-delete-dialog p", "accountDeleteMessage");
    setText(".account-dialog-cancel", "accountCancel");
    setText(".account-dialog-confirm", "accountDeleteConfirm");
    setText(".account-settings-sync-title", "accountSettingsSync");
    setText(
      ".account-settings-sync-description",
      "accountSettingsSyncDescription",
    );
    setText(".account-language-label", "accountLanguage");
    setText(".account-appearance-label", "accountAppearance");
    setText(".account-map-style-label", "accountMapStyle");
    setText(".account-speed-warning-label", "accountSpeedWarning");
    setText(".account-estimate-speed-limit-label", "accountEstimateSpeedLimit");
    setText(".account-speed-warning-offset-label", "accountSpeedWarningOffset");
    setText(".account-overpass-endpoint-label", "accountOverpassEndpoint");
    setText(".account-overpass-client-id-label", "accountOverpassClientId");
    setText(".account-overpass-client-secret-label", "accountOverpassClientSecret");
    setText(".account-connected-accounts-title", "accountConnectedAccounts");
    this.panel
      ?.querySelector(".profile-avatar-button")
      ?.setAttribute("aria-label", t("accountChangeProfilePicture"));
    setText(".profile-picture-remove", "accountRemoveProfilePicture");
    setText(".oauth-provider-btn.connected .provider-status", "accountConnected");
  }

  private handleLinkingResult(): void {
    const provider = new URLSearchParams(window.location.search).get("linked");
    if (provider !== "google" && provider !== "github") return;

    const button = this.panel?.querySelector(
      `.oauth-provider-btn.${provider}`,
    );
    button?.classList.add("connected");
    const status = button?.querySelector<HTMLElement>(".provider-status");
    if (status) status.textContent = t("accountConnected");
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  private updateConnectedAccounts(user: NonNullable<AuthState["user"]>): void {
    for (const provider of ["google", "github"] as const) {
      const button = this.panel?.querySelector(
        `.oauth-provider-btn.${provider}`,
      );
      if (!button) continue;

      const connected = provider === "google" ? user.googleId : user.githubId;
      button.classList.toggle("connected", Boolean(connected));
      const status = button.querySelector<HTMLElement>(".provider-status");
      if (status) status.textContent = connected ? t("accountConnected") : "";
    }
  }

  /**
   * Update settings display
   */
  private updateSettingsDisplay(): void {
    try {
      const accountSettings = window.localStorage.getItem("account_settings");
      if (accountSettings) {
        const settings = JSON.parse(accountSettings);
        const values: Record<string, string> = {
          language: settings.language || "Not set",
          appearance: settings.appearance || "Not set",
          preferredView: settings.preferredView || "Not set",
          speedWarningEnabled: settings.speedWarningEnabled ? "Enabled" : "Disabled",
          estimateSpeedLimit: settings.estimateSpeedLimit ? "Enabled" : "Disabled",
          terrainEnabled: settings.terrainEnabled ? "Enabled" : "Disabled",
          buildingsEnabled: settings.buildingsEnabled ? "Enabled" : "Disabled",
          speedWarningOffsetKmh:
            typeof settings.speedWarningOffsetKmh === "number"
              ? `${settings.speedWarningOffsetKmh} km/h`
              : "Not set",
          overpassEndpoint: settings.overpassEndpoint || "Not set",
          overpassAccessClientId: settings.overpassAccessClientId || "Not set",
          overpassAccessClientSecret: settings.overpassAccessClientSecret
            ? "••••••••"
            : "Not set",
        };

        this.panel?.querySelectorAll<HTMLElement>(".synced-settings li").forEach((item) => {
          const key = item.dataset.setting;
          const value = key ? values[key] : undefined;
          const target = item.querySelector<HTMLElement>(".setting-value");
          if (target && value !== undefined) target.textContent = value;
        });
      }
    } catch (error) {
      console.error("Failed to update settings display:", error);
    }
  }

  /**
   * Open the panel
   */
  open(): void {
    this.panel?.classList.remove("hidden");
    if (authManager.getState().isAuthenticated) {
      void authManager.syncSettingsFromAccount();
    }
  }

  /**
   * Close the panel
   */
  close(): void {
    this.panel?.classList.add("hidden");
  }

  /**
   * Toggle the panel
   */
  toggle(): void {
    if (this.panel?.classList.contains("hidden")) {
      this.open();
    } else {
      this.close();
    }
  }

  /**
   * Destroy and cleanup
   */
  destroy(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
    }
    this.panel?.remove();
  }
}

// Export singleton instance
export const accountPanel = new AccountPanel();
