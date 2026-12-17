export interface IListSource {
  siteUrl: string;
  list: string;
}

/** EDIT POINT: SharePoint list names or GUIDs and site URLs. Compiled into the bundle at build time.
 * Leave siteUrl blank to use the SharePoint web hosting the web part.
 */
export const dataSources: { news: IListSource; interactions: IListSource } = {
  news: {
    siteUrl: '',
    list: ''
  },
  interactions: {
    siteUrl: '',
    list: ''
  }
};
