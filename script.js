(() => {
  const STORAGE_KEY = 'kylia_sanctuary_state_v1';

  const defaultState = {
    lovedConfirmed: false,
    noCount: 0,
    picUnlocked: false,
    picCaption: '',
    matrixSolved: false,
    memorySolved: false,
    mirrorAnswers: {}
  };

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return { ...defaultState, ...(saved || {}) };
    } catch {
      return { ...defaultState };
    }
  }

  const state = loadState();
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
  }

  const toastEl = document.getElementById('toast');
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  // Web Audio API soft harmonic chime
  function playChime(freqs = [523.25, 659.25, 783.99]) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      freqs.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const start = ctx.currentTime + i * 0.09;
        osc.frequency.setValueAtTime(f, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.055, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.6);
      });
    } catch {}
  }

  // Ambient motes
  const motesLayer = document.getElementById('motes-layer');
  setInterval(() => {
    const m = document.createElement('span');
    m.className = 'mote';
    m.style.left = `${Math.random() * 100}%`;
    m.style.setProperty('--mx', `${(Math.random() - 0.5) * 90}px`);
    const dur = 9 + Math.random() * 7;
    m.style.animationDuration = `${dur}s`;
    motesLayer.appendChild(m);
    setTimeout(() => m.remove(), dur * 1000);
  }, 1100);

  // Navigation & Locks
  const navPills = Array.from(document.querySelectorAll('.nav-pill'));
  const views = {
    gate: document.getElementById('view-gate'),
    gallery: document.getElementById('view-gallery'),
    picdrop: document.getElementById('view-picdrop'),
    vault: document.getElementById('view-vault')
  };

  function syncLocks() {
    const galleryBtn = document.querySelector('.nav-pill[data-view="gallery"]');
    const picBtn = document.querySelector('.nav-pill[data-view="picdrop"]');
    const vaultBtn = document.querySelector('.nav-pill[data-view="vault"]');
    galleryBtn.disabled = !state.lovedConfirmed;
    picBtn.disabled = !state.lovedConfirmed;
    vaultBtn.disabled = !(state.lovedConfirmed && state.picUnlocked);
  }

  function showView(name) {
    if (name !== 'gate' && !state.lovedConfirmed) {
      showToast('Answer the opening question first.');
      return;
    }
    if (name === 'vault' && !state.picUnlocked) {
      showToast('Drop your lovely pic first to unlock the vault.');
      return;
    }
    Object.values(views).forEach(v => v.classList.remove('active'));
    views[name].classList.add('active');
    navPills.forEach(p => p.classList.toggle('active', p.dataset.view === name));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  navPills.forEach(pill => pill.addEventListener('click', () => showView(pill.dataset.view)));

  // 1. Opening Love Gate
  const btnYes = document.getElementById('btn-yes');
  const btnNo = document.getElementById('btn-no');
  const gateStatus = document.getElementById('gate-status');
  const teaseLines = [
    'Quietly reconsidering…',
    'The sanctuary prefers certainty.',
    'Still waiting on your real answer.',
    'Almost out of room to hesitate.'
  ];

  function updateGateVisuals() {
    const c = state.noCount;
    const yesScale = Math.min(1.42, 1 + c * 0.08);
    btnYes.style.transform = `scale(${yesScale})`;
    if (c >= 4) {
      btnNo.style.opacity = '0';
      btnNo.style.transform = 'scale(0.1)';
      setTimeout(() => { btnNo.classList.add('hidden'); }, 350);
      gateStatus.textContent = 'Only Yes remains.';
    } else if (c > 0) {
      const noScale = Math.max(0.45, 1 - c * 0.18);
      btnNo.style.opacity = `${Math.max(0.22, 1 - c * 0.22)}`;
      btnNo.style.transform = `scale(${noScale})`;
      gateStatus.textContent = teaseLines[(c - 1) % teaseLines.length];
    }
  }

  btnNo.addEventListener('click', () => {
    state.noCount += 1;
    saveState();
    playChime([392, 349.23]);
    updateGateVisuals();
  });

  btnYes.addEventListener('click', () => {
    state.lovedConfirmed = true;
    saveState();
    syncLocks();
    playChime([523.25, 659.25, 783.99, 1046.5]);
    showToast('Sanctuary unlocked for Kylia.');
    showView('gallery');
  });

  // 2. Gallery Manifest Loader (kylia1.jpg .. kyliaN.jpg)
  const polaroidRow = document.getElementById('polaroid-row');
  const galleryGrid = document.getElementById('gallery-grid');

  function makePhotoCard(item, isPolaroid = false) {
    const el = document.createElement('article');
    el.className = isPolaroid ? 'polaroid-card' : 'gallery-card';
    el.innerHTML = `
      <div class="${isPolaroid ? 'polaroid-media' : 'gallery-media'}">
        <img src="${item.path}" alt="${item.caption}" loading="lazy" />
        <div class="media-fallback hidden">
          <strong>${item.filename}</strong>
          <span>Place in ./photos/ or repo root</span>
        </div>
      </div>
      <div class="card-caption">${item.caption}</div>
      <div class="card-sub">${item.filename}</div>
    `;
    const img = el.querySelector('img');
    const fallback = el.querySelector('.media-fallback');
    img.addEventListener('error', () => {
      img.style.display = 'none';
      fallback.classList.remove('hidden');
    });
    return el;
  }

  async function loadGallery() {
    let manifest = null;
    try {
      const res = await fetch('gallery-manifest.json', { cache: 'no-store' });
      if (res.ok) manifest = await res.json();
    } catch {}

    const items = (manifest && Array.isArray(manifest.photos) && manifest.photos.length)
      ? manifest.photos
      : Array.from({ length: 6 }, (_, i) => ({
          index: i + 1,
          filename: `kylia${i + 1}.jpg`,
          path: `photos/kylia${i + 1}.jpg`,
          caption: `Frame 0${i + 1}`
        }));

    polaroidRow.innerHTML = '';
    galleryGrid.innerHTML = '';
    items.slice(0, 2).forEach(p => polaroidRow.appendChild(makePhotoCard(p, true)));
    items.forEach(p => galleryGrid.appendChild(makePhotoCard(p, false)));
  }

  // Audio Controls
  const audioEl = document.getElementById('kylia-audio');
  const btnToggle = document.getElementById('btn-audio-toggle');
  const btnMute = document.getElementById('btn-audio-mute');
  const seekEl = document.getElementById('audio-seek');
  const timeEl = document.getElementById('audio-time');
  const audioStatus = document.getElementById('audio-status');

  const fmt = (s) => (!Number.isFinite(s) ? '0:00' : `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`);

  btnToggle.addEventListener('click', async () => {
    if (audioEl.paused) {
      try {
        await audioEl.play();
        btnToggle.textContent = 'Pause';
        audioStatus.textContent = 'Playing kylia-song.mp3';
      } catch {
        audioStatus.textContent = 'Drop kylia-song.mp3 in the repo root to play.';
        showToast('Audio file not found yet.');
      }
    } else {
      audioEl.pause();
      btnToggle.textContent = 'Play';
    }
  });

  btnMute.addEventListener('click', () => {
    audioEl.muted = !audioEl.muted;
    btnMute.textContent = audioEl.muted ? 'Unmute' : 'Mute';
  });

  audioEl.addEventListener('timeupdate', () => {
    if (!audioEl.duration) return;
    seekEl.value = (audioEl.currentTime / audioEl.duration) * 100;
    timeEl.textContent = `${fmt(audioEl.currentTime)} / ${fmt(audioEl.duration)}`;
  });

  seekEl.addEventListener('input', () => {
    if (!audioEl.duration) return;
    audioEl.currentTime = (seekEl.value / 100) * audioEl.duration;
  });

  document.getElementById('go-picdrop').addEventListener('click', () => showView('picdrop'));

  // 3. Lovely Pic Drop
  const picInput = document.getElementById('pic-input');
  const previewWrap = document.getElementById('preview-wrap');
  const previewImg = document.getElementById('preview-img');
  const picCaption = document.getElementById('pic-caption');
  const picConfirmNote = document.getElementById('pic-confirm-note');
  const downloadNote = document.getElementById('btn-download-note');

  let currentObjectUrl = null;
  let selectedFileName = 'kylia-lovely-pic';

  function updateNoteBlob() {
    const text = [
      'Kylia Birthday Sanctuary — Confirmation Note',
      `Loved Gate: ${state.lovedConfirmed ? 'Confirmed' : 'Pending'}`,
      `Lovely Pic Selected: ${selectedFileName}`,
      `Caption: ${picCaption.value.trim() || '(none)'}`,
      `Timestamp: ${new Date().toISOString()}`
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    downloadNote.href = URL.createObjectURL(blob);
  }

  picInput.addEventListener('change', () => {
    const file = picInput.files && picInput.files[0];
    if (!file) return;
    if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = URL.createObjectURL(file);
    selectedFileName = file.name;
    previewImg.src = currentObjectUrl;
    previewWrap.classList.remove('hidden');
    playChime([587.33, 880]);
    updateNoteBlob();
  });

  picCaption.addEventListener('input', () => {
    state.picCaption = picCaption.value;
    saveState();
    updateNoteBlob();
  });

  document.getElementById('btn-unlock-vault').addEventListener('click', () => {
    state.picUnlocked = true;
    state.picCaption = picCaption.value.trim();
    saveState();
    syncLocks();
    playChime([523.25, 659.25, 783.99, 1046.5]);
    picConfirmNote.textContent = 'Mind Vault unlocked. Local preview stays only in your browser.';
    updateNoteBlob();
    showView('vault');
  });

  document.getElementById('btn-copy-summary').addEventListener('click', async () => {
    const summary = `Kylia Birthday Sanctuary: Lovely pic "${selectedFileName}" confirmed${state.picCaption ? ` — "${state.picCaption}"` : ''}.`;
    try {
      await navigator.clipboard.writeText(summary);
      showToast('Confirmation note copied.');
    } catch {
      showToast('Clipboard unavailable; use Download Note.');
    }
  });

  // 4. Psychological Games
  // Game 1: Pattern & Perception Matrix
  const matrixCells = ['◇', '○', '△', '○', '△', '◇', '△', '◇', '?'];
  const matrixGrid = document.getElementById('matrix-grid');
  const matrixChoices = document.getElementById('matrix-choices');
  const matrixFeedback = document.getElementById('matrix-feedback');
  let pickedGlyph = null;

  matrixCells.forEach((sym, i) => {
    const cell = document.createElement('div');
    cell.className = sym === '?' ? 'matrix-cell missing' : 'matrix-cell';
    cell.id = i === 8 ? 'matrix-answer-cell' : '';
    cell.textContent = sym;
    matrixGrid.appendChild(cell);
  });

  ['◇', '○', '△', '✦'].forEach(sym => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.textContent = sym;
    btn.addEventListener('click', () => {
      playChime([659.25]);
      pickedGlyph = sym;
      matrixChoices.querySelectorAll('.choice-btn').forEach(b => b.classList.toggle('active', b === btn));
      document.getElementById('matrix-answer-cell').textContent = sym;
      if (sym === '○') {
        state.matrixSolved = true;
        saveState();
        matrixFeedback.textContent = 'Exact symmetry—each row rotates the three motifs cleanly.';
      } else {
        matrixFeedback.textContent = 'Close—check which motif is missing from the third row.';
      }
    });
    matrixChoices.appendChild(btn);
  });

  // Game 2: Word & Memory Resonance
  const seqWords = ['Velvet', 'Solstice', 'Ember', 'Stillness', 'Horizon'];
  const wordStage = document.getElementById('word-stage');
  const wordChoices = document.getElementById('word-choices');
  const pickedStrip = document.getElementById('picked-strip');
  const wordFeedback = document.getElementById('word-feedback');
  let pickedOrder = [];

  function renderPicked() {
    pickedStrip.innerHTML = '';
    pickedOrder.forEach((w, idx) => {
      const chip = document.createElement('span');
      chip.className = 'seq-chip';
      chip.textContent = `${idx + 1}. ${w}`;
      pickedStrip.appendChild(chip);
    });
  }

  document.getElementById('btn-show-seq').addEventListener('click', () => {
    wordStage.innerHTML = '';
    seqWords.forEach((w, i) => {
      const chip = document.createElement('span');
      chip.className = 'seq-chip';
      chip.textContent = w;
      wordStage.appendChild(chip);
      setTimeout(() => {
        chip.classList.add('glow');
        playChime([440 + i * 55]);
        setTimeout(() => chip.classList.remove('glow'), 520);
      }, i * 620);
    });
  });

  [...seqWords].sort().forEach(w => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.textContent = w;
    btn.addEventListener('click', () => {
      if (pickedOrder.length >= seqWords.length) return;
      pickedOrder.push(w);
      playChime([587.33]);
      renderPicked();
    });
    wordChoices.appendChild(btn);
  });

  document.getElementById('btn-reset-seq').addEventListener('click', () => {
    pickedOrder = [];
    renderPicked();
    wordFeedback.textContent = '';
  });

  document.getElementById('btn-check-seq').addEventListener('click', () => {
    const match = seqWords.every((w, i) => pickedOrder[i] === w);
    if (match) {
      state.memorySolved = true;
      saveState();
      playChime([523.25, 783.99, 1046.5]);
      wordFeedback.textContent = 'Resonance complete—Velvet to Horizon in quiet harmony.';
    } else {
      wordFeedback.textContent = 'Not quite that sequence—reveal once more and try again.';
    }
  });

  // Game 3: Mirror Choices
  const mirrorPrompts = [
    { id: 'q1', q: 'Evening light', a: 'Candlelit stillness', arch: 'muse' },
    { id: 'q2', q: 'Unspoken rule', a: 'Read the room first', arch: 'strategist' },
    { id: 'q3', q: 'Next horizon', a: 'Warm coast at dawn', arch: 'wanderer' },
    { id: 'q4', q: 'Birthday gift', a: 'A handwritten archive', arch: 'muse' }
  ];
  const mirrorContainer = document.getElementById('mirror-questions');
  const archetypeBox = document.getElementById('archetype-box');

  const archetypes = {
    strategist: {
      title: 'Quiet Strategist',
      note: 'Happy birthday, Kylia. You notice every nuance before anyone else speaks—may this year give you space to rest without planning the next move.'
    },
    muse: {
      title: 'Velvet Muse',
      note: 'Happy birthday, Kylia. You turn ordinary rooms and fleeting glances into lasting memory—keep protecting your softness.'
    },
    wanderer: {
      title: 'Sunlit Wanderer',
      note: 'Happy birthday, Kylia. Wherever the map leads next, your calm curiosity makes the distance feel effortless.'
    }
  };

  function computeArchetype() {
    const vals = Object.values(state.mirrorAnswers);
    if (vals.length < mirrorPrompts.length) return;
    const tally = { strategist: 0, muse: 0, wanderer: 0 };
    vals.forEach(v => { tally[v] = (tally[v] || 0) + 1; });
    const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0];
    const info = archetypes[top];
    archetypeBox.classList.remove('hidden');
    archetypeBox.innerHTML = `<h4>${info.title}</h4><p>${info.note}</p>`;
  }

  mirrorPrompts.forEach(item => {
    const card = document.createElement('div');
    card.className = 'mirror-item';
    card.innerHTML = `<p>${item.q}</p>`;
    const options = [
      { label: item.a, arch: item.arch },
      { label: 'Calm observation', arch: 'strategist' },
      { label: 'Open road', arch: 'wanderer' }
    ];
    const row = document.createElement('div');
    row.className = 'choice-row';
    options.forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.textContent = opt.label;
      if (state.mirrorAnswers[item.id] === opt.arch) btn.classList.add('active');
      btn.addEventListener('click', () => {
        row.querySelectorAll('.choice-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.mirrorAnswers[item.id] = opt.arch;
        saveState();
        playChime([659.25, 783.99]);
        computeArchetype();
      });
      row.appendChild(btn);
    });
    card.appendChild(row);
    mirrorContainer.appendChild(card);
  });

  // Hydrate
  updateGateVisuals();
  syncLocks();
  loadGallery();
  computeArchetype();
  if (state.picCaption) picCaption.value = state.picCaption;
  if (state.lovedConfirmed) showView('gallery');
})();
