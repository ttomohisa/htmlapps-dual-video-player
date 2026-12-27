'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const { engine, launch, variants, url, watch, fixtures, eventually, load, clocks }=require('./player-helpers.cjs');
const config=require('../app.config.json');
const fs=require('node:fs');
const license=fs.readFileSync(path.resolve(__dirname,'../LICENSE'),'utf8').trim();
const sampleLicense=fs.readFileSync(path.resolve(__dirname,'../licenses/CC-BY-SA-3.0.txt'),'utf8').trim().replace(/\r\n/g,'\n');
const repositoryUrl='https://github.com/'+config.repository.owner+'/'+config.repository.name;

async function checkShell(page){
  assert.equal(await page.locator('header #versionBadge, header .version-badge, #guaranteesTitle').count(),0);
  assert.equal(await page.locator('footer #footerVersion').textContent(),'v'+config.version);
  assert.match(await page.locator('footer').textContent(),/MIT License/);
  assert.equal(await page.locator('footer #footerRepo').getAttribute('href'),repositoryUrl);
  assert.equal(await page.locator('footer #footerRepo').getAttribute('rel'),'noopener noreferrer');
}

async function checkHelp(page,language){
  const help=page.locator('#helpDialog'),openButton=page.locator('#helpButton');
  await openButton.focus();
  await page.keyboard.press('Enter');
  assert.ok(await help.isVisible());
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).overflowY),'hidden');
  assert.ok(await help.locator('[data-i18n="helpPrivacyBody"]').isVisible());
  assert.equal(await page.locator('main [data-i18n="buildInfo"]').count(),0);
  const about=help.locator('.dialog-body > details.help-build-info:last-child');
  const summary=about.locator(':scope > summary');
  assert.equal(await summary.locator('[data-i18n="buildInfo"]').textContent(),language==='ja'?'アプリ情報':'About this app');
  assert.equal(await summary.locator('svg.about-icon').count(),1);
  assert.ok(!(await about.locator('#buildVersion').isVisible()));
  await summary.press('Enter');
  assert.ok(await help.isVisible(),'keyboard activation inside Help must not dismiss it');
  assert.equal(await about.locator('#aboutName').textContent(),language==='ja'?config.nameJa:config.name);
  assert.equal(await about.locator('#buildVersion').textContent(),config.version);
  assert.ok(await about.locator('#buildVersion').isVisible());
  assert.equal(await about.locator('#appLicense').textContent(),'MIT License');
  const built=await page.evaluate(()=>window.StandaloneAssets.manifest.generatedAtUtc);
  assert.equal(await about.locator('#builtAt').textContent(),built.slice(0,16).replace('T',' ')+' UTC');
  const credits=about.locator('#thirdParty');
  assert.equal(await credits.locator(':scope > summary').textContent(),
    language==='ja'?'サンプル動画の出典とライセンス':'Sample video credits and license');
  await credits.locator(':scope > summary').press('Enter');
  assert.equal(await credits.locator('#thirdPartyText').isVisible(),await page.evaluate(()=>window.StandaloneAssets.manifest.dependencies.length>0));
  const attribution=await credits.innerText();
  for(const item of ['Medvedev','File:Kickflip.ogv','File:Ollie_1.ogv','https://creativecommons.org/licenses/by-sa/3.0/']){
    assert.ok(attribution.includes(item),'offline footage credits include '+item);
  }
  await credits.locator('details > summary').last().press('Enter');
  const terms=credits.locator('details > pre');
  assert.ok(await terms.isVisible());
  assert.equal((await terms.textContent()).trim(),sampleLicense);
  assert.ok(await help.locator('.dialog-body').evaluate(e=>e.scrollWidth<=e.clientWidth),'offline credits fit the dialog');
  await credits.locator(':scope > summary').press('Enter');
  const disclosure=about.locator('.license-details > summary').first();
  await disclosure.press('Space');
  const licenseText=about.locator('#appLicenseText');
  assert.ok(await licenseText.isVisible());
  assert.equal((await licenseText.textContent()).trim(),license);
  const body=help.locator('.dialog-body');
  // WebKit may scroll back to the focused summary on its first paint.
  await body.evaluate(async e=>{
    const painted=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    await painted();
    e.scrollTo({top:e.scrollHeight,behavior:'instant'});
    await painted();
  });
  assert.ok(await body.evaluate(e=>e.scrollWidth<=e.clientWidth));
  assert.ok(await body.evaluate(e=>Math.abs(e.scrollHeight-e.clientHeight-e.scrollTop)<=1),'Help scrolls to the bottom');
  // Copyright and a source link follow the license, even on short screens.
  await licenseText.evaluate(e=>e.scrollIntoView({block:'end',behavior:'instant'}));
  assert.ok(await licenseText.evaluate(e=>{
    const box=e.closest('.dialog-body').getBoundingClientRect();
    const bottom=e.getBoundingClientRect().bottom;
    return bottom>Math.max(0,box.top) && bottom<=Math.min(innerHeight,box.bottom)+1;
  }),'the last line of the license is visible');
  assert.ok(await page.locator('#closeHelpButton').evaluate(e=>e.getBoundingClientRect().top>=0));
  await page.keyboard.press('Escape');
  // WebKit can dispatch the native dialog's cancel/close after keyup.
  await help.waitFor({ state: 'hidden', timeout: 2000 });
  await eventually(() => openButton.evaluate(e => document.activeElement === e), 'restore focus after Escape', 2000);
  assert.notEqual(await page.evaluate(()=>getComputedStyle(document.documentElement).overflowY),'hidden');
  await openButton.click();
  assert.equal(await body.evaluate(e=>e.scrollTop),0,'reopen at the first instruction');
  assert.ok(!(await about.locator('#buildVersion').isVisible()));
  await page.locator('#closeHelpButton').click();
  assert.ok(!(await help.isVisible()));
  await openButton.click();
  await page.mouse.click(2,2);
  assert.ok(!(await help.isVisible()));
}

// This filename is also a CI entry point in both build and release validation.
async function checkLayout(page, label) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const issues = await page.evaluate(() => {
    const problems = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('horizontal overflow');
    for (const e of document.querySelectorAll('button, .segments label, select, .seek, .time-input, .brand-name')) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const name = e.id || e.textContent.trim() || e.className;
      if (r.left < -1 || r.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 2) problems.push(name + ' clipped');
      if (e.matches('.comparison-tools button, .segments label') && (r.width < 43.9 || r.height < 43.9)) {
        problems.push(name + ' target ' + r.width + ' x ' + r.height);
      }
      if (matchMedia('(pointer: coarse)').matches && !e.matches('.brand-name') && r.height < 43.9) {
        problems.push(name + ' height ' + r.height);
      }
    }
    return problems;
  });
  assert.deepEqual(issues, [], label);
}

async function checkChrome(page, language) {
  const width = page.viewportSize().width;
  const lang = page.locator('#languageButton'), help = page.locator('#helpButton');
  assert.equal(await lang.getAttribute('aria-label'), language==='ja'?'英語に切り替え':'Switch to Japanese');
  assert.equal(await help.getAttribute('aria-label'), language==='ja'?'使い方と注意事項':'How to use & notes');
  const [a,b,icon] = await Promise.all([lang.boundingBox(), help.boundingBox(), help.locator('svg').boundingBox()]);
  for (const rect of [a,b]) assert.ok(rect.width >= 44 && rect.height >= 44);
  assert.ok(Math.abs(icon.width - 20)<1 && Math.abs(icon.height - 20)<1);
  const gap = await page.evaluate(() => matchMedia('(max-width:680px),(pointer:coarse)').matches ? 8 : 16);
  assert.ok(Math.abs(b.x-a.x-a.width-gap) < 1 && Math.abs(b.y-a.y) < 1);
  assert.equal(await page.locator('footer').isVisible(),width>820);
  if (width > 820) {
    const content = await page.locator('#player').boundingBox();
    for (const selector of ['.footer-inner','.brand']) {
      const box = await page.locator(selector).boundingBox();
      assert.ok(Math.abs(content.x - box.x) < 1, selector + ' left edge');
      if (selector === '.footer-inner') assert.ok(Math.abs(content.width - box.width) < 1, 'footer width');
    }
  }
}

// Exercise a genuine two-contact touch stream where Playwright supports it.
// The other engines also cover selection, dragging and the zoom buttons.
async function checkPinch(page) {
  const cdp = await page.context().newCDPSession(page);
  try {
    const r = await page.locator('.media-stage').last().boundingBox();
    const x = Math.round(r.x + r.width/2), y = Math.round(r.y + r.height/2);
    const send = (type, radius) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: radius ? [x - radius,x + radius].map((x,i) => ({x,y,id:i+1})) : []
    });
    await send('touchStart', 36);
    for (const d of [40, 44, 48, 52, 56, 60]) await send('touchMove', d);
    await send('touchEnd');
    await page.waitForSelector('#frameTools');
    const zoom = await page.locator('video').evaluateAll(vs =>
      vs.map(v => new DOMMatrix(getComputedStyle(v).transform).a));
    assert.equal(zoom[0], 1, 'pinch leaves the reference alone');
    assert.ok(Math.abs(zoom[1] - 60/36) < .05);
    assert.equal(await page.evaluate(() => visualViewport.scale),1,'pinch is local to the video');
    await page.tap('#resetView');
    await page.tap('#finishFrame');
  } finally { await cdp.detach(); }
}

async function exerciseLayout(browser, width, height) {
  const page = await browser.newPage({viewport:{width,height},locale:'ja-JP',hasTouch:width <= 820});
  const verify = watch(page);
  try {
    await page.goto(url(variants[0]));
    await page.locator('#pickVideos').waitFor();
    await checkShell(page);
    const media = await fixtures(page);
    const initialFont = await page.locator('.brand-name').evaluate(e => getComputedStyle(e).fontSize);
    for (const language of ['ja', 'en']) {
      if (language === 'en') await page.click('#languageButton');
      assert.equal(await page.locator('html').getAttribute('lang'), language);
      assert.equal(await page.locator('#brandName').textContent(), language === 'ja' ? config.nameJa : config.name);
      assert.equal(await page.locator('.brand-name').evaluate(e => getComputedStyle(e).fontSize), initialFont);
      assert.equal(await page.locator('#languageButton').textContent(), language === 'ja' ? 'EN' : 'JA');
      assert.equal(await page.locator('#pickFiles').isVisible(), width <= 820);
      assert.equal(await page.locator('#pairPicker .drop-hint').isVisible(), width > 820);
      assert.equal(await page.locator('.local-badge').isVisible(), width > 820);
      assert.match(await page.locator('#sample').getAttribute('aria-label'),
        language==='ja'?/サンプルで試す.*キックフリップ.*オーリー/:/Try sample videos.*kickflip.*ollie/);
      assert.ok(await page.locator('#sample').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight),
        'sample visible without scrolling at '+width+'x'+height+' '+language);
      await checkChrome(page,language);
      await checkLayout(page, language + ' empty ' + width);
      await checkHelp(page, language);
    }

    if (width > height && height <= 510) {
      await page.setInputFiles('#videoInput', media.a);
      await page.locator('[data-slot=A][data-state=ready]').waitFor();
      await checkLayout(page, 'single landscape ' + width);
      const picker = page.locator('[data-slot=B] .slot-picker [data-pick]');
      assert.ok(await picker.evaluate(e => e.getBoundingClientRect().bottom <= innerHeight), 'second picker visible');
    }
    const longName = '長い名前の動画 - a very long name '.repeat(8);
    await load(page, [media.named('a', longName), media.named('b', longName)]);
    const layout = () => page.locator('#pair').getAttribute('data-placement');
    await checkLayout(page, 'loaded ' + width);
    // The portrait tablet and taller phones have room for two stacked 16:9
    // images. On a 320x568 phone the two columns leave more room for playback.
    const expectedLayout = width === 390 || width === 768 ? 'column' : 'row';
    assert.equal(await layout(), expectedLayout, 'auto orientation ' + width + 'x' + height);
    if (width > height && height <= 510) {
      for (const id of ['play', 'adjust', 'loopOptions']) {
        assert.ok(await page.locator('#' + id).evaluate(e => e.getBoundingClientRect().bottom <= innerHeight),
          id + ' visible when opening two videos in landscape');
      }
    }
    if (width === 390) {
      await page.tap('[data-slot=B] .speaker');
      assert.ok(await page.locator('[data-slot=A] video').evaluate(v => v.muted));
      await page.tap('[data-slot=A] .speaker');
      await page.tap('[data-slot=A] .media-stage');
      await eventually(async () => (await clocks(page)).every(t => t > .1), 'tap starts both');
      await page.tap('[data-slot=B] .media-stage');
      await eventually(() => page.locator('video').evaluateAll(vs => vs.every(v => v.paused)), 'either tap pauses');
    }
    await page.click('#adjust');
    await page.locator('.solo input').first().fill('2');
    await page.locator('.solo input').last().fill('1');
    await checkLayout(page, 'adjusting ' + width);
    if (width === 320) {
      const menu = page.locator('[data-slot=A] [data-popover-trigger]');
      await menu.click();
      await checkLayout(page, 'menu while aligning at 320px');
      assert.ok(await page.isVisible('[data-slot=A] [data-save-image]'));
      await page.keyboard.press('Escape');
      assert.ok(await page.isVisible('#align'), 'closing the menu must preserve alignment');
    }
    await page.click('#languageButton');
    assert.deepEqual(await clocks(page), [2,1], 'language preserved alignment draft');
    await page.click('#align');
    await checkLayout(page, 'aligned ' + width);
    const beforeLoop = await layout();
    const beforeY = await page.locator('#seek').evaluate(e => e.getBoundingClientRect().y + scrollY);
    await page.click('#loopOptions');
    await checkLayout(page, 'repeat editor ' + width);
    assert.equal(await layout(), beforeLoop, 'opening repeat must not rearrange the videos');
    const afterY = await page.locator('#seek').evaluate(e => e.getBoundingClientRect().y + scrollY);
    assert.ok(Math.abs(beforeY - afterY) <= 3, 'shared timeline moved after opening repeat on ' + width);
    if (width === 390 || width === 320) {
      assert.ok(await page.locator('#loopOut').evaluate(e=>e.getBoundingClientRect().bottom <= innerHeight), 'mark ends in the viewport');
      assert.ok(await page.locator('#loopOptions').evaluate(e=>e.getBoundingClientRect().bottom <= innerHeight), 'finish in the viewport');
    }
    for (const lang of ['ja','en']) {
      if (lang === 'en') await page.click('#languageButton');
      for (const mode of ['row', 'column', 'overlay', 'auto']) {
        await page.check('input[name="layout"][value="' + mode + '"]');
        if (mode !== 'auto') await eventually(async () => await layout() === mode, 'manual layout');
        const label = [width,lang,mode].join(' ');
        await checkLayout(page, label);
        if (mode === 'overlay') {
          const rects = await page.locator('.media-stage').evaluateAll(stages => stages.map(e => {
            const {x,y,width,height} = e.getBoundingClientRect();
            return [x,y,width,height];
          }));
          assert.deepEqual(rects[0], rects[1], 'one shared frame in ' + label);
          if (width > height && height <= 510) {
            await page.locator('#player').evaluate(e => e.scrollIntoView({block:'start',behavior:'instant'}));
            assert.ok(await page.locator('#play').evaluate(e => e.getBoundingClientRect().bottom <= innerHeight),
              'overlay playback fits landscape ' + label);
          }
          if (engine === 'chromium' && width === 390 && height === 844 && lang === 'ja') await checkPinch(page);
          await page.click('#frameOverlay');
          await checkLayout(page, label + ' frame');
          const colors = await page.locator('[data-target][aria-pressed=true]').evaluate(e => {
            const style = getComputedStyle(e);
            return [style.color, style.backgroundColor];
          });
          assert.notEqual(colors[0], colors[1], 'active layer must be legible');
          await page.click('#finishFrame');
          await page.locator('[data-popover-trigger]').first().click();
          await checkLayout(page,label + ' menu');
          await page.locator('[data-save-image]').first().click();
          await page.waitForSelector('#downloadImage:enabled');
          await checkLayout(page, label + ' export');
          assert.ok(await page.locator('#previewImage').evaluate(e => {
            const b = e.getBoundingClientRect();
            return b.width > 0 && b.height > 0 && b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight;
          }), 'preview fits ' + label);
          await page.click('#cancelImage');
        }
      }
    }
    await page.click('#loopOptions');
    assert.equal(await page.locator('#backToCue').isVisible(), true);
    assert.deepEqual(await clocks(page), [2,1]);
    await page.setInputFiles('.slot[data-slot="A"] [data-media]', media.tall);
    await eventually(() => page.locator('video').first().evaluate(v => v.videoHeight > v.videoWidth), 'portrait video');
    await checkLayout(page, 'mixed ' + width);
    await load(page, [media.tall, media.tall]);
    await eventually(async () => (await layout()) === 'row', 'two portrait videos side by side');
    assert.ok(await page.locator('video').evaluateAll(vs => vs.every(v => getComputedStyle(v).objectFit === 'contain')));
    await checkLayout(page, 'portrait ' + width);
    await page.click('#swap');
    assert.equal(await page.locator('.slot[data-slot="B"]').evaluate(e => getComputedStyle(e).order), '0');
    assert.equal(await page.locator('.slot[data-slot="A"] video').evaluate(v => v.muted), false);
    await page.reload();
    await page.locator('#pickVideos').waitFor();
    assert.equal(await page.locator('video').count(), 0);
    assert.equal(await page.locator('#backToCue').isVisible(), false);
    verify();
    console.log(engine, width, height, 'JA/EN, help, layouts, overlay, PNG dialog and video replacement passed');
  } finally { await page.close(); }
}

(async () => {
  const browser = await launch();
  try {
    for (const [w,h] of [[320,568],[390,664],[390,844],[568,320],[740,360],[768,1024],[820,800],[821,800],[844,390],[1360,900]]) await exerciseLayout(browser,w,h);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
