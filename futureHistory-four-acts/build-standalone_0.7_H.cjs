'use strict';
// Builds the portable single-file page from index_0.7_H.html, style_0.7_H.css, story-data.js and app_0.7_H.js.
const filesystem = require('node:fs');
const path = require('node:path');

let markup = filesystem.readFileSync(path.join(__dirname, 'index_0.7_H.html'), 'utf8');
markup = markup.replace('<link rel="stylesheet" href="./style_0.7_H.css">', function () {
  return '<style>\n' + filesystem.readFileSync(path.join(__dirname, 'style_0.7_H.css'), 'utf8') + '\n</style>';
});
markup = markup.replace(/<script src="\.\/([^"]+)"><\/script>/g, function (match, filename) {
  const source = filesystem.readFileSync(path.join(__dirname, filename), 'utf8');
  return '<script>\n' + source.replace(/<\/script/gi, '<\\/script') + '\n</script>';
});
filesystem.writeFileSync(path.join(__dirname, 'Last_Day_of_AI_Pathways_0.7_H.html'), markup);
console.log('Updated Last_Day_of_AI_Pathways_0.7_H.html from the application sources.');
