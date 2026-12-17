const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(filename) {
  const module = { exports: {} };
  const js = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2018, module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInNewContext(js, { module, exports: module.exports, URL, setTimeout, require(name) {
    if (/^\.\/assets\/news\/[a-z-]+\.jpg$/.test(name)) {
      const asset = path.resolve(path.dirname(filename), name);
      assert.ok(fs.readFileSync(asset).subarray(0,2).equals(Buffer.from([0xff,0xd8])), 'Fixture link points to an actual local JPEG');
      return '/assets/' + path.basename(asset);
    }
    assert.equal(name, './fixtures', 'Mock service must not import a network client');
    return load(path.resolve(path.dirname(filename), name + '.ts'));
  } }, { filename });
  return module.exports;
}
(async () => {
  const { MockInnovationPulseService: Service } = load(path.resolve(__dirname, '../MockInnovationPulseService.ts'));
  const service = new Service('populated', 0, 'http://localhost:4999');
  const articles = await service.getNews();
  assert.equal(articles.length, 54);
  assert.deepEqual(Array.from(articles.filter(row => row.ArticleImageUrl), row => row.Id), [1,7,25,43]);
  const imageError = await new Service('fast-image-errors', 0).getNews();
  assert.deepEqual(Array.from(imageError, row => row.ArticleImageUrl), ['/missing-fast-fixture.jpg', '', 'data:text/plain,invalid', '/assets/tokenisation.jpg']);
  const noImages = await new Service('fast-no-images', 0).getNews();
  assert.equal(noImages.length, 54);
  assert.ok(noImages.every(row => !row.ArticleImageUrl));
  assert.equal(new Set(articles.map(article => article.Category)).size, 9);
  assert.ok(articles.every(article => article.sourceurl.startsWith('http://localhost:4999/sample-source.html')));
  const events = await service.getViews();
  assert.equal(new Set(events.map(event => event.ViewedAt.slice(0, 7))).size, 3);
  assert.equal(new Set(events.map(event => event.InteractionType)).size, 3);
  articles[0].Title = 'Mutated'; events[0].Title = 'Mutated';
  assert.notEqual((await service.getNews())[0].Title, 'Mutated');
  assert.notEqual((await service.getViews())[0].Title, 'Mutated');
  await service.track(articles[1], 'Tile click');
  assert.equal((await service.getViews()).length, 73);
  assert.equal((await new Service('populated', 0).getViews()).length, 72, 'Reset creates isolated state');
  assert.equal((await new Service('empty', 0).getNews()).length, 0);
  await assert.rejects(new Service('news-error', 0).getNews(), /news request failure/);
  const denied = new Service('no-insights', 0);
  assert.equal(await denied.canReadInsights(), false);
  await assert.rejects(denied.getViews(), /access denied/);
  const empty = new Service('empty-insights', 0);
  await empty.track(articles[0], 'Tile click');
  assert.equal((await empty.getViews()).length, 0);
  await assert.rejects(new Service('insights-error', 0).getViews(), /insights request failure/);
  const failedTracking = new Service('tracking-error', 0);
  await assert.rejects(failedTracking.track(articles[0], 'Tile click'), /tracking failure/);
  assert.equal((await failedTracking.getNews()).length, 54);
  assert.equal((await new Service('sparse', 0).getNews())[1].Category, '');
  console.log('Mock fixtures, scenario errors, access denial, local tracking and reset isolation passed without network APIs.');
})().catch(error => { console.error(error); process.exitCode = 1; });
