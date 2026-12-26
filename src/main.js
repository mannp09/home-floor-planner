import { RULES } from './content/rules.js';
import { App } from './view/app.js';
import { $, make } from './view/dom.js';

$('rule-list').append(...RULES.map(({ title, number, where, why }) => make('article', {}, make('h3', {}, title), make('strong', {}, number), make('p', {}, why), make('span', {}, where))));

new App();
