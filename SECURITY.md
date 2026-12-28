# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in this project (for example: path traversal, ZIP import bypass, permission bypass, or token exposure), please do **not** open a public issue.

Instead, report it privately via GitHub **Security Advisories** on this repository or contact the maintainer directly.

Please include:
- A clear description of the issue and its impact
- Steps to reproduce (without using live Discord tokens or private guild data)
- Any suggested fix if available

## Security Best Practices for Self-Hosting

- Never commit `.env` or `storage/` directories to version control.
- Rotate your Discord bot token immediately if it is ever exposed in chat, logs, or commits.
- Restrict `OWNER_IDS` and Administrator permissions to trusted users only.
- Use `merge` restore mode by default; reserve `full` mode for disposable or confirmed target servers.
- Keep dependencies updated (`npm audit` and `npm update`).
