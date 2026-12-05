# Findora AI — Multimodal Product Discovery & Privacy-Preserving Local Marketplace

**UniHack 2026 Submission**  
**Team:** FindBrokers · **University:** University of Vavuniya · **Project:** Findora AI

## 🎥 Project Demo Video (UniHack 2026)
👉 **Watch the 2m 14s Full Walkthrough:** [Findora AI — Multimodal Discovery & Global Marketplace Demo](https://youtube.com/shorts/kqHHVq5sJUE)

Findora AI features real server-side multimodal video understanding powered by the Google Gemini API (`@google/genai`). Users can analyze physical products, ingredients, materials, tools, and required project quantities from public YouTube tutorials/recipes, direct video stream links, or uploaded video files, grounding detections with timestamp evidence and matching them against local retail partner catalogs.

---

## Who It Is For

Findora AI is designed for everyday Sri Lankan consumers who need to find useful products and services quickly and locally:

- Discover nearby groceries, food, retail products, tools, household items, and marketplace listings.
- Find rides, vehicle rentals, accommodations, and local services.
- Locate pharmacies and healthcare, Ayurveda, wellness, and professional service providers.
- Report or search for Lost & Found items and reconnect them with their owners.
- Use text, voice, image, or video search, including multimodal analysis of YouTube links, direct video links, and uploaded videos.

The platform also gives local MSMEs, artisan makers, drivers, merchants, and independent service providers a location-aware storefront, catalog matching, booking or order opportunities, and a way to reach customers that are already looking nearby. Findora AI is built to support the local Sri Lankan economy rather than sending demand exclusively to large, distant platforms.

## Sustainability & Business Model

Findora AI uses a multi-tiered monetization model that can remain useful for both small providers and larger merchant organizations:

- **Freemium merchant storefronts:** Basic listings, catalog management, and local discovery are free or low-cost, while paid tiers add richer profiles, more inventory capacity, analytics, and priority storefront tools.
- **Promoted local discovery placements:** Clearly labelled sponsored placements allow merchants to increase visibility for relevant searches, categories, locations, or availability windows.
- **Micro-commissions:** A small fee is applied only on successfully fulfilled orders or bookings, keeping the platform aligned with merchant success rather than placing all costs upfront.
- **Enterprise POS and analytics:** Larger Sri Lankan merchants can subscribe to POS integrations, sales and inventory analytics, demand insights, audit reports, and multi-location administration.

This model creates a recurring platform revenue stream while limiting entry costs for micro-merchants and artisans. Transparent pricing, opt-in promotion, and fulfilled-order commissions also help align marketplace growth with provider sustainability.

## Cardano & Midnight Blockchain Value

Findora AI uses a hybrid, testnet-only blockchain architecture. The implementation is exposed through [`server/cardanoTestnetAdapter.ts`](server/cardanoTestnetAdapter.ts), [`server/midnightTestnetAdapter.ts`](server/midnightTestnetAdapter.ts), [`server/blockchainRoutes.ts`](server/blockchainRoutes.ts), and [`src/components/BlockchainTestnetPanel.tsx`](src/components/BlockchainTestnetPanel.tsx).

### Cardano Testnet

The Cardano adapter supports Preprod and Preview testnets and records non-PII commitments for:

- **Immutable on-chain order receipts:** A SHA-256 commitment anchors a Findora order or receipt without placing personal or payment details on-chain.
- **Merchant verification proofs:** Merchants and product provenance records can be associated with externally submitted testnet transactions.
- **Transparent transaction auditing:** Blockfrost or Koios verification checks transaction confirmation counts, script validity, and CIP-20 commitment metadata before marking a receipt confirmed.

The UI in `BlockchainTestnetPanel.tsx` displays testnet status, setup requirements, transaction verification, and recorded receipts. It is an audit and verification prototype; Cardano mainnet and real-value settlement are blocked.

### Midnight Testnet

The Midnight adapter provides privacy-preserving eligibility commitments for stores and service providers:

- Zero-knowledge eligibility concepts let a user or provider prove approval or entitlement without publishing the underlying personal, location, or search data.
- Nearby inventory and booking eligibility can be checked without exposing exact GPS coordinates or complete personal search history to third-party vendors.
- Deterministic SHA-256 commitments and nullifiers protect opaque subject identifiers, and server-side guards reject PII such as email addresses, phone numbers, and forbidden personal fields.

The current implementation verifies Midnight Proof Server health and externally submitted proof transactions through a configured testnet indexer. Full in-browser/in-server ZK proof generation and Compact contract submission require the official Midnight SDK and compiled circuits; those are therefore clearly identified as setup gaps rather than claimed as live functionality.

---

## Architecture & Gemini Integration

- **SDK**: Official `@google/genai` TypeScript SDK (v2.4.0).
- **Server-Side Execution**: All Gemini API calls run exclusively on the server in `server.ts` via Express. The API key (`GEMINI_API_KEY`) is strictly confined to server-side environment variables and is never exposed to client bundles, browser storage, or client-visible logs.
- **Model Configuration**: Configurable via the `GEMINI_MODEL` environment variable, defaulting to `gemini-3.1-flash-lite` (Google's high-throughput, cost-efficient multimodal model supporting 1M token context window, video ingestion, and JSON schema grounding).
- **Structured Grounding**: Uses Gemini's JSON schema mode (`responseMimeType: "application/json"`) to return strongly typed items with physical labels, categories, exact timestamps, estimated quantities, units, confidence scores, and visual evidence notes.
- **No Hallucinations / Real Catalog Matching**: Detections are evaluated against live local merchant inventories serving the customer's postal code. Unmatched items display honestly as "No Local Store Product Matched" without fabricating prices, stores, or fake matches.

---

## YouTube and Long-Video Specifications

| Parameter | Specification |
|---|---|
| **Public YouTube URLs** | First-class supported input (`youtube.com/watch?v=...`, `youtu.be/...`, `youtube.com/shorts/...`, `m.youtube.com/...`). Canonical URLs are passed directly to Gemini API via `fileData` (`fileUri: canonicalUrl, mimeType: "video/mp4"`). **No unofficial downloaders are used.** |
| **YouTube Accessibility Checks** | Checked server-side against YouTube's official oEmbed endpoint. Private, unlisted, age-restricted, removed, or region-blocked videos immediately return a clear user error. |
| **Supported Video Uploads** | MP4 (`video/mp4`), WebM (`video/webm`), QuickTime (`video/quicktime`). |
| **File Size Limit** | Up to **2 GB** per file (Google Gemini File API standard limit). Arbitrary 100MB limits have been removed. |
| **Duration & Token Limits** | Supports long videos up to ~60 minutes (safely fitting within Gemini's 1,048,576 token context window at 1 FPS sampling). Arbitrary 180s limits have been removed. |
| **Frame Sampling Transparency** | Google Gemini Multimodal Vision samples video at **1 frame per second (1 FPS)** (~258 tokens per second). Sub-second frame movements between 1s intervals are not captured and are honestly reported in telemetry. |
| **Direct Video Stream URLs** | Direct HTTP/HTTPS video media (.mp4, .webm, .mov) with SSRF protection blocking private and internal IP ranges (`localhost`, `127.0.0.1`, `10.0.0.0/8`, `192.168.0.0/16`, `172.16.0.0/12`, loopback, and link-local addresses). |

---

## Long-Running Analysis & Background Processing

For long videos and large uploads, the server processes jobs asynchronously in the background:
1. `POST /api/video/analyze` immediately validates user consent, initializes the job with status `queued`, and begins asynchronous processing.
2. The client polls `GET /api/video/jobs/:id` every 1.5 seconds, receiving honest real-time stage updates (`extracting_frames` $\rightarrow$ `detecting_objects` $\rightarrow$ `matching_catalog` $\rightarrow$ `completed` / `failed`).
3. Users can cancel running jobs via `POST /api/video/jobs/:id/cancel` or delete them via `DELETE /api/video/jobs/:id`.

---

## Privacy, Consent & Retention Policy

1. **User Consent**: Explicit consent is mandatory before video ingestion.
2. **Automated Server Retention**: Configurable retention period (1 hour, 24 hours, or 72 hours). An automated sweeper purges expired jobs and cached records.
3. **Immediate Purge**: Users can delete a job anytime using the trash control, which immediately triggers `DELETE /api/video/jobs/:id` on the server and purges all data.
4. **Temporary File Cleanup**: Uploaded local temporary files and Gemini File API resources are deleted in `finally` blocks immediately after processing.

---

## Local Setup & Development

### Prerequisites
- Node.js (v18+)
- npm or bun

### 1. Installation
```bash
npm install
```

### 2. Environment Variables
Copy [`.env.example`](.env.example) to `.env` or `.env.local` (or set the values via AI Studio Secrets), then add at least the required API keys:
```env
# Required: Google Gemini API key
GEMINI_API_KEY="your_api_key_here"

# Optional: Gemini model override (defaults to gemini-3.1-flash-lite)
GEMINI_MODEL="gemini-3.1-flash-lite"

# Port (defaults to 3000)
PORT=3000
```

The repository also supports optional Cardano and Midnight testnet feature flags and provider endpoints. Keep all provider keys and secrets server-side and never expose them as `VITE_*` variables.

## Tech Stack

- **Frontend:** React, TypeScript, Vite
- **Backend:** Express
- **Database and Authentication:** Supabase
- **Media Storage and Delivery:** ImageKit
- **AI:** Google Gemini API
- **Blockchain Testnets:** Cardano Preprod/Preview and Midnight Preprod/Preview adapters

### 3. Run Development Server
```bash
npm run dev
```
Starts the full-stack server on `http://localhost:3000` with Express backend API routes and Vite SPA middleware.

### 4. Build for Production
```bash
npm run build
npm start
```
The production server serves compiled static frontend assets from `dist/` alongside backend API routes.

---

## Authentication & Profiles Architecture (Supabase)

Findora AI uses Supabase Auth and a dedicated `public.profiles` table with PostgreSQL Row Level Security (RLS) for user accounts, session persistence, and authorization.

### Backend Project & Schema
- **Supabase Project**: `zqfldbfybxmovfzcvjzk`
- **Profiles Table (`public.profiles`)**:
  - `id` (UUID, Primary Key linked to `auth.users(id)` with `ON DELETE CASCADE`)
  - `email` (TEXT)
  - `full_name` (TEXT)
  - `phone` (TEXT)
  - `role` (TEXT, defaults to `'customer'`, values: `'customer' | 'admin'`)
  - `store_id` (TEXT, links to `public.stores(id)` for store administrators)
  - `created_at` (TIMESTAMPTZ)
  - `updated_at` (TIMESTAMPTZ)

### Auth & Security Model
1. **Signup & Automatic Profile Creation**:
   - Accounts are created via `supabase.auth.signUp()`.
   - Name and phone are passed in user metadata (`options.data.full_name`, `options.data.phone`).
   - The PostgreSQL trigger `public.handle_new_user()` automatically creates the corresponding row in `public.profiles` with `role = 'customer'`.
   - The frontend never inserts client-side profiles or modifies sensitive database roles.
2. **Session Persistence & Profile Hydration**:
   - On app startup, `supabase.auth.getSession()` retrieves the persisted session, and `supabase.auth.onAuthStateChange()` subscribes to auth state events (`SIGNED_IN`, `SIGNED_OUT`, `PASSWORD_RECOVERY`, `USER_UPDATED`).
   - The user's profile is loaded using `profiles.id = auth.uid()`.
3. **Role Enforcement & Security Boundaries**:
   - RLS is strictly enabled: users can only view their own profile and modify `full_name` and `phone`.
   - Admin/merchant access is governed server-side and by database role verification. Client inputs cannot elevate roles to `admin`.
   - If a merchant signs up via the Store Merchant tab, their application details are securely retained and a pending verification notice is shown while their database role remains `'customer'`.
4. **Password Recovery**:
   - Password reset requests use `supabase.auth.resetPasswordForEmail()`, sending an email with a secure redirect link.
   - When the user visits the recovery link (`PASSWORD_RECOVERY` event), the application prompts for a new password and updates it via `supabase.auth.updateUser({ password })`.
5. **Idempotent Migration**:
   - Schema and policies are documented in `supabase/migrations/20261026000000_create_profiles_table.sql`.

---

## License

This project is licensed under the Apache License 2.0. See the [LICENSE](LICENSE) file for details.

