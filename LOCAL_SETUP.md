# Tech Events Aggregator (TEP) — Local Setup Guide

A step-by-step guide to get this application running on your local machine after cloning the repository.

---

## What Is This App?

TEP is a **Tech Events Aggregator** that scrapes upcoming tech conferences and hackathons from multiple public sources (confs.tech, Devpost), normalizes them into a unified schema, deduplicates entries, and displays them on a dashboard. It also generates OpenAI embeddings for semantic search and stores them in Supabase pgvector.

### Tech Stack

| Layer      | Technology                        |
| ---------- | --------------------------------- |
| Frontend   | Next.js 16, React 19, Tailwind v4 |
| Backend    | Convex (functions + database)     |
| Embeddings | OpenAI `text-embedding-3-small`   |
| Vector DB  | Supabase (pgvector)               |
| Package Mgr| pnpm                              |

---

## Prerequisites

Make sure the following are installed on your machine before starting:

- **Node.js** — v18 or later ([download](https://nodejs.org/))
- **pnpm** — v9 or later
  ```bash
  npm install -g pnpm
  ```
- **A Convex account** — free at [convex.dev](https://www.convex.dev/)

---

## Step 1: Clone the Repository

```bash
git clone <your-repo-url>
cd tep
```

---

## Step 2: Install Dependencies

```bash
pnpm install
```

> **Note:** If you see warnings about `esbuild`, `sharp`, or `unrs-resolver` build scripts, they are already handled by `pnpm-workspace.yaml` and can be safely ignored.

---

## Step 3: Set Up Convex

### 3a. Log in to Convex

```bash
pnpm exec convex login
```

This opens a browser window to authenticate with your Convex account.

### 3b. Initialize a Convex project

If you are setting up for the **first time** (no existing Convex deployment to connect to):

```bash
pnpm exec convex init
```

If you are connecting to the **team's existing deployment**, skip `init` — your `.env.local` file (Step 4) will point to the right deployment.

---

## Step 4: Configure Environment Variables

Create a file named **`.env.local`** in the project root (`tep/`) with the following contents:

```env
# ──────────────── Convex ────────────────
# Get these from https://dashboard.convex.dev after creating/joining a project
CONVEX_DEPLOYMENT=dev:your-deployment-name
NEXT_PUBLIC_CONVEX_URL=https://your-deployment-name.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://your-deployment-name.convex.site

# ──────────────── Supabase ────────────────
# Get these from your Supabase project → Settings → API
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here

# ──────────────── OpenAI ────────────────
# Get this from https://platform.openai.com/api-keys
OPENAI_API_KEY=sk-proj-your-openai-key-here
```

### 4b. Convex Environment Variables (CRITICAL for Embedding Sync)

Because Convex functions (including the OpenAI embedding generator and Supabase pgvector sync) run serverless in the **Convex Cloud platform** (not in your local Next.js node process), they **cannot** read your local `.env.local` file at runtime. 

To enable the embedding sync feature, you must register these environment variables inside your Convex deployment. You can do this in either of two ways:

#### Option A: Set via the CLI (Fastest)
Run the following commands in your terminal:
```bash
pnpm exec convex env set OPENAI_API_KEY sk-proj-your-openai-key-here
pnpm exec convex env set SUPABASE_URL https://your-project.supabase.co
pnpm exec convex env set SUPABASE_SERVICE_ROLE_KEY your-service-role-key-here
```

#### Option B: Set via the Convex Dashboard
1. Go to the [Convex Dashboard](https://dashboard.convex.dev).
2. Select your project and your active development deployment.
3. Navigate to **Settings** → **Environment Variables**.
4. Add the three keys (`OPENAI_API_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`) with their respective values.

> **⚠️ Important:**
> - The `.env.local` file is git-ignored and will **not** be committed. Ask your team lead for the actual values.
> - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are server-side only — never expose them to the browser.
> - The Supabase and OpenAI keys are only needed for the **embedding sync** feature. The app will still compile and display scraped events without them — the embedding sync will simply fail gracefully with a log message.

---

## Step 5: Push Convex Functions

Generate type bindings and deploy your Convex functions to the development backend:

```bash
pnpm exec convex dev --once
```

This uploads the schema and all server functions (scrapers, ingest, queries) to your Convex deployment and generates the `convex/_generated/` type files locally.

---

## Step 6: Start the Application

You need **two terminals** running simultaneously:

### Terminal 1 — Convex Backend (watches for changes)

```bash
pnpm exec convex dev
```

This keeps Convex in watch mode — any changes to files inside `convex/` are automatically deployed.

### Terminal 2 — Next.js Frontend

```bash
pnpm run dev
```

This starts the Next.js dev server with Turbopack.

---

## Step 7: Open the App

Navigate to **[http://localhost:3000](http://localhost:3000)** in your browser.

You should see the **Tech Events Aggregator** dashboard with:
- **Sync Health** stats (initially all zeroes)
- **Trigger Scrape** buttons for `confs_tech`, `devpost`, and `all`
- **Upcoming Events** feed (empty until you run a scrape)

Click **"Scrape all"** to populate the dashboard with real events.

---

## Project Structure

```
tep/
├── app/                          # Next.js App Router
│   ├── api/scrape/route.ts       # POST endpoint to trigger scraping
│   ├── ConvexClientProvider.tsx   # Convex React provider
│   ├── globals.css               # Tailwind v4 styles
│   ├── layout.tsx                # Root layout
│   └── page.tsx                  # Main dashboard page
│
├── convex/                       # Convex backend
│   ├── _generated/               # Auto-generated types (do NOT edit)
│   ├── internal/
│   │   ├── ingest.ts             # Event upsert + embedding scheduling
│   │   ├── normalizer.ts         # Shared types & text utilities
│   │   └── vectorSync.ts         # OpenAI embedding + Supabase sync
│   ├── scrapers/
│   │   ├── confsTech.ts          # confs.tech scraper (GitHub JSON)
│   │   └── devpost.ts            # Devpost scraper (JSON API)
│   ├── events.ts                 # Public queries (feed, stats)
│   └── schema.ts                 # Database schema definition
│
├── lib/                          # Shared utilities
│   ├── embeddings.ts             # OpenAI embedding helper
│   └── supabase.ts               # Supabase client helper
│
├── .env.local                    # Environment variables (git-ignored)
├── package.json                  # Dependencies & scripts
├── tsconfig.json                 # TypeScript configuration
└── next.config.ts                # Next.js configuration
```

---

## Available Scripts

| Command                          | Description                                   |
| -------------------------------- | --------------------------------------------- |
| `pnpm install`                   | Install all dependencies                      |
| `pnpm run dev`                   | Start Next.js dev server (port 3000)          |
| `pnpm run build`                 | Create production build                       |
| `pnpm run lint`                  | Run ESLint                                    |
| `pnpm exec convex dev`           | Start Convex in watch mode                    |
| `pnpm exec convex dev --once`    | Push functions once + generate types          |
| `pnpm exec convex login`         | Authenticate with Convex                      |
| `pnpm exec tsc --noEmit`         | Type-check without emitting files             |

---

## Troubleshooting

### "Module not found" errors in `convex/_generated/`
The generated types are missing. Run:
```bash
pnpm exec convex dev --once
```

### Scraper returns no events
- **confs.tech**: Fetches from GitHub — check your internet connection.
- **Devpost**: Uses `https://devpost.com/api/hackathons`. If it returns a non-200 status, Devpost may be blocking requests from your network.

### Embedding sync fails
This is expected if you haven't configured `OPENAI_API_KEY` and Supabase credentials. Events will still be scraped and displayed — the `embeddingStatus` will show as `failed` instead of `synced`.

### `pnpm install` fails or hangs
Try clearing the cache and reinstalling:
```bash
pnpm store prune
rm -rf node_modules
pnpm install
```

### Port 3000 already in use
```bash
# Find and kill the process using port 3000
# Windows:
netstat -ano | findstr :3000
taskkill /PID <PID> /F

# macOS/Linux:
lsof -i :3000
kill -9 <PID>
```

---

## Getting Help

- **Convex Dashboard**: [dashboard.convex.dev](https://dashboard.convex.dev) — view logs, data, and function status
- **Convex Docs**: [docs.convex.dev](https://docs.convex.dev)
- **Next.js Docs**: [nextjs.org/docs](https://nextjs.org/docs)
