import { groups, validateDashboard, matchRecords } from './model.mjs';

const list = document.getElementById('overview');
const search = document.getElementById('search');
const status = document.getElementById('status');
function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function render(data, term = '') {
  const panes = [];
  let count = 0;
  for (const [key, label] of groups) {
    const visible = matchRecords(data[key], term);
    count += visible.length;
    const panel = node('section', undefined, 'panel');
    const head = node('header');
    const title = node('h2', label);
    title.id = key;
    panel.setAttribute('aria-labelledby', key);
    head.append(title, node('span', String(visible.length), 'count'));
    panel.append(head);
    if (!visible.length) {
      panel.append(node('p', term.trim() ? 'אין תוצאות תואמות' : 'עדיין לא נוספו רשומות', 'empty'));
    } else {
      const records = node('ul');
      for (const item of visible) {
        const card = node('li', undefined, 'record');
        card.append(node('h3', item.title));
        if (item.status) card.append(node('span', item.status, 'badge'));
        if (item.detail) card.append(node('p', item.detail));
        records.append(card);
      }
      panel.append(records);
    }
    panes.push(panel);
  }
  list.replaceChildren(...panes);
  status.textContent = term.trim() ? 'רשומות תואמות: ' + count : 'רשומות בלוח: ' + count;
}

render({ projects: [], tasks: [], research: [], sessions: [] });
status.textContent = 'טוען את קובץ הנתונים המקומי…';
try {
  const response = await fetch('./data/dashboard.json', { cache: 'no-store', redirect: 'error' });
  if (!response.ok) throw Error('Data unavailable');
  const data = validateDashboard(await response.json());
  render(data);
  search.disabled = false;
  search.addEventListener('input', () => render(data, search.value));
} catch {
  status.textContent = 'לא ניתן לטעון את הנתונים. יש לפתוח את הלוח דרך השרת המקומי ולבדוק את קובץ הנתונים.';
}
