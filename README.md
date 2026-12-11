# Spending Pulse

An Android personal spending tracker built from the [interactive Figma prototype](https://www.figma.com/design/6G9wYBBpF8aIqhDLVH3316). Log an expense, explore the selected week, and open the month-end forecast to inspect its inputs.

## Android preview 0.1.0

| Download | Devices |
| --- | --- |
| [ARM64 APK](downloads/spending-pulse-arm64-v8a.apk?raw=true) | 64-bit ARM phones, including Pixel 8 |
| [Universal APK](downloads/spending-pulse-universal.apk?raw=true) | ARM64, ARMv7, x86 and x86-64 |

Requires Android 8.0 or later and an up-to-date Android System WebView. Both packages share the application ID and preview signing certificate. Checksums are in [SHA256SUMS](downloads/SHA256SUMS). A new installation opens an empty ledger with PKR selected. Choose another currency in Profile before adding records.

## Using the tracker

- Home provides expense and refund entry, a 56-day heatmap, weekly insights and recurring bills. Tap a heatmap cell for its transactions.
- Weekly analytics supports past weeks, chart scrubbing, category drill-downs and sharing a summary. Current-week comparisons use the same number of elapsed days in the previous week.
- The forecast adds recorded month-to-date spending, unpaid bills for the month and projected everyday spending. After seven completed calendar days of history with everyday entries, a daily exponential moving average supplies the rate. Bills and one-offs are excluded from this rate, and refunds reduce spending.
- Budget tracks category limits, transfers between categories and savings goals. Marking a bill paid creates a linked expense and removes its expected amount from the forecast. Monthly bills support short months, skipping an occurrence and editing schedules.
- Profile provides CSV export, JSON backup and restore. Transactions and settings are stored in the app's private SQLite database.
- Spending insights and merchant-based category suggestions work offline. Under **Why? → Ask for an AI explanation**, the optional OpenAI integration requests a one-time API key and explicit approval to send aggregate figures. The key is held in memory for that request. API billing is handled by the key owner's provider account.

## Build and test

The Android activity is Java, with an embedded HTML/CSS/JavaScript UI and a small native C forecast calculation. The app packages its assets locally. The `web/` folder can also run in a current browser using `python3 -m http.server --directory web`; browser previews use local storage.

On Linux, install JDK 21, zip, Zig 0.13.0, Android SDK Platform 35 and Android Build Tools 35.0.0. Set `ANDROID_HOME` to the SDK root. Set `ZIG` to the executable if it is outside PATH.

```sh
node --test tests/*.test.js
scripts/build.sh
```

The build writes APKs and checksums to `dist/`. By default it generates or reuses a local preview key under `~/.android/`. For owner-signed distributions set `SIGNING_STORE`, `KEY_ALIAS` and `STORE_PASS` in the build environment. A separately generated key produces a different signer. Back up the ledger before switching between differently signed packages.

[MIT License](LICENSE)

