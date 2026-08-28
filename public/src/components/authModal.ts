/**
 * Authentication Modal UI Component
 * Handles login, registration, and OAuth
 */

import { authManager } from "./auth.js";
import { t } from "../core/i18n.js";

type AuthMode = "login" | "register" | "oauth-select";

interface PasswordValidation {
  hasMinLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumbers: boolean;
  hasSpecialChars: boolean;
}

export class AuthModal {
  private mode: AuthMode = "login";
  private modal: HTMLDialogElement | null = null;
  private isVisible = false;
  private isLoading = false;

  constructor() {
    this.createModal();
    this.attachListeners();
  }

  /**
   * Create the modal HTML structure
   */
  private createModal(): void {
    const modal = document.createElement("dialog");
    modal.id = "auth-modal";
    modal.className = "auth-modal";
    modal.innerHTML = `
      <div class="auth-modal-content">
        <button class="auth-modal-close" aria-label="Close">&times;</button>
        
        <!-- Login Form -->
        <div class="auth-form auth-login-form" style="display: none;">
          <h2>${t("authLoginTitle")}</h2>
          <form id="login-form">
            <div class="form-group">
              <label for="login-email">${t("authEmail")}</label>
              <input type="email" id="login-email" name="email" required placeholder="your@email.com" />
            </div>
            <div class="form-group">
              <label for="login-password">${t("authPassword")}</label>
              <input type="password" id="login-password" name="password" required placeholder="••••••••" />
            </div>
            <button type="submit" class="auth-submit-btn">${t("authLogin")}</button>
          </form>
          <div class="auth-divider">or</div>
          <div class="auth-oauth-buttons">
            <button type="button" class="auth-oauth-btn google-btn" data-provider="google">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="1"/><path d="M19.07 4.93L16 8m-8 0L4.93 4.93M4.93 19.07L8 16m8 0l3.07 3.07"/>
              </svg>
              Continue with Google
            </button>
            <button type="button" class="auth-oauth-btn github-btn" data-provider="github">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v 3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
              </svg>
              Continue with GitHub
            </button>
          </div>
          <p class="auth-toggle"><a href="#" class="auth-link" data-mode="register">${t("authSignUpPrompt")}</a></p>
        </div>

        <!-- Register Form -->
        <div class="auth-form auth-register-form" style="display: none;">
          <h2>${t("authRegisterTitle")}</h2>
          <form id="register-form">
            <div class="form-group">
              <label for="register-name">${t("authDisplayName")}</label>
              <input type="text" id="register-name" name="displayName" required placeholder="Your Name" />
            </div>
            <div class="form-group">
              <label for="register-email">${t("authEmail")}</label>
              <input type="email" id="register-email" name="email" required placeholder="your@email.com" />
            </div>
            <div class="form-group">
              <label for="register-password">${t("authPassword")}</label>
              <input type="password" id="register-password" name="password" required placeholder="••••••••" />
              <div class="password-requirements">
                <p>Password must include:</p>
                <ul id="password-checklist">
                  <li data-check="minLength">✓ At least 12 characters</li>
                  <li data-check="uppercase">✓ Uppercase letters (A-Z)</li>
                  <li data-check="lowercase">✓ Lowercase letters (a-z)</li>
                  <li data-check="numbers">✓ Numbers (0-9)</li>
                  <li data-check="specialChars">✓ Special characters (!@#$%...)</li>
                </ul>
              </div>
            </div>
            <button type="submit" class="auth-submit-btn" disabled>${t("authCreateAccount")}</button>
          </form>
          <div class="auth-divider">or</div>
          <p class="auth-toggle"><a href="#" class="auth-link" data-mode="login">${t("authLoginPrompt")}</a></p>
        </div>

        <!-- Error Messages -->
        <div id="auth-error" class="auth-error" style="display: none;"></div>
        <div id="auth-success" class="auth-success" style="display: none;"></div>
      </div>
    `;

    document.body.appendChild(modal);
    this.modal = modal;
  }

  /**
   * Attach event listeners
   */
  private attachListeners(): void {
    if (!this.modal) return;

    // Close button
    this.modal
      .querySelector(".auth-modal-close")
      ?.addEventListener("click", () => this.close());

    // Backdrop click
    this.modal.addEventListener("click", (e) => {
      if (e.target === this.modal) {
        this.close();
      }
    });

    // Mode toggle links
    this.modal.querySelectorAll(".auth-link").forEach((link) => {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        const newMode = (e.target as HTMLElement).getAttribute(
          "data-mode",
        ) as AuthMode;
        this.switchMode(newMode);
      });
    });

    // Login form
    const loginForm = this.modal.querySelector(
      "#login-form",
    ) as HTMLFormElement;
    if (loginForm) {
      loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const formData = new FormData(loginForm);
        await this.handleLogin(
          formData.get("email") as string,
          formData.get("password") as string,
        );
      });
    }

    // Register form
    const registerForm = this.modal.querySelector(
      "#register-form",
    ) as HTMLFormElement;
    if (registerForm) {
      registerForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const formData = new FormData(registerForm);
        await this.handleRegister(
          formData.get("email") as string,
          formData.get("password") as string,
          formData.get("displayName") as string,
        );
      });
    }

    // Password validation
    const passwordInput = this.modal.querySelector(
      "#register-password",
    ) as HTMLInputElement;
    if (passwordInput) {
      passwordInput.addEventListener("input", () => {
        this.validatePassword(passwordInput.value);
      });
    }

    // OAuth buttons
    this.modal.querySelectorAll(".auth-oauth-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const provider = (e.currentTarget as HTMLElement).getAttribute(
          "data-provider",
        );
        this.handleOAuthClick(provider as string);
      });
    });
  }

  /**
   * Validate password and update checklist
   */
  private validatePassword(password: string): PasswordValidation {
    const validation: PasswordValidation = {
      hasMinLength: password.length >= 12,
      hasUppercase: /[A-Z]/.test(password),
      hasLowercase: /[a-z]/.test(password),
      hasNumbers: /[0-9]/.test(password),
      hasSpecialChars: /[!@#$%^&*(),.?":{}|<>]/.test(password),
    };

    // Update checklist
    const checklist = this.modal?.querySelector("#password-checklist");
    if (checklist) {
      Object.entries(validation).forEach(([key, isValid]) => {
        const item = checklist.querySelector(
          `[data-check="${key.replace("has", "toLowerCase")}"]`,
        );
        if (item) {
          item.classList.toggle("valid", isValid);
          item.classList.toggle("invalid", !isValid);
        }
      });
    }

    // Enable/disable submit button
    const isAllValid = Object.values(validation).every(Boolean);
    const submitBtn = this.modal?.querySelector(
      "#register-form button[type=submit]",
    ) as HTMLButtonElement;
    if (submitBtn) {
      submitBtn.disabled = !isAllValid;
    }

    return validation;
  }

  /**
   * Handle login submission
   */
  private async handleLogin(email: string, password: string): Promise<void> {
    this.setLoading(true);
    this.clearError();

    try {
      await authManager.login(email, password);
      this.close();
    } catch (error) {
      this.showError((error as Error).message);
    } finally {
      this.setLoading(false);
    }
  }

  /**
   * Handle registration submission
   */
  private async handleRegister(
    email: string,
    password: string,
    displayName: string,
  ): Promise<void> {
    this.setLoading(true);
    this.clearError();

    try {
      await authManager.register(email, password, displayName);
      this.showSuccess(t("authAccountCreated"));
      window.setTimeout(() => this.close(), 1200);
    } catch (error) {
      this.showError((error as Error).message);
    } finally {
      this.setLoading(false);
    }
  }

  /**
   * Handle OAuth button click
   */
  private handleOAuthClick(provider: string): void {
    const mode = this.mode === "login" ? "login" : "register";
    window.location.href = `/api/auth/${provider}?mode=${mode}`;
  }

  /**
   * Switch between login/register modes
   */
  private switchMode(mode: AuthMode): void {
    this.mode = mode;
    const loginForm = this.modal?.querySelector(
      ".auth-login-form",
    ) as HTMLElement;
    const registerForm = this.modal?.querySelector(
      ".auth-register-form",
    ) as HTMLElement;

    if (mode === "login") {
      loginForm.style.display = "block";
      registerForm.style.display = "none";
    } else {
      loginForm.style.display = "none";
      registerForm.style.display = "block";
    }

    this.clearError();
  }

  /**
   * Set loading state
   */
  private setLoading(loading: boolean): void {
    this.isLoading = loading;
    const btn = this.modal?.querySelector(
      ".auth-submit-btn",
    ) as HTMLButtonElement;
    if (btn) {
      btn.disabled = loading;
      btn.textContent = loading
        ? t("authLoading")
        : btn.closest("form")?.id === "register-form"
          ? t("authCreateAccount")
          : t("authLogin");
    }
  }

  /**
   * Show error message
   */
  private showError(message: string): void {
    const errorDiv = this.modal?.querySelector("#auth-error") as HTMLElement;
    if (errorDiv) {
      errorDiv.textContent = message;
      errorDiv.style.display = "block";
    }
  }

  private showSuccess(message: string): void {
    const successDiv = this.modal?.querySelector("#auth-success") as HTMLElement;
    if (successDiv) {
      successDiv.textContent = message;
      successDiv.style.display = "block";
    }
  }

  /**
   * Clear error message
   */
  private clearError(): void {
    const errorDiv = this.modal?.querySelector("#auth-error") as HTMLElement;
    if (errorDiv) {
      errorDiv.style.display = "none";
      errorDiv.textContent = "";
    }
    const successDiv = this.modal?.querySelector("#auth-success") as HTMLElement;
    if (successDiv) {
      successDiv.style.display = "none";
      successDiv.textContent = "";
    }
  }

  /**
   * Open the modal
   */
  open(mode: AuthMode = "login"): void {
    this.mode = mode;
    this.switchMode(mode);
    this.modal?.showModal();
    this.isVisible = true;
  }

  /**
   * Close the modal
   */
  close(): void {
    this.modal?.close();
    this.isVisible = false;
  }

  /**
   * Check if modal is open
   */
  isOpen(): boolean {
    return this.isVisible;
  }
}

// Export singleton instance
export const authModal = new AuthModal();
