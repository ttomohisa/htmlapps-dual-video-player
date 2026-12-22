const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const names=['file-picker','file-export','progress-panel','action-toolbar','media-preview','range-slider','segmented-control','empty-state','fullscreen','before-after'];
for(const name of names)test(name+' snippet has valid scripts and no external runtime dependencies',()=>{
 const source=read('components/'+name+'.html');
 for(const m of source.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
 assert.doesNotMatch(source,/<(?:script|link|iframe)[^>]+(?:src|href)=["']https?:/i);
});
test('file export normalization prevents unsafe names and duplicate suffix',()=>{
 const source=read('components/file-export.html'),ctx=vm.createContext({window:{},TextEncoder});
 vm.runInContext(source.match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
 const normalize=ctx.window.AppFileExport.normalize;
 assert.equal(normalize('','txt','fallback'),'fallback.txt');
 assert.equal(normalize('CON.bad:report.txt'),'CON-file.bad-report.txt');
 assert.equal(normalize('test.TXT'),'test.txt');
 assert.equal(normalize(normalize('CON.bad:report.txt')),'CON-file.bad-report.txt');
 assert.equal(normalize('a/b\\c'),'a-b-c.txt');
 assert.equal(normalize('...'),'output.txt');
 assert.throws(()=>normalize('x','../bad'));
 assert.ok(new TextEncoder().encode(normalize('猫'.repeat(120))).length<=240);
});
test('Comparison PNG names have one extension and fit common file systems', () => {
  const src = read('src/index.template.html');
  const body = src.slice(src.indexOf('function pngName('), src.indexOf('function drawStill('));
  const name = vm.runInNewContext(body + '\npngName', { TextEncoder, defaultName: 'comparison' });
  for (const [input, expected] of [
    ['', 'comparison.png'], [' ... ', 'comparison.png'], ['.png', 'comparison.png'],
    ['練習日.PNG.png', '練習日.png'], ['A/B\\C:右?', 'A-B-C-右-.png'],
    ['NUL.png', 'NUL-file.png'], ['aux.txt.PNG', 'aux-file.txt.png'], ['a\nb', 'a-b.png']
  ]) {
    assert.equal(name(input), expected);
    assert.equal(name(expected), expected);
  }
  const longName = name('猫🐈'.repeat(100));
  assert.ok(Buffer.byteLength(longName) <= 240);
  assert.ok(longName.endsWith('.png'));
  assert.ok(!longName.includes('\ufffd'));
});

test('Comparison geometry contains portrait media and scales pan with the image', () => {
  const src = read('src/index.template.html');
  const body = src.slice(src.indexOf('function viewBox('), src.indexOf('function paintView('));
  const box = vm.runInNewContext(body + '\nviewBox', { clamp: (n, a, b) => Math.min(b, Math.max(a, n)) });
  const portrait = {aspect:9/16, view:{zoom:1.5, x:.1, y:-.125}};
  const first = box(portrait, 900, 800);
  assert.deepEqual([first.fitW,first.fitH,first.w,first.h,first.dx,first.dy], [450,800,675,1200,45,-100]);
  const second = box(portrait, 300, 400);
  assert.equal(second.dx, first.dx / 2);
  assert.equal(second.dy, first.dy / 2);
  const clamped = box(portrait, 900, 800, {zoom:.5, x:100, y:-100});
  assert.equal(450 + clamped.w / 2 - clamped.dx, 40);
  assert.equal(400 + clamped.h / 2 + clamped.dy, 40);
});

test('Dual Video Player uses the Browser Kitty icon grid and color', () => {
 const svg = read('assets/favicon.svg');
 assert.match(svg, /viewBox="0 0 64 64"/);
 assert.match(svg, /<rect width="64" height="64" rx="16" fill="#16624f"/i);
 const src = read('src/index.template.html');
 assert.match(src, /--accent:\s*#16624f;/i);
 assert.match(src, /\.brand-mark\s*\{[^}]*border-radius:\s*25%/);
});
test('Dual Video Player uses matching Japanese and English translations',()=>{
 const src=read('src/index.template.html');const start=src.indexOf('const translations = '),end=src.indexOf('const storageKeys = ',start);
 const c=vm.createContext({});vm.runInContext(src.slice(start,end)+';globalThis.translations=translations;',c);
 assert.deepEqual(Object.keys(c.translations.ja).sort(),Object.keys(c.translations.en).sort());
 for(const [key,ja] of Object.entries(c.translations.ja)) {
   const en=c.translations.en[key];
   assert.ok(ja.trim() && en.trim(), 'empty translation '+key);
   const fields=value=>(value.match(/{[a-z]+}/gi)||[]).sort();
   assert.deepEqual(fields(ja),fields(en), 'format fields '+key);
 }
 for(const m of src.matchAll(/(?:translate|txt)\('([^']+)'/g))assert.ok(Object.hasOwn(c.translations.en,m[1]),'missing '+m[1]);
 for(const m of src.matchAll(/data-i18n(?:-title|-aria-label)?="([^"]+)"/g))assert.ok(Object.hasOwn(c.translations.ja,m[1]),'missing '+m[1]);
});
