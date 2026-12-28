# Optional integrations

[Back to Roundup](../README.md)

## Optional Gmail sync

Normal reports work without Google credentials. Sync is read-only and runs when requested. The file dashboard and localhost each have their own browser storage. Open the localhost version before starting outreach if you plan to sync.

1. Enable the Gmail API in your Google Cloud project and configure its consent screen. Use a web OAuth client with `http://localhost` and `http://localhost:4173` as [authorized JavaScript origins](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid). Add your account as a test user when applicable.
2. Run `GOOGLE_CLIENT_ID=your-id.apps.googleusercontent.com npm run serve` and open [the local dashboard](http://localhost:4173/). The server binds to loopback and serves only this report. A client secret is unnecessary.
3. Fill in the recipient and subject before choosing a compose link. The tracker stores the recipient, subject and launch time locally. After sending, open **Tracker**, choose **Connect Gmail**, then **Sync Gmail**. Grant Google's metadata permission to the sending account. The browser uses [Google Identity Services](https://developers.google.com/identity/oauth2/web/guides/use-token-model) and keeps the token only for the current check.
4. The integration checks up to 25 sent threads. It requests dates, labels and To, From and Subject headers using the [Gmail thread API](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.threads/get). The permission allows access to mailbox metadata beyond these threads. No bodies or attachments are requested. No mail is sent. Matching uses the recipient, exact subject and time. A later message from that recipient in the same thread counts as a reply. Automated responses can count. Changes in Gmail, replies from a different address, identical subjects and older conversations can cause missed or ambiguous matches. Check the thread to confirm. Use the status menu for interviews, applications and closed leads.

## Optional email verification

Set `HUNTER_API_KEY` in your shell environment and run `npm run verify` after discovery. The command sends the published contact address for each startup to [Hunter Email Verifier](https://hunter.io/api-documentation/v2) once per unique address per run. Hunter may consume credits. Your API key stays in the CLI. Results are shown in the generated personal report and CSV until regenerated. To refresh the feed, scan and verify together, use `npm run discover -- --verify`. That command also includes the results in the shareable report. A catch-all or unknown result leaves the mailbox unconfirmed. A valid result cannot guarantee delivery. No external verifier is contacted without the flag.

## Optional AI drafts

With the server stopped, set `ANTHROPIC_API_KEY` and `CLAUDE_MODEL` in the server environment, then run `npm run serve`. Choose a Claude model available to that account. If using a private .env file, start with `node --env-file=.env serve.js`. Never put credentials into the report or shared files.

After adding resume text, choose **Personalize with Claude** in the draft editor. On confirmation, the server sends the resume, selected profile details, greeting, company description and best role title to Anthropic. API charges may apply. Check the generated text for accuracy. Without server credentials or in the standalone file, **Prepare AI prompt** builds a local prompt you can review. Nothing is submitted automatically.
