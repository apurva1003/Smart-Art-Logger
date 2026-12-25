# Sm-Art

A planner for an art and crochet teacher: classes, attendance, students, fees, orders and personal tasks.
It is a plain web app with no build step and no dependencies. All data stays on the device.

## Put it on an iPhone

1. In this repository on GitHub, open **Settings**, then **Pages**. Under **Branch**, choose `main` and `/ (root)`, then **Save**.
   After a minute or two the app is at https://apurva1003.github.io/Smart-Art-Logger/.
   Any other static host with HTTPS works too. Only the app's files are uploaded, never personal data.
2. Open the address in Safari, tap **Share**, then **Add to Home Screen**.
3. Open it from the Home Screen **before** entering data. Safari and the Home Screen app keep separate data.

It works offline after the first open. Keep the same web address: moving to a new one starts empty,
so save a backup first and restore it there.

## Run it on a computer

`npm start`, then open http://localhost:8080. Run the tests with `npm test`.

## Publish a change

Change `VERSION` in `sw.js`, then push to `main`. The app then offers an "Update" button.
Add any new file to the list in `sw.js` too (a test checks this).

## Locations and subjects

Both lists are edited in the app under **More**. They are stored in settings, and a deleted entry is only hidden so older classes keep its name and earnings.

## Files

| File | What it does |
|---|---|
| `js/logic.js` | Rules for the schedule, fees, earnings, summary and calendar files |
| `js/db.js` | Storage, backup and restore |
| `js/views.js`, `js/forms.js` | Screens and add/edit forms |
| `css/style.css` | Styles, with the colour themes at the top |
| `js/app.js` | Navigation, taps, autosave, offline start |

## Adding cloud backup later

- `exportAll()` in `js/db.js` returns the full backup as text, and `readBackup()` with `restore()` loads it. Uploading that file is the simplest version.
- For real syncing, every record has a unique `id` and an `updatedAt` time, and deletions are kept as `{id, deleted: true}`.
  `changedSince(time)` returns what to send. Keep the newer `updatedAt` when merging.
- Allow the cloud address in the `Content-Security-Policy` line in `index.html` (add a `connect-src`).
