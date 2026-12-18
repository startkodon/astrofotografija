'use strict';

/* Konstante za proračun mesečevih faza */
const SYNODIC_MONTH = 29.53058867; // srednji sinodički mesec u danima
const NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14, 0); // referentni mlad Mesec (6. jan 2000, 18:14 UTC)
const MS_PER_DAY = 86_400_000;

const STORAGE_KEY = 'astrodnevnik_sessions_v1';
const SEEDED_KEY = 'astrodnevnik_seeded_v1';
const NIGHT_MODE_KEY = 'astrodnevnik_night_mode_v1';

const TYPE_LABELS = {
  dso: 'Duboko nebo (DSO)',
  planetary: 'Planete / Mesec',
  widefield: 'Širokougaono',
  solar: 'Sunce',
  other: 'Ostalo'
};

const STATUS_LABELS = {
  planned: 'Planirano',
  completed: 'Završeno'
};

/* Stanje aplikacije */
let sessions = [];
let toastTimer = null;

/* Keširanje DOM elemenata */
const dom = {
  nightModeBtn: document.getElementById('night-mode-btn'),
  exportCsvBtn: document.getElementById('export-csv-btn'),
  exportJsonBtn: document.getElementById('export-json-btn'),

  statTotalSessions: document.getElementById('stat-total-sessions'),
  statPlanned: document.getElementById('stat-planned'),
  statCompleted: document.getElementById('stat-completed'),
  statTotalIntegration: document.getElementById('stat-total-integration'),
  statAvgBortle: document.getElementById('stat-avg-bortle'),

  form: document.getElementById('session-form'),
  formTitle: document.getElementById('form-title'),
  editId: document.getElementById('edit-id'),
  submitBtn: document.getElementById('submit-btn'),
  cancelEditBtn: document.getElementById('cancel-edit-btn'),

  sessionDate: document.getElementById('session-date'),
  sessionTime: document.getElementById('session-time'),
  targetName: document.getElementById('target-name'),
  targetType: document.getElementById('target-type'),
  sessionStatus: document.getElementById('session-status'),
  location: document.getElementById('location'),

  telescope: document.getElementById('telescope'),
  focalLength: document.getElementById('focal-length'),
  apertureF: document.getElementById('aperture-f'),
  camera: document.getElementById('camera'),
  mount: document.getElementById('mount'),
  filter: document.getElementById('filter'),

  exposureSec: document.getElementById('exposure-sec'),
  frameCount: document.getElementById('frame-count'),
  isoGain: document.getElementById('iso-gain'),
  calibrationFrames: document.getElementById('calibration-frames'),
  integrationPreview: document.getElementById('integration-preview'),

  bortleScale: document.getElementById('bortle-scale'),
  bortleValue: document.getElementById('bortle-value'),
  seeing: document.getElementById('seeing'),
  transparency: document.getElementById('transparency'),
  cloudCover: document.getElementById('cloud-cover'),
  temperature: document.getElementById('temperature'),
  notes: document.getElementById('notes'),

  moonDateLabel: document.getElementById('moon-date-label'),
  moonSvgContainer: document.getElementById('moon-svg-container'),
  moonPhaseName: document.getElementById('moon-phase-name'),
  moonIllumination: document.getElementById('moon-illumination'),
  moonAge: document.getElementById('moon-age'),
  moonNextNew: document.getElementById('moon-next-new'),
  moonNextFull: document.getElementById('moon-next-full'),
  moonRecommendation: document.getElementById('moon-recommendation'),

  searchInput: document.getElementById('search-input'),
  filterStatus: document.getElementById('filter-status'),
  filterType: document.getElementById('filter-type'),
  clearAllBtn: document.getElementById('clear-all-btn'),
  sessionsList: document.getElementById('sessions-list'),

  toast: document.getElementById('toast')
};

/* =========================================================
   1. Proračun mesečeve faze i preporuke za astrofotografiju
   ========================================================= */

/**
 * Parsira datum (YYYY-MM-DD) i vreme (HH:mm) u lokalni Date objekat.
 */
function parseLocalDateTime(dateStr, timeStr = '22:00') {
  if (!dateStr) return new Date();
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = (timeStr || '22:00').split(':').map(Number);
  return new Date(year, (month || 1) - 1, day || 1, hour || 0, minute || 0, 0);
}

/**
 * Matematički proračun faze Meseca za prosleđeni Date objekat.
 * Vraća starost u danima, normalizovanu fazu [0, 1), procenat osvetljenosti,
 * naziv faze, dane do sledećeg mladog/punog Meseca i savet za snimanje.
 */
function calculateMoonPhase(dateObj) {
  const daysSinceEpoch = (dateObj.getTime() - NEW_MOON_EPOCH_MS) / MS_PER_DAY;
  // Pozitivan ostatak za bilo koji datum (i pre 2000. godine)
  const age = ((daysSinceEpoch % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const phase = age / SYNODIC_MONTH; // 0 = mlad, 0.25 = prva četvrt, 0.5 = pun, 0.75 = poslednja četvrt
  const illumination = (1 - Math.cos(2 * Math.PI * phase)) / 2;

  let name = '';
  if (phase < 0.0625 || phase >= 0.9375) {
    name = 'Mlad mesec';
  } else if (phase < 0.1875) {
    name = 'Rastući srp';
  } else if (phase < 0.3125) {
    name = 'Prva četvrt';
  } else if (phase < 0.4375) {
    name = 'Rastući ispupčeni';
  } else if (phase < 0.5625) {
    name = 'Pun mesec';
  } else if (phase < 0.6875) {
    name = 'Opadajući ispupčeni';
  } else if (phase < 0.8125) {
    name = 'Poslednja četvrt';
  } else {
    name = 'Opadajući srp';
  }

  const daysToNew = SYNODIC_MONTH - age;
  const daysToFull = phase <= 0.5
    ? (0.5 - phase) * SYNODIC_MONTH
    : (1.5 - phase) * SYNODIC_MONTH;

  const pct = illumination * 100;
  let recommendation = '';
  if (pct <= 15) {
    recommendation = 'Idealni uslovi za tamno nebo: širokopojasne galaksije, tamne magline, Mlečni put i LRGB snimanje.';
  } else if (pct <= 45) {
    recommendation = 'Dobro za galaksije i refleksione magline u delu noći kada je Mesec nisko ili ispod horizonta.';
  } else if (pct <= 75) {
    recommendation = 'Umeren sjaj Meseca: preporučuju se uskopojasni filteri (H-alpha / O-III / S-II), zvezdana jata ili snimanje terminatora Meseca.';
  } else {
    recommendation = 'Veoma sjajno nebo: idealno za planete, lunarnu astrofotografiju i jak uskopojasni rad (H-alpha) dalje od Meseca.';
  }

  return {
    age,
    phase,
    illumination,
    illuminationPct: pct,
    name,
    daysToNew,
    daysToFull,
    recommendation
  };
}

/**
 * Dinamički kreira SVG kod diska Meseca za severnu hemisferu.
 * Koristi eliptični luk za terminator (rx = |cos(2πp)| * r).
 */
function buildMoonSvg(phase, size = 156, uid = 'hero') {
  const cx = 60;
  const cy = 60;
  const r = 46;
  const illumination = (1 - Math.cos(2 * Math.PI * phase)) / 2;

  const clipId = `moon-clip-${uid}`;
  const shadeId = `moon-shade-${uid}`;

  let litMarkup = '';
  if (illumination > 0.996) {
    litMarkup = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--moon-lit)" />`;
  } else if (illumination >= 0.004) {
    const cosTheta = Math.cos(2 * Math.PI * phase);
    const rx = Math.abs(cosTheta) * r;
    const isWaxing = phase <= 0.5;

    // Spoljašnji luk (12h -> 6h): za rastući desna polovina (sweep=1), za opadajući leva (sweep=0)
    const outerSweep = isWaxing ? 1 : 0;

    // Povratni luk terminatora (6h -> 12h): sweep=0 ide udesno, sweep=1 ide ulevo
    const terminatorSweep = isWaxing
      ? (cosTheta >= 0 ? 0 : 1)
      : (cosTheta >= 0 ? 1 : 0);

    const returnArc = rx < 0.05
      ? `L ${cx} ${cy - r}`
      : `A ${rx.toFixed(2)} ${r} 0 0 ${terminatorSweep} ${cx} ${cy - r}`;

    const pathD = [
      `M ${cx} ${cy - r}`,
      `A ${r} ${r} 0 0 ${outerSweep} ${cx} ${cy + r}`,
      returnArc,
      'Z'
    ].join(' ');

    litMarkup = `<path d="${pathD}" fill="var(--moon-lit)" />`;
  }

  return `
    <svg xmlns="http://www.w3.org/2000/svg"
         viewBox="0 0 120 120"
         width="${size}"
         height="${size}"
         aria-hidden="true">
      <defs>
        <clipPath id="${clipId}">
          <circle cx="${cx}" cy="${cy}" r="${r}" />
        </clipPath>
        <radialGradient id="${shadeId}" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.14" />
          <stop offset="70%" stop-color="#000000" stop-opacity="0" />
          <stop offset="100%" stop-color="#000000" stop-opacity="0.34" />
        </radialGradient>
      </defs>

      <!-- Neosvetljeni disk -->
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--moon-dark)" stroke="var(--border-strong)" stroke-width="1.2" />

      <!-- Osvetljeni deo + tekstura mora i kratera -->
      <g clip-path="url(#${clipId})">
        ${litMarkup}

        <!-- Suptilna lunarna mora -->
        <g fill="#475569" fill-opacity="0.18">
          <ellipse cx="47" cy="46" rx="13" ry="10" transform="rotate(-18 47 46)" />
          <ellipse cx="66" cy="42" rx="9" ry="7" />
          <ellipse cx="72" cy="56" rx="11" ry="8" transform="rotate(20 72 56)" />
          <ellipse cx="52" cy="65" rx="8" ry="6" />
          <circle cx="40" cy="58" r="5" />
          <circle cx="62" cy="78" r="4" />
        </g>

        <!-- Sferno senčenje -->
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${shadeId})" />
      </g>
    </svg>
  `;
}

function updateMoonPanel() {
  const dateObj = parseLocalDateTime(dom.sessionDate.value, dom.sessionTime.value);
  const info = calculateMoonPhase(dateObj);

  dom.moonDateLabel.textContent = formatDisplayDate(dateObj);
  dom.moonSvgContainer.innerHTML = buildMoonSvg(info.phase, 170, 'hero');
  dom.moonSvgContainer.setAttribute(
    'aria-label',
    `${info.name}, osvetljenost ${info.illuminationPct.toFixed(1)}%`
  );
  dom.moonPhaseName.textContent = info.name;
  dom.moonIllumination.textContent = `${info.illuminationPct.toFixed(1)}%`;
  dom.moonAge.textContent = `${info.age.toFixed(1)} d`;
  dom.moonNextNew.textContent = `${info.daysToNew.toFixed(1)} d`;
  dom.moonNextFull.textContent = `${info.daysToFull.toFixed(1)} d`;
  dom.moonRecommendation.textContent = info.recommendation;
}

/* =========================================================
   2. Pomoćne funkcije za formatiranje i bezbednost
   ========================================================= */

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;

  const parts = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0 || h > 0) parts.push(`${m}m`);
  parts.push(`${s}s`);
  return parts.join(' ');
}

function formatDisplayDate(dateObj) {
  return dateObj.toLocaleDateString('sr-Latn-RS', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

function getCurrentLocalDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('visible'), 2600);
}

function updateIntegrationPreview() {
  const exp = parseFloat(dom.exposureSec.value) || 0;
  const count = parseInt(dom.frameCount.value, 10) || 0;
  dom.integrationPreview.textContent = formatDuration(exp * count);
}

function updateBortleLabel() {
  dom.bortleValue.textContent = `Klasa ${dom.bortleScale.value}`;
}

/* =========================================================
   3. Rad sa localStorage i primerima
   ========================================================= */

function createSeedSessions() {
  return [
    {
      id: 'seed-1',
      date: '2026-12-09',
      time: '21:30',
      targetName: 'M31 Galaksija Andromeda (primer)',
      targetType: 'dso',
      status: 'completed',
      location: 'Fruška gora',
      telescope: 'Askar FRA400',
      focalLength: '400',
      apertureF: '5.6',
      camera: 'ZWO ASI533MC Pro',
      mount: 'Sky-Watcher EQ6-R Pro',
      filter: 'UV/IR Cut',
      exposureSec: 180,
      frameCount: 55,
      isoGain: 'Gain 100',
      calibrationFrames: '30D / 40F / 50B',
      bortle: 4,
      seeing: 4,
      transparency: 4,
      cloudCover: 0,
      temperature: 1,
      notes: 'Odlična providnost oko mladog Meseca, bez rose na sočivu.'
    },
    {
      id: 'seed-2',
      date: '2026-12-24',
      time: '20:00',
      targetName: 'Krater Tycho i Plato (primer)',
      targetType: 'planetary',
      status: 'planned',
      location: 'Balkon, Beograd',
      telescope: 'Celestron NexStar 8SE',
      focalLength: '2032',
      apertureF: '10',
      camera: 'ZWO ASI224MC',
      mount: 'Alt-Az GoTo',
      filter: 'IR-Pass 685nm',
      exposureSec: 0.015,
      frameCount: 3000,
      isoGain: 'Gain 250',
      calibrationFrames: 'Nije potrebno',
      bortle: 8,
      seeing: 3,
      transparency: 3,
      cloudCover: 15,
      temperature: 3,
      notes: 'Lucky imaging sesija tokom punog decembarskog Meseca.'
    }
  ];
}

function loadSessions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      sessions = Array.isArray(parsed) ? parsed : [];
    } else if (!localStorage.getItem(SEEDED_KEY)) {
      sessions = createSeedSessions();
      localStorage.setItem(SEEDED_KEY, '1');
      saveSessions();
    }
  } catch {
    sessions = [];
  }
}

function saveSessions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

function restoreNightMode() {
  const active = localStorage.getItem(NIGHT_MODE_KEY) === '1';
  document.body.classList.toggle('night-vision', active);
  dom.nightModeBtn.setAttribute('aria-pressed', String(active));
}

/* =========================================================
   4. Renderovanje statistike i kartica sesija
   ========================================================= */

function renderStats() {
  const total = sessions.length;
  const planned = sessions.filter((s) => s.status === 'planned').length;
  const completed = sessions.filter((s) => s.status === 'completed').length;

  const totalSeconds = sessions
    .filter((s) => s.status === 'completed')
    .reduce((sum, s) => sum + (Number(s.exposureSec) || 0) * (Number(s.frameCount) || 0), 0);

  const avgBortle = total > 0
    ? (sessions.reduce((sum, s) => sum + (Number(s.bortle) || 0), 0) / total).toFixed(1)
    : '—';

  dom.statTotalSessions.textContent = String(total);
  dom.statPlanned.textContent = String(planned);
  dom.statCompleted.textContent = String(completed);
  dom.statTotalIntegration.textContent = formatDuration(totalSeconds);
  dom.statAvgBortle.textContent = avgBortle;
}

function getFilteredSessions() {
  const query = dom.searchInput.value.trim().toLowerCase();
  const statusFilter = dom.filterStatus.value;
  const typeFilter = dom.filterType.value;

  return sessions
    .filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (typeFilter !== 'all' && s.targetType !== typeFilter) return false;
      if (query) {
        const haystack = [
          s.targetName,
          s.location,
          s.telescope,
          s.camera,
          s.mount,
          s.filter,
          s.notes
        ].join(' ').toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dateA = parseLocalDateTime(a.date, a.time).getTime();
      const dateB = parseLocalDateTime(b.date, b.time).getTime();
      return dateB - dateA;
    });
}

function renderSessions() {
  renderStats();
  const list = getFilteredSessions();

  if (list.length === 0) {
    dom.sessionsList.innerHTML = `
      <div class="empty-state">
        <p>${sessions.length === 0 ? 'Još nema unetih sesija. Popuni formu iznad za prvu objavu.' : 'Nijedna sesija ne odgovara aktivnim filterima.'}</p>
      </div>
    `;
    return;
  }

  dom.sessionsList.innerHTML = list.map((s) => {
    const dt = parseLocalDateTime(s.date, s.time);
    const moon = calculateMoonPhase(dt);
    const totalSec = (Number(s.exposureSec) || 0) * (Number(s.frameCount) || 0);
    const opticsParts = [];
    if (s.telescope) opticsParts.push(s.telescope);
    if (s.focalLength) opticsParts.push(`${s.focalLength}mm`);
    if (s.apertureF) opticsParts.push(`f/${s.apertureF}`);
    const opticsText = opticsParts.length ? opticsParts.join(' · ') : '—';

    const statusClass = s.status === 'completed' ? 'pill-completed' : 'pill-planned';
    const expDisplay = `${s.frameCount} × ${s.exposureSec}s (${formatDuration(totalSec)})`;

    return `
      <article class="session-card" data-id="${escapeHtml(s.id)}">
        <div class="session-card-top">
          <div>
            <h3 class="session-target">${escapeHtml(s.targetName)}</h3>
            <div class="session-meta">
              ${escapeHtml(formatDisplayDate(dt))} u ${escapeHtml(s.time || '—')}
              ${s.location ? ` · ${escapeHtml(s.location)}` : ''}
            </div>
          </div>
          <div class="session-moon-mini" title="${escapeHtml(moon.name)}">
            ${buildMoonSvg(moon.phase, 46, `card-${escapeHtml(s.id)}`)}
            <span>${moon.illuminationPct.toFixed(0)}%</span>
          </div>
        </div>

        <div class="pill-row">
          <span class="pill ${statusClass}">${escapeHtml(STATUS_LABELS[s.status] || s.status)}</span>
          <span class="pill">${escapeHtml(TYPE_LABELS[s.targetType] || s.targetType)}</span>
          <span class="pill">Bortle ${escapeHtml(s.bortle)}</span>
          <span class="pill">${escapeHtml(moon.name)}</span>
        </div>

        <dl class="session-specs">
          <div>
            <dt>Optika</dt>
            <dd>${escapeHtml(opticsText)}</dd>
          </div>
          <div>
            <dt>Kamera</dt>
            <dd>${escapeHtml(s.camera || '—')}</dd>
          </div>
          <div>
            <dt>Ekspozicija / integracija</dt>
            <dd>${escapeHtml(expDisplay)}</dd>
          </div>
          <div>
            <dt>ISO / Gain · Filter</dt>
            <dd>${escapeHtml([s.isoGain, s.filter].filter(Boolean).join(' · ') || '—')}</dd>
          </div>
          <div>
            <dt>Montaža</dt>
            <dd>${escapeHtml(s.mount || '—')}</dd>
          </div>
          <div>
            <dt>Uslovi</dt>
            <dd>Seeing ${escapeHtml(s.seeing)}/5 · Transp. ${escapeHtml(s.transparency)}/5 · ${escapeHtml(s.cloudCover)}% obl. · ${escapeHtml(s.temperature)}°C</dd>
          </div>
        </dl>

        ${s.calibrationFrames ? `<div class="session-meta">Kalibracija: ${escapeHtml(s.calibrationFrames)}</div>` : ''}
        ${s.notes ? `<p class="session-notes">${escapeHtml(s.notes)}</p>` : ''}

        <div class="session-actions">
          <button type="button" class="btn btn-ghost" data-action="edit" data-id="${escapeHtml(s.id)}">Izmeni</button>
          <button type="button" class="btn btn-ghost" data-action="toggle-status" data-id="${escapeHtml(s.id)}">
            ${s.status === 'completed' ? 'Vrati u plan' : 'Označi završeno'}
          </button>
          <button type="button" class="btn btn-danger-ghost" data-action="delete" data-id="${escapeHtml(s.id)}">Obriši</button>
        </div>
      </article>
    `;
  }).join('');
}

/* =========================================================
   5. CRUD operacije nad formom
   ========================================================= */

function resetForm() {
  dom.form.reset();
  dom.editId.value = '';
  dom.sessionDate.value = getCurrentLocalDateString();
  dom.sessionTime.value = '22:00';
  dom.exposureSec.value = '120';
  dom.frameCount.value = '60';
  dom.bortleScale.value = '4';
  dom.seeing.value = '3';
  dom.transparency.value = '4';
  dom.cloudCover.value = '5';
  dom.temperature.value = '2';

  dom.formTitle.textContent = 'Nova sesija snimanja';
  dom.submitBtn.textContent = 'Sačuvaj sesiju u dnevnik';
  dom.cancelEditBtn.classList.add('hidden');

  updateBortleLabel();
  updateIntegrationPreview();
  updateMoonPanel();
}

function loadSessionIntoForm(session) {
  dom.editId.value = session.id;
  dom.sessionDate.value = session.date;
  dom.sessionTime.value = session.time || '22:00';
  dom.targetName.value = session.targetName;
  dom.targetType.value = session.targetType;
  dom.sessionStatus.value = session.status;
  dom.location.value = session.location || '';
  dom.telescope.value = session.telescope || '';
  dom.focalLength.value = session.focalLength || '';
  dom.apertureF.value = session.apertureF || '';
  dom.camera.value = session.camera || '';
  dom.mount.value = session.mount || '';
  dom.filter.value = session.filter || '';
  dom.exposureSec.value = session.exposureSec;
  dom.frameCount.value = session.frameCount;
  dom.isoGain.value = session.isoGain || '';
  dom.calibrationFrames.value = session.calibrationFrames || '';
  dom.bortleScale.value = session.bortle;
  dom.seeing.value = session.seeing;
  dom.transparency.value = session.transparency;
  dom.cloudCover.value = session.cloudCover;
  dom.temperature.value = session.temperature;
  dom.notes.value = session.notes || '';

  dom.formTitle.textContent = 'Izmena sesije';
  dom.submitBtn.textContent = 'Sačuvaj izmene';
  dom.cancelEditBtn.classList.remove('hidden');

  updateBortleLabel();
  updateIntegrationPreview();
  updateMoonPanel();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function handleFormSubmit(event) {
  event.preventDefault();

  const existingId = dom.editId.value.trim();
  const newEntry = {
    id: existingId || (crypto.randomUUID ? crypto.randomUUID() : `s-${Date.now()}`),
    date: dom.sessionDate.value,
    time: dom.sessionTime.value || '22:00',
    targetName: dom.targetName.value.trim(),
    targetType: dom.targetType.value,
    status: dom.sessionStatus.value,
    location: dom.location.value.trim(),
    telescope: dom.telescope.value.trim(),
    focalLength: dom.focalLength.value.trim(),
    apertureF: dom.apertureF.value.trim(),
    camera: dom.camera.value.trim(),
    mount: dom.mount.value.trim(),
    filter: dom.filter.value.trim(),
    exposureSec: parseFloat(dom.exposureSec.value) || 0,
    frameCount: parseInt(dom.frameCount.value, 10) || 1,
    isoGain: dom.isoGain.value.trim(),
    calibrationFrames: dom.calibrationFrames.value.trim(),
    bortle: parseInt(dom.bortleScale.value, 10) || 4,
    seeing: parseInt(dom.seeing.value, 10) || 3,
    transparency: parseInt(dom.transparency.value, 10) || 3,
    cloudCover: parseInt(dom.cloudCover.value, 10) || 0,
    temperature: parseFloat(dom.temperature.value) || 0,
    notes: dom.notes.value.trim()
  };

  if (existingId) {
    sessions = sessions.map((item) => (item.id === existingId ? newEntry : item));
    showToast('Sesija je ažurirana.');
  } else {
    sessions.unshift(newEntry);
    showToast('Sesija je sačuvana u dnevnik.');
  }

  saveSessions();
  renderSessions();
  resetForm();
}

/* =========================================================
   6. Izvoz podataka (JSON / CSV)
   ========================================================= */

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function exportJson() {
  if (sessions.length === 0) {
    showToast('Nema sesija za izvoz.');
    return;
  }
  const stamp = getCurrentLocalDateString();
  triggerDownload(
    `astrodnevnik-${stamp}.json`,
    JSON.stringify(sessions, null, 2),
    'application/json'
  );
  showToast('JSON fajl je preuzet.');
}

function csvCell(value) {
  const text = String(value ?? '').replace(/"/g, '""');
  return `"${text}"`;
}

function exportCsv() {
  if (sessions.length === 0) {
    showToast('Nema sesija za izvoz.');
    return;
  }
  const headers = [
    'Datum', 'Vreme', 'Objekat', 'Tip', 'Status', 'Lokacija',
    'Teleskop', 'Zizna daljina (mm)', 'f-broj', 'Kamera', 'Montaza', 'Filter',
    'Ekspozicija (s)', 'Broj frejmova', 'Ukupna integracija (s)', 'ISO/Gain',
    'Kalibracija', 'Bortle', 'Seeing', 'Transparentnost', 'Oblacnost (%)',
    'Temperatura (C)', 'Faza Meseca', 'Osvetljenost (%)', 'Beleske'
  ];

  const rows = sessions.map((s) => {
    const dt = parseLocalDateTime(s.date, s.time);
    const moon = calculateMoonPhase(dt);
    const totalSec = (Number(s.exposureSec) || 0) * (Number(s.frameCount) || 0);
    return [
      s.date, s.time, s.targetName, TYPE_LABELS[s.targetType] || s.targetType,
      STATUS_LABELS[s.status] || s.status, s.location, s.telescope, s.focalLength,
      s.apertureF, s.camera, s.mount, s.filter, s.exposureSec, s.frameCount,
      totalSec.toFixed(2), s.isoGain, s.calibrationFrames, s.bortle, s.seeing,
      s.transparency, s.cloudCover, s.temperature, moon.name,
      moon.illuminationPct.toFixed(1), s.notes
    ].map(csvCell).join(',');
  });

  const csvContent = '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\n');
  const stamp = getCurrentLocalDateString();
  triggerDownload(`astrodnevnik-${stamp}.csv`, csvContent, 'text/csv;charset=utf-8;');
  showToast('CSV fajl je preuzet.');
}

/* =========================================================
   7. Povezivanje događaja i inicijalizacija
   ========================================================= */

function bindEvents() {
  dom.sessionDate.addEventListener('change', updateMoonPanel);
  dom.sessionDate.addEventListener('input', updateMoonPanel);
  dom.sessionTime.addEventListener('change', updateMoonPanel);

  dom.exposureSec.addEventListener('input', updateIntegrationPreview);
  dom.frameCount.addEventListener('input', updateIntegrationPreview);
  dom.bortleScale.addEventListener('input', updateBortleLabel);

  dom.form.addEventListener('submit', handleFormSubmit);
  dom.cancelEditBtn.addEventListener('click', resetForm);

  dom.searchInput.addEventListener('input', renderSessions);
  dom.filterStatus.addEventListener('change', renderSessions);
  dom.filterType.addEventListener('change', renderSessions);

  dom.sessionsList.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;
    const target = sessions.find((s) => s.id === id);
    if (!target) return;

    if (action === 'edit') {
      loadSessionIntoForm(target);
    } else if (action === 'toggle-status') {
      target.status = target.status === 'completed' ? 'planned' : 'completed';
      saveSessions();
      renderSessions();
      showToast('Status sesije je promenjen.');
    } else if (action === 'delete') {
      if (!confirm(`Obrisati sesiju "${target.targetName}"?`)) return;
      sessions = sessions.filter((s) => s.id !== id);
      saveSessions();
      renderSessions();
      showToast('Sesija je obrisana.');
    }
  });

  dom.clearAllBtn.addEventListener('click', () => {
    if (sessions.length === 0) return;
    if (!confirm('Da li sigurno želiš da obrišeš sve sesije iz dnevnika?')) return;
    sessions = [];
    saveSessions();
    renderSessions();
    showToast('Dnevnik je ispražnjen.');
  });

  dom.nightModeBtn.addEventListener('click', () => {
    const active = document.body.classList.toggle('night-vision');
    dom.nightModeBtn.setAttribute('aria-pressed', String(active));
    localStorage.setItem(NIGHT_MODE_KEY, active ? '1' : '0');
  });

  dom.exportCsvBtn.addEventListener('click', exportCsv);
  dom.exportJsonBtn.addEventListener('click', exportJson);
}

function init() {
  restoreNightMode();
  loadSessions();
  resetForm();
  bindEvents();
  renderSessions();
}

init();