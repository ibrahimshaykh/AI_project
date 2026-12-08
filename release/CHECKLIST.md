# Release checklist

These are the steps only you can do: they need your eyes, your accounts or your money. Nothing here has
been done yet. Go in order, because later steps need earlier ones.

How to type the commands:

- Open **Command Prompt** (press the Windows key, type `cmd`, press Enter). PowerShell can refuse to run
  `npm` and `npx`.
- Go to the project first: `cd C:\Users\Ibrahim\Desktop\AI_projet`

## 1. Check that everything passes

1. Run `node scripts\test_all.mjs`.
2. Wait a few minutes. The last line must say `All 5 test suites passed.` If it says `FAILED`, stop and
   ask for help.

## 2. Try the extension in your own Chrome

Think of this as a test drive before selling the car.

1. In Chrome, type `chrome://extensions` in the address bar.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension` folder inside the project.
4. Click the puzzle-piece icon in the toolbar and pin ScamShield.
5. **Window test:** click the icon, paste a job posting, press **Check**. Then paste
   `Registration fee: Rs. 2000` on its own line and check again: it should say **Likely scam**.
6. **Right-click test:** on any web page, select a few lines of text, right-click, choose
   **Check with ScamShield**. The window should show that text and a result. If it does not open by
   itself, the icon shows `!`: click it.
7. **Line breaks:** select text that has several lines or a bullet list and check it with the right-click
   menu. Look at the text box: are the lines still separate, or joined into one? Write down what you see.
   If they are joined, paste the same text into the box, press **Check**, and see whether the result
   changes. Some red flags depend on lines.

## 3. Try three real LinkedIn jobs

Open https://www.linkedin.com/jobs and reload the page once. For each of 3 different jobs:

1. Look for the ScamShield badge near the job title. Click it and read the panel.
2. **Before and after "see more":** note the verdict, click **see more** on the job description, and note
   it again. A different result means the badge was judging only part of the text.
3. **Switch quickly:** click one job, then another, then another without waiting. The badge must match the
   job on screen. Watch for a badge that belongs to the previous job, or no badge at all.
4. Open a job from somewhere else on LinkedIn (for example from your home feed). If no badge appears,
   reload the page. This is a known limit.
5. If no job ever gets a badge, LinkedIn has probably changed its page design. Stop here and ask for help:
   `extension\content\selectors.js` needs updating.

## 4. Check the name

1. Search the web, the Chrome Web Store and npm for `ScamShield`. Other products already use this name
   (including an official anti-scam app), so a store can reject yours as copying them.
2. Decide with your group partner whether to keep the name **before** you publish anything. Changing it
   later is much harder.

## 5. Add your contact address

1. Choose an email address you are happy to show to the public (a new one just for this is a good idea).
2. Open `release\privacy\index.html` and use **Replace All** (in VS Code or Notepad press `Ctrl+H`) to
   change `CONTACT_EMAIL_HERE` to it. It appears three times.

## 6. Choose a licence for the MCP server

A licence says what other people may do with your code, like the rules on a library card.

1. Agree it with your group partner. **MIT** is a common, simple choice that lets anyone use the code.
2. In `mcp\package.json` add a line such as `"license": "MIT",` and put the licence text in a new file
   `mcp\LICENSE`.
3. The package contains the model, made from the EMSCAD job-ad dataset. Check the dataset's terms allow
   you to share that.

## 7. Put the privacy page online (Cloudflare, free account)

1. Create a free account at https://dash.cloudflare.com/sign-up
2. Run:

```bat
cd C:\Users\Ibrahim\Desktop\AI_projet\mcp
npm install
npx wrangler login
npx wrangler pages project create scamshield-privacy --production-branch main
npx wrangler pages deploy ..\release\privacy --project-name scamshield-privacy --branch main
```

3. Open https://scamshield-privacy.pages.dev and check the page shows your email address.
4. If Cloudflare gave you a **different** address (the name was taken), replace the old one in
   `mcp\worker\index.js` (`PRIVACY_URL`), `mcp\test\worker.test.js`, `mcp\README.md` and
   `release\store-listing.md`, then do section 1 (run the tests) again.

## 8. Put the online server up

1. Run:

```bat
cd C:\Users\Ibrahim\Desktop\AI_projet\mcp\worker
npx wrangler deploy
```

   The first time, wrangler may ask you to register a `workers.dev` subdomain: answer yes and pick a short
   name. It becomes part of the public address, so do not use anything private.
2. Write down the address it prints (it ends in `.workers.dev`). Open it in your browser: you should see
   one line about ScamShield.
3. **Check the speed limit.** The free plan allows 10 ms of computer time per request, which may not be
   enough. Connect a client (replace the address with yours):

```bat
claude mcp add -s user --transport http scamshield-online https://YOUR-ADDRESS.workers.dev/mcp
```

   `-s user` makes the connection work from any folder, so you can also remove it from any folder later.

4. Ask it to check a short posting, then a very long one, then wait an hour and try again.
5. In the Cloudflare dashboard open **Workers & Pages**, then `scamshield-mcp`, then **Metrics**. Look at
   CPU time and errors. Error **1102** means the limit was hit: either pay for the Workers paid plan or do
   not tell people about the online server.
6. Anyone who knows the address can use it: there is no sign-in and no rate limit. Look at the metrics now
   and then.

## 9. Check real MCP clients

1. Try the local server first, from your copy of the project. In Claude Code, run:

```bat
cd C:\Users\Ibrahim\Desktop\AI_projet
claude mcp add -s user scamshield-local -- node C:\Users\Ibrahim\Desktop\AI_projet\mcp\bin\stdio.js
claude
```

   Then ask: `Use scamshield-local to check this job posting: Registration fee: Rs. 2000`. It works if
   Claude uses the tool and reports **Likely scam**. Type `/exit` to leave. (For Claude Desktop, see
   "from a copy of this repository" in `mcp\README.md`.)
2. Try the online address in each client you want to support.
3. The online server refuses any request that has an `Origin` header (answer 403). Web-page based clients
   will not work with it. If a client you care about gets 403, note its name and ask for help.

## 10. Publish the package on npm

1. Update `mcp\README.md`: the "not deployed yet" heading is no longer true after step 8.
2. Create an account at https://www.npmjs.com/signup and turn on two-factor sign-in.
3. Check the name is free: `npm view scamshield-mcp`. An error containing `E404` means it is free. If you
   see package details, someone has it: ask for help choosing another name.
4. Run:

```bat
cd C:\Users\Ibrahim\Desktop\AI_projet\mcp
npm login
npm pack --dry-run
```

5. Read the list of files it prints: nothing private should be there.
6. Run `npm publish`. This makes it public, and it is hard to take back.
7. Test the published package. First remove the test connections from sections 8 and 9, so that you cannot
   test one of those by mistake:

```bat
cd C:\Users\Ibrahim\Desktop\AI_projet
claude mcp remove -s user scamshield-local
claude mcp remove -s user scamshield-online
```

8. Then leave the project folder (inside `mcp`, `npx` would run your own copy instead of the published
   one) and run:

```bat
cd %USERPROFILE%
claude mcp add scamshield -- cmd /c npx -y scamshield-mcp
claude
```

9. Ask: `Use scamshield to check this job posting: Registration fee: Rs. 2000`. It works if Claude uses
   the tool and reports **Likely scam**. The command being accepted is not enough.

## 11. Send the extension to the Chrome Web Store

1. Register at https://chrome.google.com/webstore/devconsole (one-time $5 fee). Your publisher details,
   including a contact email, can be shown publicly.
2. Run `node scripts\pack_extension.mjs` from the project folder. It makes
   `release\scamshield-extension-1.0.0.zip`.
3. In the dashboard click **New item** and upload that zip.
4. Copy the text from `release\store-listing.md`, including the **Privacy tab** part.
5. Upload the four pictures in `release\screenshots`.
6. Paste the privacy page address and press **Submit for review**. Review can take days.
7. For a later update, raise `version` in `extension\manifest.json`, then pack and upload again.

## 12. Last look

1. Run `node scripts\test_all.mjs` again.
2. In `chrome://extensions`, switch **off** the copy you loaded unpacked in section 2, so you are not
   looking at it by mistake. Then install the store version, open one real LinkedIn job, reload the page and
   check the badge by eye.
3. Save your changes in git (you can ask Claude to commit them).
