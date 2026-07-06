# PDF Merger

A small Next.js app: sign up / log in, then merge up to 100 PDFs into one file and download it.

**Stack:** Next.js 14 (App Router) · TypeScript · Prisma (SQLite by default) · Tailwind CSS · NextAuth (Credentials provider) · pdf-lib

## How it works

- `/` redirects to `/dashboard` if you're logged in, otherwise to `/login`.
- `/login` and `/signup` are public pages. Signup hashes the password with bcrypt and stores the user in the database via Prisma.
- `/dashboard` is protected by `middleware.ts` — anyone without a valid session is bounced to `/login`.
- On the dashboard, `PdfMerger.tsx` lets you drag-and-drop or pick PDFs (max 100), reorder them, then POSTs them as `multipart/form-data` to `/api/merge`.
- `/api/merge` checks the session server-side, validates file count/type with `pdf-lib`, merges all pages in order, and streams the merged PDF back as a download.

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env and set NEXTAUTH_SECRET to a real random string, e.g.:
openssl rand -base64 32

# 3. Create the database (SQLite file, no external DB needed for local dev)
npx prisma migrate dev --name init

# 4. Run the dev server
npm run dev
```

Visit http://localhost:3000 — you'll land on the login page. Click "Sign up" to create an account, then log in.

## Switching from SQLite to Postgres/MySQL (recommended for production)

1. In `prisma/schema.prisma`, change:
   ```prisma
   datasource db {
     provider = "postgresql" // or "mysql"
     url      = env("DATABASE_URL")
   }
   ```
2. Set `DATABASE_URL` in `.env` to your real connection string (e.g. from Supabase, Neon, Railway, PlanetScale).
3. Run `npx prisma migrate dev --name init` again.

## Notes on the 100-file limit and large uploads

- The 100-file cap is enforced both in the UI (`PdfMerger.tsx`) and again server-side in `/api/merge/route.ts`, so it can't be bypassed by calling the API directly.
- If you deploy to a platform with a request body size limit (e.g. Vercel's default is 4.5MB per serverless function payload), merging many/large PDFs may hit that ceiling. Options if you outgrow it:
  - Deploy on a platform without that limit (a Node server, Docker container, Railway, Render, a VPS, etc.), or
  - Adjust the size limit in your hosting platform's function config, or
  - Switch to uploading files to object storage first and merging in a background job/queue for very large batches.
- There's no inherent limit in the code itself on individual file size — only the 100-file count cap.

## Project structure

```
prisma/schema.prisma          User model (email + hashed password)
src/lib/prisma.ts             Prisma client singleton
src/lib/auth.ts               NextAuth config (Credentials provider, JWT sessions)
middleware.ts                 Protects /dashboard and /api/merge
src/app/login/                Login page + form
src/app/signup/               Signup page + form
src/app/dashboard/            Protected home page after login
src/app/api/auth/[...nextauth] NextAuth route handler
src/app/api/auth/signup       Signup API (hashes password, creates user)
src/app/api/merge             Merge API (pdf-lib, returns merged PDF)
src/components/PdfMerger.tsx  Core UI: file picker, reorder, merge, download
```

## Next steps you might want

- Email verification on signup.
- Rate limiting on `/api/merge` and `/api/auth/signup`.
- A "recent merges" history stored per user in the database.
- Progress bar for very large uploads.
