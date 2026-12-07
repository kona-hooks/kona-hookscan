# Privacy & On-Device Processing Policy (`KONA HookScan`)

**Zero Cloud Upload Guarantee**

1. **No Image Uploads**: Photos captured via mobile camera (`<input capture="environment">`, `getUserMedia`) or selected from local storage are decoded strictly in client-side browser memory via `FileReader` and HTML5 `<canvas>`. No image bytes are ever transmitted over HTTP/WebSocket to KONA servers or any third party.
2. **No Analytics, Cookies, or External Scripts**: All logic and libraries—including the 118-SKU silhouette descriptor JSON and local QR code SVG generator—are self-contained static assets with zero runtime calls to external CDNs or telemetry trackers.
3. **Ephemeral Memory**: Refreshing or closing the browser tab releases the image buffer immediately.
4. **Optional Manual OEM Export**: Geometry metrics are only shared if the user explicitly clicks **Copy OEM Matching Spec** and chooses to paste the plain-text summary into their own email client or WhatsApp conversation with `sales@kona-hooks.com`.
