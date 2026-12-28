# Roundup

**Find Indian startups that are hiring engineers and have a published work email.** Roundup brings the role, company, contact source and outreach history together so you can decide where to apply and write a personal introduction.

[Open the live dashboard](https://roundup-startup-outreach.jollybay16384.chatgpt.site) · [Run locally](#run-locally) · [Optional integrations](docs/integrations.md) · [Hosting](docs/hosting.md)

![Roundup showing eligible startups, engineering openings and published contacts](docs/dashboard.png)

## From discovery to follow-up

1. **Find a match.** Browse recently funded companies and young YC startups. Explore requires both a published email and a sourced engineering opening. All matches combines the two lists and counts each company once.
2. **Add your skills.** In My profile, paste resume text or import a TXT or Markdown file. Review the detected skills and add your experience and locations. Matching scores each role separately.
3. **Check the source.** Open the role and email source. A shared hiring inbox may reach someone other than the founder. Confirm the job is still open before applying.
4. **Write your introduction.** Add a project outcome and portfolio link. Review warnings for placeholders and previous outreach. Open Gmail, use your mail app, or copy the draft. You decide when to send.
5. **Track replies.** Mark Email sent after sending. Tracker shows a reminder after six days if you have no recorded reply or follow-up. Response rate counts companies that replied divided by companies emailed.

Guest access works without signing in. Saved profiles and outreach history stay in your browser. To switch devices or move to a signed-in account, download a JSON backup under **My profile → Backup & restore** and restore it in the destination browser. Backups can include resume text, recipients and subject lines. Keep them private.

## Run locally

Install Node.js 22 or newer and npm. The first discovery run needs internet access. No API key is required for the core workflow.

```sh
git clone https://github.com/Iam-NishantChauhan/funded-startup-outreach.git
cd funded-startup-outreach
npm ci
npm run discover -- --days 60
npm run serve
```

Open [localhost:4173](http://localhost:4173/). Click **Refresh data** to scan again. Keep the tab open during a hosted scan.

| Command | What it does |
| --- | --- |
| `npm run discover` | Refresh funding, company profiles, contacts and careers pages using a 30-day funding window |
| `npm run discover -- --days 60` | Expand the funding window to 60 days |
| `npm start` | Refresh funding and rebuild with cached company and role data |
| `npm start -- --input out/funding.csv` | Rebuild offline after an initial scan |
| `npm run serve` | Serve the generated dashboard locally |
| `npm test` | Run offline tests, including scraper, matching, backup and guest-access checks |
| `npm run build:worker` | Bundle the hosted Worker after discovery |

The CLI writes a personal dashboard to `out/index.html`, an eligible-company CSV to `out/startups.csv` and a standalone blank-profile snapshot to `out/share/index.html`. Share only the blank-profile HTML for offline use. It cannot fetch fresh data on its own.

## Where the data comes from

| Source | Coverage |
| --- | --- |
| [Bharat.digital](https://bharat.digital/startups/funding/), [Inc42](https://inc42.com/buzz/), [Entrackr](https://entrackr.com/), [YourStory](https://yourstory.com/) and [VCCircle](https://www.vccircle.com/) | Funding feed and dated public headlines |
| [YC directory](https://github.com/yc-oss/api) | Recent Indian startups founded this year or last year |
| [Company sites](sources.json) | Published leadership, hiring addresses and engineering roles |
| [Reviewed contacts](contacts.json) and [role notes](opportunities.json) | Manually reviewed information with source links |

The live site schedules a daily scan at **9 AM IST**. Latest funding shows the most recent funding report. Last scan shows when the refresh finished. The summary counts newly eligible companies, addresses and roles before personal filters. A **NEW** badge lasts seven days after a company enters the eligible set.

Coverage depends on accessible public pages. JavaScript-only listings, changed page formats and restricted pages can be missed. The scanner follows up to three HTTPS redirects on the same host or its www variant. It retries temporary failures once and lists failed sources with their errors. Cached automated role data expires after seven days. Reviewed roles expire after 30 days.

## Configuration and development

- [Optional integrations](docs/integrations.md) covers read-only Gmail tracking, Hunter verification and Claude-assisted drafts. Third-party services may charge for usage.
- [Hosting](docs/hosting.md) covers the local Node server, private HTTPS deployment and the public Worker.
- [Discovery](discovery.js), [news parsing](news.js) and [startup merging](startups.js) build the dataset. [Matching](filters.js), [outreach](outreach.js) and the [dashboard](dashboard.js) drive the browser workflow.

Keep local profile defaults in `profile.json` and secrets in your environment. Generated reports, credentials, backups and the deployment checkout are excluded from Git. Run `npm test` before submitting a change.
