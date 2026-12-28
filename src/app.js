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
  rate = 0.75,
  repeat = false,
  mute = false,
  ctx,
  bus,
  wave,
  clock = 0,
  last = 0,
  voices = [],
  buttons = new Map();
let map;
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
    n.side = current.literal
      ? +halves[1].includes(n.key.at(-1))
      : current.hands
        ? +(n.tr === 1)
        : tracks.size > 1
          ? +(n.tr !== low)
          : n.back
            ? 0
            : +(n.p >= 60);
  const layouts = [0, 1].map((h) =>
    fingering(
      notes.filter((n) => n.side === h),
      h,
    ),
  );
  for (let n of notes) if (!current.literal) n.key = layouts[n.side].get(n.p);
  events = [];
  for (const group of current.events) {
    const selected = group.notes.filter(
      (n) => part.value === "both" || String(n.tr) === part.value,
    );
    const notes = [...new Map(selected.map((n) => [n.key ?? n.p, n])).values()].sort(
      (a, b) => a.side - b.side || a.p - b.p,
    );
    if (notes.length) events.push({ t: group.t, notes, target: notes[0].p });
  }
  map = new Map(fixedKeys);
  for (let e of events) for (let n of e.notes) map.set(n.p, n.key);
}
const label = (e) => e.notes.map((n) => n.key || "♪").join("+");
const caps = new Map();
function makeBoard() {
  board.innerHTML = "";
  for (let h of [0, 1]) {
    let area = document.createElement("div");
    area.className = "hand h" + h;
    let title = document.createElement("strong");
    title.textContent = h ? "右手" : "左手";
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
        b.className = "cap";
        if (k === "F" || k === "J") b.classList.add("anchor");
        b.onpointerdown = (e) => {
          e.preventDefault();
          press((e.shiftKey ? "⇧" : "") + k);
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
            .map((n) => n.key)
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
      ? (side ? "右手" : "左手") + "下一组按 " + options.map((n) => n.key).join("+")
      : "这只手已完成";
    return;
  }
  ring(finger);
  playedNotes.add(finger);
  locate(side);
  let prev = i;
  i = Math.min(...cursor);
  if (i === events.length) {
    if (repeat) {
      seek(0);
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
function build() {
  assignKeys();

  let played = new Set(events.flatMap((e) => e.notes.map((n) => n.p)));
  let unsupported = events.some((e) => e.notes.some((n) => !n.key));
  const lo = 36,
    hi = 96,
    total = white.length;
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
    b.classList.toggle("spare", !played.has(p));
    if (dark) {
      b.style.left = x + "%";
      b.style.width = w * 0.73 + "%";
    }
    const playKey = () => {
      if (freestyle || played.has(p))
        press(
          freestyle
            ? fixedKeys.get(p)
            : (mode ? events[i]?.notes : [...handNotes(0), ...handNotes(1)])?.find((n) => n.p === p)
                ?.key || map.get(p),
        );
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
  song.textContent = current.title;
  desc.textContent = current.source;
  if (unsupported) {
    running = false;
    desc.textContent = "音域超出 61 键 · 可选单手练习或自动示范";
  }
  play.disabled = reset.disabled = learn.disabled = beat.disabled = unsupported;
  bar.max = events.length;
}
function draw() {
  let e = events[i];
  hint.textContent = !e
    ? "✓ 练习结束"
    : !running
      ? play.disabled
        ? "请选择声部或自动示范"
        : "空格继续"
      : !mode
        ? "当前按 " +
          remaining(i)
            .map((n) => n.key)
            .join("+")
        : mode === 1
          ? "跟着橙线弹"
          : "自动示范中";
  marks();
  if (!freestyle)
    buttons.forEach((b, p) => {
      let n = (mode ? e?.notes : remaining(i))?.find((n) => n.p === p);
      b.textContent = n?.key || map.get(p) || "";
      if (!mode) b.classList.toggle("active", !!n && !struck.has(n.key));
    });
  play.textContent = !e ? "再来一次" : running ? "暂停" : "继续";
  bar.value = i;
  count.textContent = i + " / " + events.length;
  modes.forEach((b, j) => b.classList.toggle("on", mode === j));
  notes.innerHTML = "";
  let start = Math.floor(Math.min(i, events.length - 1) / 16) * 16;
  score.innerHTML = "";
  for (let j = start; j < Math.min(events.length, start + 16); j++) {
    let b = document.createElement("button");
    b.textContent =
      !mode && j >= i && remaining(j).length
        ? remaining(j)
            .map((n) => n.key)
            .join("+")
        : label(events[j]);
    b.className = j < i || (!mode && !remaining(j).length) ? "done" : j === i ? "cur" : "";
    b.onclick = () => seek(j);
    score.append(b);
  }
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
      b.textContent = finger.key || "♪";
      b.style.left = x + "%";
      b.style.width = Math.min(6, 95 / [...positions.keys()].filter((p) => !black(p)).length) + "%";
      b.style.bottom = (mode ? (a.t - e.t) * 0.27 : 64 * (j - i)) + "px";
      notes.append(b);
    }
  }
  move();
}
function move() {
  notes.style.transform =
    "translateY(" + (mode && events[i] ? (clock - events[i].t) * 0.27 : 0) + "px)";
}
function seek(j) {
  stop();
  struck.clear();
  playedNotes.clear();
  cursor.fill(j);
  locate(0);
  locate(1);
  i = j;
  clock = (events[j]?.t || 0) - (mode ? 780 : 0);
  last = performance.now();
  draw();
}
function loadSong(s) {
  current = s;
  mode = 0;
  running = true;
  let ids = [...new Set(s.events.flatMap((e) => e.notes.map((n) => n.tr)))]
    .filter(Number.isInteger)
    .sort((a, b) => a - b);
  part.replaceChildren(new Option("双手全弹", "both"));
  if (ids.length > 1)
    for (let id of ids)
      part.add(
        new Option(
          s.hands ? (id === 1 ? "只练右手" : "只练左手") : "只练音轨 " + (ids.indexOf(id) + 1),
          String(id),
        ),
      );
  part.value = "both";
  part.disabled = ids.length < 2;
  build();
  seek(0);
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
      seek(0);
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
      hint.textContent = "自由弹　·　" + k;
    }
    return;
  }
  if (!k || !running || mode === 2 || !events[i]) return;
  if (!mode) return manualPress(k);
  let e = events[i];
  let finger = e.notes.find((n) => n.key === k);
  if (!finger) {
    hint.textContent = "再试一次　·　找 " + label(e);
    return;
  }
  if (struck.has(k)) return;
  if (mode === 1 && e.t - clock > 160) {
    hint.textContent = "稍等，靠近橙线再按";
    return;
  }

  ring(finger);
  struck.add(k);
  marks();
  if (struck.size < e.notes.length) {
    hint.textContent = "还需按 " + e.notes.find((n) => !struck.has(n.key)).key;
    return;
  }
  hint.textContent = "✓ 按对了";
}
function tick(n) {
  if (mode && running && !freestyle && events[i]) {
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
};
bar.oninput = () => seek(+bar.value);
speed.onclick = () => {
  rate = rate === 1 ? 0.5 : rate + 0.25;
  speed.textContent = rate + "×";
};
loop.onclick = () => {
  repeat = !repeat;
  loop.textContent = "循环　" + (repeat ? "开" : "关");
};
sound.onclick = () => {
  mute = !mute;
  if (mute) stop();
  sound.textContent = "声音　" + (mute ? "关" : "开");
  draw();
};
const punctuation = { Semicolon: ";", Comma: ",", Period: ".", Slash: "/" };
document.onkeydown = (e) => {
  if (modal.open || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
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
  if (running && mode) {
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
    "<h2>手放在打字的位置</h2><p>左手小指到食指放 A S D F，右手食指到小指放 J K L ;。用 F 和 J 的凸点定位。绿色是左手，紫色是右手。下方键盘图会点亮下一键。</p><p>默认双手全弹，前奏和和弦都由你弹。带 + 的键一起按。只练一只手时另一只手静音。「等我弹」分别记录两只手的下一组键，两边可以同时按，也可以先后按。提前弹对的音会消失，进度停在最早还没弹完的那组。空格暂停，点字母跳转。⇧ 表示 Shift。</p><p>练习按声部分区，只显示当前曲目用到的键名。外部多轨 MIDI 按平均音高把最低轨分给左手，其余分给右手，单轨按中央 C 分区。自由弹保留全部 61 音。练习时按曲目和声部分配键位，文字谱可选用原来的输入格式。</p>",
  );
imp.onclick = () => {
  show(
    `<h2>导入自己的曲谱</h2><p>在项目目录运行 <code>python3 scripts/score_import.py --confirm 1.jpeg 2.jpeg</code>，将示例文件名替换为你的谱图路径。识别成功后自动加入曲库。<br>选择本机 .mid 或 .midi 文件，自动生成键盘谱。导入的 MIDI 会尝试保存在当前浏览器。识别脚本生成的曲谱会自动加入曲库。</p><input type=file id=fileInput accept=".mid,.midi"><p>也可以粘贴键盘谱，每个音一拍。分区谱支持数字、字母、英文分号、逗号、句号和斜杠。<br><label><input id="legacy" type="checkbox">按旧版键位转入</label></p><textarea id=paste rows=2 placeholder="S D F D | J K L ;"></textarea><p id=err></p><button id=convert class=primary>生成键盘谱</button> `,
  );
  function add(s) {
    if (!s.id) s.id = "text-" + Date.now();
    s.session = true;
    const found = library.find((x) => x.id === s.id);
    if (!found) library.unshift(s);
    catalog.textContent = "曲库 · " + library.length + " ▾";
    choose(found || s);
  }
  fileInput.onchange = async () => {
    const input = document.getElementById("fileInput"),
      f = input.files[0];
    if (!f) return;
    try {
      if (f.size > 8e6) throw Error("请选择 8 MB 以内的文件");
      const bytes = new Uint8Array(await f.arrayBuffer());
      const id = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      if (!modal.open || !input.isConnected) return;
      let s = fromMidi(f.name, bytes, id);
      if (!library.some((x) => x.id === id) && !remember(s, bytes)) s.source += " · 仅本次有效";
      add(s);
    } catch (e) {
      if (input.isConnected) document.getElementById("err").textContent = e.message;
    }
  };
  convert.onclick = () => {
    let s = paste.value.toUpperCase().replace(/[\s|]/g, "").replaceAll("SHIFT+", "⇧");
    let tokens = s.match(/⇧?[A-Z0-9;,.\/]/g) || [],
      lookup = legacy.checked ? byKey : physical;
    if (
      !tokens.length ||
      tokens.length > 5000 ||
      tokens.join("") !== s ||
      tokens.some((k) => !lookup.has(k))
    ) {
      err.textContent = "请按琴键标注输入，例如 1 ⇧1 Q F，最多 5000 个音。";
      return;
    }
    add({
      title: "我的键盘谱",
      literal: !legacy.checked,
      source: "键盘谱 · " + tokens.length + " 拍",
      events: group(
        tokens.map((k, j) => ({ p: lookup.get(k), key: k, t: j * 500, d: 430, v: 0.9 })),
      ),
    });
  };
};
free.onclick = () => {
  stop();
  freestyle = !freestyle;
  for (let el of document.querySelectorAll(".seg,aside,footer,#catalog,#mixer"))
    el.style.display = freestyle ? "none" : "";
  free.textContent = freestyle ? "返回曲谱" : "自由弹";
  if (freestyle) {
    marks();
    buttons.forEach((b, p) => {
      b.textContent = fixedKeys.get(p);
      b.classList.remove("spare");
    });
    running = false;
    notes.innerHTML = "";
    hint.textContent = "左手放 ASDF，右手放 JKL;　·　⇧ 表示 Shift";
    song.textContent = "自由弹奏";
    desc.textContent = "61 键 · 可同时按下多个键弹和弦";
  } else {
    mode = 0;
    running = true;
    build();
    seek(i === events.length ? 0 : i);
  }
};
async function startPiano() {
  if (location.protocol === "file:") {
    try {
      await scriptFile("index");
    } catch {
      /* A new checkout has no private library yet. */
    }
  }
  window.pianoIndex ??= { version: "", songs: [] };
  makeBoard();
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
    song.textContent = "暂无曲谱";
    desc.textContent = "请导入 MIDI";
  }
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
