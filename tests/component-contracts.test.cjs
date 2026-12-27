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
// Drive the actual synchronization controller with independent clocks. The
// browser tests also exercise it against two native, decoded video elements.
function syncFixture(audio = 'A', speed = 1) {
  const src = read('src/index.template.html');
  const body = src.slice(src.indexOf('function restoreRate('), src.indexOf('function monitor('));
  const state = { audio, speed, anchors:[12.4, 3.2], time:-2 };
  const slots = state.anchors.map((anchor, index) => ({
    index, id:'AB'[index], lastFrame:{at:0},
    video:{ playbackRate:speed, currentTime:anchor + state.time, readyState:4, seeking:false }
  }));
  const master = () => state.audio === 'B' ? 1 : 0;
  const localTime = s => s.video.currentTime - state.anchors[s.index];
  const holds = [], moves = [], pauses = [];
  slots.forEach(s => { s.video.pause = () => pauses.push(s.id); });
  const job = { progress:slots.map(s => ({time:s.video.currentTime, at:0})) };
  const { syncPair, resetSync } = vm.runInNewContext(body + '\n({ syncPair, resetSync })', {
    state, slots, master, localTime, bound: t => t,
    holdPair: s => holds.push(s.id),
    move: (s, t) => moves.push([s.id, t]),
    notify: key => { state.notice = key ? {key} : null; }
  });
  function tick(now, gap = 0, frozen = null) {
    state.time = -2 + now * speed / 1000;
    for (const s of slots) {
      if (s.index !== frozen) {
        s.video.currentTime = state.anchors[s.index] + state.time - (s.index === master() ? 0 : gap);
      }
    }
    syncPair(job, now);
  }
  return { state, job, slots, tick, reset:() => resetSync(job), moves, holds, pauses };
}

test('Small sustained drift trims only the silent clock and restores the selected rate', () => {
  for (const [audio, speed, gap, follower] of [['A', 1, .09, 1], ['B', 2, -.12, 0], ['mute', .5, -.07, 1]]) {
    const { slots, tick, moves, reset, state } = syncFixture(audio, speed);
    const v = slots[follower].video;
    tick(0, gap);
    tick(100, gap);
    assert.equal(v.playbackRate, speed);
    tick(200, gap);
    const trim = speed * (1 + Math.sign(gap) * .08);
    assert.equal(v.playbackRate, trim);
    assert.equal(slots[1-follower].video.playbackRate, speed);
    assert.equal(state.speed, speed);
    tick(400, gap / 2);
    assert.equal(v.playbackRate, trim);
    tick(600, gap / 10);
    assert.equal(v.playbackRate, speed);
    tick(800, gap);
    tick(1000, gap);
    assert.equal(v.playbackRate, trim);
    reset();
    assert.equal(v.playbackRate, speed);
    assert.deepEqual(moves, []);
  }
});

test('A slow decoder can catch up without chasing its own seek delay', () => {
  const { tick, slots, moves, holds } = syncFixture();
  tick(0, .24);
  for (let ms = 50; ms <= 1900; ms += 50) {
    const gap = Math.max(0, .24 - .16 * Math.max(ms - 150, 0) / 1000);
    tick(ms, gap);
    if (ms === 200) assert.equal(slots[1].video.playbackRate, 1.16);
  }
  assert.deepEqual(moves, []);
  assert.deepEqual(holds, []);
  assert.equal(slots[1].video.playbackRate, 1);
});

test('A decoder that stalls briefly on rate changes settles after one adjustment', () => {
  for (const [audio, follower, initial] of [['A', 1, .18], ['B', 0, .18], ['mute', 1, -.18]]) {
    const { slots, tick, moves, holds, pauses } = syncFixture(audio);
    const rates = [];
    let rate = 1, wait = 0, gap = initial;
    Object.defineProperty(slots[follower].video, 'playbackRate', {
      get() { return rate; },
      set(value) {
        rates.push(value);
        rate = value;
        // The follower loses 75ms both when correcting and when restoring 1x.
        wait = 75;
      }
    });
    for (let ms = 0; ms <= 6000; ms += 25) {
      if (ms) {
        gap += .025 * (wait > 0 ? 1 : 1 - rate);
        wait = Math.max(0, wait - 25);
      }
      tick(ms, gap);
    }
    assert.deepEqual(rates, [1 + Math.sign(initial) * .16, 1]);
    assert.ok(Math.abs(gap) < .060);
    assert.deepEqual(moves, []);
    assert.deepEqual(holds, []);
    assert.deepEqual(pauses, []);
  }
});

test('A small delay after a seek gets a new rate adjustment before another seek', () => {
  const { slots, tick, moves, state } = syncFixture();
  // A seek can finish between two animation callbacks. Its former delay
  // should not immediately force another seek for the remaining small gap.
  for (let ms = 0; ms <= 3200; ms += 50) tick(ms, .55);
  assert.equal(moves.length, 4);
  assert.equal(state.notice.key, 'syncing');
  tick(3250, .11);
  assert.equal(slots[1].video.playbackRate, 1, 'observe the new gap before correcting');
  tick(3450, .095);
  assert.equal(slots[1].video.playbackRate, 1.08);
  tick(4450, .015);
  assert.equal(slots[1].video.playbackRate, 1);
  assert.equal(moves.length, 4);
  assert.equal(state.notice, null);
});

test('A supported but ineffective rate correction still falls back to a single seek', () => {
  const { slots, tick, moves } = syncFixture();
  let ms = 0;
  while (!moves.length && ms < 3300) {
    tick(ms, .12);
    ms += 50;
  }
  tick(ms, .12);
  assert.equal(slots[1].video.playbackRate, 1);
  assert.equal(moves.length, 1);
  assert.equal(moves[0][0], 'B');
  tick(ms + 100, .005);
  assert.equal(moves.length, 1);
});

test('When correction stalls the decoder, only the leading video waits for it', () => {
  for (const [leader, follower] of [['A',1], ['B',0]]) {
    const { tick, slots, job, state, moves, pauses, holds } = syncFixture(leader);
    tick(0, .18);
    tick(200, .18);
    assert.equal(slots[follower].video.playbackRate, 1.16);
    tick(350, 0, follower);
    assert.deepEqual(pauses, []);
    tick(400, 0, follower);
    assert.equal(job.phase, 'catchingUp');
    assert.equal(job.follower, slots[follower]);
    assert.equal(state.notice.key, 'waiting');
    assert.deepEqual(pauses, [leader]);
    assert.equal(slots[follower].video.playbackRate, 1);
    assert.deepEqual(moves, []);
    assert.deepEqual(holds, []);
  }
});

test('A seek preserves alignment and cannot stack up while decoding or repeat on every frame', () => {
  const { tick, slots, state, moves, holds } = syncFixture('B');
  slots[0].video.seeking = true;
  for (let ms = 0; ms < 300; ms += 50) tick(ms, .55);
  assert.deepEqual(moves, []);
  slots[0].video.seeking = false;
  for (let ms = 300; ms <= 500; ms += 50) tick(ms, .55);
  assert.deepEqual(moves, [['A', state.anchors[0] - 2 + .45]]);
  for (let ms = 550; ms <= 4500; ms += 50) tick(ms, .55);
  assert.equal(moves.length, 5);
  assert.ok(moves.every(([id]) => id === 'A'));
  assert.deepEqual(holds, []);
  tick(4600);
  assert.equal(state.notice, null);
});

test('A slow correction seek parks only the leader after 180ms without progress', () => {
  for (const [audio, follower] of [['A', 1], ['B', 0]]) {
    const { tick, slots, job, moves, holds, pauses } = syncFixture(audio);
    tick(0, .55);
    tick(200, .55);
    assert.equal(moves.length, 1);
    const peer = slots[follower];
    peer.video.seeking = true;
    peer.video.currentTime = moves[0][1];
    tick(210, 0, follower);
    tick(390, 0, follower);
    assert.deepEqual(pauses, [], 'normal seek latency does not stop playback');
    tick(391, 0, follower);
    assert.equal(job.phase, 'catchingUp');
    assert.equal(job.follower, peer);
    assert.deepEqual(pauses, [audio]);
    assert.deepEqual(holds, []);
    assert.equal(moves.length, 1, 'no additional seek during decoding');
  }
});

test('Fallback corrects drift when a browser rejects intermediate speeds', () => {
  const { tick, slots, moves } = syncFixture();
  let attempts = 0;
  Object.defineProperty(slots[1].video, 'playbackRate', {
    get: () => 1, set() { attempts++; throw new Error('unsupported'); }
  });
  for (let ms = 0; ms < 1000; ms += 50) tick(ms, -.09);
  assert.equal(attempts, 1);
  assert.equal(moves.length, 1);
  assert.equal(moves[0][0], 'B');
});

test('Sparse frame callbacks do not stall advancing clocks, a frozen decoder does', () => {
  const { tick, slots, job, holds, moves } = syncFixture();
  job.wait = { time:-2, since:0 };
  for (let ms = 0; ms <= 4000; ms += 50) {
    slots[0].lastFrame.at = ms; // B's frame callbacks have stopped.
    tick(ms);
  }
  assert.equal(job.wait, null);
  assert.deepEqual(holds, []);
  assert.deepEqual(moves, []);
  // Offset exactly cancels B's clock advancement.
  for (let ms = 4250; ms <= 5750; ms += 250) tick(ms, (ms - 4000) / 1000);
  assert.deepEqual(holds, ['B']);
  assert.deepEqual(moves, []);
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
