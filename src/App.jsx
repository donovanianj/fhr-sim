// -----------------------------------------------------------------------------
// FHR Sim
// Version: 1.1.0
// Author: Ian Donovan
// Position: MS2 MSTP, UT Southwestern
// Created: 2026-06-25
// Last updated: 2026-08-04
// File: fhr_simulator_1.1.0.jsx
//
// Description:
// Interactive fetal heart rate and cardiotocography training simulator for obstetrics.
// Supports dual-channel FHR and uterine activity tracing, hover readout, caliper
// measurements, baseline/variability computation, oxytocin simulation, and a
// three-step quiz for pattern, NICHD category, and management.
//
// Disclaimer: Educational simulation only, not for clinical use.
// -----------------------------------------------------------------------------

import React, { useState, useEffect, useRef, useCallback } from "react";

const FHR_MIN = 30;
const FHR_MAX = 240;
const TOCO_MIN = 0;
const TOCO_MAX = 100;
const WINDOW_SECONDS = 600;
const BASE_TICK_MS = 250;
const FHR_H = 216;
const TOCO_H = 118;

const FHR_COLOR = "#ff4d4f";
const TOCO_COLOR = "#3fbfd4";
const CALIPER_COLOR = "#e2c044";

const SCENARIOS = {
  reassuring: {
    label: "Category I (reassuring)", answer: "category1", nichd: "I",
    teaching:
      "Baseline 110 to 160, moderate variability, accelerations present, no late or variable decelerations. Continue routine monitoring.",
    management: "monitor",
    managementNote: "A reassuring tracing needs no intervention. Continue routine monitoring.",
    baseline: 140, variability: 8, contractionInterval: 180,
    decelType: "none", accels: true, tone: "#4ca77a",
    maternal: { hr: 84, sbp: 118, dbp: 74, spo2: 99, temp: 98.6 },
  },
  variable: {
    label: "Variable decelerations", answer: "variable", nichd: "II",
    teaching:
      "Abrupt onset and recovery, V or W shaped, variable in timing relative to the contraction. Suggests cord compression.",
    management: "reposition",
    managementNote: "Maternal repositioning relieves cord compression and is the first step for variable decelerations. Amnioinfusion may follow if they persist.",
    baseline: 142, variability: 7, contractionInterval: 150,
    decelType: "variable", accels: true, tone: "#c79a3a",
    maternal: { hr: 92, sbp: 122, dbp: 78, spo2: 98, temp: 99.0 },
  },
  late: {
    label: "Late decelerations", answer: "late", nichd: "II",
    teaching:
      "Gradual onset with nadir after the contraction peak, often with reduced variability. Indicates uteroplacental insufficiency.",
    management: "stopOxytocin",
    managementNote: "Late decelerations reflect uteroplacental insufficiency. Stopping oxytocin reduces uterine demand, alongside fluids, oxygen, and repositioning.",
    baseline: 148, variability: 4, contractionInterval: 160,
    decelType: "late", accels: false, tone: "#b9534f",
    maternal: { hr: 102, sbp: 96, dbp: 58, spo2: 96, temp: 99.4 },
  },
  early: {
    label: "Early decelerations", answer: "early", nichd: "I",
    teaching:
      "Gradual and symmetric, with nadir coinciding with the contraction peak. Benign, caused by fetal head compression.",
    management: "monitor",
    managementNote: "Early decelerations are benign and require no intervention. Continue monitoring.",
    baseline: 138, variability: 6, contractionInterval: 170,
    decelType: "early", accels: true, tone: "#4a86b0",
    maternal: { hr: 80, sbp: 116, dbp: 72, spo2: 99, temp: 98.4 },
  },
  bradycardia: {
    label: "Bradycardia", answer: "brady", nichd: "III",
    teaching:
      "Baseline below 110 for ten minutes or more, with absent variability. Consider maternal hypotension, cord prolapse, rapid descent, or fetal heart block.",
    management: "fluids",
    managementNote: "Sustained bradycardia often follows maternal hypotension. An IV fluid bolus restores maternal pressure and uteroplacental flow while emergent causes are excluded.",
    baseline: 96, variability: 1, contractionInterval: 200,
    decelType: "none", accels: false, tone: "#8466a8",
    maternal: { hr: 110, sbp: 88, dbp: 52, spo2: 95, temp: 98.8 },
  },
  bradycardiaModerate: {
    label: "Bradycardia with moderate variability", answer: "brady", nichd: "II",
    teaching:
      "Baseline below 110 for ten minutes or more, but with moderate variability preserved. Bradycardia is only Category III when variability is absent; with variability preserved, it remains Category II. Consider maternal hypotension, cord prolapse, rapid descent, or fetal heart block.",
    management: "fluids",
    managementNote: "Sustained bradycardia often follows maternal hypotension. An IV fluid bolus restores maternal pressure and uteroplacental flow while emergent causes are excluded.",
    baseline: 100, variability: 6, contractionInterval: 200,
    decelType: "none", accels: false, tone: "#8466a8",
    maternal: { hr: 104, sbp: 94, dbp: 58, spo2: 96, temp: 98.7 },
  },
  tachycardia: {
    label: "Tachycardia", answer: "tachy", nichd: "II",
    teaching:
      "Baseline above 160 for ten minutes or more. Consider maternal fever or infection, fetal hypoxia, medications, or prematurity.",
    management: "fluids",
    managementNote: "Fetal tachycardia with maternal fever points to infection. Treat the cause: fluids and antipyretics for fever, with evaluation for chorioamnionitis.",
    baseline: 178, variability: 6, contractionInterval: 190,
    decelType: "none", accels: false, tone: "#c2773f",
    maternal: { hr: 118, sbp: 108, dbp: 66, spo2: 97, temp: 101.8 },
  },
  sinusoidal: {
    label: "Sinusoidal pattern", answer: "sinusoidal", nichd: "III",
    teaching:
      "Smooth, regular sine-wave oscillation of 5 to 15 bpm, 3 to 5 cycles per minute, with absent variability. Associated with fetal anemia or severe hypoxia.",
    management: "delivery",
    managementNote: "A true sinusoidal pattern is Category III and ominous. It does not respond to conservative measures. Prepare for expedited delivery and evaluate for fetal anemia.",
    baseline: 140, variability: 1, contractionInterval: 190,
    decelType: "none", accels: false, tone: "#b9534f", special: "sinusoidal",
    maternal: { hr: 96, sbp: 110, dbp: 68, spo2: 97, temp: 98.9 },
  },
  prolonged: {
    label: "Prolonged deceleration", answer: "prolonged", nichd: "II",
    teaching:
      "A decrease of 15 bpm or more lasting between 2 and 10 minutes, here with moderate variability preserved. A single, non-recurring episode like this is Category II; it would only trend toward Category III if it recurred with absent variability, or if it persisted past 10 minutes and became bradycardia. Causes include cord prolapse, uterine rupture, abruption, or maternal hypotension.",
    management: "delivery",
    managementNote: "A prolonged deceleration warrants rapid corrective measures (repositioning, fluids, stopping oxytocin, oxygen) while excluding cord prolapse, abruption, or uterine rupture. Prepare for expedited delivery if it does not resolve or if it recurs.",
    baseline: 145, variability: 6, contractionInterval: 200,
    decelType: "none", accels: false, tone: "#b9534f", special: "prolonged",
    maternal: { hr: 104, sbp: 92, dbp: 56, spo2: 96, temp: 98.7 },
  },
  arrhythmia: {
    label: "Fetal arrhythmia", answer: "arrhythmia", nichd: "II",
    teaching:
      "Irregular spikes or dropouts in the rate, often from premature atrial or ventricular contractions. Most are benign but warrant echocardiographic evaluation.",
    management: "monitor",
    managementNote: "Most fetal arrhythmias are benign ectopy. Confirm with fetal echocardiography rather than intervening on the strip. Continue monitoring.",
    baseline: 145, variability: 6, contractionInterval: 185,
    decelType: "none", accels: true, tone: "#c79a3a", special: "arrhythmia",
    maternal: { hr: 86, sbp: 116, dbp: 72, spo2: 99, temp: 98.5 },
  },
};

const CHOICES = [
  { id: "category1", label: "Category I (reassuring)" },
  { id: "early", label: "Early decelerations" },
  { id: "late", label: "Late decelerations" },
  { id: "variable", label: "Variable decelerations" },
  { id: "brady", label: "Bradycardia" },
  { id: "tachy", label: "Tachycardia" },
  { id: "sinusoidal", label: "Sinusoidal pattern" },
  { id: "prolonged", label: "Prolonged deceleration" },
  { id: "arrhythmia", label: "Fetal arrhythmia" },
];

const NICHD_CHOICES = [
  { id: "I", label: "Category I", hint: "Normal. Routine care." },
  { id: "II", label: "Category II", hint: "Indeterminate. Surveillance and corrective measures." },
  { id: "III", label: "Category III", hint: "Abnormal. Expedite delivery if not rapidly resolved." },
];

const MGMT_CHOICES = [
  { id: "monitor", label: "Continue monitoring" },
  { id: "reposition", label: "Reposition mother" },
  { id: "fluids", label: "IV fluid bolus" },
  { id: "stopOxytocin", label: "Stop oxytocin" },
  { id: "delivery", label: "Prepare for delivery" },
];

const SPEEDS = [1, 2, 4, 8, 16];

const SEV = { ok: "#9fb1c4", watch: "#c79a3a", alert: "#b9534f", good: "#4ca77a" };

function colorFhr(v) {
  if (v < 100 || v > 180) return SEV.alert;
  if (v < 110 || v > 160) return SEV.watch;
  return SEV.good;
}
function colorMatHr(v) {
  if (v > 120 || v < 50) return SEV.alert;
  if (v > 100 || v < 60) return SEV.watch;
  return SEV.ok;
}
function colorSbp(s) {
  if (s < 90) return SEV.alert;
  if (s < 100) return SEV.watch;
  return SEV.ok;
}
function colorSpo2(v) {
  if (v < 94) return SEV.alert;
  if (v < 96) return SEV.watch;
  return SEV.ok;
}
function colorTemp(v) {
  if (v >= 100.4) return SEV.alert;
  if (v >= 99.5) return SEV.watch;
  return SEV.ok;
}
function colorCtx(cpm) {
  if (cpm > 5) return SEV.alert;
  if (cpm > 4.5) return SEV.watch;
  return SEV.ok;
}

function effectiveInterval(baseInterval, oxytocin) {
  return Math.max(75, baseInterval - oxytocin * 11);
}
function contractionsPer10Min(interval) {
  return 600 / interval;
}

// recovery: 0 (no intervention) to 1 (fully resolved), applied to abnormal features
function sampleTracing(sc, t, seed, oxytocin, recovery) {
  const interval = effectiveInterval(sc.contractionInterval, oxytocin);
  const phase = t % interval;
  const ctxWidth = 70;
  let toco = 12 + 4 * Math.sin(t / 7 + seed);
  let ctxProgress = 0;
  if (phase < ctxWidth) {
    ctxProgress = phase / ctxWidth;
    const bell = Math.exp(-Math.pow((ctxProgress - 0.5) * 4, 2));
    toco += 60 * bell;
  }

  const r = recovery || 0;
  // as the fetus recovers, variability normalizes toward moderate (around 10)
  const effVar = sc.variability + (10 - sc.variability) * r;
  const variability =
    effVar *
    (0.6 * Math.sin(t / 3.1 + seed) + 0.4 * Math.sin(t / 1.3 + seed * 2));

  // baseline drifts toward normal (140) as recovery proceeds
  const effBaseline = sc.baseline + (140 - sc.baseline) * r;
  let fhr = effBaseline + variability;
  // background trace before accelerations/decelerations/specials are applied,
  // since true variability is assessed excluding periodic and episodic changes
  const fhrClean = fhr;

  if (sc.accels || r > 0.5) {
    const accelPhase = (t + 40) % 95;
    if (accelPhase < 25) {
      const bell = Math.exp(-Math.pow((accelPhase / 25 - 0.5) * 4, 2));
      fhr += 18 * bell;
    }
  }

  // special patterns
  if (sc.special === "sinusoidal") {
    // smooth sine, 4 cycles/min, amplitude ~10, fading with recovery
    fhr = effBaseline + (10 * (1 - r)) * Math.sin((t / 60) * 4 * 2 * Math.PI);
  } else if (sc.special === "arrhythmia") {
    // occasional ectopic spikes/dropouts at half-second beats, reduced with recovery
    const beat = Math.floor(t * 2);
    const rnd = Math.abs(Math.sin(beat * 12.9898 + seed * 78.233) * 43758.5453) % 1;
    if (rnd > 0.9) {
      const dir = rnd > 0.95 ? 1 : -1;
      fhr += dir * (30 * (1 - r));
    }
  } else if (sc.special === "prolonged") {
    // one sustained drop every ~4 min, lasting ~2.5 min, easing with recovery
    const cycle = 240;
    const ph = t % cycle;
    if (ph > 40 && ph < 190) {
      const into = (ph - 40) / 150; // 0..1 over the deceleration
      const env = Math.sin(into * Math.PI); // smooth in and out
      fhr -= (55 * (1 - r)) * env;
    }
  }

  const cpm = contractionsPer10Min(interval);
  const tachysystole = cpm > 5;

  // contraction-linked decels, attenuated by recovery
  if (phase < ctxWidth && !sc.special) {
    const p = ctxProgress;
    const atten = 1 - r;
    if (sc.decelType === "early") {
      fhr -= 22 * atten * Math.exp(-Math.pow((p - 0.5) * 4, 2));
    } else if (sc.decelType === "late") {
      // nadir lags well past the contraction peak (p = 0.5), unlike early
      // decels, so it reads as clearly offset rather than near-symmetric
      fhr -= 28 * atten * Math.exp(-Math.pow((p - 0.75) * 5, 2));
    } else if (sc.decelType === "variable") {
      const onset = 0.3 + 0.15 * Math.sin(seed + t / interval);
      const d = Math.abs(p - onset);
      if (d < 0.18) fhr -= 45 * atten * (1 - d / 0.18);
    }
    if (tachysystole && sc.decelType !== "late") {
      const shifted = p - 0.25;
      const severity = Math.min(1, (cpm - 5) / 2);
      if (shifted > 0)
        fhr -= 24 * severity * Math.exp(-Math.pow((shifted - 0.4) * 4, 2));
    }
  }

  fhr = Math.max(FHR_MIN, Math.min(FHR_MAX, fhr));
  toco = Math.max(TOCO_MIN, Math.min(TOCO_MAX, toco));
  return { fhr, toco, cpm, tachysystole, fhrClean };
}

function computeMetrics(data) {
  if (data.length < 20) return { baseline: null, variability: null };
  const recent = data.slice(-Math.min(data.length, 240));
  const vals = recent.map((d) => d.fhr);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const stable = vals.filter((v) => Math.abs(v - mean) < 25);
  const base =
    stable.length > 0 ? stable.reduce((a, b) => a + b, 0) / stable.length : mean;
  const baseline = Math.round(base / 5) * 5;
  // variability is assessed excluding periodic/episodic changes (accelerations,
  // decelerations), so it's measured from the background trace, not the raw FHR
  const cleanVals = recent.map((d) => d.fhrClean);
  const amp = Math.max(...cleanVals) - Math.min(...cleanVals);
  return { baseline, variability: Math.round(amp) };
}

function variabilityBand(v) {
  if (v == null) return { label: "calculating", color: "#7d8896" };
  if (v < 3) return { label: "absent", color: SEV.alert };
  if (v <= 5) return { label: "minimal", color: SEV.watch };
  if (v <= 25) return { label: "moderate", color: SEV.good };
  return { label: "marked", color: "#4a86b0" };
}

const keys = Object.keys(SCENARIOS);
const randKey = () => keys[Math.floor(Math.random() * keys.length)];

function App() {
  const [scenarioKey, setScenarioKey] = useState(randKey);
  const [running, setRunning] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [current, setCurrent] = useState({ fhr: 140, toco: 12, cpm: 3.3, tachysystole: false });
  const [metrics, setMetrics] = useState({ baseline: null, variability: null });
  const [oxytocin, setOxytocin] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [showRange, setShowRange] = useState(false);

  // caliper
  const [caliperOn, setCaliperOn] = useState(false);
  const [caliperCh, setCaliperCh] = useState(null);
  const [markA, setMarkA] = useState(null);
  const [markB, setMarkB] = useState(null);
  const [hover, setHover] = useState(null);

  // quiz: step 1 pattern, step 2 nichd, step 3 management
  const [guess, setGuess] = useState(null);
  const [nichdGuess, setNichdGuess] = useState(null);
  const [mgmtGuess, setMgmtGuess] = useState(null);
  const [phase, setPhase] = useState("classify"); // classify -> manage -> done
  const [recovery, setRecovery] = useState(0);

  // session tracking
  const [history, setHistory] = useState([]); // {key, label, patternRight, nichdRight, mgmtRight, seconds}
  const [caseStart, setCaseStart] = useState(0);
  const [sessionEnded, setSessionEnded] = useState(false);

  const dataRef = useRef([]);
  const seedRef = useRef(Math.random() * 1000);
  const oxyRef = useRef(0);
  const speedRef = useRef(1);
  const recoveryRef = useRef(0);
  const rafRef = useRef(null);
  const lastTickRef = useRef(0);
  const fhrCanvas = useRef(null);
  const tocoCanvas = useRef(null);

  const sc = SCENARIOS[scenarioKey];
  useEffect(() => { oxyRef.current = oxytocin; }, [oxytocin]);
  useEffect(() => { speedRef.current = speed; }, [speed]);
  useEffect(() => { recoveryRef.current = recovery; }, [recovery]);

  useEffect(() => {
    dataRef.current = [];
    seedRef.current = Math.random() * 1000;
    setElapsed(0);
    setOxytocin(0);
    setRecovery(0);
    setMarkA(null); setMarkB(null); setHover(null);
  }, [scenarioKey]);

  useEffect(() => {
    function loop(ts) {
      if (!lastTickRef.current) lastTickRef.current = ts;
      const dt = ts - lastTickRef.current;
      const tickMs = BASE_TICK_MS / speedRef.current;
      if (running && dt >= tickMs) {
        lastTickRef.current = ts;
        setElapsed((prev) => {
          const t = prev + BASE_TICK_MS / 1000;
          const s = sampleTracing(sc, t, seedRef.current, oxyRef.current, recoveryRef.current);
          dataRef.current.push({ t, fhr: s.fhr, toco: s.toco, fhrClean: s.fhrClean });
          const cutoff = t - WINDOW_SECONDS;
          while (dataRef.current.length && dataRef.current[0].t < cutoff)
            dataRef.current.shift();
          setCurrent({ fhr: s.fhr, toco: s.toco, cpm: s.cpm, tachysystole: s.tachysystole });
          setMetrics(computeMetrics(dataRef.current));
          return t;
        });
      }
      rafRef.current = requestAnimationFrame(loop);
    }
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [running, sc]);

  // gradually advance recovery once a correct intervention has been submitted
  useEffect(() => {
    if (phase !== "done") return;
    if (mgmtGuess !== sc.management) return;
    if (sc.management === "monitor") return; // nothing to resolve
    const id = setInterval(() => {
      setRecovery((r) => Math.min(1, r + 0.04));
    }, 200);
    return () => clearInterval(id);
  }, [phase, mgmtGuess, sc.management]);

  const drawGrid = useCallback((ctx, w, h, min, max, majorStep, minorStep) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0c121b";
    ctx.fillRect(0, 0, w, h);
    const valToY = (v) => h - ((v - min) / (max - min)) * h;
    for (let v = min; v <= max; v += minorStep) {
      const y = valToY(v);
      const isMajor = Math.round((v - min) % majorStep) === 0;
      ctx.beginPath();
      ctx.strokeStyle = isMajor ? "#22303f" : "#161f2a";
      ctx.lineWidth = isMajor ? 1 : 0.5;
      ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      if (isMajor) {
        ctx.fillStyle = "#566678";
        ctx.font = "10px 'IBM Plex Mono', ui-monospace, monospace";
        ctx.fillText(String(v), 4, y - 3);
      }
    }
    const pxPerSec = w / WINDOW_SECONDS;
    for (let s = 0; s <= WINDOW_SECONDS; s += 10) {
      const x = s * pxPerSec;
      const isMajor = s % 60 === 0;
      ctx.beginPath();
      ctx.strokeStyle = isMajor ? "#22303f" : "#161f2a";
      ctx.lineWidth = isMajor ? 1 : 0.5;
      ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    return { valToY, pxPerSec };
  }, []);

  function drawCalipers(ctx, w, h, valToY, tToX, key) {
    if (caliperCh !== key) return;
    const drawMark = (mk) => {
      if (!mk) return;
      const x = tToX(mk.t);
      if (x < 0 || x > w) return;
      const y = valToY(mk.value);
      ctx.strokeStyle = CALIPER_COLOR;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      ctx.fillStyle = CALIPER_COLOR;
      ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
    };
    drawMark(markA);
    drawMark(markB);
    if (markA && markB) {
      ctx.strokeStyle = CALIPER_COLOR;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(tToX(markA.t), 14); ctx.lineTo(tToX(markB.t), 14); ctx.stroke();
    }
  }

  const renderFhr = useCallback(() => {
    const canvas = fhrCanvas.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width, h = canvas.height;
    const { valToY, pxPerSec } = drawGrid(ctx, w, h, FHR_MIN, FHR_MAX, 30, 10);
    const data = dataRef.current;

    // reference range band 110-160
    if (showRange) {
      const yTop = valToY(160), yBot = valToY(110);
      ctx.fillStyle = "rgba(76, 167, 122, 0.10)";
      ctx.fillRect(0, yTop, w, yBot - yTop);
      ctx.strokeStyle = "rgba(76, 167, 122, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, yTop); ctx.lineTo(w, yTop); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, yBot); ctx.lineTo(w, yBot); ctx.stroke();
    }

    if (data.length < 2) return;
    const t0 = data[0].t;
    const tToX = (t) => (t - t0) * pxPerSec;

    if (metrics.baseline) {
      const y = valToY(metrics.baseline);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = "#3a4b5e";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.restore();
    }

    ctx.shadowColor = FHR_COLOR;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.strokeStyle = FHR_COLOR;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    data.forEach((d, i) => {
      const x = tToX(d.t);
      const y = valToY(d.fhr);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.shadowBlur = 0;

    drawCalipers(ctx, w, h, valToY, tToX, "fhr");
  }, [drawGrid, metrics.baseline, markA, markB, caliperCh, showRange]);

  const renderToco = useCallback(() => {
    const canvas = tocoCanvas.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width, h = canvas.height;
    const { valToY, pxPerSec } = drawGrid(ctx, w, h, TOCO_MIN, TOCO_MAX, 20, 10);
    const data = dataRef.current;
    if (data.length < 2) return;
    const t0 = data[0].t;
    const tToX = (t) => (t - t0) * pxPerSec;
    ctx.shadowColor = TOCO_COLOR;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.strokeStyle = TOCO_COLOR;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    data.forEach((d, i) => {
      const x = tToX(d.t);
      const y = valToY(d.toco);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.shadowBlur = 0;

    drawCalipers(ctx, w, h, valToY, tToX, "toco");
  }, [drawGrid, markA, markB, caliperCh]);

  useEffect(() => { renderFhr(); renderToco(); }, [elapsed, renderFhr, renderToco]);

  function nearestSample(canvas, clientX) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const px = (clientX - rect.left) * scaleX;
    const data = dataRef.current;
    if (data.length < 2) return null;
    const t0 = data[0].t;
    const pxPerSec = canvas.width / WINDOW_SECONDS;
    const tAt = t0 + px / pxPerSec;
    let nearest = data[0];
    let best = Infinity;
    for (const d of data) {
      const dist = Math.abs(d.t - tAt);
      if (dist < best) { best = dist; nearest = d; }
    }
    return { nearest, t0, pxPerSec };
  }

  function makeClickHandler(ch, valueKey) {
    return (e) => {
      if (!caliperOn) return;
      const canvas = ch === "fhr" ? fhrCanvas.current : tocoCanvas.current;
      const res = nearestSample(canvas, e.clientX);
      if (!res) return;
      const mark = { t: res.nearest.t, value: res.nearest[valueKey] };
      if (caliperCh !== ch) { setCaliperCh(ch); setMarkA(mark); setMarkB(null); return; }
      if (!markA || (markA && markB)) { setMarkA(mark); setMarkB(null); }
      else { setMarkB(mark); }
    };
  }

  function makeMoveHandler(ch, valueKey, range) {
    return (e) => {
      const canvas = ch === "fhr" ? fhrCanvas.current : tocoCanvas.current;
      const res = nearestSample(canvas, e.clientX);
      if (!res) { setHover(null); return; }
      const xPct = ((res.nearest.t - res.t0) * res.pxPerSec / canvas.width) * 100;
      const yPct = (1 - (res.nearest[valueKey] - range[0]) / (range[1] - range[0])) * 100;
      setHover({ ch, xPct, yPct, value: res.nearest[valueKey], t: res.nearest.t });
    };
  }

  const handleFhrClick = makeClickHandler("fhr", "fhr");
  const handleTocoClick = makeClickHandler("toco", "toco");
  const handleFhrMove = makeMoveHandler("fhr", "fhr", [FHR_MIN, FHR_MAX]);
  const handleTocoMove = makeMoveHandler("toco", "toco", [TOCO_MIN, TOCO_MAX]);
  const clearHover = () => setHover(null);

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(Math.floor(elapsed % 60)).padStart(2, "0");

  const patternRight = guess === sc.answer;
  const nichdRight = nichdGuess === sc.nichd;
  const mgmtRight = mgmtGuess === sc.management;

  function submitClassification() {
    if (!guess || !nichdGuess || phase !== "classify") return;
    setPhase("manage");
  }

  function submitManagement() {
    if (!mgmtGuess || phase !== "manage") return;
    setPhase("done");
    const seconds = Math.round((Date.now() - caseStart) / 1000);
    setHistory((h) => [...h, {
      key: scenarioKey, label: sc.label,
      patternRight, nichdRight, mgmtRight, seconds,
    }]);
  }

  function nextCase() {
    let k = randKey();
    while (k === scenarioKey) k = randKey();
    setScenarioKey(k);
    setGuess(null); setNichdGuess(null); setMgmtGuess(null);
    setPhase("classify"); setRunning(true);
    setCaseStart(Date.now());
  }

  function clearCaliper() { setMarkA(null); setMarkB(null); setCaliperCh(null); }

  useEffect(() => { setCaseStart(Date.now()); }, []); // first case timer

  const m = sc.maternal;
  const tachy = current.tachysystole;
  const vBand = variabilityBand(metrics.variability);
  const cpmNow = 600 / effectiveInterval(sc.contractionInterval, oxytocin);

  let caliperReadout = null;
  if (markA && markB) {
    const dt = Math.abs(markB.t - markA.t);
    const dVal = markB.value - markA.value;
    const trend = dVal > 1 ? "rising" : dVal < -1 ? "falling" : "flat";
    const ratePerMin = dt > 0 ? (dVal / dt) * 60 : 0;
    const unit = caliperCh === "fhr" ? "bpm" : "mmHg";
    const data = dataRef.current;
    let xMidPct = 50;
    if (data.length >= 2) {
      const t0 = data[0].t;
      const a = (markA.t - t0) / WINDOW_SECONDS * 100;
      const b = (markB.t - t0) / WINDOW_SECONDS * 100;
      xMidPct = (a + b) / 2;
    }
    caliperReadout = { dt, dVal, trend, ratePerMin, unit, xMidPct };
  }

  // session summary stats
  const summary = (() => {
    const total = history.length;
    const pat = history.filter((h) => h.patternRight).length;
    const cat = history.filter((h) => h.nichdRight).length;
    const mg = history.filter((h) => h.mgmtRight).length;
    const allThree = history.filter((h) => h.patternRight && h.nichdRight && h.mgmtRight).length;
    const avgT = total ? Math.round(history.reduce((a, h) => a + h.seconds, 0) / total) : 0;
    // per-pattern accuracy
    const byPat = {};
    for (const h of history) {
      if (!byPat[h.label]) byPat[h.label] = { n: 0, correct: 0 };
      byPat[h.label].n += 1;
      if (h.patternRight && h.nichdRight && h.mgmtRight) byPat[h.label].correct += 1;
    }
    return { total, pat, cat, mg, allThree, avgT, byPat };
  })();

  if (sessionEnded) {
    return <SessionReport summary={summary} history={history}
      onRestart={() => {
        setHistory([]); setSessionEnded(false);
        setGuess(null); setNichdGuess(null); setMgmtGuess(null);
        setPhase("classify"); setScenarioKey(randKey()); setRunning(true);
        setCaseStart(Date.now());
      }} />;
  }

  return (
    <div style={{ fontFamily: "'Source Sans 3', 'Segoe UI', system-ui, sans-serif",
      background: "#0a0e15", minHeight: "100%", padding: 14, color: "#cdd6e2" }}>
      <link rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap" />
      <div style={{ maxWidth: 1140, margin: "0 auto" }}>

        {/* header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
          background: "#111824", border: "1px solid #1f2a38",
          borderRadius: "6px 6px 0 0", padding: "9px 14px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 8, height: 8, borderRadius: "50%",
              background: running ? "#4ca77a" : "#3a4757" }} />
            <span style={{ fontWeight: 600, fontSize: 13.5, color: "#e4eaf2" }}>
              Perinatal monitor
            </span>
            <span style={{ color: "#5a6878", fontSize: 12 }}>
              Bed 4 · 3 cm/min · 30 to 240 bpm
            </span>
          </div>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "#9fb1c4" }}>
              Cases {summary.total}
            </span>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 13, color: "#7d8ea0" }}>
              {mm}:{ss}
            </span>
            <button onClick={() => { setRunning(false); setSessionEnded(true); }}
              style={{ ...toolBtn, padding: "4px 10px", fontSize: 11.5,
                borderColor: "#3a4757", color: "#9fb1c4" }}>
              End session
            </button>
          </div>
        </div>

        {tachy && (
          <div style={{ background: "#3a1f1f", borderLeft: "3px solid #b9534f",
            borderRight: "1px solid #1f2a38", padding: "6px 14px", fontSize: 12,
            color: "#d99a96" }}>
            Tachysystole: {current.cpm.toFixed(1)} contractions per 10 minutes. Induced late decelerations developing. Consider reducing oxytocin.
          </div>
        )}

        {/* tracings + sidebar */}
        <div style={{ display: "flex", gap: 0, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 300 }}>

            <div>
              <ChannelLabel text="Fetal heart rate, bpm" color={FHR_COLOR} />
              <div style={{ position: "relative", lineHeight: 0 }}>
                <canvas ref={fhrCanvas} width={920} height={FHR_H}
                  onClick={handleFhrClick} onMouseMove={handleFhrMove} onMouseLeave={clearHover}
                  style={{ display: "block", width: "100%", height: FHR_H,
                    cursor: caliperOn ? "crosshair" : "default" }} />
                {caliperReadout && caliperCh === "fhr" && <CaliperPopup r={caliperReadout} />}
                {caliperOn && caliperCh !== "toco" && !markB && (
                  <Hint text={markA ? "Click second point" : "Click first point on FHR"} />
                )}
                {hover && hover.ch === "fhr" && <HoverReadout hover={hover} unit="bpm" color={FHR_COLOR} />}
              </div>
            </div>

            <div>
              <ChannelLabel text="Uterine activity, mmHg" color={TOCO_COLOR} />
              <div style={{ position: "relative", lineHeight: 0 }}>
                <canvas ref={tocoCanvas} width={920} height={TOCO_H}
                  onClick={handleTocoClick} onMouseMove={handleTocoMove} onMouseLeave={clearHover}
                  style={{ display: "block", width: "100%", height: TOCO_H,
                    cursor: caliperOn ? "crosshair" : "default" }} />
                {caliperReadout && caliperCh === "toco" && <CaliperPopup r={caliperReadout} />}
                {caliperOn && caliperCh === "toco" && !markB && (
                  <Hint text={markA ? "Click second point" : "Click first point"} />
                )}
                {hover && hover.ch === "toco" && <HoverReadout hover={hover} unit="mmHg" color={TOCO_COLOR} />}
              </div>
            </div>
          </div>

          {/* sidebar */}
          <div style={{ width: 176, background: "#0e1622",
            borderRight: "1px solid #1f2a38", borderTop: "1px solid #1f2a38",
            padding: "10px 11px", display: "flex", flexDirection: "column", gap: 8 }}>

            <Vital label="Fetal heart rate" value={Math.round(current.fhr)} unit="bpm"
              color={colorFhr(current.fhr)} big />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 8px" }}>
              <Mini label="Baseline" value={metrics.baseline ?? "--"} unit="bpm"
                color={metrics.baseline ? colorFhr(metrics.baseline) : SEV.ok} />
              <Mini label="Variability" value={metrics.variability ?? "--"} unit={vBand.label} color={vBand.color} />
            </div>

            <div style={{ borderTop: "1px solid #1f2a38", paddingTop: 7 }} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 8px" }}>
              <Mini label="Mat HR" value={m.hr} unit="bpm" color={colorMatHr(m.hr)} />
              <Mini label="BP" value={m.sbp + "/" + m.dbp} unit="" color={colorSbp(m.sbp)} />
              <Mini label="SpO2" value={m.spo2} unit="%" color={colorSpo2(m.spo2)} />
              <Mini label="Temp" value={m.temp.toFixed(1)} unit="F" color={colorTemp(m.temp)} />
              <Mini label="UA" value={Math.round(current.toco)} unit="mmHg" color={SEV.ok} />
              <Mini label="Ctx" value={cpmNow.toFixed(1)} unit="/10m" color={colorCtx(cpmNow)} />
            </div>

            <div style={{ borderTop: "1px solid #1f2a38", paddingTop: 7 }} />
            <div>
              <div style={{ fontSize: 10, color: "#5a6878", marginBottom: 5 }}>
                Oxytocin, {oxytocin} mU/min
              </div>
              <input type="range" min="0" max="10" value={oxytocin}
                onChange={(e) => setOxytocin(Number(e.target.value))}
                style={{ width: "100%", accentColor: tachy ? "#b9534f" : "#3fbfd4" }} />
            </div>
          </div>
        </div>

        {/* toolbar */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap",
          background: "#0e1622", border: "1px solid #1f2a38", borderTop: "none",
          padding: "8px 14px" }}>
          <button onClick={() => { setCaliperOn((c) => !c); clearCaliper(); }}
            style={{ ...toolBtn, borderColor: caliperOn ? CALIPER_COLOR : "#2a3848",
              color: caliperOn ? CALIPER_COLOR : "#9fb1c4",
              background: caliperOn ? "#2a2410" : "transparent" }}>
            Caliper {caliperOn ? "on" : "off"}
          </button>
          <button onClick={() => setShowRange((r) => !r)}
            style={{ ...toolBtn, borderColor: showRange ? "#4ca77a" : "#2a3848",
              color: showRange ? "#6fc79a" : "#9fb1c4",
              background: showRange ? "#13231b" : "transparent" }}>
            Normal range {showRange ? "on" : "off"}
          </button>
          {caliperReadout && (
            <button onClick={clearCaliper} style={{ ...toolBtn, color: "#9fb1c4" }}>Clear</button>
          )}
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 7 }}>
            <span style={{ fontSize: 12, color: "#7d8ea0" }}>Speed</span>
            {SPEEDS.map((s) => (
              <button key={s} onClick={() => setSpeed(s)}
                style={{ ...toolBtn, padding: "5px 9px",
                  borderColor: speed === s ? "#3fbfd4" : "#2a3848",
                  color: speed === s ? "#3fbfd4" : "#9fb1c4",
                  background: speed === s ? "#10242a" : "transparent" }}>
                {s}x
              </button>
            ))}
            <button onClick={() => setRunning((r) => !r)} style={{ ...toolBtn, color: "#9fb1c4" }}>
              {running ? "Pause" : "Resume"}
            </button>
          </div>
        </div>

        {/* quiz */}
        <div style={{ background: "#111824", border: "1px solid #1f2a38", borderTop: "none",
          borderRadius: "0 0 6px 6px", padding: "13px 14px" }}>

          {/* step 1 + 2: classification */}
          {phase === "classify" && (
            <>
              <StepLabel n="1" text="Interpret the trace. Which pattern is shown?" />
              <ButtonGrid min={150} items={CHOICES} selected={guess}
                onPick={setGuess} revealed={false} answer={sc.answer} />
              <StepLabel n="2" text="Assign the NICHD category." />
              <ButtonGrid min={175} items={NICHD_CHOICES} selected={nichdGuess}
                onPick={setNichdGuess} revealed={false} answer={sc.nichd} withHint />
              <button onClick={submitClassification} disabled={!guess || !nichdGuess}
                style={{ ...submitBtn,
                  background: (guess && nichdGuess) ? "#2f7d57" : "#1c2532",
                  color: (guess && nichdGuess) ? "#eaf5ef" : "#5a6878",
                  cursor: (guess && nichdGuess) ? "pointer" : "default" }}>
                Continue to management
              </button>
            </>
          )}

          {/* step 3: management decision */}
          {(phase === "manage" || phase === "done") && (
            <>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 11,
                fontSize: 12, color: "#9fb1c4" }}>
                <span>Pattern: <b style={{ color: patternRight ? "#6fc79a" : "#d99a96" }}>
                  {patternRight ? "correct" : "missed"}</b></span>
                <span>Category: <b style={{ color: nichdRight ? "#6fc79a" : "#d99a96" }}>
                  {nichdRight ? "correct" : "missed"}</b></span>
                <span style={{ color: "#7d8ea0" }}>Answer: {sc.label}, Category {sc.nichd}</span>
              </div>

              <StepLabel n="3" text="Choose the most appropriate next step." />
              <ButtonGrid min={165} items={MGMT_CHOICES} selected={mgmtGuess}
                onPick={(id) => phase === "manage" && setMgmtGuess(id)}
                revealed={phase === "done"} answer={sc.management} />

              {phase === "manage" && (
                <button onClick={submitManagement} disabled={!mgmtGuess}
                  style={{ ...submitBtn,
                    background: mgmtGuess ? "#2f7d57" : "#1c2532",
                    color: mgmtGuess ? "#eaf5ef" : "#5a6878",
                    cursor: mgmtGuess ? "pointer" : "default" }}>
                  Submit management
                </button>
              )}

              {phase === "done" && (
                <div style={{ background: mgmtRight ? "#15281f" : "#241a1a",
                  border: "1px solid " + (mgmtRight ? "#2f7d57" : "#7d3f3a"),
                  borderRadius: 5, padding: "12px 14px", marginTop: 4 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 5,
                    color: mgmtRight ? "#6fc79a" : "#d99a96" }}>
                    {mgmtRight ? "Appropriate management" : "Reconsider"}
                  </div>
                  <p style={{ margin: "0 0 7px", fontSize: 12.5, lineHeight: 1.5, color: "#b3c0cf" }}>
                    {sc.managementNote}
                  </p>
                  <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: "#8b9bad" }}>
                    {sc.teaching}
                  </p>
                  {mgmtRight && sc.management !== "monitor" && (
                    <div style={{ fontSize: 12, color: "#6fc79a", marginTop: 8 }}>
                      {recovery >= 0.95
                        ? "The tracing has returned toward baseline."
                        : "Watch the tracing respond to your intervention."}
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 7, marginTop: 11, flexWrap: "wrap" }}>
                    <button onClick={nextCase} style={primaryBtn}>Next case</button>
                    <button onClick={() => { setRunning(false); setSessionEnded(true); }} style={ghostBtn}>
                      End session
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <p style={{ fontSize: 10.5, color: "#465468", marginTop: 10, textAlign: "center" }}>
          Educational simulator for obstetrics rotation practice. Not for clinical use.
        </p>
      </div>
    </div>
  );
}

function StepLabel({ n, text }) {
  return (
    <div style={{ fontSize: 12.5, color: "#9fb1c4", marginBottom: 8, fontWeight: 600 }}>
      {n}. {text}
    </div>
  );
}

function ButtonGrid({ items, selected, onPick, revealed, answer, withHint, min }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(" + min + "px, 1fr))",
      gap: 7, marginBottom: 13 }}>
      {items.map((c) => {
        const picked = selected === c.id;
        const correctAns = revealed && c.id === answer;
        const wrongPick = revealed && picked && c.id !== answer;
        let border = "1px solid #2a3848", bg = "transparent", col = "#9fb1c4";
        if (correctAns) { border = "1px solid #4ca77a"; bg = "#15281f"; col = "#cdd6e2"; }
        else if (wrongPick) { border = "1px solid #b9534f"; bg = "#2a1818"; col = "#cdd6e2"; }
        else if (picked) { border = "1px solid #3fbfd4"; bg = "#10242a"; col = "#e4eaf2"; }
        return (
          <button key={c.id} onClick={() => !revealed && onPick(c.id)}
            style={{ padding: "8px 11px", borderRadius: 5, border, background: bg, color: col,
              fontSize: 12.5, fontWeight: picked || correctAns ? 600 : 400,
              cursor: revealed ? "default" : "pointer", textAlign: "left" }}>
            <div>{c.label}</div>
            {withHint && c.hint && (
              <div style={{ fontSize: 10.5, color: "#5a6878", marginTop: 2 }}>{c.hint}</div>
            )}
          </button>
        );
      })}
    </div>
  );
}

function SessionReport({ summary, history, onRestart }) {
  const pct = (n) => summary.total ? Math.round((n / summary.total) * 100) : 0;
  return (
    <div style={{ fontFamily: "'Source Sans 3', 'Segoe UI', system-ui, sans-serif",
      background: "#0a0e15", minHeight: "100%", padding: 14, color: "#cdd6e2" }}>
      <link rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap" />
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <div style={{ background: "#111824", border: "1px solid #1f2a38", borderRadius: 6,
          padding: "18px 20px" }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: "#e4eaf2", marginBottom: 3 }}>
            Session report
          </div>
          <div style={{ fontSize: 12.5, color: "#7d8ea0", marginBottom: 18 }}>
            {summary.total} {summary.total === 1 ? "case" : "cases"} reviewed.
            Average {summary.avgT} seconds per case.
          </div>

          {summary.total === 0 ? (
            <p style={{ color: "#9fb1c4", fontSize: 13 }}>No cases completed yet.</p>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
                gap: 10, marginBottom: 20 }}>
                <Stat label="Pattern" value={pct(summary.pat) + "%"} sub={summary.pat + "/" + summary.total} />
                <Stat label="NICHD category" value={pct(summary.cat) + "%"} sub={summary.cat + "/" + summary.total} />
                <Stat label="Management" value={pct(summary.mg) + "%"} sub={summary.mg + "/" + summary.total} />
                <Stat label="All three correct" value={pct(summary.allThree) + "%"} sub={summary.allThree + "/" + summary.total} highlight />
              </div>

              <div style={{ fontSize: 12.5, fontWeight: 600, color: "#9fb1c4", marginBottom: 8 }}>
                Accuracy by pattern (all three steps correct)
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 20 }}>
                {Object.entries(summary.byPat).map(([label, d]) => {
                  const p = Math.round((d.correct / d.n) * 100);
                  const col = p >= 80 ? "#4ca77a" : p >= 50 ? "#c79a3a" : "#b9534f";
                  return (
                    <div key={label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{ width: 150, fontSize: 12, color: "#b3c0cf" }}>{label}</div>
                      <div style={{ flex: 1, height: 8, background: "#1c2532", borderRadius: 4, overflow: "hidden" }}>
                        <div style={{ width: p + "%", height: "100%", background: col }} />
                      </div>
                      <div style={{ width: 64, textAlign: "right", fontSize: 11.5,
                        fontFamily: "'IBM Plex Mono', monospace", color: "#9fb1c4" }}>
                        {d.correct}/{d.n}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          <button onClick={onRestart} style={primaryBtn}>Start new session</button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, highlight }) {
  return (
    <div style={{ background: highlight ? "#13231b" : "#0e1622",
      border: "1px solid " + (highlight ? "#2f7d57" : "#1f2a38"),
      borderRadius: 5, padding: "11px 13px" }}>
      <div style={{ fontSize: 10.5, color: "#5a6878", marginBottom: 3 }}>{label}</div>
      <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 22, fontWeight: 600,
        color: highlight ? "#6fc79a" : "#e4eaf2", lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: 11, color: "#7d8ea0", marginTop: 3 }}>{sub}</div>
    </div>
  );
}

function HoverReadout({ hover, unit, color }) {
  return (
    <>
      <div style={{ position: "absolute", left: hover.xPct + "%", top: hover.yPct + "%",
        width: 8, height: 8, marginLeft: -4, marginTop: -4,
        borderRadius: "50%", background: color,
        boxShadow: "0 0 6px " + color, pointerEvents: "none" }} />
      <div style={{ position: "absolute",
        left: "min(max(" + hover.xPct + "%, 56px), calc(100% - 56px))",
        top: 4, transform: "translateX(-50%)",
        background: "#161d29", border: "1px solid #2a3848",
        borderRadius: 4, padding: "3px 8px", pointerEvents: "none",
        fontFamily: "'IBM Plex Mono', monospace", fontSize: 12,
        color, whiteSpace: "nowrap", boxShadow: "0 2px 8px rgba(0,0,0,0.4)" }}>
        {Math.round(hover.value)} {unit}
      </div>
    </>
  );
}

function CaliperPopup({ r }) {
  return (
    <div style={{ position: "absolute", top: 48,
      left: "min(max(" + r.xMidPct + "%, 78px), calc(100% - 78px))",
      transform: "translateX(-50%)",
      background: "rgba(22, 29, 41, 0.62)", backdropFilter: "blur(2px)",
      WebkitBackdropFilter: "blur(2px)",
      border: "1px solid " + CALIPER_COLOR + "55",
      borderRadius: 4, padding: "5px 8px", pointerEvents: "none",
      boxShadow: "0 4px 14px rgba(0,0,0,0.35)", minWidth: 108 }}>
      <div style={{ fontSize: 9, color: "#5a6878", marginBottom: 2, letterSpacing: 0.3 }}>Caliper</div>
      <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11,
        color: CALIPER_COLOR, lineHeight: 1.45 }}>
        <div>delta {r.dVal >= 0 ? "+" : ""}{r.dVal.toFixed(0)} {r.unit}</div>
        <div>dt {r.dt.toFixed(0)} s</div>
        <div style={{ color: "#9fb1c4" }}>{r.trend},{" "}
          {r.ratePerMin >= 0 ? "+" : ""}{r.ratePerMin.toFixed(1)}/min</div>
      </div>
    </div>
  );
}

function Hint({ text }) {
  return (
    <div style={{ position: "absolute", top: 26, right: 8,
      background: "#161d29cc", border: "1px solid #2a3848",
      borderRadius: 4, padding: "4px 8px", fontSize: 11, color: "#7d8ea0",
      pointerEvents: "none" }}>
      {text}
    </div>
  );
}

function Vital({ label, value, unit, color, big }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <span style={{ fontSize: 10, color: "#5a6878", letterSpacing: 0.3 }}>{label}</span>
      <div style={{ display: "flex", alignItems: "baseline", gap: 5 }}>
        <span style={{ fontFamily: "'IBM Plex Mono', monospace",
          fontSize: big ? 26 : 19, fontWeight: 600, color, lineHeight: 1 }}>{value}</span>
        {unit && <span style={{ fontSize: 10.5, color: "#5a6878" }}>{unit}</span>}
      </div>
    </div>
  );
}

function Mini({ label, value, unit, color }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
      <span style={{ fontSize: 9.5, color: "#5a6878", letterSpacing: 0.2 }}>{label}</span>
      <div style={{ display: "flex", alignItems: "baseline", gap: 3 }}>
        <span style={{ fontFamily: "'IBM Plex Mono', monospace",
          fontSize: 15, fontWeight: 600, color, lineHeight: 1.1 }}>{value}</span>
        {unit && <span style={{ fontSize: 9.5, color: "#5a6878" }}>{unit}</span>}
      </div>
    </div>
  );
}

function ChannelLabel({ text, color }) {
  return (
    <div style={{ background: "#0e1622", borderTop: "1px solid #1f2a38", padding: "4px 12px",
      fontSize: 11, fontWeight: 500, letterSpacing: 0.2, color }}>
      {text}
    </div>
  );
}

const toolBtn = { padding: "6px 11px", borderRadius: 5, border: "1px solid #2a3848",
  background: "transparent", color: "#9fb1c4", fontSize: 12, fontWeight: 500, cursor: "pointer" };
const submitBtn = { padding: "8px 18px", borderRadius: 5, border: "none",
  fontSize: 13, fontWeight: 600 };
const primaryBtn = { padding: "8px 16px", borderRadius: 5, border: "none",
  background: "#2f6d8a", color: "#eaf4f8", fontSize: 12.5, fontWeight: 600, cursor: "pointer" };
const ghostBtn = { padding: "8px 16px", borderRadius: 5, border: "1px solid #2a3848",
  background: "transparent", color: "#9fb1c4", fontSize: 12.5, fontWeight: 500, cursor: "pointer" };

export default App;
