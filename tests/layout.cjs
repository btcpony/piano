// Run with Playwright and Chrome installed: node tests/layout.cjs
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(5000);
    await page.goto(pathToFileURL("index.html").href);
    await page.waitForFunction(() => current);
    assert.equal(await page.inputValue("#layoutMode"), "degree");
    await page.selectOption("#tonicChoice", "2");
    await page.click("#fullSheet");
    assert(await page.locator(".measure small").count());
    await page.click("#closeBtn");
    await page.selectOption("#layoutMode", "pitch");
    await page.reload();
    await page.waitForFunction(() => current);
    assert.equal(await page.inputValue("#layoutMode"), "pitch");
    assert.equal(await page.inputValue("#tonicChoice"), "2");
    await page.selectOption("#layoutMode", "degree");
    await page.selectOption("#tonicChoice", "auto");
    await page.click("#free");
    for (const key of ["0", "O"]) {
      await page.keyboard.press(key.toLowerCase());
      assert((await page.innerText("#hint")).endsWith(key));
      const cap = page.locator(".cap.lit").filter({ hasText: new RegExp("^" + key) });
      assert.match(await cap.evaluate(el => getComputedStyle(el).fontFamily), /KeyZero/);
    }
    await page.keyboard.press("d");
    assert.match(await page.innerText("#hint"), /D/);
    await page.click("#free");
    for (const kind of ["degree", "pitch"]) {
      await page.selectOption("#layoutMode", kind);
      const totals = await page.evaluate(() => {
        const capsBefore = board.querySelectorAll(".cap");
        const labels = Array.from(capsBefore, b => b.textContent).join("|");
        let groups = 0, notesPlayed = 0;
        for (const s of library) {
          const original = s.events.map(e => e.notes.map(n => [n.p,n.d,n.t]));
          choose(s);
          if (Array.from(board.querySelectorAll(".cap"), b => b.textContent).join("|") !== labels)
            throw Error("Keyboard changed");
          const before = JSON.stringify(events.map(e => e.notes.map(n => n.key)));
          if (!part.disabled) {
            part.selectedIndex = 1;
            part.onchange();
            part.value = "both";
            part.onchange();
            if (before !== JSON.stringify(events.map(e => e.notes.map(n => n.key))))
              throw Error("Part changed the layout");
          }
          const saved = { draw, ring, animate: notes.animate };
          try {
            // Exercise the real two-hand cursor without rendering thousands of frames.
            draw = () => {};
            notes.animate = () => {};
            ring = () => notesPlayed++;
            const expected = events.reduce((total,e) => total + e.notes.length, 0);
            const initial = notesPlayed;
            for (const [j,e] of events.entries()) {
              for (const key of new Set(e.notes.map(n => n.key))) press(key);
              if (i !== j + 1) throw Error("Stalled at group " + j);
              groups++;
            }
            if (notesPlayed - initial !== expected) throw Error("Dropped notes");
            if (JSON.stringify(original) !== JSON.stringify(s.events.map(e => e.notes.map(n => [n.p,n.d,n.t]))))
              throw Error("Source changed");
          } finally {
            draw = saved.draw;
            ring = saved.ring;
            notes.animate = saved.animate;
          }
        }
        return { songs: library.length, groups, notesPlayed };
      });
      console.log(kind, totals);
    }
    for (const format of ["current", "split", "legacy"]) {
      await page.click("#imp");
      await page.selectOption("#textLayout", format);
      await page.fill("#paste", "D K");
      await page.click("#convert");
      assert.equal(await page.evaluate(() => events.length), 2);
      if (format === "current") {
        await page.keyboard.press("d");
        await page.keyboard.press("k");
        assert.equal(await page.evaluate(() => i), 2);
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
