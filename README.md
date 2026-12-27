# Locker — Personal Document Vault

A clean, DigiLocker-inspired personal document vault built with **React**, **TypeScript**, **Tailwind CSS**, and a zero-dependency **Node.js** backend. Store your important documents in neat folders, upload real files, and grant or revoke **View Only** / **Can Download** access for family members or anyone by email.

---

## Features

- **4 Default Folders** created automatically for every new account:
  1. **Government Doc** *(Aadhaar, PAN, Passport, etc.)*
  2. **College Doc** *(Marksheets, Degrees, Student IDs)*
  3. **Personal** *(Insurance, Medical, Receipts)*
  4. **Private Doc** *(Property Deeds, Contracts, Safe Notes)*
- **Custom Folders (`+ New folder`)**: Create, color-code, rename, and delete your own folders.
- **Document CRUD + Real File Uploads**:
  - Add, edit, search, and delete documents with optional document number, expiry date, and notes.
  - Attach real files (**PDF, PNG, JPG, WEBP, TXT** up to **5 MB**) stored locally on disk in `server/uploads/`.
  - Preview **PDFs and images inline** inside the browser and download them directly.
- **Simple Email-Based Sharing (*Who has access*)**:
  - Share an **entire folder** or a **single document** with any email address.
  - Choose between **View Only** (downloads blocked server-side with `403 Forbidden`) and **Can Download**.
  - Update permissions or **Revoke** access in one click.
  - Dedicated **Shared with me** tab with clickable shared folders, **Copy my email**, and 4-second live auto-refresh.
- **Real Authentication & Activity Log**:
  - Email + password signup/login using `scrypt` password hashing with per-user random salt and `timingSafeEqual` verification.
  - `HttpOnly; SameSite=Lax` server-side session cookies persisted to disk.
  - Every upload, preview, download, share, permission change, and revoke action is logged in the **Activity Log**.
- **Clean Public Website**: Landing page with product overview, folder preview, and direct Sign in / Create account entry.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons |
| Backend | Node.js built-in `node:http`, `node:crypto`, `node:fs` (zero extra backend dependencies) |
| Storage | Local JSON database (`server/locker-db.json`) + file uploads (`server/uploads/`), both git-ignored |
| Optional DB Blueprint | [`supabase/schema.sql`](./supabase/schema.sql) preserved for future Postgres/Supabase migration |

---

## Project Structure

```text
locker/
├── public/
│   └── favicon.svg
├── server/
│   └── index.mjs              # REST API, scrypt auth, file storage, sharing rules
├── src/
│   ├── components/
│   │   ├── AuthModal.tsx      # Sign in / Create account modal
│   │   ├── Icons.tsx          # Brand mark
│   │   └── VaultWorkspace.tsx # DigiLocker-style workspace, folders, uploads & sharing
│   ├── lib/
│   │   ├── api.ts             # Typed API client & file upload helper
│   │   └── types.ts           # Shared TypeScript interfaces & formatting utils
│   ├── App.tsx                # Public landing website & auth gate
│   ├── index.css              # Tailwind CSS entry & base styles
│   └── main.tsx               # React entry point
├── supabase/
│   └── schema.sql             # Optional Postgres / Supabase schema & RLS policies
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts             # Proxies /api -> http://127.0.0.1:3001
```

---

## Getting Started Locally

### Prerequisites
- **Node.js 18+** (tested on Node v25)

### 1. Install dependencies
```bash
npm install
```

### 2. Start both servers (in two terminals)

**Terminal 1 — Backend API & file storage server (port `3001`):**
```bash
npm run dev:api
```

**Terminal 2 — Frontend Vite dev server (port `5173`):**
```bash
npm run dev
```

Open **http://127.0.0.1:5173/** in your browser.

---

## Pre-Seeded Test Accounts

Both accounts use the password **`locker123`**:

| Account | Email | Purpose |
| --- | --- | --- |
| **Aditi (Owner)** | `aditi@locker.local` | Has sample documents across all 4 default folders (*Government Doc* is already shared with Rohan) |
| **Rohan (Shared)** | `rohan@locker.local` | Sees *Government Doc* inside **Shared with me** |

You can also click **Create account** to register your own fresh locker with the 4 default folders.

---

## How Sharing Works

1. **To grant access:** Open **Who has access** (or click **Share** on any folder/document card), pick the folder or document, enter the recipient's email address, choose **View Only** or **Can Download**, and click **Grant access**.
2. **To view shared items:** The recipient signs in with that exact email and opens **Shared with me** (auto-refreshes every 4 seconds).
3. **To revoke access:** Change the permission dropdown or click **Revoke** inside **Who has access**.

---

## API Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create account + 4 default folders |
| `POST` | `/api/auth/login` | Sign in (sets `HttpOnly` session cookie) |
| `POST` | `/api/auth/logout` | Sign out & clear session |
| `GET` | `/api/workspace` | Load folders, documents, shares, incoming shares & logs |
| `POST` | `/api/folders` | Create custom folder |
| `PUT` / `DELETE` | `/api/folders/:id` | Rename or delete custom folder |
| `POST` | `/api/documents` | Create document (with optional base64 file up to 5 MB) |
| `GET` / `PUT` / `DELETE` | `/api/documents/:id` | View (logged), update, or delete document |
| `GET` | `/api/documents/:id/file` | Preview inline (`?download=1` enforces `download` permission) |
| `POST` | `/api/shares` | Grant folder or document access by email |
| `PATCH` / `DELETE` | `/api/shares/:id` | Update permission or revoke access |

---

## Scripts

```bash
npm run dev        # Start Vite frontend dev server
npm run dev:api    # Start Node.js API server (port 3001)
npm run typecheck  # Run TypeScript type checking
npm run build      # Typecheck and build production bundle to dist/
npm run preview    # Preview production build locally
```

---

## Security Notes

- Never store plaintext banking passwords, PINs, or OTPs inside document notes.
- `server/locker-db.json` and `server/uploads/` are listed in `.gitignore` so personal documents and local accounts are never committed to Git.
- For production hosting with managed authentication, cloud file storage, and Postgres Row Level Security, migrate the API layer to Supabase using [`supabase/schema.sql`](./supabase/schema.sql).
