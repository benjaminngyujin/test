# Connect Innovation Pulse to SharePoint

Start here for every live data-source setting. Work in these integration files;
the news, Top 5, FAST and Insights views do not import this directory.

| What changes | Edit |
| --- | --- |
| News list or readership/interaction list name, GUID, or site URL | `config.ts`. A blank site URL means the site hosting the web part. |
| SharePoint column display or internal name, including FAST's `ArticleImageUrl` mapping to `article image url` | `listSchema.ts`. Keep the destination list's schema; see [Live lists](../../../docs/live-lists.md) for existing types and requirements. |
| Authenticated REST reads/writes, pagination, column values and the Insights access check | `SharePointListsService.ts`. It uses the current SharePoint user's context and the existing lists. |
| How a SharePoint HTTP/access/transport failure is classified for the UI | `requestErrors.ts`. Only temporary failures keep the view's current results. An access refusal clears them. |
| Wiring the current user's SPFx context to the adapter and displaying configured source labels | `index.ts`. Only `InnovationPulseWebPart.ts` imports this integration entry. |

## Shared contract and preview

- The UI receives `services/IInnovationPulseService.ts` and stable data models from
  `models/NewsModels.ts`. The adapter can reject with provider-neutral
  `services/PulseDataError.ts`; React does not parse HTTP statuses or provider strings.
  Generic empty/Insights wording is in `presentation/dataCopy.ts`.
- FAST uses only the existing mapped article image URL and article text. No additional
  list, crawler, assistant, generated summary, or image fallback is introduced.
- The local preview supplies its own service and fixtures in `mocked-src/`. Its build
  rejects any module from this directory, and the production source guard rejects
  any imports from the mock or integration imports from components and presentation.
- The retired chatbot is not part of the runtime or this release branch.

This source branch deliberately leaves both list settings blank, with no tenant identifiers. Fill them in only in the private environment used for the authorised SharePoint build. Settings are compiled into the bundle. A local test or preview does not change
a tenant or verify live permissions. If an authorised release is later planned,
follow the deployment checks in [Live lists](../../../docs/live-lists.md).
