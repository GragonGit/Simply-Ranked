# Security Policy

## Supported versions

Simply Ranked is a static web app. Only the **latest version** — the one live at
<https://gragongit.github.io/Simply-Ranked/>, built from the `main` branch — receives fixes.

## Reporting a vulnerability

Please **report vulnerabilities privately** so they can be fixed before they are public:

1. Open the repository's [Security tab](https://github.com/GragonGit/Simply-Ranked/security).
2. Click **"Report a vulnerability"** and fill in the form.

Helpful details:

- What the issue is and what an attacker could achieve
- Steps to reproduce (an example import file, item name or image URL, if relevant)
- Browser and version
- Any idea for a fix

## What to expect

This is a hobby project maintained in spare time. You can expect an acknowledgement within
about **7 days**, and a fix or an explanation as soon as reasonably possible. Credit is given in
the changelog unless you prefer to stay anonymous.

## Scope

Simply Ranked runs entirely in the browser: there is no server, no account and no data leaves the
device. Relevant reports include, for example:

- Script injection (XSS) through item names, descriptions, image URLs or imported files
- Import files that corrupt or wipe other stored data
- Data from Simply Ranked being exposed to other sites

Out of scope: issues that require an already compromised device or browser, and the GitHub Pages
infrastructure itself.
