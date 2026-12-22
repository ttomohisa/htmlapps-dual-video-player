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

// Use the native decoder. The bundled browser builds do not all ship the same codecs.
async function fixtures(page) {
  const extension = await page.evaluate(() => {
    const video = document.createElement('video');
    if (video.canPlayType('video/webm; codecs="vp8"')) return 'webm';
    if (video.canPlayType('video/mp4; codecs="avc1.42C00A"')) return 'mp4';
    return null;
  });
  assert.ok(extension, 'Requires a browser with VP8 or H.264 playback');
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
  vs.length === 2 && vs.every(v => v.readyState >= 2 && !v.seeking));
async function load(page, files) {
  await page.setInputFiles('#videoInput', files);
  await page.locator('#play:enabled').waitFor();
  await eventually(() => settled(page), 'both decoded frames');
}

module.exports = { engine, launch, variants, url, watch, fixtures, eventually, clocks, settled, load };
