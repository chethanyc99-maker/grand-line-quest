const TUTORIAL_KEY = 'grandline_tutorial_done_v1';

/**
 * First-Time Welcome & Interactive Control Tutorial
 * - Shows once on first gameplay entry (persisted in localStorage, wrapped in try/catch)
 * - Highlights real DOM controls one at a time, advancing when the player performs the action
 * - Adapts instructions to touch vs. desktop using real bindings from Controls.js & main.js
 * - Every step includes Next and Skip buttons; Settings menu offers "Replay tutorial"
 * - Freezes match timer and blocks enemy damage while active
 */
export class TutorialManager {
  constructor({ onComplete } = {}) {
    this.onComplete = onComplete || null;
    this.mode = 'idle'; // 'idle' | 'welcome' | 'steps'
    this.stepIndex = 0;
    this.usedSkill1 = false;
    this.usedSkill2 = false;
    this.moveAccum = 0;
    this.runAccum = 0;
    this.highlightedEls = [];

    this.elWelcome = document.getElementById('tutorial-welcome');
    this.elBtnTeach = document.getElementById('btn-tutorial-teach');
    this.elBtnWelcomeSkip = document.getElementById('btn-tutorial-welcome-skip');

    this.elStepCard = document.getElementById('tutorial-step-card');
    this.elStepBadge = document.getElementById('tutorial-step-badge');
    this.elStepTitle = document.getElementById('tutorial-step-title');
    this.elStepBody = document.getElementById('tutorial-step-body');
    this.elBtnNext = document.getElementById('btn-tutorial-next');
    this.elBtnSkip = document.getElementById('btn-tutorial-skip');

    this.steps = [
      {
        id: 'move',
        title: 'Move Your Character',
        targets: ['#joystick-zone'],
        desktop: 'Use WASD or Arrow Keys to move around the island.',
        touch: 'Drag the virtual joystick in the bottom-left to move.'
      },
      {
        id: 'run',
        title: 'Run Faster',
        targets: ['#btn-run'],
        desktop: 'Hold R while moving to sprint across the arena.',
        touch: 'Hold the RUN button while dragging the joystick.'
      },
      {
        id: 'attack',
        title: 'Attack Combo',
        targets: ['#btn-attack'],
        desktop: 'Press J or Left-Click the arena (or click the fist button) to punch.',
        touch: 'Tap the big Fist button in the bottom-right to attack.'
      },
      {
        id: 'dodge',
        title: 'Dodge Attacks',
        targets: ['#btn-dodge'],
        desktop: 'Press Shift or Space (or click DODGE) to dash with brief invincibility.',
        touch: 'Tap the DODGE button to dash through incoming attacks.'
      },
      {
        id: 'skills',
        title: 'Use Red Hawk & Gatling',
        targets: ['#btn-skill1', '#btn-skill2'],
        desktop: 'Press K for Red Hawk AND L for Hawk Gatling.',
        touch: 'Tap both the RED HAWK and GATLING skill orbs.'
      },
      {
        id: 'map',
        title: 'Open the Sea Map',
        targets: ['#btn-open-map'],
        desktop: 'Click the Sea Map button in the top-right to travel across seasons.',
        touch: 'Tap the Sea Map button in the top-right to travel across seasons.'
      }
    ];

    this._bindEvents();
  }

  _bindEvents() {
    this.elBtnTeach?.addEventListener('click', () => this.startSteps());
    this.elBtnWelcomeSkip?.addEventListener('click', () => this.skipOrFinish());
    this.elBtnNext?.addEventListener('click', () => this.nextStep());
    this.elBtnSkip?.addEventListener('click', () => this.skipOrFinish());
  }

  _isTouchDevice() {
    try {
      return (
        window.matchMedia?.('(pointer: coarse)').matches ||
        (navigator.maxTouchPoints && navigator.maxTouchPoints > 0)
      );
    } catch {
      return false;
    }
  }

  hasCompleted() {
    try {
      return localStorage.getItem(TUTORIAL_KEY) === '1';
    } catch {
      return false;
    }
  }

  _saveCompleted() {
    try {
      localStorage.setItem(TUTORIAL_KEY, '1');
    } catch {
      // ignore storage errors (private mode / blocked storage)
    }
  }

  isActive() {
    return this.mode === 'welcome' || this.mode === 'steps';
  }

  maybeShowFirstTime() {
    if (this.hasCompleted()) return false;
    this.showWelcome();
    return true;
  }

  replay() {
    this.showWelcome();
  }

  showWelcome() {
    this._clearHighlights();
    this.mode = 'welcome';
    this.stepIndex = 0;
    this.usedSkill1 = false;
    this.usedSkill2 = false;
    this.moveAccum = 0;
    this.runAccum = 0;
    this.elStepCard?.classList.add('hidden');
    this.elWelcome?.classList.remove('hidden');
  }

  startSteps() {
    this.mode = 'steps';
    this.stepIndex = 0;
    this.usedSkill1 = false;
    this.usedSkill2 = false;
    this.moveAccum = 0;
    this.runAccum = 0;
    this.elWelcome?.classList.add('hidden');
    this._renderStep();
  }

  nextStep() {
    if (this.mode !== 'steps') return;
    if (this.stepIndex + 1 >= this.steps.length) {
      this.skipOrFinish();
      return;
    }
    this.stepIndex++;
    this._renderStep();
  }

  skipOrFinish() {
    this._clearHighlights();
    this.mode = 'idle';
    this.elWelcome?.classList.add('hidden');
    this.elStepCard?.classList.add('hidden');
    this._saveCompleted();
    this.onComplete?.();
  }

  _clearHighlights() {
    for (const el of this.highlightedEls) {
      el.classList.remove('tutorial-highlight');
    }
    this.highlightedEls = [];
  }

  _renderStep() {
    this._clearHighlights();
    const step = this.steps[this.stepIndex];
    if (!step) {
      this.skipOrFinish();
      return;
    }

    const isTouch = this._isTouchDevice();
    if (this.elStepBadge) {
      this.elStepBadge.textContent = `STEP ${this.stepIndex + 1} / ${this.steps.length}`;
    }
    if (this.elStepTitle) this.elStepTitle.textContent = step.title;
    if (this.elStepBody) {
      let text = isTouch ? step.touch : step.desktop;
      if (step.id === 'skills') {
        const s1 = this.usedSkill1 ? '✓ Red Hawk' : 'Red Hawk';
        const s2 = this.usedSkill2 ? '✓ Gatling' : 'Gatling';
        text = `${text} (${s1} • ${s2})`;
      }
      this.elStepBody.textContent = text;
    }
    if (this.elBtnNext) {
      this.elBtnNext.textContent = this.stepIndex + 1 === this.steps.length ? 'Finish' : 'Next';
    }

    for (const sel of step.targets) {
      const el = document.querySelector(sel);
      if (el) {
        el.classList.add('tutorial-highlight');
        this.highlightedEls.push(el);
      }
    }
    this.elStepCard?.classList.remove('hidden');
  }

  /**
   * Called each frame during ISLAND state to advance move / run steps.
   */
  update(dt, { isMoving, isRunning }) {
    if (this.mode !== 'steps') return;
    const step = this.steps[this.stepIndex];
    if (!step) return;

    if (step.id === 'move') {
      if (isMoving) {
        this.moveAccum += dt;
        if (this.moveAccum >= 0.28) this.nextStep();
      }
    } else if (step.id === 'run') {
      if (isMoving && isRunning) {
        this.runAccum += dt;
        if (this.runAccum >= 0.28) this.nextStep();
      }
    }
  }

  /**
   * Reports discrete player actions: 'attack' | 'dodge' | 'skill1' | 'skill2' | 'open_map'
   */
  reportAction(action) {
    if (this.mode !== 'steps') return;
    const step = this.steps[this.stepIndex];
    if (!step) return;

    if (step.id === 'attack' && action === 'attack') {
      this.nextStep();
    } else if (step.id === 'dodge' && action === 'dodge') {
      this.nextStep();
    } else if (step.id === 'skills' && (action === 'skill1' || action === 'skill2')) {
      if (action === 'skill1') this.usedSkill1 = true;
      if (action === 'skill2') this.usedSkill2 = true;
      if (this.usedSkill1 && this.usedSkill2) {
        this.nextStep();
      } else {
        this._renderStep();
      }
    } else if (step.id === 'map' && action === 'open_map') {
      this.skipOrFinish();
    }
  }
}
