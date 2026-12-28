const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { test } = require("node:test");

const context = vm.createContext({ window: {} });
for (const name of ["i18n", "score", "exercises"]) {
  vm.runInContext(fs.readFileSync(__dirname + "/../src/" + name + ".js", "utf8"), context);
}
test("61 piano keys and separate hand zones", () => {
  assert.equal(vm.runInContext("fixedKeys.size", context), 61);
  assert.equal(vm.runInContext("new Set(fixedKeys.values()).size", context), 61);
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
