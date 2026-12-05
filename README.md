# Fahas Pro · فحص برو

**Live address:** https://fahaspro.inlabsgroup.com (once DNS is set up, see below)

Digital vehicle inspections for workshops. Technicians run minor or major checks on their phones. The manager watches progress live, approves the job and picks parts from stock. The owner gets a PDF report on WhatsApp.

- **Front page:** `index.html`
- **App (after login):** `app.html`
- **Database rules:** `firestore.rules` (Firebase)

## What's inside

| Area | What it does |
|---|---|
| Inspections | Minor (28 points) and major (60 points) checklists with metric specs. Wear % and Good / Monitor / Replace are calculated from the readings. Photos and notes on any item. VIN fills in the make and year. |
| Manager dashboard | Inspections in progress with a live progress bar and the current step, the approvals queue, today's approvals and completions, average health score, technicians' activity and low stock. |
| Approval | Suggests parts from stock for each Replace item and prices them, totals the estimate, then approves (reserving the parts) or returns the job to the technician with a reason. |
| Owner report | Branded PDF with health score, every reading, wear bars, photos and estimate. On phones it opens the share sheet with the PDF attached (WhatsApp, email). |
| Inventory | Parts, fluids (by the litre), consumables, tyres and batteries; minimum stock levels; suppliers; purchase orders (draft → ordered → received); full movement history. Completing a job takes its parts out of stock. |
| Team | Roles (technician / manager), workshop name, phone and currency on reports. |

## Languages

Every page is in **Arabic by default (right-to-left)**, with an **English** button in the top bar. Each person's choice is remembered on their device.

The owner's PDF report and WhatsApp message use the **report language chosen for that owner** on the vehicle step, so a technician working in English can still send an Arabic report.

- Arabic text lives in `js/strings-ar.js`.
- Checklist names and specs in Arabic are in `js/checklist.js`.

## Accounts and data (Firebase)

The live site uses the free **Firebase** project `fahas-pro` for logins and the database. The data is stored in Doha (me-central1). The settings are already filled in `js/config.js`.

- **Roles:**
  - **Admin:** sets up the workshop once, from the "Set up your workshop" screen, and approves everyone.
  - **Manager:** approves technicians and jobs, and runs inventory.
  - **Technician:** does inspections.
- **New registrations:** people pick Technician or Manager when they register and wait as *pending*. The Admin approves managers. Managers or the Admin approve technicians.
- **Access rules** live in `firestore.rules`, which is already published to the project:
  - Technicians see only their own inspections.
  - Only managers can approve jobs or change stock, suppliers, purchase orders, settings and roles.
- **Changing the rules:** edit `firestore.rules`, then paste it into Firebase console → Firestore Database → Rules → Publish.
- **Free plan limits** (Spark, per day): 50,000 reads, 20,000 writes and 1 GiB of storage. That's well beyond a single workshop's needs.
- **Demo mode:** set `FIREBASE_CONFIG = null` in `js/config.js` to run in demo mode, where data stays in the browser.

## Publish on GitHub Pages at fahaspro.inlabsgroup.com

1. **GitHub:** open the repository, then **Settings → Pages**. Under **Source**, choose **Deploy from a branch**, then select **main** and **/ (root)**.
2. **Custom domain field:** enter `fahaspro.inlabsgroup.com` and save. The `CNAME` file in this repo already contains it.
3. **DNS:** where the domain inlabsgroup.com is managed (GoDaddy, Cloudflare, Namecheap, etc.), add one record:

   | Type  | Name / Host | Value / Points to          | TTL  |
   |-------|-------------|----------------------------|------|
   | CNAME | `fahaspro`  | `arfaanresearcher.github.io` | Auto |

   On Cloudflare, set the record to **DNS only** (grey cloud) until GitHub has issued the certificate.
4. Wait for the DNS check to pass in **Settings → Pages**, usually 10 minutes to a few hours. Then tick **Enforce HTTPS**.

## Publishing an update

Run `./bump-version.sh` before each push. It adds a new version tag to every style and script link, so phones never mix old cached files with new ones.

## Customise

- **Checklist items and specs:** `js/checklist.js`. Each item has its new value, its limit and its unit. Check these against OEM data.
- **Brand name and tagline:** `js/config.js`.
- **Wear thresholds:** Good below 50 %, Monitor 50–79 %, Replace from 80 %. These are set in `ev()` in `js/checklist.js`.

## Next steps worth adding

- **Automatic owner delivery with no tap:** add a Firebase Cloud Function, which needs the pay-as-you-go Blaze plan, to send the PDF through the WhatsApp Business API when a job is approved.
