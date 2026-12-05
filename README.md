# Fahas Pro · فحص برو

Digital vehicle inspections for workshops. Technicians run minor or major checks on their phones. The manager watches progress live, approves the job and picks parts from stock. The owner gets a PDF report on WhatsApp.

- **Front page:** `index.html`
- **App (after login):** `app.html`
- **Database setup:** `supabase/schema.sql`

## What's inside

| Area | What it does |
|---|---|
| Inspections | Minor (28 points) and major (60 points) checklists with metric specs. Wear % and Good / Monitor / Replace are calculated from the readings. Photos and notes on any item. VIN fills in the make and year. |
| Manager dashboard | Inspections in progress with a live progress bar and the current step, the approvals queue, today's approvals and completions, average health score, technicians' activity and low stock. |
| Approval | Suggests parts from stock for each Replace item and prices them, totals the estimate, then approves (reserving the parts) or returns the job to the technician with a reason. |
| Owner report | Branded PDF with health score, every reading, wear bars, photos and estimate. On phones it opens the share sheet with the PDF attached (WhatsApp, email). |
| Inventory | Parts, fluids (by the litre), consumables, tyres and batteries; minimum stock levels; suppliers; purchase orders (draft → ordered → received); full movement history. Completing a job takes its parts out of stock. |
| Team | Roles (technician / manager), workshop name, phone and currency on reports. |

## Run it

The app works straight away in **demo mode**: data stays in your browser and you can switch between the technician and manager views. To make it real for your whole team:

1. Create a free project at [supabase.com](https://supabase.com).
2. In Supabase, open **SQL Editor → New query**, paste the whole of `supabase/schema.sql` and press **Run**.
3. In **Project Settings → API**, copy the **Project URL** and the **anon public** key into `js/config.js`.
4. In **Authentication → URL Configuration**, set **Site URL** to your GitHub Pages address, for example `https://arfaanresearcher.github.io/vehicle-inspection/app.html`.
5. Push the change. **The first person to sign up becomes the manager.** Everyone after joins as a technician, and the manager can change roles in the Team tab.

The anon key is meant to be public. Row-level security in `schema.sql` decides who can read and change what:

- Technicians see their own inspections.
- Managers see everything.
- Only managers can approve, change stock or change roles.

## Publish on GitHub Pages

In the repository, open **Settings → Pages**. Under **Source**, choose **Deploy from a branch**, then select **main** and **/ (root)**. The site appears at `https://arfaanresearcher.github.io/vehicle-inspection/`.

## Customise

- **Checklist items and specs:** `js/checklist.js`. Each item has its new value, its limit and its unit. Check these against OEM data.
- **Brand name and tagline:** `js/config.js`.
- **Wear thresholds:** Good below 50 %, Monitor 50–79 %, Replace from 80 %. These are set in `ev()` in `js/checklist.js`.

## Next steps worth adding

- **Automatic owner delivery with no tap:** add a Supabase Edge Function triggered on approval that sends the PDF through the WhatsApp Business API or an email service such as Resend.
- **Arabic text inside the PDF:** embed an Arabic font in `js/pdf.js`. The built-in PDF fonts are Latin only.
