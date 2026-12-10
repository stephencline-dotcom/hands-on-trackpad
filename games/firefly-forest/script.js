(() => {
  "use strict";

  const fireflyArena =
    document.getElementById("fireflyArena");

  const fireflyField =
    document.getElementById("fireflyField");

  const fireflyStartButton =
    document.getElementById("fireflyStartButton");

  const fireflyStatus =
    document.getElementById("fireflyStatus");

  const fireflyJarCount =
    document.getElementById("fireflyJarCount");

  const fireflyGoal =
    document.getElementById("fireflyGoal");

  const fireflyLevelDisplay =
    document.getElementById("fireflyLevel");

  const fireflyMissesDisplay =
    document.getElementById("fireflyMisses");

  const fireflyTimeDisplay =
    document.getElementById("fireflyTime");

  const fireflyClickWarning =
    document.getElementById("fireflyClickWarning");

  const trackpadScene =
    document.getElementById("fireflyTrackpadScene");

  const trackpadLeftHand =
    document.getElementById("fireflyTrackpadLeftHand");

  const trackpadRightHand =
    document.getElementById("fireflyTrackpadRightHand");

  const trackpadPressIndicator =
    trackpadScene
      ? trackpadScene.querySelector(
          ".imported-trackpad-press-indicator"
        )
      : null;

  if (
    !fireflyArena ||
    !fireflyField ||
    !fireflyStartButton ||
    !fireflyStatus
  ) {
    return;
  }

  const FIREFLY_SETTINGS_KEY =
    "moving-sound-admin-settings-v1";

  const DEFAULT_FIREFLY_LEVELS = [
    {
      goal: 5,
      timeLimit: 35,
      targetSize: 92,
      missesAllowed: 3,
      targetLifetimeSeconds: 0,
      decoyCount: 0,
    },
    {
      goal: 8,
      timeLimit: 35,
      targetSize: 56,
      missesAllowed: 3,
      targetLifetimeSeconds: 4,
      decoyCount: 0,
    },
    {
      goal: 8,
      timeLimit: 30,
      targetSize: 68,
      missesAllowed: 3,
      targetLifetimeSeconds: 0,
      decoyCount: 0,
    },
    {
      goal: 10,
      timeLimit: 30,
      targetSize: 54,
      missesAllowed: 3,
      targetLifetimeSeconds: 0,
      decoyCount: 5,
    },
  ];

  function clampFireflyInteger(
    value,
    min,
    max,
    fallback
  ) {
    const parsed = Number.parseInt(value, 10);

    if (!Number.isFinite(parsed)) {
      return fallback;
    }

    return Math.min(max, Math.max(min, parsed));
  }

  function normalizeFireflyLevel(level, defaults) {
    const source =
      level && typeof level === "object"
        ? level
        : {};

    const lifetime =
      Number(source.targetLifetimeSeconds);

    return {
      goal: clampFireflyInteger(
        source.goal,
        1,
        100,
        defaults.goal
      ),
      timeLimit: clampFireflyInteger(
        source.timeLimit,
        10,
        300,
        defaults.timeLimit
      ),
      missesAllowed: clampFireflyInteger(
        source.missesAllowed,
        1,
        20,
        defaults.missesAllowed
      ),
      targetSize: clampFireflyInteger(
        source.targetSize,
        36,
        120,
        defaults.targetSize
      ),
      targetLifetimeSeconds:
        Number.isFinite(lifetime)
          ? Math.min(15, Math.max(0, lifetime))
          : defaults.targetLifetimeSeconds,
      decoyCount: clampFireflyInteger(
        source.decoyCount,
        0,
        12,
        defaults.decoyCount
      ),
    };
  }

  // Teacher settings are shared by the classroom server, never taken from a student browser cache.
  let FIREFLY_LEVELS = DEFAULT_FIREFLY_LEVELS.map(level=>({...level}));
  let fireflySettingsReady=false,fireflySettingsEnabled=false,fireflySettingsRequest=null,fireflyStartPending=false;
  function fireflyStartBlocked(){return document.hidden||document.body.classList.contains('student-screen-frozen')||Boolean(document.getElementById('trackpadNameOverlay')?.getClientRects().length);}
  function readSharedFireflySettings(){
    if(fireflySettingsRequest)return fireflySettingsRequest;
    fireflyStartButton.disabled=true;
    fireflySettingsRequest=(async()=>{let timeout;try{
      const controller=new AbortController();timeout=setTimeout(()=>controller.abort(),7000);
      const response=await fetch('/api/settings?confirmed=1',{cache:'no-store',credentials:'same-origin',signal:controller.signal});
      if(!response.ok||response.redirected||!(response.headers.get('content-type')||'').includes('application/json'))throw Error('Classroom settings unavailable');
      const data=await response.json(),levels=data.fireflyForestLevels??data.movingSoundSettings?.fireflyForestLevels;
      if(!Array.isArray(levels)||levels.length!==DEFAULT_FIREFLY_LEVELS.length)throw Error('Restart the server to load Firefly Forest settings.');
      FIREFLY_LEVELS=DEFAULT_FIREFLY_LEVELS.map((d,i)=>normalizeFireflyLevel(levels[i],d));fireflySettingsReady=true;fireflySettingsEnabled=data.fireflyForestGameActive!==false;
      if(!fireflySettingsEnabled){fireflyStartButton.hidden=false;fireflyStartButton.textContent='Check again';fireflyStatus.textContent='Your teacher has turned off Firefly Forest.';}
      return fireflySettingsEnabled;
    }catch(error){if(!fireflySettingsReady){fireflyStartButton.hidden=false;fireflyStartButton.textContent='Check settings again';fireflyStatus.textContent=error.message==='Restart the server to load Firefly Forest settings.'?error.message:'We could not check your classroom. Click Check settings again.';return false;}
      return fireflySettingsEnabled;
    }finally{clearTimeout(timeout);fireflySettingsRequest=null;fireflyStartButton.disabled=false;}})();
    return fireflySettingsRequest;
  }
  async function startPracticeRound(){if(fireflyStartPending||fireflyGameRunning||fireflyStartBlocked())return;fireflyStartPending=true;try{if(!await readSharedFireflySettings()||fireflyStartBlocked())return;startConfirmedFireflyRound();}finally{fireflyStartPending=false;}}

  let currentLevelIndex = 0;
  let firefliesCollected = 0;
  let fireflyMissesRemaining = 0;
  let currentFirefly = null;
  let currentFireflyExpireTimer = null;
  let currentFireflyFadeTimer = null;
  let activeFireflies = [];
  let glowingFirefly = null;
  let lastFireflyPosition = null;
  let fireflyGameRunning = false;
  let fireflyTimeLeft = 0;
  let fireflyTimerAnimationId = 0;
  let fireflyTimerLastTimestamp = 0;
  let fireflyLevelResult = null;

  const clickGameCore =
    window.ClickGameCore &&
    typeof window.ClickGameCore.create === "function"
      ? window.ClickGameCore.create({
          responseLockMs: 650,
          onRapidClick: () => {
            fireflyStatus.textContent =
              "Click once, then wait.";
          },
        })
      : null;

  const fireflySoundButton =
    document.getElementById("fireflySoundButton");

  const fireflyNightSounds =
    new Audio("../../sounds/nightsounds.mp3");

  const fireflyZapSound =
    new Audio("../../sounds/zap.mp3");

  fireflyNightSounds.loop = true;
  fireflyNightSounds.preload = "auto";
  fireflyNightSounds.volume = 0.45;

  fireflyZapSound.preload = "auto";

  let fireflySoundEnabled = true;

  function updateFireflySoundButton() {
    if (!fireflySoundButton) {
      return;
    }

    fireflySoundButton.textContent =
      fireflySoundEnabled ? "🔊" : "🔇";

    fireflySoundButton.setAttribute(
      "aria-pressed",
      String(!fireflySoundEnabled)
    );

    fireflySoundButton.setAttribute(
      "aria-label",
      fireflySoundEnabled
        ? "Sound on"
        : "Sound off"
    );

    fireflySoundButton.title =
      fireflySoundEnabled
        ? "Sound on"
        : "Sound off";
  }

  function playFireflyZap() {
    if (!fireflySoundEnabled) {
      return;
    }

    try {
      fireflyZapSound.currentTime = 0;

      const playPromise =
        fireflyZapSound.play();

      if (
        playPromise &&
        typeof playPromise.catch === "function"
      ) {
        playPromise.catch(() => {});
      }
    } catch {
      // Ignore audio playback failures.
    }
  }

  function startFireflyNightSounds() {
    if (
      !fireflySoundEnabled ||
      !fireflyGameRunning
    ) {
      return;
    }

    const playPromise =
      fireflyNightSounds.play();

    if (
      playPromise &&
      typeof playPromise.catch === "function"
    ) {
      playPromise.catch(() => {});
    }
  }

  function pauseFireflyNightSounds() {
    fireflyNightSounds.pause();
  }

  const fireflyTrackpadGuide =
    window.trackpadGuide &&
    typeof window.trackpadGuide.create === "function" &&
    trackpadScene &&
    trackpadLeftHand &&
    trackpadRightHand
      ? window.trackpadGuide.create({
          scene: trackpadScene,
          leftHand: trackpadLeftHand,
          rightHand: trackpadRightHand,
          pressIndicator: trackpadPressIndicator,
          pointerSpace: "viewport",
          togglePressIndicator: true,
          toggleScenePressedClass: true,
        })
      : null;

  function handlePointerMove(event) {
    if (!fireflyTrackpadGuide) {
      return;
    }

    fireflyTrackpadGuide.updateFromPointerEvent(event);
  }

  function handlePointerDown(event) {
    if (!fireflyTrackpadGuide) {
      return;
    }

    fireflyTrackpadGuide.updateFromPointerEvent(event);
    fireflyTrackpadGuide.setPressed(true);
  }

  function handlePointerUp(event) {
    if (!fireflyTrackpadGuide) {
      return;
    }

    fireflyTrackpadGuide.updateFromPointerEvent(event);
    fireflyTrackpadGuide.setPressed(false);
  }

  function stopFireflyTimer() {
    if (fireflyTimerAnimationId) {
      window.cancelAnimationFrame(
        fireflyTimerAnimationId
      );
      fireflyTimerAnimationId = 0;
    }

    fireflyTimerLastTimestamp = 0;
  }

  function updateFireflyTimeDisplay() {
    if (!fireflyTimeDisplay) {
      return;
    }

    fireflyTimeDisplay.textContent =
      String(Math.max(0, Math.ceil(fireflyTimeLeft)));
  }

  function stepFireflyTimer(timestamp) {
    if (!fireflyGameRunning) {
      stopFireflyTimer();
      return;
    }

    if (!fireflyTimerLastTimestamp) {
      fireflyTimerLastTimestamp = timestamp;
    }

    const elapsedSeconds = Math.min(
      0.25,
      Math.max(
        0,
        (timestamp - fireflyTimerLastTimestamp) / 1000
      )
    );

    fireflyTimerLastTimestamp = timestamp;
    fireflyTimeLeft = Math.max(
      0,
      fireflyTimeLeft - elapsedSeconds
    );

    updateFireflyTimeDisplay();

    if (fireflyTimeLeft <= 0) {
      stopFireflyTimer();

      showFireflyFailure(
        "Time is up. Try the level again."
      );

      return;
    }

    fireflyTimerAnimationId =
      window.requestAnimationFrame(
        stepFireflyTimer
      );
  }

  function startFireflyTimer() {
    stopFireflyTimer();

    fireflyTimerLastTimestamp = 0;

    fireflyTimerAnimationId =
      window.requestAnimationFrame(
        stepFireflyTimer
      );
  }

  function pauseFireflyGameplay() {
    fireflyGameRunning = false;
    stopFireflyTimer();
    pauseFireflyNightSounds();

    if (clickGameCore) {
      clickGameCore.pause();
    }
  }

  function getCurrentLevel() {
    return FIREFLY_LEVELS[currentLevelIndex];
  }

  function prepareCurrentFireflyLevel() {
    clearAllFireflies();

    fireflyGameRunning = false;
    firefliesCollected = 0; window.classroomScores?.begin('firefly-forest');
    fireflyMissesRemaining =
      getCurrentLevel().missesAllowed;
    fireflyTimeLeft =
      getCurrentLevel().timeLimit;
    lastFireflyPosition = null;

    if (clickGameCore) {
      clickGameCore.reset();
      clickGameCore.pause();
    }

    if (fireflyLevelResult) {
      fireflyLevelResult.hide();
    }

    updateProgress();

    fireflyStartButton.hidden = false;
    fireflyStartButton.textContent =
      `Start Level ${currentLevelIndex + 1}`;

    fireflyStatus.textContent =
      `Level ${currentLevelIndex + 1} ready. Click Start Level when you are ready.`;
  }

  function prepareNextFireflyLevel() {
    if (currentLevelIndex >= FIREFLY_LEVELS.length - 1) {
      return;
    }

    currentLevelIndex += 1;
    prepareCurrentFireflyLevel();
  }

  function playFireflyAgain() {
    currentLevelIndex = 0;

    if (fireflyLevelResult) {
      fireflyLevelResult.hide();
    }

    startPracticeRound();
  }

  function showFireflyLevelComplete() {
    pauseFireflyGameplay();

    const completedLevel = currentLevelIndex + 1;
    const isFinalLevel =
      currentLevelIndex >= FIREFLY_LEVELS.length - 1;

    fireflyStatus.textContent =
      `Level ${completedLevel} complete!`;

    if (!fireflyLevelResult) {
      return;
    }

    if (isFinalLevel) {
      fireflyLevelResult.showFinal({
        title: "You Did It!",
        message:
          "You completed all 4 Firefly Forest levels!",
        primaryLabel: "Play Again",
      });
      return;
    }

    fireflyLevelResult.showSuccess({
      title: "Level Complete!",
      message:
        `Great job! Click Level Up for Level ${completedLevel + 1}.`,
      primaryLabel: "Level Up",
    });
  }

  function updateProgress() {
    const level = getCurrentLevel();

    if (fireflyLevelDisplay) {
      fireflyLevelDisplay.textContent =
        String(currentLevelIndex + 1);
    }

    if (fireflyJarCount) {
      fireflyJarCount.textContent =
        String(firefliesCollected);
    }

    if (fireflyGoal) {
      fireflyGoal.textContent =
        `${firefliesCollected}/${level.goal}`;
    }

    if (fireflyMissesDisplay) {
      fireflyMissesDisplay.textContent =
        String(fireflyMissesRemaining);
    }

    updateFireflyTimeDisplay();
  }

  function clearCurrentFireflyTimers() {
    if (currentFireflyFadeTimer !== null) {
      window.clearTimeout(currentFireflyFadeTimer);
      currentFireflyFadeTimer = null;
    }

    if (currentFireflyExpireTimer !== null) {
      window.clearTimeout(currentFireflyExpireTimer);
      currentFireflyExpireTimer = null;
    }
  }

  function removeCurrentFirefly() {
    clearCurrentFireflyTimers();

    if (!currentFirefly) {
      return;
    }

    if (clickGameCore) {
      clickGameCore.unregisterTarget(
        currentFirefly
      );
    }

    currentFirefly.remove();
    currentFirefly = null;
  }

  function clearLevelFourFireflies() {
    activeFireflies.forEach((firefly) => {
      if (clickGameCore) {
        clickGameCore.unregisterTarget(firefly);
      }

      firefly.remove();
    });

    activeFireflies = [];
    glowingFirefly = null;
  }

  function clearAllFireflies() {
    removeCurrentFirefly();
    clearLevelFourFireflies();
  }

  function chooseLevelFourGlow() {
    if (activeFireflies.length === 0) {
      glowingFirefly = null;
      return;
    }

    activeFireflies.forEach((firefly) => {
      firefly.classList.remove("is-glowing-target");
      firefly.classList.add("is-dim-target");
      firefly.setAttribute(
        "aria-label",
        "Dim firefly"
      );
    });

    const nextIndex =
      Math.floor(Math.random() * activeFireflies.length);

    glowingFirefly = activeFireflies[nextIndex];
    glowingFirefly.classList.remove("is-dim-target");
    glowingFirefly.classList.add("is-glowing-target");
    glowingFirefly.setAttribute(
      "aria-label",
      "Glowing firefly"
    );
  }

  function chooseFireflyPosition() {
    let position = null;

    for (let attempt = 0; attempt < 12; attempt += 1) {
      const candidate = {
        x: 18 + Math.random() * 60,
        y: 24 + Math.random() * 50,
      };

      if (!lastFireflyPosition) {
        position = candidate;
        break;
      }

      const dx = candidate.x - lastFireflyPosition.x;
      const dy = candidate.y - lastFireflyPosition.y;
      const distance = Math.hypot(dx, dy);

      if (distance >= 18) {
        position = candidate;
        break;
      }
    }

    if (!position) {
      position = {
        x: 20 + Math.random() * 56,
        y: 26 + Math.random() * 46,
      };
    }

    lastFireflyPosition = position;
    return position;
  }

  function showClickOnceWarning() {
    if (!fireflyClickWarning) {
      return;
    }

    fireflyClickWarning.hidden = false;
    fireflyClickWarning.classList.remove("is-visible");

    void fireflyClickWarning.offsetWidth;

    fireflyClickWarning.classList.add("is-visible");

    window.setTimeout(() => {
      fireflyClickWarning.classList.remove("is-visible");
      fireflyClickWarning.hidden = true;
    }, 1200);
  }

  function showFireflyFailure(message) {
    pauseFireflyGameplay();
    clearAllFireflies();

    fireflyStatus.textContent = message;

    if (fireflyLevelResult) {
      fireflyLevelResult.showFailure({
        title: "Try Again!",
        message,
        primaryLabel: "Try Again",
      });
    }
  }

  function applyFireflyMiss(message) {
    if (!fireflyGameRunning) {
      return;
    }

    fireflyMissesRemaining = Math.max(
      0,
      fireflyMissesRemaining - 1
    );

    updateProgress();

    if (fireflyMissesRemaining <= 0) {
      showFireflyFailure(
        "No misses left. Try the level again."
      );
      return;
    }

    fireflyStatus.textContent = message;
  }

  function handleRapidFireflyClick() {
    showClickOnceWarning();

    applyFireflyMiss(
      "Too fast! Click once, then wait."
    );

    if (!fireflyGameRunning) {
      return;
    }

    if (currentFirefly) {
      currentFirefly.classList.add("is-collected");
    }

    window.setTimeout(() => {
      removeCurrentFirefly();

      fireflyStatus.textContent =
        "Try again. Find the glowing firefly and click once.";

      buildLevelDecoys();
      createPracticeFirefly();
    }, 1200);
  }

  function handleDecoyFireflyClick() {
    applyFireflyMiss(
      "Miss! Find the glowing firefly."
    );
  }

  function handleLevelFourWrongFirefly() {
    applyFireflyMiss(
      "Miss! Click only the glowing firefly."
    );
  }

  function handleLevelFourPending({ element }) {
    if (!element || element !== glowingFirefly) {
      return;
    }

    element.classList.add("is-pending");

    fireflyStatus.textContent =
      "Nice click...";
  }

  function handleLevelFourRapidClick({ element }) {
    showClickOnceWarning();

    applyFireflyMiss(
      "Too fast! Click once, then wait."
    );

    if (!fireflyGameRunning || !element) {
      return;
    }

    element.classList.remove("is-pending");
  }

  function handleLevelFourCollected({ element }) {
    if (
      !fireflyGameRunning ||
      !element ||
      element !== glowingFirefly
    ) {
      return;
    }

    firefliesCollected += 1; window.classroomScores?.update('firefly-forest', firefliesCollected);
    updateProgress();

    playFireflyZap();

    element.classList.add("is-collected");

    fireflyStatus.textContent =
      "Great click! You caught the glowing firefly.";

    window.setTimeout(() => {
      if (clickGameCore) {
        clickGameCore.unregisterTarget(element);
      }

      element.remove();

      activeFireflies =
        activeFireflies.filter(
          (firefly) => firefly !== element
        );

      if (glowingFirefly === element) {
        glowingFirefly = null;
      }

      if (firefliesCollected >= getCurrentLevel().goal) {
        clearLevelFourFireflies();
        showFireflyLevelComplete();
        return;
      }

      createLevelFourFirefly();
      chooseLevelFourGlow();

      fireflyStatus.textContent =
        "Find the glowing firefly.";
    }, 350);
  }

  function handleFireflyPending() {
    if (!currentFirefly) {
      return;
    }

    currentFirefly.classList.add("is-pending");

    fireflyStatus.textContent =
      "Nice click...";
  }

  function handleFireflyCollected() {
    firefliesCollected += 1; window.classroomScores?.update('firefly-forest', firefliesCollected);
    updateProgress();

    playFireflyZap();

    fireflyStatus.textContent =
      "Great click! You caught the firefly.";

    if (currentFirefly) {
      currentFirefly.classList.add(
        "is-collected"
      );
    }

    window.setTimeout(() => {
      removeCurrentFirefly();

      if (firefliesCollected >= getCurrentLevel().goal) {
        showFireflyLevelComplete();
        return;
      }

      fireflyStatus.textContent =
        "Find the next glowing firefly.";

      buildLevelDecoys();
      createPracticeFirefly();
    }, 350);
  }

  function createDecoyFirefly() {
    const level = getCurrentLevel();
    const firefly =
      document.createElement("button");

    firefly.type = "button";
    firefly.className =
      "firefly-target is-dim-target";

    firefly.setAttribute(
      "aria-label",
      "Dim firefly"
    );

    firefly.innerHTML = `
      <span class="firefly-glow" aria-hidden="true"></span>
      <span class="firefly-body" aria-hidden="true">
        <span class="firefly-wing firefly-wing-left"></span>
        <span class="firefly-wing firefly-wing-right"></span>
        <span class="firefly-head"></span>
        <span class="firefly-tail"></span>
      </span>
    `;

    const position = chooseFireflyPosition();

    firefly.style.left = `${position.x}%`;
    firefly.style.top = `${position.y}%`;
    firefly.style.width = `${level.targetSize}px`;
    firefly.style.height = `${level.targetSize}px`;

    fireflyField.appendChild(firefly);
    activeFireflies.push(firefly);

    if (!clickGameCore) {
      return;
    }

    clickGameCore.registerTarget(
      firefly,
      {
        id:
          `decoy-firefly-${currentLevelIndex + 1}-${Date.now()}-${activeFireflies.length}`,
        isClickable: () => {
          handleDecoyFireflyClick();
          return false;
        },
      }
    );

    if (
      currentLevelIndex >= 2 &&
      typeof clickGameCore.startTargetMovement === "function"
    ) {
      clickGameCore.startTargetMovement(
        firefly,
        {
          speed: 6,
          minX: 14,
          maxX: 82,
          minY: 22,
          maxY: 76,
        }
      );
    }
  }

  function buildLevelDecoys() {
    clearLevelFourFireflies();

    if (currentLevelIndex === 3) {
      return;
    }

    const decoyCount =
      getCurrentLevel().decoyCount;

    for (
      let index = 0;
      index < decoyCount;
      index += 1
    ) {
      createDecoyFirefly();
    }
  }

  function createLevelFourFirefly() {
    const level = getCurrentLevel();
    const firefly =
      document.createElement("button");

    firefly.type = "button";
    firefly.className =
      "firefly-target is-dim-target";

    firefly.setAttribute(
      "aria-label",
      "Dim firefly"
    );

    firefly.innerHTML = `
      <span class="firefly-glow" aria-hidden="true"></span>
      <span class="firefly-body" aria-hidden="true">
        <span class="firefly-wing firefly-wing-left"></span>
        <span class="firefly-wing firefly-wing-right"></span>
        <span class="firefly-head"></span>
        <span class="firefly-tail"></span>
      </span>
    `;

    const position = chooseFireflyPosition();

    firefly.style.left = `${position.x}%`;
    firefly.style.top = `${position.y}%`;
    firefly.style.width = `${level.targetSize}px`;
    firefly.style.height = `${level.targetSize}px`;

    fireflyField.appendChild(firefly);
    activeFireflies.push(firefly);

    if (!clickGameCore) {
      return;
    }

    clickGameCore.registerTarget(
      firefly,
      {
        id: `level-four-firefly-${Date.now()}-${activeFireflies.length}`,
        isClickable: () => {
          if (firefly !== glowingFirefly) {
            handleLevelFourWrongFirefly();
            return false;
          }

          return true;
        },
        onPending: handleLevelFourPending,
        onClick: handleLevelFourCollected,
        onInvalidated: handleLevelFourRapidClick,
      }
    );

    if (
      typeof clickGameCore.startTargetMovement === "function"
    ) {
      clickGameCore.startTargetMovement(
        firefly,
        {
          speed: 7,
          minX: 14,
          maxX: 82,
          minY: 22,
          maxY: 76,
        }
      );
    }
  }

  function createLevelFourChallenge() {
    clearAllFireflies();

    const targetCount =
      1 + getCurrentLevel().decoyCount;

    for (let index = 0; index < targetCount; index += 1) {
      createLevelFourFirefly();
    }

    chooseLevelFourGlow();

    fireflyStatus.textContent =
      "Click only the glowing firefly.";
  }

  function handleLevelTwoFireflyExpired(firefly) {
    if (
      currentLevelIndex !== 1 ||
      !fireflyGameRunning ||
      firefly !== currentFirefly
    ) {
      return;
    }

    removeCurrentFirefly();

    applyFireflyMiss(
      "Too slow! The firefly flew away."
    );

    if (!fireflyGameRunning) {
      return;
    }

    window.setTimeout(() => {
      if (!fireflyGameRunning) {
        return;
      }

      fireflyStatus.textContent =
        "Find the next firefly before it fades away.";

      buildLevelDecoys();
      createPracticeFirefly();
    }, 300);
  }

  function startLevelTwoFireflyTimer(firefly) {
    if (currentLevelIndex !== 1) {
      return;
    }

    const lifetimeSeconds =
      Number(getCurrentLevel().targetLifetimeSeconds);

    if (
      !Number.isFinite(lifetimeSeconds) ||
      lifetimeSeconds <= 0
    ) {
      return;
    }

    const lifetimeMs =
      Math.round(lifetimeSeconds * 1000);

    const fadeLeadMs =
      Math.min(900, Math.max(300, lifetimeMs * 0.25));

    currentFireflyFadeTimer =
      window.setTimeout(() => {
        if (
          firefly === currentFirefly &&
          fireflyGameRunning
        ) {
          firefly.classList.add("is-expiring");
        }
      }, Math.max(0, lifetimeMs - fadeLeadMs));

    currentFireflyExpireTimer =
      window.setTimeout(() => {
        handleLevelTwoFireflyExpired(firefly);
      }, lifetimeMs);
  }

  function createPracticeFirefly() {
    removeCurrentFirefly();

    const firefly =
      document.createElement("button");

    firefly.type = "button";
    firefly.className =
      "firefly-target";

    firefly.setAttribute(
      "aria-label",
      "Glowing firefly"
    );

    firefly.innerHTML = `
      <span class="firefly-glow" aria-hidden="true"></span>
      <span class="firefly-body" aria-hidden="true">
        <span class="firefly-wing firefly-wing-left"></span>
        <span class="firefly-wing firefly-wing-right"></span>
        <span class="firefly-head"></span>
        <span class="firefly-tail"></span>
      </span>
    `;

    const position = chooseFireflyPosition();
    const level = getCurrentLevel();

    firefly.style.left = `${position.x}%`;
    firefly.style.top = `${position.y}%`;
    firefly.style.width = `${level.targetSize}px`;
    firefly.style.height = `${level.targetSize}px`;

    fireflyField.appendChild(firefly);
    currentFirefly = firefly;

    if (clickGameCore) {
      clickGameCore.registerTarget(
        firefly,
        {
          id: `practice-firefly-${firefliesCollected + 1}`,
          isClickable: () => true,
          onPending: handleFireflyPending,
          onClick: handleFireflyCollected,
          onInvalidated: handleRapidFireflyClick,
        }
      );

      if (
        currentLevelIndex >= 2 &&
        typeof clickGameCore.startTargetMovement === "function"
      ) {
        clickGameCore.startTargetMovement(
          firefly,
          {
            speed: currentLevelIndex === 2 ? 6 : 7,
            minX: 14,
            maxX: 82,
            minY: 22,
            maxY: 76,
          }
        );
      }
    }

    startLevelTwoFireflyTimer(firefly);
  }

  function startConfirmedFireflyRound() {
    removeCurrentFirefly();

    fireflyGameRunning = true;
    firefliesCollected = 0;
    fireflyMissesRemaining =
      getCurrentLevel().missesAllowed;
    fireflyTimeLeft =
      getCurrentLevel().timeLimit;
    lastFireflyPosition = null;

    updateProgress();

    if (clickGameCore) {
      clickGameCore.reset();
      clickGameCore.resume();
    }

    if (currentLevelIndex === 3) {
      createLevelFourChallenge();
    } else {
      fireflyStatus.textContent =
        `Level ${currentLevelIndex + 1}: Find the glowing firefly and click it once.`;

      buildLevelDecoys();
      createPracticeFirefly();
    }

    fireflyStartButton.hidden = true;

    startFireflyTimer();
    startFireflyNightSounds();
  }

  fireflyArena.addEventListener("click", (event) => {
    if (!fireflyGameRunning) {
      return;
    }

    if (
      event.target.closest(".firefly-target") ||
      event.target.closest(".firefly-start-button") ||
      event.target.closest(".level-result-overlay")
    ) {
      return;
    }

    applyFireflyMiss(
      "Miss! Find the glowing firefly and click it."
    );
  });

  if (
    window.LevelResultController &&
    fireflyArena
  ) {
    fireflyLevelResult =
      new window.LevelResultController({
        host: fireflyArena,
        pauseGame: pauseFireflyGameplay,
        onNextLevel: prepareNextFireflyLevel,
        onRetry: startPracticeRound,
        onPlayAgain: playFireflyAgain,
        onHome: () => {
          window.location.href = "../../index.html";
        },
        canPlaySound: () =>
          fireflySoundEnabled,
      });
  }

  if (fireflySoundButton) {
    fireflySoundButton.addEventListener(
      "click",
      () => {
        fireflySoundEnabled =
          !fireflySoundEnabled;

        if (fireflySoundEnabled) {
          startFireflyNightSounds();
        } else {
          pauseFireflyNightSounds();
        }

        updateFireflySoundButton();
      }
    );
  }

  updateFireflySoundButton();

  window.addEventListener(
    "pagehide",
    pauseFireflyNightSounds
  );

  window.addEventListener(
    "pointermove",
    handlePointerMove
  );

  window.addEventListener(
    "pointerdown",
    handlePointerDown
  );

  window.addEventListener(
    "pointerup",
    handlePointerUp
  );

  window.addEventListener(
    "pointercancel",
    handlePointerUp
  );

  fireflyStartButton.addEventListener(
    "click",
    startPracticeRound
  );

  prepareCurrentFireflyLevel();
  fireflyStartButton.disabled=true;
  fireflyStatus.textContent='Checking classroom settings…';
  readSharedFireflySettings().then(ok=>{if(ok&&!fireflyGameRunning)prepareCurrentFireflyLevel();});

  // TEACHER_SKIP_ADAPTER_V1
  window.trackpadTeacherSkipAdapter = { advance() { if (!fireflySettingsReady || !fireflySettingsEnabled || currentLevelIndex >= FIREFLY_LEVELS.length - 1) return false; pauseFireflyGameplay(); fireflyLevelResult?.hide(); prepareNextFireflyLevel(); return true; } };
})();
