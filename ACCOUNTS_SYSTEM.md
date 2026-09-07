# FreeDrive Secure Accounts System

This document describes the comprehensive secure accounts system for FreeDrive, enabling users to sync their preferences and settings across devices.

## Overview

The FreeDrive accounts system provides:

- **Multiple Authentication Methods**
  - Email/Password registration and login
  - Google OAuth 2.0
  - GitHub OAuth 2.0
  - WebAuthn/Passkeys (coming soon)

- **Account-Linked Settings**
  - Language preferences
  - UI design/appearance (light/dark/automatic)
  - Map style preferences
  - View mode (detailed/focus/3D minimal)
  - Speed warning settings
  - Overpass API configuration
  - All settings securely stored and synced

- **Security Features**
  - JWT authentication with refresh tokens
  - Bcrypt password hashing (12 rounds)
  - Secure HTTP-only cookies
  - OAuth state validation and double-submit CSRF protection for state-changing API requests
  - Password strength validation (minimum 12 characters, mixed case, numbers, special characters)
  - Refresh token rotation for enhanced security
  - SQLite storage with AES-encrypted settings and token secrets

## Backend Architecture

### Modules

#### `src/modules/auth.ts`
Core authentication logic:
- `generateAuthToken()` - Create JWT tokens
- `verifyAuthToken()` - Validate JWT tokens
- `validatePassword()` - Enforce password requirements
- `isValidEmail()` - Email format validation
- `generateRandomString()` - Secure random generation
- `generateWebAuthnChallenge()` - Passkey support (future)

#### `src/modules/database.ts`
Persistent data storage:
- User accounts
- User settings (preferences synced with account)
- OAuth tokens
- Refresh tokens
- Passkey credentials (future)
- SQLite storage in `data/freedrive.sqlite`; legacy JSON files are only used for one-time migration

#### `src/modules/authRoutes.ts`
REST API endpoints:

```
Authentication Endpoints:
POST   /api/auth/register          - Register with email/password
POST   /api/auth/login             - Login with email/password
POST   /api/auth/logout            - Logout (clear session)
POST   /api/auth/refresh           - Refresh access token

OAuth Endpoints:
GET    /api/auth/google            - Initiate Google OAuth login
GET    /api/auth/google/callback   - Google OAuth callback
GET    /api/auth/github            - Initiate GitHub OAuth login
GET    /api/auth/github/callback   - GitHub OAuth callback

Account Management:
GET    /api/auth/profile           - Get current user profile & settings
PATCH  /api/auth/settings          - Update user settings
```

### Database Schema

The application uses SQLite tables (`users`, `settings`, `oauth_tokens`,
`refresh_tokens`, and `passkeys`). The database file is encrypted with the
`DB_ENCRYPTION_KEY` environment variable. The following JSON examples describe
the legacy format only and are not the current storage format.

```
users.json:
{
  "userId": {
    "id": "uuid",
    "email": "user@example.com",
    "displayName": "User Name",
    "passwordHash": "bcrypt hash",
    "googleId": "google id (if linked)",
    "githubId": "github id (if linked)",
    "createdAt": 1692547200000,
    "updatedAt": 1692547200000,
    "emailVerified": false
  }
}

settings.json:
{
  "userId": {
    "userId": "uuid",
    "language": "en|de",
    "appearance": "light|dark|device|automatic",
    "preferredView": "detailed|focus|minimal_3d_light|minimal_3d_dark",
    "speedWarningEnabled": true,
    "speedWarningOffsetKmh": 10,
    "overpassEndpoint": "https://...",
    "overpassAccessClientId": "...",
    "overpassAccessClientSecret": "...",
    "createdAt": 1692547200000,
    "updatedAt": 1692547200000
  }
}

tokens.json:
{
  "userId-provider": {
    "userId": "uuid",
    "provider": "google|github",
    "accessToken": "...",
    "refreshToken": "...",
    "expiresAt": 1692633600000,
    "createdAt": 1692547200000
  },
  "userId-timestamp": {
    "refreshToken": {
      "token": "...",
      "expiresAt": 1695139200000,
      "createdAt": 1692547200000
    }
  }
}

passkeys.json:
{
  "userId": [
    {
      "id": "uuid",
      "credentialId": "base64 encoded",
      "credentialPublicKey": "base64 encoded",
      "counter": 0,
      "createdAt": 1692547200000,
      "lastUsedAt": null
    }
  ]
}
```

## Frontend Architecture

### Authentication UI Components

#### `public/src/components/auth.ts`
Main authentication module:
- Auth state management
- Token storage and refresh
- Logout handling
- Settings sync

#### `public/src/components/authModal.ts`
UI for authentication:
- Login form
- Registration form
- OAuth buttons (Google, GitHub)
- Passkey buttons
- Password strength indicator
- Email validation feedback

#### `public/src/components/accountPanel.ts`
User account management:
- Profile display
- Settings synchronization
- Linked accounts display
- Add/remove passkeys
- Logout button

### Integration with Existing App

The auth system is fully integrated with the existing FreeDrive settings:

1. **On Login/Registration:**
   - User credentials authenticated
   - Account settings fetched from server
   - Local storage cleared and replaced with account data
   - All preferences applied (language, appearance, map style, etc.)

2. **Settings Sync:**
   - When user changes settings, they're saved to both local storage AND server
   - Next device login fetches the synced settings
   - Offline changes are merged with server data

3. **OAuth Integration:**
   - Seamless login with Google or GitHub
   - Account auto-created if needed
   - OAuth tokens securely stored on server

## Security Considerations

### Password Security
- Minimum 12 characters
- Must include uppercase, lowercase, numbers, special characters
- Hashed with bcrypt (12 rounds)
- Never stored in plain text

### Token Management
- Access tokens: 24-hour expiration
- Refresh tokens: 30-day expiration, single-use
- Tokens stored in HTTP-only, secure, SameSite cookies
- Double-submit CSRF protection plus OAuth state validation

### Data Protection
- Secrets in environment variables (.env file)
- SQLite storage with WAL mode; settings, OAuth and refresh token secrets are encrypted at rest
- HTTPS enforcement in production
- Secure CORS headers
- Email validation before registration

### OAuth Security
- CSRF token and OAuth state validation
- Secure redirect URIs
- Access token usage immediately verified
- Provider tokens securely stored on server only

## Environment Variables

Required for full functionality:

```bash
# JWT Configuration
JWT_SECRET=your-very-secure-secret-key-here

# Database
DB_ENCRYPTION_KEY=your-encryption-key-here

# Google OAuth
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret

# GitHub OAuth
GITHUB_CLIENT_ID=your-github-app-id
GITHUB_CLIENT_SECRET=your-github-app-secret

# Application
APP_URL=https://your-domain.com (in production)
NODE_ENV=production (in production)
```

## Usage Examples

### Registration

```javascript
// Frontend
const response = await fetch('/api/auth/register', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: 'user@example.com',
    password: 'SecurePass123!@#',
    displayName: 'John Doe'
  })
});

const data = await response.json();
// {
//   user: { id, email, displayName },
//   accessToken: "...",
//   refreshToken: "...",
//   expiresIn: 86400
// }
```

### Login

```javascript
const response = await fetch('/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: 'user@example.com',
    password: 'SecurePass123!@#'
  }),
  credentials: 'include' // Include cookies
});

const data = await response.json();
// Fetch user settings and apply them
```

### Fetch Authenticated Endpoint

```javascript
// Method 1: Using Authorization header
const response = await fetch('/api/auth/profile', {
  headers: {
    'Authorization': `Bearer ${accessToken}`
  }
});

// Method 2: Using cookies (automatic)
const response = await fetch('/api/auth/profile', {
  credentials: 'include'
});
```

### Sync Settings to Account

```javascript
const response = await fetch('/api/auth/settings', {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  credentials: 'include',
  body: JSON.stringify({
    language: 'de',
    appearance: 'dark',
    speedWarningEnabled: false,
    // ... other settings
  })
});
```

## Migration Path

### Phase 1: Current (Local Storage Only)
- Existing local storage functionality
- Optional account creation
- Users can use FreeDrive without login

### Phase 2: Account Integration
- Settings syncing to account
- OAuth providers
- Multi-device support

### Phase 3: Advanced Features
- Passkey/WebAuthn support
- Account recovery
- Two-factor authentication
- Device management
- Account deletion

## Future Enhancements

1. **WebAuthn/Passkeys**
   - Passwordless authentication
   - Multi-factor authentication
   - Per-device credentials

2. **Email Verification**
   - Confirm email on registration
   - Email recovery tokens

3. **Advanced Security**
   - Two-factor authentication
   - IP-based anomaly detection
   - Device fingerprinting

4. **Better Persistence**
   - Store and back up the SQLite database together with the environment key
   - Keep `DB_ENCRYPTION_KEY` separate from backups
   - Regular backups

5. **Account Management**
   - Delete account
   - Export data
   - Change password
   - Manage connected devices
   - Activity log

## Setup Instructions

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Configure Environment**
   ```bash
   cp .env.example .env
   # Edit .env with your OAuth credentials
   ```

3. **Initialize Database**
   ```bash
   npm run build
   npm start
   ```

4. **Register OAuth Applications**
   - Google: https://console.cloud.google.com
   - GitHub: https://github.com/settings/developers

5. **Set Redirect URIs**
   - Google: `https://your-domain.com/api/auth/google/callback`
   - GitHub: `https://your-domain.com/api/auth/github/callback`

## Testing

```bash
# Register
curl -X POST http://localhost:2001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"TestPass123!@#","displayName":"Test User"}'

# Login
curl -X POST http://localhost:2001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"TestPass123!@#"}' \
  -c cookies.txt

# Get Profile
curl -b cookies.txt http://localhost:2001/api/auth/profile

# Update Settings
curl -X PATCH http://localhost:2001/api/auth/settings \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{"language":"de","appearance":"dark"}'
```
