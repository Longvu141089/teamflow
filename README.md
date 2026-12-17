# TeamFlow

Workforce, workflow and project management web app for teams of up to 20 people.

- Static site in `public/` (no build step), hosted on Netlify.
- Backend: Firebase Authentication (email/password) + Cloud Firestore (free Spark plan).
- Security rules: `firestore.rules` (paste into Firebase console → Firestore → Rules after every change).
- Setup guide (Vietnamese): `HUONG-DAN-CAI-DAT.md`.

## Netlify settings
- Branch: `main`
- Build command: *(empty)*
- Publish directory: `public`

## Change workflow
Every change goes through a pull request and gets a code review before it is merged.
