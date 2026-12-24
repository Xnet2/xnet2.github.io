// מעדכן בעמוד הפרויקטים את הגרסה והתאריך של כל אפליקציה, לפי הגרסה האחרונה בגיטהאב.
// רץ בכל פריסה. רשימת הריפואים נלקחת מ-store.html, כך שאין מה לעדכן כאן ידנית.
// שומר גם את פרטי הגרסאות בקובץ שהחנות קוראת, כדי שהיא לא תהיה תלויה במגבלת הבקשות של גיטהאב לגולשים.
// שימוש: node versions.js <store.html> <projects.html> <releases.json>
const fs = require('fs');
const [storeFile, projectsFile, releasesFile] = process.argv.slice(2);
const store = fs.readFileSync(storeFile, 'utf8');
let html = fs.readFileSync(projectsFile, 'utf8');
const apps = [...store.matchAll(/^ {6}id: '([^']+)',[\s\S]*?^ {6}repo: '([^']+)'/gm)].map(m => ({ id: m[1], repo: m[2] }));
const headers = { 'User-Agent': 'xnet-site', Accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;

const releases = {};

// הנתונים מהפריסה הקודמת, מהאתר החי. מהם נשמר סכום ההורדות של קובץ שהוחלף ברילס קבוע (למשל win10),
// כי בהחלפה גיטהאב מאפס את המונה שלו. אם האתר לא עונה עוצרים את הפריסה, כדי לא לאבד את הסכום.
const LIVE = 'https://xnet2.co.il/assets/releases.json';
async function loadPrev() {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(process.env.PREV_URL || `${LIVE}?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
      if (res.status === 404) return {};
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) {
      if (i === 2) throw new Error('הנתונים מהפריסה הקודמת לא נקראו: ' + e.message);
      await new Promise(r => setTimeout(r, 3000));
    }
  }
}
const isFixed = r => !/^v?\d/.test(r.tag_name);   // רילס קבוע: התג הוא שם ולא מספר גרסה
function keepCounts(list, prev) {
  for (const old of (prev || []).filter(isFixed)) {
    const now = list.find(r => r.tag_name === old.tag_name);
    if (!now) { list.push(old); continue; }
    for (const o of old.assets) {
      const a = now.assets.find(x => x.name === o.name);
      if (!a) now.assets.push(o);                    // באמצע החלפה: נשארים הנתונים הקודמים
      else a.prior = (o.prior || 0) + (o.id && o.id !== a.id ? o.download_count : 0);
    }
  }
  return list;
}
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
// הגרסה של רילס קבוע כתובה בקובץ version.txt שלו
async function fixedVersion(r) {
  const f = r.assets.find(a => a.name === 'version.txt');
  if (!f) return undefined;
  try {
    const t = (await (await fetch(f.browser_download_url)).text()).trim();
    return /^\d+(\.\d+)*$/.test(t) ? t : undefined;
  } catch (e) { return undefined; }
}

(async () => {
  const prev = releasesFile ? await loadPrev() : {};
  for (const { id, repo } of apps) {
    try {
      const all = await fetchReleases(repo);
      const list = all.filter(r => !r.draft && !r.prerelease).map(r => ({
        tag_name: r.tag_name, published_at: r.published_at, body: r.body,
        assets: r.assets.map(a => ({ id: a.id, name: a.name, size: a.size, download_count: a.download_count, browser_download_url: a.browser_download_url }))
      }));
      for (const r of list.filter(isFixed)) r.version = await fixedVersion(r);
      releases[repo] = keepCounts(list, prev[repo]);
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
      if (!releases[repo] && prev[repo]) releases[repo] = prev[repo];
      // כישלון באפליקציה אחת לא עוצר את הפריסה: נשארת הגרסה שכתובה בדף
      console.log(`::warning::הגרסה של ${id} לא עודכנה: ${e.message}`);
    }
  }
  fs.writeFileSync(projectsFile, html);
  if (releasesFile) fs.writeFileSync(releasesFile, JSON.stringify(releases));
})();
