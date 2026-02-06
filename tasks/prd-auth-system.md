# PRD: Authentication System using desiClient SDK

## Introduction

Implement a complete authentication system for the desiApp SvelteKit application using the `desiClient` API SDK. This enables user self-service registration, login, password management, and profile viewing. All API calls are proxied through SvelteKit server-side endpoints to keep tokens secure via HTTP-only cookies. The default tenant is `freemium`.

## Goals

- Allow users to register, sign in, and sign out using the desiClient SDK
- Persist authentication tokens in HTTP-only cookies (server-side only, never exposed to the browser)
- Protect routes that require authentication (e.g., profile) with automatic redirect to sign-in
- Provide forgot-password and reset-password flows
- Display user profile information for authenticated users
- Use `DESI_API_BASE_URL` environment variable for API base URL, falling back to `http://localhost:3000`

## User Stories

### US-001: Server-side API client helper

**Description:** As a developer, I need a server-side utility that creates a configured `ApiClient` instance so that all server routes can easily make authenticated API calls.

**Acceptance Criteria:**
- [ ] Create `src/lib/server/api.ts` that exports a function to create an `ApiClient` instance
- [ ] Reads `DESI_API_BASE_URL` from `$env/dynamic/private`, falls back to `http://localhost:3000`
- [ ] Accepts an optional token parameter to create authenticated client instances
- [ ] Typecheck passes (`pnpm check`)

### US-002: Token persistence with HTTP-only cookies

**Description:** As a developer, I need login/register server actions to set the auth token in an HTTP-only cookie so that the token is secure and automatically sent with subsequent requests.

**Acceptance Criteria:**
- [ ] On successful login/register, the server action sets an HTTP-only, secure, SameSite=Lax cookie named `auth_token`
- [ ] Cookie path is `/` so it is sent with all requests
- [ ] On logout, the cookie is cleared (set to empty with maxAge=0)
- [ ] Token is never exposed to client-side JavaScript
- [ ] Typecheck passes (`pnpm check`)

### US-003: Auth state via layout server load

**Description:** As a user, I want the app to know whether I'm logged in on every page so that navigation and UI reflect my auth state.

**Acceptance Criteria:**
- [ ] Create `src/routes/+layout.server.ts` that reads the `auth_token` cookie
- [ ] If token exists, call `auth.getMe()` via desiClient to fetch user data
- [ ] Return `{ user }` (or `{ user: null }` if no token or call fails) to all pages via `$page.data`
- [ ] Typecheck passes (`pnpm check`)

### US-004: Sign-up page

**Description:** As a new user, I want to register an account with my name, email, and password so that I can access the application.

**Acceptance Criteria:**
- [ ] Create route at `/signup` (`src/routes/signup/+page.svelte` and `src/routes/signup/+page.server.ts`)
- [ ] Form fields: Name, Email, Password, Confirm Password
- [ ] Client-side validation: all fields required, passwords must match, email format
- [ ] Server action calls `client.auth.register({ tenantSlug: 'freemium', body: { name, email, password } })`
- [ ] On success, display a confirmation message: "Verification email sent. Please check your email and click the link to verify your account." (API returns `{ message: "Verification email sent" }`)
- [ ] Registration does NOT set an auth cookie — the user must verify their email before signing in
- [ ] On failure, return error message and re-display form with entered values (except password)
- [ ] Link to sign-in page ("Already have an account? Sign in")
- [ ] Uses existing `Button` component from `$lib/components`
- [ ] Typecheck passes (`pnpm check`)
- [ ] Verify in browser using dev-browser skill

### US-004a: Resend verification email

**Description:** As a user who registered but didn't receive or lost the verification email, I want to request it again so that I can complete account verification.

**Acceptance Criteria:**
- [ ] Add a "Resend verification email" link/button on the sign-up success message and on the sign-in page (shown after a "please verify your email" error)
- [ ] Create route at `/resend-verification` (`src/routes/resend-verification/+page.svelte` and `src/routes/resend-verification/+page.server.ts`)
- [ ] Form field: Email
- [ ] Server action calls `client.auth.resendVerification({ tenantSlug: 'freemium', body: { email } })`
- [ ] On success, display confirmation message: "Verification email sent. Please check your inbox."
- [ ] On failure, display error message
- [ ] Link back to sign-in page
- [ ] Uses existing `Button` component from `$lib/components`
- [ ] Typecheck passes (`pnpm check`)
- [ ] Verify in browser using dev-browser skill

### US-005: Sign-in page

**Description:** As a returning user, I want to sign in with my email and password so that I can access protected features.

**Acceptance Criteria:**
- [ ] Create route at `/signin` (`src/routes/signin/+page.svelte` and `src/routes/signin/+page.server.ts`)
- [ ] Form fields: Email, Password
- [ ] Client-side validation: all fields required, email format
- [ ] Server action calls `client.auth.login({ tenantSlug: 'freemium', body: { email, password } })`
- [ ] API returns `{ token, expiresAt, user: { id, email, name, role } }`
- [ ] On success, set `auth_token` cookie with the `token` value (maxAge: 604800 seconds / 7 days) and redirect to `redirectTo` query param or `/`
- [ ] On failure, return error message and re-display form with entered email
- [ ] Link to sign-up page ("Don't have an account? Sign up")
- [ ] Link to forgot password page
- [ ] Uses existing `Button` component from `$lib/components`
- [ ] Typecheck passes (`pnpm check`)
- [ ] Verify in browser using dev-browser skill

### US-006: Sign-out action

**Description:** As a signed-in user, I want to sign out so that my session is ended securely.

**Acceptance Criteria:**
- [ ] Create a server action at `/signout` (`src/routes/signout/+page.server.ts`) that handles POST
- [ ] Calls `client.auth.logout()` with the current token
- [ ] Clears the `auth_token` cookie
- [ ] Redirects to `/`
- [ ] Typecheck passes (`pnpm check`)

### US-007: Forgot password page

**Description:** As a user who forgot their password, I want to request a password reset email so that I can regain access to my account.

**Acceptance Criteria:**
- [ ] Create route at `/forgot-password` (`src/routes/forgot-password/+page.svelte` and `src/routes/forgot-password/+page.server.ts`)
- [ ] Form field: Email
- [ ] Server action calls `client.auth.forgotPassword({ tenantSlug: 'freemium', body: { email } })`
- [ ] On success, display a confirmation message ("Check your email for reset instructions")
- [ ] On failure, display error message
- [ ] Link back to sign-in page
- [ ] Uses existing `Button` component from `$lib/components`
- [ ] Typecheck passes (`pnpm check`)
- [ ] Verify in browser using dev-browser skill

### US-008: Reset password page

**Description:** As a user who received a password reset email, I want to set a new password so that I can sign in again.

**Acceptance Criteria:**
- [ ] Create route at `/reset-password` (`src/routes/reset-password/+page.svelte` and `src/routes/reset-password/+page.server.ts`)
- [ ] Reads `token` from URL query parameter (e.g., `/reset-password?token=xyz`)
- [ ] Form fields: New Password, Confirm New Password
- [ ] Client-side validation: passwords must match, minimum 8 characters
- [ ] Server action calls `client.auth.resetPassword({ body: { token, password } })`
- [ ] On success, display confirmation and link to sign-in page
- [ ] On failure, display error message
- [ ] Uses existing `Button` component from `$lib/components`
- [ ] Typecheck passes (`pnpm check`)
- [ ] Verify in browser using dev-browser skill

### US-009: Profile page (protected)

**Description:** As a signed-in user, I want to view my profile information so that I can see my account details.

**Acceptance Criteria:**
- [ ] Create route at `/profile` (`src/routes/profile/+page.svelte` and `src/routes/profile/+page.server.ts`)
- [ ] Server load function reads `auth_token` cookie; if absent, redirects to `/signin?redirectTo=/profile`
- [ ] Calls `client.auth.getMe()` with the token and returns user data to the page
- [ ] API returns `{ id, email, name, role, tenant: { id, name, slug, plan } }`
- [ ] Displays user info: name, email, role, and tenant name/plan
- [ ] Includes a sign-out button that POSTs to `/signout`
- [ ] Uses existing `Card` and `Button` components from `$lib/components`
- [ ] Typecheck passes (`pnpm check`)
- [ ] Verify in browser using dev-browser skill

### US-010: Navbar auth-aware UI

**Description:** As a user, I want the navbar to show sign-in/sign-up links when logged out and profile/sign-out links when logged in.

**Acceptance Criteria:**
- [ ] Update `Navbar.svelte` to accept or read user auth state from `$page.data`
- [ ] When not authenticated: show "Sign In" and "Sign Up" links
- [ ] When authenticated: show user name/avatar and "Profile" link, plus a "Sign Out" button/link
- [ ] Typecheck passes (`pnpm check`)
- [ ] Verify in browser using dev-browser skill

## Functional Requirements

- FR-1: Create a server-side `ApiClient` factory in `src/lib/server/api.ts` that reads `DESI_API_BASE_URL` from `$env/dynamic/private` with fallback to `http://localhost:3000`
- FR-2: All desiClient API calls MUST be made server-side only (in `+page.server.ts` files or server load functions), never from the browser
- FR-3: Auth token from login response (`{ token, expiresAt, user }`) is stored in an HTTP-only, secure, SameSite=Lax cookie named `auth_token` with maxAge of 604800 seconds (7 days)
- FR-3a: Registration does NOT set a cookie — it returns `{ message: "Verification email sent" }` and the user must verify email before signing in
- FR-3b: Resend verification email via `auth.resendVerification({ tenantSlug: 'freemium', body: { email } })` — accessible from sign-up success and sign-in error states
- FR-4: The root layout server load (`src/routes/+layout.server.ts`) reads the cookie and fetches user data via `auth.getMe()` on every request, making `user` available to all pages via `$page.data`
- FR-5: The default `tenantSlug` for all auth operations is `'freemium'`
- FR-6: Protected routes check for auth token in their server load function and redirect to `/signin?redirectTo=<current_path>` if absent
- FR-7: After successful sign-in, redirect to the URL specified in the `redirectTo` query parameter, or `/` if none
- FR-8: Sign-out clears the cookie and calls `auth.logout()` on the API
- FR-9: Form validation errors are displayed inline near the relevant field
- FR-10: Server/API errors are displayed as a banner or toast at the top of the form

## Non-Goals

- No OAuth/social login (Google, GitHub, etc.)
- No email verification page UI (the verification link in the email is handled by the backend directly)
- No user management/admin panel
- No premium/enterprise tenant switching UI
- No "remember me" / session duration configuration
- No invite acceptance flow UI
- No API key management UI

## Design Considerations

- Reuse existing `Button`, `Card`, and `Modal` components from `$lib/components`
- Auth pages should follow the app's existing design: centered card layout, dark mode support via Tailwind and CSS custom properties
- Form styling should use Tailwind utility classes consistent with the rest of the app
- Toast notifications (existing `ToastContainer` + store) for success/error feedback where appropriate

## Technical Considerations

- **desiClient SDK:** Installed at `desiClient` — import `{ ApiClient }` from `'desiClient'`
- **SDK method signatures:** All auth methods accept a single params object (e.g., `login({ tenantSlug, body })`) — see `client.d.ts` for exact types
- **Token handling:** The SDK's `ApiClient` constructor accepts `{ baseUrl, token }`. Use `setToken()` or create a new instance per request with the cookie token
- **Cookie library:** Use SvelteKit's built-in `cookies` API from `RequestEvent` (available in server load functions and form actions)
- **Cookie config:** `auth_token`, httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 604800
- **Environment variable:** Use `$env/dynamic/private` for `DESI_API_BASE_URL` so it can be changed at runtime without rebuild
- **Error handling:** desiClient uses axios internally; catch `AxiosError` for API errors and extract message from response body
- **CSRF:** SvelteKit form actions have built-in CSRF protection
- **Password requirements:** Minimum 8 characters (validated client-side; API may enforce additional rules)

### API Response Shapes

```typescript
// auth.login() response
{ token: string; expiresAt: number; user: { id: string; email: string; name: string; role: string } }

// auth.register() response
{ message: "Verification email sent" }

// auth.getMe() response
{ id: string; email: string; name: string; role: string; tenant: { id: string; name: string; slug: string; plan: string } }

// auth.resendVerification() response
{ message: string }

// auth.forgotPassword() response
{ message: string }

// auth.resetPassword() response
{ message: string }
```

## Success Metrics

- Users can register, sign in, sign out, and view their profile without errors
- Auth token is never visible in browser JavaScript (only in HTTP-only cookie)
- Protected routes redirect unauthenticated users to sign-in with proper return URL
- Password reset flow works end-to-end (request → email → reset)
- All pages pass typecheck (`pnpm check`)

## Open Questions

All previously open questions have been resolved:

- ~~`auth.register()` response~~ → Returns `{ message: "Verification email sent" }`, no token. Email verification required before login.
- ~~`auth.login()` response~~ → Returns `{ token, expiresAt, user: { id, email, name, role } }`
- ~~`auth.getMe()` response~~ → Returns `{ id, email, name, role, tenant: { id, name, slug, plan } }`
- ~~Password requirements~~ → Minimum 8 characters
- ~~Cookie maxAge~~ → 7 days (604800 seconds)
