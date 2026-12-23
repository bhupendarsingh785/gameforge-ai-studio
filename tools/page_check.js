#!/usr/bin/env node
/** page_check.js — system-check.html ke saare module asli browser me pass hote hain? */
const puppeteer = require('puppeteer-core');
const path = require('path'), fs = require('fs');
const CHROME = ['/usr/local/bin/chromium','/usr/local/bin/google-chrome',
                '/usr/bin/chromium','/usr/bin/google-chrome'].find(p=>fs.existsSync(p));
(async () => {
  if (!CHROME) { console.log('NO_CHROME'); process.exit(2); }
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox','--disable-gpu','--allow-file-access-from-files','--mute-audio'] });
  const p = await b.newPage();
  await p.setViewport({width:1400,height:1000});
  const errs = []; p.on('pageerror', e=>errs.push(e.message));
  await p.goto('file://'+path.resolve('system-check.html'), {waitUntil:'load'});
  await new Promise(r=>setTimeout(r,3500));
  const res = await p.evaluate(()=>{
    const cards = [...document.querySelectorAll('#grid .card')].map(c=>({
      name: c.querySelector('h3').firstChild.textContent.trim(),
      st: c.querySelector('h3 .st') ? c.querySelector('h3 .st').textContent : ''
    }));
    return { cards, ok: document.getElementById('p-ok').textContent,
             bad: document.getElementById('p-bad').textContent };
  });
  const bad = res.cards.filter(c=>c.st.startsWith('FAIL')||c.st==='ERROR');
  res.cards.forEach(c=>console.log(`  ${c.st.startsWith('PASS')?'✅':'❌'} ${c.name.padEnd(22)} ${c.st}`));
  console.log('---');
  console.log(`${res.cards.length - bad.length}/${res.cards.length} module pass`);
  if (errs.length) console.log('errors: ' + errs.slice(0,2).join(' | '));
  await b.close();
  process.exit(bad.length ? 1 : 0);
})().catch(e=>{console.log('ERR '+e.message);process.exit(1);});
