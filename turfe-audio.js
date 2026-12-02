"use strict";

function createTurfeAudio() {
  // Each bar has eight notes (one per eighth note), three arpeggio tones and a bass pair.
  const tracks = {
    vale: {
      bpm: 114,
      lead: "triangle",
      bars: [
        [[67, 71, 74, 76, 74, 71, 69, 0], [55, 59, 62], [43, 50]],
        [[69, 72, 76, 79, 76, 72, 71, 69], [57, 60, 64], [45, 52]],
        [[67, 69, 71, 74, 71, 69, 67, 0], [52, 55, 59], [40, 47]],
        [[66, 69, 74, 76, 78, 76, 74, 69], [54, 57, 62], [38, 45]],
        [[71, 74, 79, 81, 79, 74, 71, 74], [55, 59, 62], [43, 50]],
        [[72, 76, 79, 76, 74, 72, 69, 0], [55, 60, 64], [48, 43]],
        [[69, 71, 74, 78, 76, 74, 71, 69], [54, 57, 62], [38, 45]],
        [[67, 71, 74, 71, 67, 0, 62, 0], [55, 59, 62], [43, 50]]
      ]
    },
    galope: {
      bpm: 154,
      lead: "square",
      bars: [
        [[74, 74, 78, 81, 78, 76, 74, 0], [57, 62, 66], [38, 45]],
        [[72, 76, 79, 84, 81, 79, 76, 72], [55, 60, 64], [36, 43]],
        [[71, 74, 79, 83, 81, 79, 74, 71], [55, 59, 62], [43, 50]],
        [[69, 73, 76, 81, 76, 73, 71, 73], [57, 61, 64], [45, 52]],
        [[74, 78, 81, 86, 85, 81, 78, 81], [57, 62, 66], [38, 45]],
        [[84, 81, 79, 76, 79, 76, 74, 72], [55, 60, 64], [36, 43]],
        [[71, 74, 79, 74, 73, 76, 81, 76], [55, 59, 62], [43, 45]],
        [[74, 81, 78, 76, 74, 0, 62, 0], [57, 62, 66], [38, 45]]
      ]
    },
    festival: {
      bpm: 96,
      lead: "triangle",
      bars: [
        [[74, 0, 69, 78, 76, 0, 74, 0], [54, 57, 62], [38, 45]],
        [[71, 0, 74, 79, 78, 76, 74, 0], [55, 59, 62], [43, 50]],
        [[74, 0, 69, 78, 81, 0, 78, 76], [54, 59, 62], [47, 42]],
        [[73, 0, 76, 74, 73, 0, 69, 0], [57, 61, 64], [45, 52]],
        [[78, 0, 81, 83, 81, 0, 78, 0], [54, 59, 62], [47, 42]],
        [[76, 0, 74, 71, 79, 0, 78, 0], [55, 59, 62], [43, 50]],
        [[76, 0, 71, 74, 76, 79, 78, 0], [55, 59, 64], [40, 47]],
        [[73, 0, 76, 78, 81, 0, 76, 0], [57, 61, 64], [45, 52]],
        [[74, 0, 69, 78, 76, 0, 74, 0], [54, 57, 62], [38, 45]],
        [[71, 74, 79, 0, 78, 76, 74, 0], [55, 59, 62], [43, 50]],
        [[73, 0, 76, 78, 76, 0, 73, 69], [57, 61, 64], [45, 52]],
        [[74, 0, 78, 0, 81, 0, 0, 0], [54, 57, 62], [38, 45]]
      ]
    }
  };

  let context, master, musicBus, effectsBus;
  let enabled = false, latestEnable = 0;
  let track = "vale", musicVolume = .6, timer, step = 0, nextNote = 0;
  const musicVoices = new Set(), effectVoices = new Set();
  const hz = note => 440 * 2 ** ((note - 69) / 12);

  function voice(bus, voices, {at, frequency, endFrequency, duration, volume, type, attack = .012}) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, at);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, at + duration);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(volume, at + Math.min(attack, duration / 3));
    envelope.gain.exponentialRampToValueAtTime(.0001, at + duration);
    oscillator.connect(envelope).connect(bus);
    voices.add(oscillator);
    oscillator.onended = () => {
      voices.delete(oscillator);
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start(at);
    oscillator.stop(at + duration + .007);
  }

  function stopVoices(voices) {
    for (const oscillator of voices) {
      oscillator.stop();
      oscillator.disconnect();
    }
    voices.clear();
  }

  function scheduleMusic() {
    if (!enabled || context.state !== "running" || track === "off") return;
    const song = tracks[track];
    const interval = 30 / song.bpm;
    const bright = track === "galope";
    const festival = track === "festival";
    if (nextNote < context.currentTime) nextNote = context.currentTime + .018;
    while (nextNote < context.currentTime + .14) {
      const beat = step % 8;
      const [melody, chord, bass] = song.bars[Math.floor(step / 8)];
      const note = (midi, duration, volume, type, offset = 0) => {
        if (midi) voice(musicBus, musicVoices, {at: nextNote + offset, frequency: hz(midi), duration, volume, type});
      };
      const finalBar = Math.floor(step / 8) === song.bars.length - 1;
      if (festival) {
        const lead = melody[beat];
        note(lead, interval * (finalBar && beat === 4 ? 3.25 : 1.65), .094, song.lead);
        if (lead && (beat === 0 || beat === 4)) {
          note(lead + 12, interval * .88, .027, "sine", .012);
          note(lead, interval * 1.16, .023, "sine", interval * .75);
        }
        if (beat % 2 === 1) note(chord[(beat >> 1) % 3] + 12, interval * 1.25, .038, "sine", .018);
      } else {
        note(melody[beat], interval * (finalBar && beat === 4 ? 1.5 : .76), bright ? .062 : .13, song.lead);
        note(chord[[0, 2, 1, 2, 0, 2, 1, 2][beat]] + 12, interval * .68, bright ? .040 : .033, "sine", .027);
      }
      if (beat % 4 === 0 || (bright && beat % 4 === 2)) {
        note(bass[beat < 4 ? 0 : 1], interval * (festival ? 3.2 : bright ? 1.05 : 1.72), festival ? .11 : .10, "triangle");
      }
      if (bright && (beat === 1 || beat === 3 || beat === 5 || beat === 7)) {
        voice(musicBus, musicVoices, {at:nextNote, frequency:125, endFrequency:68, duration:.055, volume:.044, type:"triangle", attack:.002});
      }
      step = (step + 1) % (song.bars.length * 8);
      nextNote += interval;
    }
  }

  function restartMusic() {
    clearInterval(timer);
    stopVoices(musicVoices);
    if (!enabled || track === "off") return;
    step = 0;
    nextNote = context.currentTime + .025;
    scheduleMusic();
    timer = setInterval(scheduleMusic, 35);
  }

  async function enable() {
    if (enabled) return true;
    const request = ++latestEnable;
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (!AudioEngine) return false;
    try {
      if (!context) {
        context = new AudioEngine();
        master = context.createGain();
        musicBus = context.createGain();
        effectsBus = context.createGain();
        master.gain.value = .78;
        musicBus.gain.value = musicVolume;
        musicBus.connect(master);
        effectsBus.connect(master);
        master.connect(context.destination);
      }
      if (context.state !== "running") await context.resume();
    } catch {
      return false;
    }
    if (request !== latestEnable || context.state !== "running") return false;
    enabled = true;
    restartMusic();
    return true;
  }

  function disable() {
    ++latestEnable;
    enabled = false;
    restartMusic();
    stopVoices(effectVoices);
  }

  function setTrack(key) {
    if (!Object.hasOwn(tracks, key) && key !== "off") return;
    if (track === key) return;
    track = key;
    restartMusic();
  }

  function setMusicVolume(volume) {
    if (!Number.isFinite(volume)) return;
    musicVolume = Math.min(1, Math.max(0, volume));
    if (musicBus) musicBus.gain.setTargetAtTime(musicVolume, context.currentTime, .018);
  }

  function tone(frequency, duration, volume, type = "sine", delay = 0) {
    if (!enabled || context.state !== "running" || volume <= 0) return;
    voice(effectsBus, effectVoices, {at:context.currentTime + delay, frequency, duration, volume, type});
  }

  function effect(kind) {
    if (!enabled || context.state !== "running") return;
    const at = context.currentTime + .008;
    const slide = (frequency, endFrequency, duration, volume, type, delay = 0) => {
      voice(effectsBus, effectVoices, {at:at + delay, frequency, endFrequency, duration, volume, type, attack:.006});
    };
    if (kind === "boost") {
      slide(190, 1020, .23, .22, "triangle");
      slide(470, 1440, .17, .075, "sine", .035);
      tone(1046, .15, .13, "sine", .14);
      tone(1568, .30, .10, "triangle", .22);
    } else if (kind === "troll") {
      slide(390, 98, .26, .17, "sawtooth");
      slide(190, 84, .20, .16, "triangle", .18);
      slide(120, 178, .09, .20, "sine", .32);
      slide(116, 54, .16, .20, "triangle", .40);
      tone(277, .12, .07, "sine", .43);
    }
  }

  return {enable, disable, setTrack, setMusicVolume, effect, tone};
}
