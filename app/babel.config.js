const path = require('path');

module.exports = function (api) {
  api.cache(true);
  return {
    // Custom JSX runtime translates UI text while rendering (see src/i18n/autoTranslate.js)
    presets: [['babel-preset-expo', { jsxImportSource: path.join(__dirname, 'src/i18n/jsx') }]],
  };
};
