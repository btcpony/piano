// UI
let leadGain;
function mix() {
  leadNum.textContent = leadVol.value + "%";
  if (ctx) leadGain.gain.value = leadVol.value / 100;
}
leadVol.oninput = mix;
const modes = [learn, beat, auto],
  byKey = new Map([...full].map(([p, k]) => [k, p]));
let freestyle = false,
  current,
  events,
  positions,
  i,
  mode = 0,
  running = true,
  rate = 1,
  repeat = false,
  mute = false,
  ctx,
  bus,
  wave,
  clock = 0,
  last = 0,
  voices = [],
  buttons = new Map();
let map, physical, root;
const layoutMode = document.getElementById("layoutMode");
const tonicChoice = document.getElementById("tonicChoice");
try {
  if (localStorage.getItem("piano-layout") === "pitch") layoutMode.value = "pitch";
} catch {}
function addStudyLabels(detail, list) {
  list.forEach((n, j) => {
    if (j) detail.append(" + ");
    if (layoutMode.value === "pitch") return detail.append(pitchName(n.p));
    const numeral = document.createElement("bdi");
    numeral.textContent = n.degree;
    if (n.octave) {
      numeral.dataset.dots = "•".repeat(Math.abs(n.octave));
      numeral.className = n.octave > 0 ? "above" : "below";
    }
    numeral.title = pitchName(n.p) + " · " + keyLabel(n);
    detail.append(numeral);
  });
}
function barSummary(group) {
  const n = group.notes[0];
  if (!n.meter) return "";
  const left = group.counts[0], right = group.counts[1];
  const rest = group.t - n.barStart;
  const lead = rest > 12 ? localize(" · first entry at ", " · 首音在小节开始后 ") + (rest / 1000 / rate).toFixed(2) + " s" : "";
  return n.meter + localize(" · L " + left + " / R " + right, " · 左手 " + left + " 音 / 右手 " + right + " 音") + lead;
}
function setupTonic(s) {
  tonicChoice.replaceChildren(new Option("", "auto"));
  pitchNames.forEach((name, j) => tonicChoice.add(new Option(name, String(j))));
  try {
    if (s.id) s.override ??= localStorage.getItem("piano-tonic-" + s.id);
  } catch {}
  tonicChoice.value = s.override || "auto";
  if (tonicChoice.selectedIndex < 0) tonicChoice.value = "auto";
}
function refreshLayout() {
  const fixed = layoutMode.value === "pitch";
  tonicChoice.options[0].textContent = localize("Auto ", "自动 ") + pitchNames[current.tonic ?? 0];
  document.getElementById("tonicLabel").hidden = fixed;
  root = layoutRoot(layoutMode.value, tonicChoice.value === "auto" ? current.tonic ?? 0 : +tonicChoice.value);
  physical = keyboard(root);
  makeBoard();
}
layoutMode.onchange = tonicChoice.onchange = () => {
  current.override = tonicChoice.value;
  try {
    localStorage.setItem("piano-layout", layoutMode.value);
    if (current.id) localStorage.setItem("piano-tonic-" + current.id, current.override);
  } catch {}
  build();
  seek(i);
};
let fullEvents, measures, selection = null;
const practice = document.getElementById("practice");
const [rangeA, rangeB] = practice.querySelectorAll("select");
function inRange(e) {
  return e.measure >= selection.start && e.measure <= selection.end;
}
function updatePractice() {
  const number = (events[i] || events.at(-1))?.measure;
  practice.hidden = freestyle || !number;
  if (practice.hidden) return;
  const measured = !!fullEvents[0].notes[0].bar;
  document.getElementById("where").textContent = measured
    ? localize("Bar " + number, "第 " + number + " 小节")
    : localize("Group " + number, "第 " + number + " 组");
  singleBar.textContent = measured ? localize("Practice this bar", "练这一节") : localize("Practice group", "练这一组");
  prevBar.textContent = localize("[ Previous", measured ? "[ 上一节" : "[ 上一组");
  nextBar.textContent = localize("Next ]", measured ? "下一节 ]" : "下一组 ]");
  prevBar.disabled = number === measures[0];
  nextBar.disabled = number === measures.at(-1);
  wholeSong.disabled = !selection;
  const first = events[(events[i] || events.at(-1)).first];
  barInfo.textContent = barSummary(first);
  joinNext.hidden = !measured || nextBar.disabled || (selection && selection.start !== selection.end);
  rangeA.value = events[0].measure;
  rangeB.value = events.at(-1).measure;
  singleBar.classList.toggle("on", !!selection && rangeA.value === rangeB.value);
}
function practiceRange(start, end = start) {
  selection = start == null ? null : { start, end };
  setLoop(!!selection);
  running = true;
  build();
  seek(0);
}
function stepMeasure(delta) {
  const number = (events[i] || events.at(-1)).measure;
  const target = measures[measures.indexOf(number) + delta];
  if (target != null) practiceRange(target);
}
prevBar.onclick = () => stepMeasure(-1);
nextBar.onclick = () => stepMeasure(1);
singleBar.onclick = () => stepMeasure(0);
joinNext.onclick = () => {
  const number = (events[i] || events.at(-1)).measure;
  practiceRange(number, measures[measures.indexOf(number) + 1]);
};
wholeSong.onclick = () => practiceRange(null);
rangeA.onchange = () => practiceRange(+rangeA.value, Math.max(+rangeA.value, +rangeB.value));
rangeB.onchange = () => practiceRange(Math.min(+rangeA.value, +rangeB.value), +rangeB.value);

function assignKeys() {
  const notes = current.events.flatMap((e) => e.notes);
  let tracks = new Map();
  for (let n of notes)
    if (n.tr != null) {
      let a = tracks.get(n.tr) || [0, 0];
      a[0] += n.p;
      a[1]++;
      tracks.set(n.tr, a);
    }
  let low = [...tracks].sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])[0]?.[0];
  for (let n of notes)
    n.side = n.inputSide ?? (current.hands
        ? +(n.tr === 1)
        : tracks.size > 1
          ? +(n.tr !== low)
          : n.back
            ? 0
            : +(n.p >= 60));
  for (const n of notes) Object.assign(n, binding(n.p, n.side, root));
  const counts = new Map();
  for (const n of notes) {
    if (!counts.has(n.bar)) counts.set(n.bar, [0, 0]);
    counts.get(n.bar)[n.side]++;
  }
  fullEvents = [];
  for (const group of current.events) {
    const selected = group.notes.filter(
      (n) => part.value === "both" || String(n.tr) === part.value,
    );
    const notes = [...new Map(selected.map((n) => [n.side * 128 + n.p, n])).values()].sort(
      (a, b) => a.side - b.side || a.p - b.p,
    );

    if (notes.length) fullEvents.push({
      t: group.t, notes, target: notes[0].p, counts: counts.get(notes[0].bar),
      measure: notes[0].bar || 1 + Math.floor(fullEvents.length / 16),
    });
  }
  measures = [...new Set(fullEvents.map(e => e.measure))];
  if (selection && !fullEvents.some(inRange)) {
    selection = null;
    setLoop(false);
  }
  events = selection ? fullEvents.filter(inRange) : fullEvents;
  // The strip follows bar lines even when a hand has fewer attacks.
  for (let j = 0; j < events.length;) {
    const first = j;
    while (events[j]?.measure === events[first].measure) j++;
    for (let k = first; k < j; k++) {
      events[k].first = first;
      events[k].end = j;
    }
  }
  for (const select of [rangeA, rangeB])
    select.replaceChildren(...measures.map(n => new Option(n, n)));
  map = new Map();
  for (const e of events) for (const n of e.notes) map.set(n.p, n.key);
}
const label = (e) => e.notes.map(keyLabel).join("+");
const caps = new Map();
function makeBoard() {
  board.innerHTML = "";
  for (let h of [0, 1]) {
    let area = document.createElement("div");
    area.className = "hand h" + h;
    let title = document.createElement("strong");
    title.textContent = h ? localize("Right hand", "右手") : localize("Left hand", "左手");
    let prompt = document.createElement("span");
    prompt.id = "next" + h;
    title.append(prompt);
    area.append(title);
    let block = document.createElement("div");
    for (let r = 0; r < 4; r++) {
      let row = document.createElement("div");
      row.style.paddingLeft = [0, 7, 12, 25][r] + "px";
      for (let k of halves[h].slice(r * 5, r * 5 + 5)) {
        let b = document.createElement("button");
        b.textContent = k;
        const detail = document.createElement("small");
        const p = physical.get(k);
        addStudyLabels(detail, [{ p, ...binding(p, h, root) }]);
        b.title = k + " · " + pitchName(p);
        b.append(detail);
        b.className = "cap";
        if (k === "F" || k === "J") b.classList.add("anchor");
        b.onpointerdown = (e) => {
          e.preventDefault();
          const expected = freestyle ? [] : mode ? events[i]?.notes || [] : handNotes(h);
          const shifted = expected.some(n => n.key === "⇧" + k && !struck.has(n.key));
          const plain = expected.some(n => n.key === k && !struck.has(n.key));
          press((e.shiftKey || (shifted && !plain) ? "⇧" : "") + k);
        };
        caps.set(k, b);
        row.append(b);
      }
      block.append(row);
    }
    area.append(block);
    board.append(area);
  }
}
const struck = new Set(),
  playedNotes = new Set(),
  cursor = [0, 0];
function remaining(j) {
  return events[j]?.notes.filter((n) => !playedNotes.has(n)) || [];
}
function handNotes(h) {
  return remaining(cursor[h]).filter((n) => n.side === h);
}
function locate(h) {
  while (cursor[h] < events.length && !handNotes(h).length) cursor[h]++;
}
function updateHands() {
  for (let h = 0; h < 2; h++) {
    let prompt = document.getElementById("next" + h);
    prompt.textContent =
      mode || freestyle
        ? ""
        : handNotes(h)
            .map(keyLabel)
            .join("+");
  }
}
function manualPress(k) {
  let side = +halves[1].includes(k.at(-1));
  let options = handNotes(side);
  let finger = options.find((n) => n.key === k);
  if (!finger && k.startsWith("⇧")) finger = options.find((n) => n.key === k.slice(1));
  if (!finger) {
    hint.textContent = options.length
      ? (side ? localize("Right hand", "右手") : localize("Left hand", "左手")) + localize(" · Next: ", "下一组按 ") + options.map(keyLabel).join("+")
      : localize("This hand is done", "这只手已完成");
    return;
  }
  for (const n of options.filter(n => n.key === finger.key)) {
    ring(n);
    playedNotes.add(n);
  }
  locate(side);
  let prev = i;
  i = Math.min(...cursor);
  if (i === events.length) {
    if (repeat) {
      seek(0, true);
      return;
    }
    running = false;
  }
  clock = events[i]?.t ?? clock;
  draw();
  if (i > prev && events[i])
    notes.animate([{ transform: "translateY(-64px)" }, { transform: "translateY(0)" }], {
      duration: 105,
    });
}
function marks() {
  updateHands();
  for (let b of caps.values()) b.classList.remove("lit", "upcoming");
  if (!mode && !freestyle)
    for (let n of [...handNotes(0), ...handNotes(1)])
      caps.get(n.key?.at(-1))?.classList.add("upcoming");
  if (!freestyle && events[i])
    for (let n of mode ? events[i].notes : remaining(i)) {
      if (n.key && !struck.has(n.key)) caps.get(n.key.at(-1))?.classList.add("lit");
    }
}
function description(unsupported) {
  return unsupported ? localize("Too many simultaneous keys · Try one part or Demo", "同时按键过多 · 可选单个声部或自动示范") : current.source;
}
function build() {
  refreshLayout();
  assignKeys();

  let played = new Set(events.flatMap((e) => e.notes.map((n) => n.p)));
  let unsupported = events.some((e) => e.notes.some((n) => !n.key));
  renderKeys(played);
  song.textContent = current.title;
  desc.textContent = description(unsupported);
  if (unsupported) running = false;
  play.disabled = reset.disabled = learn.disabled = beat.disabled = unsupported;
  bar.max = events.length;
}
function renderKeys(played) {
  let lo = Math.min(36, ...played), hi = Math.max(96, ...played);
  if (black(lo)) lo--;
  if (black(hi)) hi++;
  let total = 0;
  for (let p = lo; p <= hi; p++) if (!black(p)) total++;
  positions = new Map();
  buttons.clear();
  keys.innerHTML = "";
  let w = 100 / total,
    j = 0;
  document.querySelector(".track").style.setProperty("--grid", w + "%");
  for (let p = lo; p <= hi; p++) {
    let dark = black(p),
      b = document.createElement("button"),
      x = (dark ? j : j++ + 0.5) * w;
    positions.set(p, x);
    b.className = dark ? "black" : "white";
    b.textContent = map.get(p) || "";
    b.title = pitchName(p);
    b.classList.toggle("spare", !played.has(p));
    if (dark) {
      b.style.left = x + "%";
      b.style.width = w * 0.73 + "%";
    }
    const playKey = () => {
      if (freestyle) return ring({ p, d: 1000, v: 0.86 });
      const expected = mode ? events[i]?.notes : [...handNotes(0), ...handNotes(1)];
      const match = expected?.find(n => n.p === p);
      if (match) press(match.key);
    };
    b.onpointerdown = (ev) => {
      ev.preventDefault();
      playKey();
    };
    b.onclick = (ev) => {
      if (!ev.detail) playKey();
    };
    buttons.set(p, b);
    keys.append(b);
  }
}
function draw() {
  updatePractice();
  let e = events[i];
  hint.textContent = !e
    ? localize("✓ Practice complete", "✓ 练习结束")
    : !running
      ? play.disabled
        ? localize("Choose a part or Demo", "请选择声部或自动示范")
        : localize("Press Space to resume", "空格继续")
      : !mode
        ? localize("Press ", "当前按 ") +
          remaining(i)
            .map(keyLabel)
            .join("+")
        : mode === 1
          ? localize("Play at the orange line", "跟着橙线弹")
          : localize("Demo playing", "自动示范中");
  marks();
  if (!freestyle)
    buttons.forEach((b, p) => {
      let n = (mode ? e?.notes : remaining(i))?.find((n) => n.p === p);
      b.textContent = n?.key || map.get(p) || "";
      if (!mode) b.classList.toggle("active", !!n && !struck.has(n.key));
    });
  play.textContent = !e ? localize("Play again", "再来一次") : running ? localize("Pause", "暂停") : localize("Resume", "继续");
  bar.value = i;
  count.textContent = i + " / " + events.length;
  modes.forEach((b, j) => b.classList.toggle("on", mode === j));
  notes.innerHTML = "";
  const active = e || events.at(-1);
  const start = active?.first ?? 0;
  score.innerHTML = "";
  for (let j = start; j < active?.end; j++) {
    let b = document.createElement("button");
    b.textContent =
      !mode && j >= i && remaining(j).length
        ? remaining(j)
            .map(keyLabel)
            .join("+")
        : label(events[j]);
    const detail = document.createElement("small");
    addStudyLabels(detail, !mode && j >= i && remaining(j).length ? remaining(j) : events[j].notes);
    b.append(detail);
    b.className = j < i || (!mode && !remaining(j).length) ? "done" : j === i ? "cur" : "";
    b.onclick = () => seek(j);
    score.append(b);
  }
  const selected = score.querySelector(".cur");
  if (selected && (selected.offsetLeft < score.scrollLeft || selected.offsetLeft + selected.offsetWidth > score.scrollLeft + score.clientWidth))
    score.scrollLeft = selected.offsetLeft - score.clientWidth / 3;
  if (!e) return;
  for (let j = i; j < Math.min(events.length, i + 18); j++) {
    let a = events[j];
    for (let finger of a.notes) {
      if (!mode && playedNotes.has(finger)) continue;
      let x = positions.get(finger.p);
      if (x === undefined) continue;
      let b = document.createElement("div");
      b.className = "note " + (i === j ? "now" : "");
      b.classList.add("h" + finger.side);
      b.textContent = keyLabel(finger);
      b.title = pitchName(finger.p);
      const detail = document.createElement("small");
      addStudyLabels(detail, [finger]);
      b.append(detail);
      b.style.left = x + "%";
      b.style.width = Math.min(6, 95 / [...positions.keys()].filter((p) => !black(p)).length) + "%";
      b.style.bottom = (mode ? (a.t - e.t) * 0.27 : 64 * (j - i)) + "px";
      notes.append(b);
    }
  }
  move();
}
function move() {
  if (mode && running && i === 0 && events[i] && clock < events[i].t && events[i].t > events[i].notes[0].barStart) {
    const seconds = ((events[i].t - clock) / rate / 1000).toFixed(1);
    hint.textContent = localize("First note in " + seconds + " s", "距首音 " + seconds + " 秒");
  }
  notes.style.transform =
    "translateY(" + (mode && events[i] ? (clock - events[i].t) * 0.27 : 0) + "px)";
}
function seek(j, looping = false) {
  if (!looping) stop();
  struck.clear();
  playedNotes.clear();
  cursor.fill(j);
  locate(0);
  locate(1);
  i = j;
  const first = events[j]?.notes[0];
  const start = j === 0 && mode ? first?.barStart : undefined;
  clock = (start ?? events[j]?.t ?? 0) - (mode ? 780 : 0);
  if (looping && mode && start != null) {
    const tail = events.at(-1);
    clock = start - Math.max(0, tail.notes[0].barEnd - tail.t);
  }
  last = performance.now();
  draw();
  syncPlayback();
}
function loadSong(s) {
  if (selection) setLoop(false);
  selection = null;
  current = s;
  setupTonic(s);
  mode = 0;
  running = true;
  fillParts(s);
  build();
  seek(0);
}
function fillParts(s, selected = "both") {
  let ids = [...new Set(s.events.flatMap((e) => e.notes.map((n) => n.tr)))]
    .filter(Number.isInteger)
    .sort((a, b) => a - b);
  part.replaceChildren(new Option(localize("Both hands", "双手全弹"), "both"));
  if (ids.length > 1)
    for (let id of ids)
      part.add(
        new Option(
          s.hands ? (id === 1 ? localize("Right hand only", "只练右手") : localize("Left hand only", "只练左手")) : localize("Track ", "只练音轨 ") + (ids.indexOf(id) + 1),
          String(id),
        ),
      );
  part.value = selected;
  part.disabled = ids.length < 2;
}
part.onchange = () => {
  mode = 0;
  running = true;
  build();
  seek(0);
};
function next() {
  struck.clear();
  i++;
  if (i === events.length) {
    if (repeat) {
      seek(0, true);
      return;
    } else running = false;
  }
  draw();
}
function press(k) {
  if (freestyle) {
    let p = physical.get(k);
    if (p !== undefined) {
      ring({ p, d: 1000, v: 0.86 });
      let cap = caps.get(k.at(-1));
      cap.classList.add("lit");
      clearTimeout(cap.timeout);
      cap.timeout = setTimeout(() => cap.classList.remove("lit"), 320);
      hint.textContent = localize("Free Play · ", "自由弹　·　") + k;
    }
    return;
  }
  if (!k || !running || mode === 2 || !events[i]) return;
  if (!mode) return manualPress(k);
  let e = events[i];
  if (k.startsWith("⇧") && !e.notes.some(n => n.key === k)) k = k.slice(1);
  let finger = e.notes.find((n) => n.key === k);
  if (!finger) {
    hint.textContent = localize("Try again · Find ", "再试一次　·　找 ") + label(e);
    return;
  }
  if (struck.has(k)) return;
  if (mode === 1 && e.t - clock > 160) {
    hint.textContent = localize("Wait until the notes reach the orange line", "稍等，靠近橙线再按");
    return;
  }

  e.notes.filter(n => n.key === k).forEach(ring);
  struck.add(k);
  marks();
  if (e.notes.some(n => !struck.has(n.key))) {
    hint.textContent = localize("Also press ", "还需按 ") + keyLabel(e.notes.find((n) => !struck.has(n.key)));
    return;
  }
  hint.textContent = localize("✓ Correct", "✓ 按对了");
}
// Hidden tabs can suspend animation frames and batch timers. Queue sound
// ahead on the audio clock, without rendering each offscreen key press.
let backgroundTimer, audioOrigin, queued;
function cancelBackground() {
  clearTimeout(backgroundTimer);
  backgroundTimer = null;
}
function updateBackground() {
  cancelBackground();
  const now = ctx.currentTime;
  clock = (now - audioOrigin) * 1000 * rate;
  while (events[i] && events[i].t <= clock) i++;
  if (!events[i]) {
    if (repeat) return seek(0, true);
    running = false;
  }
  if (!document.hidden || !running) {
    // The animation loop takes over again. Keep already sounding notes.
    for (const voice of voices) if (voice.startTime > now) voice.stop();
    last = performance.now();
    draw();
    return;
  }
  queued = Math.max(i, queued);
  while (events[queued] && !mute) {
    const time = audioOrigin + events[queued].t / (1000 * rate);
    if (time > now + 2) break;
    for (const note of events[queued++].notes) playTone(note, time);
  }
  backgroundTimer = setTimeout(updateBackground, 250);
}
function syncPlayback() {
  if (backgroundTimer) return updateBackground();
  if (document.hidden && mode === 2 && running && events[i]) {
    audioOrigin = ctx.currentTime - clock / (1000 * rate);
    queued = i;
    updateBackground();
  }
}
document.addEventListener("visibilitychange", syncPlayback);
function tick(n) {
  if (!backgroundTimer && mode && running && !freestyle && events[i]) {
    clock += Math.min(100, Math.max(0, n - last)) * rate;
    while (running && events[i] && clock >= events[i].t) {
      if (mode === 2) events[i].notes.forEach(ring);
      next();
    }
    move();
  }
  last = n;
  requestAnimationFrame(tick);
}
modes.forEach(
  (b, j) =>
    (b.onclick = () => {
      init();
      play.disabled = reset.disabled = false;
      mode = j;
      running = true;
      seek(i === events.length ? 0 : i);
    }),
);
reset.onclick = () => {
  init();
  running = true;
  seek(0);
};
play.onclick = () => {
  init();
  if (i === events.length) return reset.click();
  running = !running;
  if (!running) stop();
  last = performance.now();
  draw();
  syncPlayback();
};
bar.oninput = () => seek(+bar.value);
speed.onclick = () => {
  rate = rate === 1 ? 0.5 : rate + 0.25;
  speed.textContent = rate + "×";
  updatePractice();
};
loop.onclick = () => setLoop(!repeat);
function setLoop(enabled) {
  repeat = enabled;
  loop.classList.toggle("on", repeat);
  loop.textContent = localize("Loop ", "循环　") + (repeat ? localize("on", "开") : localize("off", "关"));
}
sound.onclick = () => {
  mute = !mute;
  if (mute) stop();
  sound.textContent = localize("Sound ", "声音　") + (mute ? localize("off", "关") : localize("on", "开"));
  draw();
};
const punctuation = { Semicolon: ";", Comma: ",", Period: ".", Slash: "/" };
document.onkeydown = (e) => {
  if (modal.open || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (!freestyle && current && ["Backspace", "BracketLeft", "BracketRight"].includes(e.code)) {
    e.preventDefault();
    if (e.code === "Backspace") reset.click();
    else if (!practice.hidden) (e.code === "BracketLeft" ? prevBar : nextBar).click();
    return;
  }
  if (e.code === "Space") {
    e.preventDefault();
    if (!freestyle) play.click();
    return;
  }
  let k = punctuation[e.code] || (/^(Key[A-Z]|Digit[0-9])$/.test(e.code) ? e.code.at(-1) : null);
  if (k) {
    e.preventDefault();
    press((e.shiftKey ? "⇧" : "") + k);
  }
};
window.onblur = () => {
  if (running && mode === 1) {
    running = false;
    stop();
    draw();
  }
};
function show(html) {
  if (freestyle) free.click();
  running = false;
  stop();
  draw();
  bodyText.innerHTML = html;
  modal.showModal();
}
closeBtn.onclick = () => modal.close();
catalog.onclick = () => {
  show("");
  renderCatalog();
  refresh();
};
fullSheet.onclick = sheetView;
modal.onclose = () => modal.classList.remove("sheet");
help.onclick = () =>
  show(
    localize(
      `<h2>Start on the home row</h2>
<p>Rest your left fingers on A S D F and your right fingers on J K L ;. Feel for the bumps on F and J with your index fingers. Green marks the left hand and purple marks the right. The keyboard below lights up your next keys.</p>
<p>Play both hands by default, including the intro and chords. Press keys joined by + together. Selecting one hand mutes the other. In Wait for Me, you can play the hands together or one at a time. Correct notes disappear immediately. Your position stays at the first unfinished group.</p>
<p>Press Backspace to restart, [ / ] to change bars. Space to pause or resume. Click a key label in the score to jump there. ⇧ means Shift.</p>
<p>Rows rise from bottom to top. T and N share the undotted 1. Each dot above raises an octave, each below lowers one, C3 and C5 in Fixed do. Shift raises a semitone. ↑ and ↓ indicate automatic octave changes. Choose 1 manually if the detected key is incorrect. For MIDI without hand labels, the track with the lowest average pitch goes to the left hand. Single tracks split at middle C. Free Play uses the same keys. You can import text with the older layout.</p>`,
      "<h2>手放在打字的位置</h2><p>左手小指到食指放 A S D F，右手食指到小指放 J K L ;。用 F 和 J 的凸点定位。绿色是左手，紫色是右手。下方键盘图会点亮下一键。</p><p>默认双手全弹，前奏和和弦都由你弹。带 + 的键一起按。只练一只手时另一只手静音。「等我弹」分别记录两只手的下一组键，两边可以同时按，也可以先后按。提前弹对的音会消失，进度停在最早还没弹完的那组。按 ⌫（Backspace）从选区开头重来，按 [ 或 ] 逐节切换。A、B 包含首尾两节，选好后自动循环。空格暂停，点字母跳转。⇧ 表示 Shift。</p><p>练习按声部分区，只显示当前曲目用到的键名。外部多轨 MIDI 按平均音高把最低轨分给左手，其余分给右手，单轨按中央 C 分区。从下排向上排依次升高。固定音级下 D 和 K 都是 1，固定唱名下分别是 C3 和 C5。⇧ 升半音，↑ ↓ 表示系统自动切换八度，无需按方向键。1 的自动判断有误时可手动修改。自由弹沿用练习键位。</p>",
    ),
  );
imp.onclick = () => {
  show(
    localize(
      `<h2>Import a score</h2>
<p>Choose a local .mid or .midi file to create a keyboard score. The browser saves it on this device when storage is available.</p><input type=file id=fileInput accept=".mid,.midi">
<p>For printed music, run <code>python3 scripts/score_import.py --confirm 1.jpeg 2.jpeg</code> from the project folder with your own image paths. Recognized scores appear in the library automatically.</p>
<p>Or paste one key per beat. Use letters, digits, semicolons, commas, periods and slashes.<br><label>Input <select id="textLayout"><option value="current">Current keys</option><option value="split">Previous split keyboard</option><option value="legacy">Legacy 61 keys</option></select></label></p><textarea id=paste rows=2 placeholder="S D F D | J K L ;"></textarea><p id=err></p><button id=convert class=primary>Create keyboard score</button>`,
      `<h2>导入自己的曲谱</h2><p>在项目目录运行 <code>python3 scripts/score_import.py --confirm 1.jpeg 2.jpeg</code>，将示例文件名替换为你的谱图路径。识别成功后自动加入曲库。<br>选择本机 .mid 或 .midi 文件，自动生成键盘谱。导入的 MIDI 会尝试保存在当前浏览器。识别脚本生成的曲谱会自动加入曲库。</p><input type=file id=fileInput accept=".mid,.midi"><p>也可以粘贴键盘谱，每个音一拍。分区谱支持数字、字母、英文分号、逗号、句号和斜杠。<br><label>输入键位 <select id="textLayout"><option value="current">当前键位</option><option value="split">旧版左右手分区</option><option value="legacy">旧版 61 键</option></select></label></p><textarea id=paste rows=2 placeholder="S D F D | J K L ;"></textarea><p id=err></p><button id=convert class=primary>生成键盘谱</button> `,
    ),
  );
  function add(s) {
    if (!s.id) s.id = "text-" + Date.now();
    s.session = true;
    const found = library.find((x) => x.id === s.id);
    if (!found) library.unshift(s);
    catalog.textContent = localize("Library · ", "曲库 · ") + library.length + " ▾";
    choose(found || s);
  }
  fileInput.onchange = async () => {
    const input = document.getElementById("fileInput"),
      f = input.files[0];
    if (!f) return;
    try {
      if (f.size > 8e6) throw Error(localize("Choose a file up to 8 MB", "请选择 8 MB 以内的文件"));
      const bytes = new Uint8Array(await f.arrayBuffer());
      const id = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      if (!modal.open || !input.isConnected) return;
      let s = fromMidi(f.name, bytes, id);
      if (!library.some((x) => x.id === id) && !remember(s, bytes)) s.temporary = true;
      add(s);
    } catch (e) {
      if (input.isConnected) document.getElementById("err").textContent = e.message;
    }
  };
  convert.onclick = () => {
    let s = paste.value.toUpperCase().replace(/[\s|]/g, "").replaceAll("SHIFT+", "⇧");
    let tokens = s.match(/⇧?[A-Z0-9;,.\/]/g) || [],
      format = document.getElementById("textLayout").value,
      lookup = format === "legacy" ? byKey : format === "split" ? oldSplitKeys() : physical;
    if (
      !tokens.length ||
      tokens.length > 5000 ||
      tokens.join("") !== s ||
      tokens.some((k) => !lookup.has(k))
    ) {
      err.textContent = localize("Enter up to 5,000 notes using the key labels, for example 1 ⇧1 Q F.", "请按琴键标注输入，例如 1 ⇧1 Q F，最多 5000 个音。");
      return;
    }
    add({
      get title() { return localize("My keyboard score", "我的键盘谱"); },
      tonic: format === "current" ? root : 0,
      get source() { return localize("Keyboard score · " + tokens.length + (tokens.length === 1 ? " beat" : " beats"), "键盘谱 · " + tokens.length + " 拍"); },
      events: group(
        tokens.map((k, j) => ({ p: lookup.get(k), inputSide: format === "legacy" ? undefined : +halves[1].includes(k.at(-1)), t: j * 500, d: 430, v: 0.9 })),
      ),
    });
  };
};
function freeLabels() {
  hint.textContent = localize("Left hand on ASDF · Right hand on JKL; · ⇧ means Shift", "左手放 ASDF，右手放 JKL;　·　⇧ 表示 Shift");
  song.textContent = localize("Free Play", "自由弹奏");
  desc.textContent = localize("Same keys as practice · ", "沿用练习键位 · ") + "1 = " + pitchNames[root];
}
free.onclick = () => {
  stop();
  freestyle = !freestyle;
  practice.hidden = freestyle;
  for (let el of document.querySelectorAll(".seg,aside,footer,#catalog,#mixer"))
    el.style.display = freestyle ? "none" : "";
  free.textContent = freestyle ? localize("Back to score", "返回曲谱") : localize("Free Play", "自由弹");
  if (freestyle) {
    marks();
    map = new Map();
    for (const [k, p] of physical) {
      if (!map.has(p) || p >= basePitch(1, root)) map.set(p, k);
    }
    renderKeys(new Set(map.keys()));
    buttons.forEach(b => b.classList.remove("spare"));
    running = false;
    notes.innerHTML = "";
    freeLabels();
  } else {
    mode = 0;
    running = true;
    build();
    seek(i === events.length ? 0 : i);
  }
};
function switchLanguage() {
  chinese = !chinese;
  try {
    localStorage.setItem("key-piano-language", localize("en", "zh-CN"));
  } catch {}
  translatePage();
  catalog.title = "";
  catalog.textContent = localize("Library · ", "曲库 · ") + library.length + " ▾";
  loop.textContent = localize("Loop ", "循环　") + (repeat ? localize("on", "开") : localize("off", "关"));
  sound.textContent = localize("Sound ", "声音　") + (mute ? localize("off", "关") : localize("on", "开"));
  if (!current) {
    song.textContent = localize("No scores yet", "暂无曲谱");
    desc.textContent = localize("Import a MIDI file", "请导入 MIDI");
    return;
  }
  refreshLayout();
  fillParts(current, part.value);
  if (freestyle) {
    free.textContent = localize("Back to score", "返回曲谱");
    freeLabels();
    marks();
  } else {
    song.textContent = current.title;
    desc.textContent = description(events.some((e) => e.notes.some((n) => !n.key)));
    draw();
  }
}
async function startPiano() {
  translatePage();
  // Use the same relative catalog path on disk and on project sites such as /piano/.
  try {
    await scriptFile("index");
  } catch {
    // A standalone copy can run with just the bundled exercises.
  }
  window.pianoIndex ??= { version: "", songs: [] };
  mix();
  syncLibrary();
  if (library.length)
    loadSong(
      byHash() ||
        library.find((s) => s.events.every((e) => e.notes.every((n) => n.p >= 36 && n.p <= 96))) ||
        library[0],
    );
  else {
    running = false;
    events = [];
    song.textContent = localize("No scores yet", "暂无曲谱");
    desc.textContent = localize("Import a MIDI file", "请导入 MIDI");
  }
  const toggle = document.getElementById("language");
  toggle.onclick = switchLanguage;
  toggle.disabled = false;
  window.addEventListener("hashchange", async () => {
    await refresh();
    choose(byHash());
  });
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  if (location.protocol === "file:") setInterval(refresh, 4000);
  requestAnimationFrame(tick);
}
startPiano();
