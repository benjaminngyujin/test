/** Everything that depends on the internal network: SharePoint list sources, column mapping,
 * and list REST calls. The web part wires these up from here;
 * see README.md in this folder for what to edit when the network changes.
 */
import type { WebPartContext } from '@microsoft/sp-webpart-base';
import { IInnovationPulseService } from '../services/IInnovationPulseService';
import { dataSources } from './config';
import { SharePointListsService, IListSettings } from './SharePointListsService';

export { dataSources } from './config';
export type { IListSource } from './config';
export type { IListSettings } from './SharePointListsService';

/** List settings for one web-part instance. Changing them remounts the UI. */
export function listSettings(enableTracking: boolean): IListSettings {
  return { news: dataSources.news, interactions: dataSources.interactions, enableTracking };
}

/** The live data service, authenticated as the current SharePoint user. */
export function createListsService(context: WebPartContext, settings: IListSettings): IInnovationPulseService {
  return new SharePointListsService(context.spHttpClient, context.pageContext.web.absoluteUrl, settings, {
    name: context.pageContext.user.displayName, account: context.pageContext.user.loginName
  });
}

/** Read-only property-pane description of the configured sources. */
export const dataSourcePane = {
  groupName: 'Configured SharePoint sources',
  labels: [
    { target: 'configuredNews', text: `News: ${dataSources.news.list.trim() || 'not configured'} (${dataSources.news.siteUrl.trim() || 'current site'})` },
    { target: 'configuredInteractions', text: `Interactions: ${dataSources.interactions.list.trim() || 'not configured'} (${dataSources.interactions.siteUrl.trim() || 'current site'})` }
  ]
};
