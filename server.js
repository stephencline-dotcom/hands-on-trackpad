function normalizeDeerCollisionDifficulty(value) {
  return value === 'medium' || value === 'hard' ? value : 'easy';
}
function normalizeTracingStudioDifficulty(value) {
  return ["easy", "medium", "hard"].includes(value) ? value : "easy";
}
function normalizeLightTapStartingDifficulty(value) {
  return ['easy', 'medium', 'hard'].includes(value) ? value : 'easy';
}
const FIREFLY_FOREST_SHARED_DEFAULTS = [
  {
    goal: 5,
    timeLimit: 35,
    missesAllowed: 3,
    targetSize: 92,
    targetLifetimeSeconds: 0,
    decoyCount: 0,
  },
  {
    goal: 8,
    timeLimit: 35,
    missesAllowed: 3,
    targetSize: 56,
    targetLifetimeSeconds: 4,
    decoyCount: 0,
  },
  {
    goal: 8,
    timeLimit: 30,
    missesAllowed: 3,
    targetSize: 68,
    targetLifetimeSeconds: 0,
    decoyCount: 0,
  },
  {
    goal: 10,
    timeLimit: 30,
    missesAllowed: 3,
    targetSize: 54,
    targetLifetimeSeconds: 0,
    decoyCount: 5,
  },
];
function normalizeSharedFireflyForestLevels(value) {
  const integer=(v,min,max,fallback)=>{const n=Number.parseInt(v,10);return Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback;};
  return FIREFLY_FOREST_SHARED_DEFAULTS.map((d,i)=>{const s=Array.isArray(value)&&value[i]&&typeof value[i]==='object'?value[i]:{};const lifetime=Number(s.targetLifetimeSeconds);return {goal:integer(s.goal,1,100,d.goal),timeLimit:integer(s.timeLimit,10,300,d.timeLimit),missesAllowed:integer(s.missesAllowed,1,20,d.missesAllowed),targetSize:integer(s.targetSize,36,120,d.targetSize),targetLifetimeSeconds:Number.isFinite(lifetime)?Math.min(15,Math.max(0,lifetime)):d.targetLifetimeSeconds,decoyCount:integer(s.decoyCount,0,12,d.decoyCount)};});
}

const http = require("http");
const fs = require("fs");
const path = require("path");
const { normalize: normalizeHomeCardOrder } = require("./home-card-order-model.js");
const { normalize: normalizeRiverVisitorLevels, normalizeCamp: normalizeRiverCampChance } = require("./games/river-trail/visitor-settings.js");
const { createClient } = require("@supabase/supabase-js");
const { createTeacherSessionStore } = require("./teacher-session-store.js");
const { createStudentScreenStore } = require("./student-screen-store.js");

const PORT = Number.parseInt(process.env.PORT || "8000", 10);
const HOST = process.env.HOST || "0.0.0.0";
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");
const { createHoopScoreStore, cleanName: cleanScoreName } = require("./hoop-score-store.js");
const { createBalloonMazeScoreStore } = require("./balloon-maze-score-store.js");
const { createFrogPathScoreStore } = require("./frog-path-score-store.js");
const { createGlobalClassSession } = require("./global-class-session.js");

const SUPABASE_URL =
  process.env.SUPABASE_URL || "";

const SUPABASE_SECRET_KEY =
  process.env.SUPABASE_SECRET_KEY || "";

const supabase =
  SUPABASE_URL && SUPABASE_SECRET_KEY
    ? createClient(
        SUPABASE_URL,
        SUPABASE_SECRET_KEY,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        }
      )
    : null;

/*
 * Temporary live classroom state.
 * This intentionally resets whenever
 * the server restarts.
 */
let liveClassroomState = {
  freezeScreenFeatureEnabled: false,
  freezeScreenArmed: false,
  freezeScreenImmediate: false,
  freezeTimerEndsAt: null,
  freezeStateRevision: 0,
};
const freezeStateEpoch = require("crypto").randomUUID();
// Temporary, server-verified teacher session for Freeze Screen safety.
const crypto = require("crypto");
const FREEZE_TEACHER_PASSWORD = process.env.TRACKPAD_ADMIN_PASSWORD || "";
const TEACHER_LEASE_MS = 30000;
const TEACHER_LOGIN_MS = 8 * 60 * 60 * 1000;
const TEACHER_COOKIE = "trackpad_teacher";
const teacherSessions = new Map();
const studentScreenStore = createStudentScreenStore({ getTeacherSession: token => teacherSessions.get(token) });
const teacherSessionStore = supabase
  ? createTeacherSessionStore({ supabase })
  : null;
let freezeOwner = null;
// A teacher-started timer can finish while the teacher tab is in the background.
let timerOwnerGraceUntil = 0;
function cookieToken(req) {
  const raw = (req.headers.cookie || "").split(";").map(x => x.trim()).find(x => x.startsWith(TEACHER_COOKIE + "="));
  return raw ? raw.slice(TEACHER_COOKIE.length + 1) : "";
}
async function validTeacher(req) {
  if (!teacherSessionStore) {
    throw new Error("Persistent teacher authentication unavailable.");
  }

  if (!req.teacherVerification) {
    req.teacherVerification = (async () => {
      const token = cookieToken(req);
      const result = await teacherSessionStore.verify(token);
      if (!result.authenticated) return null;
      if (!Number.isFinite(result.expiresAt) ||
          result.expiresAt <= Date.now()) return null;
      req.teacherSessionExpiresAt = result.expiresAt;
      return token;
    })();
  }

  return await req.teacherVerification;
}

async function requireTeacher(req, res) {
  try {
    if (await validTeacher(req)) return true;
    sendJson(res, 401, { error: "Teacher login required." });
  } catch {
    sendJson(res, 503, {
      error: "Teacher authentication temporarily unavailable."
    });
  }
  return false;
}

function renewFreezeLease(token, req) {
  if (!token || !req ||
      !Number.isFinite(req.teacherSessionExpiresAt) ||
      req.teacherSessionExpiresAt <= Date.now()) {
    throw new Error("Verified teacher session required.");
  }

  const now = Date.now();

  teacherSessions.set(token, {
    expiresAt: req.teacherSessionExpiresAt,
    freezeLeaseAt: Math.min(
      now + TEACHER_LEASE_MS,
      req.teacherSessionExpiresAt
    )
  });
}
function clearTeacherCookie(res) {
  res.setHeader("Set-Cookie", `${TEACHER_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
}
function checkTeacherLease() {
  studentScreenStore.prune();
  if (freezeOwner) {
    const session = teacherSessions.get(freezeOwner);
    if (!session || Date.now() > session.expiresAt || Date.now() > Math.max(session.freezeLeaseAt, timerOwnerGraceUntil)) {
      freezeOwner = null;
      setLiveFreeze(false);
    }
  }
  for (const [token, session] of teacherSessions) {
    if (Date.now() > session.expiresAt) teacherSessions.delete(token);
  }
}
const teacherLeaseTimer = setInterval(checkTeacherLease, 1000);
teacherLeaseTimer.unref?.();

let freezeTimerHandle = null;

function clearFreezeDeadline() {
  if (freezeTimerHandle !== null) clearTimeout(freezeTimerHandle);
  freezeTimerHandle = null;
  liveClassroomState.freezeTimerEndsAt = null;
}

function setLiveFreeze(armed, immediate = false) {
  timerOwnerGraceUntil = 0;
  clearFreezeDeadline();
  liveClassroomState.freezeScreenArmed = Boolean(armed);
  liveClassroomState.freezeScreenImmediate = Boolean(armed && immediate);
  liveClassroomState.freezeStateRevision++;
}

function applyFreezeFeature(enabled) {
  const next = Boolean(enabled);
  const changed = next !== liveClassroomState.freezeScreenFeatureEnabled;
  liveClassroomState.freezeScreenFeatureEnabled = next;
  if (!next && (liveClassroomState.freezeTimerEndsAt !== null || liveClassroomState.freezeScreenArmed)) { freezeOwner = null; setLiveFreeze(false); }
  else if (changed) liveClassroomState.freezeStateRevision++;
}

function reconcileFreezeDeadline() {
  if (liveClassroomState.freezeTimerEndsAt !== null && Date.now() >= liveClassroomState.freezeTimerEndsAt) {
    const graceUntil = timerOwnerGraceUntil;
    if (Date.now() > graceUntil) {
      checkTeacherLease();
      if (liveClassroomState.freezeTimerEndsAt === null) return;
    }
    setLiveFreeze(liveClassroomState.freezeScreenFeatureEnabled, liveClassroomState.freezeScreenFeatureEnabled);
    if (liveClassroomState.freezeScreenArmed) timerOwnerGraceUntil = graceUntil;
  }
}

function scheduleFreezeDeadline() {
  const revision = liveClassroomState.freezeStateRevision;
  const deadline = liveClassroomState.freezeTimerEndsAt;
  if (deadline === null) return;
  freezeTimerHandle = setTimeout(() => {
    // A cancelled/replaced timer cannot re-arm the classroom after logout or release.
    if (revision !== liveClassroomState.freezeStateRevision || deadline !== liveClassroomState.freezeTimerEndsAt) return;
    freezeTimerHandle = null;
    reconcileFreezeDeadline();
    if (liveClassroomState.freezeTimerEndsAt !== null) scheduleFreezeDeadline();
  }, Math.max(1, deadline - Date.now()));
  freezeTimerHandle.unref?.();
}

function startFreezeDeadline(seconds) {
  setLiveFreeze(false);
  liveClassroomState.freezeTimerEndsAt = Date.now() + seconds * 1000;
  // Release an unattended class one minute after the deadline unless the teacher reconnects.
  timerOwnerGraceUntil = liveClassroomState.freezeTimerEndsAt + 60000;
  scheduleFreezeDeadline();
}

function freezeSnapshot() {
  checkTeacherLease();
  reconcileFreezeDeadline();
  return { ...liveClassroomState, freezeStateEpoch, serverNow: Date.now() };
}

function normalizeTractorLevels(value, defaults) {
  if (!Array.isArray(value) || value.length !== 5) return [...defaults];
  const levels = value.map(v => v === true);
  return levels.some(Boolean) ? levels : [...defaults];
}
function normalizeSenseBuilderLevels(value, defaults) {
  if (!Array.isArray(value) || value.length !== 4) {
    return [...defaults];
  }

  const levels = value.map((enabled) => enabled === true);

  return levels.some(Boolean)
    ? levels
    : [...defaults];
}
function normalizeChickenLittleLevels(value, defaults) {
  if (!Array.isArray(value) || value.length !== 5) {
    return [...defaults];
  }

  const levels = value.map((enabled) => enabled === true);

  return levels.some(Boolean)
    ? levels
    : [...defaults];
}

function normalizeClambakeAdventureLevels(value, defaults) {
  if (!Array.isArray(value) || value.length !== 4) {
    return [...defaults];
  }

  const levels = value.map((enabled) => enabled === true);

  return levels.some(Boolean)
    ? levels
    : [...defaults];
}
function parseSheepRoundupSheepCount(value, fallback) {
  const n = Number(value);
  if (value === undefined || value === null || value === "" || !Number.isFinite(n)) return fallback;
  return Math.min(6, Math.max(1, Math.floor(n)));
}
function parseSheepRoundupExtraSheep(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(5, Math.max(0, Math.floor(n))) : 0;
}
const { normalizeDragonFireIntervals } = require("./games/moving-sound-mini-game/dragon-fire-settings.js");

const DEFAULT_SETTINGS = {
  homeCardOrder: [],
  studentHomeButtonEnabled: true,
  hoopHopperShowTopScores: false,
  hoopHopperShowScoreNames: false,
  studentNameEntryEnabled: false,
  task1RequiredSeconds: 8,
  task1Enabled: true,
  task2RequiredClicks: 10,
  task2Enabled: true,
  task3RequiredDragSeconds: 6,
  task3Enabled: true,
  task4RequiredScrollSeconds: 6,
  task4Enabled: true,
  fullscreenRequireClickAndDrag: false,
  mazeRequireClickAndDrag: false,
  carRequireClickAndDrag: false,
  jackRequireClickAndDrag: false,
  freezeScreenFeatureEnabled: false,
  freezeScreenArmed: false,
  fullscreenGameActive: true,
  mazeGameActive: true,
  carGameActive: true,
  jackGameActive: true,
  lightGameActive: true,
  deerRunNoTimeLimit: false,
  lightTapNoTimeLimit: false,
  deerRunCollisionDifficulty: "easy",
  lightTapStartingDifficulty: "easy",
  tracingStudioDifficulty: "easy",
  streetCarGameActive: true,
  dragonFireIntervalsByLevel: normalizeDragonFireIntervals(null),
  dragonDodgeGameActive: true,
  firefighterRescueGameActive: true,
  martianMadnessGameActive: true,
  bugMeadowGameActive: true,
  senseBuilderGameActive: true,
  senseBuilderRequireClickAndDrag: false,
  senseBuilderLevels: [true, true, true, true],
  tractorJobCrewLevels: [true, false, false, false, false],
  tractorJobCrewGameActive: true,
  johnnyAppleseedGameActive: true,
  chickenLittleGameActive: true,
  tortoisePuzzleGameActive: true,
  tortoisePuzzleVoiceInstructions: true,
  tortoisePuzzleAdventureLength: "medium",
  clambakeAdventureGameActive: true,
  clambakeAdventureDifficulty: "normal",
  clambakeAdventureLevels: [true, true, true, true],
  clambakeAdventureVoiceDirections: true,
  clambakeAdventureRequireClickAndDrag: false,
  chickenLittleRequireClickAndDrag: false,
  chickenLittleLevels: [true, true, true, true, true],
  chickenLittleLevelTimes: [45, 45, 45, 45],
  chickenLittleLevelSpeeds: [100, 100, 100, 100],
  chickenLittleLevelHits: [3, 3, 3, 3],
  fireflyForestGameActive: true,
  fireflyForestLevels: normalizeSharedFireflyForestLevels(),
  followBirdGameActive: true,
  followBirdClickingEnabled: false,
  monsterLunchGameActive: true,
  deerRunGameActive: true,
  hauntedStreetGameActive: true,
  hauntedStreetRequireClickAndDrag: false,
  hauntedStreetClickToThrow: false,
  hauntedStreetSoundEnabled: true,
  hauntedStreetLevelSpeeds: [55, 66, 79, 94, 112],
  hauntedStreetLevelMaximums: [3, 4, 4, 5, 6],
  hauntedStreetLevelThrowIntervals: [650, 650, 650, 650, 650],
  hauntedStreetLevelPumpkinSpeeds: [520, 520, 520, 520, 520],
  hauntedStreetLevelGoals: [7, 10, 13, 17, 22],
  sheepRoundupLevel1SheepCount: 1,
  sheepRoundupLevel2SheepCount: 3,
  sheepRoundupLevel3SheepCount: 5,
  sheepRoundupLevel4SecondFox: false,
  sheepRoundupLevel4ExtraSheep: 0,
  sheepRoundupLevel5SecondFox: false,
  sheepRoundupLevel5ExtraSheep: 0,
  sheepRoundupLevel6SecondFox: false,
  sheepRoundupLevel6ExtraSheep: 0,
  sheepRoundupRequireClickAndDrag: false,
  tortoisePuzzleRequireClickAndDrag: false,
  riverTrailGameActive: true,
  riverTrailVoiceInstructions: false,
  riverTrailRequireClickAndDrag: false,
  riverTrailLevelCount: 5,
  riverTrailVisitorLevels: normalizeRiverVisitorLevels(),
  riverTrailCampChance: 40,
  farmyardHelpersGameActive: true,
  farmyardHelpersVoiceInstructions: false,
  farmyardHelpersRequireClickAndDrag: false,
  johnnyAppleseedVoiceInstructions: false,
  johnnyAppleseedRequireClickAndDrag: false,
  johnnyAppleseedBlackbirdsEnabled: true,
  johnnyAppleseedBirdDelay: 7,
  johnnyAppleseedWeedDelay: 12,
  johnnyBeeSwallows: 3,
  johnnyBeeSwallowInterval: 8,
  johnnyBeeBears: 6,
  johnnyBeeDoubleBears: true,
  johnnyBeeBearDefenses: 3,
  johnnyHarvestSquirrelCount: 3,
  johnnyHarvestSquirrelInterval: 8,
  johnnyRaccoonTargetDifficulty: "normal",

  clickOnceWaitEnabled: true,
  clickOnceWaitMode: "repeated",
  clickOnceWaitSpeech: false,
  farmyardHelpersLevelCount: 4,
  harvestHeroesGameActive: true,
  harvestHeroesVoiceInstructions: true,
  harvestHeroesRequireClickAndDrag: false,
  harvestHeroesLevelCount: 3,
  pumpkinStudioGameActive: true,
  turkeyStudioGameActive: true,
  houseStudioGameActive: true,
  clickSpeedRounds: 14,
  clickSpeedGentlePace: true,
  clickSpeedGameActive: true,
  balanceBallLives: 3,
  balanceBallGentlePace: true,
  balanceBallGameActive: true,
  christmasFuriousStartingLevel: 1,
  christmasFuriousGentlePace: true,
  christmasFuriousGameActive: true,
  santaGravityGentlePace: true,
  santaGravityGameActive: true,
  colorNumberGameActive: true,
  colorNumberPicFestiveTownEnabled: true,
  colorNumberPicSnowDayFriendsEnabled: true,
  colorNumberPicHarvestMarketEnabled: true,
  colorNumberPicSummerCampingEnabled: true,
  colorNumberPicSpringPondEnabled: true,
  colorNumberPicBlossomBirdhouseEnabled: true,
  colorNumberPicWinterSkaterEnabled: true,
  colorNumberPicScarecrowEnabled: true,
  colorNumberPicSummerPicnicEnabled: true,
  colorNumberPicSpringGardenerEnabled: true,
  colorNumberPicWinterGiftsEnabled: true,
  colorNumberPicWinterPenguinEnabled: true,
  colorNumberPicAppleBasketEnabled: true,
  colorNumberPicSandcastleEnabled: true,
  colorNumberPicSpringDuckEnabled: true,
  colorNumberPicSnowyTreeEnabled: true,
  colorNumberPicWinterMittensEnabled: true,
  colorNumberPicAutumnLeafEnabled: true,
  colorNumberPicSummerPopsicleEnabled: true,
  colorNumberPicSpringTulipEnabled: true,
  colorNumberPicSpaceEnabled: true,
  colorNumberPicOceanEnabled: true,
  colorNumberPicFarmEnabled: true,
  colorNumberPicWinterVillageEnabled: true,
  colorNumberPicPlaygroundEnabled: true,
  colorNumberPicFoxEnabled: true,
  colorNumberPicBakerEnabled: true,
  colorNumberPicBeachEnabled: true,
  colorNumberPicGardenEnabled: true,
  colorNumberPicRainyWalkEnabled: true,
  colorNumberPicPuppyEnabled: true,
  colorNumberPicSnowmanEnabled: true,
  colorNumberPicPumpkinsEnabled: true,
  colorNumberPicSailboatEnabled: true,
  colorNumberPicButterflyEnabled: true,
  colorNumberPicOwlEnabled: true,
  colorNumberPicHouseEnabled: true,
  colorNumberPicKiteEnabled: true,
  colorNumberPicFlowerEnabled: true,
  colorNumberPicFishEnabled: true,
  tracingStudioGameActive: true,
  tracingStudioBuildingsEnabled: true,
  tracingStudioAnimalsEnabled: true,
  tracingStudioObjectsEnabled: true,
  tracingStudioShapesEnabled: true,
  tracingStudioNumbersEnabled: true,
  tracingStudioLettersEnabled: true,
  basketFallGameActive: true,
  parkingPathGameActive: true,
  onTheHillGentlePace: true,
  onTheHillGameActive: true,
  wormDigGameActive: true,
  penguinDropGameActive: true,
  cookieStudioGameActive: true,
  letterTileHomeEnabled: true,
  letterTileHideFromMenu: false,
  letterTileGameActive: true,
  letterTileTeacherWords: "",
  letterTileSpellingMode: "dictionary",
  melonHeistGameActive: true,
  turkeyTrotGameActive: true,
  hoopHopperGameActive: true,
  balloonMazeGameActive: true,
  splatterPaintGameActive: true,
  splatterPaintRequireClickAndDrag: false,
  splatterPaintSoundEnabled: true,
  frogsFindThePathGameActive: true,
  blackHoleGameActive: true,
  inOrbitGameActive: true,
  colorPumpGameActive: true,
  balloonMazeShowTopScores: true,
  balloonMazeShowScoreNames: true,
  goldenDotGameActive: true,
  hiddenPicturesGameActive: true,
  hiddenPicturesDefaultDifficulty: "easy",
  hiddenPicturesAllowDifficultySwitch: true,
  hiddenPicturesHintsEnabled: false,
  hiddenPicturesAutoHintEnabled: false,
  hiddenPicturesVoicePrompts: true,
  hiddenPicturesSoundEnabled: true,
  hiddenPicturesAntiSpamLevel: "standard",
  hiddenPicturesAntiSpamMaxWarnings: 3,
  goldenDotHitsGoal: 50,
  zigZagGameActive: true,
  turkeyTrotLevel4Enabled: true,
  turkeyTrotLevel3Enabled: true,
  turkeyTrotLevel2Enabled: true,
  turkeyTrotLevel1Enabled: true,
  turkeyTrotLevel1Count: 16,
  turkeyTrotLevel2Count: 20,
  turkeyTrotLevel3Count: 20,
  turkeyTrotLevel4Count: 20,

  pumpkinStudioVoiceInstructions: true,
  turkeyStudioVoiceInstructions: false,
  houseStudioVoiceInstructions: false,
  clickSpeedVoiceInstructions: false,
  balanceBallAllowKeyboard: false,
  balanceBallVoiceInstructions: false,
  christmasFuriousClickToFly: false,
  christmasFuriousAllowKeyboard: false,
  christmasFuriousVoiceInstructions: false,
  santaGravityAllowKeyboard: false,
  santaGravityVoiceInstructions: false,
  colorNumberFreeColoring: false,
  colorNumberVoiceInstructions: false,
  tracingStudioVoiceInstructions: false,
  tracingStudioRestartOffLine: false,
  basketFallAllowKeyboard: false,
  basketFallRequireClickAndDrag: false,
  basketFallVoiceInstructions: false,
  onTheHillAllowKeyboard: false,
  onTheHillVoiceInstructions: false,
  wormDigVoiceInstructions: false,
  penguinDropVoiceInstructions: false,
  cookieStudioVoiceInstructions: false,
  melonHeistVoiceInstructions: false,
  pumpkinStudioRequireClickAndDrag: false,
  turkeyStudioRequireClickAndDrag: false,
  houseStudioRequireClickAndDrag: false,
  tracingStudioRequireClickAndDrag: false,
  wormDigLongerWiggles: false,
  penguinDropHoldToFire: false,
  cookieStudioRequireClickAndDrag: false,
  turkeyTrotMazeRequireClickAndDrag: false,
  turkeyTrotMazeDifficulty: "easy",
  pumpkinStudioMenuScrolling: false,
  turkeyStudioMenuScrolling: false,
  houseStudioMenuScrolling: false,
  cookieStudioMenuScrolling: false,
  threeLittlePigsGameActive: true,
  threeLittlePigsVoiceInstructions: true,
  threeLittlePigsRequireClickAndDrag: false,
  sheepRoundupGameActive: true,
  sheepRoundupVoiceInstructions: true,
  sheepRoundupDifficulty: "gentle",
  trackpadGuideEnabled: true,
  soundEnabled: true,
  trainingPaused: false,
  jackFlameRainEnabled: true,
  jackFlameRainSizePx: 24,
  jackFlameRainHitRadiusPx: 12,
  jackFlameRainBurstMin: 2,
  jackFlameRainBurstMax: 4,
  jackFlameRainIntervalMinMs: 620,
  jackFlameRainIntervalMaxMs: 1300,
  jackFlameRainSpeedMin: 210,
  jackFlameRainSpeedMax: 320,
    jackFlameRain4: {
      enabled: true,
      size: 24,
      hitRadius: 12,
      burstMin: 2,
      burstMax: 4,
      intervalMin: 620,
      intervalMax: 1300,
      speedMin: 210,
      speedMax: 320,
    },
    jackFlameRain5: {
      enabled: true,
      size: 24,
      hitRadius: 12,
      burstMin: 3,
      burstMax: 5,
      intervalMin: 520,
      intervalMax: 1100,
      speedMin: 250,
      speedMax: 370,
    },
    jackFlameRain6: {
      enabled: true,
      size: 24,
      hitRadius: 12,
      burstMin: 4,
      burstMax: 7,
      intervalMin: 400,
      intervalMax: 900,
      speedMin: 320,
      speedMax: 480,
    },
    jackFlameRain7: {
      enabled: true,
      size: 24,
      hitRadius: 12,
      burstMin: 2,
      burstMax: 3,
      intervalMin: 800,
      intervalMax: 1500,
      speedMin: 130,
      speedMax: 210,
    },
  jackBonusSurvivalSeconds: 20,
  mazeGhostLevelsEnabled: [true, true, true, true, true, true],
  mazeGhostLevelsPerLevelCounts: [1, 2, 3, 4, 5, 6],
  carGameLevelsEnabled: [true, true, true, true, true, true],
  carGameLevelObstacleSpeeds: [0.16, 0.22, 0.28, 0.34, 0.4, 0.48],
  carGameLevelMaxCars: [1, 2, 3, 4, 5, 6],
  carGameLevelSurvivalSeconds: [10, 15, 20, 25, 30, 35],
  carGameLevelGasPumpSpawnSeconds: [5.2, 4.8, 4.4, 4.0, 3.6, 3.2],
  carGameLevelFuelDrainPerSecond: [1.8, 2.4, 3.2, 4.0, 5.0, 6.2],
};

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
};

function ensureSettingsFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(SETTINGS_FILE)) {
    fs.writeFileSync(
      SETTINGS_FILE,
      JSON.stringify(DEFAULT_SETTINGS, null, 2)
    );
  }
}

function parseTask1Seconds(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_SETTINGS.task1RequiredSeconds;
  }

  return Math.min(120, Math.max(1, parsed));
}

function parseTask2Clicks(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_SETTINGS.task2RequiredClicks;
  }

  return Math.min(200, Math.max(1, parsed));
}

function parseTask3Seconds(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_SETTINGS.task3RequiredDragSeconds;
  }

  return Math.min(120, Math.max(1, parsed));
}

function parseTrainingPaused(value) {
  if (typeof value === "boolean") {
    return value;
  }

  return String(value) === "true";
}

function normalizeTortoiseAdventureLength(value) {
  return ["short", "medium", "long"].includes(value) ? value : "medium";
}

function parseTaskEnabled(value, fallback = true) {
  if (value === null || typeof value === "undefined") {
    return fallback;
  }

  if (typeof value === "boolean") {
    return value;
  }

  return String(value) !== "false";
}

function parseGhostCount(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_SETTINGS.mazeGhostLevelsPerLevelCounts[0];
  }

  return Math.min(6, Math.max(0, parsed));
}

function parseGhostLevelCounts(value, fallback = 1) {
  if (Array.isArray(value)) {
    const normalized = value.slice(0, 6).map((item) => parseGhostCount(item));
    while (normalized.length < 6) {
      normalized.push(fallback);
    }
    return normalized;
  }

  if (value && typeof value === "object") {
    return [1, 2, 3, 4, 5, 6].map((level) => parseGhostCount(value[`level${level}`]));
  }

  return [fallback, fallback, fallback, fallback, fallback, fallback];
}

function parseGhostLevelsEnabled(value, fallback = true) {
  if (Array.isArray(value)) {
    const normalized = value.slice(0, 6).map((item) => parseTaskEnabled(item, fallback));
    while (normalized.length < 6) {
      normalized.push(fallback);
    }
    return normalized;
  }

  if (value && typeof value === "object") {
    return [1, 2, 3, 4, 5, 6].map((level) => parseTaskEnabled(value[`level${level}`], fallback));
  }

  return [...DEFAULT_SETTINGS.mazeGhostLevelsEnabled];
}

function parseCarGameLevelsEnabled(value, fallback = true) {
  if (Array.isArray(value)) {
    const normalized = value.slice(0, 6).map((item) => parseTaskEnabled(item, fallback));
    while (normalized.length < 6) {
      normalized.push(fallback);
    }
    return normalized;
  }

  if (value && typeof value === "object") {
    return [1, 2, 3, 4, 5, 6].map((level) => parseTaskEnabled(value[`level${level}`], fallback));
  }

  return [...DEFAULT_SETTINGS.carGameLevelsEnabled];
}

function parseCarLevelSpeed(value, fallback = 0.2) {
  const parsed = Number.parseFloat(String(value || ""));
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(1.2, Math.max(0.08, parsed));
}

function parseCarLevelMaxCars(value, fallback = 2) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(12, Math.max(1, parsed));
}

function parseCarLevelSurvivalSeconds(value, fallback = 20) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(180, Math.max(5, parsed));
}

function parseCarGameGasPumpSpawnSeconds(value, fallback = 5.8) {
  const parsed = Number.parseFloat(String(value || ""));
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(30, Math.max(2, parsed));
}

function parseCarGameFuelDrainPerSecond(value, fallback = 3.6) {
  const parsed = Number.parseFloat(String(value || ""));
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(12, Math.max(0.5, parsed));
}

function parseJackFlameRainSize(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_SETTINGS.jackFlameRainSizePx;
  }

  return Math.min(64, Math.max(10, parsed));
}

function parseJackFlameRainHitRadius(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_SETTINGS.jackFlameRainHitRadiusPx;
  }

  return Math.min(48, Math.max(4, parsed));
}

function parseJackFlameRainBurstMin(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_SETTINGS.jackFlameRainBurstMin;
  }

  return Math.min(8, Math.max(1, parsed));
}

function parseJackFlameRainBurstMax(value, burstMin) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) {
    return Math.max(burstMin, DEFAULT_SETTINGS.jackFlameRainBurstMax);
  }

  return Math.min(10, Math.max(burstMin, parsed));
}

function parseJackFlameRainIntervalMin(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_SETTINGS.jackFlameRainIntervalMinMs;
  }

  return Math.min(4000, Math.max(160, parsed));
}

function parseJackFlameRainIntervalMax(value, intervalMin) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) {
    return Math.max(intervalMin + 30, DEFAULT_SETTINGS.jackFlameRainIntervalMaxMs);
  }

  return Math.min(5000, Math.max(intervalMin + 30, parsed));
}

function parseJackFlameRainSpeedMin(value) {
  const parsed = Number.parseFloat(String(value || ""));
  if (!Number.isFinite(parsed)) {
    return DEFAULT_SETTINGS.jackFlameRainSpeedMin;
  }

  return Math.min(900, Math.max(20, parsed));
}

function parseJackFlameRainSpeedMax(value, speedMin) {
  const parsed = Number.parseFloat(String(value || ""));
  if (!Number.isFinite(parsed)) {
    return Math.max(speedMin + 1, DEFAULT_SETTINGS.jackFlameRainSpeedMax);
  }

  return Math.min(1200, Math.max(speedMin + 1, parsed));
}

function parseFlameRainLevel(value, fallback) {
  const source = value && typeof value === "object" ? value : fallback;
  const burstMin = parseJackFlameRainBurstMin(source.burstMin);
  const intervalMin = parseJackFlameRainIntervalMin(source.intervalMin);
  const speedMin = parseJackFlameRainSpeedMin(source.speedMin);

  return {
    enabled: parseTaskEnabled(source.enabled, fallback.enabled),
    size: parseJackFlameRainSize(source.size),
    hitRadius: parseJackFlameRainHitRadius(source.hitRadius),
    burstMin,
    burstMax: parseJackFlameRainBurstMax(source.burstMax, burstMin),
    intervalMin,
    intervalMax: parseJackFlameRainIntervalMax(source.intervalMax, intervalMin),
    speedMin,
    speedMax: parseJackFlameRainSpeedMax(source.speedMax, speedMin),
  };
}

function parseCarLevelNumberArray(value, parser, fallbackArray) {
  if (Array.isArray(value)) {
    const normalized = value.slice(0, 6).map((item, index) => parser(item, fallbackArray[index]));
    while (normalized.length < 6) {
      normalized.push(fallbackArray[normalized.length]);
    }
    return normalized;
  }

  if (value && typeof value === "object") {
    return [1, 2, 3, 4, 5, 6].map((level, index) => parser(value[`level${level}`], fallbackArray[index]));
  }

  return [...fallbackArray];
}

function parseHauntedStreetLevelNumbers(
  value,
  defaults,
  minimum,
  maximum
) {
  const source = Array.isArray(value)
    ? value
    : defaults;

  return defaults.map((fallback, index) => {
    const parsed = Number.parseInt(
      source[index],
      10
    );

    if (!Number.isFinite(parsed)) {
      return fallback;
    }

    return Math.min(
      maximum,
      Math.max(minimum, parsed)
    );
  });
}

function loadSettings() {
  ensureSettingsFile();

  try {
    const raw = fs.readFileSync(SETTINGS_FILE, "utf8");
    const data = JSON.parse(raw);
    const fallbackGhostCount = parseGhostCount(
      data.mazeGhostsPerLevel ?? DEFAULT_SETTINGS.mazeGhostLevelsPerLevelCounts[0]
    );
    const flameBurstMin = parseJackFlameRainBurstMin(data.jackFlameRainBurstMin);
    const flameIntervalMin = parseJackFlameRainIntervalMin(data.jackFlameRainIntervalMinMs);
    const flameSpeedMin = parseJackFlameRainSpeedMin(data.jackFlameRainSpeedMin);
    return {
      homeCardOrder: normalizeHomeCardOrder(data.homeCardOrder),
      task1RequiredSeconds: parseTask1Seconds(data.task1RequiredSeconds),
      task1Enabled: parseTaskEnabled(data.task1Enabled, true),
      task2RequiredClicks: parseTask2Clicks(data.task2RequiredClicks),
      task2Enabled: parseTaskEnabled(data.task2Enabled, true),
      task3RequiredDragSeconds: parseTask3Seconds(data.task3RequiredDragSeconds),
      task3Enabled: parseTaskEnabled(data.task3Enabled, true),
      task4RequiredScrollSeconds: parseTask3Seconds(
        data.task4RequiredScrollSeconds
      ),
      task4Enabled: parseTaskEnabled(
        data.task4Enabled,
        true
      ),
      fullscreenRequireClickAndDrag: parseTaskEnabled(
        data.fullscreenRequireClickAndDrag,
        DEFAULT_SETTINGS.fullscreenRequireClickAndDrag
      ),
      mazeRequireClickAndDrag: parseTaskEnabled(
        data.mazeRequireClickAndDrag,
        DEFAULT_SETTINGS.mazeRequireClickAndDrag
      ),
      carRequireClickAndDrag: parseTaskEnabled(
        data.carRequireClickAndDrag,
        DEFAULT_SETTINGS.carRequireClickAndDrag
      ),
      jackRequireClickAndDrag: parseTaskEnabled(
        data.jackRequireClickAndDrag,
        DEFAULT_SETTINGS.jackRequireClickAndDrag
      ),
      teacherSkipLevelEnabled: parseTaskEnabled(data.teacherSkipLevelEnabled, DEFAULT_SETTINGS.teacherSkipLevelEnabled),
      studentHomeButtonEnabled: parseTaskEnabled(data.studentHomeButtonEnabled, true),
      studentNameEntryEnabled: parseTaskEnabled(data.studentNameEntryEnabled, false),
      hoopHopperShowScoreNames: parseTaskEnabled(data.hoopHopperShowScoreNames, false),
      hoopHopperShowTopScores: parseTaskEnabled(data.hoopHopperShowTopScores, false),
      freezeScreenFeatureEnabled: parseTaskEnabled(
        data.freezeScreenFeatureEnabled,
        DEFAULT_SETTINGS.freezeScreenFeatureEnabled
      ),
      freezeScreenArmed: parseTaskEnabled(
        data.freezeScreenArmed,
        DEFAULT_SETTINGS.freezeScreenArmed
      ),
      fullscreenGameActive: parseTaskEnabled(
        data.fullscreenGameActive,
        DEFAULT_SETTINGS.fullscreenGameActive
      ),
      mazeGameActive: parseTaskEnabled(
        data.mazeGameActive,
        DEFAULT_SETTINGS.mazeGameActive
      ),
      carGameActive: parseTaskEnabled(
        data.carGameActive,
        DEFAULT_SETTINGS.carGameActive
      ),
      jackGameActive: parseTaskEnabled(
        data.jackGameActive,
        DEFAULT_SETTINGS.jackGameActive
      ),
      deerRunLevels: data.deerRunLevels ?? data.movingSoundSettings?.deerRunLevels,
      deerRunRequireClickAndDrag: parseTaskEnabled(data.deerRunRequireClickAndDrag, false),
      deerRunNoTimeLimit: parseTaskEnabled(data.deerRunNoTimeLimit, false),
      lightTapNoTimeLimit: parseTaskEnabled(data.lightTapNoTimeLimit, false),
      deerRunCollisionDifficulty: normalizeDeerCollisionDifficulty(data.deerRunCollisionDifficulty),
      lightTapStartingDifficulty: normalizeLightTapStartingDifficulty(data.lightTapStartingDifficulty),
      tracingStudioDifficulty: normalizeTracingStudioDifficulty(data.tracingStudioDifficulty),
      lightGameActive: parseTaskEnabled(
        data.lightGameActive,
        DEFAULT_SETTINGS.lightGameActive
      ),
      streetCarGameActive: parseTaskEnabled(
        data.streetCarGameActive,
        DEFAULT_SETTINGS.streetCarGameActive
      ),
      dragonFireIntervalsByLevel: normalizeDragonFireIntervals(data.dragonFireIntervalsByLevel),
      dragonDodgeGameActive: parseTaskEnabled(
        data.dragonDodgeGameActive,
        DEFAULT_SETTINGS.dragonDodgeGameActive
      ),
      firefighterRescueGameActive: parseTaskEnabled(
        data.firefighterRescueGameActive,
        DEFAULT_SETTINGS.firefighterRescueGameActive
      ),
      martianMadnessGameActive: parseTaskEnabled(
        data.martianMadnessGameActive,
        DEFAULT_SETTINGS.martianMadnessGameActive
      ),
      bugMeadowGameActive: parseTaskEnabled(
        data.bugMeadowGameActive,
        DEFAULT_SETTINGS.bugMeadowGameActive
      ),
      senseBuilderGameActive: parseTaskEnabled(
        data.senseBuilderGameActive,
        DEFAULT_SETTINGS.senseBuilderGameActive
      ),
      senseBuilderRequireClickAndDrag: parseTaskEnabled(
        data.senseBuilderRequireClickAndDrag,
        DEFAULT_SETTINGS.senseBuilderRequireClickAndDrag
      ),
      senseBuilderLevels: normalizeSenseBuilderLevels(
        data.senseBuilderLevels,
        DEFAULT_SETTINGS.senseBuilderLevels
      ),
      tractorJobCrewLevels: normalizeTractorLevels(data.tractorJobCrewLevels, DEFAULT_SETTINGS.tractorJobCrewLevels),
      tractorJobCrewGameActive: parseTaskEnabled(data.tractorJobCrewGameActive, true),
      johnnyAppleseedGameActive: parseTaskEnabled(data.johnnyAppleseedGameActive, true),
      chickenLittleGameActive: parseTaskEnabled(
        data.chickenLittleGameActive,
        DEFAULT_SETTINGS.chickenLittleGameActive
      ),
      tortoisePuzzleAdventureLength: normalizeTortoiseAdventureLength(data.tortoisePuzzleAdventureLength),
      tortoisePuzzleVoiceInstructions: parseTaskEnabled(data.tortoisePuzzleVoiceInstructions, true),
      tortoisePuzzleGameActive: parseTaskEnabled(
        data.tortoisePuzzleGameActive,
        DEFAULT_SETTINGS.tortoisePuzzleGameActive
      ),
      clambakeAdventureGameActive: parseTaskEnabled(
        data.clambakeAdventureGameActive,
        DEFAULT_SETTINGS.clambakeAdventureGameActive
      ),
      clambakeAdventureDifficulty:
        data.clambakeAdventureDifficulty === "easy"
          ? "easy"
          : "normal",
      clambakeAdventureLevels: normalizeClambakeAdventureLevels(
        data.clambakeAdventureLevels,
        DEFAULT_SETTINGS.clambakeAdventureLevels
      ),
      clambakeAdventureVoiceDirections: parseTaskEnabled(
        data.clambakeAdventureVoiceDirections,
        DEFAULT_SETTINGS.clambakeAdventureVoiceDirections
      ),
      clambakeAdventureRequireClickAndDrag: parseTaskEnabled(
        data.clambakeAdventureRequireClickAndDrag,
        DEFAULT_SETTINGS.clambakeAdventureRequireClickAndDrag
      ),
      chickenLittleRequireClickAndDrag: parseTaskEnabled(
        data.chickenLittleRequireClickAndDrag,
        DEFAULT_SETTINGS.chickenLittleRequireClickAndDrag
      ),
      chickenLittleLevels: normalizeChickenLittleLevels(
        data.chickenLittleLevels,
        DEFAULT_SETTINGS.chickenLittleLevels
      ),
      chickenLittleLevelTimes:
        parseHauntedStreetLevelNumbers(
          data.chickenLittleLevelTimes,
          DEFAULT_SETTINGS.chickenLittleLevelTimes,
          5,
          120
        ),
      chickenLittleLevelSpeeds:
        parseHauntedStreetLevelNumbers(
          data.chickenLittleLevelSpeeds,
          DEFAULT_SETTINGS.chickenLittleLevelSpeeds,
          50,
          200
        ),
      chickenLittleLevelHits:
        parseHauntedStreetLevelNumbers(
          data.chickenLittleLevelHits,
          DEFAULT_SETTINGS.chickenLittleLevelHits,
          1,
          10
        ),
      fireflyForestGameActive: parseTaskEnabled(
        data.fireflyForestGameActive,
        DEFAULT_SETTINGS.fireflyForestGameActive
      ),
      fireflyForestLevels: normalizeSharedFireflyForestLevels(data.fireflyForestLevels ?? data.movingSoundSettings?.fireflyForestLevels),
      followBirdGameActive: parseTaskEnabled(data.followBirdGameActive, DEFAULT_SETTINGS.followBirdGameActive),
      followBirdClickingEnabled: parseTaskEnabled(
        data.followBirdClickingEnabled,
        DEFAULT_SETTINGS.followBirdClickingEnabled
      ),
      monsterLunchGameActive: parseTaskEnabled(
        data.monsterLunchGameActive,
        DEFAULT_SETTINGS.monsterLunchGameActive
      ),
      deerRunGameActive: parseTaskEnabled(
        data.deerRunGameActive,
        DEFAULT_SETTINGS.deerRunGameActive
      ),
      hauntedStreetGameActive: parseTaskEnabled(
        data.hauntedStreetGameActive,
        DEFAULT_SETTINGS.hauntedStreetGameActive
      ),
      hauntedStreetRequireClickAndDrag: parseTaskEnabled(
        data.hauntedStreetRequireClickAndDrag,
        DEFAULT_SETTINGS.hauntedStreetRequireClickAndDrag
      ),
      hauntedStreetClickToThrow: parseTaskEnabled(
        data.hauntedStreetClickToThrow,
        DEFAULT_SETTINGS.hauntedStreetClickToThrow
      ),
      hauntedStreetSoundEnabled: parseTaskEnabled(
        data.hauntedStreetSoundEnabled,
        DEFAULT_SETTINGS.hauntedStreetSoundEnabled
      ),
      hauntedStreetLevelSpeeds:
        parseHauntedStreetLevelNumbers(
          data.hauntedStreetLevelSpeeds,
          DEFAULT_SETTINGS.hauntedStreetLevelSpeeds,
          20,
          300
        ),
      hauntedStreetLevelMaximums:
        parseHauntedStreetLevelNumbers(
          data.hauntedStreetLevelMaximums,
          DEFAULT_SETTINGS.hauntedStreetLevelMaximums,
          1,
          15
        ),
      hauntedStreetLevelThrowIntervals:
        parseHauntedStreetLevelNumbers(
          data.hauntedStreetLevelThrowIntervals,
          DEFAULT_SETTINGS.hauntedStreetLevelThrowIntervals,
          150,
          3000
        ),
      hauntedStreetLevelPumpkinSpeeds:
        parseHauntedStreetLevelNumbers(
          data.hauntedStreetLevelPumpkinSpeeds,
          DEFAULT_SETTINGS.hauntedStreetLevelPumpkinSpeeds,
          150,
          1200
        ),
      hauntedStreetLevelGoals:
        parseHauntedStreetLevelNumbers(
          data.hauntedStreetLevelGoals,
          DEFAULT_SETTINGS.hauntedStreetLevelGoals,
          1,
          100
        ),
      sheepRoundupLevel1SheepCount: parseSheepRoundupSheepCount(data.sheepRoundupLevel1SheepCount, 1),
      sheepRoundupLevel2SheepCount: parseSheepRoundupSheepCount(data.sheepRoundupLevel2SheepCount, 3),
      sheepRoundupLevel3SheepCount: parseSheepRoundupSheepCount(data.sheepRoundupLevel3SheepCount, 5),
      sheepRoundupLevel4SecondFox: parseTaskEnabled(data.sheepRoundupLevel4SecondFox, false),
      sheepRoundupLevel4ExtraSheep: parseSheepRoundupExtraSheep(data.sheepRoundupLevel4ExtraSheep),
      sheepRoundupLevel5SecondFox: parseTaskEnabled(data.sheepRoundupLevel5SecondFox, false),
      sheepRoundupLevel5ExtraSheep: parseSheepRoundupExtraSheep(data.sheepRoundupLevel5ExtraSheep),
      sheepRoundupLevel6SecondFox: parseTaskEnabled(data.sheepRoundupLevel6SecondFox, false),
      sheepRoundupLevel6ExtraSheep: parseSheepRoundupExtraSheep(data.sheepRoundupLevel6ExtraSheep),
      sheepRoundupRequireClickAndDrag: parseTaskEnabled(data.sheepRoundupRequireClickAndDrag, false),
      tortoisePuzzleRequireClickAndDrag: parseTaskEnabled(data.tortoisePuzzleRequireClickAndDrag, false),
      riverTrailGameActive: parseTaskEnabled(data.riverTrailGameActive, true),
      riverTrailVoiceInstructions: parseTaskEnabled(data.riverTrailVoiceInstructions, false),
      riverTrailRequireClickAndDrag: parseTaskEnabled(data.riverTrailRequireClickAndDrag, false),
      riverTrailLevelCount: [1, 2, 3, 4, 5].includes(Number(data.riverTrailLevelCount)) ? Number(data.riverTrailLevelCount) : 5,
      riverTrailVisitorLevels: normalizeRiverVisitorLevels(data.riverTrailVisitorLevels),
      riverTrailCampChance: normalizeRiverCampChance(data.riverTrailCampChance),
      farmyardHelpersGameActive: parseTaskEnabled(data.farmyardHelpersGameActive, true),
      farmyardHelpersVoiceInstructions: parseTaskEnabled(data.farmyardHelpersVoiceInstructions, false),
      farmyardHelpersRequireClickAndDrag: parseTaskEnabled(data.farmyardHelpersRequireClickAndDrag, false),
      johnnyAppleseedVoiceInstructions: parseTaskEnabled(data.johnnyAppleseedVoiceInstructions, false),
      johnnyAppleseedRequireClickAndDrag: parseTaskEnabled(data.johnnyAppleseedRequireClickAndDrag, false),
      johnnyAppleseedBlackbirdsEnabled: parseTaskEnabled(data.johnnyAppleseedBlackbirdsEnabled, true),
      johnnyAppleseedBirdDelay: [5,7,12].includes(Number(data.johnnyAppleseedBirdDelay)) ? Number(data.johnnyAppleseedBirdDelay) : 7,
      johnnyAppleseedWeedDelay: [7,12,18].includes(Number(data.johnnyAppleseedWeedDelay)) ? Number(data.johnnyAppleseedWeedDelay) : 12,
      johnnyBeeSwallows: [2, 3, 5].includes(Number(data.johnnyBeeSwallows)) ? Number(data.johnnyBeeSwallows) : 3,
      johnnyBeeSwallowInterval: [5, 8, 12].includes(Number(data.johnnyBeeSwallowInterval)) ? Number(data.johnnyBeeSwallowInterval) : 8,
      johnnyBeeBears: [2, 4, 6].includes(Number(data.johnnyBeeBears)) ? Number(data.johnnyBeeBears) : 6,
      johnnyBeeDoubleBears: data.johnnyBeeDoubleBears !== false,
      johnnyBeeBearDefenses: [2, 3, 5].includes(Number(data.johnnyBeeBearDefenses)) ? Number(data.johnnyBeeBearDefenses) : 3,
      johnnyHarvestSquirrelCount: [0,1,2,3,5].includes(Number(data.johnnyHarvestSquirrelCount)) ? Number(data.johnnyHarvestSquirrelCount) : 3,
      johnnyHarvestSquirrelInterval: [5,8,12].includes(Number(data.johnnyHarvestSquirrelInterval)) ? Number(data.johnnyHarvestSquirrelInterval) : 8,
      johnnyRaccoonTargetDifficulty: ["off","gentle","normal","hard"].includes(data.johnnyRaccoonTargetDifficulty) ? data.johnnyRaccoonTargetDifficulty : "normal",

      clickOnceWaitEnabled: parseTaskEnabled(data.clickOnceWaitEnabled, true),
      clickOnceWaitMode: data.clickOnceWaitMode === "always" ? "always" : "repeated",
      clickOnceWaitSpeech: parseTaskEnabled(data.clickOnceWaitSpeech, false),
      farmyardHelpersLevelCount: [1, 2, 3, 4].includes(Number(data.farmyardHelpersLevelCount)) ? Number(data.farmyardHelpersLevelCount) : 4,
      harvestHeroesGameActive: parseTaskEnabled(data.harvestHeroesGameActive, true),
      harvestHeroesVoiceInstructions: parseTaskEnabled(data.harvestHeroesVoiceInstructions, true),
      harvestHeroesRequireClickAndDrag: parseTaskEnabled(data.harvestHeroesRequireClickAndDrag, false),
      harvestHeroesLevelCount: [1, 2, 3].includes(Number(data.harvestHeroesLevelCount)) ? Number(data.harvestHeroesLevelCount) : 3,
      pumpkinStudioGameActive: parseTaskEnabled(data.pumpkinStudioGameActive, true),
      turkeyStudioGameActive: parseTaskEnabled(data.turkeyStudioGameActive, true),
      houseStudioGameActive: parseTaskEnabled(data.houseStudioGameActive, true),
      clickSpeedRounds: Math.max(1,Math.min(14,Math.round(Number(data.clickSpeedRounds)||14))),
      clickSpeedGentlePace: parseTaskEnabled(data.clickSpeedGentlePace, true),
      clickSpeedGameActive: parseTaskEnabled(data.clickSpeedGameActive, true),
      balanceBallLives: Math.max(1,Math.min(10,Math.round(Number(data.balanceBallLives)||3))),
      balanceBallGentlePace: parseTaskEnabled(data.balanceBallGentlePace, true),
      balanceBallGameActive: parseTaskEnabled(data.balanceBallGameActive, true),
      christmasFuriousStartingLevel: Math.max(1,Math.min(6,Math.floor(Number(data.christmasFuriousStartingLevel)||1))),
      christmasFuriousGentlePace: parseTaskEnabled(data.christmasFuriousGentlePace, true),
      christmasFuriousGameActive: parseTaskEnabled(data.christmasFuriousGameActive, true),
      santaGravityGentlePace: parseTaskEnabled(data.santaGravityGentlePace, true),
      santaGravityGameActive: parseTaskEnabled(data.santaGravityGameActive, true),
      colorNumberGameActive: parseTaskEnabled(data.colorNumberGameActive, true),
      colorNumberPicFestiveTownEnabled: parseTaskEnabled(data.colorNumberPicFestiveTownEnabled, true),
      colorNumberPicSnowDayFriendsEnabled: parseTaskEnabled(data.colorNumberPicSnowDayFriendsEnabled, true),
      colorNumberPicHarvestMarketEnabled: parseTaskEnabled(data.colorNumberPicHarvestMarketEnabled, true),
      colorNumberPicSummerCampingEnabled: parseTaskEnabled(data.colorNumberPicSummerCampingEnabled, true),
      colorNumberPicSpringPondEnabled: parseTaskEnabled(data.colorNumberPicSpringPondEnabled, true),
      colorNumberPicBlossomBirdhouseEnabled: parseTaskEnabled(data.colorNumberPicBlossomBirdhouseEnabled, true),
      colorNumberPicWinterSkaterEnabled: parseTaskEnabled(data.colorNumberPicWinterSkaterEnabled, true),
      colorNumberPicScarecrowEnabled: parseTaskEnabled(data.colorNumberPicScarecrowEnabled, true),
      colorNumberPicSummerPicnicEnabled: parseTaskEnabled(data.colorNumberPicSummerPicnicEnabled, true),
      colorNumberPicSpringGardenerEnabled: parseTaskEnabled(data.colorNumberPicSpringGardenerEnabled, true),
      colorNumberPicWinterGiftsEnabled: parseTaskEnabled(data.colorNumberPicWinterGiftsEnabled, true),
      colorNumberPicWinterPenguinEnabled: parseTaskEnabled(data.colorNumberPicWinterPenguinEnabled, true),
      colorNumberPicAppleBasketEnabled: parseTaskEnabled(data.colorNumberPicAppleBasketEnabled, true),
      colorNumberPicSandcastleEnabled: parseTaskEnabled(data.colorNumberPicSandcastleEnabled, true),
      colorNumberPicSpringDuckEnabled: parseTaskEnabled(data.colorNumberPicSpringDuckEnabled, true),
      colorNumberPicSnowyTreeEnabled: parseTaskEnabled(data.colorNumberPicSnowyTreeEnabled, true),
      colorNumberPicWinterMittensEnabled: parseTaskEnabled(data.colorNumberPicWinterMittensEnabled, true),
      colorNumberPicAutumnLeafEnabled: parseTaskEnabled(data.colorNumberPicAutumnLeafEnabled, true),
      colorNumberPicSummerPopsicleEnabled: parseTaskEnabled(data.colorNumberPicSummerPopsicleEnabled, true),
      colorNumberPicSpringTulipEnabled: parseTaskEnabled(data.colorNumberPicSpringTulipEnabled, true),
      colorNumberPicSpaceEnabled: parseTaskEnabled(data.colorNumberPicSpaceEnabled, true),
      colorNumberPicOceanEnabled: parseTaskEnabled(data.colorNumberPicOceanEnabled, true),
      colorNumberPicFarmEnabled: parseTaskEnabled(data.colorNumberPicFarmEnabled, true),
      colorNumberPicWinterVillageEnabled: parseTaskEnabled(data.colorNumberPicWinterVillageEnabled, true),
      colorNumberPicPlaygroundEnabled: parseTaskEnabled(data.colorNumberPicPlaygroundEnabled, true),
      colorNumberPicFoxEnabled: parseTaskEnabled(data.colorNumberPicFoxEnabled, true),
      colorNumberPicBakerEnabled: parseTaskEnabled(data.colorNumberPicBakerEnabled, true),
      colorNumberPicBeachEnabled: parseTaskEnabled(data.colorNumberPicBeachEnabled, true),
      colorNumberPicGardenEnabled: parseTaskEnabled(data.colorNumberPicGardenEnabled, true),
      colorNumberPicRainyWalkEnabled: parseTaskEnabled(data.colorNumberPicRainyWalkEnabled, true),
      colorNumberPicPuppyEnabled: parseTaskEnabled(data.colorNumberPicPuppyEnabled, true),
      colorNumberPicSnowmanEnabled: parseTaskEnabled(data.colorNumberPicSnowmanEnabled, true),
      colorNumberPicPumpkinsEnabled: parseTaskEnabled(data.colorNumberPicPumpkinsEnabled, true),
      colorNumberPicSailboatEnabled: parseTaskEnabled(data.colorNumberPicSailboatEnabled, true),
      colorNumberPicButterflyEnabled: parseTaskEnabled(data.colorNumberPicButterflyEnabled, true),
      colorNumberPicOwlEnabled: parseTaskEnabled(data.colorNumberPicOwlEnabled, true),
      colorNumberPicHouseEnabled: parseTaskEnabled(data.colorNumberPicHouseEnabled, true),
      colorNumberPicKiteEnabled: parseTaskEnabled(data.colorNumberPicKiteEnabled, true),
      colorNumberPicFlowerEnabled: parseTaskEnabled(data.colorNumberPicFlowerEnabled, true),
      colorNumberPicFishEnabled: parseTaskEnabled(data.colorNumberPicFishEnabled, true),
      tracingStudioGameActive: parseTaskEnabled(data.tracingStudioGameActive, true),
      tracingStudioBuildingsEnabled: parseTaskEnabled(data.tracingStudioBuildingsEnabled, true),
      tracingStudioAnimalsEnabled: parseTaskEnabled(data.tracingStudioAnimalsEnabled, true),
      tracingStudioObjectsEnabled: parseTaskEnabled(data.tracingStudioObjectsEnabled, true),
      tracingStudioShapesEnabled: parseTaskEnabled(data.tracingStudioShapesEnabled, true),
      tracingStudioNumbersEnabled: parseTaskEnabled(data.tracingStudioNumbersEnabled, true),
      tracingStudioLettersEnabled: parseTaskEnabled(data.tracingStudioLettersEnabled, true),
      basketFallGameActive: parseTaskEnabled(data.basketFallGameActive, true),
      parkingPathGameActive: parseTaskEnabled(data.parkingPathGameActive, true),
      onTheHillGentlePace: parseTaskEnabled(data.onTheHillGentlePace, true),
      onTheHillGameActive: parseTaskEnabled(data.onTheHillGameActive, true),
      wormDigGameActive: parseTaskEnabled(data.wormDigGameActive, true),
      penguinDropGameActive: parseTaskEnabled(data.penguinDropGameActive, true),
      cookieStudioGameActive: parseTaskEnabled(data.cookieStudioGameActive, true),
      letterTileHomeEnabled: parseTaskEnabled(data.letterTileHomeEnabled, true),
      letterTileHideFromMenu: parseTaskEnabled(data.letterTileHideFromMenu, false),
      letterTileGameActive: parseTaskEnabled(data.letterTileGameActive, true),
      letterTileTeacherWords: typeof data.letterTileTeacherWords === "string" ? data.letterTileTeacherWords.slice(0,10000) : "",
      letterTileSpellingMode: data.letterTileSpellingMode === "teacher" ? "teacher" : "dictionary",
      melonHeistGameActive: parseTaskEnabled(data.melonHeistGameActive, true),
      turkeyTrotGameActive: parseTaskEnabled(data.turkeyTrotGameActive, true),
      hoopHopperGameActive: parseTaskEnabled(data.hoopHopperGameActive, true),
      balloonMazeGameActive: parseTaskEnabled(data.balloonMazeGameActive, true),
      splatterPaintGameActive: parseTaskEnabled(data.splatterPaintGameActive, true),
      splatterPaintRequireClickAndDrag: parseTaskEnabled(data.splatterPaintRequireClickAndDrag, false),
      splatterPaintSoundEnabled: parseTaskEnabled(data.splatterPaintSoundEnabled, true),
      frogsFindThePathGameActive: parseTaskEnabled(data.frogsFindThePathGameActive, true),
      blackHoleGameActive: parseTaskEnabled(data.blackHoleGameActive, true),
      inOrbitGameActive: parseTaskEnabled(data.inOrbitGameActive, true),
      colorPumpGameActive: parseTaskEnabled(data.colorPumpGameActive, true),
      balloonMazeShowTopScores: parseTaskEnabled(data.balloonMazeShowTopScores, true),
      balloonMazeShowScoreNames: parseTaskEnabled(data.balloonMazeShowScoreNames, true),
      goldenDotGameActive: parseTaskEnabled(data.goldenDotGameActive, true),
      hiddenPicturesGameActive: parseTaskEnabled(data.hiddenPicturesGameActive, true),
      hiddenPicturesDefaultDifficulty: ["easy","medium","hard","harder"].includes(data.hiddenPicturesDefaultDifficulty) ? data.hiddenPicturesDefaultDifficulty : "easy",
      hiddenPicturesAllowDifficultySwitch: parseTaskEnabled(data.hiddenPicturesAllowDifficultySwitch, true),
      hiddenPicturesHintsEnabled: parseTaskEnabled(data.hiddenPicturesHintsEnabled, false),
      hiddenPicturesAutoHintEnabled: parseTaskEnabled(data.hiddenPicturesAutoHintEnabled, false),
      hpLevelEasyEnabled: parseTaskEnabled(data.hpLevelEasyEnabled, true),
      hpLevelMediumEnabled: parseTaskEnabled(data.hpLevelMediumEnabled, true),
      hpLevelHardEnabled: parseTaskEnabled(data.hpLevelHardEnabled, true),
      hpPuzzleHayrideEnabled: parseTaskEnabled(data.hpPuzzleHayrideEnabled, true),
      hpPuzzleAutumnDayEnabled: parseTaskEnabled(data.hpPuzzleAutumnDayEnabled, true),
      hpPuzzleBeachEnabled: parseTaskEnabled(data.hpPuzzleBeachEnabled, true),
      hpPuzzleSpringEnabled: parseTaskEnabled(data.hpPuzzleSpringEnabled, true),
      hpPuzzleAirportEnabled: parseTaskEnabled(data.hpPuzzleAirportEnabled, true),
      hpPuzzleKitchenEnabled: parseTaskEnabled(data.hpPuzzleKitchenEnabled, true),
      hpPuzzleSchoolEnabled: parseTaskEnabled(data.hpPuzzleSchoolEnabled, true),
      hpPuzzleSnowballEnabled: parseTaskEnabled(data.hpPuzzleSnowballEnabled, true),
      hpPuzzleStoreEnabled: parseTaskEnabled(data.hpPuzzleStoreEnabled, true),
      hpPuzzleLivingRoomEnabled: parseTaskEnabled(data.hpPuzzleLivingRoomEnabled, true),
      hpPuzzleJuly4Enabled: parseTaskEnabled(data.hpPuzzleJuly4Enabled, true),
      hpPuzzleRoadEnabled: parseTaskEnabled(data.hpPuzzleRoadEnabled, true),
      hpPuzzleCircusEnabled: parseTaskEnabled(data.hpPuzzleCircusEnabled, true),
      hpPuzzleIceRinkEnabled: parseTaskEnabled(data.hpPuzzleIceRinkEnabled, true),
      hpPuzzleForestEnabled: parseTaskEnabled(data.hpPuzzleForestEnabled, true),
      hpPuzzleBedroomEnabled: parseTaskEnabled(data.hpPuzzleBedroomEnabled, true),
      hpPuzzleMarketEnabled: parseTaskEnabled(data.hpPuzzleMarketEnabled, true),
      hiddenPicturesVoicePrompts: parseTaskEnabled(data.hiddenPicturesVoicePrompts, true),
      hiddenPicturesSoundEnabled: parseTaskEnabled(data.hiddenPicturesSoundEnabled, true),
    hiddenPicturesAntiSpamLevel: ["off","gentle","standard","strict"].includes(data.hiddenPicturesAntiSpamLevel) ? data.hiddenPicturesAntiSpamLevel : "standard",
    hiddenPicturesAntiSpamMaxWarnings: [0,2,3,4,5].includes(Number(data.hiddenPicturesAntiSpamMaxWarnings)) ? Number(data.hiddenPicturesAntiSpamMaxWarnings) : 3,
      goldenDotHitsGoal: Math.min(50,Math.max(5,Math.round(Number(data.goldenDotHitsGoal)||50))),
      zigZagGameActive: parseTaskEnabled(data.zigZagGameActive, true),
      turkeyTrotLevel4Enabled: parseTaskEnabled(data.turkeyTrotLevel4Enabled, true),
      turkeyTrotLevel3Enabled: parseTaskEnabled(data.turkeyTrotLevel3Enabled, true),
      turkeyTrotLevel2Enabled: parseTaskEnabled(data.turkeyTrotLevel2Enabled, true),
      turkeyTrotLevel1Enabled: parseTaskEnabled(data.turkeyTrotLevel1Enabled, true),
      turkeyTrotLevel2Count: Number.isInteger(Number(data.turkeyTrotLevel2Count)) && Number(data.turkeyTrotLevel2Count) >= 3 && Number(data.turkeyTrotLevel2Count) <= 20 ? Number(data.turkeyTrotLevel2Count) : 20,
      turkeyTrotLevel3Count: Number.isInteger(Number(data.turkeyTrotLevel3Count)) && Number(data.turkeyTrotLevel3Count) >= 3 && Number(data.turkeyTrotLevel3Count) <= 20 ? Number(data.turkeyTrotLevel3Count) : 20,
      turkeyTrotLevel4Count: Number.isInteger(Number(data.turkeyTrotLevel4Count)) && Number(data.turkeyTrotLevel4Count) >= 3 && Number(data.turkeyTrotLevel4Count) <= 20 ? Number(data.turkeyTrotLevel4Count) : 20,
      turkeyTrotLevel1Count: Number.isInteger(Number(data.turkeyTrotLevel1Count)) && Number(data.turkeyTrotLevel1Count) >= 3 && Number(data.turkeyTrotLevel1Count) <= 20 ? Number(data.turkeyTrotLevel1Count) : 16,
      pumpkinStudioVoiceInstructions: parseTaskEnabled(data.pumpkinStudioVoiceInstructions, true),
      turkeyStudioVoiceInstructions: parseTaskEnabled(data.turkeyStudioVoiceInstructions, false),
      houseStudioVoiceInstructions: parseTaskEnabled(data.houseStudioVoiceInstructions, false),
      clickSpeedVoiceInstructions: parseTaskEnabled(data.clickSpeedVoiceInstructions, false),
      balanceBallAllowKeyboard: parseTaskEnabled(data.balanceBallAllowKeyboard, false),
      balanceBallVoiceInstructions: parseTaskEnabled(data.balanceBallVoiceInstructions, false),
      christmasFuriousClickToFly: parseTaskEnabled(data.christmasFuriousClickToFly, false),
      christmasFuriousAllowKeyboard: parseTaskEnabled(data.christmasFuriousAllowKeyboard, false),
      christmasFuriousVoiceInstructions: parseTaskEnabled(data.christmasFuriousVoiceInstructions, false),
      santaGravityAllowKeyboard: parseTaskEnabled(data.santaGravityAllowKeyboard, false),
      santaGravityVoiceInstructions: parseTaskEnabled(data.santaGravityVoiceInstructions, false),
      colorNumberFreeColoring: parseTaskEnabled(data.colorNumberFreeColoring, false),
      colorNumberVoiceInstructions: parseTaskEnabled(data.colorNumberVoiceInstructions, false),
      tracingStudioVoiceInstructions: parseTaskEnabled(data.tracingStudioVoiceInstructions, false),
      tracingStudioRestartOffLine: parseTaskEnabled(data.tracingStudioRestartOffLine, false),
      basketFallAllowKeyboard: parseTaskEnabled(data.basketFallAllowKeyboard, false),
      basketFallRequireClickAndDrag: parseTaskEnabled(data.basketFallRequireClickAndDrag, false),
      basketFallVoiceInstructions: parseTaskEnabled(data.basketFallVoiceInstructions, false),
      onTheHillAllowKeyboard: parseTaskEnabled(data.onTheHillAllowKeyboard, false),
      onTheHillVoiceInstructions: parseTaskEnabled(data.onTheHillVoiceInstructions, false),
      wormDigVoiceInstructions: parseTaskEnabled(data.wormDigVoiceInstructions, false),
      penguinDropVoiceInstructions: parseTaskEnabled(data.penguinDropVoiceInstructions, false),
      cookieStudioVoiceInstructions: parseTaskEnabled(data.cookieStudioVoiceInstructions, false),
      melonHeistVoiceInstructions: parseTaskEnabled(data.melonHeistVoiceInstructions, false),
      pumpkinStudioRequireClickAndDrag: parseTaskEnabled(data.pumpkinStudioRequireClickAndDrag, false),
      turkeyStudioRequireClickAndDrag: parseTaskEnabled(data.turkeyStudioRequireClickAndDrag, false),
      houseStudioRequireClickAndDrag: parseTaskEnabled(data.houseStudioRequireClickAndDrag, false),
      tracingStudioRequireClickAndDrag: parseTaskEnabled(data.tracingStudioRequireClickAndDrag, false),
      wormDigLongerWiggles: parseTaskEnabled(data.wormDigLongerWiggles, false),
      penguinDropHoldToFire: parseTaskEnabled(data.penguinDropHoldToFire, false),
      cookieStudioRequireClickAndDrag: parseTaskEnabled(data.cookieStudioRequireClickAndDrag, false),
      turkeyTrotMazeRequireClickAndDrag: parseTaskEnabled(data.turkeyTrotMazeRequireClickAndDrag, false),
      turkeyTrotMazeDifficulty: ["easy","normal","hard","expert"].includes(data.turkeyTrotMazeDifficulty) ? data.turkeyTrotMazeDifficulty : "easy",
      pumpkinStudioMenuScrolling: parseTaskEnabled(data.pumpkinStudioMenuScrolling, false),
      turkeyStudioMenuScrolling: parseTaskEnabled(data.turkeyStudioMenuScrolling, false),
      houseStudioMenuScrolling: parseTaskEnabled(data.houseStudioMenuScrolling, false),
      cookieStudioMenuScrolling: parseTaskEnabled(data.cookieStudioMenuScrolling, false),
      threeLittlePigsGameActive: parseTaskEnabled(data.threeLittlePigsGameActive, true),
      threeLittlePigsVoiceInstructions: parseTaskEnabled(data.threeLittlePigsVoiceInstructions, true),
      threeLittlePigsRequireClickAndDrag: parseTaskEnabled(data.threeLittlePigsRequireClickAndDrag, false),
      sheepRoundupGameActive: parseTaskEnabled(data.sheepRoundupGameActive, true),
      sheepRoundupVoiceInstructions: parseTaskEnabled(data.sheepRoundupVoiceInstructions, true),
      sheepRoundupDifficulty: data.sheepRoundupDifficulty === "normal" ? "normal" : "gentle",
      trackpadGuideEnabled: parseTaskEnabled(
        data.trackpadGuideEnabled,
        DEFAULT_SETTINGS.trackpadGuideEnabled
      ),
      soundEnabled: parseTaskEnabled(data.soundEnabled, true),
      trainingPaused: parseTrainingPaused(data.trainingPaused),
      jackFlameRainEnabled: parseTaskEnabled(data.jackFlameRainEnabled, DEFAULT_SETTINGS.jackFlameRainEnabled),
      jackFlameRainSizePx: parseJackFlameRainSize(data.jackFlameRainSizePx),
      jackFlameRainHitRadiusPx: parseJackFlameRainHitRadius(data.jackFlameRainHitRadiusPx),
      jackFlameRainBurstMin: flameBurstMin,
      jackFlameRainBurstMax: parseJackFlameRainBurstMax(data.jackFlameRainBurstMax, flameBurstMin),
      jackFlameRainIntervalMinMs: flameIntervalMin,
      jackFlameRainIntervalMaxMs: parseJackFlameRainIntervalMax(data.jackFlameRainIntervalMaxMs, flameIntervalMin),
      jackFlameRainSpeedMin: flameSpeedMin,
      jackFlameRainSpeedMax: parseJackFlameRainSpeedMax(data.jackFlameRainSpeedMax, flameSpeedMin),
      jackFlameRain4: parseFlameRainLevel(data.jackFlameRain4, DEFAULT_SETTINGS.jackFlameRain4),
      jackFlameRain5: parseFlameRainLevel(data.jackFlameRain5, DEFAULT_SETTINGS.jackFlameRain5),
      jackFlameRain6: parseFlameRainLevel(data.jackFlameRain6, DEFAULT_SETTINGS.jackFlameRain6),
      jackFlameRain7: parseFlameRainLevel(data.jackFlameRain7, DEFAULT_SETTINGS.jackFlameRain7),
      jackBonusSurvivalSeconds: Math.min(
        120,
        Math.max(
          5,
          Number.parseInt(data.jackBonusSurvivalSeconds, 10) ||
            DEFAULT_SETTINGS.jackBonusSurvivalSeconds
        )
      ),
      mazeGhostLevelsEnabled: parseGhostLevelsEnabled(data.mazeGhostLevelsEnabled, true),
      mazeGhostLevelsPerLevelCounts: parseGhostLevelCounts(
        data.mazeGhostLevelsPerLevelCounts,
        fallbackGhostCount
      ),
      carGameLevelsEnabled: parseCarGameLevelsEnabled(data.carGameLevelsEnabled, true),
      carGameLevelObstacleSpeeds: parseCarLevelNumberArray(
        data.carGameLevelObstacleSpeeds,
        parseCarLevelSpeed,
        DEFAULT_SETTINGS.carGameLevelObstacleSpeeds
      ),
      carGameLevelMaxCars: parseCarLevelNumberArray(
        data.carGameLevelMaxCars,
        parseCarLevelMaxCars,
        DEFAULT_SETTINGS.carGameLevelMaxCars
      ),
      carGameLevelSurvivalSeconds: parseCarLevelNumberArray(
        data.carGameLevelSurvivalSeconds,
        parseCarLevelSurvivalSeconds,
        DEFAULT_SETTINGS.carGameLevelSurvivalSeconds
      ),
      carGameLevelGasPumpSpawnSeconds: parseCarLevelNumberArray(
        data.carGameLevelGasPumpSpawnSeconds,
        parseCarGameGasPumpSpawnSeconds,
        DEFAULT_SETTINGS.carGameLevelGasPumpSpawnSeconds
      ),
      carGameLevelFuelDrainPerSecond: parseCarLevelNumberArray(
        data.carGameLevelFuelDrainPerSecond,
        parseCarGameFuelDrainPerSecond,
        DEFAULT_SETTINGS.carGameLevelFuelDrainPerSecond
      ),
      movingSoundSettings:
        data.movingSoundSettings &&
        typeof data.movingSoundSettings === "object"
          ? data.movingSoundSettings
          : {},
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings) {
  ensureSettingsFile();
  const existing = loadSettings();
  const jackFlameRainBurstMin = parseJackFlameRainBurstMin(
    settings.jackFlameRainBurstMin ?? existing.jackFlameRainBurstMin
  );
  const jackFlameRainIntervalMinMs = parseJackFlameRainIntervalMin(
    settings.jackFlameRainIntervalMinMs ?? existing.jackFlameRainIntervalMinMs
  );
  const jackFlameRainSpeedMin = parseJackFlameRainSpeedMin(
    settings.jackFlameRainSpeedMin ?? existing.jackFlameRainSpeedMin
  );
  const normalized = {
    homeCardOrder: normalizeHomeCardOrder(settings.homeCardOrder ?? existing.homeCardOrder),
    task1RequiredSeconds: parseTask1Seconds(settings.task1RequiredSeconds ?? existing.task1RequiredSeconds),
    task1Enabled: parseTaskEnabled(settings.task1Enabled ?? existing.task1Enabled, true),
    task2RequiredClicks: parseTask2Clicks(settings.task2RequiredClicks ?? existing.task2RequiredClicks),
    task2Enabled: parseTaskEnabled(settings.task2Enabled ?? existing.task2Enabled, true),
    task3RequiredDragSeconds: parseTask3Seconds(settings.task3RequiredDragSeconds ?? existing.task3RequiredDragSeconds),
    task3Enabled: parseTaskEnabled(settings.task3Enabled ?? existing.task3Enabled, true),
    task4RequiredScrollSeconds: parseTask3Seconds(
      settings.task4RequiredScrollSeconds ??
        existing.task4RequiredScrollSeconds
    ),
    task4Enabled: parseTaskEnabled(
      settings.task4Enabled ??
        existing.task4Enabled,
      true
    ),
    fullscreenRequireClickAndDrag: parseTaskEnabled(
      settings.fullscreenRequireClickAndDrag ?? existing.fullscreenRequireClickAndDrag,
      DEFAULT_SETTINGS.fullscreenRequireClickAndDrag
    ),
    mazeRequireClickAndDrag: parseTaskEnabled(
      settings.mazeRequireClickAndDrag ?? existing.mazeRequireClickAndDrag,
      DEFAULT_SETTINGS.mazeRequireClickAndDrag
    ),
    carRequireClickAndDrag: parseTaskEnabled(
      settings.carRequireClickAndDrag ?? existing.carRequireClickAndDrag,
      DEFAULT_SETTINGS.carRequireClickAndDrag
    ),
    jackRequireClickAndDrag: parseTaskEnabled(
      settings.jackRequireClickAndDrag ?? existing.jackRequireClickAndDrag,
      DEFAULT_SETTINGS.jackRequireClickAndDrag
    ),
    teacherSkipLevelEnabled: parseTaskEnabled(settings.teacherSkipLevelEnabled ?? existing.teacherSkipLevelEnabled, DEFAULT_SETTINGS.teacherSkipLevelEnabled),
    studentHomeButtonEnabled: parseTaskEnabled(settings.studentHomeButtonEnabled ?? existing.studentHomeButtonEnabled, true),
    studentNameEntryEnabled: parseTaskEnabled(settings.studentNameEntryEnabled ?? existing.studentNameEntryEnabled, false),
    hoopHopperShowScoreNames: parseTaskEnabled(settings.hoopHopperShowScoreNames ?? existing.hoopHopperShowScoreNames, false),
    hoopHopperShowTopScores: parseTaskEnabled(settings.hoopHopperShowTopScores ?? existing.hoopHopperShowTopScores, false),
    freezeScreenFeatureEnabled: parseTaskEnabled(
      settings.freezeScreenFeatureEnabled ??
        existing.freezeScreenFeatureEnabled,
      DEFAULT_SETTINGS.freezeScreenFeatureEnabled
    ),
    freezeScreenArmed: parseTaskEnabled(
      settings.freezeScreenArmed ??
        existing.freezeScreenArmed,
      DEFAULT_SETTINGS.freezeScreenArmed
    ),
    fullscreenGameActive: parseTaskEnabled(
      settings.fullscreenGameActive ?? existing.fullscreenGameActive,
      DEFAULT_SETTINGS.fullscreenGameActive
    ),
    mazeGameActive: parseTaskEnabled(
      settings.mazeGameActive ?? existing.mazeGameActive,
      DEFAULT_SETTINGS.mazeGameActive
    ),
    carGameActive: parseTaskEnabled(
      settings.carGameActive ?? existing.carGameActive,
      DEFAULT_SETTINGS.carGameActive
    ),
    jackGameActive: parseTaskEnabled(
      settings.jackGameActive ?? existing.jackGameActive,
      DEFAULT_SETTINGS.jackGameActive
    ),
    deerRunLevels: settings.deerRunLevels ?? settings.movingSoundSettings?.deerRunLevels ?? existing.deerRunLevels,
    deerRunRequireClickAndDrag: parseTaskEnabled(settings.deerRunRequireClickAndDrag ?? existing.deerRunRequireClickAndDrag, false),
    deerRunNoTimeLimit: parseTaskEnabled(settings.deerRunNoTimeLimit ?? existing.deerRunNoTimeLimit, false),
    lightTapNoTimeLimit: parseTaskEnabled(settings.lightTapNoTimeLimit ?? existing.lightTapNoTimeLimit, false),
    deerRunCollisionDifficulty: normalizeDeerCollisionDifficulty(settings.deerRunCollisionDifficulty ?? existing.deerRunCollisionDifficulty),
    lightTapStartingDifficulty: normalizeLightTapStartingDifficulty(settings.lightTapStartingDifficulty ?? existing.lightTapStartingDifficulty),
    tracingStudioDifficulty: normalizeTracingStudioDifficulty(settings.tracingStudioDifficulty ?? existing.tracingStudioDifficulty),
    lightGameActive: parseTaskEnabled(
      settings.lightGameActive ?? existing.lightGameActive,
      DEFAULT_SETTINGS.lightGameActive
    ),
    streetCarGameActive: parseTaskEnabled(
      settings.streetCarGameActive ?? existing.streetCarGameActive,
      DEFAULT_SETTINGS.streetCarGameActive
    ),
    dragonFireIntervalsByLevel: normalizeDragonFireIntervals(settings.dragonFireIntervalsByLevel ?? existing.dragonFireIntervalsByLevel),
    dragonDodgeGameActive: parseTaskEnabled(
      settings.dragonDodgeGameActive ?? existing.dragonDodgeGameActive,
      DEFAULT_SETTINGS.dragonDodgeGameActive
    ),
    firefighterRescueGameActive: parseTaskEnabled(
      settings.firefighterRescueGameActive ?? existing.firefighterRescueGameActive,
      DEFAULT_SETTINGS.firefighterRescueGameActive
    ),
    martianMadnessGameActive: parseTaskEnabled(
      settings.martianMadnessGameActive ?? existing.martianMadnessGameActive,
      DEFAULT_SETTINGS.martianMadnessGameActive
    ),
    hauntedStreetGameActive: parseTaskEnabled(
      settings.hauntedStreetGameActive ??
        existing.hauntedStreetGameActive,
      DEFAULT_SETTINGS.hauntedStreetGameActive
    ),
    hauntedStreetRequireClickAndDrag: parseTaskEnabled(
      settings.hauntedStreetRequireClickAndDrag ??
        existing.hauntedStreetRequireClickAndDrag,
      DEFAULT_SETTINGS.hauntedStreetRequireClickAndDrag
    ),
    hauntedStreetClickToThrow: parseTaskEnabled(
      settings.hauntedStreetClickToThrow ??
        existing.hauntedStreetClickToThrow,
      DEFAULT_SETTINGS.hauntedStreetClickToThrow
    ),
    hauntedStreetSoundEnabled: parseTaskEnabled(
      settings.hauntedStreetSoundEnabled ??
        existing.hauntedStreetSoundEnabled,
      DEFAULT_SETTINGS.hauntedStreetSoundEnabled
    ),
    hauntedStreetLevelSpeeds:
      parseHauntedStreetLevelNumbers(
        settings.hauntedStreetLevelSpeeds ??
          existing.hauntedStreetLevelSpeeds,
        DEFAULT_SETTINGS.hauntedStreetLevelSpeeds,
        20,
        300
      ),
    hauntedStreetLevelMaximums:
      parseHauntedStreetLevelNumbers(
        settings.hauntedStreetLevelMaximums ??
          existing.hauntedStreetLevelMaximums,
        DEFAULT_SETTINGS.hauntedStreetLevelMaximums,
        1,
        15
      ),
    hauntedStreetLevelThrowIntervals:
      parseHauntedStreetLevelNumbers(
        settings.hauntedStreetLevelThrowIntervals ??
          existing.hauntedStreetLevelThrowIntervals,
        DEFAULT_SETTINGS.hauntedStreetLevelThrowIntervals,
        150,
        3000
      ),
    hauntedStreetLevelPumpkinSpeeds:
      parseHauntedStreetLevelNumbers(
        settings.hauntedStreetLevelPumpkinSpeeds ??
          existing.hauntedStreetLevelPumpkinSpeeds,
        DEFAULT_SETTINGS.hauntedStreetLevelPumpkinSpeeds,
        150,
        1200
      ),

    hauntedStreetLevelGoals:
      parseHauntedStreetLevelNumbers(
        settings.hauntedStreetLevelGoals ??
          existing.hauntedStreetLevelGoals,
        DEFAULT_SETTINGS.hauntedStreetLevelGoals,
        1,
        100
      ),

    bugMeadowGameActive: parseTaskEnabled(
      settings.bugMeadowGameActive ??
        existing.bugMeadowGameActive,
      DEFAULT_SETTINGS.bugMeadowGameActive
    ),
    senseBuilderGameActive: parseTaskEnabled(
      settings.senseBuilderGameActive ??
        existing.senseBuilderGameActive,
      DEFAULT_SETTINGS.senseBuilderGameActive
    ),
    senseBuilderRequireClickAndDrag: parseTaskEnabled(
      settings.senseBuilderRequireClickAndDrag ??
        existing.senseBuilderRequireClickAndDrag,
      DEFAULT_SETTINGS.senseBuilderRequireClickAndDrag
    ),
    senseBuilderLevels: normalizeSenseBuilderLevels(
      settings.senseBuilderLevels ??
        existing.senseBuilderLevels,
      DEFAULT_SETTINGS.senseBuilderLevels
    ),
    tractorJobCrewLevels: normalizeTractorLevels(settings.tractorJobCrewLevels ?? existing.tractorJobCrewLevels, DEFAULT_SETTINGS.tractorJobCrewLevels),
    tractorJobCrewGameActive: parseTaskEnabled(settings.tractorJobCrewGameActive ?? existing.tractorJobCrewGameActive, true),
    johnnyAppleseedGameActive: parseTaskEnabled(settings.johnnyAppleseedGameActive ?? existing.johnnyAppleseedGameActive, true),
    chickenLittleGameActive: parseTaskEnabled(
      settings.chickenLittleGameActive ??
        existing.chickenLittleGameActive,
      DEFAULT_SETTINGS.chickenLittleGameActive
    ),
    tortoisePuzzleAdventureLength: normalizeTortoiseAdventureLength(settings.tortoisePuzzleAdventureLength ?? existing.tortoisePuzzleAdventureLength),
    tortoisePuzzleVoiceInstructions: parseTaskEnabled(settings.tortoisePuzzleVoiceInstructions ?? existing.tortoisePuzzleVoiceInstructions, true),
    tortoisePuzzleGameActive: parseTaskEnabled(
      settings.tortoisePuzzleGameActive ??
        existing.tortoisePuzzleGameActive,
      DEFAULT_SETTINGS.tortoisePuzzleGameActive
    ),
    clambakeAdventureGameActive: parseTaskEnabled(
      settings.clambakeAdventureGameActive ??
        existing.clambakeAdventureGameActive,
      DEFAULT_SETTINGS.clambakeAdventureGameActive
    ),
    clambakeAdventureDifficulty:
      (settings.clambakeAdventureDifficulty ??
        existing.clambakeAdventureDifficulty) === "easy"
        ? "easy"
        : "normal",
    clambakeAdventureLevels: normalizeClambakeAdventureLevels(
      settings.clambakeAdventureLevels ??
        existing.clambakeAdventureLevels,
      DEFAULT_SETTINGS.clambakeAdventureLevels
    ),
    clambakeAdventureVoiceDirections: parseTaskEnabled(
      settings.clambakeAdventureVoiceDirections ??
        existing.clambakeAdventureVoiceDirections,
      DEFAULT_SETTINGS.clambakeAdventureVoiceDirections
    ),
    clambakeAdventureRequireClickAndDrag: parseTaskEnabled(
      settings.clambakeAdventureRequireClickAndDrag ??
        existing.clambakeAdventureRequireClickAndDrag,
      DEFAULT_SETTINGS.clambakeAdventureRequireClickAndDrag
    ),
    chickenLittleRequireClickAndDrag: parseTaskEnabled(
      settings.chickenLittleRequireClickAndDrag ??
        existing.chickenLittleRequireClickAndDrag,
      DEFAULT_SETTINGS.chickenLittleRequireClickAndDrag
    ),
    chickenLittleLevels: normalizeChickenLittleLevels(
      settings.chickenLittleLevels ??
        existing.chickenLittleLevels,
      DEFAULT_SETTINGS.chickenLittleLevels
    ),
    chickenLittleLevelTimes:
      parseHauntedStreetLevelNumbers(
        settings.chickenLittleLevelTimes ??
          existing.chickenLittleLevelTimes,
        DEFAULT_SETTINGS.chickenLittleLevelTimes,
        5,
        120
      ),
    chickenLittleLevelSpeeds:
      parseHauntedStreetLevelNumbers(
        settings.chickenLittleLevelSpeeds ??
          existing.chickenLittleLevelSpeeds,
        DEFAULT_SETTINGS.chickenLittleLevelSpeeds,
        50,
        200
      ),
    chickenLittleLevelHits:
      parseHauntedStreetLevelNumbers(
        settings.chickenLittleLevelHits ??
          existing.chickenLittleLevelHits,
        DEFAULT_SETTINGS.chickenLittleLevelHits,
        1,
        10
      ),
    fireflyForestGameActive: parseTaskEnabled(
      settings.fireflyForestGameActive ??
        existing.fireflyForestGameActive,
      DEFAULT_SETTINGS.fireflyForestGameActive
    ),
    fireflyForestLevels: normalizeSharedFireflyForestLevels(settings.fireflyForestLevels ?? settings.movingSoundSettings?.fireflyForestLevels ?? existing.fireflyForestLevels ?? existing.movingSoundSettings?.fireflyForestLevels),
    followBirdGameActive: parseTaskEnabled(settings.followBirdGameActive ?? existing.followBirdGameActive, DEFAULT_SETTINGS.followBirdGameActive),
    followBirdClickingEnabled: parseTaskEnabled(
      settings.followBirdClickingEnabled ??
        existing.followBirdClickingEnabled,
      DEFAULT_SETTINGS.followBirdClickingEnabled
    ),
    monsterLunchGameActive: parseTaskEnabled(
      settings.monsterLunchGameActive ??
        existing.monsterLunchGameActive,
      DEFAULT_SETTINGS.monsterLunchGameActive
    ),
    deerRunGameActive: parseTaskEnabled(
      settings.deerRunGameActive ??
        existing.deerRunGameActive,
      DEFAULT_SETTINGS.deerRunGameActive
    ),

    monsterLunchLevels:
      Array.isArray(settings.monsterLunchLevels)
        ? settings.monsterLunchLevels
        : Array.isArray(existing.monsterLunchLevels)
          ? existing.monsterLunchLevels
          : [],

    sheepRoundupLevel1SheepCount: parseSheepRoundupSheepCount(settings.sheepRoundupLevel1SheepCount ?? existing.sheepRoundupLevel1SheepCount, 1),

    sheepRoundupLevel2SheepCount: parseSheepRoundupSheepCount(settings.sheepRoundupLevel2SheepCount ?? existing.sheepRoundupLevel2SheepCount, 3),

    sheepRoundupLevel3SheepCount: parseSheepRoundupSheepCount(settings.sheepRoundupLevel3SheepCount ?? existing.sheepRoundupLevel3SheepCount, 5),

    sheepRoundupLevel4SecondFox: parseTaskEnabled(settings.sheepRoundupLevel4SecondFox ?? existing.sheepRoundupLevel4SecondFox, false),

    sheepRoundupLevel4ExtraSheep: parseSheepRoundupExtraSheep(settings.sheepRoundupLevel4ExtraSheep ?? existing.sheepRoundupLevel4ExtraSheep),

    sheepRoundupLevel5SecondFox: parseTaskEnabled(settings.sheepRoundupLevel5SecondFox ?? existing.sheepRoundupLevel5SecondFox, false),

    sheepRoundupLevel5ExtraSheep: parseSheepRoundupExtraSheep(settings.sheepRoundupLevel5ExtraSheep ?? existing.sheepRoundupLevel5ExtraSheep),

    sheepRoundupLevel6SecondFox: parseTaskEnabled(settings.sheepRoundupLevel6SecondFox ?? existing.sheepRoundupLevel6SecondFox, false),

    sheepRoundupLevel6ExtraSheep: parseSheepRoundupExtraSheep(settings.sheepRoundupLevel6ExtraSheep ?? existing.sheepRoundupLevel6ExtraSheep),

    sheepRoundupRequireClickAndDrag: parseTaskEnabled(settings.sheepRoundupRequireClickAndDrag ?? existing.sheepRoundupRequireClickAndDrag, false),

    tortoisePuzzleRequireClickAndDrag: parseTaskEnabled(settings.tortoisePuzzleRequireClickAndDrag ?? existing.tortoisePuzzleRequireClickAndDrag, false),

    riverTrailGameActive: parseTaskEnabled(settings.riverTrailGameActive ?? existing.riverTrailGameActive, true),
    riverTrailVoiceInstructions: parseTaskEnabled(settings.riverTrailVoiceInstructions ?? existing.riverTrailVoiceInstructions, false),
    riverTrailRequireClickAndDrag: parseTaskEnabled(settings.riverTrailRequireClickAndDrag ?? existing.riverTrailRequireClickAndDrag, false),
    riverTrailLevelCount: [1, 2, 3, 4, 5].includes(Number(settings.riverTrailLevelCount ?? existing.riverTrailLevelCount)) ? Number(settings.riverTrailLevelCount ?? existing.riverTrailLevelCount) : 5,
    riverTrailVisitorLevels: normalizeRiverVisitorLevels(settings.riverTrailVisitorLevels ?? existing.riverTrailVisitorLevels),
    riverTrailCampChance: normalizeRiverCampChance(settings.riverTrailCampChance ?? existing.riverTrailCampChance),
    farmyardHelpersGameActive: parseTaskEnabled(settings.farmyardHelpersGameActive ?? existing.farmyardHelpersGameActive, true),
    farmyardHelpersVoiceInstructions: parseTaskEnabled(settings.farmyardHelpersVoiceInstructions ?? existing.farmyardHelpersVoiceInstructions, false),
    farmyardHelpersRequireClickAndDrag: parseTaskEnabled(settings.farmyardHelpersRequireClickAndDrag ?? existing.farmyardHelpersRequireClickAndDrag, false),
    johnnyAppleseedVoiceInstructions: parseTaskEnabled(settings.johnnyAppleseedVoiceInstructions ?? existing.johnnyAppleseedVoiceInstructions, false),
    johnnyAppleseedRequireClickAndDrag: parseTaskEnabled(settings.johnnyAppleseedRequireClickAndDrag ?? existing.johnnyAppleseedRequireClickAndDrag, false),
    johnnyAppleseedBlackbirdsEnabled: parseTaskEnabled(settings.johnnyAppleseedBlackbirdsEnabled ?? existing.johnnyAppleseedBlackbirdsEnabled, true),
    johnnyAppleseedBirdDelay: [5,7,12].includes(Number(settings.johnnyAppleseedBirdDelay ?? existing.johnnyAppleseedBirdDelay)) ? Number(settings.johnnyAppleseedBirdDelay ?? existing.johnnyAppleseedBirdDelay) : 7,
    johnnyAppleseedWeedDelay: [7,12,18].includes(Number(settings.johnnyAppleseedWeedDelay ?? existing.johnnyAppleseedWeedDelay)) ? Number(settings.johnnyAppleseedWeedDelay ?? existing.johnnyAppleseedWeedDelay) : 12,
    johnnyBeeSwallows: [2, 3, 5].includes(Number(settings.johnnyBeeSwallows ?? existing.johnnyBeeSwallows)) ? Number(settings.johnnyBeeSwallows ?? existing.johnnyBeeSwallows) : 3,
    johnnyBeeSwallowInterval: [5, 8, 12].includes(Number(settings.johnnyBeeSwallowInterval ?? existing.johnnyBeeSwallowInterval)) ? Number(settings.johnnyBeeSwallowInterval ?? existing.johnnyBeeSwallowInterval) : 8,
    johnnyBeeBears: [2, 4, 6].includes(Number(settings.johnnyBeeBears ?? existing.johnnyBeeBears)) ? Number(settings.johnnyBeeBears ?? existing.johnnyBeeBears) : 6,
    johnnyBeeDoubleBears: (settings.johnnyBeeDoubleBears ?? existing.johnnyBeeDoubleBears) !== false,
    johnnyBeeBearDefenses: [2, 3, 5].includes(Number(settings.johnnyBeeBearDefenses ?? existing.johnnyBeeBearDefenses)) ? Number(settings.johnnyBeeBearDefenses ?? existing.johnnyBeeBearDefenses) : 3,
    johnnyHarvestSquirrelCount: [0,1,2,3,5].includes(Number(settings.johnnyHarvestSquirrelCount ?? existing.johnnyHarvestSquirrelCount)) ? Number(settings.johnnyHarvestSquirrelCount ?? existing.johnnyHarvestSquirrelCount) : 3,
    johnnyHarvestSquirrelInterval: [5,8,12].includes(Number(settings.johnnyHarvestSquirrelInterval ?? existing.johnnyHarvestSquirrelInterval)) ? Number(settings.johnnyHarvestSquirrelInterval ?? existing.johnnyHarvestSquirrelInterval) : 8,
    johnnyRaccoonTargetDifficulty: ["off","gentle","normal","hard"].includes(settings.johnnyRaccoonTargetDifficulty ?? existing.johnnyRaccoonTargetDifficulty) ? (settings.johnnyRaccoonTargetDifficulty ?? existing.johnnyRaccoonTargetDifficulty) : "normal",

    clickOnceWaitEnabled: parseTaskEnabled(settings.clickOnceWaitEnabled ?? existing.clickOnceWaitEnabled, true),
    clickOnceWaitMode: (settings.clickOnceWaitMode ?? existing.clickOnceWaitMode) === "always" ? "always" : "repeated",
    clickOnceWaitSpeech: parseTaskEnabled(settings.clickOnceWaitSpeech ?? existing.clickOnceWaitSpeech, false),
    farmyardHelpersLevelCount: [1, 2, 3, 4].includes(Number(settings.farmyardHelpersLevelCount ?? existing.farmyardHelpersLevelCount)) ? Number(settings.farmyardHelpersLevelCount ?? existing.farmyardHelpersLevelCount) : 4,
    harvestHeroesGameActive: parseTaskEnabled(settings.harvestHeroesGameActive ?? existing.harvestHeroesGameActive, true),
    harvestHeroesVoiceInstructions: parseTaskEnabled(settings.harvestHeroesVoiceInstructions ?? existing.harvestHeroesVoiceInstructions, true),
    harvestHeroesRequireClickAndDrag: parseTaskEnabled(settings.harvestHeroesRequireClickAndDrag ?? existing.harvestHeroesRequireClickAndDrag, false),
    harvestHeroesLevelCount: [1, 2, 3].includes(Number(settings.harvestHeroesLevelCount ?? existing.harvestHeroesLevelCount)) ? Number(settings.harvestHeroesLevelCount ?? existing.harvestHeroesLevelCount) : 3,
    pumpkinStudioGameActive: parseTaskEnabled(settings.pumpkinStudioGameActive ?? existing.pumpkinStudioGameActive, true),
    turkeyStudioGameActive: parseTaskEnabled(settings.turkeyStudioGameActive ?? existing.turkeyStudioGameActive, true),
    houseStudioGameActive: parseTaskEnabled(settings.houseStudioGameActive ?? existing.houseStudioGameActive, true),
    clickSpeedRounds: Math.max(1,Math.min(14,Math.round(Number(settings.clickSpeedRounds ?? existing.clickSpeedRounds ?? 14)||14))),
    clickSpeedGentlePace: parseTaskEnabled(settings.clickSpeedGentlePace ?? existing.clickSpeedGentlePace, true),
    clickSpeedGameActive: parseTaskEnabled(settings.clickSpeedGameActive ?? existing.clickSpeedGameActive, true),
    balanceBallLives: Math.max(1,Math.min(10,Math.round(Number(settings.balanceBallLives ?? existing.balanceBallLives ?? 3)||3))),
    balanceBallGentlePace: parseTaskEnabled(settings.balanceBallGentlePace ?? existing.balanceBallGentlePace, true),
    balanceBallGameActive: parseTaskEnabled(settings.balanceBallGameActive ?? existing.balanceBallGameActive, true),
    christmasFuriousStartingLevel: Math.max(1,Math.min(6,Math.floor(Number(settings.christmasFuriousStartingLevel ?? existing.christmasFuriousStartingLevel ?? 1)||1))),
    christmasFuriousGentlePace: parseTaskEnabled(settings.christmasFuriousGentlePace ?? existing.christmasFuriousGentlePace, true),
    christmasFuriousGameActive: parseTaskEnabled(settings.christmasFuriousGameActive ?? existing.christmasFuriousGameActive, true),
    santaGravityGentlePace: parseTaskEnabled(settings.santaGravityGentlePace ?? existing.santaGravityGentlePace, true),
    santaGravityGameActive: parseTaskEnabled(settings.santaGravityGameActive ?? existing.santaGravityGameActive, true),
    colorNumberGameActive: parseTaskEnabled(settings.colorNumberGameActive ?? existing.colorNumberGameActive, true),
    colorNumberPicFestiveTownEnabled: parseTaskEnabled(settings.colorNumberPicFestiveTownEnabled ?? existing.colorNumberPicFestiveTownEnabled, true),
    colorNumberPicSnowDayFriendsEnabled: parseTaskEnabled(settings.colorNumberPicSnowDayFriendsEnabled ?? existing.colorNumberPicSnowDayFriendsEnabled, true),
    colorNumberPicHarvestMarketEnabled: parseTaskEnabled(settings.colorNumberPicHarvestMarketEnabled ?? existing.colorNumberPicHarvestMarketEnabled, true),
    colorNumberPicSummerCampingEnabled: parseTaskEnabled(settings.colorNumberPicSummerCampingEnabled ?? existing.colorNumberPicSummerCampingEnabled, true),
    colorNumberPicSpringPondEnabled: parseTaskEnabled(settings.colorNumberPicSpringPondEnabled ?? existing.colorNumberPicSpringPondEnabled, true),
    colorNumberPicBlossomBirdhouseEnabled: parseTaskEnabled(settings.colorNumberPicBlossomBirdhouseEnabled ?? existing.colorNumberPicBlossomBirdhouseEnabled, true),
    colorNumberPicWinterSkaterEnabled: parseTaskEnabled(settings.colorNumberPicWinterSkaterEnabled ?? existing.colorNumberPicWinterSkaterEnabled, true),
    colorNumberPicScarecrowEnabled: parseTaskEnabled(settings.colorNumberPicScarecrowEnabled ?? existing.colorNumberPicScarecrowEnabled, true),
    colorNumberPicSummerPicnicEnabled: parseTaskEnabled(settings.colorNumberPicSummerPicnicEnabled ?? existing.colorNumberPicSummerPicnicEnabled, true),
    colorNumberPicSpringGardenerEnabled: parseTaskEnabled(settings.colorNumberPicSpringGardenerEnabled ?? existing.colorNumberPicSpringGardenerEnabled, true),
    colorNumberPicWinterGiftsEnabled: parseTaskEnabled(settings.colorNumberPicWinterGiftsEnabled ?? existing.colorNumberPicWinterGiftsEnabled, true),
    colorNumberPicWinterPenguinEnabled: parseTaskEnabled(settings.colorNumberPicWinterPenguinEnabled ?? existing.colorNumberPicWinterPenguinEnabled, true),
    colorNumberPicAppleBasketEnabled: parseTaskEnabled(settings.colorNumberPicAppleBasketEnabled ?? existing.colorNumberPicAppleBasketEnabled, true),
    colorNumberPicSandcastleEnabled: parseTaskEnabled(settings.colorNumberPicSandcastleEnabled ?? existing.colorNumberPicSandcastleEnabled, true),
    colorNumberPicSpringDuckEnabled: parseTaskEnabled(settings.colorNumberPicSpringDuckEnabled ?? existing.colorNumberPicSpringDuckEnabled, true),
    colorNumberPicSnowyTreeEnabled: parseTaskEnabled(settings.colorNumberPicSnowyTreeEnabled ?? existing.colorNumberPicSnowyTreeEnabled, true),
    colorNumberPicWinterMittensEnabled: parseTaskEnabled(settings.colorNumberPicWinterMittensEnabled ?? existing.colorNumberPicWinterMittensEnabled, true),
    colorNumberPicAutumnLeafEnabled: parseTaskEnabled(settings.colorNumberPicAutumnLeafEnabled ?? existing.colorNumberPicAutumnLeafEnabled, true),
    colorNumberPicSummerPopsicleEnabled: parseTaskEnabled(settings.colorNumberPicSummerPopsicleEnabled ?? existing.colorNumberPicSummerPopsicleEnabled, true),
    colorNumberPicSpringTulipEnabled: parseTaskEnabled(settings.colorNumberPicSpringTulipEnabled ?? existing.colorNumberPicSpringTulipEnabled, true),
    colorNumberPicSpaceEnabled: parseTaskEnabled(settings.colorNumberPicSpaceEnabled ?? existing.colorNumberPicSpaceEnabled, true),
    colorNumberPicOceanEnabled: parseTaskEnabled(settings.colorNumberPicOceanEnabled ?? existing.colorNumberPicOceanEnabled, true),
    colorNumberPicFarmEnabled: parseTaskEnabled(settings.colorNumberPicFarmEnabled ?? existing.colorNumberPicFarmEnabled, true),
    colorNumberPicWinterVillageEnabled: parseTaskEnabled(settings.colorNumberPicWinterVillageEnabled ?? existing.colorNumberPicWinterVillageEnabled, true),
    colorNumberPicPlaygroundEnabled: parseTaskEnabled(settings.colorNumberPicPlaygroundEnabled ?? existing.colorNumberPicPlaygroundEnabled, true),
    colorNumberPicFoxEnabled: parseTaskEnabled(settings.colorNumberPicFoxEnabled ?? existing.colorNumberPicFoxEnabled, true),
    colorNumberPicBakerEnabled: parseTaskEnabled(settings.colorNumberPicBakerEnabled ?? existing.colorNumberPicBakerEnabled, true),
    colorNumberPicBeachEnabled: parseTaskEnabled(settings.colorNumberPicBeachEnabled ?? existing.colorNumberPicBeachEnabled, true),
    colorNumberPicGardenEnabled: parseTaskEnabled(settings.colorNumberPicGardenEnabled ?? existing.colorNumberPicGardenEnabled, true),
    colorNumberPicRainyWalkEnabled: parseTaskEnabled(settings.colorNumberPicRainyWalkEnabled ?? existing.colorNumberPicRainyWalkEnabled, true),
    colorNumberPicPuppyEnabled: parseTaskEnabled(settings.colorNumberPicPuppyEnabled ?? existing.colorNumberPicPuppyEnabled, true),
    colorNumberPicSnowmanEnabled: parseTaskEnabled(settings.colorNumberPicSnowmanEnabled ?? existing.colorNumberPicSnowmanEnabled, true),
    colorNumberPicPumpkinsEnabled: parseTaskEnabled(settings.colorNumberPicPumpkinsEnabled ?? existing.colorNumberPicPumpkinsEnabled, true),
    colorNumberPicSailboatEnabled: parseTaskEnabled(settings.colorNumberPicSailboatEnabled ?? existing.colorNumberPicSailboatEnabled, true),
    colorNumberPicButterflyEnabled: parseTaskEnabled(settings.colorNumberPicButterflyEnabled ?? existing.colorNumberPicButterflyEnabled, true),
    colorNumberPicOwlEnabled: parseTaskEnabled(settings.colorNumberPicOwlEnabled ?? existing.colorNumberPicOwlEnabled, true),
    colorNumberPicHouseEnabled: parseTaskEnabled(settings.colorNumberPicHouseEnabled ?? existing.colorNumberPicHouseEnabled, true),
    colorNumberPicKiteEnabled: parseTaskEnabled(settings.colorNumberPicKiteEnabled ?? existing.colorNumberPicKiteEnabled, true),
    colorNumberPicFlowerEnabled: parseTaskEnabled(settings.colorNumberPicFlowerEnabled ?? existing.colorNumberPicFlowerEnabled, true),
    colorNumberPicFishEnabled: parseTaskEnabled(settings.colorNumberPicFishEnabled ?? existing.colorNumberPicFishEnabled, true),
    tracingStudioGameActive: parseTaskEnabled(settings.tracingStudioGameActive ?? existing.tracingStudioGameActive, true),
    tracingStudioBuildingsEnabled: parseTaskEnabled(settings.tracingStudioBuildingsEnabled ?? existing.tracingStudioBuildingsEnabled, true),
    tracingStudioAnimalsEnabled: parseTaskEnabled(settings.tracingStudioAnimalsEnabled ?? existing.tracingStudioAnimalsEnabled, true),
    tracingStudioObjectsEnabled: parseTaskEnabled(settings.tracingStudioObjectsEnabled ?? existing.tracingStudioObjectsEnabled, true),
    tracingStudioShapesEnabled: parseTaskEnabled(settings.tracingStudioShapesEnabled ?? existing.tracingStudioShapesEnabled, true),
    tracingStudioNumbersEnabled: parseTaskEnabled(settings.tracingStudioNumbersEnabled ?? existing.tracingStudioNumbersEnabled, true),
    tracingStudioLettersEnabled: parseTaskEnabled(settings.tracingStudioLettersEnabled ?? existing.tracingStudioLettersEnabled, true),
    basketFallGameActive: parseTaskEnabled(settings.basketFallGameActive ?? existing.basketFallGameActive, true),
    parkingPathGameActive: parseTaskEnabled(settings.parkingPathGameActive ?? existing.parkingPathGameActive, true),
    onTheHillGentlePace: parseTaskEnabled(settings.onTheHillGentlePace ?? existing.onTheHillGentlePace, true),
    onTheHillGameActive: parseTaskEnabled(settings.onTheHillGameActive ?? existing.onTheHillGameActive, true),
    wormDigGameActive: parseTaskEnabled(settings.wormDigGameActive ?? existing.wormDigGameActive, true),
    penguinDropGameActive: parseTaskEnabled(settings.penguinDropGameActive ?? existing.penguinDropGameActive, true),
    cookieStudioGameActive: parseTaskEnabled(settings.cookieStudioGameActive ?? existing.cookieStudioGameActive, true),
    letterTileHomeEnabled: parseTaskEnabled(settings.letterTileHomeEnabled ?? existing.letterTileHomeEnabled, true),
    letterTileHideFromMenu: parseTaskEnabled(settings.letterTileHideFromMenu ?? existing.letterTileHideFromMenu, false),
    letterTileGameActive: parseTaskEnabled(settings.letterTileGameActive ?? existing.letterTileGameActive, true),
    letterTileTeacherWords: typeof (settings.letterTileTeacherWords ?? existing.letterTileTeacherWords) === "string" ? (settings.letterTileTeacherWords ?? existing.letterTileTeacherWords).slice(0,10000) : "",
    letterTileSpellingMode: (settings.letterTileSpellingMode ?? existing.letterTileSpellingMode) === "teacher" ? "teacher" : "dictionary",
    melonHeistGameActive: parseTaskEnabled(settings.melonHeistGameActive ?? existing.melonHeistGameActive, true),
    turkeyTrotGameActive: parseTaskEnabled(settings.turkeyTrotGameActive ?? existing.turkeyTrotGameActive, true),
    hoopHopperGameActive: parseTaskEnabled(settings.hoopHopperGameActive ?? existing.hoopHopperGameActive, true),
    balloonMazeGameActive: parseTaskEnabled(settings.balloonMazeGameActive ?? existing.balloonMazeGameActive, true),
    splatterPaintGameActive: parseTaskEnabled(settings.splatterPaintGameActive ?? existing.splatterPaintGameActive, true),
    splatterPaintRequireClickAndDrag: parseTaskEnabled(settings.splatterPaintRequireClickAndDrag ?? existing.splatterPaintRequireClickAndDrag, false),
    splatterPaintSoundEnabled: parseTaskEnabled(settings.splatterPaintSoundEnabled ?? existing.splatterPaintSoundEnabled, true),
    frogsFindThePathGameActive: parseTaskEnabled(settings.frogsFindThePathGameActive ?? existing.frogsFindThePathGameActive, true),
    blackHoleGameActive: parseTaskEnabled(settings.blackHoleGameActive ?? existing.blackHoleGameActive, true),
    inOrbitGameActive: parseTaskEnabled(settings.inOrbitGameActive ?? existing.inOrbitGameActive, true),
    colorPumpGameActive: parseTaskEnabled(settings.colorPumpGameActive ?? existing.colorPumpGameActive, true),
    balloonMazeShowTopScores: parseTaskEnabled(settings.balloonMazeShowTopScores ?? existing.balloonMazeShowTopScores, true),
    balloonMazeShowScoreNames: parseTaskEnabled(settings.balloonMazeShowScoreNames ?? existing.balloonMazeShowScoreNames, true),
    goldenDotGameActive: parseTaskEnabled(settings.goldenDotGameActive ?? existing.goldenDotGameActive, true),
    hiddenPicturesGameActive: parseTaskEnabled(settings.hiddenPicturesGameActive ?? existing.hiddenPicturesGameActive, true),
    hiddenPicturesDefaultDifficulty: ["easy","medium","hard","harder"].includes(settings.hiddenPicturesDefaultDifficulty ?? existing.hiddenPicturesDefaultDifficulty) ? (settings.hiddenPicturesDefaultDifficulty ?? existing.hiddenPicturesDefaultDifficulty) : "easy",
    hiddenPicturesAllowDifficultySwitch: parseTaskEnabled(settings.hiddenPicturesAllowDifficultySwitch ?? existing.hiddenPicturesAllowDifficultySwitch, true),
    hiddenPicturesHintsEnabled: parseTaskEnabled(settings.hiddenPicturesHintsEnabled ?? existing.hiddenPicturesHintsEnabled, true),
    hiddenPicturesVoicePrompts: parseTaskEnabled(settings.hiddenPicturesVoicePrompts ?? existing.hiddenPicturesVoicePrompts, true),
    hiddenPicturesSoundEnabled: parseTaskEnabled(settings.hiddenPicturesSoundEnabled ?? existing.hiddenPicturesSoundEnabled, true),
    hiddenPicturesAntiSpamLevel: ["off","gentle","standard","strict"].includes(settings.hiddenPicturesAntiSpamLevel ?? existing.hiddenPicturesAntiSpamLevel) ? (settings.hiddenPicturesAntiSpamLevel ?? existing.hiddenPicturesAntiSpamLevel) : "standard",
    hiddenPicturesAntiSpamMaxWarnings: [0,2,3,4,5].includes(Number(settings.hiddenPicturesAntiSpamMaxWarnings ?? existing.hiddenPicturesAntiSpamMaxWarnings)) ? Number(settings.hiddenPicturesAntiSpamMaxWarnings ?? existing.hiddenPicturesAntiSpamMaxWarnings) : 3,
    goldenDotHitsGoal: Math.min(50,Math.max(5,Math.round(Number(settings.goldenDotHitsGoal ?? existing.goldenDotHitsGoal)||50))),
    zigZagGameActive: parseTaskEnabled(settings.zigZagGameActive ?? existing.zigZagGameActive, true),
    turkeyTrotLevel4Enabled: parseTaskEnabled(settings.turkeyTrotLevel4Enabled ?? existing.turkeyTrotLevel4Enabled, true),
    turkeyTrotLevel3Enabled: parseTaskEnabled(settings.turkeyTrotLevel3Enabled ?? existing.turkeyTrotLevel3Enabled, true),
    turkeyTrotLevel2Enabled: parseTaskEnabled(settings.turkeyTrotLevel2Enabled ?? existing.turkeyTrotLevel2Enabled, true),
    turkeyTrotLevel1Enabled: parseTaskEnabled(settings.turkeyTrotLevel1Enabled ?? existing.turkeyTrotLevel1Enabled, true),
    turkeyTrotLevel1Count: Number.isInteger(Number(settings.turkeyTrotLevel1Count ?? existing.turkeyTrotLevel1Count)) && Number(settings.turkeyTrotLevel1Count ?? existing.turkeyTrotLevel1Count) >= 3 && Number(settings.turkeyTrotLevel1Count ?? existing.turkeyTrotLevel1Count) <= 20 ? Number(settings.turkeyTrotLevel1Count ?? existing.turkeyTrotLevel1Count) : 16,
    turkeyTrotLevel2Count: Number.isInteger(Number(settings.turkeyTrotLevel2Count ?? existing.turkeyTrotLevel2Count)) && Number(settings.turkeyTrotLevel2Count ?? existing.turkeyTrotLevel2Count) >= 3 && Number(settings.turkeyTrotLevel2Count ?? existing.turkeyTrotLevel2Count) <= 20 ? Number(settings.turkeyTrotLevel2Count ?? existing.turkeyTrotLevel2Count) : 20,
    turkeyTrotLevel3Count: Number.isInteger(Number(settings.turkeyTrotLevel3Count ?? existing.turkeyTrotLevel3Count)) && Number(settings.turkeyTrotLevel3Count ?? existing.turkeyTrotLevel3Count) >= 3 && Number(settings.turkeyTrotLevel3Count ?? existing.turkeyTrotLevel3Count) <= 20 ? Number(settings.turkeyTrotLevel3Count ?? existing.turkeyTrotLevel3Count) : 20,
    turkeyTrotLevel4Count: Number.isInteger(Number(settings.turkeyTrotLevel4Count ?? existing.turkeyTrotLevel4Count)) && Number(settings.turkeyTrotLevel4Count ?? existing.turkeyTrotLevel4Count) >= 3 && Number(settings.turkeyTrotLevel4Count ?? existing.turkeyTrotLevel4Count) <= 20 ? Number(settings.turkeyTrotLevel4Count ?? existing.turkeyTrotLevel4Count) : 20,

    pumpkinStudioVoiceInstructions: parseTaskEnabled(settings.pumpkinStudioVoiceInstructions ?? existing.pumpkinStudioVoiceInstructions, true),
    turkeyStudioVoiceInstructions: parseTaskEnabled(settings.turkeyStudioVoiceInstructions ?? existing.turkeyStudioVoiceInstructions, false),
    houseStudioVoiceInstructions: parseTaskEnabled(settings.houseStudioVoiceInstructions ?? existing.houseStudioVoiceInstructions, false),
    clickSpeedVoiceInstructions: parseTaskEnabled(settings.clickSpeedVoiceInstructions ?? existing.clickSpeedVoiceInstructions, false),
    balanceBallAllowKeyboard: parseTaskEnabled(settings.balanceBallAllowKeyboard ?? existing.balanceBallAllowKeyboard, false),
    balanceBallVoiceInstructions: parseTaskEnabled(settings.balanceBallVoiceInstructions ?? existing.balanceBallVoiceInstructions, false),
    christmasFuriousClickToFly: parseTaskEnabled(settings.christmasFuriousClickToFly ?? existing.christmasFuriousClickToFly, false),
    christmasFuriousAllowKeyboard: parseTaskEnabled(settings.christmasFuriousAllowKeyboard ?? existing.christmasFuriousAllowKeyboard, false),
    christmasFuriousVoiceInstructions: parseTaskEnabled(settings.christmasFuriousVoiceInstructions ?? existing.christmasFuriousVoiceInstructions, false),
    santaGravityAllowKeyboard: parseTaskEnabled(settings.santaGravityAllowKeyboard ?? existing.santaGravityAllowKeyboard, false),
    santaGravityVoiceInstructions: parseTaskEnabled(settings.santaGravityVoiceInstructions ?? existing.santaGravityVoiceInstructions, false),
    colorNumberFreeColoring: parseTaskEnabled(settings.colorNumberFreeColoring ?? existing.colorNumberFreeColoring, false),
    colorNumberVoiceInstructions: parseTaskEnabled(settings.colorNumberVoiceInstructions ?? existing.colorNumberVoiceInstructions, false),
    tracingStudioVoiceInstructions: parseTaskEnabled(settings.tracingStudioVoiceInstructions ?? existing.tracingStudioVoiceInstructions, false),
    tracingStudioRestartOffLine: parseTaskEnabled(settings.tracingStudioRestartOffLine ?? existing.tracingStudioRestartOffLine, false),
    basketFallAllowKeyboard: parseTaskEnabled(settings.basketFallAllowKeyboard ?? existing.basketFallAllowKeyboard, false),
    basketFallRequireClickAndDrag: parseTaskEnabled(settings.basketFallRequireClickAndDrag ?? existing.basketFallRequireClickAndDrag, false),
    basketFallVoiceInstructions: parseTaskEnabled(settings.basketFallVoiceInstructions ?? existing.basketFallVoiceInstructions, false),
    onTheHillAllowKeyboard: parseTaskEnabled(settings.onTheHillAllowKeyboard ?? existing.onTheHillAllowKeyboard, false),
    onTheHillVoiceInstructions: parseTaskEnabled(settings.onTheHillVoiceInstructions ?? existing.onTheHillVoiceInstructions, false),
    wormDigVoiceInstructions: parseTaskEnabled(settings.wormDigVoiceInstructions ?? existing.wormDigVoiceInstructions, false),
    penguinDropVoiceInstructions: parseTaskEnabled(settings.penguinDropVoiceInstructions ?? existing.penguinDropVoiceInstructions, false),
    cookieStudioVoiceInstructions: parseTaskEnabled(settings.cookieStudioVoiceInstructions ?? existing.cookieStudioVoiceInstructions, false),
    melonHeistVoiceInstructions: parseTaskEnabled(settings.melonHeistVoiceInstructions ?? existing.melonHeistVoiceInstructions, false),
    pumpkinStudioRequireClickAndDrag: parseTaskEnabled(settings.pumpkinStudioRequireClickAndDrag ?? existing.pumpkinStudioRequireClickAndDrag, false),
    turkeyStudioRequireClickAndDrag: parseTaskEnabled(settings.turkeyStudioRequireClickAndDrag ?? existing.turkeyStudioRequireClickAndDrag, false),
    houseStudioRequireClickAndDrag: parseTaskEnabled(settings.houseStudioRequireClickAndDrag ?? existing.houseStudioRequireClickAndDrag, false),
    tracingStudioRequireClickAndDrag: parseTaskEnabled(settings.tracingStudioRequireClickAndDrag ?? existing.tracingStudioRequireClickAndDrag, false),
    wormDigLongerWiggles: parseTaskEnabled(settings.wormDigLongerWiggles ?? existing.wormDigLongerWiggles, false),
    penguinDropHoldToFire: parseTaskEnabled(settings.penguinDropHoldToFire ?? existing.penguinDropHoldToFire, false),
    cookieStudioRequireClickAndDrag: parseTaskEnabled(settings.cookieStudioRequireClickAndDrag ?? existing.cookieStudioRequireClickAndDrag, false),
    turkeyTrotMazeRequireClickAndDrag: parseTaskEnabled(settings.turkeyTrotMazeRequireClickAndDrag ?? existing.turkeyTrotMazeRequireClickAndDrag, false),
    turkeyTrotMazeDifficulty: ["easy","normal","hard","expert"].includes(settings.turkeyTrotMazeDifficulty ?? existing.turkeyTrotMazeDifficulty) ? (settings.turkeyTrotMazeDifficulty ?? existing.turkeyTrotMazeDifficulty) : "easy",
    pumpkinStudioMenuScrolling: parseTaskEnabled(settings.pumpkinStudioMenuScrolling ?? existing.pumpkinStudioMenuScrolling, false),
    turkeyStudioMenuScrolling: parseTaskEnabled(settings.turkeyStudioMenuScrolling ?? existing.turkeyStudioMenuScrolling, false),
    houseStudioMenuScrolling: parseTaskEnabled(settings.houseStudioMenuScrolling ?? existing.houseStudioMenuScrolling, false),
    cookieStudioMenuScrolling: parseTaskEnabled(settings.cookieStudioMenuScrolling ?? existing.cookieStudioMenuScrolling, false),
    threeLittlePigsGameActive: parseTaskEnabled(settings.threeLittlePigsGameActive ?? existing.threeLittlePigsGameActive, true),
    threeLittlePigsVoiceInstructions: parseTaskEnabled(settings.threeLittlePigsVoiceInstructions ?? existing.threeLittlePigsVoiceInstructions, true),
    threeLittlePigsRequireClickAndDrag: parseTaskEnabled(settings.threeLittlePigsRequireClickAndDrag ?? existing.threeLittlePigsRequireClickAndDrag, false),
    sheepRoundupGameActive: parseTaskEnabled(settings.sheepRoundupGameActive ?? existing.sheepRoundupGameActive, true),

    sheepRoundupVoiceInstructions: parseTaskEnabled(settings.sheepRoundupVoiceInstructions ?? existing.sheepRoundupVoiceInstructions, true),

    sheepRoundupDifficulty: (settings.sheepRoundupDifficulty ?? existing.sheepRoundupDifficulty) === "normal" ? "normal" : "gentle",

    trackpadGuideEnabled: parseTaskEnabled(

      settings.trackpadGuideEnabled ??
        existing.trackpadGuideEnabled,
      DEFAULT_SETTINGS.trackpadGuideEnabled
    ),
    soundEnabled: parseTaskEnabled(settings.soundEnabled ?? existing.soundEnabled, true),
    trainingPaused: parseTrainingPaused(settings.trainingPaused ?? existing.trainingPaused),
    jackFlameRainEnabled: parseTaskEnabled(
      settings.jackFlameRainEnabled ?? existing.jackFlameRainEnabled,
      DEFAULT_SETTINGS.jackFlameRainEnabled
    ),
    jackFlameRainSizePx: parseJackFlameRainSize(settings.jackFlameRainSizePx ?? existing.jackFlameRainSizePx),
    jackFlameRainHitRadiusPx: parseJackFlameRainHitRadius(
      settings.jackFlameRainHitRadiusPx ?? existing.jackFlameRainHitRadiusPx
    ),
    jackFlameRainBurstMin,
    jackFlameRainBurstMax: parseJackFlameRainBurstMax(
      settings.jackFlameRainBurstMax ?? existing.jackFlameRainBurstMax,
      jackFlameRainBurstMin
    ),
    jackFlameRainIntervalMinMs,
    jackFlameRainIntervalMaxMs: parseJackFlameRainIntervalMax(
      settings.jackFlameRainIntervalMaxMs ?? existing.jackFlameRainIntervalMaxMs,
      jackFlameRainIntervalMinMs
    ),
    jackFlameRainSpeedMin,
    jackFlameRainSpeedMax: parseJackFlameRainSpeedMax(
      settings.jackFlameRainSpeedMax ?? existing.jackFlameRainSpeedMax,
      jackFlameRainSpeedMin
    ),
    jackFlameRain4: parseFlameRainLevel(settings.jackFlameRain4, existing.jackFlameRain4),
    jackFlameRain5: parseFlameRainLevel(settings.jackFlameRain5, existing.jackFlameRain5),
    jackFlameRain6: parseFlameRainLevel(settings.jackFlameRain6, existing.jackFlameRain6),
    jackFlameRain7: parseFlameRainLevel(
      settings.jackFlameRain7,
      existing.jackFlameRain7
    ),
    jackBonusSurvivalSeconds: Math.min(
      120,
      Math.max(
        5,
        Number.parseInt(
          settings.jackBonusSurvivalSeconds ??
            existing.jackBonusSurvivalSeconds ??
            20,
          10
        ) || 20
      )
    ),
    mazeGhostLevelsEnabled: parseGhostLevelsEnabled(settings.mazeGhostLevelsEnabled ?? existing.mazeGhostLevelsEnabled, true),
    mazeGhostLevelsPerLevelCounts: parseGhostLevelCounts(
      settings.mazeGhostLevelsPerLevelCounts ?? existing.mazeGhostLevelsPerLevelCounts,
      1
    ),
    carGameLevelsEnabled: parseCarGameLevelsEnabled(
      settings.carGameLevelsEnabled ?? existing.carGameLevelsEnabled,
      true
    ),
    carGameLevelObstacleSpeeds: parseCarLevelNumberArray(
      settings.carGameLevelObstacleSpeeds ?? existing.carGameLevelObstacleSpeeds,
      parseCarLevelSpeed,
      DEFAULT_SETTINGS.carGameLevelObstacleSpeeds
    ),
    carGameLevelMaxCars: parseCarLevelNumberArray(
      settings.carGameLevelMaxCars ?? existing.carGameLevelMaxCars,
      parseCarLevelMaxCars,
      DEFAULT_SETTINGS.carGameLevelMaxCars
    ),
    carGameLevelSurvivalSeconds: parseCarLevelNumberArray(
      settings.carGameLevelSurvivalSeconds ?? existing.carGameLevelSurvivalSeconds,
      parseCarLevelSurvivalSeconds,
      DEFAULT_SETTINGS.carGameLevelSurvivalSeconds
    ),
    carGameLevelGasPumpSpawnSeconds: parseCarLevelNumberArray(
      settings.carGameLevelGasPumpSpawnSeconds ?? existing.carGameLevelGasPumpSpawnSeconds,
      parseCarGameGasPumpSpawnSeconds,
      DEFAULT_SETTINGS.carGameLevelGasPumpSpawnSeconds
    ),
    carGameLevelFuelDrainPerSecond: parseCarLevelNumberArray(
      settings.carGameLevelFuelDrainPerSecond ?? existing.carGameLevelFuelDrainPerSecond,
      parseCarGameFuelDrainPerSecond,
      DEFAULT_SETTINGS.carGameLevelFuelDrainPerSecond
    ),
    movingSoundSettings:
      settings.movingSoundSettings &&
      typeof settings.movingSoundSettings === "object"
        ? settings.movingSoundSettings
        : (
            existing.movingSoundSettings &&
            typeof existing.movingSoundSettings === "object"
              ? existing.movingSoundSettings
              : {}
          ),
  };
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(normalized, null, 2));
  return normalized;
}

async function loadSettingsFromSupabase() {
  if (!supabase) {
    throw new Error(
      "Supabase is not configured"
    );
  }

  const {
    data,
    error,
  } = await supabase
    .from("app_settings")
    .select("settings")
    .eq(
      "id",
      "hands-on-trackpad"
    )
    .single();

  if (error) {
    throw error;
  }

  if (
    !data ||
    !data.settings ||
    typeof data.settings !== "object"
  ) {
    return {};
  }

  return data.settings;
}

async function saveSettingsToSupabase(
  settings
) {
  if (!supabase) {
    throw new Error(
      "Supabase is not configured"
    );
  }

  const {
    error,
  } = await supabase
    .from("app_settings")
    .upsert(
      {
        id: "hands-on-trackpad",
        settings,
        updated_at:
          new Date().toISOString(),
      },
      {
        onConflict: "id",
      }
    );

  if (error) {
    throw error;
  }

  return settings;
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        reject(new Error("Request too large"));
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function serveFile(reqPath, res) {
  const safePath = reqPath === "/" ? "/index.html" : reqPath;
  const decodedPath = decodeURIComponent(safePath);
  const normalizedPath = path.normalize(decodedPath).replace(/^\.+/, "");
  const filePath = path.join(ROOT_DIR, normalizedPath);

  if (path.dirname(filePath) === DATA_DIR && path.basename(filePath).startsWith("frog-path-results")) {
    res.writeHead(403); res.end("Forbidden"); return;
  }
  if (path.dirname(filePath) === DATA_DIR && (path.basename(filePath).startsWith("hoop-hopper-scores") || path.basename(filePath).startsWith("game-scores-"))) {
    res.writeHead(403); res.end("Forbidden"); return;
  }
  if (!filePath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.stat(filePath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    if (ext === ".html") {
      // A shared policy covers every activity, including nested game pages and
      // controls created later by result dialogs. Stored HTML stays untouched.
      fs.readFile(filePath, "utf8", (readErr, html) => {
        if (readErr) { res.writeHead(500); res.end("Could not load page"); return; }
        html=html.replace(/(<script\b[^>]*\bsrc=["'])([^"']*freeze-screen\.js)(?:\?[^"']*)?(["'][^>]*>)/gi,'$1$2?v=letter-tiles-exempt1$3');
        const missingFreeze=/<script\b[^>]*\bsrc=["'][^"']*freeze-screen\.js(?:\?[^"']*)?["']/i.test(html)?'':'<link rel="stylesheet" href="/freeze-screen.css?v=student-screens1"><script src="/freeze-screen.js?v=letter-tiles-exempt1" defer></script>';
        const screenLink='<script src="/student-screen-controls.js?v=1" defer></script>'+missingFreeze;
        const script = '<script src="/student-home-setting.js?v=background-read1" defer></script><script src="/score-reset-control.js?v=teacher-reports1" defer></script><script src="/classroom-scores.js?v=click-speed1" defer></script><script src="/student-profile.js?v=student-screens1" defer></script>'+screenLink;
        const page = /<\/head\s*>/i.test(html)
          ? html.replace(/<\/head\s*>/i, script + "</head>")
          : html + script;
        res.writeHead(200, { "Content-Type": contentType, "Cache-Control": "no-store", "Content-Length": Buffer.byteLength(page) });
        res.end(page);
      });
      return;
    }
    res.writeHead(200, { "Content-Type": contentType });
    fs.createReadStream(filePath).pipe(res);
  });
}

ensureSettingsFile();
const globalClassSession = createGlobalClassSession({supabase,dataDir:DATA_DIR});
const classroomScoreStores = new Map();
const balloonStores = new Map();
const frogStores = new Map();
function frogStore(sessionId){
 if(!frogStores.has(sessionId))frogStores.set(sessionId,createFrogPathScoreStore({supabase,dataDir:DATA_DIR,classSession:sessionId}));
 return frogStores.get(sessionId);
}
function sharedStore(gameKey,sessionId){
 const key=sessionId+'|'+gameKey;
 if(!classroomScoreStores.has(key))classroomScoreStores.set(key,createHoopScoreStore({supabase,dataDir:DATA_DIR,gameKey,classSession:sessionId}));
 return classroomScoreStores.get(key);
}
function balloonStore(sessionId){
 if(!balloonStores.has(sessionId))balloonStores.set(sessionId,createBalloonMazeScoreStore({supabase,dataDir:DATA_DIR,classSession:sessionId}));
 return balloonStores.get(sessionId);
}
const scoredGames = new Set(['click-speed','balance-ball','christmas-furious','santa-gravity','parking-path','basket-fall','on-the-hill','worm-dig-treasure','worm-dig','penguin-drop','melon-heist','in-orbit','color-pump','hoop-hopper','car-game','deer-run','bug-meadow','haunted-street','monster-lunch','firefly-forest','sense-rescue','follow-bird-clicking','follow-bird-moving','light-tap','street-car','dragon-dodge','firefighter-rescue','martian-madness','golden-dot',...Array.from({length:4},(_,i)=>'zig-zag-trail-'+i),...Array.from({length:30},(_,i)=>'golden-dot-'+(i+1))]);
const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (requestUrl.pathname === "/api/classroom-leaderboard-session") {
    if(req.method === "POST"){
      if(!(await requireTeacher(req,res)))return;
      try{const doc=await globalClassSession.start();sendJson(res,200,{sessionId:doc.sessionId,started:true});}
      catch(error){sendJson(res,503,{error:"Unable to start class."});}
      return;
    }
    if(req.method !== "GET"){sendJson(res,405,{error:"Method not allowed"});return;}
    try{const doc=await globalClassSession.read();sendJson(res,200,{sessionId:doc.sessionId,gameSessions:doc.gameSessions||{}});}
    catch(error){sendJson(res,503,{error:"Class session unavailable."});}
    return;
  }

  if (requestUrl.pathname === "/api/frog-path-scores") {
      /* Teacher expanded scores: ordinary requests stay Top 3. */
      const teacherView = req.method === 'GET' ? requestUrl.searchParams.get('teacherView') : null;
      if (teacherView && !['top10','all'].includes(teacherView)) { sendJson(res,400,{error:'Unknown score view.'});return; }
      if (teacherView && !(await requireTeacher(req,res))) return;
      const reportLimit = teacherView === 'all' ? Infinity : teacherView === 'top10' ? 10 : 3;

    let classSession;try{classSession=(await globalClassSession.read()).sessionId;}catch{sendJson(res,503,{error:"Class session unavailable."});return;}
    const frogPathScoreStore=frogStore(classSession);
    if (req.method === "DELETE") {
      if(!(await requireTeacher(req,res)))return;
      try {const doc=await frogPathScoreStore.reset();sendJson(res,200,{reset:true,sessionId:doc.sessionId});}
      catch(error){sendJson(res,503,{error:"Score reset unavailable."});}
      return;
    }
    if (req.method !== "GET" && req.method !== "POST") { res.writeHead(405, {Allow:"GET, POST, DELETE"}); res.end("Method not allowed"); return; }
    try {
      const body=req.method === "POST"?JSON.parse((await readRequestBody(req)) || "{}"):null;
      if(body&&body.classSession!==classSession){sendJson(res,409,{error:"Class session changed."});return;}
      const accessOptions = supabase ? await loadSettingsFromSupabase() : loadSettings();
      if (body && accessOptions.frogsFindThePathGameActive === false) {sendJson(res,403,{error:"This game is disabled."});return;}
      const doc = body ? await frogPathScoreStore.submit(body) : await frogPathScoreStore.read();
      const options = supabase ? await loadSettingsFromSupabase() : loadSettings();
      const show = options.hoopHopperShowTopScores === true;
      const showNames = show && options.hoopHopperShowScoreNames === true;
      const scores = show ? frogPathScoreStore.leaderboard(doc,reportLimit).map(v=>showNames?v:{levels:v.levels,attempts:v.attempts,totalMs:v.totalMs}) : [];
      sendJson(res,200,{teacherView,show,showNames,scores,sessionId:doc.sessionId,classSession});
    } catch(error) { sendJson(res,error.status===409?409:error.status===400||error instanceof SyntaxError?400:503,{error:error.status===400?"Invalid result.":"Scores temporarily unavailable."}); }
    return;
  }

  if (requestUrl.pathname === "/api/balloon-maze-scores") {
      /* Teacher expanded scores: ordinary requests stay Top 3. */
      const teacherView = req.method === 'GET' ? requestUrl.searchParams.get('teacherView') : null;
      if (teacherView && !['top10','all'].includes(teacherView)) { sendJson(res,400,{error:'Unknown score view.'});return; }
      if (teacherView && !(await requireTeacher(req,res))) return;
      const reportLimit = teacherView === 'all' ? Infinity : teacherView === 'top10' ? 10 : 3;

    let classSession;try{classSession=(await globalClassSession.read()).sessionId;}catch{sendJson(res,503,{error:"Class session unavailable."});return;}
    const balloonMazeScoreStore=balloonStore(classSession);
    if (req.method === "DELETE") {
      if(!(await requireTeacher(req,res)))return;
      try {const doc=await balloonMazeScoreStore.reset();sendJson(res,200,{reset:true,sessionId:doc.sessionId});}
      catch(error){sendJson(res,503,{error:"Score reset unavailable."});}
      return;
    }
    if (req.method !== "GET" && req.method !== "POST") { res.writeHead(405, {Allow:"GET, POST, DELETE"}); res.end("Method not allowed"); return; }
    try {
      const body=req.method === "POST"?JSON.parse((await readRequestBody(req)) || "{}"):null;
      if(body&&body.classSession!==classSession){sendJson(res,409,{error:"Class session changed."});return;}
      const doc = body ? await balloonMazeScoreStore.submit(body) : await balloonMazeScoreStore.read();
      const options = supabase ? await loadSettingsFromSupabase() : loadSettings();
      const show = options.hoopHopperShowTopScores === true;
      const showNames = show && options.hoopHopperShowScoreNames === true;
      const scores = show ? balloonMazeScoreStore.leaderboard(doc,reportLimit).map(v=>showNames?v:{levels:v.levels,attempts:v.attempts,totalMs:v.totalMs}) : [];
      sendJson(res,200,{teacherView,show,showNames,scores,sessionId:doc.sessionId,classSession});
    } catch(error) { sendJson(res,error.status===409?409:error.status===400||error instanceof SyntaxError?400:503,{error:error.status===400?"Invalid result.":"Scores temporarily unavailable."}); }
    return;
  }

  if ((requestUrl.pathname === "/api/hoop-hopper-scores" || requestUrl.pathname === "/api/game-scores")) {
    if (!['GET','POST','DELETE'].includes(req.method)) {
      res.writeHead(405, {Allow:'GET, POST, DELETE'}); res.end(); return;
    }
    try {
      const gameKey=requestUrl.pathname==='/api/hoop-hopper-scores'?'hoop-hopper':requestUrl.searchParams.get('game');
      if(!scoredGames.has(gameKey)){sendJson(res,400,{error:'Unknown scoring game.'});return;}
      if (req.method === 'DELETE') {
        if (!(await requireTeacher(req,res))) return;
        await globalClassSession.resetGame(gameKey);
        sendJson(res,200,{reset:true});
        return;
      }
      /* Teacher expanded scores: ordinary requests stay Top 3. */
      const teacherView = req.method === 'GET' ? requestUrl.searchParams.get('teacherView') : null;
      if (teacherView && !['top10','all'].includes(teacherView)) { sendJson(res,400,{error:'Unknown score view.'});return; }
      if (teacherView && !(await requireTeacher(req,res))) return;
      const reportLimit = teacherView === 'all' ? Infinity : teacherView === 'top10' ? 10 : 3;
      const session = await globalClassSession.read();
      const classSession = session.gameSessions?.[gameKey] || session.sessionId;
      const store=sharedStore(gameKey,classSession);
      let document;
      if (req.method === "POST") {
        const body = JSON.parse((await readRequestBody(req)) || "{}");
        if(body.classSession!==classSession){sendJson(res,409,{error:"Class session changed."});return;}
        /* In Orbit score availability */
        if (gameKey === 'in-orbit') {
          const accessSettings = supabase ? await loadSettingsFromSupabase() : loadSettings();
          if (!parseTaskEnabled(accessSettings.inOrbitGameActive, true)) { sendJson(res, 403, {error:'This game is disabled.'}); return; }
        }
        /* Melon Heist score availability */
        if (gameKey === 'melon-heist') {
          const accessSettings = supabase ? await loadSettingsFromSupabase() : loadSettings();
          if (!parseTaskEnabled(accessSettings.melonHeistGameActive, true)) { sendJson(res,403,{error:'This game is disabled.'}); return; }
          const solved = Math.floor(body.score / 25000), moves = 24999 - body.score % 25000;
          if (!Number.isInteger(body.score) || solved < 1 || solved > 20 || moves < solved || moves > solved * 999) { sendJson(res,400,{error:'Invalid Melon Heist score.'}); return; }
        }
        /* Penguin Drop score availability */
        if (gameKey === 'penguin-drop') {
          const accessSettings = supabase ? await loadSettingsFromSupabase() : loadSettings();
          if (!parseTaskEnabled(accessSettings.penguinDropGameActive, true)) { sendJson(res,403,{error:'This game is disabled.'}); return; }
          if (!Number.isInteger(body.score) || body.score < 1 || body.score > 86400) { sendJson(res,400,{error:'Invalid Penguin Drop time.'}); return; }
        }
        /* Worm Dig score availability */
        if (gameKey === 'worm-dig' || gameKey === 'worm-dig-treasure') {
          const accessSettings = supabase ? await loadSettingsFromSupabase() : loadSettings();
          if (!parseTaskEnabled(accessSettings.wormDigGameActive, true)) { sendJson(res,403,{error:'This game is disabled.'}); return; }
          if (!Number.isInteger(body.score) || body.score<1 || body.score>100000) { sendJson(res,400,{error:'Invalid Worm Dig score.'}); return; }
        }
        /* On the Hill score availability */
        if (gameKey === 'on-the-hill') {
          const accessSettings = supabase ? await loadSettingsFromSupabase() : loadSettings();
          if (!parseTaskEnabled(accessSettings.onTheHillGameActive, true)) { sendJson(res,403,{error:'This game is disabled.'}); return; }
          if (!Number.isSafeInteger(body.score) || body.score<1 || body.score>1000000) { sendJson(res,400,{error:'Invalid On the Hill score.'}); return; }
        }
        /* Parking Path score availability */
        if (gameKey === 'parking-path') {
          const accessSettings = supabase ? await loadSettingsFromSupabase() : loadSettings();
          if (!parseTaskEnabled(accessSettings.parkingPathGameActive, true)) { sendJson(res,403,{error:'This game is disabled.'}); return; }
          if (!Number.isSafeInteger(body.score) || body.score < 1 || body.score > 30) { sendJson(res,400,{error:'Invalid Parking Path score.'}); return; }
        }
        /* Basket Fall score availability */
        if (gameKey === 'basket-fall') {
          const accessSettings = supabase ? await loadSettingsFromSupabase() : loadSettings();
          if (!parseTaskEnabled(accessSettings.basketFallGameActive, true)) { sendJson(res,403,{error:'This game is disabled.'}); return; }
          if (!Number.isSafeInteger(body.score) || body.score<1 || body.score>20) { sendJson(res,400,{error:'Invalid Basket Fall score.'}); return; }
        }
        /* Santa Gravity score availability */
        if (gameKey === 'santa-gravity') {
          const accessSettings = supabase ? await loadSettingsFromSupabase() : loadSettings();
          if (!parseTaskEnabled(accessSettings.santaGravityGameActive, true)) { sendJson(res,403,{error:'This game is disabled.'}); return; }
          if (!Number.isSafeInteger(body.score) || body.score<1 || body.score>1000000) { sendJson(res,400,{error:'Invalid Santa Gravity score.'}); return; }
        }
        /* Christmas Furious score availability */
        if (gameKey === 'christmas-furious') {
          const accessSettings = supabase ? await loadSettingsFromSupabase() : loadSettings();
          if (!parseTaskEnabled(accessSettings.christmasFuriousGameActive, true)) { sendJson(res,403,{error:'This game is disabled.'}); return; }
          if (!Number.isSafeInteger(body.score) || body.score<1 || body.score>6000) { sendJson(res,400,{error:'Invalid Christmas Furious score.'}); return; }
        }
        /* Balance Ball score availability */
        if (gameKey === 'balance-ball') {
          const accessSettings = supabase ? await loadSettingsFromSupabase() : loadSettings();
          if (!parseTaskEnabled(accessSettings.balanceBallGameActive, true)) { sendJson(res,403,{error:'This game is disabled.'}); return; }
          if (!Number.isSafeInteger(body.score) || body.score<1 || body.score>1000000) { sendJson(res,400,{error:'Invalid Balance Ball score.'}); return; }
        }
        /* Click Speed score availability */
        if (gameKey === 'click-speed') {
          const accessSettings = supabase ? await loadSettingsFromSupabase() : loadSettings();
          if (!parseTaskEnabled(accessSettings.clickSpeedGameActive, true)) { sendJson(res,403,{error:'This game is disabled.'}); return; }
          if (!Number.isSafeInteger(body.score) || body.score<1 || body.score>1000000) { sendJson(res,400,{error:'Invalid Click Speed score.'}); return; }
        }
        document = await store.submit({ runId: body.runId, score: body.score, name: cleanScoreName(body.name), studentId: body.studentId });
      } else document = await store.read();
      const options = supabase ? await loadSettingsFromSupabase() : loadSettings();
      const show = options.hoopHopperShowTopScores === true, names = show && options.hoopHopperShowScoreNames === true;
      sendJson(res, 200, { classSession, scopedBoard: Boolean(session.gameSessions?.[gameKey]), show, showNames: names, teacherView, scores: (names?document.students.filter(entry=>entry.name):document.students).slice(0,reportLimit).map(entry => names ? { score: entry.score, name: entry.name } : { score: entry.score }) });
    } catch (error) { sendJson(res, error.status === 400 || error instanceof SyntaxError ? 400 : 503, { error: error.status === 400 ? "Invalid score." : "Scores are temporarily unavailable." }); }
    return;
  }

  if (requestUrl.pathname === "/api/teacher-session") {
    if (req.method === "POST") {
      if (!FREEZE_TEACHER_PASSWORD) { sendJson(res, 503, { error: "Teacher login is not configured on this server." }); return; }
      try {
        const body = JSON.parse((await readRequestBody(req)) || "{}");
        const a = Buffer.from(String(body.password || ""));
        const b = Buffer.from(FREEZE_TEACHER_PASSWORD);
        if (a.length !== b.length || !crypto.timingSafeEqual(a,b)) {
          sendJson(res, 401, { error: "Incorrect password." }); return;
        }
        if (!teacherSessionStore) {
          sendJson(res, 503, { error: "Teacher session storage unavailable." });
          return;
        }
        let session;
        try {
          session = await teacherSessionStore.create();
        } catch {
          sendJson(res, 503, { error: "Could not save teacher login. Try again." });
          return;
        }
        const token = session.token;
        // Persistent login is stored in Supabase.
        const secure = req.headers['x-forwarded-proto'] === 'https' || req.socket.encrypted;
        res.setHeader("Set-Cookie", `${TEACHER_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; ${secure ? 'Secure; ' : ''}Max-Age=28800`);
        sendJson(res, 200, { authenticated: true });
      } catch { sendJson(res, 400, { error: "Invalid login request." }); }
      return;
    }
    let token;
    try {
      token = await validTeacher(req);
    } catch {
      sendJson(res, 503, { error: "Teacher authentication temporarily unavailable." });
      return;
    }
    if (req.method === "GET") {
      sendJson(res, token ? 200 : 401, { authenticated: Boolean(token) });
      return;
    }
    if (req.method === "PUT") {
      if (!token) {
        sendJson(res, 401, { error: "Teacher session expired. Log in again." });
        return;
      }
      renewFreezeLease(token, req);
      sendJson(res, 200, { authenticated: true });
      return;
    }
    if (req.method === "DELETE") {
      if (token) {
        try {
          await teacherSessionStore.revoke(token);
        } catch {
          sendJson(res, 503, { error: "Could not complete logout. Try again." });
          return;
        }
        teacherSessions.delete(token);
        studentScreenStore.releaseOwner(token);
        if (freezeOwner === token) {
          freezeOwner = null;
          setLiveFreeze(false);
        }
      }
      clearTeacherCookie(res);
      sendJson(res, 200, { authenticated: false });
      return;
    }
    sendJson(res, 405, { error: "Method not allowed" }); return;
  }

  if (requestUrl.pathname === "/api/freeze-timer") {
    checkTeacherLease();
    if (!(await requireTeacher(req, res))) return;
    const freezeTeacher = await validTeacher(req);
    // Teacher authorization verified above.
    if (req.method !== "PUT") {
      sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    try {
      const command = JSON.parse((await readRequestBody(req)) || "{}");
      if (command && command.action === "cancel") {
        freezeOwner = null;
        setLiveFreeze(false);
        sendJson(res, 200, freezeSnapshot());
      } else if (!command || !Number.isInteger(command.durationSeconds) || command.durationSeconds < 1 || command.durationSeconds > 86400) {
        sendJson(res, 400, { error: "Choose a timer duration between one second and 24 hours." });
      } else if (!liveClassroomState.freezeScreenFeatureEnabled) {
        sendJson(res, 409, { error: "Enable Freeze Screen in Teacher Settings first." });
      } else {
        freezeOwner = freezeTeacher; renewFreezeLease(freezeOwner, req);
        startFreezeDeadline(command.durationSeconds);
        sendJson(res, 200, freezeSnapshot());
      }
    } catch {
      sendJson(res, 400, { error: "Could not read the Freeze timer command." });
    }
    return;
  }

  // Teacher-only names and individual controls. Public state contains only the requesting device's lock.
  if (requestUrl.pathname === "/api/student-screens") {
    checkTeacherLease();
    if (!(await requireTeacher(req, res))) return;
    if (req.method !== 'GET' && req.method !== 'PUT') { sendJson(res,405,{error:'Method not allowed'}); return; }
    try {
      const owner=await validTeacher(req);renewFreezeLease(owner,req);
      if(req.method==='PUT'){
        const command=JSON.parse((await readRequestBody(req))||'{}');
        if(command.action==='releaseAll')studentScreenStore.releaseAll();
        else studentScreenStore.set(command.deviceId,command.locked,owner);
      }
      sendJson(res,200,studentScreenStore.snapshot());
    } catch(error){sendJson(res,error.status||400,{error:error.status?error.message:'Could not read the screen command.'});}
    return;
  }

  if (requestUrl.pathname === "/api/classroom-state") {
    if(req.method!=='GET'&&req.method!=='POST'){sendJson(res,405,{error:'Method not allowed'});return;}
    let deviceId=requestUrl.searchParams.get('deviceId');
    if(req.method==='POST'){
      try {const presence=JSON.parse((await readRequestBody(req))||'{}');if (presence && presence.antiSpamWarning) { const st = studentScreenStore.recordWarning(presence); sendJson(res, 200, { ...freezeSnapshot(), ...st }); return; }
      studentScreenStore.present(presence);deviceId=presence.deviceId;}
      catch(error){sendJson(res,error.status||400,{error:error.status?error.message:'Could not read student presence.'});return;}
    }
    let roster={};
    if(requestUrl.searchParams.get('studentScreens')==='1'){
      if(!(await requireTeacher(req,res)))return;
      try {const owner=await validTeacher(req);renewFreezeLease(owner,req);roster=studentScreenStore.snapshot();}
      catch {sendJson(res,503,{error:'Teacher session temporarily unavailable.'});return;}
    }
    sendJson(res,200,{...freezeSnapshot(),...studentScreenStore.state(deviceId),...roster});
    return;
  }

  if (requestUrl.pathname === "/api/settings") {
    if (req.method === "GET") {
      try {
        /*
         * Use Supabase as permanent storage when
         * it is configured, such as on Render.
         * Keep the local settings file as the
         * fallback/default settings source.
         */
        const localSettings =
          loadSettings();

        const remoteSettings =
          supabase
            ? await loadSettingsFromSupabase()
            : null;

        const normalized =
          remoteSettings
            ? {
                ...localSettings,
                ...remoteSettings,
                deerRunLevels: remoteSettings.deerRunLevels ?? remoteSettings.movingSoundSettings?.deerRunLevels ?? localSettings.deerRunLevels,
              }
            : localSettings;

        normalized.fireflyForestLevels = normalizeSharedFireflyForestLevels(remoteSettings?.fireflyForestLevels ?? remoteSettings?.movingSoundSettings?.fireflyForestLevels ?? localSettings.fireflyForestLevels);

        applyFreezeFeature(normalized.freezeScreenFeatureEnabled);

        /*
         * Never restore yesterday's
         * armed Freeze Screen state.
         */
        normalized.freezeScreenArmed =
          liveClassroomState
            .freezeScreenArmed;

        sendJson(
          res,
          200,
          { ...normalized, ...freezeSnapshot() }
        );
      } catch (error) {
        console.error(
          "Supabase settings load failed:",
          error
        );

        /*
         * Safe fallback while we are
         * transitioning to persistent
         * storage.
         */
        if (requestUrl.searchParams.get("confirmed") === "1") {
          sendJson(res, 503, {error:"Classroom settings temporarily unavailable."});
          return;
        }
        const fallbackSettings =
          loadSettings();

        applyFreezeFeature(fallbackSettings.freezeScreenFeatureEnabled);

        fallbackSettings.freezeScreenArmed =
          liveClassroomState
            .freezeScreenArmed;

        sendJson(
          res,
          200,
          { ...fallbackSettings, ...freezeSnapshot() }
        );
      }

      return;
    }

    if (req.method === "PUT") {
      // Every teacher settings write requires verified authentication.
      // Public GET requests remain available to student games.
      if (!(await requireTeacher(req, res))) return;
      try {
        const body =
          await readRequestBody(req);

        const parsed =
          body
            ? JSON.parse(body)
            : {};

        const parsedKeys =
          Object.keys(parsed);

        if ((Object.prototype.hasOwnProperty.call(parsed, "studentHomeButtonEnabled") || Object.prototype.hasOwnProperty.call(parsed, "hoopHopperShowTopScores") || Object.prototype.hasOwnProperty.call(parsed, "hoopHopperShowScoreNames") || Object.prototype.hasOwnProperty.call(parsed, "balloonMazeShowTopScores") || Object.prototype.hasOwnProperty.call(parsed, "balloonMazeShowScoreNames") || Object.prototype.hasOwnProperty.call(parsed, "studentNameEntryEnabled")) && !(await requireTeacher(req,res))) {
          // Authorization response already sent.
          return;
        }

        if (Object.prototype.hasOwnProperty.call(parsed, "freezeScreenArmed") && !(await requireTeacher(req,res))) {
          // Authorization response already sent.
          return;
        }


        const isFreezeOnlyRequest =
          parsedKeys.length === 1 &&
          parsedKeys[0] ===
            "freezeScreenArmed" &&
          typeof parsed.freezeScreenArmed ===
            "boolean";

        /*
         * Freeze is temporary live classroom
         * state. Update it immediately without
         * waiting for permanent Supabase storage.
         */
        if (isFreezeOnlyRequest) {
          freezeOwner = parsed.freezeScreenArmed ? await validTeacher(req) : null;
          if (freezeOwner) renewFreezeLease(freezeOwner, req);
          setLiveFreeze(parsed.freezeScreenArmed);

          const currentSettings =
            loadSettings();

          currentSettings.freezeScreenArmed =
            liveClassroomState
              .freezeScreenArmed;

          sendJson(
            res,
            200,
            { ...currentSettings, ...freezeSnapshot() }
          );

          return;
        }

        /*
         * Start with the latest persistent settings before
         * applying this request. Many admin controls send
         * only part of the settings object. Merging first
         * prevents unrelated settings from being replaced
         * by stale values from Render's local file.
         */
        const currentPersistentSettings =
          supabase
            ? await loadSettingsFromSupabase()
            : loadSettings();

        const normalized =
          saveSettings({
            ...currentPersistentSettings,
            ...parsed,
            fireflyForestLevels: parsed.fireflyForestLevels ?? parsed.movingSoundSettings?.fireflyForestLevels ?? currentPersistentSettings.fireflyForestLevels ?? currentPersistentSettings.movingSoundSettings?.fireflyForestLevels,
            deerRunLevels: parsed.deerRunLevels ?? currentPersistentSettings.deerRunLevels ??
              parsed.movingSoundSettings?.deerRunLevels ?? currentPersistentSettings.movingSoundSettings?.deerRunLevels,
          });

        applyFreezeFeature(normalized.freezeScreenFeatureEnabled);

        if (
          typeof parsed.freezeScreenArmed ===
          "boolean"
        ) {
          freezeOwner = parsed.freezeScreenArmed ? await validTeacher(req) : null;
          if (freezeOwner) renewFreezeLease(freezeOwner, req);
          setLiveFreeze(parsed.freezeScreenArmed);
        }

        /*
         * Keep live classroom state out
         * of permanent Supabase storage.
         */
        const persistentSettings = {
          ...normalized,
        };

        delete persistentSettings
          .freezeScreenArmed;

        if (supabase) {
          await saveSettingsToSupabase(
            persistentSettings
          );
        }

        normalized.freezeScreenArmed =
          liveClassroomState
            .freezeScreenArmed;

        sendJson(
          res,
          200,
          { ...normalized, ...freezeSnapshot() }
        );
      } catch (error) {
        console.error(
          "Supabase settings save failed:",
          error
        );

        sendJson(
          res,
          500,
          {
            error:
              "Could not save settings",
          }
        );
      }

      return;
    }

    res.writeHead(405, { Allow: "GET, PUT" });
    res.end("Method not allowed");
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end("Method not allowed");
    return;
  }

  serveFile(requestUrl.pathname, res);
});

server.listen(PORT, HOST, () => {
  // eslint-disable-next-line no-console
  console.log(`hands-on-trackpad running at http://${HOST}:${PORT}`);
});

