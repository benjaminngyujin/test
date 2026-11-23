// css-loader supplies scoped class names and resolves local image URLs.
module.exports = function (source) {
  return source + '\nconst style = document.createElement("style"); style.textContent = module.exports.toString(); document.head.appendChild(style); module.exports = module.exports.locals || {};\n';
};
