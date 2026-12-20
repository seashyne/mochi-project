// Generates the creator docs hub from the repository's own docs/*.md files.
// The markdown files stay the single source of truth; this script only adds
// navigation, a dark theme and a small client-side search index.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'creator-portal', 'dist');
const PAGES = [
  { slug: 'start', title: 'เริ่มต้น', icon: '◆', group: 'เริ่มต้น', files: ['creator-portal/content/start.md'] },
  { slug: 'game', title: 'สร้างเกม', icon: '▣', group: 'สร้างเกม', files: ['docs/PUBLISHING.md', 'docs/SCRIPTING.md'] },
  { slug: 'avatar', title: 'อวตารและชิ้นส่วน', icon: '▲', group: 'อวตาร', files: ['docs/OUTFIT_STUDIO.md', 'docs/ANIMATION_LIBRARY.md', 'docs/UNIFIED_RIG_ARCHITECTURE.md'] },
  { slug: 'limits', title: 'ขีดจำกัดอัพโหลด', icon: '■', group: 'อวตาร', files: ['docs/MODEL_UPLOAD_LIMITS.md', 'docs/ASSET_LIMITS.md'] },
  { slug: 'api', title: 'API', icon: '◇', group: 'อ้างอิง', files: ['docs/API_PARITY.md'] },
  { slug: 'local', title: 'รันบนเครื่อง', icon: '●', group: 'อ้างอิง', files: ['docs/LOCAL_DEV_GUIDE.md'] }
];
const LINK_MAP = {
  'ASSET_LIMITS.md': 'limits.html', 'MODEL_UPLOAD_LIMITS.md': 'limits.html',
  'OUTFIT_STUDIO.md': 'avatar.html', 'ANIMATION_LIBRARY.md': 'avatar.html',
  'UNIFIED_RIG_ARCHITECTURE.md': 'avatar.html', 'PUBLISHING.md': 'game.html',
  'SCRIPTING.md': 'game.html', 'API_PARITY.md': 'api.html',
  'LOCAL_DEV_GUIDE.md': 'local.html', 'README.md': 'start.html'
};

const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const slug = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function inline(text) {
  return esc(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label, target) => {
      const name = path.basename(target);
      const mapped = LINK_MAP[name];
      const href = mapped || (name.endsWith('.md') ? `../content/${name}` : esc(target));
      return `<a href="${href}">${label}</a>`;
    });
}

function markdown(source) {
  const lines = source.split(/\r?\n/);
  const out = [];
  const toc = [];
  const paragraph = [];
  let index = 0;
  let inCode = false;
  const flush = () => {
    if (paragraph.length) out.push(`<p>${inline(paragraph.join(' '))}</p>`);
    paragraph.length = 0;
  };
  while (index < lines.length) {
    const line = lines[index];
    if (line.startsWith('```')) {
      flush();
      if (inCode) { out.push('</code></pre>'); inCode = false; }
      else { out.push(`<pre><code class="lang-${esc(line.slice(3).trim())}">`); inCode = true; }
      index += 1;
      continue;
    }
    if (inCode) { out.push(esc(line)); index += 1; continue; }
    if (!line.trim()) { flush(); index += 1; continue; }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flush();
      const level = Math.min(heading[1].length + 1, 6);
      const id = slug(heading[2]) || `sec-${toc.length}`;
      out.push(`<h${level} id="${id}">${inline(heading[2])}</h${level}>`);
      if (level <= 3) toc.push({ id, text: heading[2].replace(/`/g, '') });
      index += 1;
      continue;
    }
    if (/^---+$/.test(line.trim())) { flush(); out.push('<hr>'); index += 1; continue; }
    if (line.startsWith('|') && lines[index + 1]?.startsWith('|')) {
      flush();
      const rows = [];
      while (index < lines.length && lines[index].startsWith('|')) {
        rows.push(lines[index].split('|').slice(1, -1).map((cell) => cell.trim()));
        index += 1;
      }
      const header = rows[0];
      const body = rows.slice(2);
      out.push('<div class="table-wrap"><table><thead><tr>' +
        header.map((cell) => `<th>${inline(cell)}</th>`).join('') + '</tr></thead><tbody>' +
        body.map((row) => '<tr>' + row.map((cell) => `<td>${inline(cell)}</td>`).join('') + '</tr>').join('') +
        '</tbody></table></div>');
      continue;
    }
    const bullet = line.match(/^\s*[-*]\s+(.*)$/);
    const numbered = line.match(/^\s*\d+\.\s+(.*)$/);
    if (bullet || numbered) {
      flush();
      const tag = bullet ? 'ul' : 'ol';
      const pattern = bullet ? /^\s*[-*]\s+(.*)$/ : /^\s*\d+\.\s+(.*)$/;
      const items = [];
      while (index < lines.length) {
        const match = lines[index].match(pattern);
        if (!match) break;
        items.push(`<li>${inline(match[1])}</li>`);
        index += 1;
      }
      out.push(`<${tag}>${items.join('')}</${tag}>`);
      continue;
    }
    if (line.startsWith('> ')) {
      flush();
      out.push(`<blockquote>${inline(line.slice(2))}</blockquote>`);
      index += 1;
      continue;
    }
    paragraph.push(line.trim());
    index += 1;
  }
  flush();
  return { html: out.join('\n'), toc };
}

function layout(title, body, toc, prefix, active) {
  const links = PAGES.map((page) =>
    `<a class="nav-link ${page.slug === active ? 'active' : ''}" href="${prefix}pages/${page.slug}.html">${page.icon} ${page.title}</a>`
  ).join('');
  const outline = toc.length
    ? `<div class="outline"><p class="side-title">ในหน้านี้</p>${toc.map((item) => `<a href="#${item.id}">${esc(item.text)}</a>`).join('')}</div>`
    : '';
  return `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Mochi Creator</title><link rel="stylesheet" href="${prefix}style.css"></head><body>
<header class="topbar"><a class="brand" href="${prefix}index.html">Mochi <span>Creator</span></a><nav><a href="https://tonnam.online">Player</a><a href="https://studio.tonnam.online">Studio</a><a href="https://api.tonnam.online">API</a></nav><input id="search" type="search" placeholder="ค้นหาคู่มือ..." autocomplete="off"></header>
<div class="shell"><aside class="sidebar"><p class="side-title">คู่มือ</p>${links}${outline}</aside><main class="content">${body}</main></div>
<footer>Mochi Creator · docs from <code>docs/*.md</code> · <a href="https://tonnam.online">tonnam.online</a></footer>
<script src="${prefix}search.js"></script></body></html>`;
}

function landing() {
  const cards = PAGES.map((page) =>
    `<a class="card" href="pages/${page.slug}.html"><span class="card-icon">${page.icon}</span><h3>${page.title}</h3><p>${(page.files[0].split('/').pop() || '').replace('.md', '').replace(/_/g, ' ')}</p></a>`
  ).join('');
  const body = `<section class="hero"><p class="eyebrow">CREATE · PUBLISH · PLAY</p><h1>สร้างเกมและตัวละครของคุณบน Mochi</h1><p>คู่มือสำหรับ Mochi Studio — ตั้งแต่เกมแรกไปจนถึงอวตารแบบเปลี่ยนชิ้นได้ อนิเมชัน และการอัพโหลดโมเดล</p><div class="hero-actions"><a class="btn primary" href="pages/start.html">เริ่มต้นเลย</a><a class="btn" href="https://studio.tonnam.online">เปิด Studio</a></div></section><section class="cards"><h2>คู่มือทั้งหมด</h2><div class="grid">${cards}</div></section><section class="note"><h2>แหล่งข้อมูลเดียวกับโค้ด</h2><p>หน้าเหล่านี้สร้างจากไฟล์ <code>docs/*.md</code> ใน repository โดยตรง เมื่อโค้ดเปลี่ยน คู่มือก็เปลี่ยนตาม — ไม่มีเนื้อหาสำรองที่ล้าสมัย</p></section>`;
  return layout('หน้าแรก', body, [], '', '');
}

fs.mkdirSync(path.join(OUT, 'content'), { recursive: true });
for (const file of fs.readdirSync(path.join(ROOT, 'docs'))) {
  if (file.endsWith('.md')) fs.copyFileSync(path.join(ROOT, 'docs', file), path.join(OUT, 'content', file));
}
fs.mkdirSync(path.join(OUT, 'pages'), { recursive: true });
for (const page of PAGES) {
  const source = page.files.map((file) => fs.readFileSync(path.join(ROOT, file), 'utf8')).join('\n\n');
  const { html, toc } = markdown(source);
  const body = `<h1>${page.icon} ${page.title}</h1><p class="lead">อัปเดตจาก ${page.files.map((file) => `<code>${esc(file)}</code>`).join(', ')}</p>${html}`;
  fs.writeFileSync(path.join(OUT, 'pages', `${page.slug}.html`), layout(page.title, body, toc, '../', page.slug));
}
fs.writeFileSync(path.join(OUT, 'index.html'), landing());
fs.copyFileSync(path.join(ROOT, 'creator-portal', 'src', 'style.css'), path.join(OUT, 'style.css'));
fs.copyFileSync(path.join(ROOT, 'creator-portal', 'src', 'search.js'), path.join(OUT, 'search.js'));
console.log(`Built ${PAGES.length + 1} pages in ${OUT}`);
