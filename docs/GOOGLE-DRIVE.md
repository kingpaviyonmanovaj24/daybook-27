# One diary on your laptop and your phone, kept in your Google Drive

Daybook works without any of this. With it, you sign in with Google on each device and every device shows the same diary. The copy is kept in **your own** Google Drive, in a hidden folder that only Daybook can open.

You do steps 1 to 3 once. Allow about half an hour. All of it is free for personal use.

## 1. Create the key at Google

Open <https://console.cloud.google.com> and sign in with your Google account.

1. **Project.** Open the project list at the top, choose **New project**, name it `Daybook`, create it, and make sure it is the selected one.
2. **Drive API.** Go to **APIs & Services, Library**, search for **Google Drive API**, open it and choose **Enable**.
3. **What people see.** Go to **Google Auth platform, Branding** and choose **Get started**. App name `Daybook`, your email as the support address, audience **External**, your email as the contact.
4. **Permission.** Under **Data Access**, choose **Add or remove scopes** and tick exactly these four:
   - `openid`
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`
   - `https://www.googleapis.com/auth/drive.appdata`
5. **The key itself.** Under **Clients**, choose **Create client**, type **Web application**, name `Daybook web`. Under **Authorized redirect URIs** add this address, with the slash at the end:

   ```
   http://localhost:2027/
   ```

   Leave "Authorized JavaScript origins" empty. Create it, and copy the **Client ID** and the **Client secret** straight away: Google may show the secret only once.
6. **Who may sign in.** Under **Audience**, add your own address as a test user, or choose **Publish app**. See "Testing or published" below: while it says *Testing*, you have to sign in again every 7 days.

## 2. Run it on your laptop

Copy `.env.example` to a new file named `.env.local` in this folder and fill in three lines:

```
GOOGLE_CLIENT_ID=....apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=...
SESSION_SECRET=...
```

For `SESSION_SECRET`, make a long random text with this command and paste what it prints:

```powershell
node -e "console.log(crypto.randomBytes(48).toString('base64url'))"
```

`.env.local` stays out of Git. **Never paste the client secret into a chat, a commit or a `VITE_` variable.** Then:

```powershell
npm start
```

Open *Settings, Google Drive* and choose **Sign in with Google**.

## 3. Put it at an address your phone can open

`http://localhost:2027` exists only on your laptop. The phone needs an `https://` address, on a host that can also run the one small function in `api/auth.js`. [Vercel](https://vercel.com) does both and reads the `api` folder by itself.

1. Push this project to GitHub, then on Vercel choose **Add New, Project** and import it. It recognises Vite. Build command `npm run build`, output folder `dist`.
2. Before deploying, add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and a **new** `SESSION_SECRET` under **Environment Variables**. Changing one later only takes effect after a new deployment.
3. Deploy, and note the address, such as `https://daybook-yourname.vercel.app`.
4. Back at Google, under **Clients, Daybook web**, add that address **with a slash at the end** as a second redirect URI.

Plain file hosts, such as GitHub Pages, cannot run the function, so signing in does not work there. The preview addresses Vercel makes for each branch are not registered at Google either; use the main address.

Anybody who finds the address gets an empty Daybook of their own, never yours.

## 4. Connect your devices

1. **First the browser that already holds your diary.** Open *Settings, Storage* and **Save a backup**. Then sign in under *Settings, Google Drive* and wait for "records from this device were read back from Google Drive and matched".
2. **Then the phone.** Open the `https://` address, tap **Sign in with Google** on the first page, and your diary opens. *Add to Home screen* in the browser menu keeps it like an app.

The diary at `localhost:2027` and the one at the `https://` address are separate in the browser, but signed in to one Google account they become the same diary. Do the first step at `localhost:2027`; afterwards you can use the web address everywhere.

**To check it:** add a task on the laptop, bring Daybook to the front on the phone, tick the task there, and look at the laptop again. Each step takes up to about 25 seconds.

## What to expect

| You see | It means |
| --- | --- |
| Saving... | Changes are on their way to Drive |
| Saved to Google Drive. | Drive has confirmed that it holds everything written here |
| Synchronizing... | News from your other devices is being fetched |
| Offline. | Keep writing. Changes wait on this device, even if you close Daybook |
| Synchronization failed. | The reason stands beside it. Nothing is lost here, and it tries again by itself |
| Last synchronized: … | The last moment this device and Drive agreed |

- **This is not instant.** Drive cannot call Daybook when something changes, so Daybook asks: every 20 seconds while it is in front, every 3 minutes behind other windows, and at once when it comes to the front or the connection returns. A phone does nothing while Daybook is closed; it catches up when opened.
- **The same record changed in two places** is joined. Different fields are both kept; for one field the later change stands; longer notes are kept one under the other. A journal page rewritten on two devices stays as two pages, the second marked "another version".
- **Deleting** deletes on every device, unless the record was changed somewhere after that.
- **Stays on one device:** the journal passphrase, permission for notifications, the running timer and the date of the last backup file.
- **Signing out** closes your diary on that device and shows the first page. The copy stays hidden in that browser, unencrypted, unless you tick *Also remove the copy on this device*.
- **Each Google account has its own diary**, also in the same browser. Pages written while nobody is signed in join the account that signs in next.
- *Erase everything* empties your Drive folder and every device that uses it.

## Testing or published

| | Testing | Published (*In production*) |
| --- | --- | --- |
| Who can sign in | Only the test users you list, at most 100 | Anyone with a Google account |
| How long a sign-in lasts | 7 days, then sign in again | Until you sign out, withdraw access, or do not open Daybook for 6 months |

Publishing needs the **Branding** page to be filled in first. The Audience page of a project says that until an app is verified at most 100 people can use it, counted over its whole life.

## Getting it verified

Verification puts the name Daybook and its logo on Google's sign-in page. Because Daybook asks only for permissions Google calls *non-sensitive*, only its [branding](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification) is checked. The two pages it needs are part of Daybook: `about.html` and `privacy.html`.

Below, `https://YOUR-ADDRESS` is the address from step 3.

1. **Prove the address is yours.** In [Google Search Console](https://search.google.com/search-console), signed in with the account that owns the Google Cloud project, add `https://YOUR-ADDRESS/`. With your own domain, use the DNS record it offers. With a free `vercel.app` address, choose **URL prefix**, then **HTML file**, put that file into the `public` folder, and deploy.
2. **Fill in the Branding page** of the project:
   - App name `Daybook`, and the logo `docs/google/daybook-logo-120.png`
   - Home page `https://YOUR-ADDRESS/about.html`
   - Privacy policy `https://YOUR-ADDRESS/privacy.html`
   - Authorized domain: `YOUR-ADDRESS` without `https://`
3. **Publish the app** under **Audience**.
4. On the **Branding** page choose **Verify branding**. It often takes minutes; if a person has to look, usually 2 to 3 business days. Watch your email.
5. When it says **Ready to publish**, choose **Publish branding** within 7 days, or it has to be checked again.

Google refuses pages on addresses whose ownership cannot be proven. It does not say how it treats free `vercel.app` addresses. If it refuses yours, connect a domain of your own to Vercel, register it as a redirect URI, and submit again. If Daybook ever uses data in a new way, change `public/privacy.html` first.

## Limits

- **Requests:** Google allows [325,000 units a minute for each person](https://developers.google.com/workspace/drive/api/guides/limits). Looking for news costs 100 and saving a file 50, so an open Daybook uses a few hundred. When Google asks for a pause, Daybook waits longer each time and carries on.
- **Space:** a very busy year of records is around 5 MB, and a photo usually a few hundred KB. It counts towards your normal Google storage, shared with Gmail and Photos. When that is full, Daybook says so and keeps everything here. It has no permission to see how full your account is.

## What runs on a server

Only `api/auth.js`. A browser cannot keep a secret, so this function swaps your sign-in for short-lived access tokens. It keeps nothing: the long-lived token is encrypted into a cookie that page scripts cannot read. The access token exists only in memory and is gone when the page closes. **Your diary never passes through it;** it goes straight between your browser and Google.

Reminders by email while Daybook is closed do not come from here either. They are sent by the small script in your own Google account: *Settings, Reminders, Reminders in your Gmail*.

## Privacy

Google encrypts what it stores, but the diary is **not end-to-end encrypted**: whoever can get into your Google account could get to it. Turn on two-step verification. In Google Drive's settings, under **Manage apps**, you can see Daybook, delete its hidden data, or disconnect it.

## When something does not work

| You see | Do this |
| --- | --- |
| Google sign-in is not set up for this copy of Daybook | The three values are missing. Check `.env.local` or Vercel's environment variables, then restart or deploy again |
| `redirect_uri_mismatch` at Google | The address is not registered exactly. Add it with `https://` and the slash at the end |
| *Access blocked* or *not a test user* | Add the address under **Audience**, or publish the app |
| The Google Drive API is not switched on | Step 1.2. It can take a few minutes to have an effect |
| Google Drive was not allowed | Sign in again and leave the box about Daybook's own data ticked |
