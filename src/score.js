const white = "1234567890QWERTYUIOPASDFGHJKLZXCVBNM",
  black = (p) => [1, 3, 6, 8, 10].includes(p % 12),
  full = new Map();
for (let p = 36, j = 0; p <= 96; p++) full.set(p, black(p) ? "⇧" + white[j - 1] : white[j++]);
function group(notes) {
  let events = [];
  for (let n of notes.sort((a, b) => a.t - b.t || b.p - a.p)) {
    let e = events.at(-1);
    if (!e || n.t - e.t > 12) events.push((e = { t: n.t, notes: [] }));
    e.notes.push(n);
  }
  if (!events.length) throw Error(localize("No playable notes found", "没有可播放的音符"));
  return events;
}
function parseMidi(data, knownBars) {
  let pos = 0,
    limit = data.length,
    notes = [],
    tempo = [[0, 500000]],
    meters = [[0, 4, 4]],
    barTicks = [];
  function read(n = 1) {
    if (pos + n > limit) throw Error(localize("Incomplete MIDI file", "文件不完整"));
    let x = 0;
    while (n--) x = x * 256 + data[pos++];
    return x;
  }
  function variable() {
    let x = 0;
    for (let j = 0; j < 4; j++) {
      let v = read();
      x = x * 128 + (v & 127);
      if (v < 128) return x;
    }
    throw Error(localize("Invalid timing value", "时间值无效"));
  }
  if (read(4) !== 0x4d546864 || read(4) !== 6 || read(2) > 1)
    throw Error(localize("Choose a standard MIDI format 0 or 1 file", "请选择标准 MIDI 0 或 1 文件"));
  let tracks = read(2),
    div = read(2);
  if (!div || div >= 32768) throw Error(localize("Unsupported timing format", "暂不支持这种时间格式"));
  for (let tr = 0; tr < tracks; tr++) {
    limit = data.length;
    if (read(4) !== 0x4d54726b) throw Error(localize("Invalid track", "音轨无效"));
    let size = read(4);
    limit = pos + size;
    if (limit > data.length) throw Error(localize("Incomplete track", "音轨不完整"));
    let t = 0,
      status,
      live = new Map();
    while (pos < limit) {
      t += variable();
      if (data[pos] >= 128) status = read();
      if (status === 255) {
        let type = read(),
          len = variable();
        if (type === 81 && len === 3) tempo.push([t, read(3)]);
        else if (type === 6 && len === 8) {
          if (String.fromCharCode(...data.slice(pos, pos + 8)) === "PianoBar") barTicks.push(t);
          pos += len;
        } else if (type === 88 && len === 4) {
          let beats = read(),
            power = read();
          read(2);
          if (beats && power < 8) meters.push([t, beats, 2 ** power]);
        } else pos += len;
        status = 0;
      } else if (status === 240 || status === 247) {
        let len = variable();
        pos += len;
        status = 0;
      } else {
        if (!status || status >= 240) throw Error(localize("Invalid track event", "音轨事件无效"));
        let op = status >> 4,
          ch = status & 15,
          p = read(),
          v = op === 12 || op === 13 ? 0 : read(),
          key = ch * 128 + p;
        if (ch === 9 || p > 127 || v > 127) continue;
        if (op === 9 && v) {
          let n = { p, t, v: v / 127, tr };
          notes.push(n);
          if (notes.length > 80000) throw Error(localize("Too many notes", "曲谱过长"));
          live.set(key, n);
        } else if ((op === 8 || op === 9) && live.has(key)) {
          live.get(key).end = t;
          live.delete(key);
        }
      }
      if (pos > limit) throw Error(localize("Incomplete event", "事件不完整"));
    }
  }
  tempo.sort((a, b) => a[0] - b[0]);
  let ms = 0;
  tempo.forEach((a, j) => {
    if (j) ms += ((a[0] - tempo[j - 1][0]) * tempo[j - 1][1]) / div / 1000;
    a[2] = ms;
  });
  function time(t) {
    let a = 0,
      b = tempo.length;
    while (b - a > 1) {
      let m = (a + b) >> 1;
      if (tempo[m][0] <= t) a = m;
      else b = m;
    }
    let r = tempo[a];
    return r[2] + ((t - r[0]) * r[1]) / div / 1000;
  }
  meters.sort((a, b) => a[0] - b[0]);
  let m = 0,
    barNo = 1,
    measure = 0;
  if (knownBars?.length) barTicks = knownBars;
  for (let n of notes.sort((a, b) => a.t - b.t)) {
    while (m + 1 < meters.length && meters[m + 1][0] <= n.t) {
      let [tick, b, u] = meters[m];
      barNo += Math.ceil((meters[++m][0] - tick) / ((div * 4 * b) / u));
    }
    let [tick, b, u] = meters[m];
    n.bar = barNo + Math.floor((n.t - tick) / ((div * 4 * b) / u));
    if (barTicks.length) {
      while (measure + 1 < barTicks.length && barTicks[measure + 1] <= n.t) measure++;
      n.bar = measure + 1;
    }
    let t = time(n.t);
    n.d = Math.max(45, time(n.end ?? n.t + div / 2) - t);
    n.t = t;
  }
  return group(notes);
}
const halves = ["12345QWERTASDFGZXCVB", "67890YUIOPHJKL;NM,./"];
const preferred = [
  [60, 62, 66, 78, 81, 69, 48, 55, 57, 63, 41, 43, 50, 58, 74, 46, 53, 54, 67, 70],
  [60, 62, 64, 65, 68, 70, 74, 75, 77, 76, 72, 79, 81, 82, 71, 67, 69, 84, 86, 87],
];
const zones = halves.map((keys, h) => {
  const m = new Map(preferred[h].map((p, j) => [p, keys[j]]));
  let j = 0;
  for (let p = h ? 60 : 36; p <= (h ? 96 : 59); p++) if (!m.has(p)) m.set(p, "⇧" + keys[j++]);
  return m;
});
const fixedKeys = new Map(
  Array.from({ length: 61 }, (_, j) => [j + 36, zones[+(j >= 24)].get(j + 36)]),
);
const physical = new Map(zones.flatMap((m) => Array.from(m, ([p, k]) => [k, p])));
function fingering(source, side) {
  const used = [...new Set(source.map((n) => n.p))].sort((a, b) => a - b);
  if (used.length <= 10) {
    const row = side
      ? [
          "",
          "J",
          "JK",
          "JKL",
          "JKL;",
          "HJKL;",
          "UIOJKL",
          "UIOPJKL",
          "UIOPJKL;",
          "YUIOPJKL;",
          "YUIOPHJKL;",
        ]
      : [
          "",
          "F",
          "DF",
          "SDF",
          "ASDF",
          "ASDFG",
          "WERSDF",
          "WERTSDF",
          "QWERASDF",
          "QWERTASDF",
          "QWERTASDFG",
        ];
    return new Map(used.map((p, i) => [p, row[used.length][i]]));
  }
  const out = new Map(zones[side]),
    busy = new Set(used.map((p) => out.get(p)));
  let spare = [..."FDSERWGCXVAQTZB12345"]
    .map((k) => halves[side][halves[0].indexOf(k)])
    .filter((k) => !busy.has(k));
  for (let p of used)
    if ((!out.has(p) || out.get(p).startsWith("⇧")) && spare.length)
      out.set(p, spare.shift());
  const assigned = new Set(used.map((p) => out.get(p)));
  let more = [...halves[side]].map((k) => "⇧" + k).filter((k) => !assigned.has(k));
  for (let p of used)
    if (!out.has(p) && more.length) out.set(p, more.shift());
  return new Map(used.map((p) => [p, out.get(p)]));
}

// A hand can span more pitches than its 20 keys plus Shift. Only reuse
// shortcuts between groups, never for two simultaneous notes.
function fillChordKeys(notes) {
  const occupied = new Set();
  for (const note of notes) {
    if (!note.key) continue;
    const key = note.key.at(-1);
    if (occupied.has(key)) note.key = undefined;
    else occupied.add(key);
  }
  for (const note of notes) {
    if (note.key) continue;
    note.key = [...halves[note.side]].find(k => !occupied.has(k));
    if (note.key) occupied.add(note.key);
  }
}
