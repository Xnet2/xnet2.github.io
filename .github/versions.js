// מעדכן בעמוד הפרויקטים את הגרסה והתאריך של כל אפליקציה, לפי הגרסה האחרונה בגיטהאב.
// רץ בכל פריסה. רשימת הריפואים נלקחת מ-store.html, כך שאין מה לעדכן כאן ידנית.
// שומר גם את פרטי הגרסאות בקובץ שהחנות קוראת, כדי שהיא לא תהיה תלויה במגבלת הבקשות של גיטהאב לגולשים.
// שימוש: node versions.js <store.html> <projects.html> <releases.json>
const fs = require('fs');
const [storeFile, projectsFile, releasesFile] = process.argv.slice(2);
const store = fs.readFileSync(storeFile, 'utf8');
let html = fs.readFileSync(projectsFile, 'utf8');
const apps = [...store.matchAll(/^ {6}id: '([^']+)',[\s\S]*?^ {6}repo: '([^']+)'/gm)].map(m => ({ id: m[1], repo: m[2] }));
// ריפו נפרד לקובץ נוסף של אותה תוכנה (alt), למשל הגרסה ל-Windows 10
for (const m of store.matchAll(/^ {8}repo: '([^']+)'/gm)) apps.push({ id: 'alt', repo: m[1] });
const headers = { 'User-Agent': 'xnet-site', Accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;

const releases = {};

async function fetchReleases(repo) {
  const all = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`, { headers });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const part = await res.json();
    all.push(...part);
    if (part.length < 100) return all;
  }
}

(async () => {
  for (const { id, repo } of apps) {
    try {
      const all = await fetchReleases(repo);
      releases[repo] = all.filter(r => !r.draft && !r.prerelease).map(r => ({
        tag_name: r.tag_name, published_at: r.published_at, body: r.body,
        assets: r.assets.map(a => ({ name: a.name, size: a.size, download_count: a.download_count, browser_download_url: a.browser_download_url }))
      }));
      const last = all
        .filter(r => !r.draft && !r.prerelease && r.assets.some(a => /\.apk$/i.test(a.name)))
        .sort((a, b) => new Date(b.published_at) - new Date(a.published_at))[0];
      if (!last) continue;
      const v = last.tag_name.replace(/^v/, '').replace(/[^\w.-]/g, '');
      const date = new Date(last.published_at).toLocaleDateString('he-IL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jerusalem' });
      const card = new RegExp(`(data-href="store\\.html#app/${id}">(?:(?!</article>)[\\s\\S])*?<div class="s-mono">)v[^<]*<small>[^<]*</small>`);
      if (!card.test(html)) continue;
      html = html.replace(card, (m, start) => `${start}v${v}<small>${date}</small>`);
      console.log(id, v, date);
    } catch (e) {
      // כישלון באפליקציה אחת לא עוצר את הפריסה: נשארת הגרסה שכתובה בדף
      console.log(`::warning::הגרסה של ${id} לא עודכנה: ${e.message}`);
    }
  }
  fs.writeFileSync(projectsFile, html);
  if (releasesFile) fs.writeFileSync(releasesFile, JSON.stringify(releases));
})();
