import { SPHttpClient, SPHttpClientResponse } from '@microsoft/sp-http';
import { INewsItem, IViewEvent, InteractionType } from '../models/NewsModels';
import { IInnovationPulseService } from '../services/IInnovationPulseService';
import { newsFields, requiredNewsFields, viewFields } from './listSchema';
import { IListSource } from './config';
import { PulseDataError } from '../services/PulseDataError';
import { sharePointStatusError, sharePointTransportError } from './requestErrors';

interface IField { Title: string; InternalName: string; TypeAsString: string; }
interface IRecord { [name: string]: unknown; }
interface IPage<T> { value: T[]; '@odata.nextLink'?: string; 'odata.nextLink'?: string; }
type FieldMap = { [property: string]: IField | undefined };
export interface IListSettings {
  news: IListSource; interactions: IListSource; enableTracking: boolean;
}

/** SPHttpClient supplies the user's SharePoint authentication. */
export class SharePointListsService implements IInnovationPulseService {
  private readonly schemas: { [list: string]: Promise<IField[]> | undefined } = {};
  public constructor(
    private readonly http: SPHttpClient,
    private readonly webUrl: string,
    private readonly settings: IListSettings,
    private readonly reader: { name: string; account: string }
  ) {}

  private siteUrl(source: IListSource): string {
    const value = source.siteUrl.trim() || this.webUrl;
    let url: URL;
    try { url = new URL(value); }
    catch { throw new PulseDataError('configuration', 'Invalid SharePoint site URL in internalNetwork/config.ts.'); }
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new PulseDataError('configuration', 'Invalid SharePoint site URL in internalNetwork/config.ts.');
    }
    return url.href.replace(/\/+$/, '');
  }
  private listUrl(source: IListSource): string {
    const value = source.list.trim();
    if (!value) throw new PulseDataError('configuration', 'Please set the news list name or GUID in internalNetwork/config.ts.');
    const guid = value.replace(/[{}]/g, '');
    const selector = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(guid)
      ? `lists(guid'${guid}')` : `lists/getByTitle('${encodeURIComponent(value.replace(/'/g, "''")).replace(/'/g, '%27')}')`;
    return this.siteUrl(source) + '/_api/web/' + selector;
  }
  private async get(url: string): Promise<SPHttpClientResponse> {
    try { return await this.http.get(url, SPHttpClient.configurations.v1, { headers: { Accept: 'application/json;odata=nometadata', 'odata-version': '' } }); }
    catch (error) { throw sharePointTransportError(error); }
  }
  private async pages<T>(url: string, siteUrl: string): Promise<T[]> {
    const rows: T[] = [];
    const seen = new Set<string>();
    while (url) {
      // Only follow SharePoint pagination within this web's REST API.
      const next = new URL(url, siteUrl + '/');
      const base = new URL(siteUrl + '/_api/');
      if (next.origin !== base.origin || next.pathname.indexOf(base.pathname) !== 0 || seen.has(next.href)) {
        throw new Error('Invalid or repeated SharePoint pagination URL.');
      }
      seen.add(next.href);
      const response = await this.get(next.href);
      if (!response.ok) throw sharePointStatusError(response.status, `SharePoint request failed (${response.status}). Check the list name and permissions.`);
      const page: IPage<T> = await response.json();
      if (!Array.isArray(page.value)) throw new Error('Unexpected SharePoint list response.');
      rows.push(...page.value);
      url = page['@odata.nextLink'] || page['odata.nextLink'] || '';
    }
    return rows;
  }
  private async fields(source: IListSource, names: { [property: string]: string }, required: string[]): Promise<FieldMap> {
    const listUrl = this.listUrl(source);
    if (!this.schemas[listUrl]) this.schemas[listUrl] = this.pages<IField>(listUrl + '/fields?$select=Title,InternalName,TypeAsString', this.siteUrl(source));
    let fields: IField[];
    try { fields = await this.schemas[listUrl] as IField[]; }
    catch (error) { delete this.schemas[listUrl]; throw error; }
    const map: FieldMap = {};
    Object.keys(names).forEach(key => {
      const name = names[key].toLowerCase();
      const matches = fields.filter(field => field.InternalName.toLowerCase() === name);
      const display = fields.filter(field => field.Title.toLowerCase() === name);
      if (!matches.length && display.length > 1) throw new PulseDataError('configuration', `Ambiguous column "${names[key]}". Set its internal name in internalNetwork/listSchema.ts.`);
      const field = matches[0] || display[0];
      if (!field && required.indexOf(key) !== -1) throw new PulseDataError('configuration', `Missing column "${names[key]}". Update internalNetwork/listSchema.ts to match your list.`);
      if (field && !/^(Text|Note|Choice|Number|Integer|DateTime|Boolean|URL)$/.test(field.TypeAsString)) {
        throw new PulseDataError('configuration', `Column "${names[key]}" uses unsupported type ${field.TypeAsString}. Update the service mapping.`);
      }
      if (field) {
        const expected = key === 'ArticleId' ? /^(Number|Integer)$/
          : ['articledate', 'ViewedAt'].indexOf(key) !== -1 ? /^DateTime$/
          : key === 'SourcePublishDate' ? /^Text$/
          : key === 'InDib' ? /^Boolean$/
          : key === 'ArticleImageUrl' ? /^(Text|Note|URL)$/
          : ['sourceurl', 'SourceUrl'].indexOf(key) !== -1 ? /^(Text|URL)$/
          : /^(Text|Note|Choice)$/;
        if (!expected.test(field.TypeAsString)) throw new PulseDataError('configuration', `Column "${names[key]}" has an incompatible type (${field.TypeAsString}). See src/docs/live-lists.md.`);
      }
      map[key] = field;
    });
    return map;
  }
  private async records(source: IListSource, fields: FieldMap): Promise<IRecord[]> {
    const select = ['Id'].concat(Object.keys(fields).map(key => fields[key]?.InternalName || '').filter(Boolean));
    return this.pages<IRecord>(this.listUrl(source) + '/items?$select=' + encodeURIComponent(Array.from(new Set(select)).join(',')) + '&$top=500', this.siteUrl(source));
  }
  private value(row: IRecord, fields: FieldMap, key: string): unknown { return row[fields[key]?.InternalName || '']; }
  private text(value: unknown): string { return typeof value === 'string' ? value : ''; }
  private url(value: unknown): string {
    const url = this.text(typeof value === 'object' && value ? (value as { Url?: string }).Url : value).trim();
    return /^https?:\/\//i.test(url) ? url : '';
  }
  private date(value: unknown): string { const text = this.text(value); return text && !isNaN(Date.parse(text)) ? text : ''; }
  private plain(value: unknown): string {
    const text = this.text(value);
    return /<\/?[a-z][\s\S]*>/i.test(text) ? new DOMParser().parseFromString(text, 'text/html').body.textContent || '' : text;
  }
  public async getNews(): Promise<INewsItem[]> {
    const source = this.settings.news;
    const fields = await this.fields(source, newsFields, requiredNewsFields);
    const rows = await this.records(source, fields);
    return rows.map(row => {
      const value = (key: string): unknown => this.value(row, fields, key);
      return {
        Id: Number(row.Id), Order: Number(row.Id), Title: this.text(value('Title')),
        articlebody: this.plain(value('articlebody')), articledate: this.date(value('articledate')),
        sourceurl: this.url(value('sourceurl')), Category: this.text(value('Category')),
        SubCategory: this.text(value('SubCategory')), Region: this.text(value('Region')), Country: this.text(value('Country')),
        SourcePublishDate: this.text(value('SourcePublishDate')), DBSImplication: this.plain(value('DBSImplication')),
        SourcePublisher: this.text(value('SourcePublisher')), ArticleImageUrl: this.url(value('ArticleImageUrl')),
        InDib: value('InDib') === true || value('InDib') === 1
      };
    });
  }
  public async canReadInsights(): Promise<boolean> {
    if (!this.settings.interactions.list.trim()) return false;
    const response = await this.get(this.listUrl(this.settings.interactions) + '/items?$select=Id&$top=1');
    if (response.status === 401 || response.status === 403) return false;
    if (!response.ok) throw sharePointStatusError(response.status, `Insights list could not be read (${response.status}).`);
    return true;
  }
  public async getViews(): Promise<IViewEvent[]> {
    const source = this.settings.interactions;
    if (!source.list.trim()) return [];
    const fields = await this.fields(source, viewFields, Object.keys(viewFields));
    const rows = await this.records(source, fields);
    return rows.map(row => {
      const value = (key: string): unknown => this.value(row, fields, key);
      return { Id: Number(row.Id), Title: this.text(value('Title')), ArticleId: Number(value('ArticleId')),
        ViewerName: this.text(value('ViewerName')), ViewerAccount: this.text(value('ViewerAccount')),
        SourceUrl: this.url(value('SourceUrl')), ViewedAt: this.date(value('ViewedAt')),
        InteractionType: this.text(value('InteractionType')) as InteractionType };
    }).filter(row => ['Page view', 'Tile click', 'Source article click'].indexOf(row.InteractionType) !== -1)
      .sort((a, b) => Date.parse(b.ViewedAt) - Date.parse(a.ViewedAt));
  }
  public async track(item: { Id: number; Title: string; sourceurl?: string }, kind: InteractionType): Promise<void> {
    const source = this.settings.interactions;
    if (!this.settings.enableTracking || !source.list.trim()) return;
    const fields = await this.fields(source, viewFields, Object.keys(viewFields));
    const values: IRecord = { Title: item.Title, ArticleId: item.Id, ViewerName: this.reader.name,
      ViewerAccount: this.reader.account, SourceUrl: this.url(item.sourceurl), ViewedAt: new Date().toISOString(), InteractionType: kind };
    const payload: IRecord = {};
    Object.keys(fields).forEach(key => {
      const field = fields[key];
      if (field) payload[field.InternalName] = field.TypeAsString === 'URL'
        ? (values[key] ? { Url: values[key], Description: '' } : null) : values[key];
    });
    const response = await this.http.post(this.listUrl(source) + '/items', SPHttpClient.configurations.v1, {
      headers: { Accept: 'application/json;odata=nometadata', 'Content-Type': 'application/json;odata=nometadata', 'odata-version': '' },
      body: JSON.stringify(payload)
    });
    if (!response.ok) throw sharePointStatusError(response.status, `Interaction could not be saved (${response.status}).`);
  }
}