# Washmart website

Static site, no build step, no server.

| File | What it is |
|---|---|
| `index.html` | Page structure (HTML) of the customer-facing price list |
| `styles.css` | All styling for `index.html` |
| `app.js` | All behaviour: shop settings, price loading, search, list and WhatsApp |
| `prices.csv` | All items and prices. Edit this to change the catalogue |
| `admin.html`, `admin.css`, `admin.js` | Bulk price editor (works on your device, cannot change the live site) |

## Before going live
Open `app.js` in a text editor and edit the `SHOP` block at the top:
WhatsApp number (`waNumber`, like `919876543210`), display phone, GST rate, local pin codes.
Also replace the yellow placeholders: GSTIN, legal name, address, shop hours, privacy email.

## Updating prices
1. Open `admin.html` on your site (or from the folder), load `prices.csv`.
2. Apply a bulk change (for example +10% on one category), fix single rows, tick or untick "Shown".
3. Download the new `prices.csv` and upload it over the old one. Customers see it on their next visit.

You can also edit `prices.csv` directly in Excel or Google Sheets (File > Download > CSV).
Columns: category, sku, item, unit, mrp, offer, gst (incl or excl), turnaround, active (Y or N).
The site shows the `mrp` column as the final price. Rows marked `excl` in the `gst` column get GST added on top (rate set in `SHOP.gstRate`), so customers always see one GST-inclusive price. The `offer` column is kept in the file but not shown.
A new category name creates a new section automatically.

## Free hosting (any one of these)
- **Netlify Drop** (easiest): go to app.netlify.com/drop and drag this folder in. You get a free `*.netlify.app` link. Drag the folder again to update.
- **Cloudflare Pages**: Workers & Pages > Create > Pages > Upload assets. Free `*.pages.dev` link.
- **GitHub Pages**: create a public repo, upload these files, then Settings > Pages > Deploy from branch `main` / root. Free `*.github.io` link. Updating prices = upload the new `prices.csv` in the GitHub web page.

A custom domain (like washmart.in) can be added on any of them. The domain itself costs about ₹500 to ₹800 a year.

Note: the page must be opened through a web host (https). Opening `index.html` straight from a folder cannot load `prices.csv`.
Anyone can open `/admin.html`, but it only edits a local copy. Rename it to something private if you prefer.
