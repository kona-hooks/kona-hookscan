# KONA HookScan (`Beta v0.1.0`)

**100% Pure-Browser Fishing Hook Optical Identifier & ISO CR80 Card Caliper**  
Built and open-sourced by [**JiangXi KONA Industrial Co., Ltd.**](https://www.konacn.com/)

![Version](https://img.shields.io/badge/release-Beta_v0.1.0-0ea5e9)
![On-Device CV](https://img.shields.io/badge/compute-100%25_On--Device_Zero_Upload-10b981)
![SKUs](https://img.shields.io/badge/reference_db-118_Real_KONA_SKUs-38bdf8)
![License](https://img.shields.io/badge/license-MIT_%26_CC--BY--4.0-slate)

> **Live Web App (GitHub Pages)**: `https://kona-hooks.github.io/kona-hookscan/` *(after pushing and enabling Pages — see `GITHUB_PUBLISH_GUIDE_ZH.md`)*

---

<!-- KONA-MEDIA-SHOWCASE -->
## Live Beta Preview & Video Demo

[![Watch KONA-10 HookScan Photo Caliper Demo](assets/video-demo-poster.png)](https://youtube.com/shorts/Y_QYfgjltnk)

> **Video Walkthrough**: [Watch on YouTube Shorts (`@KONAHooks`) ↗](https://youtube.com/shorts/Y_QYfgjltnk) · [Direct MP4 Stream (`konacn.com`) ↗](https://www.konacn.com/assets/shorts2026/kona10-hookscan-photo-caliper.mp4)

| Desktop Web App (`1280×720`) | Mobile Camera View (`390×844`) |
| :---: | :---: |
| ![Desktop Preview](assets/preview-desktop.png) | <img src="assets/preview-mobile.png" alt="Mobile Preview" width="240" /> |


## Visual Preview

| Mobile Scanner (`390×844` Edge-to-Edge Viewport) | Desktop QR Companion + Phone Preview |
| :---: | :---: |
| ![Mobile Scanner Beta](screenshots/mobile-scanner-beta.png) | ![Desktop Companion Beta](screenshots/desktop-companion-beta.png) |

---

## Privacy & Zero-Upload Architecture

**Customer photos never touch any server.**

- All image decoding (`FileReader` + HTML5 `<canvas>`) and computer vision ([`cv-engine.js`](docs/cv-engine.js)) execute strictly inside the user's browser memory (`~15–50 ms`).
- There are **zero backend endpoints**, **zero `POST` photo uploads**, and **zero tracking cookies or analytics**.
- Closing the browser tab destroys the in-memory image buffer immediately — making it safe even when buyers place a **face-down bank card** beside a sample hook for calibration.

See [`PRIVACY.md`](PRIVACY.md) for the full technical guarantee.

---

## Two-Mode Mobile Workflow

1. **Measure + Match (`Card` — Calibrated `mm` + SKU Match)**
   - Place the hook flat on white paper beside **any global ISO/IEC 7810 ID-1 (CR80) card (`85.60 × 53.98 mm`)** — any bank card, credit card, office keycard, or a [KONA CR80 calibration card](https://www.konacn.com/oem-odm/) (flip bank cards face-down for privacy).
   - Card orientation does not matter (horizontal, vertical, or tilted): rotated PCA oriented-bounding-box detection traces all 4 edges automatically.
   - Optional coin presets (`1€`, `US Quarter`, `1 CNY`, `UK £1`, `100 Yen`, `1 AUD`) and a **2-Point Manual Caliper** are also built in.

2. **Quick Match (`No Card` — Instant SKU Lookup)**
   - Switch to **Quick Match (No Card)** to snap just the hook on plain white paper with zero reference objects and retrieve the closest matching KONA SKUs by canonical silhouette & wire-gauge class.

---

## Pure-Client Computer Vision Pipeline (`docs/cv-engine.js`)

- **Interactive ROI Crop (`options.roi`)**: Lets mobile users isolate the white paper sheet and discard surrounding desk wood, pens, or workbench clutter.
- **2D Integral-Image Bradley-Roth Adaptive Thresholding (`Auto Shadow-Fix`)**: Computes local neighborhood contrast in $O(W \times H)$ so directional indoor lamp shadows are removed without merging the hook or breaking shiny metallic hooks.
- **Flood-Fill Interior Closing + Rotated PCA OBB (`measureOrientedRect`)**: Handles hollowed dark card centers under adaptive thresholds and recovers exact rotated card dimensions (`85.60 × 53.98 mm`).
- **48×48 Flip-Invariant Canonical Silhouette Descriptor**: Matches PCA-aligned 48×48 smoothed silhouettes (plus aspect ratio, solidity, and wire-to-length gauge ratio) across 4 flip symmetries against [`docs/data/reference_db.json`](docs/data/reference_db.json).

---

## Reference Catalog Coverage (`118 Verified KONA SKUs`)

| Category | Series Prefix | SKU Count | Catalog Page |
| :--- | :--- | :---: | :--- |
| Saltwater & Octopus | `H` | 65 | [konacn.com/products/saltwater-sea-hooks/](https://www.konacn.com/products/saltwater-sea-hooks/) |
| Lure / EWG / Jig | `H`, `L`, `Y` | 31 | [konacn.com/products/jigging-assist-hooks/](https://www.konacn.com/products/jigging-assist-hooks/) |
| Carp & Freshwater | `D` | 6 | [konacn.com/products/carp-catfish-hooks/](https://www.konacn.com/products/carp-catfish-hooks/) |
| Treble & Double | `L` | 6 | [konacn.com/products/treble-hooks/](https://www.konacn.com/products/treble-hooks/) |
| Circle Hooks | `H`, `Y` | 5 | [konacn.com/products/circle-hooks/](https://www.konacn.com/products/circle-hooks/) |
| Inline Single | `H` | 3 | [konacn.com/products/h16401-inline-single-hook/](https://www.konacn.com/products/h16401-inline-single-hook/) |
| Fly Hooks | `F` | 2 | [konacn.com/products/fly-fishing-hooks/](https://www.konacn.com/products/fly-fishing-hooks/) |

---

## Local Quickstart & Verification

No build step or server framework is required — `docs/` is 100% static HTML/CSS/ES Modules:

```bash
# 1. Serve static app locally
python3 -m http.server 8765 -d docs

# 2. Validate dataset integrity, links, and zero-leak checks
node tests/validate_release.mjs
```

---

## Beta v0.1.0 Scope & Limitations

- Optical measurements are designed as rapid bench-top approximations (`±2–5%` when photographed overhead parallel on flat white paper). Always confirm production wire diameters and tolerances with physical micrometers/calipers.
- The reference JSON stores mathematical `48×48` silhouette descriptors and shape ratios — it does not assert unmeasured mechanical tensile strength, gram weights, or salt-spray test hours.

---

## Maintainer & Licensing

- **Manufacturer / OEM Contact**: JiangXi KONA Industrial Co., Ltd. · [konacn.com](https://www.konacn.com/) · [OEM/ODM Inquiries](https://www.konacn.com/oem-odm/) · `sales@kona-hooks.com`
- **Dual License** ([`LICENSE`](LICENSE)):
  - Source code (`docs/*.html`, `docs/*.js`, `docs/*.css`, `tests/`): **MIT License** (includes vendored MIT [`qrcode-generator`](docs/vendor/qrcode.min.js) v1.4.4 by Kazuhiko Arase).
  - Silhouette descriptor dataset (`docs/data/reference_db.json`) and studio thumbnails: **CC BY 4.0**.
