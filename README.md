# DAYBOOK 2027

*A year of becoming.* A private diary, planner and growth journal for 2027, with a mountain that is climbed only by what you actually do.

## Open it

You need [Node.js](https://nodejs.org) 22.22 or newer. The current LTS version is fine.

**On Windows**, double-click `Start Daybook.cmd`. The first time takes a minute while it sets itself up.

**Anywhere else**, or if you prefer a terminal:

```bash
npm install
npm start
```

Daybook opens at <http://localhost:2027>.

### Make it an app

In Chrome or Edge, choose the install icon at the right of the address bar. Daybook then has its own window and its own place in the Start menu, and it opens without a connection and without the terminal, because the browser keeps a copy of it after the first visit.

After changing or updating the code, run `npm start` once more so the browser picks up the new version.

## Where the diary lives

Everything you write is kept in this browser's own database, on this device, under the address `http://localhost:2027`. There is no analytics, and nothing is sent anywhere unless you sign in with Google, and then only to your own Google Drive.

- **To use it on your laptop and your phone,** keep it in your own Google Drive: [docs/GOOGLE-DRIVE.md](docs/GOOGLE-DRIVE.md). It takes a free Google key, a web address and about half an hour, once.
- **Without signing in, another browser or device starts empty.** Move with a backup: *Settings, Storage, Save a backup*, then *Restore a backup* on the other side.
- **Clearing the browser's site data erases the diary.** Save a backup now and then. It is one zip file with every record and photo.
- **Backups are not encrypted.** Keep the file somewhere safe.
- **The journal lock is a curtain, not a safe.** It stops someone who picks up the device. It does not encrypt the pages. A forgotten passphrase can be removed after a 24 hour wait.

*Settings, Storage* also exports the journal as readable pages (Markdown) and every record as spreadsheets (CSV).

## Good to know

- **Reminders** ring, and use the browser's notifications if you allow them, while Daybook is open in a tab or as an app. To get them on your phone with Daybook closed, turn on *Settings, Reminders, Reminders in your Gmail*: a small script in your own Google account emails them to you. Whatever came due meanwhile is also waiting when you return.
- **Days and months review themselves.** When a day is over its report is written from your records, and the next morning Daybook offers to bring along what was left. When a month is over, so is its review. All of them are under *Review, History*.
- **The year is 2027.** Before January 1 you can look around and try things; practice records can be cleared with one button when the year begins.
- **Every number is counted from your records.** An empty day is shown as empty, never as a bad one. How the activity score works is written out, and can be changed, on the *Year in Color* page.
- **Placement preparation** has its own center, under *Goals* in the sidebar.
- Press `?` for the keyboard shortcuts, `Q` to add something from anywhere, and `Ctrl K` to search.

## For development

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server, same address and same diary as the built app |
| `npm start` | Builds, serves and opens the app |
| `npm run build` | Type-checks and builds into `dist` |
| `npm test` | Tests of dates, recurrence, scoring, streaks, storage, backups and more |
| `npm run lint` | Lint |
| `npm run contrast` | Measures every text colour against every surface, in all six lights |
| `npm run scenery`, `npm run icons` | Redraw the landscapes and the icons |

Tests for signing in and syncing run against stand-ins for Google, never a real account.

Two address options exist in development only, so that you can experiment without touching your diary:

- `/?sandbox` opens a separate diary, and `/?sandbox=anything` another one
- `/?now=2027-03-14T18:30` sets the clock to a moment

```
src/
  app/        shell, navigation, routes, welcome
  scene/      the mountain, the sky and the climber
  features/   one folder for each page or tool
  logic/      every rule and number, without any interface
  data/       record definitions, the store, storage, backup
  sync/       Google Drive: signing in, merging, sending and fetching
  lib/        dates, recurrence, clock, notifications
  ui/         shared controls, panels, dialogs and charts
  styles/     the six lights, glass, paper and scenery
  tests/
api/          the one server function: signing in with Google
docs/         how it fits together, and how to use Google Drive
```

How it is built is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
