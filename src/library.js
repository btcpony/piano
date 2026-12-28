const builtins = window.pianoExercises || [];
const library = [];
let revision = "",
  refreshing = false;
function fromMidi(title, bytes, id, bars) {
  const hands = new TextDecoder().decode(bytes.slice(0, 48)).includes("PianoHands1");
  const events = parseMidi(bytes, bars);
  const barCount = events.at(-1).notes[0].bar;
  return {
    id,
    title,
    events,
    hands,
    source:
      (hands ? "左右手分轨" : "MIDI") + " · " + barCount + " 小节 · " + events.length + " 组按键",
  };
}
function decoded(entry) {
  const bytes = Uint8Array.from(atob(entry.midi), (c) => c.charCodeAt(0));
  let s = fromMidi(entry.title, bytes, entry.id, entry.bars);
  s.file = entry.file;
  return s;
}
function readLocal() {
  try {
    return JSON.parse(localStorage.getItem("piano-imports-v1") || "[]");
  } catch {
    return [];
  }
}
function remember(s, bytes) {
  try {
    let data = "";
    for (let j = 0; j < bytes.length; j += 8192)
      data += String.fromCharCode(...bytes.subarray(j, j + 8192));
    const entry = { title: s.title, midi: btoa(data), id: s.id };
    localStorage.setItem(
      "piano-imports-v1",
      JSON.stringify([entry, ...readLocal().filter((x) => x.id !== s.id)]),
    );
    return true;
  } catch {
    return false;
  }
}
function syncLibrary() {
  let list = [],
    bad = 0;
  for (const entry of [...window.pianoIndex.songs, ...readLocal()]) {
    if (list.some((x) => x.id === entry.id)) continue;
    try {
      list.push(decoded(entry));
    } catch {
      bad++;
    }
  }
  for (const s of library) if (s.session && !list.some((x) => x.id === s.id)) list.push(s);
  library.splice(0, library.length, ...list, ...builtins);
  revision = window.pianoIndex.version;
  catalog.textContent = "曲库 · " + library.length + " ▾";
  if (bad) catalog.title = bad + " 份 MIDI 未能读取";
}
function choose(s) {
  if (!s) return;
  if (modal.open) modal.close();
  if (freestyle) free.click();
  loadSong(s);
  try {
    history.replaceState(null, "", location.pathname + location.search + "#song=" + s.id);
  } catch {}
}
function byHash() {
  return library.find((x) => x.id === new URLSearchParams(location.hash.slice(1)).get("song"));
}
function renderCatalog() {
  bodyText.innerHTML = "<h2>我的曲库</h2><p>识别后自动加入，点击曲目开始练习。</p>";
  for (let s of library) {
    let b = document.createElement("button");
    b.className = "pick";
    b.textContent = (s.id === current?.id ? "✓　" : "") + s.title;
    let d = document.createElement("small");
    d.textContent = s.source;
    b.append(d);
    b.onclick = () => choose(s);
    bodyText.append(b);
  }
}
function scriptFile(path) {
  return new Promise((resolve, reject) => {
    let el = document.createElement("script");
    el.onload = () => {
      el.remove();
      resolve();
    };
    el.onerror = () => {
      el.remove();
      reject();
    };
    el.src = "library/" + path + ".js?v=" + Date.now();
    document.head.append(el);
  });
}
async function refresh() {
  if (location.protocol !== "file:" || refreshing || document.hidden) return;
  refreshing = true;
  try {
    await scriptFile("version");
    if (revision !== window.pianoVersion) {
      const old = new Set(library.map((s) => s.id));
      await scriptFile("index");
      syncLibrary();
      if (modal.open && bodyText.querySelector(".pick")) renderCatalog();
      let fresh = library.find((s) => !old.has(s.id));
      if (fresh && new URLSearchParams(location.hash.slice(1)).get("song") === fresh.id)
        choose(fresh);
      if (fresh) {
        catalog.textContent = "新曲已加入 · " + library.length + " ▾";
        catalog.title = fresh.title;
      }
    }
  } catch {
    catalog.title = "未能刷新曲库，请检查曲库文件夹";
  } finally {
    refreshing = false;
  }
}
function sheetView() {
  show(
    '<h2></h2><p>上排右手，下排左手。同列同时弹，点击任意一列从这里开始。</p><div id="bars"></div>',
  );
  modal.classList.add("sheet");
  bodyText.querySelector("h2").textContent = current.title;
  const root = document.getElementById("bars");
  let last, box;
  events.forEach((e, j) => {
    let num = e.notes[0].bar || 1 + Math.floor(j / 16);
    if (num !== last) {
      let h = document.createElement("h3");
      h.textContent = "第 " + num + (e.notes[0].bar ? " 小节" : " 组");
      box = document.createElement("div");
      box.className = "measure";
      root.append(h, box);
      last = num;
    }
    let b = document.createElement("button");
    if (j === i) b.className = "focusBeat";
    for (let side of [1, 0]) {
      let cell = document.createElement("span");
      cell.textContent =
        e.notes
          .filter((n) => n.side === side)
          .map((n) => n.key || "?")
          .join("+") || "·";
      b.append(cell);
    }
    b.onclick = () => {
      modal.close();
      mode = learn.disabled ? 2 : 0;
      running = !learn.disabled;
      seek(j);
    };
    box.append(b);
  });
  root.querySelector(".focusBeat")?.scrollIntoView({ block: "center" });
}
