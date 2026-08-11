# Helpdesk

> This project is built as part of my [Claude Code](https://codewithmosh.com/p/claude-code) course, showing how to build and ship a production-ready full-stack app with AI-assisted development.

An AI-powered ticket management system that automatically classifies, responds to, and routes support tickets.

## Features

- Receive support emails and create tickets via SendGrid inbound parse
- AI-powered ticket classification (General Question, Technical Question, Refund Request)
- **AI agent for automatic ticket resolution** — a tool-calling agent attempts to resolve incoming tickets before a human ever sees them (see [AI-Powered Ticket Resolution](#ai-powered-ticket-resolution) below)
- AI-suggested replies and summaries (for tickets handled manually by agents)
- Ticket list with filtering and sorting
- Ticket detail view with reply thread, including an **AI Activity** panel showing which tools the agent used
- User management (admin only)
- Dashboard with stats

## AI-Powered Ticket Resolution

When a new ticket comes in, a background job attempts to resolve it automatically using an
OpenAI-powered agent (built with the Vercel AI SDK's tool-calling `generateText`) before it
ever reaches a human agent's queue. The agent can call up to three tools, across multiple
steps, to gather what it needs before responding:

- **`searchKnowledgeBase`** — searches the internal support knowledge base for relevant
  policy and troubleshooting content
- **`checkRefundEligibility`** — determines whether a customer is eligible for a full,
  partial, or no refund based on purchase date and course completion
- **`escalateToHuman`** — explicitly hands the ticket off to a human agent, with a stated
  reason, when it can't be safely resolved (e.g. no relevant knowledge base info, a refund
  outside the eligibility window, a legal threat, a chargeback dispute, or low confidence)

If the agent resolves the ticket, it replies directly and the ticket is marked `resolved`.
If it escalates — or exhausts its step budget without a confident resolution — the ticket is
opened for a human agent instead, rather than left in limbo.

Each ticket's detail page shows an **AI Activity** panel listing exactly which tools the
agent used to reach its outcome.

**Two things worth knowing if you're evaluating this project:**
- Refund eligibility is currently checked against **mock purchase data** (a small in-memory
  fixture), not a real billing/orders system — this demonstrates the tool-calling pattern,
  not a production payments integration.
- The agent can determine refund *eligibility*, but it does not — and is explicitly
  instructed not to claim it can — actually process, issue, or approve a refund. Eligible
  refunds still require a human agent to complete the processing.

## Tech Stack

- **Frontend**: React, TypeScript, Vite, shadcn/ui, TanStack Query
- **Backend**: Express 5, TypeScript, Bun
- **Database**: PostgreSQL, Prisma ORM
- **AI**: OpenAI GPT via Vercel AI SDK, including a tool-calling agent for automatic ticket resolution
- **Auth**: Better Auth (email/password, database sessions)
- **Job Queue**: pg-boss
- **Error Tracking**: Sentry
- **Email**: SendGrid (inbound + outbound)

## Project Structure

```
client/   - React frontend (Vite)
server/   - Express backend
core/     - Shared code (Zod schemas, types, constants)
e2e/      - Playwright E2E tests
```

## Prerequisites

- [Bun](https://bun.sh) (runtime and package manager)
- PostgreSQL

## Getting Started

1. **Install dependencies**

   ```bash
   bun install
   ```

2. **Set up environment variables**

   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```

   Edit `server/.env` and fill in the required values. At minimum:
   - `DATABASE_URL` - PostgreSQL connection string
   - `BETTER_AUTH_SECRET` - generate with `openssl rand -base64 32`
   - `OPENAI_API_KEY` - for AI features

3. **Set up the database**

   ```bash
   cd server
   bunx prisma migrate dev
   bunx prisma db seed
   ```

4. **Start the dev servers**

   ```bash
   # Terminal 1 - backend
   cd server && bun run dev

   # Terminal 2 - frontend
   cd client && bun run dev
   ```

   The client runs on `http://localhost:5173` and proxies API requests to the server on port 3000.

## Testing

```bash
# Component tests
cd client && bun run test

# E2E tests (requires both servers running)
bun run test:e2e
```

## Deployment (Railway)

The app is configured for single-service deployment on Railway. The Express server serves the built React client as static files in production.

1. **Build the Docker image**

   ```bash
   docker build -t helpdesk .
   ```

2. **Run locally with Docker**

   ```bash
   docker run -p 3000:3000 --env-file server/.env -e NODE_ENV=production helpdesk
   ```

3. **Deploy to Railway**

   - Create a new project and link this repo
   - Add a PostgreSQL database
   - Set the required environment variables (see `server/.env.example`)
   - After the first deploy, seed the database:
     ```bash
     railway run -- bun run --cwd server prisma db seed
     ```

### Required Environment Variables (Production)

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string (auto-provided by Railway) |
| `BETTER_AUTH_SECRET` | Auth secret key |
| `BETTER_AUTH_URL` | App URL (e.g. `https://yourapp.up.railway.app`) |
| `TRUSTED_ORIGINS` | Same as `BETTER_AUTH_URL` |
| `WEBHOOK_SECRET` | For inbound email webhook verification |
| `OPENAI_API_KEY` | OpenAI API key for AI features |
| `SENDGRID_API_KEY` | SendGrid API key for outbound email |
| `SENDGRID_FROM_EMAIL` | Verified sender email address |
| `SEED_ADMIN_EMAIL` | Initial admin user email |
| `SEED_ADMIN_PASSWORD` | Initial admin user password |

Optional: `SENTRY_DSN`, `SENTRY_ENVIRONMENT`
