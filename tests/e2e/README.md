Browser tests start the playground on port 3010 with a local mailbox and the `ad_auth_e2e` MongoDB database. They mock mail delivery and do not call Resend.

```sh
npx playwright install chromium
npm run test:e2e
```

Google account linking still needs a real Google client and is covered by the manual checklist.
