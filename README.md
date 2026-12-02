# Expense Log: Parthiv & Ajith

A small web app to log daily money in and out of the one bank account that holds Parthiv's and Ajith's money.
It uses React (Vite) for the page, Supabase for the database and PIN login, and Vercel for hosting.

**Features:** quick add · live balances (bank total / Parthiv / Ajith / who owes whom) · daily log grouped by date ·
edit and delete · filters and search · quick-note buttons · Excel import (fixes mixed-up dates) · reconcile with bank ·
transfers between you · monthly summary · recurring payments · Excel/CSV export · PIN lock with auto-lock ·
charts · "no note" reminder.

---

## Part 1: Create the database in Supabase (about 10 minutes)

1. Go to **https://supabase.com** and click **Start your project**. Sign in with GitHub or email.
2. Click **New project**.
   - Organization: the default one is fine.
   - Project name: `expense-log`
   - Database password: click **Generate a password** and save it somewhere (you won't need it for this app).
   - Region: **South Asia (Mumbai)** (closest to you).
   - Click **Create new project** and wait 1–2 minutes.
3. Make the tables:
   - In the left menu, open **SQL Editor**, then **New query**.
   - Open the file `supabase/schema.sql` from this folder, copy **everything**, and paste it in.
   - Click **Run**. You should see "Success. No rows returned".
   - Check: in the left menu, **Table Editor** should now show `transactions`, `recurring` and `reconciliations`.
4. Create your PIN login:
   - Left menu: **Authentication**, then **Users**, then **Add user**, then **Create new user**.
   - Email: your email (any email you own).
   - Password: your **6-digit PIN**, e.g. `482915`. This is the PIN you will type in the app.
   - Tick **Auto Confirm User**, then click **Create user**.
5. (Recommended) Stop strangers from signing up:
   - **Authentication**, then **Sign In / Providers** (or **Providers**, then **Email**): turn **off** "Allow new users to sign up".

## Part 2: Copy your credentials (keys)

You need 3 values:

| Name in the app | Where to find it in Supabase |
|---|---|
| `VITE_SUPABASE_URL` | Click the **Connect** button at the top of the project page (or **Project Settings**, then **Data API**). Copy the **Project URL**, which looks like `https://abcdxyz.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | **Project Settings**, then **API Keys**. Copy the **Publishable key** (`sb_publishable_…`). If you only see "Legacy API keys", copy the **anon public** key instead |
| `VITE_LOGIN_EMAIL` | The email you used in step 4 |

> ⚠️ Never use the **secret** / **service_role** key in this app. The publishable/anon key is safe to be in a webpage
> because the tables only answer to a signed-in user (that's what the PIN login does).

## Part 3: Run it on your computer

1. Install **Node.js LTS** from https://nodejs.org (just click Next through the installer).
2. Open this `expense-app` folder in VS Code, then open a terminal (**Terminal**, then **New Terminal**).
3. Copy `.env.example` to a new file called `.env.local` and paste your 3 values:
   ```
   VITE_SUPABASE_URL=https://abcdxyz.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_xxxxxxxx
   VITE_LOGIN_EMAIL=you@example.com
   ```
4. Run:
   ```
   npm install
   npm run dev
   ```
5. Open the link it prints (usually http://localhost:5173) and type your PIN.
6. Go to **Import / Export**, choose `Expense Sheet.xlsx`, check the preview, and press **Import**.

## Part 4: Put it online with Vercel (free)

1. Put the code on GitHub:
   - Create a free account at https://github.com, then click **New repository**. Name it `expense-log`, choose **Private**, and click **Create**.
   - In the VS Code terminal, inside the `expense-app` folder:
     ```
     git init
     git add .
     git commit -m "Expense log app"
     git branch -M main
     git remote add origin https://github.com/YOUR-USERNAME/expense-log.git
     git push -u origin main
     ```
     (`.env.local` is **not** uploaded. `.gitignore` keeps your keys off GitHub.)
2. Go to **https://vercel.com** and **Sign up with GitHub**.
3. Click **Add New…**, then **Project**, then **Import** next to `expense-log`.
4. Vercel detects **Vite** automatically. Open **Environment Variables** and add the same 3 values
   (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_LOGIN_EMAIL`).
5. Click **Deploy**. After about 1 minute you get a link like `https://expense-log-xyz.vercel.app`.
6. On your phone, open the link in Chrome, then **⋮** and **Add to Home screen**. It now works like an app.

Every time you `git push` a change, Vercel updates the site automatically.
If you change environment variables later, go to **Deployments**, then **⋯**, then **Redeploy**.

---

## How the money is calculated

- **Spent** takes money out of that person's share. **Received** adds to it.
- **Transfer** moves money from one person to the other (for example, Parthiv borrows from Ajith). The bank total stays the same.
- **Bank total = Parthiv + Ajith.** It is always calculated from the entries, never typed.
- **Who owes whom** = transfers (loans) plus any amount a person spent beyond their own share.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Almost there" screen | `.env.local` is missing or a value is empty. Restart `npm run dev` after editing it. |
| "Wrong PIN" | The PIN is the password of the user in Supabase → Authentication → Users. Reset it there if needed. |
| "Email not confirmed" | Recreate the user with **Auto Confirm User** ticked. |
| Data does not load / permission error | Run `supabase/schema.sql` again in the SQL Editor. |
| Supabase project paused | Free projects pause after about a week with no use. Open the Supabase dashboard and click **Restore**. |
