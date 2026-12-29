'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { align, eventually, expectTimes, load } = require('./player-helpers.cjs');

const slot = (page, id) => page.locator('[data-slot=' + id + ']');
const transform = (page, id) => slot(page, id).locator('video').evaluate(v => v.style.transform);
const isPressed = (page, selector) => page.locator(selector).getAttribute('aria-pressed');
const sources = page => page.locator('video').evaluateAll(vs => vs.map(v => v.src));

async function menu(page, id, action) {
  const item = slot(page, id);
  await item.locator('[data-popover-trigger]').click();
  if (action) await item.locator('[data-' + action + ']').first().click();
}
async function layout(page, name) {
  await page.check('[name=layout][value=' + name + ']');
  await eventually(async () => await page.getAttribute('#pair','data-placement') === name, name + ' layout');
}

// Hold one candidate before its first frame without slowing down the live videos.
async function checkPendingChange(page, input, media, original) {
  for (const action of ['button', 'escape', 'reselect']) {
    await page.evaluate(() => {
      const create = document.createElement;
      document.createElement = function (tag, ...args) {
        const el = create.call(this, tag, ...args);
        if (tag === 'video') {
          delete document.createElement;
          window.pendingVideo = el;
          Object.defineProperty(el, 'src', { writable: true, value: '' });
          Object.defineProperty(el, 'networkState', { value: HTMLMediaElement.NETWORK_LOADING });
          el.resets = 0;
          el.load = () => { el.resets++; };
        }
        return el;
      };
    });
    await input.setInputFiles(media.tall);
    await page.locator('#cancelReplacement').waitFor();
    assert.ok(await page.isDisabled('#play'));
    assert.deepEqual(await sources(page), original);
    if (action === 'button') await page.click('#cancelReplacement');
    if (action === 'escape') await page.keyboard.press('Escape');
    if (action === 'reselect') {
      await input.setInputFiles({ name:'empty.mp4', mimeType:'video/mp4', buffer:Buffer.alloc(0) });
    } else {
      assert.ok(await page.isVisible('[data-slot=A] [data-popover-trigger]:focus'));
    }
    assert.ok(await page.isEnabled('#play'));
    assert.ok(await page.evaluate(() => {
      const video = window.pendingVideo;
      delete window.pendingVideo;
      const safe = video.resets === 0 && video.src.startsWith('blob:') && !window.released.includes(video.src);
      video.dispatchEvent(new Event('error'));
      return safe && window.released.filter(url => url === video.src).length === 1;
    }), 'release the URL once the starting decoder has settled');
    assert.equal(await page.isVisible('#notice.error'), action === 'reselect');
    assert.deepEqual(await sources(page), original);
    await expectTimes(page, 2.5, 1.5);
  }
}

// Keep the actual decoded frames and edits available until the whole selection works.
async function checkReplacements(page, media) {
  await load(page, [media.a, media.b]);
  await layout(page, 'row');
  await align(page, 2, 1);
  await menu(page, 'A', 'mirror');
  await page.click('#loopOptions');
  await page.click('#loopIn');
  await page.fill('#seek', '1');
  await page.click('#loopOut');
  await page.fill('#seek', '0.5');
  await expectTimes(page, 2.5, 1.5);
  const original = await sources(page);
  const broken = {name:'broken.mp4', mimeType:'video/mp4', buffer:Buffer.from('broken')};
  const other = media.named('tall', 'other');
  const replace = slot(page, 'A').locator('[data-media]');
  await checkPendingChange(page, replace, media, original);
  for (const [side, input, files] of [
    ['A', replace, broken],
    ['B', page.locator('#videoInput'), [other, broken]],
    ['A', page.locator('#fileInput'), [broken, other]]
  ]) {
    const released = await page.evaluate(() => window.released.length);
    await input.setInputFiles(files);
    await eventually(async () => !await page.isVisible('#pair[aria-busy=true]') &&
      (await page.isVisible('#notice.error') || await page.isVisible('.slot[data-state=error]')),
      'rejected replacement of ' + side);
    assert.deepEqual(await sources(page), original, 'no partial replacement');
    // Stop at the first error so a failing A never interrupts a starting B.
    const opened = Array.isArray(files) && side === 'B' ? 2 : 1;
    assert.equal(await page.evaluate(() => window.released.length), released + opened);
    assert.ok((await page.textContent('#noticeText')).includes(side), 'failed change identifies ' + side);
    assert.ok(await page.isEnabled('#play'));
    assert.ok(await page.isChecked('#loopEnabled'));
    assert.ok(await page.isVisible('#syncPin'));
    assert.equal(await isPressed(page, '[data-slot=A] [data-mirror]'), 'true');
    await expectTimes(page, 2.5, 1.5);
    assert.ok(await page.evaluate(urls => !urls.some(u => window.released.includes(u)), original));
  }
  await menu(page, 'B', 'pin');
  await replace.setInputFiles(broken);
  await eventually(async () => await page.isVisible('#notice.error'), 'failed change with a pin');
  assert.equal(await isPressed(page, '[data-slot=B] [data-pin]'), 'true');
  await expectTimes(page, 2.5, 1.5);
  await replace.setInputFiles(media.tall);
  await expectTimes(page, 0, 1);
  assert.notEqual((await sources(page))[0], original[0]);
  assert.equal((await sources(page))[1], original[1]);
  assert.ok(!await page.isVisible('#notice'));
  assert.ok(!await page.isVisible('#loopBand'));
  assert.equal(await isPressed(page, '[data-slot=A] [data-mirror]'), 'false');
  await menu(page, 'B', 'pin');
}

async function checkPins(page, media) {
  await load(page, [media.a, media.b]);
  await layout(page, 'row');
  await align(page, 12.4, 3.2);
  await page.fill('#seek', '1');
  await expectTimes(page, 13.4, 4.2);
  await menu(page, 'A', 'pin');
  await menu(page, 'A', 'mirror');
  await menu(page, 'B', 'mirror');
  await menu(page, 'A');
  assert.equal(await isPressed(page,'[data-slot=A] [data-pin]'), 'true');
  assert.equal(await slot(page,'A').locator('[data-pin] small').textContent(), '00:12.40');
  for (const control of ['[data-pick]', '[data-remove]', '[data-replace-both]']) {
    assert.ok(!await slot(page,'A').locator('[data-popover-panel] ' + control).isVisible());
  }
  await page.keyboard.press('Escape');
  const before = await sources(page);
  await page.setInputFiles('#videoInput', [media.b, media.a]);
  await slot(page, 'A').locator('[data-media]').setInputFiles(media.b);
  // Drop a different file directly on the protected video. A drop away
  // from the pinned slot goes to its partner instead.
  await slot(page,'A').evaluate(el => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['bad'], 'drop.mp4', {type: 'video/mp4'}));
    el.dispatchEvent(new DragEvent('drop', {bubbles:true, cancelable:true, dataTransfer}));
  });
  assert.deepEqual(await sources(page), before);
  assert.match(await page.textContent('#noticeText'), /A/);
  await page.click('#swap');
  await load(page, [media.b]);
  await expectTimes(page, 12.4, 0);
  const after = await sources(page);
  assert.equal(after[0], before[0]);
  assert.notEqual(after[1], before[1]);
  assert.match(await transform(page,'A'), /scale\(-1, 1\)/);
  assert.equal(await transform(page,'B'), '');
  assert.ok(!await page.isVisible('#notice'));

  await align(page, 2, 1);
  await page.click('#appToastAction');
  await expectTimes(page, 12.4, 0);
  await page.fill('#seek','1');
  await expectTimes(page, 13.4, 1);
  await menu(page, 'B', 'remove');
  assert.ok(await slot(page,'A').locator('video').evaluate(v=>v.paused && Math.abs(v.currentTime-12.4)<.012));
  assert.equal(await page.locator('video').count(), 1);
  await page.setInputFiles('#videoInput', {name:'broken.mp4', mimeType:'video/mp4', buffer:Buffer.from('broken')});
  await page.waitForSelector('[data-slot=B][data-state=error]');
  assert.equal((await sources(page))[0], before[0]);
  assert.ok(await slot(page,'A').locator('video').evaluate(v=>v.paused && Math.abs(v.currentTime-12.4)<.012));
  await load(page, [media.b]);
  await expectTimes(page, 12.4, 0);
  await align(page, 3.1, 1.2);
  await menu(page, 'B', 'pin');
  assert.equal(await isPressed(page,'[data-slot=A] [data-pin]'), 'false', 'only one source can be pinned');
  await load(page, [media.a]);
  await expectTimes(page, 0, 1.2);
  await menu(page, 'B', 'pin');
  await load(page, [media.a, media.b]);
  await expectTimes(page, 0, 0);
  await page.fill('#seek', '1.5');
  await menu(page,'A','pin');
  await load(page, [media.b]);
  await expectTimes(page, 1.5, 0);
  await menu(page,'A','pin');
}

async function checkOverlay(page) {
  await layout(page, 'overlay');
  assert.equal(await page.inputValue('#blend'), '50');
  await page.fill('#blend', '25');
  await page.focus('#blend');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.inputValue('#blend'), '26');
  await expectTimes(page, 1.5, 0);
  await page.click('#alternate');
  assert.equal(await page.inputValue('#blend'), '0');
  await eventually(async () => await page.inputValue('#blend') === '100', 'alternate to B');
  await page.click('#alternate');
  assert.equal(await page.inputValue('#blend'), '26');
  for (const value of ['0', '100']) {
    await page.click('[data-mix="' + value + '"]');
    assert.equal(await page.inputValue('#blend'), value);
    await page.click('[data-mix="' + value + '"]');
    assert.equal(await page.inputValue('#blend'), '26', 'showing one clip is reversible');
  }
  await page.fill('#blend','25');
  assert.equal(await slot(page,'B').locator('.media-stage').evaluate(e => getComputedStyle(e).opacity), '0.25');

  await page.click('#adjust');
  await eventually(async () => await page.getAttribute('#pair','data-placement') !== 'overlay', 'separate alignment views');
  assert.ok(await page.isDisabled('[value=overlay]'));
  await page.click('#cancel');
  await layout(page, 'overlay');
  assert.equal(await page.inputValue('#blend'), '25');
  await page.click('#frameOverlay');
  assert.equal(await isPressed(page, '[data-target="1"]'), 'true');
  await page.click('#zoomIn');
  await page.keyboard.press('Shift+ArrowRight');
  const shifted = await slot(page, 'B').locator('video').evaluate(v => {
    const m = new DOMMatrix(getComputedStyle(v).transform);
    return [m.a, m.d, m.e, m.f].map(n => +n.toFixed(2));
  });
  assert.deepEqual(shifted, [1.1, 1.1, 10, 0]);
  await page.click('[data-target="0"]');
  await page.click('#zoomOut');
  await page.keyboard.press('Escape');
  await eventually(async () => !await transform(page,'A') && !await transform(page,'B'), 'Escape restores both frames');
  const r = await slot(page,'B').locator('.media-stage').boundingBox();
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 38, y - 17, {steps:5});
  await page.mouse.up();
  assert.ok(await page.isVisible('#frameTools'));
  assert.notEqual(await transform(page,'B'), '');
  assert.ok(await page.locator('video').evaluateAll(vs => vs.every(v => v.paused)), 'a drag must not start playback');
  await page.click('#resetView');
  await page.click('#finishFrame');
  assert.equal(await transform(page,'B'), '');
  await expectTimes(page, 1.5, 0);
}

async function capture(page, id = 'B') {
  await menu(page, id, 'save-image');
  await page.waitForSelector('#downloadImage:enabled');
  assert.ok(await page.locator('video').evaluateAll(vs => vs.every(v => v.paused)));
  return await page.locator('#previewImage').evaluate(c => [c.width, c.height]);
}

// Measure the moving white mark and background directly from decoded frames.
// This survives small differences between the MP4 and WebM fixture encodings.
async function pixels(page, from, to) {
  return await page.locator('#previewImage').evaluate((c, [from,to]) => {
    function measure(canvas, start = 0, end = 1) {
      const x = Math.round(canvas.width * start), w = Math.round(canvas.width * (end - start));
      const h = canvas.height, ctx = canvas.getContext('2d');
      const data = ctx.getImageData(x, 0, w, h).data;
      let count = 0, sum = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (Math.min(data[i], data[i+1], data[i+2]) < 190) continue;
        count++;
        sum += (i / 4) % w + .5;
      }
      const color = [...ctx.getImageData(x + Math.floor(w/2), Math.floor(h/4), 1, 1).data].slice(0,3);
      return {center: sum / count / w, color};
    }
    const raw = [...document.querySelectorAll('video')].map(v => {
      const src = document.createElement('canvas');
      src.width = v.videoWidth;
      src.height = v.videoHeight;
      src.getContext('2d').drawImage(v, 0, 0);
      return measure(src);
    });
    return {raw, output:measure(c, from, to)};
  }, [from, to]);
}

async function checkExport(page) {
  await menu(page,'B','mirror');
  await layout(page,'row');
  let [width,height] = await capture(page,'A');
  assert.ok(Math.abs(width / height - 32/9) < .06);
  const left = await pixels(page,0,.5);
  const right = await pixels(page,.5,1);
  assert.ok(Math.abs(left.output.center - left.raw[0].center) < .02, 'ordinary A on the left');
  assert.ok(Math.abs(right.output.center + right.raw[1].center - 1) < .02, 'mirrored B on the right');
  await page.fill('#imageName', 'pair:result.PNG');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#imageDialog', {state:'hidden'});
  await page.click('#swap');
  await capture(page);
  const flipped = await pixels(page,0,.5);
  assert.ok(Math.abs(right.output.center - flipped.output.center) < .02, 'export uses the swapped order');
  await page.click('#cancelImage');
  await layout(page,'column');
  [width,height] = await capture(page);
  assert.ok(Math.abs(width / height - 8/9) < .025);
  await page.click('#cancelImage');
  await layout(page,'overlay');
  await page.fill('#blend','25');
  [width,height] = await capture(page);
  assert.ok(Math.abs(width / height - 16/9) < .03);
  const mix = await pixels(page,0,1);
  for (let i = 0; i < 3; ++i) {
    const expected = mix.raw[0].color[i] * .75 + mix.raw[1].color[i] * .25;
    assert.ok(Math.abs(mix.output.color[i] - expected) <= 4, 'export matches the blend after a swap');
  }
  assert.equal(await page.inputValue('#imageName'), 'pair:result.PNG');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#downloadImage')]);
  assert.ok(await page.isVisible('#downloadStatus'), 'visible feedback when the PNG download starts');
  assert.match(await page.textContent('#downloadStatus'), /ダウンロードを開始しました|download started/);
  assert.equal(download.suggestedFilename(), 'pair-result.png');
  const png = fs.readFileSync(await download.path());
  assert.equal(png.subarray(0,8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)], [width,height]);
  assert.ok(!await page.isVisible('#imageDialog'));

  // Decode the actual download too. Both fixtures have the same background,
  // so compare pixels where the moving marks are in different positions.
  const discrepancy = await page.evaluate(async data => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + data;
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight;
    function read(src, mirrored = false) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (mirrored) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      ctx.drawImage(src, 0, 0, w, h);
      return ctx.getImageData(0, 0, w, h).data;
    }
    const [a,b] = document.querySelectorAll('video');
    const out = read(img), first = read(a), second = read(b, true);
    let sum = 0, count = 0;
    for (let i = 0; i < out.length; i += 4) {
      if (Math.abs(first[i] - second[i]) < 100) continue;
      sum += Math.abs(out[i] - first[i] * .75 - second[i] * .25);
      count++;
    }
    return count > 40 ? sum / count : null;
  }, png.toString('base64'));
  assert.ok(discrepancy !== null && discrepancy < 12, 'decoded PNG matches 75% A and 25% mirrored B: ' + discrepancy);

  await page.fill('#blend','100');
  await page.click('#frameOverlay');
  await page.click('#zoomIn');
  for (let n = 0; n < 8; n++) await page.keyboard.press('Shift+ArrowLeft');
  const frame = await slot(page,'B').locator('.media-stage').boundingBox();
  await page.click('#finishFrame');
  await capture(page);
  const adjusted = await pixels(page,0,1);
  const expected = .5 + (.5 - adjusted.raw[1].center) * 1.1 - 80 / frame.width;
  assert.ok(Math.abs(adjusted.output.center - expected) < .02, 'mirror, zoom and pan reach the PNG together');
  await page.click('#cancelImage');

  // A late encoder callback must never enable saving a stale preview.
  await page.locator('#previewImage').evaluate(c => {
    c.toBlob = cb => { window.finishOldCapture = cb; };
  });
  await menu(page,'B','save-image');
  await eventually(() => page.evaluate(() => !!window.finishOldCapture), 'capture in progress');
  await page.click('#cancelImage');
  await page.locator('#previewImage').evaluate(c => { c.toBlob = cb => cb(null); });
  await menu(page,'A','save-image');
  await page.waitForSelector('#imageStatus.error');
  await page.evaluate(() => {
    window.finishOldCapture(new Blob(['stale'], {type:'image/png'}));
    delete window.finishOldCapture;
    delete document.querySelector('#previewImage').toBlob;
  });
  assert.ok(await page.isDisabled('#downloadImage'));
  assert.ok(!await page.isVisible('#previewImage'));
  await page.click('#cancelImage');
  await capture(page);
  await page.click('#closeImage');
}

async function checkNewSource(page, media) {
  // A picker can resolve while an earlier preview is still being encoded.
  await page.locator('#previewImage').evaluate(c => {
    c.toBlob = cb => { window.lateCapture = cb; };
  });
  await menu(page,'A','save-image');
  await eventually(() => page.evaluate(() => !!window.lateCapture), 'pending image');
  await load(page, [media.tall, media.tall]);
  await page.evaluate(() => {
    window.lateCapture(new Blob(['old'], {type:'image/png'}));
    delete window.lateCapture;
    delete document.querySelector('#previewImage').toBlob;
  });
  assert.ok(!await page.isVisible('#imageDialog'));
  assert.ok(await page.isDisabled('#downloadImage'));
  assert.equal(await page.inputValue('#imageName'), 'comparison');
  assert.equal(await page.inputValue('#blend'), '50');
  assert.equal(await transform(page,'B'), '');
  const dims = await capture(page);
  assert.deepEqual(dims, [90,160], 'portrait export uses intrinsic dimensions');
  await page.click('#closeImage');

  await load(page, [media.tall, media.b]);
  const [w,h] = await capture(page);
  assert.ok(Math.abs(w - h) <= 1, 'opposite aspect ratios share a square overlay');
  await page.click('#closeImage');
}

async function checkComparison(page, media) {
  await checkReplacements(page, media);
  await checkPins(page, media);
  await checkOverlay(page);
  await checkExport(page);
  await checkNewSource(page, media);
}

module.exports = { checkComparison };
