# One diary on your laptop and your phone

Daybook works without any of this. To have the same diary on several devices it needs two things: an account service that holds a copy of your records, and one web address that every device opens.

The account service is [Supabase](https://supabase.com). Its free plan is enough for one person's diary. You create it in your own name, so the data is yours.

## 1. Create the account service

1. Sign up at <https://supabase.com> and create a **new project**. Choose a region near you and let it generate the database password. Daybook never needs that password.
2. Open **SQL Editor**, paste the whole of [`supabase/schema.sql`](../supabase/schema.sql), and run it once. It creates the tables, the rules that let only the owner of a record see it, and a private place for photos.
3. Open **Project Settings, API Keys**. You need the **Project URL** and the **publishable** key (`sb_publishable_…`). Never use the secret key.

## 2. Tell Daybook about it

Copy `.env.example` to a new file named `.env.local` in this folder and fill in both values:

```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Start Daybook again. *Settings, Your devices* now offers to create an account. `.env.local` stays out of Git.

## 3. Put Daybook at an address your phone can open

`http://localhost:2027` exists only on your laptop, so the phone needs a real address. Any host for static sites will do. With [Vercel](https://vercel.com), [Netlify](https://www.netlify.com) or [Cloudflare Pages](https://pages.cloudflare.com), which all accept a private GitHub repository:

1. Import the repository.
2. Build command `npm run build`, output folder `dist`.
3. Add the two `VITE_…` values from step 2 as environment variables.
4. Deploy. You get an `https://…` address.

In Supabase, open **Authentication, URL Configuration**. Set **Site URL** to that address, and add both it and `http://localhost:2027` to **Redirect URLs**. The links in confirmation and new-password emails need this.

Anyone who has the address can open an empty Daybook there, but not your diary. If nobody else should be able to create an account, turn off **Allow new users to sign up** in **Authentication, Sign In / Providers** once you have made yours.

## 4. Connect your devices

1. **First the laptop that already holds your diary.** Open Daybook there, go to *Settings, Your devices, Create an account*, and wait for **Synced ✓**. What is on the laptop is added to the account.
2. **Then the phone.** Open the `https://…` address, tap *Sign in to your account* on the first screen, and your diary opens. Use the browser menu's *Add to Home screen* to keep it like an app.

The diary at `localhost:2027` and the one at the `https://…` address are separate in the browser, but signed in to the same account they hold the same records. From then on you can use the web address everywhere.

## What to expect

| You see | It means |
| --- | --- |
| Synced ✓ | The account has everything, and so do you |
| Syncing… | Changes are on their way |
| Offline | Keep writing. Changes wait on this device, even if you close Daybook, and go out when the connection is back |
| Sync failed, Retry | The account answered with an error. Nothing is lost on this device. It also tries again by itself |

- **Changes arrive** on other open devices within about a second or two. A device that was closed catches up when it is opened.
- **The same record changed in two places** is joined: different fields are both kept, and for the same field the later change stands. Longer notes are kept one under the other. If one journal page was rewritten on two devices, both versions stay, the second as a page of its own.
- **Deleting** deletes on every device, unless the record was changed somewhere after that.
- **Stays on one device:** the journal passphrase, permission for notifications, the running timer and the date of the last backup file.
- **Signing out** keeps the diary on that device and stops it from following the others.
- *Erase everything* in Settings erases the account's copy and every device that uses it. To clear one device only, sign out there first.

## Privacy

Every table has row level security: the database itself compares the owner of each record with the person who is signed in. Photos are in a private bucket with one folder per person. The connection is encrypted, but the records are **not end-to-end encrypted**: whoever administers the Supabase project, which is you, can read them in its dashboard. Use a long password, and turn on two-step sign-in for your Supabase account.

Free Supabase projects are paused after a stretch without use. Your devices keep the whole diary, so nothing is lost; resume the project in its dashboard and syncing goes on.
