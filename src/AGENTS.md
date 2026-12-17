# Portable production source: agent instructions

This file is intentionally inside src so it survives source-only internal-network
handoffs. Paths below are relative to the project root containing src.

## One shared UI, two entry points

```text
Production:
src/webparts/innovationPulse/InnovationPulseWebPart.ts
  → internalNetwork/ (SharePointListsService) → configured SharePoint lists
  → components/InnovationPulse.tsx

Optional local preview:
mocked-src/index.tsx
  → MockInnovationPulseService → fictional records
  → the SAME src/webparts/innovationPulse/components/InnovationPulse.tsx
```

- Edit product layout, styles, article transitions and assets in src. The mock
  host imports these actual files; no copying or synchronising UI files is needed.
- `IInnovationPulseService` and `PulseDataError` form the shared boundary. If
  the contract or models change, update both implementations when mocked-src is present.
- Everything that depends on the internal network (list sources, column mapping,
  SharePoint REST calls and live error classification) lives in
  `src/webparts/innovationPulse/internalNetwork/`. Do not reference list IDs, REST
  URLs or network clients elsewhere. The web part alone imports the integration
  entry; the mock and UI cannot import any integration module. `npm test` and
  the mock bundler enforce these rules.
- Keep the production entry point wired to the services from `internalNetwork/`. Do not add a
  production mock toggle, automatic fixture fallback or dependency on mocked-src.
- Keep fictional data and preview controls outside src, in mocked-src. Production
  tests can use isolated stubs; those are not runtime sample content.
- Real list names/GUIDs and site URLs live in `src/webparts/innovationPulse/internalNetwork/config.ts`; field mappings live in
  `src/webparts/innovationPulse/internalNetwork/listSchema.ts`. Do not overwrite either
  to run UI previews. Changes to real list access do not affect the mock service.
- Keep SharePoint settings and unrelated existing user changes intact.

## Development and handoff

- In a full checkout, `npm run mock` serves the shared UI at http://localhost:4322
  with fictional data. Imported files rebuild automatically; refresh the browser
  after the ready message. This is not hot reload. Data resets on browser refresh.
- In production handoffs, copy **src/** into an empty project directory, then
  follow [DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md). mocked-src is optional and may
  be absent. Do not recreate it merely to build the live application.
- Normal test/lint/build commands must work without mocked-src. The optional
  mock commands require that sibling folder and are not production prerequisites.
- Use Node 22.22.2 and the committed dependency lockfile. Root configuration is
  restored from `src/project/`; change those master templates first, then run
  `node src/tooling/project.cjs apply`. Never overwrite conflicting user config
  without reconciling it. `project:check` detects template drift.
- Do not edit generated lib/dist/temp output, packages or `*.scss.ts` files.

## Checks and documentation

- Run relevant tests plus `npm run lint` and `npm run build` for production changes.
- When mocked-src is present and affected, use `npm run test:mock`,
  `npm run mock:check` and `npm run mock:build` as appropriate.
- Preserve the separation: production output must not contain the mock service,
  fixture articles or development toolbar. Verify packaging when changing entry
  points or bundler configuration.
- Live host chrome, list permissions, schemas, tenant themes and actual writes
  require SharePoint validation; local mock success does not verify them.
- See [docs/live-lists.md](docs/live-lists.md) for real integration and the optional
  sibling mocked-src/README.md for mock scenarios and preview lifecycle guidance.
- Stop servers you started for verification when finished, unless explicitly
  keeping one running for the user. Inspect occupied ports before stopping any
  process; never kill unrelated Node processes to clear port 4322.
