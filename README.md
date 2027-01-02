# Cutsheet

A designer describes a style and sends a client a link. The client scans themselves with their phone's front camera. The designer gets a measurement sheet for that style, with the sizes that still need a tape clearly marked.

It is a plain website with no build step. It works without an account, keeping records in the browser. Designers with an account also have their records saved to a server (Supabase), can use several devices, and can share styles on a public feed.

Scan photos are measured on the client's phone and then discarded.

If the page closes during a scan, the client's height, name and the sizes from a finished pair of photos wait on their phone, so they can carry on by opening the same link within 30 minutes. Pictures and outlines are never saved. What was kept is removed when the scan finishes, or the next time a scan link is opened after the 30 minutes.

When the designer has an account, the scan link is a short code. The request waits on the server under that code for 60 days, and the client's sizes come back the same way and are cleared from there once the designer's own record is saved. Without an account, requests and results travel inside the links themselves, in the part after `#`, which browsers do not send to the host. Those links are long, and chat apps can cut them off.

The style decides how much of the client is scanned. A shirt needs the head to mid-thigh. Trousers or a skirt alone need the shoulders to the feet, with the face out of the picture if they like. Anything with both needs head to feet. `measuresFor` and `partFor` in `js/styles.js` decide this.

## Put it online

The camera only works on a secure (https) address, so opening `index.html` from a folder is not enough.

On GitHub Pages: open the repository's **Settings, Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save. The address is `https://<owner>.github.io/<repository>/`. Every push to `main` updates it.

Any other static host works too: upload the whole folder.

To try it on one computer: `python3 -m http.server 8000` in this folder, then open http://localhost:8000.

The first scan on a phone downloads about 12 MB (the body tracker). `sw.js` then keeps it on the phone. When a file in `vendor/` or `fonts/` changes, raise the number in `sw.js`.

## Limits

- Results are estimates. Chest is the weakest measurement and is always marked for taping.
- Accuracy has been tested only on computer-generated bodies, never on real people. Tape yourself and a few others first, and watch the **Tape check** page.
- Very large busts, pregnancy, scoliosis, limb differences, wheelchair users and children are untested.
- Without an account, client records live in one browser. Sign in, or use **Settings, Save a backup**.
- Upper-body scans have no feet to measure height against, so they are scaled from average proportions. They are less certain and more sizes are marked for taping.
- Lower-body scans still need the shoulders in view. With the chest hidden too, the body tracker missed more than half of the test pictures.
- Anyone holding a scan link can read the client's name and style in it. Anyone holding a results link can read the name, height and measurements in it.

## Try-on

Designers add styles with a picture to the rail, then see one on a person's photo. `server/tryon.ts` makes the picture with Google's image model, using Cutsheet's own key.

- Set the key as the `GEMINI_KEY` secret on the server's functions, never in this repository. Set a spending limit on it at Google. One-tap try-on opens to everyone once the owner has made one picture with the key, and closes by itself if Google refuses the key or its billing. While it is closed, designers get a **Request a try-on** button that messages the WhatsApp number of whoever runs Cutsheet. Only that person sees the steps for making the picture by hand in the Gemini app.
- Each designer starts with 2 free try-ons. One is used per picture and given back if no picture comes out. Whoever runs Cutsheet adds more in **Settings, Running Cutsheet, Add try-ons**.
- Visitors can try on a shared style only if its designer allows it, using that designer's try-ons, at most 5 a day. The whole site stops at 60 pictures a day. These numbers are in the `private.config` table.
- Try-on sends the person's photo and the style picture through the server to Google. Neither the photo nor the result is stored by Cutsheet. The body scan does not send photos anywhere.
- Every picture carries an "AI preview" label.
- Pictures show the style, not the fit. Prints such as Ankara and very loose garments such as agbada are the likeliest to come out wrong.

## Accounts and the feed

- Anyone can join with an email and password, up to 100 new accounts a day.
- To confirm emails, set two secrets on the server's functions: `MAIL_USER` (a Gmail address made for Cutsheet) and `MAIL_PASS` (an app password for it, which needs 2-Step Verification). Joining and forgotten passwords then need a 6-digit code sent by email. For another provider that accepts port 465, also set `MAIL_HOST` and `MAIL_FROM`. Until then emails are not checked, and whoever runs Cutsheet makes password reset codes in **Settings, Running Cutsheet**.
- Clients and styles are private to their account. A style becomes public only when its designer shares it, together with their name and WhatsApp number. The rules are enforced in the database (`server/`), not in the page.
- **Help improve Cutsheet** is off by default. When a designer turns it on, their clients see an unticked box after a scan. Only if both agree does the server keep that client's scan and tape sizes side by side, with height, cut, date and scan warnings. No name, picture, style or note. Turning it off or deleting the client deletes them. The server checks both permissions itself (`server/10_help_improve.sql`), and the totals are under **Settings, Running Cutsheet**.
- Whoever runs the server can technically read what is stored on it. Try-on photos and results are never stored.
- When the same record is changed on two devices, the newest change wins.
- A free Supabase project pauses after about a week with little use. The app keeps working on each device meanwhile, and saves again once the project is resumed. The free plan has no automatic backups.
- The key in `js/cloud.js` is the public one and is meant to be visible. The secret key must never be put here.

## Test results

44 generated bodies the calibration never saw, average gap in cm: hip 0.9, waist 1.2, thigh 1.1, sleeve 1.1, shoulder 1.2, inside leg 0.9, chest 2.6. Photos had clean outlines, close clothing, correct height, a known phone lean and varied distance, camera height and lens width.

The shoulder reference is set 2.5 cm outside each generated shoulder joint to approximate the shoulder bone a tailor uses. That is an assumption; check it with a tape.

Upper-body scans, 30 generated bodies the calibration never saw: waist 1.8, chest 3.3, hip 2.5, sleeve 1.2, shoulder 1.3, neck 0.7. Lower-body scans, 29 bodies: waist 1.2, hip 1.2, thigh 1.2, inside leg 0.9, waist to floor 1.2. The pictures were the same ones with the rest of the body hidden, not photos taken closer.

The camera runs at 640 by 360 so that phones with 2 GB of memory can cope. On 48 generated bodies the calibration never saw, drawn at 1280 by 720 and shrunk to 640 by 360, average gaps stayed within 0.3 cm of the full-size ones for every measurement. This has not been checked on real people.

## Files

| File | Job |
|---|---|
| `js/designer.js` | Clients, sheet, styles, tape check, settings |
| `js/scan.js` | Client flow, camera, voice, results |
| `js/account.js` | Joining, signing in, account settings, running Cutsheet |
| `js/feed.js` | Feed, designer pages, shared styles |
| `js/cloud.js`, `js/sync.js` | Talking to the server, keeping devices the same |
| `js/store.js` | Records in this browser |
| `server/` | Database rules and the account function |
| `js/tryon.js` | Try-on pictures, through Google's image model |
| `js/pose.js` | Which instruction to give |
| `js/tracker.js` | Body tracking (MediaPipe, Apache 2.0) |
| `js/measure.js`, `js/calibration.js` | Outlines to centimetres |
| `js/confidence.js` | Which sizes to mark for taping |
| `js/styles.js` | Style features, measurement lists, ease |
| `tests/run.mjs` | `node tests/run.mjs` |
| `tools/` | Recalibration: `make_bodies.py` (needs `pip install anny scipy`), `track_photos.cjs` (needs Playwright), `fit.mjs`, `fit_part.mjs`, `holdout.mjs` |

To change starting ease or fit tolerances, edit `EASE` and `TOLERANCE` in `js/styles.js`.

All movement is in `css/motion.css`. It switches off for people who ask their device for reduced motion.

The front page is `js/home.js` and `css/home.css`. Its two pictures, `img/form.webp` and `img/shears.webp`, are AI-generated placeholders made with Canva. Replace them with real photos cut out on a transparent background, keeping the same file names.
