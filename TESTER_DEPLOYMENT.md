# Deploy Poultra for testing

The Docker image includes the Node app, static assets, and the multilingual Whisper Small model. The model download happens when building the image. The running container processes voice on the server, so it does not need a Gemini API key. Allow at least 2 GB of memory for the app and one transcription worker. Run the container behind an HTTPS service so microphone, GPS, and app installation can work from laptops and phones.

## Build and run

```sh
docker build -t poultra \
  --build-arg VITE_SUPABASE_URL \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY \
  --build-arg VITE_ENABLE_SMART_ENTRY=true .
docker run --rm -p 3000:3000 poultra
```

Export the Supabase project URL and public publishable key before building. Keep privileged keys in server-side environment variables. The app binds to 0.0.0.0 and defaults to port 3000. A hosting platform can override PORT at runtime.

## Configure Supabase

Use the Supabase project intended for testers. Verify the migration in supabase/migrations is applied before enabling Smart Entry. In Authentication URL Configuration, set the hosted HTTPS URL as the Site URL and allow the exact production callback URLs for /dashboard and /reset-password?recovery=1. Configure OAuth and production SMTP for testers who need Google login and password recovery.

## Smoke test on the hosted URL

- Sign in with an isolated tester account and use fictional farm records.
- Record a Smart Entry clip, review the transcript, and confirm the entry.
- Verify the resulting measurements appear in the corresponding modules.
- Check password recovery email delivery and the reset link.
- On a laptop and a phone, check location and microphone permissions. Install the app on a supported mobile browser.
