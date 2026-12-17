# FileGuard — Netlify Web Demo

This is a static, browser-based demo of FileGuard. It can be deployed directly to Netlify.

## Deploy
1. Extract the ZIP.
2. Open Netlify and choose **Add new site → Deploy manually**.
3. Drag the `FileGuard-Netlify` folder (the folder containing `index.html`) into the deploy area.
4. Open the generated Netlify URL in Google Chrome or Microsoft Edge.

You can also push this folder to GitHub and import the repository into Netlify. No build command is required; publish directory is `.`.

## Folder scanning
- Uses the browser's File System Access API (`showDirectoryPicker`), supported by current Chromium-based browsers in secure contexts such as HTTPS.
- The user must explicitly select a folder and grant access.
- Files are read in the browser and hashed with Web Crypto SHA-256.
- File contents are not uploaded to a backend.
- Baselines and scan history are stored in this browser's `localStorage`; they are local to this browser/profile and can be cleared by browser storage cleanup.
- This demo does not scan folders in the background and does not provide cross-device/shared database functionality.
- Large files are read into browser memory before hashing. This is suitable for a demonstration, not a hardened large-scale scanner.
- Chart.js and web fonts are loaded from CDNs, so charts and typography need an internet connection.

## Important
This is a Netlify-compatible presentation/demo edition, not the original Flask + SQLite application. The original Python application remains the version for local backend-based scanning and SQLite history.
