# Frontend architecture

The portal is a Next.js App Router application. The home route renders a client-side session gate, then a role-specific workspace. Express remains responsible for authorization; hiding a button is not a security boundary.

```mermaid
flowchart LR
    Browser -->|same-origin /api/v1| Next[Next route handler]
    Next -->|fixed upstream, no cache| Express
    Express --> PostgreSQL
    Express --> Redis
```

The browser sends an access token in memory and the HttpOnly refresh cookie only to the same origin. The route handler forwards allowed methods and headers, checks the browser origin for writes, limits bodies to 128 KiB, rejects redirects, and relays Set-Cookie. It never accepts an upstream URL from the browser. It defaults to http://127.0.0.1:5100 with browser origin http://localhost:3100. Deployment must set `MEDICORE_API_ORIGIN` and `MEDICORE_WEB_ORIGIN` on the Next server; `WEB_ORIGIN` on Express must match the latter. TLS, gateway limits and shared rate limiting are later deployment work.

The portal checks `/auth/me` after login/renewal, uses TanStack Query for read data, and invalidates queries after confirmed mutations. Query keys include the user and resource, cache lifetime is zero after unmount, and the cache is cleared at sign-out, renewal and expiry. No credentials or records are persisted to localStorage. A server refusal is displayed rather than substituted with a fake record. There is no automatic mutation retry. For ID-based create operations the open form retains the submitted body on an identical retry, then discards it after success or closing the form.

Renewal is explicit rather than silently rotating refresh tokens on every page load. The Web Locks API serializes manual refreshes across tabs where supported. The interface hides the session after 14 minutes; the API enforces the real expiry. If logout fails, the local view is still cleared, but server revocation is not guaranteed. Multiple users should not share a browser session.

Date/time inputs are in browser-local time, then sent as ISO timestamps. Billing uses integer paise. Zod checks basic form data; stricter domain constraints are enforced by Express. Status changes have confirmation screens. UUIDs are visible to support linking resources while the API has no dedicated search or joins for some roles.

## Limitations

There is no nurse-specific clinical write endpoint, consent listing, or notification feed yet. Nurse navigation therefore only exposes directories; consent grants and revocations are submitted but no invented history is displayed. The doctor can open an encounter from the appointment view and use the returned encounter UUID in the encounter workspace. Patient summaries are bounded by the backend's existing read limits. No real-time data or medical recommendations are generated. No clinical data is stored offline. The user must refresh or revisit to see changes made in another session; already displayed information cannot be remotely erased by revoking consent.
