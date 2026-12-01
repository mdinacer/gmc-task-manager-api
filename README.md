# gmc-task-manager-api

Task Manager REST API built with Node.js, Express, and MongoDB. Supports JWT authentication stored in HTTP-only cookies, Google OAuth 2.0 via Passport.js, input sanitization, rate limiting, and centralized error handling.

## Stack

- Node.js & Express 4
- MongoDB & Mongoose
- JWT (`jsonwebtoken`) + `bcryptjs` + `cookie-parser`
- Passport.js (`passport-google-oauth20`)
- Security: `helmet`, `express-mongo-sanitize`, `xss-clean`, `express-rate-limit`

## Setup

1. Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

2. Install dependencies and start the server:

```bash
npm install
npm run dev
```

For production:

```bash
npm start
```

> Note: Google OAuth routes (`/auth/google` and `/auth/google/callback`) require valid `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL` environment variables. In production (`NODE_ENV=production`), auth cookies are marked `secure: true`.

## API Endpoints

### Authentication (`/auth`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/auth/signup` | Register a new user and set `token` HTTP-only cookie |
| `POST` | `/auth/login` | Log in with email/password and set `token` HTTP-only cookie (rate-limited) |
| `POST` | `/auth/logout` | Clear the auth cookie |
| `GET` | `/auth/me` | Return current authenticated user (`verifyToken`) |
| `GET` | `/auth/google` | Start Google OAuth 2.0 login flow |
| `GET` | `/auth/google/callback` | Google OAuth callback that issues the `token` cookie |

### Tasks (`/tasks`)

All `/tasks` routes require a valid JWT via `verifyToken`.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/tasks` | Create a task owned by the authenticated user |
| `GET` | `/tasks` | List all tasks belonging to the authenticated user |
| `GET` | `/tasks/:id` | Fetch a single task (owner only) |
| `DELETE` | `/tasks/:id` | Delete a task (owner only) |

## Error Handling & Security

- `src/utils/AppError.js` — operational error class with HTTP status codes.
- `src/utils/catchAsync.js` — async route wrapper forwarding rejections to Express error middleware.
- `src/middleware/errorHandler.js` — centralized handler normalizing Mongoose (`CastError`, duplicate keys, `ValidationError`) and JWT errors.
- `helmet`, `express-mongo-sanitize`, `xss-clean`, and `express-rate-limit` configured in `src/app.js` and `src/middleware/rateLimiter.js`.

## Tests

```bash
npm test
```
