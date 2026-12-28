# Contributing

Contributions are welcome!

## Development Setup

1. Fork and clone the repository.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` with your test bot credentials (never commit `.env`).
4. Run all verification checks before opening a pull request:
   ```bash
   npm run typecheck
   npm run build
   npm test
   ```

## Guidelines

- Follow strict TypeScript (`noImplicitAny`, `strictNullChecks`, avoid `any`).
- Keep both `src/locales/tr.json` and `src/locales/en.json` in key parity.
- Do not include personal guild IDs, tokens, or `storage/` data in commits.
- Add or update unit/integration tests in `tests/` when changing core behavior.
