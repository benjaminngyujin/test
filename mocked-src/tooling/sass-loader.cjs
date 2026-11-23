// Reuse the Sass compiler already pinned by the SPFx build toolchain.
const sass = require(require.resolve('sass', { paths: [require.resolve('@microsoft/gulp-core-build-sass')] }));
module.exports = function (source) {
  const result = sass.renderSync({ data: source, file: this.resourcePath, includePaths: [require('node:path').dirname(this.resourcePath)] });
  result.stats.includedFiles.forEach(file => this.addDependency(file));
  return result.css.toString();
};
