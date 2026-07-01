# @internal/plugin-api-keys-backend

Backend for programmatic authentication via API key/secret pairs.

## What it does

- Lets a signed-in user create, list and (soft) revoke API key/secret pairs.
  Each user may hold at most `apiKeys.maxKeysPerUser` (default 3) active keys.
- Exposes an **exchange** endpoint that swaps a long-lived key/secret pair for a
  short-lived bearer token whose `sub` is the owning user's entity ref and which
  carries an `apiKeyId` claim.
- Registers a custom `backend.auth.externalAccess` handler (`type: api-key`) so
  the rest of the backend accepts the exchanged token.

## Endpoints (mounted under `/api/api-keys`)

| Method | Path               | Auth            | Description                                                                  |
| ------ | ------------------ | --------------- | ---------------------------------------------------------------------------- |
| POST   | `/v1/keys`         | user            | Create a key. Returns `{ apiKey, secret }`; the secret is shown once.        |
| GET    | `/v1/keys`         | user            | List the caller's active keys. `?includeRevoked=true` includes revoked keys. |
| DELETE | `/v1/keys/:id`     | user            | Soft-revoke a key the caller owns.                                           |
| POST   | `/v1/tokens`       | unauthenticated | Exchange `{ apiKey, secret }` (public id + secret) for a token.              |
| GET    | `/v1/keys/summary` | service         | Per-user active key counts (admin use).                                      |
| GET    | `/v1/access`       | user or token   | Whether the caller may see the UI page (accepts exchanged tokens).           |

The public identifier is `apiKey.prefix` (e.g. `ak_…`); the `secret` is its separate
secret half. Secrets are stored as a salted scrypt hash (`salt:hash`), never in plaintext.

## Configuration

```yaml
apiKeys:
  maxKeysPerUser: 3
  token:
    signingSecret: ${API_KEYS_SIGNING_SECRET}
    expiration: { hours: 1 }
  access:
    groups: [] # empty => everyone

backend:
  auth:
    externalAccess:
      - type: api-key
        options:
          signingSecret: ${API_KEYS_SIGNING_SECRET}
```

## Trade-offs

The exchanged token resolves to a **service principal whose subject is the user
ref** (not a full Backstage user principal). Revocation prevents future
exchanges immediately; already-issued tokens remain valid until they expire, so
keep `token.expiration` short.
