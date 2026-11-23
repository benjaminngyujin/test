const ts = require('typescript');
module.exports = function (source) {
  const output = ts.transpileModule(source, { fileName: this.resourcePath, compilerOptions: {
    target: ts.ScriptTarget.ES2018, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.React
  } });
  return output.outputText;
};
