// Snow and playable fairy lights, shown from 1 December to 6 January.
// Add ?christmas to any URL to preview them out of season.
(() => {
  const now = new Date();
  const inSeason = now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6);
  if (!inSeason && !new URLSearchParams(location.search).has("christmas")) return;

  const STORAGE_KEY = "christmas";
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  // ---- Sound: power chords through a waveshaper --------------------------

  let audio;

  function getAudio() {
    if (!audio) {
      const ctx = new AudioContext();
      const drive = ctx.createWaveShaper();
      drive.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh((i / 511.5 - 1) * 12));
      drive.oversample = "4x";
      const cabinet = ctx.createBiquadFilter();
      cabinet.type = "lowpass";
      cabinet.frequency.value = 2600;
      const volume = ctx.createGain();
      volume.gain.value = 0.12;
      drive.connect(cabinet).connect(volume).connect(ctx.destination);
      audio = { ctx, input: drive };
    }
    audio.ctx.resume();
    return audio;
  }

  function pluck(midi, delay = 0, length = 0.6, level = 0.35) {
    const { ctx, input } = getAudio();
    const start = ctx.currentTime + 0.02 + delay;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    gain.connect(input);
    for (const interval of [0, 7]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = 440 * 2 ** ((midi + interval - 69) / 12);
      osc.connect(gain);
      osc.start(start);
      osc.stop(start + length);
    }
  }

  // ---- Lights ------------------------------------------------------------

  // G natural minor from G3; the first three bulbs hold the bell motif.
  const NOTES = [
    ["G", 55], ["A", 57], ["B flat", 58], ["C", 60], ["D", 62],
    ["E flat", 63], ["F", 65], ["high G", 67],
  ];
  const COLOURS = ["#ef4444", "#facc15", "#22c55e", "#3b82f6"];
  const SECRET = "2120"; // bulbs 3, 2, 3, 1
  const MOTIF = [[2, 0, 2], [1, 2, 1], [2, 3, 1], [0, 4, 2]]; // bulb, eighth-note offset, length
  const BASS = [43, 41, 39, 38, 43, 41, 39, 38];
  const EIGHTH = 0.17;

  let bulbs = [];
  let played = "";
  let timers = [];
  let songPlaying = false;

  function light(index, ms = 350) {
    const bulb = bulbs[index];
    if (!bulb) return;
    bulb.classList.add("is-lit");
    timers.push(setTimeout(() => bulb.classList.remove("is-lit"), ms));
  }

  function playSong() {
    songPlaying = true;
    const lead = 0.4;
    BASS.forEach((bass, bar) => {
      const barStart = lead + bar * 6 * EIGHTH;
      pluck(bass, barStart, 6 * EIGHTH, 0.3);
      for (const [index, offset, length] of MOTIF) {
        const at = barStart + offset * EIGHTH;
        pluck(NOTES[index][1] + 12, at, length * EIGHTH, 0.3);
        timers.push(setTimeout(() => light(index, 120), at * 1000));
      }
    });
    const end = lead + BASS.length * 6 * EIGHTH;
    pluck(43, end, 2, 0.4);
    timers.push(setTimeout(() => {
      bulbs.forEach((_, index) => light(index, 1500));
      snow.burst();
      songPlaying = false;
    }, end * 1000));
  }

  function press(index) {
    if (songPlaying) return;
    light(index);
    pluck(NOTES[index][1]);
    played = (played + index).slice(-SECRET.length);
    if (played === SECRET) {
      played = "";
      playSong();
    }
  }

  function buildLights() {
    const lights = document.createElement("div");
    lights.className = "xmas-lights print:hidden";
    const wire = document.createElement("div");
    wire.className = "xmas-wire";
    wire.setAttribute("role", "group");
    wire.setAttribute("aria-label", "Playable fairy lights");
    bulbs = NOTES.map(([name], index) => {
      const bulb = document.createElement("button");
      bulb.type = "button";
      bulb.className = "xmas-bulb";
      bulb.setAttribute("aria-label", `Bulb ${index + 1}, plays ${name}`);
      bulb.style.setProperty("--bulb", COLOURS[index % COLOURS.length]);
      bulb.style.setProperty("--delay", `${-index * 0.7}s`);
      bulb.addEventListener("click", () => press(index));
      wire.append(bulb);
      return bulb;
    });
    const hint = document.createElement("p");
    hint.className = "xmas-hint";
    hint.textContent = "🎸 Sound on. Try bulbs 3, 2, 3, 1";
    lights.append(wire, hint);
    return lights;
  }

  // ---- Snow --------------------------------------------------------------

  const snow = (() => {
    const COLUMN = 6;
    const MAX_DEPTH = 26;
    const canvas = document.createElement("canvas");
    canvas.className = "xmas-snow";
    canvas.setAttribute("aria-hidden", "true");
    const ctx = canvas.getContext("2d");
    const pointer = { x: -999, y: -999 };
    let width = 0;
    let height = 0;
    let flakes = [];
    let depth = [];
    let frame = 0;
    let last = 0;

    const spawn = (y = -10) => ({
      x: Math.random() * width,
      y,
      r: 1 + Math.random() * 2.5,
      speed: 25 + Math.random() * 45,
      phase: Math.random() * Math.PI * 2,
      push: 0,
    });

    function resize() {
      const ratio = Math.min(devicePixelRatio || 1, 2);
      width = innerWidth;
      height = innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const columns = Math.ceil(width / COLUMN) + 1;
      depth = Array.from({ length: columns }, (_, i) => depth[i] || 0);
      const count = Math.min(140, Math.round(width / 9));
      flakes = Array.from({ length: count }, (_, i) => flakes[i] || spawn(Math.random() * height));
    }

    function settle(flake) {
      const i = Math.max(0, Math.min(depth.length - 1, Math.round(flake.x / COLUMN)));
      for (let j = -2; j <= 2; j++) {
        if (depth[i + j] === undefined) continue;
        depth[i + j] = Math.min(MAX_DEPTH, depth[i + j] + flake.r * (0.5 - Math.abs(j) * 0.15));
      }
    }

    function draw(time) {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      ctx.clearRect(0, 0, width, height);
      // White flakes vanish on the light theme, so use a cool blue there.
      const dark = document.documentElement.classList.contains("dark");
      ctx.fillStyle = dark ? "rgba(255,255,255,0.8)" : "rgba(125,165,205,0.7)";

      ctx.beginPath();
      flakes = flakes.filter((flake) => {
        const dx = flake.x - pointer.x;
        const dy = flake.y - pointer.y;
        const distance = Math.hypot(dx, dy) || 1;
        if (distance < 110) {
          flake.push += (dx / distance) * (110 - distance) * 12 * dt;
          flake.y += (dy / distance) * (110 - distance) * 1.5 * dt;
        }
        flake.push *= 1 - 2 * dt;
        flake.x += (Math.sin(time / 1400 + flake.phase) * 14 + flake.push) * dt;
        flake.x = (flake.x + width) % width;
        flake.y += flake.speed * dt;
        const ground = height - (depth[Math.round(flake.x / COLUMN)] || 0);
        if (flake.y > ground) {
          settle(flake);
          if (flake.extra) return false;
          Object.assign(flake, spawn());
        }
        ctx.moveTo(flake.x + flake.r, flake.y);
        ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
        return true;
      });
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, height);
      depth.forEach((d, i) => ctx.lineTo(i * COLUMN, height - d));
      ctx.lineTo(width, height);
      ctx.fill();
    }

    addEventListener("pointermove", (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => {
      pointer.x = pointer.y = -999;
    });
    addEventListener("resize", () => canvas.isConnected && resize());

    function stop() {
      cancelAnimationFrame(frame);
      canvas.remove();
    }

    return {
      start() {
        if (reducedMotion.matches || canvas.isConnected) return;
        document.body.append(canvas);
        resize();
        last = performance.now();
        frame = requestAnimationFrame(draw);
      },
      stop,
      burst() {
        if (!canvas.isConnected) return;
        for (let i = 0; i < 150; i++) {
          flakes.push({ ...spawn(-Math.random() * 200), extra: true, speed: 90 + Math.random() * 120 });
        }
      },
    };
  })();

  // ---- On/off ------------------------------------------------------------

  let lights;

  function setEnabled(enabled) {
    toggle.setAttribute("aria-pressed", String(enabled));
    toggle.title = enabled ? "Turn decorations off" : "Turn decorations on";
    if (enabled) {
      lights = buildLights();
      document.querySelector("body > header")?.after(lights);
      snow.start();
      return;
    }
    timers.forEach(clearTimeout);
    timers = [];
    songPlaying = false;
    played = "";
    audio?.ctx.close();
    audio = undefined;
    lights?.remove();
    snow.stop();
  }

  function readPreference() {
    try { return localStorage.getItem(STORAGE_KEY) !== "off"; } catch { return true; }
  }

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "xmas-toggle print:hidden";
  toggle.textContent = "❄️";
  toggle.setAttribute("aria-label", "Christmas decorations");
  toggle.addEventListener("click", () => {
    const enabled = toggle.getAttribute("aria-pressed") !== "true";
    try { localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off"); } catch {}
    setEnabled(enabled);
  });
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) snow.stop();
    else if (toggle.getAttribute("aria-pressed") === "true") snow.start();
  });

  document.body.append(toggle);
  setEnabled(readPreference());
})();
