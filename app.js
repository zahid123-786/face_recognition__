/* Face Attendance Single-Page App
   - Sidebar navigation and section toggling
   - Dashboard with counts and chart
   - Live Face Register to capture descriptors
   - Face Attendance with recognition & marking
   - Student Details with history modal
   - Persistence via localStorage, seed via data/students.json
*/

// ---------------------------
// Constants & Utilities
// ---------------------------

const STORAGE_KEYS = {
  students: 'fa_students_v1',
  attendanceByDate: 'fa_attendance_by_date_v1' // { 'YYYY-MM-DD': [regNumber, ...] }
};

const SELECTORS = {
  views: '.view',
  navLinks: '.nav-link',
  presentCount: '#presentCount',
  absentCount: '#absentCount',
  totalCount: '#totalCount',
  attendanceChart: '#attendanceChart',
  modelStatus: '#modelStatus',
  // Attendance
  attendanceVideo: '#attendanceVideo',
  attendanceOverlay: '#attendanceOverlay',
  attendanceStatus: '#attendanceStatus',
  attendanceDetected: '#attendanceDetected',
  startAttendance: '#startAttendance',
  stopAttendance: '#stopAttendance',
  // Register
  registerVideo: '#registerVideo',
  registerOverlay: '#registerOverlay',
  registerForm: '#registerForm',
  registerStatus: '#registerStatus',
  startRegister: '#startRegister',
  stopRegister: '#stopRegister',
  // Students table & modal
  studentsTable: '#studentsTable tbody',
  historyModal: '#historyModal',
  closeModal: '#closeModal',
  modalTitle: '#modalTitle',
  modalBody: '#modalBody'
};

function $(sel, root = document) { return root.querySelector(sel); }
function $all(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

function getTodayKey() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function readLocalStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (e) {
    console.warn('readLocalStorage failed', e);
    return fallback;
  }
}

function writeLocalStorage(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { console.warn('writeLocalStorage failed', e); }
}

function createElement(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.entries(v).forEach(([dk, dv]) => el.dataset[dk] = dv);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  });
  children.forEach(c => el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
  return el;
}

// ---------------------------
// Data Model
// ---------------------------

/** Student shape
  { name: string, regNumber: string, classSection: string, embeddings: number[][] }
*/

let students = readLocalStorage(STORAGE_KEYS.students, []);
let attendanceByDate = readLocalStorage(STORAGE_KEYS.attendanceByDate, {}); // date -> [regNumber]

function ensureSeededStudents() {
  if (students && students.length) return Promise.resolve();
  return fetch('data/students.json')
    .then(r => r.json())
    .then(json => {
      students = json;
      writeLocalStorage(STORAGE_KEYS.students, students);
    })
    .catch(() => {
      // Fallback seed
      students = [
        { name: 'Alice Johnson', regNumber: 'REG1001', classSection: 'CS-A', embeddings: [] },
        { name: 'Bob Singh', regNumber: 'REG1002', classSection: 'CS-A', embeddings: [] },
        { name: 'Chen Li', regNumber: 'REG1003', classSection: 'CS-B', embeddings: [] }
      ];
      writeLocalStorage(STORAGE_KEYS.students, students);
    });
}

function getPresentToday() {
  const today = getTodayKey();
  return new Set(attendanceByDate[today] || []);
}

function markPresent(regNumber) {
  const today = getTodayKey();
  const arr = attendanceByDate[today] || [];
  if (!arr.includes(regNumber)) {
    arr.push(regNumber);
    attendanceByDate[today] = arr;
    writeLocalStorage(STORAGE_KEYS.attendanceByDate, attendanceByDate);
  }
}

function computeAttendancePercent(regNumber) {
  const days = Object.keys(attendanceByDate);
  if (days.length === 0) return 0;
  let present = 0;
  for (const d of days) {
    if ((attendanceByDate[d] || []).includes(regNumber)) present++;
  }
  return Math.round((present / days.length) * 100);
}

// ---------------------------
// UI: Navigation and Views
// ---------------------------

function showView(targetId) {
  $all(SELECTORS.views).forEach(v => v.classList.remove('visible'));
  const target = document.getElementById(targetId);
  if (target) target.classList.add('visible');
  $all(SELECTORS.navLinks).forEach(btn => btn.classList.toggle('active', btn.dataset.target === targetId));

  // Start/stop cameras contextually
  if (targetId === 'face-attendance') {
    stopRegisterCamera();
  } else if (targetId === 'live-register') {
    stopAttendanceCamera();
  } else {
    stopAttendanceCamera();
    stopRegisterCamera();
  }

  // Refresh dashboard and table when visiting
  if (targetId === 'dashboard') updateDashboard();
  if (targetId === 'student-details') renderStudentsTable();
}

function bindNavigation() {
  $all(SELECTORS.navLinks).forEach(btn => {
    btn.addEventListener('click', () => showView(btn.dataset.target));
  });
}

// ---------------------------
// Dashboard & Chart
// ---------------------------

let chartInstance = null;
// Plugin to render center text inside doughnut
const centerTextPlugin = {
  id: 'centerText',
  beforeDraw(chart, args, pluginOptions) {
    const meta = chart.getDatasetMeta(0);
    if (!meta || !meta.data || !meta.data[0]) return;
    const centerX = meta.data[0].x;
    const centerY = meta.data[0].y;
    const ctx = chart.ctx;
    const text = pluginOptions && pluginOptions.text ? pluginOptions.text : '';
    if (!text) return;
    ctx.save();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 16px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, centerX, centerY);
    ctx.restore();
  }
};

function updateDashboard() {
  const total = students.length;
  const presentSet = getPresentToday();
  const present = presentSet.size;
  const absent = Math.max(total - present, 0);
  const presentPct = total > 0 ? Math.round((present / total) * 100) : 0;

  $(SELECTORS.presentCount).textContent = String(present);
  $(SELECTORS.absentCount).textContent = String(absent);
  $(SELECTORS.totalCount).textContent = String(total);

  const ctx = $(SELECTORS.attendanceChart).getContext('2d');
  const data = {
    labels: ['Present', 'Absent'],
    datasets: [{
      label: 'Today',
      data: [present, absent],
      backgroundColor: ['#10b981', '#ef4444'],
      borderWidth: 0
    }]
  };

  if (chartInstance) {
    chartInstance.data = data;
    chartInstance.options.plugins.centerText = { text: `${presentPct}%` };
    chartInstance.update();
  } else {
    chartInstance = new Chart(ctx, {
      type: 'doughnut',
      data,
      options: {
        cutout: '60%',
        plugins: {
          legend: { labels: { color: '#cbd5e1' } },
          tooltip: {
            callbacks: {
              label: (context) => {
                const value = context.parsed;
                const totalVal = context.dataset.data.reduce((a, b) => a + b, 0);
                const pct = totalVal > 0 ? Math.round((value / totalVal) * 100) : 0;
                return `${context.label}: ${value} (${pct}%)`;
              }
            }
          },
          centerText: { text: `${presentPct}%` }
        },
        maintainAspectRatio: true
      },
      plugins: [centerTextPlugin]
    });
  }
}

// ---------------------------
// Face API: Model Loading & Helpers
// ---------------------------

let modelsLoaded = false;

// WebGL detection function
function checkWebGLSupport() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) {
      return { supported: false, reason: 'WebGL context not available' };
    }
    
    // Check for basic WebGL capabilities
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
      if (renderer && renderer.toLowerCase().includes('swiftshader')) {
        // Allow SwiftShader - it can work for face recognition
        return { supported: true, backend: 'swiftshader' };
      }
    }
    
    return { supported: true, backend: 'hardware' };
  } catch (e) {
    return { supported: false, reason: 'WebGL test failed: ' + e.message };
  }
}

async function loadModelsIfNeeded() {
  if (modelsLoaded) return true;
  const status = $(SELECTORS.modelStatus);
  
  // Check WebGL support first
  const webglCheck = checkWebGLSupport();
  if (!webglCheck.supported) {
    // Try to use CPU backend instead of failing completely
    try {
      status.textContent = 'Models: loading (CPU mode)…';
      status.className = 'badge warn';
      
      // Try CPU backend
      try {
        await faceapi.setDefaultBackend('cpu');
        console.log('CPU backend set successfully');
      } catch (backendError) {
        console.warn('Failed to set CPU backend, trying default:', backendError);
        // Continue with default backend
      }
      
      // Use CDN models instead of local files to avoid corruption issues
      const MODEL_URL = 'https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/weights';
      await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
      await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
      // Try to load landmark model, but don't fail if it's missing
      try {
        await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
      } catch (landmarkError) {
        console.warn('Landmark model failed to load, continuing without it:', landmarkError);
      }
      
      modelsLoaded = true;
      status.textContent = 'Models: loaded (CPU mode - slower)';
      status.className = 'badge good';
      return true;
    } catch (cpuError) {
      console.warn('CPU backend also failed:', cpuError);
      console.error('CPU Error details:', cpuError.message, cpuError.stack);
      status.textContent = `Models: WebGL not supported - ${webglCheck.reason}`;
      status.className = 'badge muted';
      return false;
    }
  }
  
  // WebGL is supported (including SwiftShader)
  try {
    status.textContent = webglCheck.backend === 'swiftshader' ? 'Models: loading (SwiftShader)…' : 'Models: loading…';
    status.className = 'badge warn';
    
    // First try to load from local models directory
    try {
      console.log('Attempting to load models from local directory...');
      await faceapi.nets.tinyFaceDetector.loadFromUri('/models');
      await faceapi.nets.faceRecognitionNet.loadFromUri('/models');
      // Try to load landmark model, but don't fail if it's missing
      try {
        await faceapi.nets.faceLandmark68Net.loadFromUri('/models');
      } catch (landmarkError) {
        console.warn('Local landmark model failed to load, will try CDN:', landmarkError);
        // Try CDN for landmark model
        await faceapi.nets.faceLandmark68Net.loadFromUri('https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/weights');
      }
      
      modelsLoaded = true;
      status.textContent = webglCheck.backend === 'swiftshader' ? 'Models: loaded (SwiftShader)' : 'Models: loaded';
      status.className = 'badge good';
      return true;
    } catch (localError) {
      console.warn('Local models failed, trying CDN:', localError);
      
      // Fallback to CDN models
      const MODEL_URL = 'https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/weights';
      await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
      await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
      await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
      
      modelsLoaded = true;
      status.textContent = webglCheck.backend === 'swiftshader' ? 'Models: loaded (SwiftShader) - CDN' : 'Models: loaded - CDN';
      status.className = 'badge good';
      return true;
    }
  } catch (e) {
    console.warn('Model load failed completely:', e);
    let errorMsg = 'Models: not loaded';
    if (e && e.message) {
      if (e.message.includes('WebGL')) {
        errorMsg += ' - WebGL not supported. Try Chrome/Edge with hardware acceleration enabled';
      } else {
        errorMsg += ' - ' + e.message;
      }
    }
    status.textContent = errorMsg;
    status.className = 'badge muted';
    return false;
  }
}

function buildFaceMatcher() {
  // Build labeled descriptors from stored embeddings
  const labeled = students
    .filter(s => Array.isArray(s.embeddings) && s.embeddings.length > 0)
    .map(s => new faceapi.LabeledFaceDescriptors(
      s.regNumber,
      s.embeddings.map(arr => new Float32Array(arr))
    ));
  // Default threshold 0.5 ~ 0.6 is common
  return new faceapi.FaceMatcher(labeled, 0.5);
}

// ---------------------------
// Camera Utilities
// ---------------------------

let attendanceStream = null;
let registerStream = null;
let attendanceLoopHandle = null;
let registerLoopHandle = null;

async function startCamera(kind) {
  console.log('startCamera called for:', kind);
  
  // Check if getUserMedia is supported
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    console.error('getUserMedia not supported');
    const statusEl = kind === 'attendance' ? $(SELECTORS.attendanceStatus) : $(SELECTORS.registerStatus);
    if (statusEl) statusEl.textContent = 'Camera not supported in this browser';
    return false;
  }
  
  const elVideo = kind === 'attendance' ? $(SELECTORS.attendanceVideo) : $(SELECTORS.registerVideo);
  const statusEl = kind === 'attendance' ? $(SELECTORS.attendanceStatus) : $(SELECTORS.registerStatus);
  
  if (!elVideo) {
    console.error('Video element not found');
    return false;
  }
  
  console.log('video element:', elVideo);
  console.log('status element:', statusEl);
  
  // Try different camera constraints
  const constraints = [
    { video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
    { video: { facingMode: 'user' }, audio: false },
    { video: true, audio: false }
  ];
  
  for (let i = 0; i < constraints.length; i++) {
    try {
      console.log(`Trying camera constraints ${i + 1}:`, constraints[i]);
      if (statusEl) statusEl.textContent = `Starting camera (attempt ${i + 1})...`;
      
      const stream = await navigator.mediaDevices.getUserMedia(constraints[i]);
      console.log('getUserMedia succeeded with constraints:', constraints[i]);
      
      elVideo.srcObject = stream;
      
      // Wait for video to be ready
      await new Promise((resolve, reject) => {
        elVideo.onloadedmetadata = resolve;
        elVideo.onerror = reject;
        setTimeout(reject, 5000); // 5 second timeout
      });
      
      // Ensure playback starts
      try { 
        console.log('attempting to play video...');
        await elVideo.play(); 
        console.log('video play succeeded');
      } catch (playErr) { 
        console.log('video play failed:', playErr);
        // Continue anyway, some browsers work without explicit play
      }
      
      if (kind === 'attendance') attendanceStream = stream; else registerStream = stream;
      if (statusEl) statusEl.textContent = 'Camera started';
      return true;
      
    } catch (err) {
      console.error(`Camera attempt ${i + 1} failed:`, err);
      if (i === constraints.length - 1) {
        // Last attempt failed
        if (statusEl) {
          let errorMsg = 'Camera error: ';
          if (err.name === 'NotAllowedError') {
            errorMsg += 'Permission denied. Please allow camera access.';
          } else if (err.name === 'NotFoundError') {
            errorMsg += 'No camera found. Please connect a webcam.';
          } else if (err.name === 'NotReadableError') {
            errorMsg += 'Camera is in use by another application.';
          } else {
            errorMsg += err.name || 'Unknown error';
          }
          statusEl.textContent = errorMsg;
        }
        return false;
      }
    }
  }
  
  return false;
}

function stopCamera(kind) {
  const stream = kind === 'attendance' ? attendanceStream : registerStream;
  if (stream) {
    stream.getTracks().forEach(t => t.stop());
    if (kind === 'attendance') attendanceStream = null; else registerStream = null;
  }
  const elVideo = kind === 'attendance' ? $(SELECTORS.attendanceVideo) : $(SELECTORS.registerVideo);
  if (elVideo) elVideo.srcObject = null;
}

function stopAttendanceCamera() { stopCamera('attendance'); if (attendanceLoopHandle) cancelAnimationFrame(attendanceLoopHandle); }
function stopRegisterCamera() { stopCamera('register'); if (registerLoopHandle) cancelAnimationFrame(registerLoopHandle); }

// ---------------------------
// Attendance Flow
// ---------------------------

async function startAttendance() {
  console.log('startAttendance called');
  const ok = await loadModelsIfNeeded();
  console.log('models loaded:', ok);
  $(SELECTORS.attendanceStatus).textContent = ok ? 'Starting camera…' : 'Models not loaded';
  if (!ok) return;
  const camOk = await startCamera('attendance');
  console.log('camera started:', camOk);
  if (!camOk) return;

  const video = $(SELECTORS.attendanceVideo);
  const canvas = $(SELECTORS.attendanceOverlay);
  const ctx = canvas.getContext('2d');

  function resizeCanvas() {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }

  video.addEventListener('loadedmetadata', resizeCanvas, { once: true });

  const detectorOptions = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 });
  const matcher = buildFaceMatcher();

  async function loop() {
    if (!video.srcObject) return; // stopped
    attendanceLoopHandle = requestAnimationFrame(loop);

    try {
      const detection = await faceapi.detectSingleFace(video, detectorOptions).withFaceDescriptor();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!detection) {
        $(SELECTORS.attendanceDetected).textContent = 'No face detected, try again';
        return;
      }
      const best = matcher.findBestMatch(detection.descriptor);
      const label = best.label;
      const distance = Math.round((1 - best.distance) * 100);
      $(SELECTORS.attendanceDetected).textContent = `${label} (${distance}% match)`;

      // Draw box
      const dims = faceapi.resizeResults(detection.detection, { width: canvas.width, height: canvas.height });
      const box = dims.box;
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2;
      ctx.strokeRect(box.x, box.y, box.width, box.height);
      ctx.fillStyle = 'rgba(59,130,246,0.2)';
      ctx.fillRect(box.x, box.y, box.width, box.height);
      ctx.fillStyle = '#e5e7eb';
      ctx.fillText(label, box.x + 6, box.y + 16);

      // Mark present if recognized
      const student = students.find(s => s.regNumber === label);
      if (student) {
        markPresent(student.regNumber);
        updateDashboard();
      }
    } catch (e) {
      $(SELECTORS.attendanceDetected).textContent = 'Detection error';
    }
  }

  $(SELECTORS.attendanceStatus).textContent = 'Running';
  loop();
}

// ---------------------------
// Live Register Flow
// ---------------------------

async function startRegistering() {
  const ok = await loadModelsIfNeeded();
  $(SELECTORS.registerStatus).textContent = ok ? 'Starting camera…' : 'Models not loaded';
  if (!ok) return;
  const camOk = await startCamera('register');
  if (!camOk) return;

  const video = $(SELECTORS.registerVideo);
  const canvas = $(SELECTORS.registerOverlay);
  const ctx = canvas.getContext('2d');

  function resizeCanvas() {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  video.addEventListener('loadedmetadata', resizeCanvas, { once: true });

  const detectorOptions = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 });

  async function loop() {
    if (!video.srcObject) return; // stopped
    registerLoopHandle = requestAnimationFrame(loop);
    try {
      const detection = await faceapi.detectSingleFace(video, detectorOptions);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!detection) {
        $(SELECTORS.registerStatus).textContent = 'No face detected, try again';
        return;
      }
      const dims = faceapi.resizeResults(detection.detection, { width: canvas.width, height: canvas.height });
      const box = dims.box;
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.strokeRect(box.x, box.y, box.width, box.height);
      ctx.fillStyle = 'rgba(16,185,129,0.2)';
      ctx.fillRect(box.x, box.y, box.width, box.height);
      $(SELECTORS.registerStatus).textContent = 'Face detected';
    } catch (e) {
      $(SELECTORS.registerStatus).textContent = 'Detection error';
    }
  }
  loop();
}

async function captureAndSaveEmbedding(event) {
  event.preventDefault();
  const ok = await loadModelsIfNeeded();
  if (!ok) return;

  const name = $('#studentName').value.trim();
  const regNumber = $('#registerNumber').value.trim();
  const classSection = $('#classSection').value.trim();
  if (!name || !regNumber || !classSection) {
    $(SELECTORS.registerStatus).textContent = 'Fill all fields';
    return;
  }

  const video = $(SELECTORS.registerVideo);
  if (!video || !video.srcObject) {
    $(SELECTORS.registerStatus).textContent = 'Camera is not running';
    return;
  }

  try {
    const detection = await faceapi.detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 })).withFaceDescriptor();
    if (!detection || !detection.descriptor) {
      $(SELECTORS.registerStatus).textContent = 'No face detected, try again';
      return;
    }
    const descriptor = Array.from(detection.descriptor);
    let existing = students.find(s => s.regNumber === regNumber);
    if (!existing) {
      existing = { name, regNumber, classSection, embeddings: [] };
      students.push(existing);
    } else {
      existing.name = name;
      existing.classSection = classSection;
    }
    existing.embeddings.push(descriptor);
    writeLocalStorage(STORAGE_KEYS.students, students);
    $(SELECTORS.registerStatus).textContent = 'Saved face embedding';
    renderStudentsTable();
  } catch (e) {
    $(SELECTORS.registerStatus).textContent = 'Error capturing embedding';
  }
}

// ---------------------------
// Students Table & Modal
// ---------------------------

function renderStudentsTable() {
  const tbody = $(SELECTORS.studentsTable);
  tbody.innerHTML = '';
  for (const s of students) {
    const tr = createElement('tr', { dataset: { reg: s.regNumber } }, [
      createElement('td', {}, [s.name]),
      createElement('td', {}, [s.regNumber]),
      createElement('td', {}, [s.classSection]),
      createElement('td', {}, [`${computeAttendancePercent(s.regNumber)}%`])
    ]);
    tr.addEventListener('click', () => openHistoryModal(s));
    tbody.appendChild(tr);
  }
}

function openHistoryModal(student) {
  const modal = $(SELECTORS.historyModal);
  $(SELECTORS.modalTitle).textContent = `${student.name} · ${student.regNumber}`;
  const days = Object.keys(attendanceByDate).sort();
  const ul = createElement('ul');
  for (const d of days) {
    const present = (attendanceByDate[d] || []).includes(student.regNumber);
    const li = createElement('li', {}, [`${d}: ${present ? 'Present ✅' : 'Absent ❌'}`]);
    ul.appendChild(li);
  }
  $(SELECTORS.modalBody).innerHTML = '';
  $(SELECTORS.modalBody).appendChild(ul);
  modal.classList.remove('hidden');
}

function closeHistoryModal() {
  $(SELECTORS.historyModal).classList.add('hidden');
}

// ---------------------------
// Bindings
// ---------------------------

function bindUI() {
  bindNavigation();
  $('#startAttendance').addEventListener('click', startAttendance);
  $('#stopAttendance').addEventListener('click', stopAttendanceCamera);
  $('#startRegister').addEventListener('click', startRegistering);
  $('#stopRegister').addEventListener('click', stopRegisterCamera);
  $(SELECTORS.registerForm).addEventListener('submit', captureAndSaveEmbedding);
  $(SELECTORS.closeModal).addEventListener('click', closeHistoryModal);
  $(SELECTORS.historyModal).addEventListener('click', (e) => { if (e.target.id === 'historyModal') closeHistoryModal(); });
  
  // Test camera button
  $('#testCamera').addEventListener('click', async () => {
    console.log('Testing camera access...');
    const result = await startCamera('attendance');
    console.log('Camera test result:', result);
    if (result) {
      setTimeout(() => stopAttendanceCamera(), 3000); // Stop after 3 seconds
    }
  });
  
  // Test models button
  $('#testModels').addEventListener('click', async () => {
    console.log('Testing models...');
    const status = $(SELECTORS.modelStatus);
    status.textContent = 'Testing models...';
    status.className = 'badge warn';
    
    try {
      const ok = await loadModelsIfNeeded();
      if (ok) {
        status.textContent = 'Models: working ✓';
        status.className = 'badge good';
        console.log('Models test successful');
      } else {
        status.textContent = 'Models: failed ✗';
        status.className = 'badge muted';
        console.log('Models test failed');
      }
    } catch (error) {
      status.textContent = 'Models: error ✗';
      status.className = 'badge muted';
      console.error('Models test error:', error);
    }
  });
}

// ---------------------------
// Init
// ---------------------------

async function init() {
  await ensureSeededStudents();
  updateDashboard();
  
  // Initialize face-api.js first
  try {
    await faceapi.initialize();
    console.log('face-api.js initialized successfully');
  } catch (initError) {
    console.warn('face-api.js initialization failed:', initError);
  }
  
  // Preload models so the dashboard reflects status immediately
  try { 
    console.log('Starting model loading...');
    const modelResult = await loadModelsIfNeeded(); 
    console.log('Model loading result:', modelResult);
    if (modelResult) {
      console.log('Models loaded successfully, camera should work now');
    } else {
      console.warn('Models failed to load, camera functionality will be limited');
    }
  } catch (modelError) {
    console.error('Model loading failed:', modelError);
  }
  renderStudentsTable();
}

document.addEventListener('DOMContentLoaded', () => {
  bindUI();
  init();
});


