# Fair Share

A phone app that splits a restaurant bill between friends as you type: a tip of 0 to 15 per cent, a share for each person that adds up to the paisa, and clear messages for wrong input.

**Built for:** Workora App Development, Task 2 (Bill Splitter App)

**Screen recording:** PASTE YOUR GOOGLE DRIVE OR UNLISTED YOUTUBE LINK HERE!

![Fair Share on a phone](screenshot.png)

## What it does

- Controlled inputs for the bill amount (`decimal-pad`) and number of people (`number-pad`) with `-` and `+` stepper buttons
- Tip selector with accessible radio buttons (`No tip`, `5%`, `10%`, `15%`)
- Instant per-person share calculation as you type, formatted in rupees (`₹`) with Indian comma grouping (`1,23,456.50`)
- Exact paisa splitting (reporting when `N` people pay `₹0.01` more so shares total exactly) and an optional switch to round each share up to whole rupees (showing the extra tip left over)
- Clear live-region validation messages for empty, negative, zero, non-numeric, or out-of-range inputs (up to `₹1,00,000.00` and `50` people)
- Responsive layout that scales the main share display (`44px` on `>= 360px` screens, `34px` on narrower phones), centers up to `480px` wide on larger screens, and keeps taps working while the keyboard is open

## Running it

You need Node.js 22.13 or newer on your computer, and the **Expo Go** app on an Android phone or an iPhone.

1. In this folder, install dependencies (only the first time):
   ```bash
   npm install
   ```
2. Start the Expo development server:
   ```bash
   npx expo start
   ```
3. Open the app in Expo Go:
   - **Android:** Open Expo Go and scan the QR code printed in your terminal (ensure your phone and computer are on the same Wi-Fi network, or run `npx expo start --tunnel`).
   - **iPhone:** Sign in to Expo Go with the same Expo account as `npx expo login`, then scan the QR code with the Camera app.
4. Run the automated verification suite:
   ```bash
   node check.mjs
   ```

## How I checked it

- `node check.mjs` runs all 26 checks covering `readAmount`, `readPeople`, `splitBill`, `formatRupees`, state wiring, `TipPicker`, derived rendering, and responsive layout (`26 of 26 checks passed`).
- Verified edge cases manually in the app: empty input, negative amounts (`-40`), extra decimals (`12.345`), zero bill (`0.00`), maximum bill (`100000` vs `100000.01`), `0` and `51` people, exact vs rounded-up splits, and narrow (`< 360px`) vs wide (`>= 360px`) layouts.

## How the sums work

All monetary values are converted to whole integer paise (`1 rupee = 100 paise`) before any arithmetic so binary floating-point rounding issues (such as `0.1 + 0.2`) never occur. The tip is computed as `Math.round((billPaise * tipPercent) / 100)` and added to the bill; for an exact split, each person pays `Math.floor(totalPaise / people)` paise and `totalPaise % people` people pay 1 paisa more so the shares sum exactly to the total. When rounding up is enabled, each person's share is rounded up to the smallest whole-rupee multiple (`100` paise) covering the total, and the surplus (`eachPaise * people - totalPaise`) is shown as extra tip.

## What this project taught me

Counting money in integer paise instead of floating-point rupees eliminated subtle rounding drift across thousands of random bill combinations. Deriving validation errors and split totals directly during render kept the UI immediately in sync with every keystroke without `useEffect` or duplicate state. Next, I would add a breakdown for unequal or itemised splits and a history of recent bills.