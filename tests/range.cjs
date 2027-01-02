const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(pathToFileURL("index.html").href);
    await page.waitForFunction(() => current);
    await page.evaluate(() => {
      const piece = library.find(s => s.title === "梦中的婚礼");
      loadSong(piece || {
        title: "Practice test", hands: true,
        events: Array.from({ length: 12 }, (_, j) => ({
          t: j * 500, notes: [0, 1].map(tr => ({
            tr, p: 48 + tr * 12, d: 200, v: 0.5, bar: 1 + Math.floor(j / 3),
          })),
        })),
      });
    });
    console.log(await page.evaluate(() => [current.title, measures.length, part.options.length, document.body.scrollHeight, innerHeight]));
    const span = () => page.evaluate(() => [...new Set(events.map(e => e.notes[0].bar))]);
    const bars = await span();
    assert(bars.length > 3);
    assert.deepEqual(await page.evaluate(() => ["Z","D","T","N","K","P"].map(key => {
      const el = caps.get(key).querySelector("bdi");
      return (el.dataset.dots?.length || 0) * (el.className === "below" ? -1 : 1);
    })), [-2,-1,0,0,1,2]);
    await page.click("#singleBar");
    await page.click("#joinNext");
    assert.deepEqual(await span(), bars.slice(0, 2));
    await page.click("#singleBar");
    assert.deepEqual(await span(), bars.slice(0, 1));
    assert(await page.evaluate(() => repeat));
    await page.keyboard.press("BracketRight");
    assert.deepEqual(await span(), bars.slice(1, 2));
    await page.selectOption("#rangeB", String(bars[3]));
    assert.deepEqual(await span(), bars.slice(1, 4));
    await page.evaluate(() => seek(1));
    await page.keyboard.press("Backspace");
    assert(await page.evaluate(() => i === 0 && running && !playedNotes.size));
    await page.evaluate(() => {
      for (const event of events.slice()) for (const n of event.notes) press(n.key);
    });
    assert(await page.evaluate(() => i === 0 && running && !playedNotes.size));
    await page.click("#fullSheet");
    assert.equal(await page.locator(".measure").count(), bars.length);
    await page.locator(".practiceBar").first().click();
    assert.deepEqual(await span(), bars.slice(0, 1));
    await page.selectOption("#part", "1");
    assert.deepEqual(await span(), bars.slice(0, 1));
    assert(await page.evaluate(() => score.children.length === events.length));
    await page.click("#language");
    await page.click("#auto");
    await page.evaluate(() => {
      if (events[0].notes[0].barStart != null && clock >= events[0].t)
        throw Error("Missing lead-in");
      seek(events.length - 1);
      clock = events[i].t;
    });
    await page.waitForFunction(() => running && i === 0 && voices.length > 0);
    await page.click("#learn");
    await page.selectOption("#part", "both");
    await page.keyboard.press("BracketRight");
    await page.keyboard.press("BracketLeft");
    assert.deepEqual(await span(), bars.slice(0, 1));
    await page.click("#loop");
    assert.equal(await page.evaluate(() => repeat), false);
    await page.evaluate(() => {
      for (const e of events) for (const n of e.notes) press(n.key);
    });
    assert(await page.evaluate(() => !running && i === events.length));
    await page.keyboard.press("Backspace");
    assert(await page.evaluate(() => running && i === 0));
    await page.click("#wholeSong");
    assert.deepEqual(await span(), bars);
    assert.equal(await page.evaluate(() => repeat), false);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
