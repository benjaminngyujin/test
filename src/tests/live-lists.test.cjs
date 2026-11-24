const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '../webparts/innovationPulse');
const cache = new Map();
// Load the actual source with no SharePoint modules or network APIs available.
function load(filename) {
  if (cache.has(filename)) return cache.get(filename);
  const module = { exports: {} };
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2015 } }).outputText;
  vm.runInNewContext(output, {
    module, exports: module.exports, URL, Error, Set,
    window: { setTimeout: callback => { callback(); return 0; } },
    require(name) {
      if (name === 'react') return React;
      if (name === 'gsap') return require('gsap');
      if (name === 'framer-motion') return require('framer-motion');
      if (name === '@microsoft/sp-http') return { SPHttpClient: { configurations: { v1: {} } } };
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
        const sourceFile = [base + '.ts', base + '.tsx'].find(candidate => fs.existsSync(candidate));
        if (!sourceFile) throw new Error('Missing local source module: ' + name);
        return load(sourceFile);
      }
      throw new Error('Unexpected external dependency: ' + name);
    }
  }, { filename });
  cache.set(filename, module.exports);
  return module.exports;
}
const { SharePointListsService } = load(path.join(root, 'services/SharePointListsService.ts'));
const { newsFields, viewFields } = load(path.join(root, 'services/listSchema.ts'));
const { categoryBanners, bannerForCategory, defaultBanner } = load(path.join(root, 'presentation/categoryBanners.ts'));
const Component = load(path.join(root, 'components/InnovationPulse.tsx')).default;
const site = 'https://tenant.example/sites/innovation';
const response = (value, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => value });
const types = key => key === 'SourcePublishDate' ? 'Text' : /date/i.test(key) || key === 'ViewedAt' ? 'DateTime' : key === 'InDib' ? 'Boolean' : key === 'ArticleId' ? 'Number' : /url/i.test(key) ? 'URL' : 'Text';
const schema = names => Object.entries(names).map(([key, name]) => ({ Title: name, InternalName: key, TypeAsString: types(key) }));
const calls = [], writes = [];
let deny = false, missing = false, failedWrite = false, foreignPage = false;
const http = {
  get: async url => {
    calls.push(url);
    if (url.includes('/fields')) return response({ value: (url.includes('News') ? schema(newsFields) : schema(viewFields)).filter(field => !missing || field.InternalName !== 'Category') });
    if (url.includes('$top=1')) return response({ value: [] }, deny ? 403 : 200);
    if (url.includes('Views')) return response({ value: [] });
    if (url.includes('page=2')) return response({ value: [{ Id: 2, Title: 'Second page', Category: 'GenAI' }] });
    return response({ value: [{ Id: 1, Title: 'List item', Category: 'GenAI', articledate: '2026-11-17T00:00:00Z', articlebody: 'Text from list', sourceurl: { Url: 'https://example.com/article' }, ArticleImageUrl: 'javascript:invalid', InDib: true }], '@odata.nextLink': foreignPage ? 'https://other.example/_api/items' : site + "/_api/web/lists/getByTitle('News')/items?page=2" });
  },
  post: async (url, config, options) => { writes.push({ url, payload: JSON.parse(options.body) }); return response({}, failedWrite ? 403 : 201); }
};
const service = (settings = {}) => new SharePointListsService(http, site, { newsList: 'News', viewsList: 'Views', enableTracking: false, ...settings }, { name: 'Reader', account: 'reader@example.com' });
const component = svc => {
  const c = new Component({ service: svc });
  c.setState = update => { c.state = { ...c.state, ...update }; };
  return c;
};
(async () => {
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
  assert.equal(await service({ viewsList: '' }).canReadInsights(), false);
  await assert.rejects(service({ newsList: '' }).getNews(), /set the news list/);
  missing = true;
  await assert.rejects(service().getNews(), /Missing column/);
  missing = false;
  foreignPage = true;
  await assert.rejects(service().getNews(), /pagination URL/);
  foreignPage = false;
  const c = component(live);
  await c.loadNews();
  assert.equal(c.state.items.length, 2);
  c.finishIntro();
  c.completeIntroExit();
  c.setState({ categoryFilter: 'GenAI' });
  const markup = renderToStaticMarkup(c.render());
  assert.ok(markup.includes('List item'));
  assert.ok(!markup.includes('aria-label="Signals"'));
  assert.ok(!markup.includes('SIGNALS'));
  assert.ok(markup.indexOf('Innovation Pulse Daily') < markup.indexOf('<nav'));
  const highlights = component(live);
  const story = (Id, Region, articledate) => ({ ...news[0], Id, Title: 'Headline ' + Id, Region, articledate });
  highlights.setState({ loading: false, introPending: false, items: [
    ...Array.from({ length: 8 }, (_, i) => story(i + 1, 'Asia-Pacific', '2026-11-24T00:00:00Z')),
    story(20, 'Asia-Pacific', '2026-11-23T16:00:00Z'),
    story(21, 'Asia-Pacific', '2026-11-23T15:59:59Z'),
    story(22, 'Asia-Pacific', 'invalid'),
    story(23, '', '2026-11-24T09:00:00Z'),
    ...Array.from({ length: 8 }, (_, i) => story(30 + i, ['US / North America', 'Europe', 'Global / Multi-region'][i % 3], '2026-11-23T00:00:00Z'))
  ] });
  const sections = highlights.newsHighlights(new Date('2026-11-24T02:00:00Z'));
  assert.equal(sections[0].items.length, 6);
  assert.equal(sections[0].items[0].Id, 8);
  assert.ok(sections[0].items.every(item => item.Region === 'Asia-Pacific' && item.Id <= 8));
  assert.equal(sections[1].items.length, 6);
  assert.equal(sections[1].items[0].Id, 37);
  assert.ok(sections[1].items.every(item => item.Id >= 30));
  highlights.setState({ items: [story(20, ' asia-pacific ', '2026-11-23T16:00:00Z'), story(21, 'Asia-Pacific', '2026-11-23T15:59:59Z')] });
  assert.equal(highlights.newsHighlights(new Date('2026-11-24T02:00:00Z'))[0].items.length, 1, 'Singapore midnight boundary');
  assert.ok(renderToStaticMarkup(highlights.render()).includes('Today in Asia-Pacific'));
  highlights.setState({ appliedSearchQuery: 'Headline' });
  assert.ok(!renderToStaticMarkup(highlights.render()).includes('Today in Asia-Pacific'));
  highlights.switchTab('signals');
  const signalsMarkup = renderToStaticMarkup(highlights.render());
  assert.ok(signalsMarkup.includes('Innovation Pulse Daily'));
  assert.ok(signalsMarkup.includes('A disruptive innovator'));
  assert.ok(!signalsMarkup.includes('aria-roledescription="carousel"'));
  assert.equal((signalsMarkup.match(/<header/g) || []).length, 1, 'Signals only has the shared navigation header');
  assert.equal(highlights.state.canViewInsights, false, 'Signals does not grant Insights access');
  assert.equal(highlights.state.introPending, false);
  assert.ok(!signalsMarkup.includes('data-loading-screen'));
  assert.ok(!renderToStaticMarkup(highlights.render()).includes('data-loading-screen'));
  highlights.switchTab('articles');
  assert.equal(highlights.state.activeTab, 'articles');
  c.setState({ appliedSearchQuery: 'absent term' });
  assert.ok(renderToStaticMarkup(c.render()).includes('No articles match'));
  const unconfigured = component(service({ newsList: '' }));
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
  opening.changeCategory('GenAI');
  assert.equal(opening.state.introPending, false, 'Category changes do not replay opening');
  opening.switchTab('signals');
  assert.equal(opening.state.introPending, false, 'Tab changes do not replay opening');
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
