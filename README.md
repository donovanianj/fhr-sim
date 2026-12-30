# Fetal Heart Rate Tracing Simulator

An interactive cardiotocography (CTG) trainer for medical students on the
obstetrics and gynecology rotation. It renders a live, scrolling fetal heart
rate and uterine activity tracing in the style of a perinatal monitor, and
runs a three-step interpretation exercise: recognize the pattern, assign the
NICHD category, and choose the appropriate next step. When a correct
intervention is selected, the tracing responds and resolves toward baseline.

**Live demo:** <https://donovanianj.github.io/fhr-sim/> (runs in any browser, nothing to install).

![Screenshot](docs/screenshot.png)

> Educational tool for rotation practice only. Not a medical device and not for
> clinical use. The waveforms and physiology are simplified teaching
> approximations. Real intrauterine resuscitation is performed simultaneously,
> not as a single step, and real tracings do not resolve on the timescale shown
> here.

## Features

- Dual-channel display: fetal heart rate (30 to 240 bpm) and uterine activity
  (0 to 100 mmHg), scrolling at the standard 3 cm/min.
- Computed baseline and variability with the NICHD variability band labeled.
- Nine scenarios: Category I, early, late, and variable decelerations,
  bradycardia, tachycardia, sinusoidal pattern, prolonged deceleration, and
  fetal arrhythmia.
- Coupled physiology: an oxytocin control raises contraction frequency and can
  drive tachysystole with induced late decelerations.
- Three-step quiz (pattern, NICHD category, management) with the trace
  responding to a correct intervention.
- Caliper tool on either channel with a floating delta, interval, and trend
  readout.
- Hover readout that snaps to the trace on both channels.
- Severity-coded maternal vitals, an adjustable time multiplier (1x to 16x), a
  normal-range overlay, and an end-of-session performance report broken down by
  pattern.

## Getting started

Requires Node.js 18 or newer.

```bash
npm install
npm run dev
```

Open the local URL that Vite prints (typically http://localhost:5173).

## Build

```bash
npm run build
npm run preview
```

The production build is emitted to `dist/`.

## Tech

React 19 and Vite. The simulation and rendering live in `src/App.jsx`; the
tracing is drawn to a canvas and the waveform model is a set of parametric
generators.

## Disclaimer

This project is for education only. It does not provide medical advice and must
not be used for patient care or clinical decision-making. Management thresholds
and waveforms are simplified for teaching and may not reflect current
guidelines at your institution.

## License

MIT. See [LICENSE](LICENSE).
