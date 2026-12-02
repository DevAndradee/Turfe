"use strict";

(() => {
  const transitionKey = "turfe-scene-arrival";
  const departureTime = 690;
  const arrivalTime = 700;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const body = document.body;
  const layer = document.querySelector(".game-transition");
  const entrance = document.querySelector("[data-enter-game]");
  const soundButton = document.getElementById("titleSound");
  const soundLabel = document.getElementById("titleSoundLabel");
  const audio = entrance && typeof createTurfeAudio === "function" ? createTurfeAudio() : null;

  let leaving = false;
  let departureTimer;
  let arrivalEnd = 0;
  let musicPlaying = false;
  let explicitlyMuted = false;

  function requestArrival(destination) {
    try {
      sessionStorage.setItem(transitionKey, JSON.stringify({
        pathname: destination.pathname,
        timestamp: Date.now()
      }));
    } catch {}
  }

  function beginArrival() {
    try {
      const pending = JSON.parse(sessionStorage.getItem(transitionKey));
      if (!pending) return;
      const age = Date.now() - pending.timestamp;
      if (!Number.isFinite(age) || age < 0 || age > 30000) {
        sessionStorage.removeItem(transitionKey);
        return;
      }
      if (pending.pathname !== location.pathname) return;
      sessionStorage.removeItem(transitionKey);
    } catch {
      return;
    }

    if (!layer || reducedMotion.matches) return;
    body.classList.add("game-arriving");
    arrivalEnd = performance.now() + arrivalTime;
    setTimeout(() => body.classList.remove("game-arriving"), arrivalTime);
  }

  function showMusicState() {
    soundButton?.setAttribute("aria-pressed", String(musicPlaying));
    if (soundLabel) soundLabel.textContent = musicPlaying ? "Desligar música" : "Ligar música";
  }

  function playEntranceJingle() {
    if (!audio || explicitlyMuted) return;
    audio.setTrack("off");
    audio.enable().then(enabled => {
      if (!enabled || !leaving) return;
      audio.tone(392, .13, .105, "triangle");
      audio.tone(587.33, .14, .10, "triangle", .065);
      audio.tone(783.99, .19, .105, "sine", .13);
      audio.tone(1046.5, .23, .085, "triangle", .19);
      audio.tone(523.25, .21, .065, "sine", .19);
    }).catch(() => {});
  }

  function enterScene(url, jingle = false) {
    if (leaving) return;
    const destination = new URL(url, location.href);
    const animate = Boolean(layer && !reducedMotion.matches);
    const playSound = Boolean(jingle && audio && !explicitlyMuted);
    leaving = true;
    body.classList.remove("game-arriving");
    if (animate) body.classList.add("game-leaving");
    if (jingle) entrance?.setAttribute("aria-disabled", "true");
    if (playSound) playEntranceJingle();

    const navigate = () => {
      if (animate) requestArrival(destination);
      location.assign(destination.href);
    };
    if (animate || playSound) {
      departureTimer = setTimeout(navigate, animate ? departureTime : 445);
    } else {
      navigate();
    }
  }

  beginArrival();
  window.turfeScene = {
    go: url => enterScene(url),
    get arrivalDelay() {
      return Math.max(0, Math.ceil(arrivalEnd - performance.now()));
    }
  };

  for (const link of document.querySelectorAll("[data-enter-game], [data-scene-link]")) {
    link.addEventListener("click", event => {
      if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      event.preventDefault();
      if (leaving) return;
      link.closest("dialog[open]")?.close();
      enterScene(link.href, link === entrance);
    });
  }

  if (audio && soundButton) {
    audio.setMusicVolume(.46);
    soundButton.addEventListener("click", async () => {
      if (leaving) return;
      if (musicPlaying) {
        audio.disable();
        musicPlaying = false;
        explicitlyMuted = true;
      } else {
        soundButton.disabled = true;
        audio.setTrack("festival");
        try {
          const enabled = await audio.enable();
          if (!leaving && enabled) {
            musicPlaying = true;
            explicitlyMuted = false;
          }
        } catch {}
        soundButton.disabled = false;
      }
      showMusicState();
    });
  }

  window.addEventListener("pagehide", () => {
    clearTimeout(departureTimer);
    audio?.disable();
  });

  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    leaving = false;
    arrivalEnd = 0;
    body.classList.remove("game-leaving", "game-arriving");
    entrance?.removeAttribute("aria-disabled");
    musicPlaying = false;
    showMusicState();
  });
})();
