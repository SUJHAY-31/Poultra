# POULTRA on laptop and phone

On the laptop, run npm run dev and open the local URL that Vite prints. If port 8081 is busy, Vite selects an available port.

For a phone preview, run npm run dev -- --host 0.0.0.0 on a trusted Wi-Fi network and open Vite's Network URL from the phone on the same network. Keep the laptop and server running. The browser preview can use HTTP. A shared installation URL for devices requires HTTPS.

Serve the production build from one HTTPS origin for both devices. Include that origin and the app's /dashboard redirect in the Supabase authentication configuration. On desktop Chrome or Edge, use the browser's install command. On Android Chrome, use Install app from the browser menu. On iPhone Safari, use Share, then Add to Home Screen. Sign in to the same account to access the same backend data. Farm operations require a network connection.