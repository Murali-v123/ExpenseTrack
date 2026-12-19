# Release Process & Versioning Strategy

## Versioning Strategy
ExpenseTrack follows **Semantic Versioning (`MAJOR.MINOR.PATCH`)**:
- **MAJOR**: Breaking API or database schema changes requiring manual data migration.
- **MINOR**: Backward-compatible features, security hardening, or schema additions with idempotent migrations.
- **PATCH**: Bug fixes, dependency patches, and documentation updates.

## Release Checklist
1. Ensure all CI checks pass (`secret-and-dependency-audit`, `backend-audit-and-tests`, `frontend-tests-and-build`).
2. Run local verification:
   - `node server/test-suite.js`
   - `cd server && npx jest --runInBand --forceExit --coverage`
   - `cd client && npm test && node scripts/check-hex.cjs && npm run build`
   - `cd client && npx playwright test`
3. Update `CHANGELOG.md` with release date and summary.
4. Tag release: `git tag -a vX.Y.Z -m "Release vX.Y.Z"`.
5. If schema indexes changed, run `node server/scripts/migrate-v2.js --apply --i-know-this-is-production` against production after explicit operator approval.

## Recommended Branch Protection Settings (Manual GitHub UI Configuration)
> Note: Do not modify GitHub settings automatically; apply manually in Repository Settings -> Branches:
- Protect `main`:
  - Require pull request reviews before merging (1+ approval, require code owner review).
  - Require status checks to pass before merging (`Secret Scan & Dependency Audit`, `Backend Security, Audit & Logic Tests`, `Frontend Tests, Lint & Production Bundle`).
  - Disable force pushes and branch deletions.
