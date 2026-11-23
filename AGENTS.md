# Innovation Pulse: instructions for coding agents

Read [src/AGENTS.md](src/AGENTS.md) before changing this project. It contains the
shared-UI architecture and production handoff rules and travels with src when
the project is copied into the internal network.

## Local mock development

- `src/` is the single source of truth for product components, styles and assets.
  `mocked-src/` is an optional browser host and fictional data service, not a
  second copy of the UI. Do not create or maintain duplicate product components.
- Run `npm run mock` from the project root; open http://localhost:4322 after the
  ready message. Imported source edits rebuild automatically. The user must
  **refresh the browser** after compilation; there is no automatic browser reload.
- Changes to shared UI in src appear in both flows. Changes to the live web-part
  entry point, SharePoint service or list mappings do not change the mock data flow.
- Keep fixtures and mock-specific controls in mocked-src. Never replace live
  service files or alter list configuration merely to preview UI changes.
- For scenarios, commands and limitations, read
  [mocked-src/README.md](mocked-src/README.md), if that optional folder is present.

## Preview process ownership and occupied ports

- Record the process/session of any preview server you start. Stop your own
  verification server when finished unless the user asked to keep it running.
  If leaving a preview running for the user, explicitly say so and give its URL.
- `EADDRINUSE` on 127.0.0.1:4322 means a process already owns the port. Inspect
  the listener (macOS: `lsof -nP -iTCP:4322 -sTCP:LISTEN`) before taking action.
- If it is your earlier verification server, stop that known session, confirm
  the port is free, and let the user run their own `npm run mock`.
- Do not kill arbitrary Node processes or the user's server. Reuse a confirmed
  existing preview, or choose another port: `MOCK_PORT=4999 npm run mock`.
- Do not claim an old preview is still running or a port is free without checking.

## Validation

Use `npm run test:mock`, `npm run mock:check` and `npm run mock:build` for mock
changes. For shared UI changes, also run the relevant production checks described
in src/AGENTS.md. Mock checks never establish that live SharePoint permissions,
list schemas, tenant theming or writes work in the destination environment.
