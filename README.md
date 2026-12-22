# GAD Order Desk

Offline Windows desktop application for **GAD Lifestyle (Grind All Day)** to take, organize, track, and summarize jersey orders — and copy clean plain-text order slips straight into Facebook Messenger for the boss.

## Features

- **Per-Design Order Slips & Batches:** All 8 GAD signature designs pre-themed with their exact brand palettes (Reverse Thorns and Roses, Thorns and Roses, Arctic Bloom, Venom Red, Snowflakes, Phantom Black, Celestial White, Amber Ignite), plus unlimited custom designs and separate active/archived batches per design.
- **Keyboard-First Fast Entry:** Autocomplete customer names, quick-select sizes (`XXS`–`3XL`), quantity, garment/variant presets (`Jersey`, `Sleeves`, `Hoodie`, or custom notes like `Free`), area autocomplete, and `Paid` / `Naabot` / `Claimed` toggles. Press **Enter** to save and keep focus ready for the next order.
- **One-Click Messenger Generator:** Generate plain-text slips for the current design batch, selected designs, or all unsent orders across all designs — toggle between **Compact Summary (Boss View)** and **Detailed with Names**, and **Unsent Only** vs **Full Batch** so customers are never double-ordered. Marking as sent timestamps orders and logs a copyable snapshot in **Dispatch Log**.
- **Full History, Customer Drawer & Analytics:** Filter orders globally by design, batch, size, area, payment, arrival (`Naabot`), claim, and sent status. Click any customer name for their full order history. View best-selling designs, overall & per-design size distribution, top repeat customers, and batch-over-batch progress.
- **Offline Local Persistence & CSV/JSON Backup:** Stored atomically in `%APPDATA%\GAD-Order-Desk\orders-db.json` (with automatic `.bak` backup recovery). Supports CSV import from Google Sheets and JSON/CSV export.

## Development

```bash
npm install
npm test          # Run unit & persistence tests
npm run typecheck # TypeScript strict check
npm run build     # Typecheck + generate icons + Vite bundle
npm run start     # Launch Electron desktop app
npm run build:exe # Build Windows NSIS installer release/GAD-Order-Desk-vX.Y.Z.exe (creates Desktop & Start Menu shortcuts)
```

## Release & Automatic Version Incrementing Rule

`package.json` is the **single source of truth** for the app version. It automatically flows into:
- The Electron window title and sidebar footer (`vX.Y.Z`)
- The built standalone Windows executable (`release/GAD-Order-Desk-vX.Y.Z.exe`)

**Rule for every update:** Always ship updates using one of the semantic release scripts so every build gets a unique, incremented version number, git tag, and GitHub Release asset:

| Change Type | Command | Example Bump |
|---|---|---|
| Bug fixes & polish | `npm run release:patch` | `v1.0.0` → `v1.0.1` |
| New features / enhancements | `npm run release:minor` | `v1.0.0` → `v1.1.0` |
| Major redesign / breaking change | `npm run release:major` | `v1.0.0` → `v2.0.0` |

Each release script automatically:
1. Runs `npm test` and `npm run typecheck`.
2. Increments the version in `package.json`, commits the bump, and creates a matching `vX.Y.Z` git tag.
3. Rebuilds `release/GAD-Order-Desk-vX.Y.Z.exe`.
4. Pushes the commit and tag to GitHub.
5. Creates a GitHub Release with release notes and uploads the versioned `.exe`.
