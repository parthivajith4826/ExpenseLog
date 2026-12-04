# Expense Log

A small web app to log the money in one shared bank account, split into accounts (one per person).
It uses React (Vite) for the page, Supabase for the database and PIN login, and Vercel for hosting.

**Features**
- **PIN / password lock**, auto-lock after inactivity
- **Accounts**: add, rename, recolour, archive; optional monthly budget with a warning bar
- **Quick add**: amount, account, spent / received / transfer between accounts, note, date, quick-note buttons
- **Paste a bank SMS**: in the add form, paste the message and the amount, spent / received and date are filled in.
  You check the account and type the note. A warning shows if the same amount was already logged that day.
- **Categories**: Food, Travel, Bills… (your own list). Picked automatically from the note, learns from what you choose.
- **Dashboard**: bank total, each account's balance and this month's in / out, where the money went (by category),
  biggest expenses, spending per day
- **Month summary**: for one person or the whole account; send on WhatsApp, copy, or print / save as PDF
- **Daily log**: amount (green = in, red = out), date and note on each line. Filter by any date range, amount range,
  account, type, category or "no note"; search notes; sort by date or amount; totals for what is shown
- **Undo**: deleting an entry shows an Undo button for a few seconds
- **Import / Export**: Excel backup that can be imported back; one-time import of a hand-made sheet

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
   - Check: in the left menu, **Table Editor** should now show `accounts`, `categories` and `transactions`.
   - **Already set up an earlier version?** Run these instead, one after the other (each is safe to run again):
     1. `supabase/migrations/002_accounts.sql`: moves your Parthiv / Ajith entries into accounts.
     2. `supabase/migrations/003_categories.sql`: adds spending categories.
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
6. The first time, the app asks you to create the accounts (one per person).
7. Go to **Import / Export**, choose `Expense Sheet.xlsx`, check the preview, and press **Import**.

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

- **Spent** takes money out of that account. **Received** adds to it.
- **Transfer** moves money from one account to another (for example, one person borrows from another). The bank total stays the same.
- **Bank total = the sum of all accounts.** It is always calculated from the entries, never typed.
- An account below zero (shown in red) has spent someone else's money.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Almost there" screen | `.env.local` is missing or a value is empty. Restart `npm run dev` after editing it. |
| "Wrong PIN" | The PIN is the password of the user in Supabase → Authentication → Users. Reset it there if needed. |
| "Email not confirmed" | Recreate the user with **Auto Confirm User** ticked. |
| Data does not load / permission error | Run `supabase/schema.sql` (new project) or the migration (old project) again in the SQL Editor. |
| "column account_id does not exist" | The database is still the first version. Run `supabase/migrations/002_accounts.sql`. |
| Yellow bar "Categories need a small database update" | Run `supabase/migrations/003_categories.sql` in the SQL Editor, then reload. |
| Supabase project paused | Free projects pause after about a week with no use. Open the Supabase dashboard and click **Restore**. |
