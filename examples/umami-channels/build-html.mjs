import { readFile, writeFile } from 'node:fs/promises';

const load = name => readFile(new URL(name, import.meta.url));
const template = await readFile(new URL('template.html', import.meta.url), 'utf8');
const prep = JSON.parse(await load('slack-prep.json'));
const cook = JSON.parse(await load('slack-cook.json'));
const data = JSON.stringify({ prep, cook }).replaceAll('<', '\\u003c');
const art = (await load('../../modules/openui_umami/ui/tomatoes.webp')).toString('base64');
const html = template.replace('<!--PAYLOAD-->', () => data).replace('ARTWORK_BASE64', () => art);
await writeFile('index.html', html);
console.log('Open index.html in your browser. This preview works offline.');
