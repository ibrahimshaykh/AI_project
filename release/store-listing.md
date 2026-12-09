# Chrome Web Store listing

Copy these into the store's forms. Check every line again if the extension changes.

## Name

ScamShield

## Short description (132 characters at most)

The store takes this from `description` in `extension/manifest.json`, so keep the two the same.

```text
Check a job posting for signs of a scam. The text is checked on your computer and is not sent anywhere.
```

## Category

Productivity

## Language

English

## Long description

```text
ScamShield helps you look twice at a job posting before you trust it.

WHAT IT DOES
- On LinkedIn job pages, adds a badge beside the job title: Likely scam, Looks real or Unclear.
- Select any text, right-click and choose "Check with ScamShield".
- Or paste a posting or a recruiter's message into the toolbar window.
- Shows why: red flags such as a request for money or for bank or ID details, and the words that raised or lowered the score.

PRIVATE BY DESIGN
The text is checked on your own computer. The extension makes no network requests. It keeps only your last right-click or window check, with its text, in local storage on your device.

KNOW THE LIMITS
- This is decision support, not proof. "Looks real" does not mean a job is safe.
- English only. Do not rely on a result for text in any other language.
- The model was trained on an older dataset of job advertisements, so it can miss new kinds of scam.
- The red-flag rules can miss scams, and a scammer can word a message to get past them. Genuine postings can be flagged too.
- LinkedIn badge: if no badge appears after you move to a job page from elsewhere on LinkedIn, reload the page. A change to LinkedIn's design can also stop the badge from appearing.

Never pay to get a job, and check the employer yourself before sharing money or documents.

ScamShield is an independent student project. It is not affiliated with or endorsed by LinkedIn.
```

## Screenshots (1280 x 800)

In `release/screenshots/`, taken with the packed extension on the made-up test pages in
`extension/test/fixtures/` (they are not real LinkedIn pages or real employers).

| File | Shows | Source | Caption |
|---|---|---|---|
| `1-job-page-badge.png` | The "Likely scam" badge under a job title | `linkedin-view-scam.html` | A verdict beside the job title |
| `2-job-page-panel.png` | The open panel with red flags and words | `linkedin-view-scam.html` | See why: red flags and words |
| `3-job-page-looks-real.png` | The panel for a genuine posting | `linkedin-view-real.html` | Looks real is a guide, not a guarantee |
| `4-popup.png` | The toolbar window after a check | sample text | Paste any posting or message |

The store also asks for the icon (`extension/icons/128.png`) and may ask for a 440 x 280 promotional
picture, which is not made yet.

## Privacy tab

**Single purpose**

```text
Check the text of a job posting for signs of a scam and show the result to the user.
```

**Why each permission is needed**

| Permission | Reason |
|---|---|
| `contextMenus` | Adds "Check with ScamShield" to the right-click menu for selected text. |
| `storage` | Keeps the last check so the extension's window can show it. |
| Access to `https://www.linkedin.com/*` (content script) | Runs on LinkedIn so the badge also appears after moving around the site without a reload. It reads only pages whose address starts with `/jobs/`: the open job's title, company and description to show a verdict badge. |

**Remote code:** No. All code and the model are inside the package.

**Data use:** the extension reads website content (job text and selected text) and processes it only on
the user's device. Nothing is transmitted, sold or used for anything else. Read the definitions on the
form itself before ticking boxes; if it counts on-device processing, declare "Website content".

**Privacy policy URL:** https://scamshield-privacy.pages.dev (check that it opens first).
