# ShotCheck 0.1.1 — macOS preview

Local photo search for Apple Silicon Macs running macOS 14 or later. Download the DMG below, open it, and drag ShotCheck to Applications. Node.js, Python, and Terminal are not required to use the packaged app.

This early release includes local indexing, semantic search, cached thumbnails, incremental indexing, and native Finder reveal. The model is bundled for offline processing. Photos remain on your computer.

## Changes in 0.1.1

- Search by description or filename, with case-insensitive filename matching.
- Example descriptions, cancel controls, and clearer empty results.
- Search results clear when switching modes or libraries; stale responses are ignored.
- Similarity scores are labeled as similarity rather than confidence.

## Release verification

All 23 automated tests, backend lint/types, and renderer/Electron compilation passed. The actual app was launched from the read-only mounted DMG with its bundled backend and model. Offline indexing, dog/cat semantic ranking, filename matching, previews, incremental indexing, restart persistence, and backend shutdown passed. DMG integrity, ZIP integrity, and strict app signature verification passed. Search accuracy was smoke-tested with two public photo fixtures, not a broad photo corpus.

## Installation note

The app is ad-hoc signed and has not been notarized by Apple. macOS may block its first launch. After attempting to open it, go to System Settings → Privacy & Security and use Open Anyway for ShotCheck if you trust this download. Do not disable Gatekeeper globally. Developer ID signing and notarization are planned.

## Compatibility and limits

- Apple Silicon only; Windows and Intel Mac installers are not available.
- Tested on an M1 Pro with macOS 26.6.2. Older supported macOS versions have not been tested on separate hardware.
- Common RAW extensions are recognized through LibRaw/rawpy. Real camera RAW compatibility has not yet been broadly validated.
- This is a preview release, not a photo editor. Original files remain in place.

## Verify the download

SHA-256 for `ShotCheck-0.1.1-arm64.dmg`:

`7a51d429abefc2eb5b95349dc14da0f3be79806d938fcfa5c573605d36ca25a9`

Website: https://shotcheck-photo-search.gidipally-chanakya.chatgpt.site

This public repository distributes installers only. Application source is maintained in a separate private repository.
