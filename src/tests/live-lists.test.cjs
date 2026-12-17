const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '../webparts/innovationPulse');
const cache = new Map();
const webPartRenders = [];
const scrollCalls = [], loadListeners = new Set(), animationFrames = new Map();
const popListeners = new Set();
const page = 'https://tenant.example/sites/innovation/SitePages/Pulse.aspx?env=WebView&q=a%2Bb#section';
const location = { href: page };
const copied = [];
let clipboardAllowed = true;
let stack = [page], position = 0;
const pop = () => { location.href = stack[position]; for (const listener of popListeners) listener(); };
const history = {
  scrollRestoration: 'auto', state: { host: 'unchanged' },
  pushState(state, title, url) { assert.equal(state, this.state); stack = stack.slice(0, position + 1).concat(url); location.href = stack[++position]; },
  replaceState(state, title, url) { assert.equal(state, this.state); location.href = stack[position] = url; },
  back() { if (position > 0) { position--; pop(); } },
  forward() { if (position < stack.length - 1) { position++; pop(); } }
};
let nextFrame = 0;
// Load the actual source with no SharePoint modules or network APIs available.
function load(filename) {
  if (cache.has(filename)) return cache.get(filename);
  const module = { exports: {} };
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2015 } }).outputText;
  vm.runInNewContext(output, {
    module, exports: module.exports, URL, Error, TypeError, Set,
    document: filename.endsWith('/components/InnovationPulse.tsx') ? { readyState: 'loading' } : undefined,
    navigator: { clipboard: { writeText: async url => { if (!clipboardAllowed) throw new Error('Denied'); copied.push(url); } } },
    window: {
      history, location,
      setTimeout: callback => { callback(); return 0; },
      scrollTo: (x, y) => scrollCalls.push([x, y]),
      addEventListener: (name, callback) => { if (name === 'load') loadListeners.add(callback); if (name === 'popstate') popListeners.add(callback); },
      removeEventListener: (name, callback) => { if (name === 'load') loadListeners.delete(callback); if (name === 'popstate') popListeners.delete(callback); },
      requestAnimationFrame: callback => { const id = ++nextFrame; animationFrames.set(id, () => { animationFrames.delete(id); callback(); }); return id; },
      cancelAnimationFrame: id => animationFrames.delete(id)
    },
    require(name) {
      if (name === 'react') return React;
      if (name === '@radix-ui/react-dialog') return require('@radix-ui/react-dialog');
      if (name === 'react-dom') return filename.endsWith('InnovationPulseWebPart.ts')
        ? { render: element => webPartRenders.push(element), unmountComponentAtNode: () => {} } : require('react-dom');
      if (name === 'gsap') return require('gsap');
      if (name === 'framer-motion') return require('framer-motion');
      if (name === '@microsoft/sp-http') return { SPHttpClient: { configurations: { v1: {} } } };
      if (name === '@microsoft/sp-core-library') return { Version: { parse: value => value } };
      if (name === '@microsoft/sp-property-pane') return {
        PropertyPaneLabel: (target, props) => ({ target, ...props }),
        PropertyPaneToggle: (target, props) => ({ target, ...props })
      };
      if (name === '@microsoft/sp-webpart-base') return { BaseClientSideWebPart: class {} };
      if (name === 'InnovationPulseWebPartStrings') return { PropertyPaneDescription: 'List sources are set in internalNetwork/config.ts.' };
      // Portal/focus/animation behavior is exercised in the browser checks.
      if (name === './ArticleDialog') return { ArticleDialog: props => React.createElement('section', {}, props.children) };
      if (/\.(jpg|png|svg)$/.test(name)) {
        const asset = path.resolve(path.dirname(filename), name);
        assert.ok(fs.statSync(asset).size > 100, 'Banner asset must exist: ' + name);
        return name;
      }
      if (name.endsWith('.scss')) return { default: {} };
      if (name.startsWith('.')) {
        const base = path.resolve(path.dirname(filename), name);
        const sourceFile = [base + '.ts', base + '.tsx', path.join(base, 'index.ts')].find(candidate => fs.existsSync(candidate));
        if (!sourceFile) throw new Error('Missing local source module: ' + name);
        return load(sourceFile);
      }
      throw new Error('Unexpected external dependency: ' + name);
    }
  }, { filename });
  cache.set(filename, module.exports);
  return module.exports;
}
const { PulseDataError } = load(path.join(root, 'services/PulseDataError.ts'));
const { sharePointStatusError, sharePointTransportError } = load(path.join(root, 'internalNetwork/requestErrors.ts'));
const { SharePointListsService } = load(path.join(root, 'internalNetwork/SharePointListsService.ts'));
const { newsFields, viewFields } = load(path.join(root, 'internalNetwork/listSchema.ts'));
const { categoryBanners, bannerForCategory, defaultBanner } = load(path.join(root, 'presentation/categoryBanners.ts'));
const { articleDay, compareArticleDates, groupArticlesByDate, inArticleDateRange } = load(path.join(root, 'presentation/articleDates.ts'));
const { fastPageUrl, isFastPage } = load(path.join(root, 'presentation/fastRoute.ts'));
const { fastStories, fastImageUrl, fastBullets, fastProgress, fastResumeIndex } = load(path.join(root, 'presentation/fastStories.ts'));
const Component = load(path.join(root, 'components/InnovationPulse.tsx')).default;
const WebPart = load(path.join(root, 'InnovationPulseWebPart.ts')).default;
const { dataSources } = load(path.join(root, 'internalNetwork/config.ts'));
const site = 'https://tenant.example/sites/innovation';
const response = (value, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => value });
const types = key => key === 'SourcePublishDate' ? 'Text' : /date/i.test(key) || key === 'ViewedAt' ? 'DateTime' : key === 'InDib' ? 'Boolean' : key === 'ArticleId' ? 'Number' : /url/i.test(key) ? 'URL' : 'Text';
const schema = names => Object.entries(names).map(([key, name]) => ({ Title: name, InternalName: key, TypeAsString: types(key) }));
const calls = [], writes = [];
let deny = false, missing = false, failedWrite = false, foreignPage = false, newsStatus = 200;
const http = {
  get: async url => {
    calls.push(url);
    if (url.includes('/fields')) return response({ value: (url.includes('News') ? schema(newsFields) : schema(viewFields)).filter(field => !missing || field.InternalName !== 'Category') });
    if (url.includes('$top=1')) return response({ value: [] }, deny ? 403 : 200);
    if (url.includes('Views')) return response({ value: [] });
    if (newsStatus !== 200) return response({ value: [] }, newsStatus);
    if (url.includes('page=2')) return response({ value: [{ Id: 2, Title: 'Second page', Category: 'GenAI' }] });
    return response({ value: [{ Id: 1, Title: 'List item', Category: 'GenAI', articledate: '2026-11-17T00:00:00Z', articlebody: 'Text from list', sourceurl: { Url: 'https://example.com/article' }, ArticleImageUrl: 'javascript:invalid', InDib: true }], '@odata.nextLink': foreignPage ? 'https://other.example/_api/items' : site + "/_api/web/lists/getByTitle('News')/items?page=2" });
  },
  post: async (url, config, options) => { writes.push({ url, payload: JSON.parse(options.body) }); return response({}, failedWrite ? 403 : 201); }
};
const service = (settings = {}) => new SharePointListsService(http, site, {
  news: { siteUrl: '', list: 'News' }, interactions: { siteUrl: '', list: 'Views' }, enableTracking: false, ...settings
}, { name: 'Reader', account: 'reader@example.com' });
const component = svc => {
  const c = new Component({ service: svc });
  c.setState = (update, callback) => { c.state = { ...c.state, ...(typeof update === 'function' ? update(c.state, c.props) : update) }; callback?.(); };
  return c;
};
(async () => {
  const startup = component({ getNews: async () => [], canReadInsights: async () => false, track: async () => {} });
  startup.componentDidMount();
  assert.equal(history.scrollRestoration, 'manual', 'Disable browser scroll restoration while mounted');
  assert.deepEqual(scrollCalls[0], [0, 0], 'Initial mount starts at the top');
  assert.equal(loadListeners.size, 1, 'Wait for browser scroll restoration after load');
  for (const listener of loadListeners) listener();
  assert.equal(animationFrames.size, 1);
  startup.completeIntroExit();
  assert.equal(history.scrollRestoration, 'manual', 'Keep restoration disabled until the startup scroll finishes');
  for (const callback of animationFrames.values()) callback();
  assert.deepEqual(scrollCalls[1], [0, 0], 'Reset restored scroll after load');
  assert.equal(history.scrollRestoration, 'auto', 'Restore the host scroll policy after startup');
  startup.componentWillUnmount();
  assert.equal(history.scrollRestoration, 'auto', 'Restore the host scroll policy on unmount');
  assert.equal(loadListeners.size, 0, 'Remove initial load listener on unmount');
  const disposedStartup = component({ getNews: async () => [], canReadInsights: async () => false, track: async () => {} });
  disposedStartup.componentDidMount();
  for (const listener of loadListeners) listener();
  disposedStartup.componentWillUnmount();
  assert.equal(animationFrames.size, 0, 'Cancel pending startup scroll on unmount');
  const webPart = new WebPart();
  webPart.properties = { newsList: 'Old news setting', viewsList: 'Old views setting', enableTracking: false };
  webPart.context = { spHttpClient: http, pageContext: { web: { absoluteUrl: site }, user: { displayName: 'Reader', loginName: 'reader@example.com' } } };
  webPart.render();
  const configuredService = webPartRenders[0].props.service;
  assert.equal(configuredService.settings.news, dataSources.news, 'Config replaces saved news list properties');
  assert.equal(configuredService.settings.interactions, dataSources.interactions, 'Config replaces saved interactions list properties');
  const sourceFields = webPart.getPropertyPaneConfiguration().pages[0].groups[0].groupFields;
  assert.ok(sourceFields[0].text.includes(dataSources.news.list), 'Property pane displays the configured source');
  assert.ok(!sourceFields.some(field => field.target === 'newsList' || field.target === 'viewsList'), 'Old list fields cannot override config');
  assert.deepEqual([...sourceFields.map(field => field.target)], ['configuredNews', 'configuredInteractions', 'enableTracking'], 'Property pane fields are unchanged');
  assert.equal(webPartRenders[0].props.assistant, undefined, 'The live web part does not mount an assistant');
  // The web part is the one entry into the integration layer. React and its contracts are provider-neutral.
  const outside = [];
  const networkAccess = /@microsoft\/sp-http|_api\/|lists\(guid|getByTitle|\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|spHttpClient|aadHttpClientFactory|\bhttpClient\b|pageContext|https?:\/\/[a-z0-9-]+\.[a-z0-9.-]+|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i;
  const layerImport = () => /(?:\bfrom\s*|\brequire\s*\(\s*|\bimport\s*\(\s*|\bimport\s+)(['"`])([^'"`]*(?:internalNetwork|mocked-src)[^'"`]*)\1/g;
  for (const sample of [`from "../internalNetwork/config"`, `require('../internalNetwork/config')`, 'import(`../internalNetwork/requestErrors`)', `import '../internalNetwork/config'`, `from '../../mocked-src/fixtures'`]) {
    assert.equal([...sample.matchAll(layerImport())].length, 1, 'Guard recognises ' + sample);
  }
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (file !== path.join(root, 'internalNetwork')) walk(file); continue; }
      if (!/\.(tsx?|js)$/.test(entry.name) || entry.name.endsWith('.scss.ts')) continue;
      const text = fs.readFileSync(file, 'utf8');
      const rel = path.relative(root, file);
      if (networkAccess.test(text)) outside.push(rel + ': list, URL or network access');
      for (const match of text.matchAll(layerImport())) {
        if (rel !== 'InnovationPulseWebPart.ts' || match[2] !== './internalNetwork') outside.push(rel + ': imports ' + match[2]);
      }
    }
  })(root);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'InnovationPulseWebPart.manifest.json'), 'utf8'));
  for (const entry of manifest.preconfiguredEntries) {
    if (networkAccess.test(JSON.stringify(entry.properties || {}))) outside.push('InnovationPulseWebPart.manifest.json: preconfigured list or URL');
  }
  assert.deepEqual(outside, [], 'Production code cannot reach fixtures and React cannot reach any integration module');
  const ui = fs.readFileSync(path.join(root, 'components/InnovationPulse.tsx'), 'utf8');
  assert.doesNotMatch(ui, /SharePoint request failed|internalNetwork/, 'The UI does not parse live request messages');
  assert.equal(newsFields.ArticleImageUrl, 'article image url', 'The existing SharePoint image mapping remains in the schema file');
  assert.equal(sharePointStatusError(503, 'Temporarily offline').kind, 'temporary');
  assert.equal(sharePointStatusError(403, 'Denied').kind, 'access');
  assert.equal(sharePointTransportError(new TypeError('Disconnected')).kind, 'temporary');
  assert.equal(sharePointTransportError({ status: 403 }).kind, 'access');
  newsStatus = 503;
  await assert.rejects(service().getNews(), error => error instanceof PulseDataError && error.kind === 'temporary');
  newsStatus = 403;
  await assert.rejects(service().getNews(), error => error instanceof PulseDataError && error.kind === 'access');
  newsStatus = 200;
  calls.length = 0;
  assert.equal(categoryBanners.length, 9);
  assert.equal(new Set(categoryBanners.map(x => x.imageUrl)).size, 9);
  assert.equal(bannerForCategory('Unknown'), defaultBanner);
  assert.ok(!fs.existsSync(path.join(root, 'data')), 'No shipped data folder');
  assert.ok(!fs.readFileSync(path.join(root, 'components/InnovationPulse.tsx'), 'utf8').includes('../data/'));
  const live = service();
  const news = await live.getNews();
  assert.equal(news.length, 2, 'Follow pagination');
  assert.equal(news[0].sourceurl, 'https://example.com/article');
  assert.equal(news[0].ArticleImageUrl, '', 'Reject unsafe image URL');
  assert.equal(news[0].InDib, true);
  await live.getNews();
  assert.equal(calls.filter(url => url.includes('News') && url.includes('/fields')).length, 1, 'Cache schema');
  await live.track(news[0], 'Tile click');
  assert.equal(writes.length, 0, 'Tracking off by default');
  await service({ enableTracking: true }).track(news[0], 'Tile click');
  assert.equal(writes[0].payload.ArticleId, 1);
  assert.equal(writes[0].payload.SourceUrl.Url, 'https://example.com/article');
  await service({ enableTracking: true }).track({ Id: 0, Title: 'Innovation Pulse' }, 'Page view');
  assert.equal(writes[1].payload.ArticleId, 0);
  assert.equal(writes[1].payload.SourceUrl, null);
  failedWrite = true;
  await assert.rejects(service({ enableTracking: true }).track(news[0], 'Tile click'), /403/);
  failedWrite = false;
  deny = true;
  assert.equal(await live.canReadInsights(), false);
  deny = false;
  assert.equal(await live.canReadInsights(), true);
  assert.equal(await service({ interactions: { siteUrl: '', list: '' } }).canReadInsights(), false);
  await assert.rejects(service({ news: { siteUrl: '', list: '' } }).getNews(), /set the news list/);
  missing = true;
  await assert.rejects(service().getNews(), /Missing column/);
  missing = false;
  foreignPage = true;
  await assert.rejects(service().getNews(), /pagination URL/);
  foreignPage = false;
  const newsSite = 'https://tenant.example/sites/news';
  const viewsSite = 'https://tenant.example/sites/readership';
  const crossCalls = [];
  let badNextPage = false;
  const crossHttp = {
    get: async url => {
      crossCalls.push(url);
      const isNews = url.startsWith(newsSite + '/');
      if (url.includes('/fields')) return response({ value: schema(isNews ? newsFields : viewFields) });
      if (url.includes('$top=1')) return response({ value: [] });
      if (url.includes('page=2')) return response({ value: [{ Id: 2, Title: 'Second page', Category: 'GenAI' }] });
      if (isNews) return response({ value: [{ Id: 1, Title: 'Cross-site article', Category: 'GenAI' }], '@odata.nextLink': (badNextPage ? viewsSite : newsSite) + "/_api/web/lists/getByTitle('Shared')/items?page=2" });
      return response({ value: [] });
    },
    post: async url => { crossCalls.push(url); return response({}); }
  };
  const crossSettings = { news: { siteUrl: newsSite, list: 'Shared' }, interactions: { siteUrl: viewsSite, list: 'Shared' }, enableTracking: true };
  const crossService = new SharePointListsService(crossHttp, site, crossSettings, { name: 'Reader', account: 'reader@example.com' });
  assert.equal((await crossService.getNews()).length, 2, 'News follows pagination on its configured site');
  assert.equal(await crossService.canReadInsights(), true);
  await crossService.getViews();
  await crossService.track({ Id: 1, Title: 'Cross-site article' }, 'Tile click');
  assert.ok(crossCalls.some(url => url.startsWith(newsSite + '/') && url.includes('/fields')));
  assert.ok(crossCalls.some(url => url.startsWith(viewsSite + '/') && url.includes('/fields')), 'Identically named lists on different sites use separate schemas');
  assert.ok(crossCalls.some(url => url.startsWith(viewsSite + '/') && url.endsWith('/items')), 'Tracking writes to the interactions site');
  badNextPage = true;
  await assert.rejects(crossService.getNews(), /pagination URL/, 'Reject pagination into the other configured site');
  await assert.rejects(service({ news: { siteUrl: 'not a URL', list: 'News' } }).getNews(), /Invalid SharePoint site URL/);
  await assert.rejects(service({ news: { siteUrl: 'https://user:password@tenant.example/sites/news', list: 'News' } }).getNews(), /Invalid SharePoint site URL/);
  const c = component(live);
  await c.loadNews();
  assert.equal(c.state.items.length, 2);
  c.finishIntro();
  c.completeIntroExit();
  c.setState({ categoryFilter: ['GenAI'] });
  const markup = renderToStaticMarkup(c.render());
  assert.ok(markup.includes('List item'));
  assert.ok(!markup.includes('aria-label="Signals"'));
  assert.ok(!markup.includes('SIGNALS'));
  assert.ok(markup.indexOf('Innovation Pulse Daily') < markup.indexOf('<nav'));
  assert.ok(!markup.includes('Sort by date'), 'Date order selector is not displayed');
  assert.match(markup, /aria-label="Refresh articles"[^]*?<\/button><\/div><\/div><div[^>]*aria-hidden="true"><div><div role="group" aria-label="Filter articles by category"/, 'Category options follow the toolbar instead of sharing its row');
  assert.match(markup, /aria-label="Date filters"[^]*?<button type="button" aria-pressed="true" tabindex="-1">All Dates<\/button>[^]*?<button type="button" aria-pressed="false" tabindex="-1">From<\/button>[^]*?<button type="button" aria-pressed="false" tabindex="-1">To<\/button>/, 'Collapsed date pills are removed from keyboard navigation');
  assert.match(markup, /aria-label="From date" tabindex="-1"[^]*?aria-label="To date" tabindex="-1"/, 'Both native calendar inputs are available without adding tab stops');
  const highlights = component(live);
  const story = (Id, Region, articledate) => ({ ...news[0], Id, Title: 'Headline ' + Id, Region, articledate });
  const dated = [story(50, '', '2026-11-23T15:59:59Z'), story(51, '', '2026-11-23T16:00:00Z'), story(52, '', ''), story(53, '', 'invalid')];
  assert.equal(articleDay(dated[0].articledate), '2026-11-23');
  assert.equal(articleDay(dated[1].articledate), '2026-11-24');
  assert.equal(inArticleDateRange(dated[1], '2026-11-24', '2026-11-24'), true, 'Date range includes both endpoints');
  assert.equal(inArticleDateRange(dated[0], '2026-11-24', ''), false);
  assert.equal(inArticleDateRange(dated[2], '', '2026-11-24'), false, 'Undated items excluded only when filtering dates');
  assert.equal(inArticleDateRange(dated[2], '', ''), true);
  for (const order of ['newest', 'oldest']) {
    const groups = groupArticlesByDate(dated, order);
    assert.equal(groups[0].day, order === 'newest' ? '2026-11-24' : '2026-11-23');
    assert.equal(groups[2].day, '', 'Undated group remains last in both sort directions');
    assert.equal(groups[2].items.length, 2);
    assert.equal(groups.reduce((total, group) => total + group.items.length, 0), dated.length);
  }
  assert.equal(dated[0].Id, 50, 'Grouping does not mutate input');
  assert.ok(compareArticleDates({ ...dated[0], Id: 60 }, dated[0], 'newest') < 0, 'Stable ID tie-break');
  const archive = component(live);
  archive.setState({ loading: false, introPending: false, articleView: 'dates', items: Array.from({ length: 9 }, (_, i) => story(100 + i, '', '2026-11-24T00:00:00Z')) });
  let archiveMarkup = renderToStaticMarkup(archive.render());
  assert.equal((archiveMarkup.match(/<strong>Headline /g) || []).length, 9, 'Date view includes every article once, without category caps or highlights');
  assert.ok(!archiveMarkup.includes('Today in Asia-Pacific'));
  archive.setState({ appliedSearchQuery: 'Headline 108', dateFrom: '2026-11-24', dateTo: '2026-11-24', categoryFilter: ['GenAI'] });
  archiveMarkup = renderToStaticMarkup(archive.render());
  assert.equal((archiveMarkup.match(/<strong>Headline /g) || []).length, 1, 'Date, category and search filters compose');
  assert.match(archiveMarkup, /aria-label="Date filters"[^]*?aria-pressed="false" tabindex="-1">All Dates<\/button>[^]*?aria-pressed="true" tabindex="-1">From: [^<]+<\/button>[^]*?aria-pressed="true" tabindex="-1">To: [^<]+<\/button>/, 'Both date boundaries remain selected in the date pills');
  archive.setState({ articleView: 'categories' });
  assert.ok(renderToStaticMarkup(archive.render()).includes('<strong>Headline 108</strong>'), 'Switching views retains filters');
  archive.setState({ dateFrom: '2026-11-25' });
  assert.ok(renderToStaticMarkup(archive.render()).includes('Choose an end date'));
  const multiCategory = component(live);
  multiCategory.setState({ loading: false, introPending: false, items: [
    { ...story(201, '', '2026-11-24T00:00:00Z'), Category: 'GenAI' },
    { ...story(202, '', '2026-11-24T00:00:00Z'), Category: 'Robotics' },
    { ...story(203, '', '2026-11-24T00:00:00Z'), Category: 'Cloud' }
  ] });
  multiCategory.toggleCategory('GenAI');
  multiCategory.toggleCategory('Robotics');
  let multiMarkup = renderToStaticMarkup(multiCategory.render());
  assert.ok(multiMarkup.includes('<strong>Headline 201</strong>') && multiMarkup.includes('<strong>Headline 202</strong>'));
  assert.ok(!multiMarkup.includes('<strong>Headline 203</strong>'), 'Multiple selected categories exclude other categories');
  multiCategory.setState({ articleView: 'dates', appliedSearchQuery: 'Headline 202' });
  multiMarkup = renderToStaticMarkup(multiCategory.render());
  assert.ok(multiMarkup.includes('<strong>Headline 202</strong>') && !multiMarkup.includes('<strong>Headline 201</strong>'), 'Multiple categories compose with search in date view');
  multiCategory.toggleCategory('Robotics');
  assert.ok(renderToStaticMarkup(multiCategory.render()).includes('No articles match these filters.'), 'Removing one category keeps the others selected');
  multiCategory.toggleCategory('GenAI');
  assert.ok(renderToStaticMarkup(multiCategory.render()).includes('<strong>Headline 202</strong>'), 'Removing the last category restores all categories');
  highlights.setState({ loading: false, introPending: false, items: [
    ...Array.from({ length: 8 }, (_, i) => story(i + 1, 'Asia-Pacific', '2026-11-24T00:00:00Z')),
    story(20, 'Asia-Pacific', '2026-11-23T16:00:00Z'),
    story(21, 'Asia-Pacific', '2026-11-23T15:59:59Z'),
    story(22, 'Asia-Pacific', 'invalid'),
    story(23, '', '2026-11-24T09:00:00Z'),
    ...Array.from({ length: 8 }, (_, i) => story(30 + i, ['US / North America', 'Europe', 'Global / Multi-region'][i % 3], '2026-11-23T00:00:00Z'))
  ] });
  const sections = highlights.newsHighlights();
  assert.equal(sections[0].title, 'Global Top 5');
  assert.equal(sections[0].items.length, 5);
  assert.equal(sections[0].items[0].Id, 37);
  assert.ok(sections[0].items.every(item => item.Id >= 30), 'Only explicitly tagged outside APAC; exclude untagged items');
  assert.equal(sections[1].title, 'Regional Top 5');
  assert.equal(sections[1].items.length, 5);
  assert.equal(sections[1].items[0].Id, 8);
  assert.ok(sections[1].items.every(item => item.Region === 'Asia-Pacific' && item.Id <= 8));
  const current = new Date();
  const oldRegional = Array.from({ length: 6 }, (_, index) => story(50 + index, 'Asia-Pacific', new Date(current.getTime() - (index + 2) * 86400000).toISOString()));
  const caps = highlights.state.items.filter(item => item.Id >= 30);
  highlights.setState({ items: [...oldRegional, ...caps] });
  assert.deepEqual(Array.from(highlights.newsHighlights()[1].items, item => item.Id), [50,51,52,53,54], 'Five older regional articles still appear when none was uploaded today');
  const newest = [story(901, 'Asia-Pacific', current.toISOString()), story(902, 'Asia-Pacific', current.toISOString())];
  highlights.setState({ items: [...oldRegional, ...caps, ...newest] });
  assert.deepEqual(Array.from(highlights.newsHighlights()[1].items, item => item.Id), [902,901,50,51,52], 'Two new stories fill from older APAC; equal timestamps retain deterministic tie-breaking');
  const cappedMarkup = renderToStaticMarkup(highlights.render());
  for (const title of ['Global Top 5', 'Regional Top 5']) {
    const section = cappedMarkup.split('aria-label="' + title + '"')[1].split('</section>')[0];
    assert.match(section, /<ul[^>]*role="list"/, title + ' uses a semantic unnumbered list');
    assert.equal((section.match(/<li[ >]/g) || []).length, 5, title + ' renders five list items');
    assert.equal((section.match(/<a [^>]*pulseArticle=\d+[^>]*aria-haspopup="dialog"/g) || []).length, 5, 'Each title is a real shareable link');
    assert.doesNotMatch(section, /<img|<button|data-article-image/, 'No highlight cards or thumbnails');
  }
  highlights.setState({ items: [...highlights.state.items, ...highlights.state.items] });
  assert.ok(highlights.newsHighlights().every(section => new Set(section.items.map(item => item.Id)).size === 5));
  highlights.setState({ items: [story(20, ' asia-pacific ', '2026-11-23T16:00:00Z'), story(21, 'Asia-Pacific', '2026-11-23T15:59:59Z')] });
  assert.deepEqual(Array.from(highlights.newsHighlights()[1].items, item => item.Id), [20,21], 'Both sides of Singapore midnight are included and sparse regions are not padded');
  assert.equal(highlights.newsHighlights()[0].items.length, 0, 'Do not backfill global with regional articles');
  const overviewMarkup = renderToStaticMarkup(highlights.render());
  assert.ok(overviewMarkup.includes('Global Top 5') && overviewMarkup.includes('Regional Top 5') && overviewMarkup.includes('Latest outside Asia-Pacific') && overviewMarkup.includes('Latest in Asia-Pacific'));
  assert.match(overviewMarkup, /role="status">2 articles<\/span>/, 'Overview shows the article count without a category highlights label');
  highlights.setState({ appliedSearchQuery: 'Headline' });
  assert.ok(!renderToStaticMarkup(highlights.render()).includes('Regional Top 5'));
  assert.match(renderToStaticMarkup(highlights.render()), /data-article-image/, 'Filtered archive still uses the existing article cards');

  const chatMarkup = renderToStaticMarkup(highlights.render());
  assert.match(chatMarkup, /Open FAST bite-sized news/);
  assert.doesNotMatch(chatMarkup, /Ask Pulse|Ask a question/);
  assert.ok(!chatMarkup.includes('>Signals<'), 'Signals navigation is removed');
  assert.ok(!chatMarkup.includes('A disruptive innovator'), 'Signals page is removed');
  assert.equal(highlights.state.canViewInsights, false, 'Chat does not grant Insights access');
  assert.equal(highlights.state.introPending, false);
  assert.ok(!chatMarkup.includes('>Pyramid</span>'), 'Pyramid tab is archived');
  assert.ok(!chatMarkup.includes('Interactive four-layer pyramid'), 'Pyramid scene is not rendered');
  assert.ok(!chatMarkup.includes('>Insights</span>'), 'Insights still requires permission');
  highlights.switchTab('insights');
  assert.equal(highlights.state.activeTab, 'articles', 'Tab switching does not bypass Insights permissions');
  highlights.switchTab('articles');
  assert.equal(highlights.state.activeTab, 'articles');
  assert.equal(highlights.state.appliedSearchQuery, 'Headline', 'Switching tabs preserves article filters');
  highlights.setState({ canViewInsights: true });
  const permittedTabs = renderToStaticMarkup(highlights.render());
  assert.ok(permittedTabs.indexOf('>Articles</span>') < permittedTabs.indexOf('>Insights</span>'), 'Insights follows Articles when permitted');
  assert.equal((permittedTabs.match(/role="tab"/g) || []).length, 2, 'Only Articles and Insights tabs remain');
  c.setState({ appliedSearchQuery: 'absent term' });
  assert.ok(renderToStaticMarkup(c.render()).includes('No articles match'));
  const unconfigured = component(service({ news: { siteUrl: '', list: '' } }));
  await unconfigured.loadNews();
  assert.equal(unconfigured.state.loading, false);
  assert.ok(unconfigured.state.error.includes('set the news list'));
  const introRequests = [];
  const opening = component({ getNews: () => new Promise(resolve => introRequests.push(resolve)) });
  assert.ok(!renderToStaticMarkup(opening.render()).includes('role="tablist"'), 'Hide navigation during opening');
  const openingLoad = opening.loadNews();
  opening.finishIntro();
  assert.equal(opening.state.introPending, true, 'Opening waits for slow data');
  introRequests[0](news); await openingLoad;
  assert.equal(opening.state.introExiting, true, 'Ready data starts the exit animation');
  assert.equal(opening.state.introPending, true, 'Opening stays mounted during exit');
  opening.completeIntroExit();
  assert.equal(opening.state.introPending, false);
  assert.ok(renderToStaticMarkup(opening.render()).includes('role="tablist"'), 'Show navigation after opening');
  const refreshLoad = opening.loadNews();
  assert.equal(opening.state.introPending, false, 'Refresh does not replay opening');
  introRequests[1](news); await refreshLoad;
  opening.toggleCategory('GenAI');
  assert.equal(opening.state.introPending, false, 'Category changes do not replay opening');
  opening.switchTab('articles');
  assert.equal(opening.state.introPending, false, 'Tab changes do not replay opening');
  // Exercise the real reader state and browser history handlers with no live APIs.
  const linkedNews = [story(125, 'Asia-Pacific', '2026-11-24T01:00:00Z')];
  const linkedEvents = [];
  const linkService = { getNews: async () => linkedNews, canReadInsights: async () => true,
    getViews: async () => [], track: async (item, kind) => { linkedEvents.push([item.Id, kind]); } };
  const reader = component(linkService);
  reader.componentDidMount(); await reader.loadNews(); reader.completeIntroExit();
  reader.setState({ categoryFilter: ['Not visible in this filter'] });
  let prevented = false;
  const activate = modified => ({ button:0, metaKey:modified, currentTarget:{tagName:'A'}, preventDefault:()=>{prevented=true;} });
  reader.openHighlight(activate(true), linkedNews[0]);
  assert.equal(prevented, false, 'Cmd-click retains native link behavior');
  assert.equal(reader.state.selected, undefined);
  reader.openHighlight(activate(false), linkedNews[0]);
  assert.equal(prevented, true, 'Normal click opens the existing in-app reader');
  const articleHref = 'https://tenant.example/sites/innovation/SitePages/Pulse.aspx?env=WebView&q=a%2Bb&pulseArticle=125#section';
  assert.equal(location.href, articleHref);
  await reader.copyArticleLink();
  assert.equal(copied[0], articleHref);
  assert.match(renderToStaticMarkup(reader.render()), /Link copied/);
  clipboardAllowed = false; await reader.copyArticleLink();
  assert.match(renderToStaticMarkup(reader.render()), /Copy this URL manually/);
  history.back(); assert.equal(reader.state.selected, undefined);
  assert.equal(location.href, page);
  reader.switchTab('insights');
  history.forward(); assert.equal(reader.state.selected.Id, 125);
  assert.equal(reader.state.activeTab, 'articles');
  assert.equal(reader.state.categoryFilter[0], 'Not visible in this filter');
  reader.closeStory(); assert.equal(location.href, page);
  reader.componentWillUnmount();
  history.forward(); assert.equal(location.href, articleHref);
  const fresh = component(linkService);
  fresh.componentDidMount(); await fresh.loadNews();
  assert.equal(fresh.state.selected, undefined, 'Do not open a reader over the initial intro');
  fresh.completeIntroExit();
  assert.equal(fresh.state.selected.Id, 125, 'Fresh page loads the actual reader from app data');
  assert.match(renderToStaticMarkup(fresh.render()), /Copy article link/);
  fresh.closeStory(); assert.equal(location.href, page, 'Closing a cold link preserves the host page');
  for (const query of ['pulseArticle=bad', 'pulseArticle=7899', 'pulseArticle=125&pulseArticle=125']) {
    const bad = new URL(page); bad.search += '&' + query;
    history.pushState(history.state, '', bad.href); pop();
    assert.equal(fresh.state.selected, undefined);
    assert.match(renderToStaticMarkup(fresh.render()), /This article is unavailable/);
    fresh.closeStory(); assert.equal(location.href, page);
  }
  assert.deepEqual(linkedEvents.filter(event => event[1] === 'Tile click'), [[125, 'Tile click']], 'Opening a link/back/forward does not fake a tile click');
  fresh.componentWillUnmount();
  assert.equal(popListeners.size, 0);
  // Keep the same-session feed during in-flight and transient refresh; stale access errors fail closed.
  const refreshQueue = [];
  const stable = component({ getNews: () => new Promise((resolve, reject) => refreshQueue.push({ resolve, reject })) });
  stable.setState({ introPending: false, loading: false, items: [story(601, 'Asia-Pacific', '2026-11-23T15:59:59Z')] });
  const during = stable.loadNews();
  assert.equal(stable.state.loading, false);
  assert.equal(stable.state.refreshing, true);
  assert.match(renderToStaticMarkup(stable.render()), /pulseArticle=601/, 'Good highlights stay visible during refresh');
  refreshQueue[0].reject(new PulseDataError('temporary', 'Fictional provider temporarily unavailable'));
  await during;
  assert.match(renderToStaticMarkup(stable.render()), /Showing the last loaded articles/);
  assert.match(renderToStaticMarkup(stable.render()), /pulseArticle=601/);
  const success = stable.loadNews(); refreshQueue[1].resolve([story(602, 'Asia-Pacific', '2026-11-23T16:00:00Z')]);await success;
  assert.doesNotMatch(renderToStaticMarkup(stable.render()), /pulseArticle=601|Showing the last loaded articles/);
  assert.match(renderToStaticMarkup(stable.render()), /pulseArticle=602/);
  const deniedRefresh = stable.loadNews();refreshQueue[2].reject(new PulseDataError('access', 'Fictional provider access denied'));await deniedRefresh;
  assert.equal(stable.state.items.length, 0);
  assert.match(renderToStaticMarkup(stable.render()), /News could not be loaded/);
  assert.doesNotMatch(renderToStaticMarkup(stable.render()), /pulseArticle=602/);
  const originalFast = { ...story(933, 'Asia-Pacific', '2026-11-24T02:00:00Z'), ArticleImageUrl: '/sites/news/photos/local.jpg' };
  const olderFast = { ...story(40, 'Europe', '2026-11-23T01:00:00Z'), ArticleImageUrl: 'https://tenant.example/assets/second.jpg' };
  const blankFast = story(934, 'Asia-Pacific', '2026-11-24T02:01:00Z');
  const invalidFast = { ...story(935, 'Asia-Pacific', '2026-11-24T03:00:00Z'), ArticleImageUrl: 'data:image/jpeg,not-a-url' };
  const feed = fastStories([olderFast, originalFast, originalFast, blankFast, invalidFast], page);
  assert.equal(fastImageUrl(originalFast.ArticleImageUrl, page), 'https://tenant.example/sites/news/photos/local.jpg');
  for (const invalid of ['', 'no-image', '/','https:///invalid.jpg','//images.example/logo.jpg', 'javascript:alert(1)', 'https://a:b@tenant.example/image.jpg']) assert.equal(fastImageUrl(invalid, page), undefined);
  assert.deepEqual(Array.from(fastStories(feed, page, new Set([fastImageUrl(originalFast.ArticleImageUrl, page)])), item => item.Id), [40]);
  assert.equal(fastStories([blankFast, invalidFast], page).length, 0);
  const groupedProgress = fastProgress(feed, new Set([originalFast.Id]), page);
  assert.deepEqual(Array.from(groupedProgress, group => [group.category, group.read, group.total, group.images.length]), [['GenAI',1,2,2]]);
  assert.equal(fastResumeIndex(feed, new Set([originalFast.Id])), 1, 'Category progress opens the first unread image-backed article');
  assert.equal(fastResumeIndex(feed, new Set([originalFast.Id, olderFast.Id])), 0, 'A completed category resumes at its first article');
  const fastProgressSource = fs.readFileSync(path.join(root, 'components/FastLauncher.tsx'), 'utf8');
  assert.match(fastProgressSource, /progressCards[^]*group.images/);
  assert.ok(fastProgressSource.includes('progressValue = complete ? readCount : position'));
  const elsewhere = component({ track: async () => {} });
  elsewhere.setState({ introPending: false, loading: false, items: [blankFast, invalidFast] });
  assert.match(renderToStaticMarkup(elsewhere.render()), /pulseArticle=934/, 'Top 5 rows do not apply FAST image eligibility');
  assert.deepEqual(Array.from(feed, item => item.Id), [933,40]);
  assert.equal(feed[0], originalFast, 'FAST uses the exact existing authorised records');
  const sentence = 'Dr. Lim reviewed U.S. policy at 3.5%.';
  const nextSentence = 'She asked for examples, e.g. a locally backed pilot.';
  const longSentence = 'The team ' + 'carefully verified each relevant result and documented its limitations, '.repeat(6) + 'then sent the report.';
  assert.deepEqual(Array.from(fastBullets([sentence, nextSentence, longSentence, 'Skip this fourth sentence.'].join(' '))), [sentence, nextSentence, longSentence]);
  assert.deepEqual(Array.from(fastBullets('  One short    sentence. Another without punctuation ')), ['One short sentence.']);
  assert.deepEqual(Array.from(fastBullets(undefined)), []);
  const fastSource = fs.readFileSync(path.join(root, 'components/FastLauncher.tsx'), 'utf8');
  assert.ok(fastSource.includes('bullets.map((sentence, bullet) => <li'));
  assert.ok(fastSource.includes("setDirection(step < 0 ? 'previous' : 'next')"));
  const fastStyles = fs.readFileSync(path.join(root, 'components/FastLauncher.module.scss'), 'utf8');
  assert.match(fastStyles, /prefers-reduced-motion:reduce[^]*animation:none/);
  assert.match(fastStyles, /fastEnterNext[^]*translateY\(9px\)/);
  assert.match(fastStyles, /fastEnterPrevious[^]*translateY\(-9px\)/);
  const pulseSource = fs.readFileSync(path.join(root, 'components/InnovationPulse.tsx'), 'utf8');
  assert.match(pulseSource, />View all<\/button>/);
  assert.doesNotMatch(pulseSource, />View all \{section\.total\}/);
  assert.doesNotMatch(fastSource, /CategoryImagePlaceholder|<span>INNOVATION<br/, 'No fallback art in FAST story heroes');
  const fastPath = fastPageUrl(page, true);
  assert.equal(isFastPage(fastPath), true);
  assert.equal(fastPageUrl(fastPath, false), page, 'Leaving FAST retains unrelated SharePoint query and hash');
  const fastHost = component({ track: async () => {} });
  fastHost.setState({ introPending: false, loading: false, items: [{ ...linkedNews[0], ArticleImageUrl: '/assets/fast.jpg' }] });
  fastHost.openFast();
  assert.equal(location.href, fastPath);
  const fastMarkup = renderToStaticMarkup(fastHost.render());
  assert.match(fastMarkup, /FAST reader|Back to Articles/);
  assert.match(fastMarkup, /Start reading/);
  assert.match(fastMarkup, /<rect [^>]*width="19"[^>]*height="24"/, 'FAST uses its stacked-card mark');
  assert.match(fastMarkup, /FAST card navigation/);
  fastHost.setState({ items: [blankFast, invalidFast] });
  assert.match(renderToStaticMarkup(fastHost.render()), /No articles with images/);
  fastHost.setState({ items: [{ ...linkedNews[0], ArticleImageUrl: '/assets/fast.jpg' }] });
  assert.doesNotMatch(fastMarkup, /role="dialog"|role="tabpanel"/, 'FAST is a dedicated reader, not an article-tab overlay');
  fastHost.openStory(linkedNews[0]);
  assert.match(location.href, /pulseFast=1.*pulseArticle=125/);
  assert.match(renderToStaticMarkup(fastHost.render()), /Copy article link/);
  fastHost.closeStory();
  fastHost.syncArticleLocation();
  assert.equal(location.href, fastPath, 'Reader closes back to FAST');
  fastHost.closeFast();
  fastHost.syncArticleLocation();
  assert.equal(location.href, page);
  assert.doesNotMatch(renderToStaticMarkup(fastHost.render()), /FAST card navigation/);
  // Resolve a newer request first: old results must never replace it.
  const pending = [];
  const racing = component({ getNews: () => new Promise(resolve => pending.push(resolve)) });
  const first = racing.loadNews(), second = racing.loadNews();
  pending[1]([]); await second; pending[0](news); await first;
  assert.equal(racing.state.items.length, 0);
  const late = racing.loadNews(); racing.componentWillUnmount(); pending[2](news); await late;
  assert.equal(racing.state.items.length, 0, 'Ignore results after unmount');
  console.log('Live-list mapping, paging, permissions, tracking opt-in/failure, setup state, UI filtering, and request races passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
