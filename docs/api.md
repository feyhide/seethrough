# API

Base URL for local development: `http://127.0.0.1:8080`. Successful responses use `{"data": ...}`; failures use `{"error":{"code":"...","message":"..."}}`. Request bodies are JSON. Authentication endpoints issue short-lived HS256 bearer tokens (15 minutes by default, configurable up to 24 hours); `JWT_SECRET` must be at least 32 bytes. Protected routes are added with the features that need them.

## Health

### `GET /healthz`

Returns `200` with `{"data":{"status":"ok"}}` when the API has started. The process pings Postgres during startup.

## Authentication

### `POST /api/auth/register`

Request:

```json
{
  "email": "creator@example.com",
  "password": "a-long-password",
  "display_name": "Creator",
  "role": "creator"
}
```

`role` must be `viewer` or `creator`; passwords must be 8–72 bytes. The email is trimmed and stored lowercase. The response is `201` with `{"data":{"token":"...","user":{"id":"...","email":"...","display_name":"...","role":"creator"}}}`. The short-lived JWT includes the user ID and role. Password hashes are never returned.

Errors: `400 invalid_input`, `409 email_taken`.

### `POST /api/auth/login`

Request:

```json
{
  "email": "creator@example.com",
  "password": "a-long-password"
}
```

The response is `200` with the same data shape as registration. Invalid email/password combinations return the same `401 invalid_credentials` response.

Requests from the configured frontend origins are allowed by the API's CORS middleware. Supply the token as `Authorization: Bearer <token>` when protected endpoints are introduced.
