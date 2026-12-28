'use strict';
const assert = require('node:assert/strict');
const { checkComparison } = require('./comparison.browser.cjs');
const { align, expectTimes, engine, launch, variants, url, watch, fixtures, eventually, clocks, settled, load } = require('./player-helpers.cjs');

const videos = page => page.locator('.slot video');
const playing = page => videos(page).evaluateAll(vs => vs.length === 2 && vs.every(v => !v.paused));
const paused = page => videos(page).evaluateAll(vs => vs.length === 2 && vs.every(v => v.paused));
const range = page => page.locator('#seek').evaluate(e => [Number(e.min),Number(e.max)]);
const audio = page => videos(page).evaluateAll(vs => vs.map(v => !v.muted));
const seek = (p, n) => p.locator('#seek').fill(String(n));

async function checkOpening(page, media) {
  assert.equal(await page.locator('#pairPicker button:visible').count(), 2, 'one picker plus the sample on desktop');
  assert.ok(!(await page.isVisible('#pair')));
  assert.deepEqual(await page.locator('#sample img').evaluate(async img => {
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  }), [480, 200], 'the offline thumbnail decodes before loading the videos');
  assert.equal(await videos(page).count(), 0);
  await page.click('#sample');
  await eventually(() => settled(page), 'offline sample decoded');
  assert.ok(await paused(page));
  const names = await page.locator('.slot .file-name').allTextContents();
  assert.match(names[0], /^kickflip\.(mp4|webm)$/);
  assert.equal(names[1], names[0].replace('kickflip', 'ollie'));
  assert.ok(await videos(page).evaluateAll(vs => vs.every(v =>
    v.videoWidth === 704 && v.videoHeight === 396 && v.duration.toFixed(2) === '3.00')),
    'audio padding must not extend the 3.00 s sample timeline');
  const sampleUrls = await videos(page).evaluateAll(vs => vs.map(v => v.src));
  assert.deepEqual(await audio(page), [true, false]);
  await page.locator('.media-stage').first().click();
  await eventually(async () => await playing(page) && (await clocks(page)).every(t => t > .1), 'play from image');
  await page.locator('.media-stage').last().click();
  assert.ok(await paused(page), 'either video pauses the pair');
  await seek(page, 1.87);
  await expectTimes(page, 1.87, 1.87);
  await seek(page, .44);
  await expectTimes(page, .44, .44);
  await page.selectOption('#speed', '0.25');
  await page.click('[data-slot=A] .speaker');
  await page.check('[name=layout][value=column]');
  await page.click('#endSample');
  assert.ok(await page.isVisible('#pickVideos'));
  assert.equal(await videos(page).count(), 0);
  assert.ok(await page.evaluate(urls => urls.every(src => window.released.includes(src)), sampleUrls));

  const [choose] = await Promise.all([page.waitForEvent('filechooser'), page.click('#pickVideos')]);
  assert.ok(choose.isMultiple());
  await choose.setFiles(media.a);
  await page.waitForSelector('[data-slot=A][data-state=ready]');
  assert.ok(!await page.isVisible('#transport'));
  assert.ok(!await page.isVisible('#sample'));
  const original = await videos(page).first().getAttribute('src');
  // The sample is never allowed to replace a user selection.
  await page.locator('#sample').evaluate(e => e.click());
  assert.equal(await videos(page).first().getAttribute('src'), original);
  const [add] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-slot=B] .slot-picker [data-pick]')]);
  assert.ok(!add.isMultiple());
  await add.setFiles(media.b);
  await eventually(() => settled(page), 'add second video');
  assert.equal(await page.inputValue('#speed'), '1', 'sample speed does not carry into local videos');
  assert.deepEqual(await audio(page), [true, false]);
  assert.ok(await page.isChecked('[name=layout][value=auto]'));
  assert.equal(await videos(page).first().getAttribute('src'), original);
  await page.locator('[data-popover-trigger]').first().click();
  const [both] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-replace-both]').first().click()]);
  assert.ok(both.isMultiple());
  await both.setFiles([]);
  const trigger = page.locator('[data-popover-trigger]').first();
  assert.ok(await trigger.evaluate(el => document.activeElement === el), 'picker cancellation returns to the menu button');
  await trigger.press('Enter');
  const [retry] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-replace-both]').first().click()]);
  await retry.setFiles([media.b]);
  assert.ok(await page.isVisible('#notice'));
  assert.equal(await videos(page).first().getAttribute('src'), original, 'incomplete pair preserved the first video');
}

async function checkHelpDuringPlayback(page, variant) {
  const config = require('../app.config.json');
  const dialog = page.locator('#helpDialog');
  const about = dialog.locator('[data-bk-about]');
  const manual = about.locator('[data-bk-select]');
  const copy = about.locator('[data-bk-copy]');
  const status = about.locator('[role=status]');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{
      async writeText(value) { window.copied = value; }
    }});
  });
  await page.click('#play');
  await eventually(async () => await playing(page) && (await clocks(page))[0] > .1, 'play before Help');
  await page.click('#helpButton');
  assert.ok(await paused(page), 'Help pauses both decoders');
  await eventually(() => settled(page), 'both frames paused');
  const frame = await clocks(page);
  for (const lang of ['ja','en']) {
    if (lang === 'en') {
      await page.click('#languageButton');
      await page.click('#helpButton');
    }
    await about.locator(':scope > summary').click();
    const info = await about.locator('[data-bk-info]').evaluate(e => ({...e.dataset}));
    assert.match(info.revision, /^(?:[a-f0-9]{40})?$/);
    const repo = 'https://github.com/' + config.repository.owner + '/' + config.repository.name;
    assert.equal(await about.locator('[data-bk-source]').getAttribute('href'),
      repo + (info.revision ? '/tree/' + info.revision : ''));
    const built = await page.evaluate(() => window.StandaloneAssets.manifest.generatedAtUtc);
    const expected = [config.name, 'v'+config.version, built.slice(0,16).replace('T',' ')+' UTC',
      variant === 'index.html' ? 'HTML' : 'Self-extracting HTML', info.revision].filter(Boolean).join(' / ');
    if (lang === 'ja') {
      await copy.click();
      assert.equal(await page.evaluate(() => window.copied), expected, 'only public version information');
      assert.equal(await status.textContent(), 'コピーしました');
      assert.ok(!await manual.isVisible());
    }
    await page.evaluate(() => {
      navigator.clipboard.writeText = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
    });
    await copy.click();
    await manual.waitFor({state:'visible'});
    assert.equal(await manual.inputValue(), expected);
    assert.ok(await manual.evaluate(e => document.activeElement===e && !e.selectionStart && e.selectionEnd===e.value.length));
    assert.equal(await manual.getAttribute('aria-label'), lang==='ja' ? 'バージョン情報' : 'Version info');
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await eventually(() => page.locator('#helpButton').evaluate(e => document.activeElement===e), 'focus after Help');
    await eventually(async () => !await manual.inputValue() && !await status.textContent(), 'clear temporary version details');
    assert.ok(await paused(page));
    await expectTimes(page, ...frame);
  }
  await page.evaluate(() => { delete navigator.clipboard; delete window.copied; });
  await page.click('#languageButton');
  await seek(page,0);
  await expectTimes(page,0,0);
}

async function checkPrecision(page) {
  await page.click('#forward');
  await expectTimes(page, 1, 1);
  await page.click('#forward');
  await expectTimes(page, 2, 2);
  await page.click('#back');
  await expectTimes(page, 1, 1);
  await page.locator('#seek').press('ArrowRight');
  await expectTimes(page, 2, 2);
  await page.locator('#seek').press('Space');
  await eventually(() => playing(page), 'play after seeking with the keyboard');
  await page.locator('.media-stage').first().press('Space');
  assert.ok(await paused(page));

  await page.locator('.clock').last().click();
  const a = page.locator('[data-slot=A] .time-input');
  const b = page.locator('[data-slot=B] .time-input');
  assert.ok(await b.evaluate(e => e === document.activeElement));
  await b.fill('0:03.20');
  await b.press('Enter');
  await a.fill('');
  await page.click('#languageButton');
  assert.equal(await a.inputValue(), '');
  assert.equal(await a.getAttribute('aria-invalid'), 'true');
  assert.ok(await page.isDisabled('#align'));
  await a.fill('1:72');
  await a.press('Enter');
  assert.ok(await page.locator('.time-error').first().isVisible());
  await a.fill('19');
  await a.press('Enter');
  assert.ok(await page.isDisabled('#align'), 'cannot seek beyond the file');
  await a.fill('１２，３５');
  await page.click('#languageButton');
  await expectTimes(page, 12.35, 3.2);
  await a.press('ArrowUp');
  await expectTimes(page, 12.4, 3.2);
  assert.ok(!(await page.locator('.time-error').first().isVisible()));
  await page.locator('.solo .seek').last().press('ArrowLeft');
  await expectTimes(page, 12.4, 3.15);
  const button = page.locator('[data-slot=B] [data-step="0.05"]');
  await button.hover();
  await page.mouse.down();
  try {
    await eventually(async () => (await clocks(page))[1] >= 3.24, 'holding a fine step advances repeatedly');
  } finally {
    await page.mouse.up();
  }
  const held = (await clocks(page))[1];
  await expectTimes(page, 12.4, held);
  await b.fill('3.2');
  await page.click('#align');
  await expectTimes(page, 12.4, 3.2);
  assert.deepEqual((await range(page)).map(n => +n.toFixed(2)), [-3.2,4]);
  await page.keyboard.press('Control+Shift+z');
  assert.ok(await page.isVisible('#appToastAction'), 'redo must not undo alignment');
  await page.keyboard.press('Control+z');
  assert.ok(!await page.isVisible('#backToCue'));
  assert.ok(!await page.isVisible('#appToastAction'));
  await seek(page,0);
  await expectTimes(page,0,0);
}

async function checkTransport(page) {
  await page.locator('#play').press('Enter');
  await eventually(async () => await playing(page) && (await clocks(page)).every(t => t > .1), 'both clocks moving');
  await page.click('[data-slot=B] .speaker');
  assert.deepEqual(await audio(page),[false,true]);
  await page.click('[data-slot=B] .speaker');
  assert.deepEqual(await audio(page),[false,false]);
  await page.click('[data-slot=A] .speaker');
  assert.deepEqual(await audio(page),[true,false]);
  await page.selectOption('#speed','0.5');
  assert.deepEqual(await videos(page).evaluateAll(vs => vs.map(v => v.playbackRate)),[.5,.5]);
  await seek(page,1);
  await eventually(async () => (await clocks(page)).every(t => t > 1.05) && await playing(page), 'seek resumed both');
  await page.click('#play');
  assert.ok(await paused(page));
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('ArrowLeft');
  await seek(page,0);
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('ArrowRight');
  await expectTimes(page,1,1);
  await page.keyboard.press('Space');
  await eventually(() => playing(page),'Space plays');
  await page.keyboard.press('Space');
  assert.ok(await paused(page));

  await page.click('#adjust');
  const inputs = page.locator('.solo input');
  await inputs.nth(0).fill('12.35');
  await inputs.nth(1).fill('3.2');
  await expectTimes(page,12.35,3.2);
  await page.locator('[data-step="0.05"]').first().click();
  await expectTimes(page,12.4,3.2);
  await page.click('#align');
  assert.deepEqual((await range(page)).map(n => +n.toFixed(2)),[-3.2,4]);
  await seek(page,-3.2);
  await expectTimes(page,9.2,0);
  await seek(page,1);
  await expectTimes(page,13.4,4.2);
  await page.click('#backToCue');
  await expectTimes(page,12.4,3.2);
  await page.click('#preroll');
  await eventually(async () => {
    const [x,y] = await clocks(page);
    return await playing(page) && x >= 10.4 && x < 11.6 && y >= 1.2 && y < 2.4;
  },'pre-roll in media seconds');
  await page.click('#backToCue');
  await expectTimes(page,12.4,3.2);
  await page.click('#adjust');
  await page.locator('[data-solo]').last().click();
  await eventually(async () => (await clocks(page))[1] > 3.3, 'solo B');
  assert.equal((await clocks(page))[0],12.4);
  await page.locator('[data-solo]').first().click();
  await eventually(async () => await videos(page).evaluateAll(vs => !vs[0].paused && vs[1].paused),'only one solo');
  await page.keyboard.press('Escape');
  await expectTimes(page,12.4,3.2);
  assert.ok(await paused(page));
  assert.deepEqual(await audio(page),[true,false]);

  await page.selectOption('#speed','1');
  await seek(page,3.65);
  await page.click('#play');
  await eventually(async () => await paused(page) && (await clocks(page))[1] >= 7.19,'common end');
  await expectTimes(page,16.4,7.2);
  await page.click('#play');
  await eventually(async () => await playing(page) && (await clocks(page))[1] < 1.5,'replay from left edge');
  await page.click('#backToCue');
}

async function checkLoop(page) {
  await page.click('#loopOptions');
  await page.click('#loopIn');
  assert.ok(await page.isVisible('#loopBand'), 'keep the first mark visible');
  await seek(page,.2);
  await page.click('#loopOut');
  assert.ok(await page.isDisabled('#loopEnabled'));
  assert.ok(await page.locator('#loopHint.error').isVisible());
  await seek(page,.6);
  await page.click('#loopOut');
  assert.ok(await page.isChecked('#loopEnabled'), 'the second mark activates repeat');
  await page.uncheck('#loopEnabled');
  assert.ok(await page.isVisible('#loopBand'));
  await page.check('#loopEnabled');
  await expectTimes(page,12.4,3.2);
  assert.ok(await paused(page));
  await page.selectOption('#speed','2');
  await page.evaluate(() => {
    const [a,b] = document.querySelectorAll('video');
    window.loopChecks = [];
    a.addEventListener('playing', () => window.loopChecks.push([a.currentTime,b.currentTime]));
  });
  await page.click('#play');
  await eventually(() => page.evaluate(() => window.loopChecks.length >= 11), 'ten loop restarts', 22000);
  await page.click('#play');
  const starts = await page.evaluate(() => window.loopChecks.slice(-10));
  for (const [a,b] of starts) assert.ok(Math.abs(a-b-9.2)<.2,'loop kept the offset');
  await page.selectOption('#speed','1');
  await page.click('#adjust');
  await page.click('#reset');
  assert.ok(!(await page.isVisible('#backToCue')));
  await expectTimes(page,0,0);
  await page.click('#languageButton');
  assert.ok(await page.isVisible('#appToastAction'));
  await page.click('#appToastAction');
  assert.ok(await page.isChecked('#loopEnabled'));
  assert.ok(await page.isVisible('#backToCue'));
  await seek(page,2);
  await expectTimes(page,14.4,5.2);
  assert.ok(!await page.isChecked('#loopEnabled'));
  assert.ok(await page.isVisible('#loopBand'));
  await page.click('#clearLoop');
  assert.ok(!await page.isVisible('#loopBand'));
  await align(page,4,.8);
  assert.match(await page.textContent('#preroll'),/0\.8/);
  await page.click('#backToCue');
  await page.click('#adjust');
  await page.locator('.solo input').last().press('End');
  await eventually(() => page.isDisabled('#align'),'no common future');
  await page.click('#cancel');
  await expectTimes(page,4,.8);
  await align(page,0,1.2);
  assert.ok(!await page.isVisible('#preroll'));
  await page.click('#adjust');
  await page.click('#reset');
  await expectTimes(page,0,0);
}

async function checkErrors(page, media) {
  await page.evaluate(() => {
    const v = document.querySelectorAll('video')[1];
    const play = v.play;
    v.play = function () {
      this.play = play;
      return Promise.reject(new DOMException('Test audio policy','NotAllowedError'));
    };
  });
  await page.click('#play');
  await page.locator('#retryMuted').waitFor();
  await eventually(() => paused(page), 'other player stops on rejection', 1000);
  // WebKit can dispatch a queued play even after pause and the original
  // promise have settled. Reproduce that late start with the native decoder.
  await videos(page).first().evaluate(v => {
    v.play().catch(error => {
      if (error.name !== 'AbortError') throw error;
    });
  });
  await eventually(() => paused(page), 'late start cannot leave one player running', 1000);
  await page.click('#retryMuted');
  await eventually(() => playing(page), 'retry with muted audio');
  assert.deepEqual(await audio(page), [false,false]);
  await page.evaluate(() => {
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.ok(await paused(page));
  await page.click('[data-slot=A] .speaker');
  await page.selectOption('#speed','0.5');

  // Replace the input before an old play promise settles.
  await page.evaluate(() => {
    const old = document.querySelectorAll('video')[1];
    old.play = () => new Promise((resolve,reject) => { window.rejectOldPlay = reject; });
    window.oldSource = old.src;
  });
  await page.click('#play');
  await eventually(() => page.evaluate(() => typeof window.rejectOldPlay === 'function'), 'old play started');
  await page.setInputFiles('.slot[data-slot="B"] [data-media]',media.tall);
  // The original pair stays playable while a change is being prepared.
  // Confirm B actually changed before rejecting its old play promise.
  await eventually(async () => await videos(page).last().evaluate(v => v.src !== window.oldSource) &&
    await settled(page), 'replacement B decoded and both videos settled');
  await page.evaluate(() => window.rejectOldPlay(new Error('stale playback')));
  assert.ok(await paused(page));
  assert.ok(!(await page.isVisible('#notice')), await page.textContent('#noticeText'));
  assert.deepEqual(await videos(page).evaluateAll(vs=>vs.map(v=>v.playbackRate)),[.5,.5]);
  assert.ok(await page.evaluate(() => window.released.includes(window.oldSource)));
  await page.setInputFiles('#videoInput',[media.a,media.b,media.tall]);
  assert.ok(await page.isVisible('#notice'));
  assert.ok(await page.locator('video').last().evaluate(v=>v.videoHeight > v.videoWidth));
  await page.setInputFiles('#videoInput', []);
  assert.ok(await paused(page));
  const first = await page.locator('video').first().getAttribute('src');
  await seek(page,1);
  await expectTimes(page,1,1);
  const second = await videos(page).last().getAttribute('src');
  for (const bytes of [Buffer.alloc(0),Buffer.from('not a video')]) {
    await page.setInputFiles('.slot[data-slot="B"] [data-media]', {name:'invalid.mp4',mimeType:'video/mp4',buffer:bytes});
    await eventually(async () => await page.isVisible('#notice.error') &&
      /B/.test(await page.textContent('#noticeText')), 'unreadable B');
    assert.ok(await page.isEnabled('#play'));
    assert.deepEqual(await videos(page).evaluateAll(vs => vs.map(v => v.src)), [first, second]);
    await expectTimes(page, 1, 1);
    assert.ok(await paused(page), 'failed replacement preserves the paused comparison');
  }
  await page.setInputFiles('.slot[data-slot="B"] [data-unrestricted]',media.a);
  await eventually(() => settled(page),'both slots can use the same file');
  await align(page,1,4);
  await seek(page,2);
  await expectTimes(page,3,6);

  await page.locator('[data-popover-trigger]').last().click();
  await page.keyboard.press('Escape');
  assert.ok(!await page.locator('[data-popover-panel]').last().isVisible());
  await page.locator('[data-popover-trigger]').last().click();
  await page.locator('[data-remove]').last().click();
  assert.equal(await videos(page).count(),1);
  assert.equal(await page.locator('video').first().getAttribute('src'),first);
  assert.ok(!await page.isVisible('#appToastAction'));
  assert.ok(await videos(page).first().evaluate(v=>v.paused && v.currentTime===0),'removal resets the unpinned peer');
  await page.setInputFiles('.slot[data-slot="B"] [data-media]',media.b);
  await eventually(() => settled(page),'pair reloaded');
  await expectTimes(page,0,0);
  assert.ok(!await page.isVisible('#syncPin'));
}

async function checkExpanded(page) {
  // Exercise the in-page fallback even on engines with native fullscreen.
  await page.evaluate(() => Object.defineProperty(document.querySelector('#player'), 'requestFullscreen', {value:undefined}));
  await page.click('#fullscreen');
  assert.ok(await page.isVisible('#player.expanded'));
  assert.equal(await page.locator('#player.expanded video').count(),2);
  assert.ok(await page.isVisible('#player.expanded #seek'));
  await page.keyboard.press('Escape');
  assert.ok(!await page.isVisible('#player.expanded'));
}

async function checkDrift(page, media) {
  await load(page, [media.a, media.a]);
  await align(page, 3.1, 1.6);
  await page.selectOption('#speed', '1');
  if (!(await audio(page))[0]) await page.click('[data-slot=A] .speaker');

  // Delaying every B start used to cause a new delay on each resync, then a
  // terminal error. Keep native playback and decoding after the delayed start.
  await videos(page).evaluateAll(vs => {
    window.starts = [0, 0];
    window.stops = [0, 0];
    window.seekWaits = [0, 0];
    const anchors = vs.map(v => v.currentTime);
    vs.forEach((v, i) => {
      const play = v.play.bind(v);
      v.play = async () => {
        window.starts[i]++;
        if (i === 1) await new Promise(resolve => setTimeout(resolve, 180));
        return play();
      };
      // A busy decoder can still be seeking when the 180ms stall guard
      // fires. Record the actual decoder state before the pause event queues.
      const pause = v.pause.bind(v);
      v.pause = () => {
        const peer = vs[1 - i];
        const lead = (v.currentTime - anchors[i]) - (peer.currentTime - anchors[1 - i]);
        if (!v.paused && !v.muted && !peer.paused && peer.muted && peer.seeking && lead > .1) {
          window.seekWaits[i]++;
        }
        return pause();
      };
      v.addEventListener('pause', () => window.stops[i]++);
    });
  });
  const together = min => eventually(async () => {
    const [a, b] = await clocks(page);
    return a > min && Math.abs(a - b - 1.5) < .10 && await playing(page) && await settled(page);
  }, 'delayed clips converge and keep playing with their anchors');
  await page.click('#play');
  await together(5.35);
  assert.deepEqual(await page.evaluate(() => [window.starts, window.stops]), [[1, 1], [0, 0]],
    'a delayed start alone never restarts either decoder');

  // Force repeated errors in both directions, then switch which clock leads.
  // A seek can emit another "playing" event without a second play() call.
  for (const delta of [.48, -.48, .48, -.48]) {
    await videos(page).last().evaluate((v, d) => { v.currentTime += d; }, delta);
    await together(5.35);
  }
  await page.click('[data-slot=B] .speaker');
  await videos(page).first().evaluate(v => { v.currentTime -= .48; });
  await together(5.35);
  const [starts, stops, waits] = await page.evaluate(() => [window.starts, window.stops, window.seekWaits]);
  assert.deepEqual(stops, waits, 'only a leader waiting for a still-seeking peer may pause');
  assert.deepEqual(starts, waits.map(n => 1 + n), 'resume the waiting leader exactly once, never restart the pair');
  assert.deepEqual(await audio(page), [false, true]);
  assert.ok(!await page.isVisible('#notice'));
  await page.click('#play');
  await page.click('[data-slot=A] .speaker');
  assert.ok(await paused(page));
  assert.deepEqual(await videos(page).evaluateAll(vs => vs.map(v => v.playbackRate)), [1, 1]);

  // A longer start may park A, but must not cancel or reissue B's pending play().
  await page.click('#backToCue');
  await expectTimes(page, 3.1, 1.6);
  await videos(page).last().evaluate(v => {
    delete v.play;
    v.play = async () => {
      window.starts[1]++;
      await new Promise(resolve => { window.releaseStart = resolve; });
      return HTMLMediaElement.prototype.play.call(v);
    };
  });
  await page.click('#play');
  await eventually(async () => await page.isVisible('#notice') && await paused(page), 'slow B start holds A');
  await page.evaluate(() => window.releaseStart());
  await together(3.5);
  assert.deepEqual(await page.evaluate(() => window.starts), [starts[0]+2, starts[1]+1]);
  assert.ok(!await page.isVisible('#notice'));
  await page.click('#play');
}

async function checkStalledCorrection(page, media) {
  await load(page, [media.a, media.a]);
  await align(page, 3.1, 1.6);
  // Simulate a decoder whose clock and frames freeze during a rate change.
  // Delay reads of the live clock by 230ms. A real seek here can take long
  // enough to trigger the large-gap path already exercised in checkDrift.
  await videos(page).last().evaluate(v => {
    v.requestVideoFrameCallback = undefined;
    window.followerStarts = 0;
    v.addEventListener('play', () => window.followerStarts++);
    v.addEventListener('ratechange', () => {
      if (v.playbackRate > 1 && Object.getOwnPropertyDescriptor(v, 'currentTime')?.get) {
        Object.defineProperty(v, 'currentTime', {value:v.currentTime, writable:true, configurable:true});
      }
    });
  });
  for (const cancel of [false, true]) {
    await page.click('#play');
    await eventually(async () => await playing(page) && (await clocks(page))[0] > 3.5, 'both advancing');
    await videos(page).evaluateAll(([a,b]) => {
      const clock = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
      const lag = b.currentTime - (a.currentTime - 1.5) + .23;
      Object.defineProperty(b, 'currentTime', {
        configurable: true,
        get() { return clock.get.call(b) - lag; },
        set(value) { clock.set.call(b, value + lag); }
      });
    });
    await eventually(async () => await page.isVisible('#notice:not(.error)') &&
      await videos(page).evaluateAll(([a,b]) => a.paused && !b.paused &&
        Object.getOwnPropertyDescriptor(b, 'currentTime')?.writable),
      'only A waits for B to finish decoding');
    if (cancel) await page.click('#play');
    await videos(page).last().evaluate(v => {
      const time = v.currentTime;
      delete v.currentTime;
      v.currentTime = time;
    });
    if (cancel) {
      await eventually(() => settled(page), 'recovered after a manual pause');
      assert.ok(await paused(page));
    } else {
      await eventually(async () => {
        const [a,b] = await clocks(page);
        return await playing(page) && Math.abs(a-b-1.5) < .10 && await settled(page);
      }, 'the leader resumes when B catches up');
      assert.equal(await page.evaluate(() => window.followerStarts), 1);
      await page.click('#backToCue');
      await expectTimes(page, 3.1, 1.6);
    }
    assert.ok(!await page.isVisible('#notice'));
  }
}

async function checkBufferRetry(page) {
  // A paused decoder can keep the current frame but never request the next.
  // Expose native readiness only after a fresh seek at the held position.
  await videos(page).evaluateAll(([a, b]) => {
    Object.defineProperty(b, 'readyState', { configurable: true, value: b.HAVE_CURRENT_DATA });
    b.dispatchEvent(new Event('waiting'));
    const held = b.currentTime;
    window.bufferRetry = null;
    const arm = () => b.addEventListener('seeking', () => {
      window.bufferRetry = { held, target: b.currentTime, paused: a.paused && b.paused };
      delete b.readyState;
    }, { once: true });
    // Aligning the two clocks at the start of the wait may itself seek B.
    if (b.seeking) b.addEventListener('seeked', arm, { once: true });
    else arm();
  });
  await eventually(() => page.evaluate(() => !!window.bufferRetry), 'refresh the held frame when buffering stalls');
  const { held, target, paused } = await page.evaluate(() => window.bufferRetry);
  assert.ok(paused && Math.abs(held - target) < .012, 'retry without advancing either video');
  await eventually(async () => await playing(page) && !await page.isVisible('#notice') &&
    (await clocks(page))[1] > held + .05, 'resume both after the blocked decoder recovers');
}

async function checkRecovery(page, media) {
  await load(page, [media.b, media.a]);
  await align(page, 3.2, 12.4);
  assert.deepEqual((await range(page)).map(n => +n.toFixed(2)), [-3.2,4]);
  await page.selectOption('#speed', '1');
  await page.click('#play');
  await eventually(async () => await playing(page) && (await clocks(page))[0] > 3.3, 'reversed sources');
  // A long drag can issue many input events before a single change event.
  await page.locator('#seek').evaluate(slider => {
    for (const value of [1.7, -2, 0, 3.6, -1]) {
      slider.value = value;
      slider.dispatchEvent(new Event('input', {bubbles:true}));
    }
  });
  assert.ok(await paused(page));
  await expectTimes(page, 2.2, 11.4);
  await page.dispatchEvent('#seek', 'change');
  await eventually(async () => await playing(page) && (await clocks(page))[0] > 2.3, 'one drag resume');

  // Inject a persistent clock error, then watch the real video elements converge.
  await videos(page).last().evaluate(v => { v.currentTime += .48; });
  await eventually(async () => {
    const [x,y] = await clocks(page);
    return x > 2.55 && Math.abs(y-x-9.2) < .10 && await playing(page) && await settled(page);
  }, 'drift corrected with the offset intact');

  await checkBufferRetry(page);
  const waitOnB = async () => {
    await videos(page).last().evaluate(v => {
      Object.defineProperty(v, 'readyState', {configurable:true, value:2});
      v.dispatchEvent(new Event('waiting'));
    });
    await page.locator('#notice').waitFor();
    assert.match(await page.textContent('#noticeText'), /B/);
    assert.ok(await paused(page));
  };
  const releaseB = () => videos(page).last().evaluate(v => { delete v.readyState; });
  // Short waits may recur even though each one recovers. They must never
  // spend a retry budget shared with an unrelated clock correction.
  for (let i = 0; i < 4; i++) {
    await waitOnB();
    await releaseB();
    await eventually(async () => await playing(page) && !await page.isVisible('#notice'), 'ready pair resumed');
  }
  await waitOnB();
  await page.click('#play'); // Pause while waiting, then release the decoder.
  await releaseB();
  await eventually(() => settled(page), 'both frames ready while paused');
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await paused(page));
  assert.ok(!await page.isVisible('#notice'));

  // The end of the clip is also a valid end of a repeat range.
  await page.click('#loopOptions');
  await seek(page, 3.35);
  await page.click('#loopIn');
  await page.locator('#seek').press('End');
  await expectTimes(page, 7.2, 16.4);
  await page.click('#loopOut');
  await page.check('#loopEnabled');
  await expectTimes(page, 6.55, 15.75);
  await page.evaluate(() => {
    window.replays = 0;
    document.querySelector('video').addEventListener('playing', () => window.replays++);
  });
  await page.click('#play');
  await eventually(() => page.evaluate(() => window.replays >= 2), 'loop takes priority over common end');
  await page.click('#backToCue');
  await expectTimes(page, 3.2, 12.4);
  assert.ok(!await page.isChecked('#loopEnabled'));
  assert.ok(await page.isVisible('#loopBand'));
  await page.click('#adjust');
  await page.click('#align');
  assert.ok(await page.isVisible('#loopBand'), 'identical sync point keeps the range');
}

(async () => {
  const browser = await launch();
  try {
    for (const variant of variants) {
      const page = await browser.newPage({locale:'ja-JP',viewport:{width:1360,height:900}});
      const verify = watch(page);
      try {
        // WebKit's offline emulation also blocks file: navigation. Deny the
        // network while retaining native file: and blob: access on all engines.
        await page.route(/^https?:/i, route => route.abort());
        await page.addInitScript(() => {
          window.released = [];
          const revoke = URL.revokeObjectURL.bind(URL);
          URL.revokeObjectURL = url => { window.released.push(url); revoke(url); };
          Storage.prototype.setItem = () => { throw new Error('Storage blocked'); };
        });
        await page.goto(url(variant));
        await page.locator('#pickVideos').waitFor();
        const media = await fixtures(page);
        assert.equal(await videos(page).count(),0);
        await checkOpening(page,media);
        await load(page,[media.a,media.b]);
        await checkHelpDuringPlayback(page,variant);
        await checkPrecision(page);
        await checkTransport(page);
        await checkLoop(page);
        await checkErrors(page,media);
        await checkExpanded(page);
        await checkRecovery(page,media);
        await checkDrift(page,media);
        await checkStalledCorrection(page,media);
        await checkComparison(page,media);
        verify();
        console.log(engine,variant,'offline sample, Help pause, public version copy and fallback, direct controls, time entry, native playback, alignment, seeking, repeat, recovery, drift correction without restart, stalled decoder recovery, fullscreen, pinned reference, overlay, gestures and PNG export passed');
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1});
