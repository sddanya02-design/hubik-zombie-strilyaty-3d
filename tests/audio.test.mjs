import test from "node:test";
import assert from "node:assert/strict";
import { GameAudio } from "../js/audio.js";

test("mute restores the independent mix including a silent channel", () => {
  const audio = new GameAudio();
  for (const [effects, music] of [[61, 37], [0, 54], [83, 0]]) {
    audio.setVolumes(effects, music);
    assert.equal(audio.muted, false);
    assert.equal(audio.toggle(), true);
    assert.deepEqual([audio.effectsVolume, audio.musicVolume], [0, 0]);
    assert.equal(audio.toggle(), false);
    assert.deepEqual([audio.effectsVolume, audio.musicVolume], [effects, music]);
  }
});

test("each volume is bounded and invalid input leaves the mix unchanged", () => {
  const audio = new GameAudio();
  audio.setVolumes(120, -5);
  assert.deepEqual([audio.effectsVolume, audio.musicVolume], [100, 0]);
  audio.setVolumes(53.8, 21.2);
  audio.setVolumes(NaN, 0);
  assert.deepEqual([audio.effectsVolume, audio.musicVolume], [54, 21]);
});

test("zero effect volume leaves the music gain untouched and suppresses footsteps", () => {
  const audio = new GameAudio();
  audio.ctx = { currentTime: 0 };
  const gain = () => ({ gain: { setTargetAtTime(value) { this.value = value; } } });
  audio.musicGain = gain();
  audio.effectsGain = gain();
  audio.setVolumes(70, 42);
  const music = audio.musicGain.gain.value;
  assert.ok(music > 0);
  audio.setVolumes(0, 42);
  assert.equal(audio.musicGain.gain.value, music);
  assert.equal(audio.effectsGain.gain.value, 0);
  audio.start = () => assert.fail("sound effect started at zero volume");
  audio.clips.set("step", []);
  audio.play("step");
  audio.setVolumes(70, 0);
  assert.equal(audio.effectsGain.gain.value, 0.7);
  assert.equal(audio.musicGain.gain.value, 0);
});
