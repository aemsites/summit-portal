/** Run against the local booth fixture server with BEI_PREVIEW_CONTENT set. */
export default async function verifyBeiTouchscreen(page, base) {
  if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) {
    throw new Error('The touchscreen check requires the local report fixtures.');
  }
  await page.setViewportSize({ width: 976, height: 1732 });
  await page.goto(`${base}/booth?touchscreen=1`);
  const frame = page.frameLocator('#booth-screen');
  await frame.getByRole('button', { name: 'Browse Industry Reports' }).tap();
  await frame.getByRole('button', { name: 'Automotive Carvelo' }).tap();

  const report = frame.locator('html.booth-report-active:not(.booth-report-pending) .bx-page');
  await report.waitFor();
  const coverFits = await report.evaluate((main) => {
    const { clientWidth, scrollWidth } = document.documentElement;
    const cover = main.querySelector('.bx-cover').getBoundingClientRect();
    const evidence = main.querySelector('#agents [data-drawer]').getBoundingClientRect();
    return cover.width >= clientWidth * 0.9 && scrollWidth === clientWidth && evidence.height >= 96;
  });
  if (!coverFits) throw new Error('The report is too small or overflows the portrait touchscreen.');

  if (await frame.getByRole('navigation', { name: 'Report sections' }).isVisible()) {
    throw new Error('The booth presents a separate report menu.');
  }
  if (!(await frame.locator('.bei-goals .he-legend').isVisible())) {
    throw new Error('The goal legend is missing from the booth findings.');
  }
  await frame.locator('.bei-goals a[href="#agents"]').tap();
  await frame.locator('#agents [data-drawer]').first().tap();
  const drawer = frame.locator('dialog[open]');
  await drawer.getByRole('button', { name: 'Close', exact: true }).tap();
  const bottomFits = await report.evaluate((main) => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    const last = main.querySelector('#next-steps').getBoundingClientRect();
    const bar = document.getElementById('booth-return').getBoundingClientRect();
    return window.scrollY > window.innerHeight && last.bottom <= bar.top + 1
      && bar.bottom <= window.innerHeight;
  });
  if (!bottomFits) throw new Error('The last report section does not fit above the booth controls.');

  await frame.getByRole('link', { name: 'Change industry', exact: true }).tap();
  await frame.getByRole('heading', { name: 'Choose an industry.' }).waitFor();
}
