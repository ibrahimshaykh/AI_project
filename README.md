# ScamShield: Fake Job Posting Detector

Check a job posting before you trust it. ScamShield reads the text of a posting, estimates how likely it is to be fraudulent, and shows which words pushed the verdict.

AI2002 Artificial Intelligence semester project, Fall 2026. Path A (software-based).
Group 46: Salman Asad (24i-3106), Ibrahim Ahmed (24i-3093).

![ScamShield home page](deliverables/app_home.png)

![A scam posting after scanning](deliverables/app_result.png)

## Three ways to use it

| | What it is | Where |
|---|---|---|
| Web app | Paste a posting, get a verdict and the pushing words | `app.py` (Streamlit) |
| Chrome extension | A badge on every LinkedIn job, a toolbar paste box and a right-click check | `extension/` |
| MCP server | Lets an AI assistant check a posting with the same model | `mcp/` |

The extension and the MCP server run the same trained model and red-flag rules in JavaScript, on your own computer.

## Features

- Verdict (**Likely fraudulent** or **Looks real**) with a fraud probability.
- The words that pushed the verdict towards scam or towards real, highlighted in your own posting.
- Two built-in example postings for a quick demo.
- Streamlit app with a three.js header and a custom scanner component.

## Quick start

You need Python 3 and about a minute. The trained models are already in `models/`.

```bash
pip install -r requirements.txt
streamlit run app.py
```

Open http://localhost:8501. The first page load is slower because the model loads then.

## Retrain the models

1. Download the dataset (see below) and save it as `data/fake_job_postings.csv`.
2. Run:

```bash
python -m src.train
```

This removes duplicate postings, trains both models, saves the selected one to `models/` and writes `models/metrics.json`. `python -m src.evaluate` adds the cross-validation figures.

## Dataset

EMSCAD "Real / Fake Job Posting Prediction": 17,880 postings, 866 of them fraudulent (4.8%); 15,749 remain after removing duplicate texts. Originally published on Kaggle by Shivam Bansal. We used the copy on Hugging Face: `victor/real-or-fake-fake-jobposting-prediction`. The CSV is not stored in this repository.

## How it works

1. **Read:** title, company profile, description, requirements and benefits are merged and cleaned.
2. **Weigh:** TF-IDF scores up to 20,000 words and word pairs.
3. **Score:** Logistic Regression turns those scores into a fraud probability. A Random Forest is trained for comparison (metrics only, not saved).
4. **Explain:** each word's TF-IDF score times its model weight shows how strongly it pushed the verdict.

## Results

Identical postings are removed first (2,131 of them), leaving 15,749 postings (708 fraudulent). The data is split 60/20/20 (stratified) into train, validation and test. The validation set picks the Logistic Regression strength (C=30) and the winning model. The test set (3,150 postings, 142 fraudulent) is scored once.

| Model | Precision (fraud) | Recall (fraud) | F1 (fraud) | ROC-AUC |
|---|---|---|---|---|
| Logistic Regression (used by the app) | 0.843 | 0.796 | 0.819 | 0.983 |
| Random Forest | 0.896 | 0.606 | 0.723 | 0.980 |

Logistic Regression is used because it catches more scams: 113 of 142, with 21 real jobs wrongly flagged (Random Forest: 86 of 142, 10 wrongly flagged).

5-fold cross-validation (`python -m src.evaluate`): mean F1 0.796 (std 0.032) on de-duplicated data, against 0.837 (std 0.019) when duplicates are kept. The gap is the leakage that removing duplicates avoids.

## Limitations

- English text only, learned from an older dataset, so new scam styles may be missed.
- Only text is used. Company logo, salary and location are ignored.
- The model learns word patterns from this dataset only. Its fraud postings are mostly "easy work, apply via a link" ads, not advance-fee scams: "bank" appears in 469 postings and only 2.1% are fraud (banks are real employers), and phrases like "bank details" never occur. So bank and wire words point to real, and a plain "pay a fee" sentence can score as real. Fixing this needs new training data with fee and bank-detail scams.
- The result is decision support, not proof. Always verify an employer yourself.

## Chrome extension

`extension/` is a Chrome extension that checks a posting on your own computer; the text is not sent anywhere.

![Scam job on LinkedIn: red badge, FLAGGED stamp, meter and red flags](deliverables/extension_scam.png)

![Genuine job: lime badge, LOOKS OK, meter at 6%](deliverables/extension_real.png)

![The toolbar window](deliverables/extension_popup.png)

*The pictures use hand-written stand-in pages, not copies of LinkedIn.*

What it does:

- **LinkedIn badge:** a pill under the job title ("Likely scam", "Looks real" or "Unclear"). Click it for the panel: a half-circle fraud meter, the red flags found, and the words that pushed the score. It follows you from job to job, and also works on LinkedIn's newer page layout.
- **Right-click:** select text on any page and choose "Check with ScamShield".
- **Toolbar window:** paste any posting, for example from an email, and press Check.
- **Red flags:** besides the model, simple rules look for a fee demand or bank and card details (these force "Likely scam"), and for ID copies, off-LinkedIn contact and unrealistic pay (warnings only). Anti-fraud notices such as "we will never ask you to pay a fee" are not flagged.

To try it:

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension` folder.
3. Open any LinkedIn job.

To make the zip for the Chrome Web Store (needs Node.js 22 or newer), run `node scripts/pack_extension.mjs`. It writes `release/scamshield-extension-<version>.zip`.

Its limits, besides those listed under Limitations:

- The red-flag rules can miss scams and can be evaded by rewording.
- It runs on all of linkedin.com but reads only `/jobs/` pages. LinkedIn changes its page design from time to time; if the badge stops appearing, update `extension/content/selectors.js`.
- The results table above measures the model on the dataset, not the extension on today's LinkedIn jobs. It was tried by hand on a few real jobs, and automatic tests use stand-in pages.

It keeps only the last right-click or toolbar check, with its text, on your device. The privacy page is in `release/privacy/`, and `release/CHECKLIST.md` lists the steps left before publishing. It is not on the Chrome Web Store yet.

## MCP server

`mcp/` lets an AI assistant (Claude Desktop, Claude Code and others) check a posting with the same model and rules, through one tool, `check_job_posting`. It returns the verdict, the fraud estimate, the red flags and the words that raised the score.

- **Local server:** runs on your computer over stdio (`mcp/bin/stdio.js`).
- **Online server:** a Cloudflare Worker in `mcp/worker/` for clients that connect to a web address. It keeps no logs of posting text and refuses requests that carry a browser `Origin` header.

Both were tested with a real MCP client: the local server over stdio, and the Worker over HTTP using `wrangler dev` on this computer (scam, genuine, non-English and over-long text, plus the refusals above). Neither is published to npm or deployed to Cloudflare yet, and the Cloudflare free-plan processing limit and real assistants are still untried. Setup, limits and privacy are in [mcp/README.md](mcp/README.md).

## How the model is exported

The extension and the MCP server run in JavaScript, so the trained model is exported from Python:

1. Put the dataset at `data/fake_job_postings.csv` (see Dataset).
2. Run `python -m scripts.export_model`. It writes `core/model.json` (words, weights and stop words) and `core/parity_cases.json`, the Python results that the JavaScript tests must reproduce.
3. Run `node scripts/sync_core.mjs` to copy `core/` into `extension/core/` and `mcp/core/`. Edit only `core/`, never the copies.
4. Run `node scripts/test_all.mjs`.

## Project structure

| Path | Purpose |
|---|---|
| `app.py` | Streamlit app |
| `assets/` | Header (`hero.html`, `three.min.js`) and scanner component (`scanner.html`, `.css`, `.js`) |
| `src/data_processing.py` | Load and clean the data |
| `src/train.py` | Train, evaluate and save the models |
| `src/evaluate.py` | 5-fold cross-validation, with and without duplicates |
| `src/predict.py` | Run the model and explain the verdict |
| `models/` | Saved models and metrics |
| `tests/test_scamshield.py` | End-to-end checks |
| `tests/browser_test.py` | Playwright checks of the web page (`python -m tests.browser_test`) |
| `deliverables/` | Report, slides, diagrams and the script that builds them |
| `core/` | JavaScript version of the model and the red-flag rules |
| `extension/` | Chrome extension |
| `mcp/` | MCP server (local and Cloudflare Worker) |
| `scripts/` | Export the model, copy the core, pack the extension, run all tests |
| `release/` | Privacy page, store listing, screenshots and release checklist |

## Test

```bash
python -m tests.test_scamshield
```

That checks the Python app. To run every suite (app, model export, JavaScript core, MCP server, extension), stopping at the first failure:

```bash
node scripts/test_all.mjs
```

One-time setup for it: Node.js 22 or newer, the dataset at `data/fake_job_postings.csv`, a free port 8788, and:

```bash
pip install -r requirements.txt pytest
cd mcp && npm install && cd ..
cd extension && npm install && npx playwright install chromium && cd ..
```
