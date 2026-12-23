#!/usr/bin/env node
/** deep_check.js — system-test.html chalao, 79 assertions. */
const puppeteer=require('puppeteer-core'), path=require('path'), fs=require('fs');
const CHROME=['/usr/local/bin/chromium','/usr/local/bin/google-chrome',
              '/usr/bin/chromium','/usr/bin/google-chrome'].find(p=>fs.existsSync(p));
(async()=>{
  if(!CHROME){console.log('NO_CHROME');process.exit(2);}
  const b=await puppeteer.launch({executablePath:CHROME,headless:'new',
    args:['--no-sandbox','--disable-gpu','--allow-file-access-from-files','--mute-audio']});
  const p=await b.newPage(); await p.setViewport({width:1400,height:1200});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto('file://'+path.resolve('system-test.html'),{waitUntil:'load'});
  await new Promise(r=>setTimeout(r,2500));
  const r=await p.evaluate(()=>window.__result);
  if(!r){console.log('❌ page fail');await b.close();process.exit(1);}
  r.suites.forEach(s=>console.log(`  ${s.p===s.n?'✅':'❌'} ${s.name.padEnd(22)} ${s.p}/${s.n}`));
  console.log('---');
  console.log(`${r.passed}/${r.total} pass, ${r.failed} fail`);
  if(errs.length) console.log('errors:',errs.slice(0,2));
  await b.close(); process.exit(r.failed?1:0);
})().catch(e=>{console.log('ERR',e.message);process.exit(1);});
