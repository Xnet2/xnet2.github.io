// מושך את מספרי ההורדות מהעמוד שלי בעוגן פליי, ושומר אותם בקובץ שהחנות קוראת.
// רץ בכל פריסה. אם העמוד לא זמין או השתנה, המספרים הקודמים נשארים.
// שימוש: node ogen-downloads.js <קובץ יעד>
const fs = require('fs');
const PAGE = 'https://ogenplay.com/users/37004449-5f19-4a01-8f1a-efa5b91712b5';
const out = process.argv[2];

(async () => {
  try {
    const res = await fetch(PAGE, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const html = (await res.text()).replace(/<!-- -->/g, '');
    const found = {};
    // כל אפליקציה היא קישור ל-/apps/<מזהה>, ובתוכו "<מספר> הורדות"
    for (const m of html.matchAll(/<a\b[^>]*href="\/apps\/([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
      const n = m[2].match(/([\d,]+)\s*הורדות/);
      if (n) found[decodeURIComponent(m[1])] = Number(n[1].replace(/,/g, ''));
    }
    if (!Object.keys(found).length) throw new Error('לא נמצאו מספרי הורדות בעמוד');
    let old = {};
    try { old = JSON.parse(fs.readFileSync(out, 'utf8')); } catch (e) {}
    fs.writeFileSync(out, JSON.stringify({ ...old, ...found }, null, 2) + '\n');
    console.log(found);
  } catch (e) {
    console.log('::warning::עוגן פליי: ' + e.message);
  }
})();
