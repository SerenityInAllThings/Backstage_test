# @internal/plugin-api-keys-admin-backend

Administrative backend for API-key usage. Records how API-key-derived tokens are
used across the backend, exposes that data for the admin UI, and prunes old
records on a schedule.

## What it does

- A **global request middleware** (installed via the root HTTP router's
  `configure` hook) observes every `/api/*` request. When a request carries an
  API-key-derived token (verified by its `apiKeyId` claim) it records the
  endpoint path, method, request body (size-capped + redacted), user and time.
- Exposes endpoints for the admin UI: usage ordered by date, and a per-user
  summary (active key count + last usage).
- Runs a scheduled cleanup that deletes usage records older than a configurable
  TTL.

The middleware and the persistence layer are decoupled through an in-process
event hub (`usageHub`): the middleware — which runs at backend-config time and
has no database — emits events, and this plugin (which owns the database)
persists them.

## Endpoints (mounted under `/api/api-keys-admin`)

| Method | Path         | Auth | Description                                |
| ------ | ------------ | ---- | ------------------------------------------ |
| GET    | `/v1/usage`  | user | Usage records ordered by date (paginated). |
| GET    | `/v1/users`  | user | Per-user summary (key count + last usage). |
| GET    | `/v1/access` | user | Whether the caller may see the admin page. |

## Configuration

```yaml
apiKeysAdmin:
  access:
    groups: [] # empty => everyone
  usage:
    ttl: { days: 30 }
    cleanupFrequency: { hours: 24 }
    maxBodyBytes: 4096
```

The middleware verifies tokens using `apiKeys.token.signingSecret` (shared with
the api-keys backend).
