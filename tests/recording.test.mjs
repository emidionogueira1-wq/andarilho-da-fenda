import test from 'node:test';
import assert from 'node:assert/strict';
import { PlaytestRecorder } from '../web/test-recorder.mjs';

class Track {
  constructor(kind) { this.kind = kind; this.readyState = 'live'; this.stops = 0; this.listeners = new Map(); this.clones = []; }
  clone() { const cloned = new Track(this.kind); cloned.readyState = this.readyState; this.clones.push(cloned); return cloned; }
  stop() { this.stops++; this.readyState = 'ended'; }
  addEventListener(name, fn) { this.listeners.set(name, fn); }
  removeEventListener(name, fn) { if (this.listeners.get(name) === fn) this.listeners.delete(name); }
}
class Stream {
  constructor(tracks) { this.tracks = tracks; }
  getTracks() { return this.tracks; }
  getVideoTracks() { return this.tracks.filter(x => x.kind === 'video'); }
  getAudioTracks() { return this.tracks.filter(x => x.kind === 'audio'); }
}
class Recorder {
  static isTypeSupported(type) { return type === 'video/webm'; }
  constructor(stream, options) { this.stream = stream; this.mimeType = options.mimeType; this.state = 'inactive'; }
  start() { this.state = 'recording'; }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['video']) });
    this.onstop?.();
  }
}
class AudioNode {
  constructor() { this.connections = []; this.disconnected = 0; this.gain = { value: 1 }; }
  connect(node) { this.connections.push(node); return node; }
  disconnect() { this.disconnected++; }
}
class Mixer {
  static instances = [];
  constructor() { this.nodes = []; this.closed = 0; Mixer.instances.push(this); }
  async resume() {}
  createMediaStreamDestination() {
    this.output = new Track('audio');
    return { stream: new Stream([this.output]) };
  }
  createMediaStreamSource(stream) { const node = new AudioNode(); node.stream = stream; this.nodes.push(node); return node; }
  createGain() { const node = new AudioNode(); this.nodes.push(node); return node; }
  async close() { this.closed++; }
}
const nextTask = () => new Promise(resolve => setImmediate(resolve));
const allStoppedOnce = tracks => tracks.every(track => track.readyState === 'ended' && track.stops === 1);

test('no automatic capture; denied microphone releases the authorized screen', async () => {
  let calls = 0;
  const video = new Track('video'), game = new Track('audio');
  const capture = new PlaytestRecorder({ Recorder, Stream, media: {
    getDisplayMedia: async () => { calls++; return new Stream([video, game]); },
    getUserMedia: async () => { throw Object.assign(new Error('denied'), { name: 'NotAllowedError' }); }
  } });
  assert.equal(calls, 0);
  await assert.rejects(() => capture.start(), { name: 'NotAllowedError' });
  assert.equal(calls, 1);
  assert.ok(allStoppedOnce([video, game]));
  assert.equal(capture.state, 'idle');
  assert.equal(capture.chunks.length, 0);
});

test('explicit opt-out, duplicate start, timestamped marks and repeated recordings', async () => {
  let time = 1000, displayCalls = 0, micCalls = 0;
  const completed = [], tracks = [];
  const capture = new PlaytestRecorder({ Recorder, Stream, now: () => time,
    onComplete: value => completed.push(value), media: {
      getDisplayMedia: async () => { displayCalls++; const track = new Track('video'); tracks.push(track); return new Stream([track]); },
      getUserMedia: async () => { micCalls++; return new Stream([new Track('audio')]); }
    }
  });
  await capture.start({ microphone: false });
  await capture.start({ microphone: false });
  time = 3500;
  capture.mark();
  capture.stop();
  capture.stop();
  assert.equal(displayCalls, 1);
  assert.equal(micCalls, 0);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].report.events[0].seconds, 2.5);
  assert.equal(completed[0].report.durationSeconds, 2.5);
  assert.equal(completed[0].blob.size, 5);
  assert.equal(completed[0].extension, 'webm');
  time = 5000;
  await capture.start({ microphone: false });
  time = 6000;
  // A browser may end normally without the application calling stop().
  capture.recorder.stop();
  assert.equal(completed[1].report.durationSeconds, 1);
  assert.ok(allStoppedOnce(tracks));
  assert.equal(capture.state, 'idle');
});

test('late screen/microphone grants are closed after cancellation and cannot replace a newer session', async () => {
  let grantScreen, calls = 0, micCalls = 0;
  const oldVideo = new Track('video'), currentVideo = new Track('video');
  const pendingScreen = new Promise(resolve => { grantScreen = resolve; });
  const capture = new PlaytestRecorder({ Recorder, Stream, media: {
    getDisplayMedia: () => ++calls === 1 ? pendingScreen : Promise.resolve(new Stream([currentVideo])),
    getUserMedia: async () => { micCalls++; return new Stream([new Track('audio')]); }
  } });
  const abandonedStart = capture.start();
  capture.cleanup(); // Same lifecycle action used by pagehide.
  await capture.start({ microphone: false });
  grantScreen(new Stream([oldVideo]));
  await abandonedStart;
  assert.ok(allStoppedOnce([oldVideo]));
  assert.equal(currentVideo.readyState, 'live');
  assert.equal(capture.state, 'recording');
  assert.equal(micCalls, 0);
  capture.stop();
  assert.ok(allStoppedOnce([currentVideo]));

  let grantMic;
  const video = new Track('video'), mic = new Track('audio');
  const pendingMic = new Promise(resolve => { grantMic = resolve; });
  const microphoneCapture = new PlaytestRecorder({ Recorder, Stream, media: {
    getDisplayMedia: async () => new Stream([video]),
    getUserMedia: () => pendingMic
  } });
  const abandonedMicStart = microphoneCapture.start();
  await nextTask();
  microphoneCapture.stop('cancelado');
  grantMic(new Stream([mic]));
  await abandonedMicStart;
  assert.ok(allStoppedOnce([video, mic]));
  assert.equal(microphoneCapture.state, 'idle');
});

test('mixer records one combined audio track, closes every source, and reports fallback honestly', async () => {
  const video = new Track('video'), game = new Track('audio'), mic = new Track('audio');
  let complete;
  const capture = new PlaytestRecorder({ Recorder, Stream, Audio: Mixer,
    onComplete: value => { complete = value; }, media: {
      getDisplayMedia: async () => new Stream([video, game]),
      getUserMedia: async () => new Stream([mic])
    }
  });
  await capture.start();
  const mixer = Mixer.instances.at(-1);
  assert.equal(capture.recorder.stream.getAudioTracks().length, 1);
  assert.equal(capture.recorder.stream.getAudioTracks()[0], mixer.output);
  assert.deepEqual(mixer.nodes.filter(node => !node.stream).map(node => node.gain.value), [0.25, 0.75]);
  capture.stop();
  assert.deepEqual(complete.report.audio, { microphone: true, gameAudio: true, gameAudioAvailable: true, mixed: true });
  assert.ok(allStoppedOnce([video, game, mic, mixer.output]));
  assert.equal(mixer.closed, 1);
  assert.ok(mixer.nodes.every(node => node.disconnected === 1));

  const fallbackTracks = [new Track('video'), new Track('audio'), new Track('audio')];
  const fallback = new PlaytestRecorder({ Recorder, Stream, Audio: null, media: {
    getDisplayMedia: async () => new Stream(fallbackTracks.slice(0, 2)),
    getUserMedia: async () => new Stream([fallbackTracks[2]])
  } });
  await fallback.start();
  assert.deepEqual(fallback.audioInfo, { microphone: true, gameAudio: false, gameAudioAvailable: true, mixed: false });
  assert.equal(fallback.recorder.stream.getAudioTracks()[0], fallbackTracks[2]);
  fallback.stop();
  assert.ok(allStoppedOnce(fallbackTracks));
});

test('internal game-audio fallback records cloned tracks and stopping never stops the game source', async () => {
  const original = new Track('audio'), ended = new Track('audio');
  ended.stop();
  const gameStream = new Stream([original, ended]);
  const videos = [], microphones = [], completed = [];
  let gameAudioCalls = 0;
  const capture = new PlaytestRecorder({ Recorder, Stream, Audio: Mixer,
    gameAudio: () => { gameAudioCalls++; return gameStream; },
    onComplete: value => completed.push(value), media: {
      getDisplayMedia: async () => { const video = new Track('video'); videos.push(video); return new Stream([video]); },
      getUserMedia: async () => { const mic = new Track('audio'); microphones.push(mic); return new Stream([mic]); }
    }
  });
  assert.equal(gameAudioCalls, 0, 'the game source is consulted only after explicit capture starts');
  await capture.start();
  const firstClone = original.clones[0], mixer = Mixer.instances.at(-1);
  assert.equal(gameAudioCalls, 1);
  assert.equal(original.clones.length, 1);
  assert.equal(ended.clones.length, 0, 'ended source tracks are not adopted');
  assert.notEqual(firstClone, original);
  assert.deepEqual(mixer.nodes.filter(node => node.stream).map(node => node.stream.getAudioTracks()), [[firstClone], [microphones[0]]]);
  assert.deepEqual(capture.recorder.stream.getAudioTracks(), [mixer.output]);
  assert.ok(!capture.streams.some(stream => stream.getTracks().includes(original)), 'the original must never enter the recorder cleanup set');
  capture.stop();
  assert.ok(allStoppedOnce([videos[0], microphones[0], firstClone, mixer.output]));
  assert.equal(original.readyState, 'live');
  assert.equal(original.stops, 0);
  assert.equal(ended.stops, 1);
  assert.equal(mixer.closed, 1);
  assert.ok(mixer.nodes.every(node => node.disconnected === 1));
  assert.deepEqual(completed[0].report.audio, { microphone: true, gameAudio: true, gameAudioAvailable: true, mixed: true });

  // A later capture must reuse the still-live game source through a new clone.
  // Without a microphone, that clone goes directly into MediaRecorder.
  await capture.start({ microphone: false });
  const secondClone = original.clones[1];
  assert.equal(gameAudioCalls, 2);
  assert.notEqual(secondClone, firstClone);
  assert.equal(secondClone.readyState, 'live');
  assert.deepEqual(capture.recorder.stream.getAudioTracks(), [secondClone]);
  capture.stop();
  assert.ok(allStoppedOnce([videos[1], secondClone]));
  assert.equal(microphones.length, 1);
  assert.equal(original.stops, 0);
  assert.equal(original.readyState, 'live');
  assert.deepEqual(completed[1].report.audio, { microphone: false, gameAudio: true, gameAudioAvailable: true, mixed: false });
});

test('screen audio takes precedence over internal game audio without a duplicate mixer source', async () => {
  const video = new Track('video'), screenAudio = new Track('audio'), mic = new Track('audio'), original = new Track('audio');
  let gameAudioCalls = 0, complete;
  const capture = new PlaytestRecorder({ Recorder, Stream, Audio: Mixer,
    gameAudio: () => { gameAudioCalls++; return new Stream([original]); },
    onComplete: value => { complete = value; }, media: {
      getDisplayMedia: async () => new Stream([video, screenAudio]),
      getUserMedia: async () => new Stream([mic])
    }
  });
  await capture.start();
  const mixer = Mixer.instances.at(-1);
  assert.equal(gameAudioCalls, 0, 'tab audio must suppress the internal fallback entirely');
  assert.equal(original.clones.length, 0);
  assert.deepEqual(mixer.nodes.filter(node => node.stream).map(node => node.stream.getAudioTracks()), [[screenAudio], [mic]]);
  assert.deepEqual(capture.recorder.stream.getAudioTracks(), [mixer.output]);
  assert.deepEqual(mixer.nodes.filter(node => !node.stream).map(node => node.gain.value), [0.25, 0.75]);
  capture.stop();
  assert.ok(allStoppedOnce([video, screenAudio, mic, mixer.output]));
  assert.equal(original.readyState, 'live');
  assert.equal(original.stops, 0);
  assert.deepEqual(complete.report.audio, { microphone: true, gameAudio: true, gameAudioAvailable: true, mixed: true });
});

test('memory ceiling reserves the final chunk and never offers an incomplete oversized video', async () => {
  class SmallFinalRecorder extends Recorder {
    stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['ok']) }); this.onstop?.(); }
  }
  const results = [];
  const video = new Track('video');
  const capture = new PlaytestRecorder({ Recorder: SmallFinalRecorder, Stream, maxBytes: 20,
    onComplete: value => results.push(value),
    media: { getDisplayMedia: async () => new Stream([video]) }
  });
  await capture.start({ microphone: false });
  const native = capture.recorder;
  const lateData = native.ondataavailable;
  native.ondataavailable({ data: new Blob([new Uint8Array(18)]) });
  assert.equal(results.length, 1);
  assert.equal(results[0].blob.size, 20);
  assert.equal(results[0].report.limitExceeded, false);
  assert.equal(results[0].report.endReason, 'limite de tamanho');
  lateData({ data: new Blob([new Uint8Array(100)]) });
  assert.equal(capture.chunks.length, 0);
  assert.equal(capture.bytes, 0);
  assert.ok(allStoppedOnce([video]));

  const oversizedVideo = new Track('video');
  let oversized;
  const tooLarge = new PlaytestRecorder({ Recorder: SmallFinalRecorder, Stream, maxBytes: 20,
    onComplete: value => { oversized = value; },
    media: { getDisplayMedia: async () => new Stream([oversizedVideo]) }
  });
  await tooLarge.start({ microphone: false });
  tooLarge.recorder.ondataavailable({ data: new Blob([new Uint8Array(25)]) });
  assert.equal(oversized.blob.size, 0);
  assert.equal(oversized.report.limitExceeded, true);
  assert.equal(tooLarge.chunks.length, 0);
  assert.ok(allStoppedOnce([oversizedVideo]));
});

test('native error waits for final data; an exception in stop still closes capture', async () => {
  const video = new Track('video');
  let complete;
  const capture = new PlaytestRecorder({ Recorder, Stream, onComplete: value => { complete = value; },
    media: { getDisplayMedia: async () => new Stream([video]) }
  });
  await capture.start({ microphone: false });
  const native = capture.recorder;
  native.state = 'inactive'; // Required browser error ordering: inactive/error/data/stop.
  native.onerror({ error: new Error('encoder failure') });
  assert.equal(capture.state, 'stopping');
  assert.equal(complete, undefined);
  assert.ok(allStoppedOnce([video]));
  native.ondataavailable({ data: new Blob(['final data']) });
  native.onstop();
  assert.equal(complete.blob.size, 10);
  assert.equal(complete.report.events[0].kind, 'erro de gravação');
  assert.equal(complete.report.endReason, 'erro de gravação');

  class ThrowingRecorder extends Recorder { stop() { throw new Error('stop failed'); } }
  const throwTrack = new Track('video');
  let failed;
  const failing = new PlaytestRecorder({ Recorder: ThrowingRecorder, Stream,
    onComplete: value => { failed = value; }, media: { getDisplayMedia: async () => new Stream([throwTrack]) }
  });
  await failing.start({ microphone: false });
  failing.stop();
  assert.ok(allStoppedOnce([throwTrack]));
  assert.equal(failing.state, 'idle');
  assert.equal(failed.blob.size, 0);
  assert.equal(failed.report.error, 'stop failed');
});

