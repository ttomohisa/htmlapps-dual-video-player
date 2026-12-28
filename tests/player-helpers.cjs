'use strict';
const { strict: assert } = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { pathToFileURL } = require('node:url');

const engine = process.env.BK_BROWSER || 'chromium';
const variants = ['index.html', 'index.self-extract.html'];
const url = name => pathToFileURL(path.resolve(__dirname, '../dist', name)).href;
const launch = () => require('playwright')[engine].launch();

function watch(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
  page.on('request', request => {
    if (/^https?:/i.test(request.url())) errors.push(request.url());
  });
  return () => assert.deepEqual(errors, []);
}

// A browser can advertise a codec even when the host lacks a working decoder.
// Require a decoded frame from a local File, just as the player does.
let fixtureFormat;
async function detectFormat(page) {
  const input = await page.evaluateHandle(() => {
    const e = document.createElement('input');
    e.type = 'file';
    return e;
  });
  try {
    for (const format of engine === 'webkit' ? ['mp4','webm'] : ['webm','mp4']) {
      await input.setInputFiles(path.join(__dirname, 'media', 'b.' + format));
      const probe = await input.evaluate(e => new Promise(resolve => {
        const file = e.files[0];
        const video = document.createElement('video');
        video.preload = 'auto';
        video.muted = true;
        video.playsInline = true;
        const src = URL.createObjectURL(file);
        const timer = setTimeout(() => done('timeout'), 4500);
        function done(event) {
          clearTimeout(timer);
          video.onloadeddata = video.onerror = null;
          resolve({ event, type: file.type, reported: video.canPlayType(file.type),
            width: video.videoWidth, height: video.videoHeight, duration: video.duration,
            error: video.error?.message, code: video.error?.code });
          video.removeAttribute('src');
          video.load();
          URL.revokeObjectURL(src);
        }
        video.onloadeddata = () => done('loaded');
        video.onerror = () => done('error');
        video.src = src;
      }));
      console.log(engine, process.platform, 'native decoder', format, JSON.stringify(probe));
      if (probe.event === 'loaded' && probe.width === 160 && probe.height === 90) return format;
    }
    assert.fail('Requires a native decoder for a local VP8 WebM or H.264 MP4');
  } finally {
    await input.dispose();
  }
}

async function fixtures(page) {
  const extension = fixtureFormat ??= await detectFormat(page);
  const media = name => path.join(__dirname, 'media', name + '.' + extension);
  const named = (base, name) => ({
    name: name + '.' + extension,
    mimeType: 'video/' + extension,
    buffer: fs.readFileSync(media(base))
  });
  return { a: media('a'), b: media('b'), tall: media('tall'), named };
}

async function eventually(check, description, timeout = 9000) {
  const until = Date.now() + timeout;
  do {
    if (await check()) return;
    await delay(35);
  } while (Date.now() < until);
  assert.fail('Timed out waiting for ' + description);
}

const clocks = page => page.locator('.slot video').evaluateAll(vs => vs.map(v => v.currentTime));
const settled = page => page.locator('.slot video').evaluateAll(vs =>
  vs.length === 2 && !vs[0].closest('[aria-busy="true"]') &&
  vs.every(v => v.readyState >= 2 && !v.seeking));
async function load(page, files) {
  await page.setInputFiles('#videoInput', files);
  try {
    await eventually(async () => {
      if (await page.locator('.slot[data-state="error"]').count()) assert.fail('Video load failed');
      return await page.isEnabled('#play') && await settled(page);
    }, 'both decoded frames');
  } catch (error) {
    console.error('Video slots', await page.locator('.slot').evaluateAll(slots => slots.map(s => {
      const v = s.querySelector('video');
      return {state:s.dataset.state, message:s.querySelector('.slot-feedback').textContent,
        ready:v?.readyState, error:v?.error?.message, duration:v?.duration, width:v?.videoWidth};
    })));
    throw error;
  }
}

async function expectTimes(page, a, b, delta = .012) {
  await eventually(async () => {
    const [x,y] = await clocks(page);
    return Math.abs(x-a) < delta && Math.abs(y-b) < delta && await settled(page);
  }, 'frames ' + a + ', ' + b);
}

async function align(page, a, b) {
  await page.click('#adjust');
  await page.locator('.solo input').first().fill(String(a));
  await page.locator('.solo input').last().fill(String(b));
  await page.click('#align');
  await expectTimes(page,a,b);
}

module.exports = { align, expectTimes, engine, launch, variants, url, watch, fixtures, eventually, clocks, settled, load };
