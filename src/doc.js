// Page de documentation : DOCUMENTATION.md par défaut, FONCTIONNALITES.md avec ?fonctions, GUIDE.md avec ?guide, TECHNIQUE.md avec ?technique, DEPLOIEMENT.md avec ?deploiement.
import { marked } from 'marked';
import details from '../DOCUMENTATION.md?raw';
import features from '../FONCTIONNALITES.md?raw';
import guide from '../GUIDE.md?raw';
import tech from '../TECHNIQUE.md?raw';
import deploy from '../DEPLOIEMENT.md?raw';

const q = new URLSearchParams(location.search), [text, link, title] = q.has('guide') ? [guide, 'to-guide', 'Prise en main'] : q.has('technique') ? [tech, 'to-tech', 'Guide technique'] : q.has('deploiement') ? [deploy, 'to-deploy', 'Déploiement'] : q.has('fonctions') ? [features, 'to-list', 'Fonctionnalités'] : [details, 'to-doc', 'Documentation'];
document.title = `${title} · Locamap`;
document.getElementById(link).setAttribute('aria-current', 'page');

const setTheme = () => {
  let t; try { t = JSON.parse(localStorage.getItem('perimetre'))?.theme; } catch { /* thème clair par défaut */ }
  document.documentElement.dataset.theme = t === 'dark' ? 'dark' : 'light';
};
setTheme(); addEventListener('storage', setTheme);

// Le sommaire est déjà dans la colonne de gauche.
const md = text.replace(/^## Sommaire\n[\s\S]*?^---\n/m, '');
const doc = document.getElementById('doc'), toc = document.getElementById('toc');
doc.innerHTML = marked.parse(md);
// mêmes ancres que GitHub, pour que les liens internes marchent aux deux endroits
for (const h of doc.querySelectorAll('h2, h3')) h.id = h.textContent.toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, '').replace(/ /g, '-');
for (const t of doc.querySelectorAll('table')) { const d = document.createElement('div'); d.className = 'scroll'; t.replaceWith(d); d.append(t); }
for (const a of doc.querySelectorAll('a[href^="DOCUMENTATION.md"]')) a.href = a.getAttribute('href').replace('DOCUMENTATION.md', '/documentation.html');
for (const a of doc.querySelectorAll('a[href^="FONCTIONNALITES.md"]')) a.href = '/documentation.html?fonctions';
for (const a of doc.querySelectorAll('a[href^="GUIDE.md"]')) a.href = '/documentation.html?guide';
for (const a of doc.querySelectorAll('a[href^="TECHNIQUE.md"]')) a.href = '/documentation.html?technique';
for (const a of doc.querySelectorAll('a[href^="DEPLOIEMENT.md"]')) a.href = '/documentation.html?deploiement';
for (const i of doc.querySelectorAll('img[src^="public/"]')) i.src = i.getAttribute('src').slice(6);     // le dossier public est la racine du site
for (const a of doc.querySelectorAll('a[href^="http"]')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }

const heads = [...doc.querySelectorAll('h2')];
for (const h of heads) {
  const li = document.createElement('li'), a = document.createElement('a');
  a.href = `#${h.id}`; a.textContent = h.textContent.replace(/^\d+\. /, ''); li.append(a); toc.append(li);
}
const mark = () => {
  const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  const now = end ? heads.at(-1) : heads.findLast(h => h.getBoundingClientRect().top < 120) ?? heads[0];
  for (const a of toc.querySelectorAll('a')) a.hash === `#${encodeURIComponent(now.id)}` ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
};
addEventListener('scroll', mark, { passive: true });
if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
mark();
