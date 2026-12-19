# Path Lens

> 📖 **Write-up on Cyber Grad Chronicles:** [Path Lens Engineering Journal](https://cybergradchronicles.com/research/path-lens-engineering-journal)

A job search workspace that runs on your own computer. Bring your resume and a job posting. Path Lens shows which requirements you meet, drafts an application from facts you've provided, and waits for you to approve it.

![Fit analysis for a sample job](docs/workspace.png)

*The screenshots use fictional jobs.*

## What it does

- **Compares your resume to a posting** line by line, showing the evidence for each match and any gaps
- **Drafts a tailored resume and cover letter** using only lines from your own resume
- **Blocks unsupported claims.** A draft with text it can't trace to your facts can't be approved
- **Exports to Word** as a simple single-column document
- **Tracks each job** from found to submitted

Match scores measure wording overlap. They don't predict whether you'll be hired.

## Safety choices

- Your profile and applications stay in a local file. There are no accounts.
- Matching and templates work without AI and cost nothing.
- Optional OpenAI actions are off by default. When on, you see the exact request and estimated cost before sending it.
- If an employer's form changes after you approve, the approval is canceled.

## Built with

Node.js and plain JavaScript, Python for reading documents, and Playwright for employer forms.

## Run it

You need Node.js 24 and Python 3.

```bash
npm ci
npm start
```

Open http://127.0.0.1:3000 and choose **Sample workspace** to try it with fictional data. Run the tests with `npm test`.

Reading PDFs also needs `pdftotext`. Checking employer forms needs Microsoft Edge.

See the [detailed guide](docs/guide.md) for resume uploads, AI setup and form support.

![Home screen](docs/preview.png)
