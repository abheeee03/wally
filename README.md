<div align="center">

<img src="./app/assets/icon/icon.png" alt="Wally App Icon" width="88" height="88" />

# Wally

**Your 3D Solana Pocket Caretaker for Seeker & Android**

_Built for the **Solana Mobile × CoinGecko API Long Tail Hackathon** (Solana Mobile / Seeker Track)_

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://github.com/abheeee03/wally/releases/tag/dev"><strong>Download APK →</strong></a>
    </td>
    <td width="50%" align="center">
      <a href="https://youtu.be/JGKJhcVj3qM"><strong>Watch Demo →</strong></a>
    </td>
  </tr>
</table>
</div>

## Features

- **Reactive 3D Companion:** Expressive pocket robot whose mood, tilt parallax, haptics, and sounds respond to your wallet health and market pulse.
- **Health Score (0–100):** Flags thin-pool traps, over-concentration, drawdowns, extreme fear, and dust tokens at a glance.
- **1-Tap SOL Rent Recovery:** Finds empty SPL & Token-2022 accounts and reclaims locked SOL via Mobile Wallet Adapter.
- **Token Security Audit:** Checks mint/freeze authority, honeypot flags, holder concentration, and top holders for any token.
- **My Trades Coach & DNA:** Scores your DEX swaps with trade verdicts, tilt detection, win rate, and trader archetype.
- **Brief Me & Roast Me:** Swipeable companion briefings covering your riskiest bags, rent leaks, and trending movers.
- **Safe Trench Radar & Bag News:** Ranks trending Solana pools by liquidity safety alongside news filtered to your holdings.
- **Background Risk Guard:** Monitors wallet changes on-device and sends deep-linked risk, rent, and bag-intel alerts.
- **4×2 Android Home Widget:** Live health score, portfolio balance, PnL, pool safety, and Fear & Greed with privacy mode.
- **Skins & Seeker-Exclusive Arc:** 6 companion skins, including _Arc_ unlocked via Seeker Genesis Token verification.

---

## Screenshots

<table>
  <tr>
    <td width="33%" align="center">
      <!-- Replace with Screenshot 1 -->
      <img src="" alt="Screenshot 1" width="220" /><br />
      <sub><strong>1. Home &amp; 3D Companion</strong></sub>
    </td>
    <td width="33%" align="center">
      <!-- Replace with Screenshot 2 -->
      <img src="" alt="Screenshot 2" width="220" /><br />
      <sub><strong>2. Portfolio &amp; Health</strong></sub>
    </td>
    <td width="33%" align="center">
      <!-- Replace with Screenshot 3 -->
      <img src="" alt="Screenshot 3" width="220" /><br />
      <sub><strong>3. Token Security Audit</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center">
      <!-- Replace with Screenshot 4 -->
      <img src="" alt="Screenshot 4" width="220" /><br />
      <sub><strong>4. My Trades Coach</strong></sub>
    </td>
    <td width="33%" align="center">
      <!-- Replace with Screenshot 5 -->
      <img src="" alt="Screenshot 5" width="220" /><br />
      <sub><strong>5. Brief Me &amp; Insights</strong></sub>
    </td>
    <td width="33%" align="center">
      <!-- Replace with Screenshot 6 -->
      <img src="" alt="Screenshot 6" width="220" /><br />
      <sub><strong>6. SOL Rent Recovery</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center">
      <!-- Replace with Screenshot 7 -->
      <img src="" alt="Screenshot 7" width="220" /><br />
      <sub><strong>7. 4×2 Android Widget</strong></sub>
    </td>
  </tr>
</table>

---

## How CoinGecko API is Used

CoinGecko API data is the intelligence core behind Wally's health scoring, mood state machine, token audits, trade coaching, background alerts, and home-screen widget.

| Proxy Route               | CoinGecko API Endpoint                                                        | TTL  | Powers in Wally                                                                                                        |
| :------------------------ | :---------------------------------------------------------------------------- | :--- | :--------------------------------------------------------------------------------------------------------------------- |
| `GET /api/wallet-summary` | `GET /onchain/wallets/{address}/balances?networks=solana&per_page=100`        | 15s  | Live holdings, USD valuation, 24h price change, pool reserve depth, dust classification, health score                  |
| `GET /api/wallet-summary` | `GET /onchain/wallets/{address}/pnl?networks=solana&per_page=100`             | 60s  | Realized & unrealized PnL totals, per-token PnL breakdown, drawdown alerts, widget PnL                                 |
| `GET /api/wallet-trades`  | `GET /onchain/networks/solana/wallets/{address}/trades`                       | 12s  | My Trades history, DEX venue breakdown, 15-min tilt cluster detection, Trader DNA archetype                            |
| `GET /api/wallet-trades`  | `GET /onchain/networks/solana/tokens/multi/{addresses}`                       | 30s  | Enriches trade legs with current spot prices, token metadata, and live pool reserves to compute post-trade performance |
| `GET /api/market-pulse`   | `GET /onchain/networks/solana/trending_pools?include=base_token&duration=24h` | 60s  | Safe Trench Radar (_Deep Safe_ / _Liquid_ / _Volatile_ / _Thin Trap_) and volatility overlap warnings                  |
| `GET /api/market-pulse`   | `GET /global/fear_and_greed_chart?days=1`                                     | 60s  | Market Fear & Greed index in Mood Engine, Insights, Brief Me, and Android Widget badge                                 |
| `GET /api/token-audit`    | `GET /onchain/networks/solana/tokens/{mint}/info`                             | 60s  | Token Security Audit modal (mint/freeze authority, honeypot flag, GT score, holder stats, dev %)                       |
| `GET /api/token-audit`    | `GET /onchain/networks/solana/tokens/{mint}/top_holders?holders=10`           | 60s  | Top-10 holder concentration and whale breakdown inside the Token Audit sheet                                           |
| `GET /api/news`           | `GET /news?language=en&page=...&per_page=...&coin_id=...`                     | 120s | Bag-filtered crypto news ("For Your Bags" & global wire) and proactive Bag Intel alerts                                |

**Attribution:** Every screen and modal displaying CoinGecko data renders the official `CoinGeckoAttribution` lockup (`app/src/components/CoinGeckoAttribution.tsx`), using light/dark mode brand assets (`CGAPI-Lockup-Light-Mode.png` / `CGAPI-Lockup-Dark-Mode.png`).

---

## How Solana Mobile is Used

Wally is a **native Android app** built with React Native and Expo (prebuilt to native Android via `expo prebuild -p android`), scaffolded from the official Solana Mobile template (`npx solana-mobile@latest create`) using `@solana/kit` and `@wallet-ui/react-native-kit`.

- **Mobile Wallet Adapter (MWA):**
  - Full connect/disconnect flow, message signing, Sign-In With Solana (SIWS), and versioned transaction signing & submission (`signAndSendTransactionMessageWithSigners`).
  - Tested on Seeker, MWA wallets, and the Solana Mobile Fake Wallet.
- **Seeker-Specific Features:**
  - **`.skr` Seeker ID Resolution (`@solana-mobile/skr-domain`):** Resolves and displays the connected wallet's primary `.skr` domain across the companion HUD, wallet pocket card, and home-screen widget.
  - **Seeker Genesis Token (SGT) Verification (`@solana-mobile/skr-genesis-token` + SIWS):** Cryptographic Sign-In With Solana flow (`POST /api/siws/nonce` → MWA `signIn` → `POST /api/siws/verify` using `@solana/wallet-standard-util` + server-side mainnet SGT Token-2022 verification) that unlocks the **Seeker-exclusive _Arc_ 3D skin**.
- **On-Chain Solana Actions:**
  - **SPL & Token-2022 Rent Recovery (`app/src/features/rent/`):** Queries `getTokenAccountsByOwner` for both legacy SPL Token and Token-2022 programs, identifies zero-balance accounts, and builds batched versioned `CloseAccount` transactions signed via MWA to reclaim trapped SOL.
  - **Daily Caretaker Check-In (`@solana-program/memo`):** Signs and submits an on-chain Memo transaction (`Wally Check-In · Health XX/100`) after checking fee balance.
- **Phone-Native Android Capabilities:**
  - **4×2 Android Home-Screen Widget** (`react-native-android-widget`) synced automatically on app open and background guard wakes.
  - **On-Device Background Monitoring** (`expo-background-task` / Android `WorkManager` + `expo-notifications`) with deep-linked action buttons.
  - **Hardware Gyroscope, Haptics & Audio** (`expo-sensors`, `expo-haptics`, `expo-audio`) driving the 3D companion.

---

## Architecture

```text
wally/
├── app/                         # Native Android app (Expo + React Native + Expo Router)
│   ├── assets/                  # Companion assets, widget renders, skins, SFX, CG lockups
│   ├── plugins/                 # Expo config plugins (widget fixes + release APK signing)
│   ├── src/
│   │   ├── app/(tabs)/          # Home, Portfolio, Reclaim, Trades, Brief Me, Insights, Customize, Settings
│   │   ├── features/
│   │   │   ├── caretaker/       # Health engine, mood mapper, insights engine, Brief Me, 3D viewer, dialogue
│   │   │   ├── notifications/   # WorkManager background guard, diff engine, notification channels
│   │   │   ├── onboarding/      # Animated 3D onboarding sequence
│   │   │   ├── rent/            # SPL/Token-2022 empty account scanner, CloseAccount batcher, Memo check-in
│   │   │   ├── trades/          # Trade analytics, tilt cluster detector, Trader DNA archetype engine
│   │   │   ├── wallet/          # MWA connect/sign, .skr domain, SIWS + SGT Seeker verification
│   │   │   └── widget/          # Widget state, pose resolver, privacy & vitals sync
│   │   ├── hooks/               # useGyroTilt (DeviceMotion 3D parallax)
│   │   ├── services/            # proxy-client.ts (typed client for Vercel proxy)
│   │   └── widgets/             # Native Android 4x2 WallyWidget (react-native-android-widget)
│   ├── test/                    # Vitest unit test suite (health, diff, trades, SIWS, rent, widget, gyro)
│   └── .env.example             # EXPO_PUBLIC_PROXY_URL only (no secrets)
└── proxy/                       # Stateless Vercel serverless proxy (TypeScript)
    ├── api/                     # Vercel function entrypoints (/wallet-summary, /wallet-trades, /market-pulse, /token-audit, /news, /rpc, /siws/*, /health)
    ├── src/
    │   ├── lib/                 # CoinGecko client (9 endpoints), TTL cache, stateless HMAC SIWS verifier
    │   └── routes/              # Request validation, normalization, and response formatting
    └── .env.example             # Server-side COINGECKO_API_KEY & RPC config
```

---

## Local Setup

### Prerequisites

- **Node.js** `>= 20.18.0` and **npm**
- **Android Studio / Android SDK** (for building/running the native Android app)
- A **CoinGecko API key** (Analyst/Pro plan recommended for on-chain wallet balances, PnL, trades, and top holders)
- An Android device (or Seeker) / Android emulator with an MWA wallet or the **Solana Mobile Fake Wallet**

### 1. Run the Proxy (`proxy/`)

```bash
cd proxy
npm install
cp .env.example .env
```

Edit `proxy/.env` and set your server-side keys (never commit `.env`):

```env
COINGECKO_API_KEY=your_coingecko_analyst_api_key
COINGECKO_API_BASE_URL=https://pro-api.coingecko.com/api/v3
SOLANA_MAINNET_RPC_URL=https://api.mainnet-beta.solana.com
# Optional secret for stateless SIWS challenge signing across serverless instances:
SIWS_SECRET=your_random_hex_secret
```

Start the local proxy server:

```bash
npm run dev
```

Confirm the server is healthy by calling `GET /api/health` on your local proxy port (returns `{"ok":true,"service":"wally-proxy"}`).

### 2. Run the Android App (`app/`)

```bash
cd app
npm install
cp .env.example .env
```

In `app/.env`, point `EXPO_PUBLIC_PROXY_URL` to either the deployed proxy (`https://wally-proxy.vercel.app`) or your local proxy address (e.g., `10.0.2.2` for an Android emulator):

```env
EXPO_PUBLIC_PROXY_URL=https://wally-proxy.vercel.app
```

Prebuild and launch on your connected Android device or emulator:

```bash
npm run android
```

> Wally uses native modules (`expo-gl`, `react-native-android-widget`, `react-native-mmkv`, `expo-background-task`, Mobile Wallet Adapter), so it requires a native Android build (`npm run android`) rather than Expo Go.

### 3. Run Tests & Checks

```bash
# App unit tests & typecheck
cd app
npm test
npx tsc --noEmit

# Proxy unit tests & typecheck
cd ../proxy
npm test
npm run typecheck
```

---

## Attribution & License

<p align="left">
  <img src="./app/assets/images/CGAPI-Lockup-Dark-Mode.png" alt="Powered by CoinGecko API" height="28" /><br />
  Market, on-chain wallet, pool, holder, and news data powered by <strong>CoinGecko API</strong>.
</p>

Licensed under the [Apache License 2.0](./LICENSE).
