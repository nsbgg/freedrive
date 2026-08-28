/**
 * Frontend Authentication Module
 * Handles token storage, login state, and settings sync
 */

export interface AuthState {
  isAuthenticated: boolean;
  user?: {
    id: string;
    email: string;
    displayName: string;
    googleId?: string | null;
    githubId?: string | null;
    profilePicture?: string | null;
  };
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
}

async function getApiError(response: Response, fallback: string): Promise<string> {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const data = (await response.json()) as { error?: string };
    return data.error || fallback;
  }

  const text = await response.text();
  if (text.trimStart().toLowerCase().startsWith("<!doctype")) {
    return `${fallback}: the server returned an HTML page instead of an API response. Restart the backend and open the app from the backend URL.`;
  }
  return text.trim() || fallback;
}

class AuthManager {
  private state: AuthState = {
    isAuthenticated: false,
  };

  private listeners: Array<(state: AuthState) => void> = [];
  private settingsSyncQueue: Promise<void> = Promise.resolve();

  constructor() {
    this.restoreSession();
  }

  /**
   * Restore session from storage
   */
  private restoreSession(): void {
    try {
      // Keep the auth state available after a page/tab restart. The server
      // remains the source of truth for linked OAuth providers.
      const stored =
        window.localStorage.getItem("auth_session") ??
        window.sessionStorage.getItem("auth_session");
      if (stored) {
        const data = JSON.parse(stored) as AuthState;
        if (data.expiresAt && data.expiresAt > Date.now()) {
          // Migrate old sessions without retaining browser-readable tokens.
          this.state = {
            isAuthenticated: true,
            user: data.user,
            expiresAt: data.expiresAt,
          };
          this.saveSession();
          this.notify();
        } else {
          this.clearSession();
        }
      }
    } catch (error) {
      console.error("Failed to restore auth session:", error);
    }
  }

  /**
   * Save session to storage
   */
  private saveSession(): void {
    try {
      if (this.state.isAuthenticated) {
        window.localStorage.setItem(
          "auth_session",
          JSON.stringify({
            isAuthenticated: true,
            user: this.state.user,
            expiresAt: this.state.expiresAt,
          }),
        );
      }
    } catch (error) {
      console.error("Failed to save auth session:", error);
    }
  }

  /**
   * Clear session from storage
   */
  private clearSession(): void {
    window.localStorage.removeItem("auth_session");
    // Remove sessions written by older versions.
    window.sessionStorage.removeItem("auth_session");
  }

  /**
   * Notify listeners of state changes
   */
  private notify(): void {
    this.listeners.forEach((listener) => listener(this.state));
  }

  /**
   * Subscribe to auth state changes
   */
  subscribe(listener: (state: AuthState) => void): () => void {
    this.listeners.push(listener);
    listener(this.state); // Immediately call with current state
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  /**
   * Register with email/password
   */
  async register(
    email: string,
    password: string,
    displayName: string,
  ): Promise<void> {
    const response = await fetch("/api/auth/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...this.getCsrfHeader(),
      },
      body: JSON.stringify({ email, password, displayName }),
      credentials: "include",
    });

    if (!response.ok) {
      throw new Error(await getApiError(response, "Registration failed"));
    }

    const data = (await response.json()) as any;
    this.setAuthState(data.user, data.expiresIn);
  }

  /**
   * Login with email/password
   */
  async login(email: string, password: string): Promise<void> {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...this.getCsrfHeader(),
      },
      body: JSON.stringify({ email, password }),
      credentials: "include",
    });

    if (!response.ok) {
      throw new Error(await getApiError(response, "Login failed"));
    }

    const data = (await response.json()) as any;
    this.setAuthState(data.user, data.expiresIn);
    
    // Fetch and apply account settings
    await this.syncSettingsFromAccount();
  }

  /**
   * Logout
   */
  async logout(): Promise<void> {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: this.getCsrfHeader(),
        credentials: "include",
      });
    } catch (error) {
      console.warn("Logout request failed:", error);
    }

    this.state = { isAuthenticated: false };
    this.clearSession();
    this.notify();
  }

  /** Permanently delete the current account. */
  async deleteAccount(): Promise<void> {
    const response = await fetch("/api/auth/account", {
      method: "DELETE",
      headers: { ...this.getAuthHeader(), ...this.getCsrfHeader() },
      credentials: "include",
    });

    if (!response.ok) {
      throw new Error(await getApiError(response, "Account deletion failed"));
    }

    this.state = { isAuthenticated: false };
    this.clearSession();
    window.localStorage.removeItem("account_settings");
    this.notify();
  }

  /** Upload or remove the current user's profile picture. */
  async updateProfilePicture(profilePicture: string | null): Promise<void> {
    const response = await fetch("/api/auth/profile", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...this.getAuthHeader(),
        ...this.getCsrfHeader(),
      },
      body: JSON.stringify({ profilePicture }),
      credentials: "include",
    });

    if (!response.ok) {
      throw new Error(await getApiError(response, "Profile picture update failed"));
    }

    const data = (await response.json()) as { user?: AuthState["user"] };
    if (data.user) {
      this.state.user = data.user;
      this.saveSession();
      this.notify();
    }
  }

  /**
   * Refresh access token
   */
  async refreshToken(): Promise<boolean> {
    if (!this.state.isAuthenticated) {
      return false;
    }

    try {
      const response = await fetch("/api/auth/refresh", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...this.getCsrfHeader(),
        },
        credentials: "include",
      });

      if (!response.ok) {
        return false;
      }

      const data = (await response.json()) as any;
      this.state.expiresAt = Date.now() + data.expiresIn * 1000;
      this.saveSession();
      this.notify();
      return true;
    } catch (error) {
      console.error("Token refresh failed:", error);
      return false;
    }
  }

  /**
   * Get authorization header for API requests
   */
  getAuthHeader(): { Authorization: string } | {} {
    if (!this.state.accessToken) {
      return {};
    }
    return { Authorization: `Bearer ${this.state.accessToken}` };
  }

  /** Return the same-origin CSRF cookie as a request header. */
  getCsrfHeader(): { "X-CSRF-Token": string } | {} {
    const cookie = document.cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("csrfToken="));
    const token = cookie?.slice("csrfToken=".length);
    return token ? { "X-CSRF-Token": decodeURIComponent(token) } : {};
  }

  /**
   * Set auth state
   */
  private setAuthState(
    user: any,
    expiresIn: number,
  ): void {
    this.state = {
      isAuthenticated: true,
      user,
      expiresAt: Date.now() + expiresIn * 1000,
    };
    this.saveSession();
    this.notify();
  }

  /**
   * Sync settings from account
   */
  async syncSettingsFromAccount(): Promise<Record<string, any> | null> {
    try {
      const response = await fetch("/api/auth/profile", {
        headers: this.getAuthHeader(),
        credentials: "include",
      });

      if (!response.ok) {
        if (response.status === 401) {
          this.state = { isAuthenticated: false };
          this.clearSession();
          this.notify();
          // Remove an invalid/stale httpOnly cookie as well. Otherwise the
          // browser would send it again on every page load.
          void fetch("/api/auth/logout", {
            method: "POST",
            headers: this.getCsrfHeader(),
            credentials: "include",
          }).catch(() => undefined);
          return null;
        }
        throw new Error(`Failed to fetch profile (${response.status})`);
      }

      const data = (await response.json()) as any;
      if (data.user) {
        this.state.isAuthenticated = true;
        this.state.user = data.user;
        this.state.expiresAt ??= Date.now() + 24 * 60 * 60 * 1000;
        this.saveSession();
      }
      if (data.settings) {
        // Store account settings to localStorage to merge with app state
        window.localStorage.setItem(
          "account_settings",
          JSON.stringify(data.settings),
        );
        this.notify();
        return data.settings;
      }
      this.notify();
    } catch (error) {
      console.error("Failed to sync settings from account:", error);
    }
    return null;
  }

  /**
   * Sync settings to account
   */
  async syncSettingsToAccount(settings: Record<string, any>): Promise<void> {
    if (!this.state.isAuthenticated) {
      return;
    }

    // Queue complete snapshots so quick changes cannot overwrite a newer
    // account state with an older request that finishes later.
    const snapshot = JSON.parse(JSON.stringify(settings)) as Record<string, any>;
    this.settingsSyncQueue = this.settingsSyncQueue.then(async () => {
      try {
        const response = await fetch("/api/auth/settings", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...this.getAuthHeader(),
            ...this.getCsrfHeader(),
          },
          body: JSON.stringify(snapshot),
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error("Failed to update settings");
        }
      } catch (error) {
        console.error("Failed to sync settings to account:", error);
      }
    });
    await this.settingsSyncQueue;
  }

  /**
   * Get current auth state
   */
  getState(): AuthState {
    return { ...this.state };
  }

  /**
   * Check if token needs refresh
   */
  needsRefresh(): boolean {
    if (!this.state.expiresAt) {
      return false;
    }
    // Refresh if less than 5 minutes remaining
    return this.state.expiresAt - Date.now() < 300000;
  }

  /**
   * Handle OAuth redirect with token in URL
   */
  handleOAuthRedirect(): void {
    const urlParams = new URLSearchParams(window.location.search);
    if (!urlParams.has("token") && !urlParams.has("refreshToken")) return;

    // Remove legacy OAuth token parameters without ever storing them.
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  /** Restore authentication from the httpOnly auth cookie after OAuth redirect. */
  async restoreFromCookie(): Promise<Record<string, any> | null> {
    return this.syncSettingsFromAccount();
  }
}

// Export singleton instance
export const authManager = new AuthManager();
