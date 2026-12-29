// Run with Playwright and Chrome installed: node tests/background.cjs
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");

(async () => {
  const fs = require("node:fs");
  const profile = fs.mkdtempSync(require("node:path").join(require("node:os").tmpdir(), "piano-test-"));
  const chrome = require("node:child_process").spawn(process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
    "--headless=new", "--user-data-dir=" + profile, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--mute-audio", "about:blank"
  ], {stdio:["ignore","ignore","pipe"]});
  try {
    const lines = require("node:readline").createInterface({input:chrome.stderr});
    for await (const line of lines) {
      if (line.includes("DevTools listening on")) {
        const browser = await chromium.connectOverCDP(line.split(" ").at(-1), {noDefaults:true});
        await check(browser.contexts()[0]);
        await browser.close();
        return;
      }
    }
    throw new Error("Chrome did not start");
  } finally {
    if (chrome.exitCode === null && chrome.signalCode === null) {
      chrome.kill();
      await require("node:events").once(chrome, "exit");
    }
    fs.rmSync(profile,{recursive:true,force:true});
  }
})();
async function check(context) {
  const page = await context.newPage();
  await page.goto(pathToFileURL("index.html").href);
  await page.waitForFunction(() => current);
  await page.evaluate(() => choose(builtins[0]));
  await page.click("#auto");
  await page.evaluate(() => {
    const meter = ctx.createAnalyser();
    bus.connect(meter);
    window.hasAudio = () => {
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      return samples.some(v => Math.abs(v) > 0.001);
    };
  });
  const session = await context.newCDPSession(page);
  await session.send("Emulation.setFocusEmulationEnabled", { enabled: false });
  const other = await page.context().newPage();
  await other.goto("about:blank");
  await other.bringToFront();
  await page.waitForFunction(() => document.hidden, null, { polling: 100, timeout: 3000 });
  assert(await page.evaluate(() => running), "Demo paused on blur");
  const initialClock = await page.evaluate(() => clock);
  await page.waitForTimeout(3000);
  await page.waitForFunction(() => document.hidden && i > 0 && hasAudio(), null, { polling: 80, timeout: 2000 });
  await page.bringToFront();
  await page.waitForTimeout(150);
  assert(await page.evaluate(start => i > 0 && clock - start > 2800 && running, initialClock));
  await page.click("#play");
  await other.bringToFront();
  await page.waitForTimeout(1200);
  assert(await page.evaluate(() => !running && !hasAudio()));
  await page.bringToFront();
  await page.click("#beat");
  await other.bringToFront();
  assert(await page.evaluate(() => !running));
  console.log("Background demo, progress, manual pause and practice blur passed");
}
