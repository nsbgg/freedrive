/**
 * Authentication API routes
 * Handles user registration, login, OAuth, passkeys, and account management
 */

import { Router, Request, Response, NextFunction } from "express";
import crypto from "crypto";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import * as auth from "./auth.js";
import * as db from "./database.js";
import * as helper from "./helper.js";
import { recordSecurityEvent } from "./securityMonitoring.js";

const router = Router();

const rateLimitHandler = (req: Request, res: Response): void => {
  recordSecurityEvent("security.rate_limit.denied", req, { status: 429 });
  res.status(429).json({ error: "Too many requests. Please try again later." });
};
const loginRateLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, handler: rateLimitHandler });
const registerRateLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: "draft-8", legacyHeaders: false, handler: rateLimitHandler });
const refreshRateLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false, handler: rateLimitHandler });
const oauthRateLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, handler: rateLimitHandler });

const registerSchema = z.object({
  email: z.string().email().max(254),
  password: z.string(),
  displayName: z.string().trim().min(2).max(120),
});
const loginSchema = z.object({ email: z.string().email().max(254), password: z.string().min(1) });

const jwtSecret = process.env.JWT_SECRET as string | undefined;
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must be configured with at least 32 characters");
}
const configuredJwtSecret: string = jwtSecret;
const appUrl = process.env.APP_URL || "http://localhost:2001";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
};

function setAuthCookies(res: Response, tokens: auth.AuthToken): void {
  res.cookie("authToken", tokens.accessToken, {
    ...cookieOptions,
    maxAge: tokens.expiresIn * 1000,
  });
  res.cookie("refreshToken", tokens.refreshToken, {
    ...cookieOptions,
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

// OAuth configuration (set via environment variables)
const googleOAuth: auth.OAuthProvider = {
  clientId: process.env.GOOGLE_CLIENT_ID || "",
  clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  redirectUri: `${appUrl}/api/auth/google/callback`,
  tokenEndpoint: "https://oauth2.googleapis.com/token",
  userInfoEndpoint: "https://www.googleapis.com/oauth2/v2/userinfo",
};

const githubOAuth: auth.OAuthProvider = {
  clientId: process.env.GITHUB_CLIENT_ID || "",
  clientSecret: process.env.GITHUB_CLIENT_SECRET || "",
  redirectUri: `${appUrl}/api/auth/github/callback`,
  tokenEndpoint: "https://github.com/login/oauth/access_token",
  userInfoEndpoint: "https://api.github.com/user",
};

/**
 * Middleware to verify JWT token from Authorization header or cookie
 */
export async function authMiddleware(
  req: Request & { user?: auth.AuthSession },
  res: Response,
  next: () => void,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7)
      : null;
    const cookieToken = req.cookies?.authToken;
    const verifyToken = token || cookieToken;

    if (!verifyToken) {
      next();
      return;
    }

    const session = await auth.verifyAuthToken(verifyToken, configuredJwtSecret);
    if (session) {
      req.user = session;
    }
    next();
  } catch (error) {
    next();
  }
}

/**
 * Register a new user with email/password
 * POST /api/auth/register
 */
router.post("/register", registerRateLimit, async (req: Request, res: Response) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid registration data" });
      return;
    }
    const { email, password, displayName } = parsed.data;

    // Validation
    if (!auth.isValidEmail(email)) {
      res.status(400).json({ error: "Invalid email address" });
      return;
    }

    if (!displayName || displayName.trim().length < 2) {
      res
        .status(400)
        .json({ error: "Display name must be at least 2 characters" });
      return;
    }

    const passwordValidation = auth.validatePassword(password);
    if (!passwordValidation.valid) {
      res.status(400).json({
        error: "Password does not meet requirements",
        details: passwordValidation.errors,
      });
      return;
    }

    // Check if email already exists
    const existingUser = db.getUserByEmail(email);
    if (existingUser) {
      res.status(409).json({ error: "Email already registered" });
      return;
    }

    // Create user
    const userId = crypto.randomUUID();
    const user = await db.createUser(
      userId,
      email,
      displayName.trim(),
      password,
    );

    // Generate tokens
    const tokens = await auth.generateAuthToken(
      user.id,
      user.email,
      user.displayName,
      configuredJwtSecret,
    );
    db.storeRefreshToken(user.id, tokens.refreshToken);
    setAuthCookies(res, tokens);

    res.status(201).json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
      },
      expiresIn: tokens.expiresIn,
    });
    recordSecurityEvent("auth.register.success", req);
  } catch (error) {
    helper.nodeLog(`Register error: ${String(error)}`, helper.colors.fg.red);
    res.status(500).json({ error: "Registration failed" });
  }
});

/**
 * Login with email/password
 * POST /api/auth/login
 */
router.post("/login", loginRateLimit, async (req: Request, res: Response) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Email and password required" });
      return;
    }
    const { email, password } = parsed.data;

    const user = db.getUserByEmail(email);
    if (!user) {
      recordSecurityEvent("auth.login.failure", req, { reason: "invalid_credentials" });
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const isValid = await db.verifyPassword(user.id, password);
    if (!isValid) {
      recordSecurityEvent("auth.login.failure", req, { reason: "invalid_credentials" });
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    // Generate tokens
    const tokens = await auth.generateAuthToken(
      user.id,
      user.email,
      user.displayName,
      configuredJwtSecret,
    );
    db.storeRefreshToken(user.id, tokens.refreshToken);

    // Set secure cookie
    setAuthCookies(res, tokens);

    res.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
      },
      expiresIn: tokens.expiresIn,
    });
    recordSecurityEvent("auth.login.success", req, { userId: user.id });
  } catch (error) {
    helper.nodeLog(`Login error: ${String(error)}`, helper.colors.fg.red);
    res.status(500).json({ error: "Login failed" });
  }
});

/**
 * Logout user
 * POST /api/auth/logout
 */
router.post(
  "/logout",
  authMiddleware,
  (req: Request & { user?: auth.AuthSession }, res: Response) => {
    const refreshToken = req.cookies?.refreshToken;
    if (refreshToken) db.revokeRefreshToken(refreshToken);
    res.clearCookie("authToken", cookieOptions);
    res.clearCookie("refreshToken", cookieOptions);
    recordSecurityEvent("auth.logout", req, { userId: req.user?.userId });
    res.json({ success: true });
  },
);

/**
 * Refresh access token
 * POST /api/auth/refresh
 */
router.post("/refresh", refreshRateLimit, async (req: Request, res: Response) => {
  try {
    const refreshToken = req.cookies?.refreshToken;

    if (!refreshToken) {
      recordSecurityEvent("auth.refresh.failure", req, { reason: "missing_token" });
      res.status(400).json({ error: "Refresh token required" });
      return;
    }

    const userId = db.verifyRefreshToken(refreshToken);
    if (!userId) {
      recordSecurityEvent("auth.refresh.failure", req, { reason: "invalid_token" });
      res.status(401).json({ error: "Invalid or expired refresh token" });
      return;
    }

    const user = db.getUserById(userId);
    if (!user) {
      recordSecurityEvent("auth.refresh.failure", req, { reason: "user_not_found" });
      res.status(401).json({ error: "User not found" });
      return;
    }

    // Generate new tokens
    const tokens = await auth.generateAuthToken(
      user.id,
      user.email,
      user.displayName,
      configuredJwtSecret,
    );
    db.storeRefreshToken(user.id, tokens.refreshToken);

    setAuthCookies(res, tokens);

    res.json({
      expiresIn: tokens.expiresIn,
    });
    recordSecurityEvent("auth.refresh.success", req, { userId: user.id });
  } catch (error) {
    helper.nodeLog(`Refresh error: ${String(error)}`, helper.colors.fg.red);
    res.status(500).json({ error: "Token refresh failed" });
  }
});

/**
 * Initiate Google OAuth login
 * GET /api/auth/google
 */
router.get(
  "/google",
  oauthRateLimit,
  authMiddleware,
  (req: Request & { user?: auth.AuthSession }, res: Response) => {
  if (!googleOAuth.clientId || !googleOAuth.clientSecret) {
    res.status(503).json({ error: "Google OAuth is not configured" });
    return;
  }

  const isLinking = req.query.mode === "link";
  if (isLinking && !req.user) {
    res.status(401).json({ error: "You must be logged in to link Google" });
    return;
  }

  const state = auth.generateRandomString();
  const params = new URLSearchParams({
    client_id: googleOAuth.clientId,
    redirect_uri: googleOAuth.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
  });

  res.cookie("oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600000, // 10 minutes
  });
  res.cookie("oauth_link", isLinking ? "1" : "0", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600000,
  });

  res.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
  );
  },
);

/**
 * Google OAuth callback
 * GET /api/auth/google/callback
 */
router.get(
  "/google/callback",
  authMiddleware,
  async (req: Request & { user?: auth.AuthSession }, res: Response) => {
  try {
    const { code, state } = req.query;
    const savedState = req.cookies?.oauth_state;

    if (!code || !state || state !== savedState) {
      res.status(400).json({ error: "Invalid OAuth state" });
      return;
    }

    // Exchange code for token
    const tokenResponse = await fetch(googleOAuth.tokenEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: String(code),
        client_id: googleOAuth.clientId,
        client_secret: googleOAuth.clientSecret,
        redirect_uri: googleOAuth.redirectUri,
        grant_type: "authorization_code",
      }).toString(),
    });

    const tokenData = (await tokenResponse.json()) as any;
    if (!tokenData.access_token) {
      res.status(400).json({ error: "Failed to obtain access token" });
      return;
    }

    // Get user info
    const userResponse = await fetch(googleOAuth.userInfoEndpoint, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const googleUser = (await userResponse.json()) as any;

    if (googleUser.verified_email !== true) {
      res.status(400).json({ error: "Google account email is not verified" });
      return;
    }

    const isLinking = req.cookies?.oauth_link === "1";
    if (isLinking) {
      if (!req.user) {
        res.status(401).json({ error: "Login session required for linking" });
        return;
      }
      const linkedUser = db.getUserById(req.user.userId);
      const existingUser = db.getUserByGoogleId(String(googleUser.id));
      if (!linkedUser) {
        res.status(401).json({ error: "User account not found" });
        return;
      }
      if (existingUser && existingUser.id !== linkedUser.id) {
        res.status(409).json({ error: "Google account is linked to another user" });
        return;
      }
      db.linkOAuthProvider(linkedUser.id, "google", String(googleUser.id));
      db.storeOAuthToken(
        linkedUser.id,
        "google",
        tokenData.access_token,
        tokenData.refresh_token,
        tokenData.expires_in,
      );
      res.clearCookie("oauth_state");
      res.clearCookie("oauth_link");
      res.redirect("/?linked=google");
      return;
    }

    // Find or create user
    let user = db.getUserByGoogleId(googleUser.id);
    if (!user) {
      user = db.getUserByEmail(googleUser.email);
      if (!user) {
        const userId = crypto.randomUUID();
        user = await db.createUser(
          userId,
          googleUser.email,
          googleUser.name || googleUser.email.split("@")[0],
        );
      }
      db.linkOAuthProvider(user.id, "google", googleUser.id);
    }

    // Store OAuth token
    db.storeOAuthToken(
      user.id,
      "google",
      tokenData.access_token,
      tokenData.refresh_token,
      tokenData.expires_in,
    );

    // Generate auth tokens
    const tokens = await auth.generateAuthToken(
      user.id,
      user.email,
      user.displayName,
      configuredJwtSecret,
    );
    db.storeRefreshToken(user.id, tokens.refreshToken);
    setAuthCookies(res, tokens);

    res.clearCookie("oauth_state");
    res.clearCookie("oauth_link");
    res.redirect("/");
  } catch (error) {
    recordSecurityEvent("auth.oauth.failure", req, { provider: "google" });
    helper.nodeLog(
      `Google OAuth callback error: ${String(error)}`,
      helper.colors.fg.red,
    );
    res.status(500).json({ error: "OAuth callback failed" });
  }
  },
);

/**
 * Initiate GitHub OAuth login
 * GET /api/auth/github
 */
router.get(
  "/github",
  oauthRateLimit,
  authMiddleware,
  (req: Request & { user?: auth.AuthSession }, res: Response) => {
  if (!githubOAuth.clientId || !githubOAuth.clientSecret) {
    res.status(503).json({ error: "GitHub OAuth is not configured" });
    return;
  }

  const isLinking = req.query.mode === "link";
  if (isLinking && !req.user) {
    res.status(401).json({ error: "You must be logged in to link GitHub" });
    return;
  }

  const state = auth.generateRandomString();
  const params = new URLSearchParams({
    client_id: githubOAuth.clientId,
    redirect_uri: githubOAuth.redirectUri,
    scope: "user:email",
    state,
  });

  res.cookie("oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600000,
  });
  res.cookie("oauth_link", isLinking ? "1" : "0", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600000,
  });

  res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
  },
);

/**
 * GitHub OAuth callback
 * GET /api/auth/github/callback
 */
router.get(
  "/github/callback",
  authMiddleware,
  async (req: Request & { user?: auth.AuthSession }, res: Response) => {
  try {
    const { code, state } = req.query;
    const savedState = req.cookies?.oauth_state;

    if (!code || !state || state !== savedState) {
      res.status(400).json({ error: "Invalid OAuth state" });
      return;
    }

    // Exchange code for token
    const tokenResponse = await fetch(githubOAuth.tokenEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id: githubOAuth.clientId,
        client_secret: githubOAuth.clientSecret,
        code,
        redirect_uri: githubOAuth.redirectUri,
      }),
    });

    const tokenData = (await tokenResponse.json()) as any;
    if (!tokenData.access_token) {
      res.status(400).json({ error: "Failed to obtain access token" });
      return;
    }

    // Get user info
    const userResponse = await fetch(githubOAuth.userInfoEndpoint, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const githubUser = (await userResponse.json()) as any;
    let githubEmail = githubUser.email as string | null | undefined;

    // GitHub omits the email from /user when it is private.
    if (!githubEmail) {
      const emailsResponse = await fetch("https://api.github.com/user/emails", {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${tokenData.access_token}`,
          "X-GitHub-Api-Version": "2022-11-28",
        },
      });
      const emails = (await emailsResponse.json()) as Array<{
        email?: string;
        primary?: boolean;
        verified?: boolean;
      }>;
      githubEmail =
        emails.find((email) => email.primary && email.verified)?.email ||
        emails.find((email) => email.verified)?.email;
    }

    if (!githubEmail) {
      res.status(400).json({ error: "GitHub account has no verified email" });
      return;
    }

    const isLinking = req.cookies?.oauth_link === "1";
    if (isLinking) {
      if (!req.user) {
        res.status(401).json({ error: "Login session required for linking" });
        return;
      }
      const linkedUser = db.getUserById(req.user.userId);
      const existingUser = db.getUserByGithubId(String(githubUser.id));
      if (!linkedUser) {
        res.status(401).json({ error: "User account not found" });
        return;
      }
      if (existingUser && existingUser.id !== linkedUser.id) {
        res.status(409).json({ error: "GitHub account is linked to another user" });
        return;
      }
      db.linkOAuthProvider(linkedUser.id, "github", String(githubUser.id));
      db.storeOAuthToken(linkedUser.id, "github", tokenData.access_token);
      res.clearCookie("oauth_state");
      res.clearCookie("oauth_link");
      res.redirect("/?linked=github");
      return;
    }

    // Find or create user
    let user = db.getUserByGithubId(String(githubUser.id));
    if (!user) {
      user = db.getUserByEmail(githubEmail);
      if (!user) {
        const userId = crypto.randomUUID();
        user = await db.createUser(
          userId,
          githubEmail,
          githubUser.name || githubUser.login,
        );
      }
      db.linkOAuthProvider(user.id, "github", String(githubUser.id));
    }

    // Store OAuth token
    db.storeOAuthToken(user.id, "github", tokenData.access_token);

    // Generate auth tokens
    const tokens = await auth.generateAuthToken(
      user.id,
      user.email,
      user.displayName,
      configuredJwtSecret,
    );
    db.storeRefreshToken(user.id, tokens.refreshToken);
    setAuthCookies(res, tokens);

    res.clearCookie("oauth_state");
    res.clearCookie("oauth_link");
    res.redirect("/");
  } catch (error) {
    recordSecurityEvent("auth.oauth.failure", req, { provider: "github" });
    helper.nodeLog(
      `GitHub OAuth callback error: ${String(error)}`,
      helper.colors.fg.red,
    );
    res.status(500).json({ error: "OAuth callback failed" });
  }
  },
);

/**
 * Get current user profile
 * GET /api/auth/profile
 */
router.get(
  "/profile",
  authMiddleware,
  (req: Request & { user?: auth.AuthSession }, res: Response) => {
    if (!req.user) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }

    const user = db.getUserById(req.user.userId);
    const settings = db.getUserSettings(req.user.userId);

    res.json({
      user,
      settings,
    });
  },
);

/** Update or remove the authenticated user's profile picture. */
router.patch(
  "/profile",
  authMiddleware,
  (req: Request & { user?: auth.AuthSession }, res: Response) => {
    if (!req.user) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }

    const { profilePicture } = req.body as { profilePicture?: unknown };
    if (profilePicture !== null && typeof profilePicture !== "string") {
      res.status(400).json({ error: "Invalid profile picture" });
      return;
    }
    if (
      typeof profilePicture === "string" &&
      (!/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(
        profilePicture,
      ) || profilePicture.length > 1_400_000)
    ) {
      res.status(400).json({ error: "Profile picture must be a supported image under 1 MB" });
      return;
    }

    db.updateProfilePicture(req.user.userId, profilePicture ?? null);
    res.json({ user: db.getUserById(req.user.userId) });
  },
);

/**
 * Permanently delete the authenticated account
 * DELETE /api/auth/account
 */
router.delete(
  "/account",
  authMiddleware,
  (req: Request & { user?: auth.AuthSession }, res: Response) => {
    if (!req.user) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }

    db.deleteUser(req.user.userId);
    res.clearCookie("authToken");
    res.clearCookie("refreshToken");
    res.status(204).send();
  },
);

/**
 * Update user settings
 * PATCH /api/auth/settings
 */
router.patch(
  "/settings",
  authMiddleware,
  (req: Request & { user?: auth.AuthSession }, res: Response) => {
    if (!req.user) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }

    db.updateUserSettings(req.user.userId, req.body);
    const settings = db.getUserSettings(req.user.userId);

    res.json({ settings });
  },
);

export { router as authRouter };
