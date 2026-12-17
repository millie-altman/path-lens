# Path Lens: detailed guide

Run `npm start` on this computer and open http://127.0.0.1:3000. Use Node 24. The dependencies are installed here. On a fresh checkout use `npm ci` first. Run `npm test` for the offline tests.

## Resume uploads and Word export

In the personal workspace, open My profile → Upload resumes. Choose up to five files in total, each up to 5 MB and 80,000 extracted characters. PDF files need selectable text. DOCX and UTF-8 TXT are also supported. Review each editable preview before saving, especially columns, dates, list items and contact details. Scans need OCR first. DOCX parsing reads the document body and may omit headers, footers and graphics. The server saves filenames and reviewed text. It removes temporary PDF files after parsing.

Fit analysis searches all saved versions and profile facts. The writer favors a base resume with dated work experience, then ranks sources using the posting's requirements, title and description. Relevant skills and highlights from alternate files appear separately. Review the shared keywords and download the standalone single-column Word document from Application. ATS systems vary, so check the employer's format requirements.

Parsing and Word export run locally with Python 3 and the standard library. PDF parsing uses pdftotext from Git for Windows on this machine. Set PDFTOTEXT to its executable path on other installations. Run `node resume-browser.cjs` for the isolated Edge upload and export test.

## Local workspace

Local matching and templates remain free. Only your browser and the local Node server communicate by default. Keep this single-user server on loopback. There is no account system or encryption at rest. Personal data, application text and receipts are saved in .path-lens.json in this directory. Protect this file and its backups. The simulation at /demo uses separate in-memory data and resets on restart.

1. Open My profile. Enter target role phrases and one resume fact per line. Put exclusion phrases such as "On-site" on separate lines. Saving the profile clears drafts and approvals on unfinished jobs.
2. Add a job. Copy requirements verbatim, one per line. Enter the posting URL and use the job's actual date if known. Leave unknown details blank.
3. For a batch, open Search jobs and Import jobs. Paste an array like the fictional example below. The importer accepts up to 250 entries per batch. Show local matches filters on title phrases and an optional location phrase. A search excludes missing locations if you set a location filter.
4. Select Analyze fit. Every requirement has equal weight. A match requires all significant terms in one resume line. Numbers and some negation terms trigger manual review. Scores measure wording overlap, not hiring odds. Check each line for ambiguity. Dealbreakers are literal phrase alerts shown separately.
5. Draft application promotes matching lines and uses them in a letter template. Add answers from your saved facts. Unsupported text or missing answers blocks approval. A source check cannot assess whether the facts are true or answer a question adequately. Read them before approving.
6. Download draft for manual use. For supported forms, Check form loads the field list. Review the destination and all fields, approve, then separately confirm submission. A changed form cancels approval. A missing receipt locks retries. Check directly with the employer if the outcome is uncertain. Do not resubmit blindly.

```json
[
  {
    "company": "Example Studio",
    "title": "Product Designer",
    "source": "https://example.com/jobs/1",
    "location": "Remote",
    "requirements": "Product design\nFigma",
    "questions": "Describe your experience with Figma."
  }
]
```

## Optional OpenAI actions

Mock mode is the default. Each confirmed live action uses one GPT-5.4 mini Responses API request. Web search allows one built-in web search within that request. Five actions on one typical posting with five saved resumes cost roughly $0.09 total at the rates used by the app. Estimates depend on text length and model output and are not caps. The estimator uses $0.75 per million input tokens, $4.50 per million output tokens, and $0.01 per web search plus an allowance for retrieved tokens.

To enable live use yourself, keep OPENAI_API_KEY in your private .env and add ALLOW_API_CALLS=true. Set ALLOW_API_CALLS=false to disable. Both values are read again on each preview and before dispatch. Refresh the page for an updated status. The sample workspace and automated tests always run in mock mode.

- Search jobs → Search the web sends the query only. Confirm the source links before applying.
- Analyze fit sends job details and resume facts. Each assessment references a source line or indicates a gap.
- Tailor resume ranks evidence for the local formatter. Tailor cover letter selects exact source lines for the verified template. Starting either one creates any missing draft fields locally.
- Fill application uses only saved screening questions and facts and preserves existing answers. It never submits or contacts an employer. If there are no questions, no model call is needed.

Open the request preview to see the model, estimated cost and payload. Only Send 1 request uses OpenAI. Previews expire in five minutes, after changes or on use. No auto-runs or retries. API usage shows the last 100 attempts, including failed requests with unknown charges. It is an estimate, not a billing statement.

## Optional external connectors

Leave both environment variables unset for local-only use. Each takes a comma-separated list of exact HTTPS URLs in the server process environment. Restart after changes. No automatic polling occurs. Only enable trusted public URLs that you have permission to use. Parsing requires Microsoft Edge.

- SEARCH_URLS supports Greenhouse public board JSON with job content and company names, and company pages containing JobPosting JSON-LD. Search configured sources retrieves those documents and filters locally. Records missing a title, company or usable source are skipped. Dates are never inferred. A single career posting can use the page itself as its source. Imported requirements may need manual separation. Deduplication uses normalized URLs or identical company, title, location and nonempty description.
- FORM_URLS enables Check form for individual application pages. Only one static URL-encoded POST form is supported, with a same-origin destination and text fields named name or full_name, email, resume and cover_letter. Additional text fields become questions. The submitter compares the complete form page again immediately before posting. It cannot monitor a separate posting page or prevent changes on the employer server during delivery. The response must include a JSON confirmation_id string or an HTML data-confirmation-id attribute. Dynamic forms, uploads, logins, scripts, hidden fields and redirects are unsupported. Use manual application for those employers.

The demo never calls these connectors. Live integrations have only been tested with local fixtures.
