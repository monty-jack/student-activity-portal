# Exact Copy-Paste & Deployment Guide (No Coding Required)

Follow these steps in order. You do **not** need Node.js or VS Code to deploy this package — you can paste all files directly into Google Apps Script.

## Step 1: Create the Google Sheet (Database)

1. Go to [sheets.google.com](https://www.google.com/search?q=https%3A%2F%2Fwww.google.com%2Fsearch%3Fq%3Dhttps%253A%252F%252Fsheets.google.com) and click **Blank spreadsheet**.

2. Name it `Student Activity Portal DB`.

3. Look at the browser URL:
   `https://docs.google.com/spreadsheets/d/THIS_PART_IS_YOUR_ID/edit`

4. Copy `THIS_PART_IS_YOUR_ID` (your **Spreadsheet ID**).

5. **Security:** Do **not** share this spreadsheet with students or viewers. Keep it **Restricted** to yourself/admins only.

## Step 2: Open Apps Script

1. Inside your new Google Sheet, click **Extensions** → **Apps Script** (top menu).

2. A new Apps Script editor tab will open with one default file called `Code.gs`.

## Step 3: Paste All 10 `.gs` Files and 1 `.html` File

In the left sidebar of Apps Script, click the **`+`** icon next to **Files** to create each file below. Use the **exact names** (case-sensitive):

| \# | Apps Script File Type | Exact File Name | Source File in ZIP (`apps-script/`) | 
| ----- | ----- | ----- | ----- | 
| 1 | Script (already exists) | `Code.gs` | Replace default code with `Code.gs` | 
| 2 | Script (`+` → Script) | `Config.gs` | Paste `Config.gs` | 
| 3 | Script (`+` → Script) | `Security.gs` | Paste `Security.gs` | 
| 4 | Script (`+` → Script) | `Database.gs` | Paste `Database.gs` | 
| 5 | Script (`+` → Script) | `Auth.gs` | Paste `Auth.gs` | 
| 6 | Script (`+` → Script) | `Students.gs` | Paste `Students.gs` | 
| 7 | Script (`+` → Script) | `Attendance.gs` | Paste `Attendance.gs` | 
| 8 | Script (`+` → Script) | `Quiz.gs` | Paste `Quiz.gs` | 
| 9 | Script (`+` → Script) | `Reports.gs` | Paste `Reports.gs` | 
| 10 | Script (`+` → Script) | `Notifications.gs` | Paste `Notifications.gs` | 
| 11 | **HTML** (`+` → HTML) | `Index.html` | Replace default HTML with `Index.html` | 

Press **Ctrl+S** (or **Cmd+S** on Mac) to save all files.

## Step 4: Add Script Properties (Never Put Secrets in Code)

1. In the Apps Script left sidebar, click the **Gear icon (Project Settings)**.

2. Scroll down to **Script Properties** and click **Add script property**.

3. Add these 3 properties:

   * Property: `SPREADSHEET_ID` → Value: *(paste the Spreadsheet ID from Step 1)*

   * Property: `INITIAL_ADMIN_ROLL` → Value: `ADMIN01`

   * Property: `INITIAL_ADMIN_PASSWORD` → Value: *(choose a strong password, min 8 characters — it will auto-delete right after Step 6)*

4. Click **Save script properties**.

## Step 5: Create the 11 Database Sheets (One-Time)

1. Click the **`< >` Editor** icon in the left sidebar and open `Database.gs`.

2. In the top toolbar dropdown (next to **Debug**), select **`setupDatabase`**.

3. Click **Run**.

4. When prompted, click **Review permissions** → choose your Google account → click **Advanced** → **Go to Student Activity Portal (unsafe)** → **Allow**.

5. Check the Execution Log at the bottom: you should see `Database setup complete.` and 11 tabs will appear in your Google Sheet.

## Step 6: Create Your First Admin Account (One-Time)

1. Open `Auth.gs`.

2. In the top toolbar function dropdown, select **`createInitialAdmin`** and click **Run**.

3. The Execution Log will confirm Admin `ADMIN01` was created and `INITIAL_ADMIN_PASSWORD` was automatically deleted from Script Properties.

## Step 7: Deploy as a Web App

1. Click the blue **Deploy** button (top right) → **New deployment**.

2. Click the gear icon next to "Select type" → choose **Web app**.

3. Fill in:

   * **Description:** `v1.0`

   * **Execute as:** **`Me`** (your Google account — required so students/viewers do not need direct Google Sheet access)

   * **Who has access:** **`Anyone`** (your portal handles login, roles, and sessions internally)

4. Click **Deploy** and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).

## Step 8: Test Your Portal

1. Open the Web app URL in your browser and sign in with `ADMIN01` and your chosen password.

2. Go to **Students & Users** → create 1 Student and 1 Viewer → save the generated temporary passwords shown in the popup.

3. Test **QR Attendance**: click **Start QR Session**, then log in as the Student on a phone (or another incognito tab) to scan the QR or enter the manual fallback code.

4. Test **Quizzes**: create a draft quiz → add questions → click **Publish Live** → take it as the Student.

## Updating Later

Whenever you edit any file in Apps Script:

1. Click **Deploy** → **Manage deployments** → click the **Pencil (Edit)** icon.

2. Under **Version**, select **New version** → click **Deploy**.

## Platform Limitations & Security Notes

* **Password Hashing:** Apps Script V8 does not include native Argon2/bcrypt. `Security.gs` uses PBKDF2-HMAC-SHA256 (10,000 iterations + unique per-user salt) with constant-time comparison.

* **QR Attendance Anti-Sharing:** QR scanning alone cannot prevent a student from taking a screenshot of a QR code and sending it to a friend. Keep QR validity short (2–5 minutes) and close sessions immediately after roll call.

* **Rate Limiting:** Uses Apps Script `CacheService` (best-effort; resets if Google evicts cache).

* **Scale:** Google Sheets works well up to \~500–1,000 active students and moderate concurrency. For larger institutions, migrate the backend to a dedicated database (PostgreSQL/Firestore).