# Cutsheet

A designer describes a style and sends a client a link. The client scans themselves with their phone's front camera. The designer gets a measurement sheet for that style, with the sizes that still need a tape clearly marked.

It is a plain website: no server, no accounts, no build step. Scan photos are measured on the client's phone and then discarded. Requests and results travel inside the links people send each other, in the part after `#`, which browsers do not send to the host.

## Put it online

The camera only works on a secure (https) address, so opening `index.html` from a folder is not enough.

On GitHub Pages: open the repository's **Settings, Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save. The address is `https://<owner>.github.io/<repository>/`. Every push to `main` updates it.

Any other static host works too: upload the whole folder.

To try it on one computer: `python3 -m http.server 8000` in this folder, then open http://localhost:8000.

The first scan on a phone downloads up to about 20 MB (the body tracker). After that the browser normally keeps it.

## Limits

- Results are estimates. Chest is the weakest measurement and is always marked for taping.
- Accuracy has been tested only on computer-generated bodies, never on real people. Tape yourself and a few others first, and watch the **Tape check** page.
- Very large busts, pregnancy, scoliosis, limb differences, wheelchair users and children are untested.
- Client records live in the designer's browser on one device. Use **Settings, Save a backup**.
- Anyone holding a results link can read the name, height and measurements in it.

## Try-on

Designers add styles with a picture to the rail, then see one on a person's photo. Without a key, the page prepares one combined picture and an instruction to use in the Gemini app. With a Google AI Studio key saved in Settings, the picture is made in the page.

- Try-on sends the person's photo and the style picture to Google. The body scan does not send photos anywhere.
- The key is kept in that browser's local storage. Never put a key in this repository. Set a spending limit on it, and share it only with people you trust, because anyone using that browser can read it.
- The person's photo and the result are not stored by Cutsheet. Every picture made in the page carries an "AI preview" label.
- Pictures show the style, not the fit. Prints such as Ankara and very loose garments such as agbada are the likeliest to come out wrong.

## Test results

44 generated bodies the calibration never saw, average gap in cm: hip 0.9, waist 1.2, thigh 1.1, sleeve 1.1, shoulder 1.2, inside leg 0.9, chest 2.6. Photos had clean outlines, close clothing, correct height, a known phone lean and varied distance, camera height and lens width.

The shoulder reference is set 2.5 cm outside each generated shoulder joint to approximate the shoulder bone a tailor uses. That is an assumption; check it with a tape.

## Files

| File | Job |
|---|---|
| `js/designer.js` | Clients, sheet, styles, tape check, settings |
| `js/scan.js` | Client flow, camera, voice, results |
| `js/tryon.js` | Try-on pictures, through Google's image model |
| `js/pose.js` | Which instruction to give |
| `js/tracker.js` | Body tracking (MediaPipe, Apache 2.0) |
| `js/measure.js`, `js/calibration.js` | Outlines to centimetres |
| `js/confidence.js` | Which sizes to mark for taping |
| `js/styles.js` | Style features, measurement lists, ease |
| `tests/run.mjs` | `node tests/run.mjs` |
| `tools/` | Recalibration: `make_bodies.py` (needs `pip install anny scipy`), `track_photos.cjs` (needs Playwright), `fit.mjs`, `holdout.mjs` |

To change starting ease or fit tolerances, edit `EASE` and `TOLERANCE` in `js/styles.js`.

All movement is in `css/motion.css`. It switches off for people who ask their device for reduced motion.

The front page is `js/home.js` and `css/home.css`. Its two pictures, `img/form.webp` and `img/shears.webp`, are AI-generated placeholders made with Canva. Replace them with real photos cut out on a transparent background, keeping the same file names.
