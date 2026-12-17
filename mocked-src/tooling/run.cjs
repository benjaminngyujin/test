'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const webpack = require('webpack');
const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'temp/mock-preview');
const buildOnly = process.argv.includes('--build');
const port = Number(process.env.MOCK_PORT || 4322);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('MOCK_PORT must be an integer between 1 and 65535.');
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'index.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Innovation Pulse — LOCAL MOCK</title><body style="margin:0"><div id="root"></div><script src="/bundle.js"></script></body></html>');
fs.writeFileSync(path.join(output, 'sample-source.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><title>Fictional source article</title><h1>Fictional source article</h1><p>This local page verifies the source-link flow without contacting a news site or SharePoint. Close this tab to return to Innovation Pulse.</p></html>');
const compiler = webpack({
  mode: 'development', context: root, entry: './mocked-src/index.tsx', devtool: 'source-map',
  output: { path: output, filename: 'bundle.js', publicPath: '/', assetModuleFilename: 'assets/[name].[contenthash][ext]' },
  resolve: { extensions: ['.tsx', '.ts', '.js'], alias: { 'react/jsx-runtime$': require.resolve('react/jsx-runtime') } },
  module: { rules: [
    { test: /\.tsx?$/, exclude: /node_modules/, use: path.join(__dirname, 'typescript-loader.cjs') },
    { test: /\.scss$/, use: [path.join(__dirname, 'style-loader.cjs'), { loader: require.resolve('css-loader'), options: { esModule: false, modules: { localIdentName: '[name]__[local]__[hash:base64:5]' } } }, path.join(__dirname, 'sass-loader.cjs')] },
    { test: /\.(jpg|png|svg|ttf)$/, type: 'asset/resource' }
  ] }
});
const report = (error, stats) => {
  if (error || stats.hasErrors()) {
    console.error(error || stats.toString({ all: false, errors: true }));
    if (buildOnly) process.exitCode = 1;
    return;
  }
  // Guard the mock dependency graph: this host must never construct the live service.
  const modules = stats.compilation.modules;
  if (Array.from(modules).some(module => /internalNetwork[\\/]|SharePointListsService|InnovationPulseWebPart\.ts/.test(module.identifier()))) {
    console.error('Mock bundle unexpectedly includes a live SharePoint entry point or internal-network module.');
    process.exitCode = 1;
    return;
  }
  console.log(buildOnly ? 'Mock preview built in temp/mock-preview.' : `Mock preview ready: http://localhost:${port} — refresh after rebuilds.`);
};
if (buildOnly) {
  compiler.run((error, stats) => { report(error, stats); compiler.close(error => { if (error) { console.error(error); process.exitCode = 1; } }); });
} else {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.map': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ttf': 'font/ttf' };
  const server = http.createServer((request, response) => {
    let filename;
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      filename = path.resolve(output, '.' + (pathname === '/' ? '/index.html' : pathname));
      if (!filename.startsWith(output + path.sep)) throw new Error('Outside preview');
    } catch { response.writeHead(400); response.end('Invalid path'); return; }
    fs.readFile(filename, (error, bytes) => {
      if (error) { response.writeHead(404); response.end('Not found; wait for compilation and refresh.'); return; }
      response.writeHead(200, { 'Content-Type': types[path.extname(filename)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      response.end(bytes);
    });
  });
  let watcher;
  server.on('error', error => { console.error(error.message); process.exitCode = 1; if (watcher) watcher.close(() => compiler.close(() => {})); });
  server.listen(port, '127.0.0.1', () => { watcher = compiler.watch({}, report); });
  const close = () => { server.close(); if (watcher) watcher.close(() => compiler.close(() => {})); };
  process.on('SIGINT', close); process.on('SIGTERM', close);
}
