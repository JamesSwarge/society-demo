# Bhavik Riverside: maintenance payment portal

This fork of OpenSociety (MIT, see `LICENSE`) is set up for one society.

- **Flats:** 28 across 7 floors. Each floor has 101 and 102 in **A wing** and 103 and 104 in **B wing**, and the same pattern runs up to 701 to 704.
- **Maintenance:** ₹1,500 every month from January 2015, plus ₹50,000 one-time maintenance per flat.
- **Login:** Google (Gmail) only, through Clerk.
- **Admin (secretary):** `james.swarge.fe@gmail.com` gets full access, can verify or reject proofs, record payments and edit everything.
- **Members:** they upload payment proofs and view or download the payment report. They cannot edit anything.

## How it works

1. A member signs in at `/member` with Google. The secretary approves them under **Members** and links them to their flat.
2. The member uploads a photo or PDF of the payment and enters the amount, date and method. Lump sums such as 3, 5, 6 or 12 months are fine.
3. The secretary opens **Payment proofs**, checks the file, and picks the months it covers (and, if it applies, the one-time charge). The form suggests the oldest unpaid months automatically. If the amount is short, the last month shows as part-paid.
4. **Payment report** shows every flat by month and year since 2015, colour-coded as paid, part-paid or due. It downloads as PDF or Excel, and can be shared to WhatsApp or email or with the phone's share sheet.
5. For old payments with no proof, the secretary uses **Record a payment**, where a file is optional.

## One-time setup

### 1. Database (Neon, free)
Create a project at neon.tech and copy the connection string. Then, from the repo root:

```powershell
$env:DATABASE_URL = 'postgresql://...'
pnpm --filter @opensociety/db db:migrate
pnpm --filter @opensociety/api setup:bhavik
```

`setup:bhavik` creates the 28 flats, the monthly bills from 2015-01 to this month, and the ₹50,000 one-time bills. It is safe to run again. Bills for new months are created automatically by the Worker cron on the 1st.

### 2. Clerk (Google-only login, free)
1. Create a Clerk application.
2. Under **User & Authentication → Email, phone, username**, turn **off** email and password sign-in. Under **Social connections**, turn **on Google only**.
3. For production, add your own Google OAuth client ID and secret.
4. Under **Webhooks**, add the endpoint `https://<api-host>/webhooks/clerk` with the `user.created`, `user.updated` and `user.deleted` events. Copy the signing secret.

### 3. API on Cloudflare Workers (free plan)
From `apps/api`:

```powershell
pnpm exec wrangler login
pnpm exec wrangler r2 bucket create bhavik-riverside-uploads
pnpm exec wrangler secret put DATABASE_URL -c wrangler.free.jsonc
pnpm exec wrangler secret put CLERK_SECRET_KEY -c wrangler.free.jsonc
pnpm exec wrangler secret put CLERK_PUBLISHABLE_KEY -c wrangler.free.jsonc
pnpm exec wrangler secret put CLERK_WEBHOOK_SECRET -c wrangler.free.jsonc
pnpm exec wrangler deploy -c wrangler.free.jsonc
```

Before deploying, set `WEB_ORIGINS` in `wrangler.free.jsonc` to the web address. R2 asks for a payment method to be on file, but 10 GB is free.

### 4. Web app
Build with:

```powershell
$env:VITE_API_URL = 'https://bhavik-riverside-api.<you>.workers.dev'
$env:VITE_CLERK_PUBLISHABLE_KEY = 'pk_live_...'
$env:DEPLOY_ENV = 'production'
pnpm --filter @opensociety/web build
```

The web app is a server-rendered Node app, started with `pnpm --filter @opensociety/web start`. Host it on any Node host. Running it on Cloudflare too needs the Cloudflare Vite plugin, which is not yet added.

### 5. First login
Sign in with `james.swarge.fe@gmail.com`. Because it is in `ADMIN_EMAILS`, it becomes admin automatically. Open `/admin/society` to fill in the society address.

## Secrets
Never commit `.env`, `.dev.vars` or any key. They are gitignored.
