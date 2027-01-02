const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { test } = require("node:test");

const context = vm.createContext({ window: {} });
for (const name of ["i18n", "score", "exercises"]) {
  vm.runInContext(fs.readFileSync(__dirname + "/../src/" + name + ".js", "utf8"), context);
}
test("separate hand zones", () => {
  assert.equal(vm.runInContext("[...halves[0]].some(k=>halves[1].includes(k))", context), false);
  assert.equal(context.window.pianoExercises.length, 3);
});
test("parse a chord with running status and reject incomplete data", () => {
  const data = Uint8Array.from([
    77, 84, 104, 100, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 77, 84, 114, 107, 0, 0, 0, 18, 0, 144, 60, 100,
    0, 64, 90, 96, 128, 60, 0, 0, 64, 0, 0, 255, 47, 0,
  ]);
  const events = context.parseMidi(data);
  assert.equal(events.length, 1);
  assert.equal(events[0].notes.length, 2);
  assert.equal(events[0].notes[0].d, 500);
  assert.throws(() => context.parseMidi(data.slice(0, 20)));
});

test("exercise titles and parser errors follow the selected language", () => {
  const exercise = context.window.pianoExercises[0];
  assert.equal(exercise.title, "Ode to Joy");
  assert.throws(() => context.parseMidi(new Uint8Array()), /Incomplete MIDI file/);
  try {
    vm.runInContext("chinese = true", context);
    assert.equal(exercise.title, "欢乐颂");
    assert.throws(() => context.parseMidi(new Uint8Array()), /文件不完整/);
  } finally {
    vm.runInContext("chinese = false", context);
  }
});

test("movable degrees transpose both hands without rebinding keys", () => {
  for (let side of [0, 1]) {
    const base = 36 + side * 24;
    for (let p = base - 10; p <= base + 38; p++) {
      const a = context.binding(p, side, 0);
      const b = context.binding(p + 2, side, 2);
      assert.equal(a.key, b.key);
      assert.equal(a.degree, b.degree);
    }
    assert.equal(context.binding(base + 12, side, 0).key, side ? "K" : "D");
    assert.equal(context.binding(base + 13, side, 0).key, side ? "⇧K" : "⇧D");
  }
});

test("fixed mode ignores song key and keeps wide notes playable", () => {
  assert.equal(context.layoutRoot("pitch", 7), 0);
  assert.equal(context.layoutRoot("degree", 7), 7);
  for (let p = 0; p < 128; p++)
    for (let side of [0, 1]) assert(context.binding(p, side, 0).key);
  assert.equal(context.binding(98, 1, 0).shift, 3);
});

test("use initial key signature or estimate the diatonic scale", () => {
  const data = Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,24,
    0,255,89,2,254,1,0,144,60,100,0,64,90,96,128,60,0,0,64,0,0,255,47,0]);
  assert.equal(context.parseMidi(data).tonic, 10);
  assert.equal(context.estimateTonic([{notes:[62,64,66,67,69,71,73].map(p=>({p}))}]), 2);
});

test("all keyboard shortcuts round-trip for every tonic and hand", () => {
  const left = "12345QWERTASDFGZXCVB";
  for (let root = 0; root < 12; root++) {
    const keys = context.keyboard(root);
    assert.equal([...keys.keys()].filter(k => k.length === 1).length, 40);
    for (const [key, p] of keys) {
      const note = context.binding(p, +!left.includes(key.at(-1)), root);
      assert.equal(note.key, key);
      assert.equal(note.shift, 0);
    }
  }
  assert.equal(context.oldSplitKeys().get("F"), 58);
  assert.equal(context.oldSplitKeys().get("J"), 79);
});

test("octave dyads retain distinct physical keys across the keyboard", () => {
  for (let p = 0; p <= 115; p++)
    for (const h of [0, 1])
      assert.notEqual(context.binding(p,h,0).key, context.binding(p+12,h,0).key);
});
test("nearby attacks on opposite sides of a bar line stay separate", () => {
  assert.equal(context.group([{ t: 999, bar: 1 }, { t: 1001, bar: 2 }]).length, 2);
});

test("numbered notation shares one octave reference across hands and keys", () => {
  for (let root = 0; root < 12; root++) {
    const middle = context.basePitch(1, root);
    for (const side of [0, 1]) {
      for (let octave = -2; octave <= 2; octave++) {
        const n = context.binding(middle + 12 * octave, side, root);
        assert.equal(n.octave, octave);
        assert.equal(n.degree, "1");
      }
    }
  }
});
