# Competitor DMS Migration SOP (Standard Operating Procedure)
**30-Minute Rapid Stock Migration Guide for Australian Independent Dealers**

---

## 1. Overview & Objective

This SOP provides step-by-step procedures to export a dealer's vehicle inventory and high-res media from their legacy DMS software (**EasyCars**, **AutoGate / Carsales**, **Virtual Yard**, **Indiqator**, or raw spreadsheets) and import it seamlessly into **Carfire** (`/admin/import`) in under 30 minutes with zero downtime.

```
 [ Legacy Dealer DMS ] ──(Export CSV)──> [ Normalisation Script / Template ]
                                                         │
                                                         ▼
 [ Carfire Live Storefront ] <──(R2 Images)──< [ /admin/import SSRF Worker ]
```

---

## 2. Legacy System Export Instructions

### 2.1 EasyCars (Jeal Systems)
*EasyCars is used by ~40% of NSW independent yards.*

1. **Step 1:** Log into the dealer's EasyCars desktop client or web portal.
2. **Step 2:** Navigate to **Stock Management ➔ Current Inventory**.
3. **Step 3:** Select **Reports / Export ➔ Export to CSV (Full Vehicle Export)**.
4. **Step 4:** Ensure the following column checkboxes are ticked:
   * Stock Number, VIN, Registration No, Year, Make, Model, Variant, Body Type, Transmission, Fuel Type, Odometer (KM), Total Drive-Away Price, EGC Price, Vehicle Comments / Description, and Image Web URLs (comma-separated).
5. **Step 5:** Save file as `easycars-export-[dealer]-YYYYMMDD.csv`.

---

### 2.2 AutoGate (Carsales Commercial Portal)
*Used by almost all dealers advertising on Carsales.*

1. **Step 1:** Log into **AutoGate** (`autogate.carsales.com.au`).
2. **Step 2:** Click **Inventory ➔ Vehicle Management**.
3. **Step 3:** Filter status by **In Stock / Live**.
4. **Step 4:** Click the **Actions / Export** icon in the upper right corner ➔ Select **Export All Vehicles (.csv)**.
5. **Step 5:** AutoGate will download a CSV containing all current advertised vehicles and hosted photo URLs on `carsales.com.au` CDN.

---

### 2.3 Virtual Yard / Indiqator / Dealer Studio
1. Navigate to **Stock ➔ Export Stock / Feed Manager**.
2. Select **Generic CSV / Web Export**.
3. Ensure image links are included in the export (usually labeled `Photo_URL_1`, `Photo_URL_2`, etc., or `Photo_List`).

---

## 3. Carfire Universal Import Specification

Carfire supports direct CSV ingest with flexible column headers. The parser automatically normalises column names and formats currency strings (e.g., `"$34,990"`, `"34990"`, `"34990.00"` ➔ `3499000` cents).

### 3.1 Required & Optional Column Mapping

| Standard Header | Supported Aliases | Required? | Example Value | Validation Rule |
|---|---|---|---|---|
| `stock_number` | `stock`, `stock_no`, `stock_id` | **Yes** | `S1042` | Unique string up to 32 chars |
| `vin` | `vin_number`, `chassis_no` | **Yes** | `6T1AA11A11A111111` | Exactly 17 chars; no I, O, Q |
| `make` | `vehicle_make`, `manufacturer` | **Yes** | `Toyota` | Min 1 char |
| `model` | `vehicle_model` | **Yes** | `RAV4` | Min 1 char |
| `year` | `mfr_year`, `build_year` | **Yes** | `2021` | Integer 1900–2100 |
| `variant` | `series`, `badge`, `trim` | No | `GXL AWD` | Optional string |
| `body_type` | `body`, `body_style` | **Yes** | `suv` | sedan, suv, hatch, ute, wagon, coupe, convertible, van |
| `transmission` | `trans`, `gearbox` | **Yes** | `automatic` | automatic or manual |
| `fuel_type` | `fuel` | **Yes** | `petrol` | petrol, diesel, hybrid, electric |
| `odometer_km` | `km`, `odometer`, `mileage` | **Yes** | `48500` | Integer >= 0 |
| `total_price` | `drive_away_price`, `price` | **Yes** | `$34,990` | ACL s 48 Single Price in AUD |
| `egc_price` | `excluding_govt_charges` | No | `$33,500` | Must be <= total_price |
| `description` | `comments`, `notes`, `ad_copy` | No | `One owner with full logbooks` | Free text |
| `photo_urls` | `images`, `photos`, `image_urls` | No | `https://cdn.../1.jpg\|https://...` | Comma or pipe-separated URLs |

---

## 4. Execution Walkthrough in Carfire Admin

### Step 1: Open the Importer
1. Log into Carfire Admin at `/admin/import` (or live at `https://carfire-australia.vercel.app/admin/import`).
2. Click or drag-and-drop the exported `.csv` file into the upload dropzone.

### Step 2: Dry-Run Validation
* The system instantly parses the CSV file client-side and server-side without altering the database.
* The validation table will show:
  * **Total Rows Detected**
  * **Valid Vehicles Ready for Ingest**
  * **Invalid Rows with Exact Error Explanations** (e.g., *"Row 14: Invalid VIN length: 15 chars"* or *"Row 22: Missing make/model"*).

### Step 3: Photo Re-Hosting Worker
* For all valid rows with `photo_urls`:
  * The background worker applies strict **SSRF IP filters** to protect against internal network probes.
  * Photos are fetched, converted to optimised **WebP**, and uploaded to the dealership's private Cloudflare R2 bucket (`dealerships/{id}/vehicles/{id}/{uuid}.webp`).
  * Cloudflare CDN URLs are automatically bound to the vehicle record.

### Step 4: Publish to Live Storefront
1. Click **"Commit & Ingest Stock"**.
2. Navigate to `/admin/inventory` to verify that all vehicles appear in the catalog.
3. Toggle status to **"Published"** to instantly display them on the dealer's custom domain storefront (`/storefront`).

---

## 5. Troubleshooting & Edge Cases

| Issue | Root Cause | Solution |
|---|---|---|
| **"Invalid VIN checksum or length"** | Dealer typed 16 or 18 chars, or used letter `O` instead of digit `0`. | Correct the VIN in the CSV to 17 valid alphanumeric characters. |
| **"EGC Price is higher than Drive-Away Price"** | Inverted price columns in legacy export. | Swap columns or leave `egc_price` blank. Under ACL s 48, the single headline price is mandatory. |
| **"Photo Download Timeout / SSRF Error"** | Legacy photo URLs point to private IP (e.g. `192.168.1.10`) or broken CDN link. | The importer skips broken links and logs a warning; remaining valid photos are preserved. |
