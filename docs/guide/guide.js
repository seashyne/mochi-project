'use strict';

const byId = id => document.getElementById(id);
const query = byId('query');
const paths = byId('paths');
const expand = byId('expand');
const heading = byId('results-title');
let active = 'terrain';
let expanded = false;
let statusTimer;

function make(tag, text) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  return element;
}

function icon(id) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '#' + id);
  svg.append(use);
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

function notify(message) {
  byId('status').textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { byId('status').textContent = ''; }, 2600);
}

function row(title, value, command = false) {
  const item = make('li');
  const content = make(command ? 'div' : 'a');
  if (!command) {
    content.href = '../' + value;
    content.target = '_blank';
    content.rel = 'noopener';
  }
  const code = make('code', value);
  content.append(make('strong', title), code);
  const copy = make('button');
  const action = command ? 'คัดลอกคำสั่ง' : 'คัดลอกพาธ';
  copy.title = action;
  copy.setAttribute('aria-label', action + ' ' + title);
  copy.append(icon('copy'));
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(value);
      notify(action + 'แล้ว');
    } catch {
      // Browsers can block clipboard writes on local files.
      const selection = window.getSelection();
      selection.selectAllChildren(code);
      notify('เลือกข้อความแล้ว กด Ctrl+C หรือ ⌘C เพื่อคัดลอก');
    }
  };
  item.append(content, copy);
  return item;
}

function searchFiles(text) {
  const words = text.toLowerCase().split(/\s+/);
  return Object.values(groups).flatMap(group => group.files.filter(file => {
    const haystack = [group.name, ...file].join(' ').toLowerCase();
    return words.every(word => haystack.includes(word));
  }));
}

function render() {
  const term = query.value.trim();
  const group = groups[active];
  const matches = term ? searchFiles(term) : group.files;
  const limit = term ? 8 : 5;
  document.querySelectorAll('[data-group]').forEach(button => {
    button.setAttribute('aria-pressed', String(!term && button.dataset.group === active));
  });
  heading.textContent = term ? 'พบ ' + matches.length + ' ไฟล์' : group.title;
  byId('description').textContent = !term ? group.info : matches.length
    ? 'กดชื่อเพื่อเปิดไฟล์ หรือกดปุ่มด้านขวาเพื่อคัดลอกพาธ'
    : 'ลองใช้คำสั้น ๆ เช่น แปรง สี เมาส์ หรือเลือกหมวดจากแผนผัง';
  byId('reset').hidden = !term;
  paths.replaceChildren(...matches.slice(0, expanded ? undefined : limit).map(([title, path]) => row(title, path)));
  expand.hidden = matches.length <= limit;
  expand.setAttribute('aria-expanded', String(expanded));
  expand.textContent = expanded ? 'แสดงน้อยลง ↑' : 'ดูอีก ' + (matches.length - limit) + ' ไฟล์ ↓';
}

function selectGroup(id) {
  active = id;
  query.value = '';
  expanded = false;
  render();
  if (matchMedia('(max-width: 840px)').matches) heading.focus();
}

function showCommands(selected) {
  const [, hint, commands] = stages[selected];
  byId('hint').textContent = hint;
  byId('commands').replaceChildren(...commands.map(([title, command]) => row(title, command, true)));
  [...byId('stages').children].forEach((button, index) => button.setAttribute('aria-pressed', String(index === selected)));
}

for (const [id, group] of Object.entries(groups)) {
  const button = make('button');
  button.dataset.group = id;
  button.setAttribute('aria-controls', 'results');
  const text = make('span');
  text.append(make('strong', group.name), make('small', group.label));
  button.append(icon(id), text);
  button.onclick = () => selectGroup(id);
  const parent = ['studio', 'cloud', 'player'].includes(id) ? 'apps' : id === 'engine' ? 'shared' : 'modules';
  byId(parent).append(button);
}

stages.forEach(([title], index) => {
  const button = make('button', title);
  button.setAttribute('aria-controls', 'instructions');
  button.onclick = () => showCommands(index);
  byId('stages').append(button);
});

function runSearch() {
  expanded = false;
  render();
}
query.oninput = runSearch;
byId('reset').onclick = () => {
  query.value = '';
  runSearch();
  query.focus();
};
expand.onclick = () => {
  const firstNew = paths.children.length;
  expanded = !expanded;
  render();
  if (expanded) paths.children[firstNew]?.querySelector('a').focus();
  else heading.focus();
};
document.querySelectorAll('[data-term]').forEach(button => {
  button.onclick = () => {
    query.value = button.dataset.term;
    runSearch();
    heading.focus();
  };
});

document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
  if (event.key === '/' && event.target !== query) {
    event.preventDefault();
    query.focus();
    query.select();
  } else if (event.key === 'Escape' && query.value) {
    byId('reset').click();
  } else if (event.key === 'Enter' && event.target === query) {
    heading.focus();
  }
});
render();
showCommands(0);
