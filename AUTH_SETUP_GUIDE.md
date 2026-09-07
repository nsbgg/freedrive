# Secure Accounts System - Setup & Integration Guide

This guide explains how to integrate and configure the complete secure accounts system for FreeDrive.

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

The project already includes all necessary dependencies:
- `bcrypt` - Password hashing
- `express` - Backend framework
- `morgan` & `cookie-parser` - Request handling
- `typescript` - Type safety

### 2. Configure Environment Variables

Create a `.env` file in the project root based on `.env.example`:

```bash
# Copy the example
cp .env.example .env

# Edit with your settings
# nano .env  (or use your editor)
```

**Critical Settings:**

```env
# Must be a secure random string (at least 32 characters)
JWT_SECRET=<generate-with-openssl-rand-base64-32>

# Database encryption key
DB_ENCRYPTION_KEY=<secure-random-string>

# For local development
APP_URL=http://localhost:2001
NODE_ENV=development
```

### 3. Generate Secure Keys

```bash
# Generate JWT secret
openssl rand -base64 32

# Generate encryption key
openssl rand -base64 32

# Add these to your .env file
```

### 4. OAuth Setup (Optional but Recommended)

#### Google OAuth:
1. Go to https://console.cloud.google.com
2. Create a new project
3. Enable "Google+ API"
4. Create OAuth 2.0 credentials (Web application)
5. Add authorized redirect URI: `http://localhost:2001/api/auth/google/callback`
6. Copy Client ID and Secret to `.env`:

```env
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
```

#### GitHub OAuth:
1. Go to https://github.com/settings/developers (Developer settings)
2. Click "New OAuth App"
3. Set Authorization callback URL: `http://localhost:2001/api/auth/github/callback`
4. Copy Client ID and Secret to `.env`:

```env
GITHUB_CLIENT_ID=your-app-id
GITHUB_CLIENT_SECRET=your-app-secret
```

### 5. Build and Run

```bash
# Build TypeScript
npm run build

# Start the server
npm start

# Or with live reload
npm run live
```

The app will be available at http://localhost:2001

## Architecture Overview

### Backend Structure

```
src/
├── modules/
│   ├── auth.ts              # Authentication logic
│   ├── authRoutes.ts        # Express routes
│   ├── database.ts          # Data persistence
│   ├── helper.ts            # Utilities
│   └── error.ts             # Error handling
├── app.ts                   # Express app setup
└── server.ts                # Server entry point
```

### Frontend Structure

```
public/src/
├── components/
│   ├── auth.ts              # Auth state management
│   ├── authModal.ts         # Login/register UI
│   └── accountPanel.ts      # Account settings UI
└── main.ts                  # App initialization
```

### Data Storage

```
data/
└── freedrive.sqlite         # SQLite database; sensitive fields are encrypted
```

## API Endpoints

### Authentication

```
POST   /api/auth/register
       Body: { email, password, displayName }
       Response: { user, expiresIn } (tokens are issued as HTTP-only cookies)

POST   /api/auth/login
       Body: { email, password }
       Response: { user, expiresIn } (tokens are issued as HTTP-only cookies)

POST   /api/auth/logout
       Response: { success: true }

POST   /api/auth/refresh
       Body: none (refresh token is read from the HTTP-only cookie)
       Response: { expiresIn } (new tokens are issued as HTTP-only cookies)
```

### OAuth

```
GET    /api/auth/google
       Redirects to Google consent screen

GET    /api/auth/google/callback
       Handles Google OAuth callback

GET    /api/auth/github
       Redirects to GitHub authorization

GET    /api/auth/github/callback
       Handles GitHub OAuth callback
```

### Account Management

```
GET    /api/auth/profile
       Headers: { Authorization: "Bearer <token>" }
       Response: { user, settings }

PATCH  /api/auth/settings
       Headers: { Authorization: "Bearer <token>" }
       Body: { language, appearance, speedWarningEnabled, ... }
       Response: { settings }
```

## Testing the System

### Test Registration

```bash
curl -X POST http://localhost:2001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "TestPass123!@#",
    "displayName": "Test User"
  }'
```

### Test Login

```bash
curl -X POST http://localhost:2001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "TestPass123!@#"
  }' \
  -c cookies.txt
```

### Test Profile Fetch

```bash
curl http://localhost:2001/api/auth/profile \
  -b cookies.txt
```

### Test Settings Update

```bash
curl -X PATCH http://localhost:2001/api/auth/settings \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "language": "de",
    "appearance": "dark",
    "speedWarningEnabled": false
  }'
```

## Frontend Integration

### 1. Add Auth Stylesheet

In `public/index.html`, add:

```html
<link rel="stylesheet" href="./styles-auth.css" />
```

### 2. Initialize Auth in Main App

In `public/src/main.ts`, add to `init()`:

```typescript
import { authModal } from "./components/authModal.js";
import { accountPanel } from "./components/accountPanel.js";
import { authManager } from "./components/auth.js";

async function init(): Promise<void> {
  // ... existing code ...
  
  // Initialize auth components
  authModal.open("login"); // Only show on first visit without auth
  
  // Handle OAuth redirects
  const params = new URLSearchParams(window.location.search);
  if (params.has("token")) {
    authManager.handleOAuthRedirect();
  }
  
  // Listen for auth modal requests
  window.addEventListener("openAuthModal", (e: any) => {
    authModal.open(e.detail.mode || "login");
  });
  
  // Subscribe to settings changes and sync with account
  let unsubscribeAuth = authManager.subscribe(async (state) => {
    if (state.isAuthenticated) {
      // Fetch and apply account settings
      await authManager.syncSettingsFromAccount();
    }
  });
}
```

### 3. Add Account Button

In `public/index.html`, add account panel trigger (e.g., in header):

```html
<button id="account-btn" aria-label="Account">
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
    <circle cx="12" cy="7" r="4"></circle>
  </svg>
</button>
```

Add event listener:

```typescript
document.getElementById("account-btn")?.addEventListener("click", () => {
  accountPanel.toggle();
});
```

### 4. Sync Settings on Change

When app settings change, sync with account:

```typescript
// In your settings change handlers
async function updateSettings(newSettings: Partial<AppSettings>): Promise<void> {
  state.settings = { ...state.settings, ...newSettings };
  saveSettings();
  updateHud(state.smoothedSpeed, state.speedLimit);
  
  // Sync to account if authenticated
  await authManager.syncSettingsToAccount(newSettings);
}
```

## Security Best Practices

### Password Requirements
- Minimum 12 characters
- Uppercase, lowercase, numbers, special characters required
- Enforced on both frontend and backend

### Token Management
- Access tokens: 24-hour expiration
- Refresh tokens: 30-day expiration, single-use
- Tokens stored in HTTP-only, secure cookies
- OAuth state validation and double-submit CSRF protection for cookie-based write requests

### Data Protection
- Passwords hashed with bcrypt (12 rounds)
- OAuth tokens stored server-side only
- HTTP-only cookies prevent XSS access
- HTTPS required in production

### Environment Security
- All secrets in `.env` (never commit)
- Different keys for dev/prod
- Regularly rotate JWT_SECRET
- Use strong, random encryption keys

## Production Deployment

### Pre-Deployment Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Generate strong JWT_SECRET
- [ ] Generate strong DB_ENCRYPTION_KEY
- [ ] Configure OAuth with production URLs
- [ ] Set `APP_URL` to production domain
- [ ] Enable HTTPS
- [ ] Set secure CORS patterns
- [ ] Use environment variable management (e.g., AWS Secrets Manager)
- [ ] Set up regular backups of data/

### Production Environment Variables

```env
NODE_ENV=production
APP_URL=https://your-domain.com
JWT_SECRET=<generated-secure-string>
DB_ENCRYPTION_KEY=<generated-secure-string>

# OAuth with production URLs
GOOGLE_CLIENT_ID=production-client-id
GOOGLE_CLIENT_SECRET=production-client-secret
GITHUB_CLIENT_ID=production-app-id
GITHUB_CLIENT_SECRET=production-app-secret

# CORS
ALLOWED_ORIGIN_PATTERNS=^https://your-domain\\.com$,^https://www\\.your-domain\\.com$
```

### Data Backup

Set up regular backups of the `data/` directory:

```bash
# Daily backup script
#!/bin/bash
tar -czf data-backup-$(date +%Y%m%d-%H%M%S).tar.gz data/
# Upload to S3/cloud storage
```

## Future Enhancements

### Phase 2: Advanced Features
- Email verification on registration
- Password reset tokens
- Email change confirmation
- Account deletion with data export

### Phase 3: Security
- Two-factor authentication (TOTP, Email)
- WebAuthn/Passkey support
- Device management
- Login activity log
- IP-based anomaly detection

### Phase 4: Persistence
- Keep the SQLite database and its WAL/SHM files together when backing up
- Store `DB_ENCRYPTION_KEY` separately from backups
- Query optimization
- Backup automation

## Troubleshooting

### "Database not initialized"
- Ensure `npm run build` completed successfully
- Check `data/` directory exists and is writable
- Verify file permissions

### "Invalid OAuth state"
- Cookies may be disabled in development
- Check browser security settings
- Ensure redirect URIs match exactly

### "Token validation failed"
- Check JWT_SECRET hasn't changed
- Verify tokens aren't expired
- Check Authorization header format: `Bearer <token>`

### Settings not syncing
- Verify user is authenticated
- Check network requests in browser DevTools
- Ensure account_settings is saved to localStorage

## Support & Documentation

- [ACCOUNTS_SYSTEM.md](./ACCOUNTS_SYSTEM.md) - Detailed system architecture
- [Issue Tracker](https://github.com/your-repo/issues) - Report bugs
- [Discussions](https://github.com/your-repo/discussions) - Ask questions

## License

Same as FreeDrive main project
