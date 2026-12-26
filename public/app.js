document.addEventListener('DOMContentLoaded', () => {
  // Authentication Security Gate Elements
  const authOverlay = document.getElementById('auth-gate-overlay');
  const mainAppContainer = document.getElementById('main-app-container');
  const authForm = document.getElementById('auth-form');
  const authUsername = document.getElementById('auth-username');
  const authPassword = document.getElementById('auth-password');
  const authError = document.getElementById('auth-error');
  const logoutBtn = document.getElementById('logout-btn');

  // DOM Elements
  const talkBtn = document.getElementById('talk-assistant-btn');
  const talkBtnText = document.getElementById('talk-btn-text');
  const muteBtn = document.getElementById('mute-mic-btn');
  const muteIcon = document.getElementById('mute-icon');
  const muteText = document.getElementById('mute-text');
  const endCallBtn = document.getElementById('end-call-btn');
  const ttsAudioToggle = document.getElementById('tts-audio-toggle');
  
  const voiceBadge = document.getElementById('voice-status-badge');
  const voiceDot = document.getElementById('voice-dot');
  const voiceStatusText = document.getElementById('voice-status-text');
  const voiceInfoStrip = document.getElementById('voice-info-strip');
  const streamServerVal = document.getElementById('stream-server-val');
  const streamRoomVal = document.getElementById('stream-room-val');
  const streamParticipantVal = document.getElementById('stream-participant-val');
  
  const agentAvatar = document.getElementById('agent-avatar');
  const avatarEmoji = document.getElementById('avatar-emoji');
  const waveVisualizer = document.getElementById('wave-visualizer');
  const assistantStateText = document.getElementById('assistant-state-text');
  const dialogFeed = document.getElementById('dialog-feed');
  const dialogCountBadge = document.getElementById('dialog-count-badge');
  const clearFeedBtn = document.getElementById('clear-feed-btn');
  
  const textForm = document.getElementById('text-form');
  const utteranceInput = document.getElementById('utterance-input');
  const voiceChips = document.querySelectorAll('.voice-chip');
  
  const totalExpensesStat = document.getElementById('total-expenses-stat');
  const totalIncomeStat = document.getElementById('total-income-stat');
  const totalInvestmentsStat = document.getElementById('total-investments-stat');
  const transactionsList = document.getElementById('transactions-list');
  const filterTabs = document.querySelectorAll('.filter-tab');
  const countAll = document.getElementById('count-all');
  const countExp = document.getElementById('count-exp');
  const countInc = document.getElementById('count-inc');
  const countInv = document.getElementById('count-inv');
  
  const refreshLedgerBtn = document.getElementById('refresh-ledger-btn');
  const manualAddBtn = document.getElementById('manual-add-btn');
  const triggerRagSummaryBtn = document.getElementById('trigger-rag-summary-btn');
  const ragContextBox = document.getElementById('rag-context-box');
  const jsonOutput = document.getElementById('json-output');
  const confidenceBadge = document.getElementById('confidence-badge');
  
  const clarificationBanner = document.getElementById('clarification-banner');
  const clarificationMsg = document.getElementById('clarification-msg');
  
  // Modal Elements
  const modal = document.getElementById('transaction-modal');
  const modalTitle = document.getElementById('modal-title');
  const modalCloseBtn = document.getElementById('modal-close-btn');
  const modalCancelBtn = document.getElementById('modal-cancel-btn');
  const modalForm = document.getElementById('modal-form');
  const modalDocId = document.getElementById('modal-doc-id');
  const modalType = document.getElementById('modal-type');
  const modalCategory = document.getElementById('modal-category');
  const modalAmount = document.getElementById('modal-amount');
  const modalDate = document.getElementById('modal-date');
  const modalNotes = document.getElementById('modal-notes');

  // Application State
  let voiceRoom = null;
  let localAudioTrack = null;
  let isCallActive = false;
  let isMuted = false;
  let speechRecognizer = null;
  let isRecognizing = false;
  let isProcessingTurn = false;
  let useServerSttFallback = false;
  let mediaRecorder = null;
  let mediaRecorderChunks = [];
  let mediaRecorderStream = null;
  let isRecordingAudio = false;
  let allTransactions = [];
  let currentFilter = 'all';
  let turnCount = 0;
  let audioContext = null;
  let analyserNode = null;
  let visualizerAnimFrame = null;
  // Persist userId across page refreshes so transaction history stays consistent
  const currentUserId = (() => {
    const stored = localStorage.getItem('ligthson_user_id');
    if (stored) return stored;
    const fresh = 'user_' + Math.random().toString(36).substr(2, 9);
    localStorage.setItem('ligthson_user_id', fresh);
    return fresh;
  })();

  // Proactive conversation context (remembers partial category)
  let proactiveContext = null; // { category, type }

  // Auto-detected language from the last user transcript
  let detectedLang = 'en-IN'; // default

  // -------------------------------------------------------
  // AUTO LANGUAGE DETECTOR — no buttons, no manual switching
  // Reads the transcript and detects Tamil / Hindi / mixed
  // -------------------------------------------------------
  const TAMIL_MARKERS = [
    'kaasu','panam','rooba','roobai','selavu','kuduthen','vanginen','kattinen',
    'vanthathu','varavu','sambalam','kidaithathu','netru','nethu','naalai',
    'kaaikari','maligai','kadai','thayir','arisi','paruppu','pal','saapadu',
    'tiffin','padam','vandi','vaadagai','marunthu','thangam','pangu','mudalieedu',
    'cheetu','seetu','thuni','latcham','ayiram','aayiram','kodi','nooru','pathu',
    'aaru','yezhu','yettu','onpathu','anchu','naalu','moonu','rendu','onnu'
  ];
  const HINDI_MARKERS = [
    'kharcha','diya','bhar diya','kharida','de diya','kharch','lag gaya','bhara',
    'aaya','mila','kamaya','tankhwah','vetan','paisa','rupaye','nivesh','jama kiya',
    'sona kharida','hazar','sau','lakh','sabzi','doodh','ration','bijli','kiraya',
    'dawa','shagun','vaddi','vyapar','kal','kal ko','aaj'
  ];

  function detectLanguage(text) {
    if (!text) return detectedLang; // return sticky lang if no text
    const lower = text.toLowerCase();

    // 1. Unicode script checks (highest priority — exact match)
    if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN';  // Tamil script
    if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';  // Devanagari / Hindi script
    if (/[\u0D00-\u0D7F]/.test(text)) return 'ml-IN';  // Malayalam script
    if (/[\u0C80-\u0CFF]/.test(text)) return 'kn-IN';  // Kannada script

    const tamilHits = TAMIL_MARKERS.filter(w => lower.includes(w)).length;
    const hindiHits = HINDI_MARKERS.filter(w => lower.includes(w)).length;

    if (tamilHits > 0 && hindiHits === 0) return 'ta-IN';
    if (hindiHits > 0 && tamilHits === 0) return 'hi-IN';
    if (tamilHits > 0 && hindiHits > 0) return 'en-IN'; // mixed → English base
    return detectedLang; // return sticky session language
  }

  // Pick best available TTS voice for a given language — strongly prefer male voices
  // Voice Personas & Language Choices Configuration (Male & Female Only, 1.0x Rate)
  const PERSONA_CONFIGS = {
    male:   { name: 'Male',   gender: 'male',   pitch: 0.90, rate: 1.0, emoji: '👨', desc: 'Male Voice' },
    female: { name: 'Female', gender: 'female', pitch: 1.15, rate: 1.0, emoji: '👩', desc: 'Female Voice' },
  };

  function getPersonaConfig(id) {
    if (id === 'female' || id === 'priya' || id === 'kavya') return PERSONA_CONFIGS.female;
    return PERSONA_CONFIGS.male;
  }

  let selectedPersona = localStorage.getItem('ligths_voice_persona') || 'male';
  if (selectedPersona !== 'male' && selectedPersona !== 'female') selectedPersona = 'male';
  let selectedLanguage = localStorage.getItem('ligths_voice_lang') || 'auto';

  // Pick best available TTS voice for a given language & persona
  function pickVoiceForLang(lang, personaId = selectedPersona) {
    const voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
    if (!voices || voices.length === 0) return null;

    const persona = getPersonaConfig(personaId);
    const isFemale = persona.gender === 'female';

    if (lang === 'ta-IN' || lang === 'ta' || lang.startsWith('ta')) {
      const tamilVoice = voices.find(v =>
        v.lang === 'ta-IN' ||
        v.lang === 'ta_IN' ||
        v.lang.toLowerCase().startsWith('ta') ||
        v.name.toLowerCase().includes('tamil') ||
        v.name.includes('தமிழ்') ||
        v.name.toLowerCase().includes('valluvar') ||
        v.name.toLowerCase().includes('inba') ||
        v.name.toLowerCase().includes('latha')
      );
      return tamilVoice || null;
    }

    if (lang === 'hi-IN' || lang === 'hi' || lang.startsWith('hi')) {
      const hindiVoice = voices.find(v =>
        v.lang === 'hi-IN' ||
        v.lang === 'hi_IN' ||
        v.lang.toLowerCase().startsWith('hi') ||
        v.name.toLowerCase().includes('hindi') ||
        v.name.includes('हिंदी') ||
        (isFemale ? v.name.toLowerCase().includes('kalpana') || v.name.toLowerCase().includes('swara') : v.name.toLowerCase().includes('hemant') || v.name.toLowerCase().includes('madhav'))
      );
      return hindiVoice || null;
    }

    // English Matchers based on Persona Gender
    const femaleMatchers = [
      v => v.name === 'Google UK English Female',
      v => v.name === 'Google US English Female',
      v => v.name.toLowerCase().includes('microsoft zira'),
      v => v.name.toLowerCase().includes('microsoft heera'),
      v => v.name.toLowerCase().includes('samantha'),
      v => v.name.toLowerCase().includes('victoria'),
      v => v.name.toLowerCase().includes('karen'),
      v => v.lang === 'en-IN' && v.name.toLowerCase().includes('female'),
      v => v.lang === 'en-IN',
      v => v.lang.startsWith('en'),
    ];

    const maleMatchers = [
      v => v.name === 'Google UK English Male',
      v => v.name === 'Google US English',
      v => v.name.toLowerCase().includes('microsoft david'),
      v => v.name.toLowerCase().includes('microsoft mark'),
      v => v.name.toLowerCase().includes('microsoft james'),
      v => v.name.toLowerCase().includes('microsoft guy'),
      v => v.name.toLowerCase().includes('microsoft ravi'),
      v => v.name === 'Alex',
      v => v.name === 'Fred',
      v => v.name === 'Daniel',
      v => v.name.toLowerCase().includes('rishi'),
      v => v.name.toLowerCase().includes('deepak'),
      v => v.lang === 'en-IN' && v.name.toLowerCase().includes('male'),
      v => v.name.toLowerCase().includes('google') && v.lang.startsWith('en'),
      v => v.lang === 'en-IN',
      v => v.lang.startsWith('en'),
    ];

    const matchers = isFemale ? femaleMatchers : maleMatchers;
    for (const m of matchers) {
      const found = voices.find(m);
      if (found) return found;
    }
    return voices[0] || null;
  }

  // Play Live Voice Sample Preview
  function playVoiceSample(personaId = selectedPersona, langId = selectedLanguage) {
    const persona = getPersonaConfig(personaId);
    const targetLang = langId === 'auto' ? 'en-IN' : langId;

    let sampleText = `Hello! I am your ${persona.name} voice assistant. Ready to record your expenses and investments!`;
    if (langId === 'ta-IN') {
      sampleText = `வணக்கம்! நான் உங்கள் ${persona.name === 'Male' ? 'ஆண்' : 'பெண்'} குரல் உதவியாளர். உங்கள் பரிவர்த்தனைகளை கூறலாம்.`;
    } else if (langId === 'hi-IN') {
      sampleText = `नमस्ते! मैं आपका ${persona.name === 'Male' ? 'पुरुष' : 'महिला'} वॉइस असिस्टेंट हूँ। आपका फाइनेंस असिस्टेंट तैयार है।`;
    }

    speakAssistantResponse(sampleText, targetLang, null, personaId);
  }

  // Init Voice Persona & Language Selector UI Event Handlers
  function initVoicePersonaUI() {
    const displayEl = document.getElementById('selected-voice-display');
    const testSampleBtn = document.getElementById('test-voice-sample-btn');
    const personaChips = document.querySelectorAll('#voice-persona-chips .p-chip');
    const languageChips = document.querySelectorAll('#voice-language-chips .p-chip');

    function updateDisplayLabel() {
      if (!displayEl) return;
      const persona = getPersonaConfig(selectedPersona);
      const langLabel = selectedLanguage === 'ta-IN' ? '🪔 Tamil' : (selectedLanguage === 'hi-IN' ? '🇮🇳 Hindi' : (selectedLanguage === 'en-IN' ? '🇮🇳 English' : '🌐 Auto Detect'));
      displayEl.textContent = `${persona.emoji} ${persona.name} (${persona.desc}) • ${langLabel}`;
    }

    // Restore saved state
    personaChips.forEach(chip => {
      if (chip.dataset.persona === selectedPersona) {
        chip.classList.add('active');
      } else {
        chip.classList.remove('active');
      }
      chip.addEventListener('click', () => {
        personaChips.forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        selectedPersona = chip.dataset.persona;
        localStorage.setItem('ligths_voice_persona', selectedPersona);
        updateDisplayLabel();
        playVoiceSample(selectedPersona, selectedLanguage);
      });
    });

    languageChips.forEach(chip => {
      if (chip.dataset.lang === selectedLanguage) {
        chip.classList.add('active');
      } else {
        chip.classList.remove('active');
      }
      chip.addEventListener('click', () => {
        languageChips.forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        selectedLanguage = chip.dataset.lang;
        localStorage.setItem('ligths_voice_lang', selectedLanguage);
        updateDisplayLabel();
        playVoiceSample(selectedPersona, selectedLanguage);
      });
    });

    if (testSampleBtn) {
      testSampleBtn.addEventListener('click', () => {
        playVoiceSample(selectedPersona, selectedLanguage);
      });
    }

    updateDisplayLabel();
  }

  // Lazy voice init when voices list loads
  if (window.speechSynthesis) {
    window.speechSynthesis.onvoiceschanged = () => pickVoiceForLang('en-IN', selectedPersona);
  }

  // -------------------------------------------------------------
  // 1. SECURITY AUTHENTICATION GATE (Username: admin, Password: GODADDYLIVE)
  // -------------------------------------------------------------
  const AUTH_KEY = 'ligthson_security_session';
  checkAuth();

  function checkAuth() {
    const isAuthed = sessionStorage.getItem(AUTH_KEY) === 'authenticated_admin';
    if (isAuthed) {
      authOverlay.classList.add('hidden');
      mainAppContainer.classList.remove('hidden');
      initAppDashboard();
    } else {
      authOverlay.classList.remove('hidden');
      mainAppContainer.classList.add('hidden');
    }
  }

  authForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const user = authUsername.value.trim();
    const pass = authPassword.value.trim();

    // Validate Username: admin (case-insensitive) & Password: GODADDYLIVE (or godaddylive)
    const validUser = user.toLowerCase() === 'admin';
    const validPass = pass.toLowerCase() === 'godaddylive' || pass === 'GODADDYLIVE';

    if (validUser && validPass) {
      authError.classList.add('hidden');
      sessionStorage.setItem(AUTH_KEY, 'authenticated_admin');
      authOverlay.classList.add('hidden');
      mainAppContainer.classList.remove('hidden');
      initAppDashboard();
    } else {
      authError.classList.remove('hidden');
      authError.textContent = '❌ Access Denied: Invalid Username or Password.';
    }
  });

  logoutBtn.addEventListener('click', () => {
    sessionStorage.removeItem(AUTH_KEY);
    if (isCallActive) disconnectVoiceSession();
    authUsername.value = '';
    authPassword.value = '';
    authError.classList.add('hidden');
    authOverlay.classList.remove('hidden');
    mainAppContainer.classList.add('hidden');
  });

  // -------------------------------------------------------------
  // 2. DASHBOARD INITIALIZATION
  // -------------------------------------------------------------
  function initAppDashboard() {
    checkApiHealth();
    loadTransactions();
    initSpeechRecognition();
    initVoicePersonaUI();
    connectLedgerEventStream(); // ← SSE live refresh
  }

  // SSE connection — auto-refresh ledger after any CRUD from any source
  let sseSource = null;
  function connectLedgerEventStream() {
    if (sseSource) return; // already connected
    try {
      sseSource = new EventSource(`/api/voice/ledger-events?userId=${encodeURIComponent(currentUserId)}`);
      sseSource.onmessage = (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          if (payload.type && payload.type !== 'connected') {
            // A CRUD happened — reload ledger silently
            loadTransactions();
          }
        } catch (_) {}
      };
      sseSource.onerror = () => {
        // Connection lost — retry in 5s
        sseSource.close();
        sseSource = null;
        setTimeout(connectLedgerEventStream, 5000);
      };
      console.log('🟢 SSE ledger stream connected at /api/voice/ledger-events');
    } catch (e) {
      console.warn('SSE not available, using fallback polling', e.message);
    }
  }

  // API Health Check
  async function checkApiHealth() {
    try {
      const res = await fetch('/api/voice/health');
      const data = await res.json();
      const apiStatusText = document.getElementById('api-status-text');
      if (data.status === 'online') {
        apiStatusText.textContent = 'API Online (NLU + RAG)';
      }
    } catch (e) {
      console.warn('API Health Check failed:', e);
    }
  }

  // Voice Session Connection Handler
  talkBtn.addEventListener('click', async () => {
    if (isRecordingAudio) {
      stopServerSttRecording();
    } else if (!isCallActive) {
      await startVoiceSession();
    } else {
      startListeningTurn();
    }
  });

  endCallBtn.addEventListener('click', () => {
    disconnectVoiceSession();
  });

  muteBtn.addEventListener('click', () => {
    toggleMute();
  });

  async function startVoiceSession() {
    try {
      setAssistantState('connecting', 'Connecting to AI Voice Engine...');
      talkBtnText.textContent = 'Connecting...';

      // 1. Fetch WebRTC Participant Token from API
      const tokenRes = await fetch('/api/voice/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUserId,
          roomName: 'finance-voice-room'
        })
      });

      const tokenData = await tokenRes.json();
      if (!tokenData.success || !tokenData.participant_token) {
        throw new Error(tokenData.message || 'Failed to acquire voice stream token');
      }

      const serverUrl = tokenData.server_url;
      const participantToken = tokenData.participant_token;
      const roomName = tokenData.room_name;

      // 2. Connect to Voice Room via Client SDK
      if (window.LivekitClient) {
        try {
          voiceRoom = new window.LivekitClient.Room({
            adaptiveStream: true,
            dynacast: true,
            audioCaptureDefaults: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true
            }
          });

          voiceRoom.on(window.LivekitClient.RoomEvent.Connected, () => {
            console.log('✅ Connected to Voice Room:', roomName);
          });

          voiceRoom.on(window.LivekitClient.RoomEvent.Disconnected, () => {
            console.log('🔌 Disconnected from Voice Room');
            handleVoiceDisconnected();
          });

          // Connect to room
          await voiceRoom.connect(serverUrl, participantToken);

          // Acquire and publish local microphone audio track
          localAudioTrack = await window.LivekitClient.createLocalAudioTrack();
          await voiceRoom.localParticipant.publishTrack(localAudioTrack);
          console.log('🎤 Microphone audio track published to Voice Stream');

          hookAudioVisualizer(localAudioTrack.mediaStream);
        } catch (transportErr) {
          console.warn('⚠️ WebRTC transport fallback:', transportErr.message);
          await acquireLocalMicrophoneStream();
        }
      } else {
        await acquireLocalMicrophoneStream();
      }

      // Update UI to Active Call
      isCallActive = true;
      talkBtn.classList.add('active-call');
      talkBtnText.textContent = '🎙️ Listening to You...';
      muteBtn.classList.remove('hidden');
      endCallBtn.classList.remove('hidden');

      // Update Badge & Info Strip
      voiceBadge.classList.add('connected');
      voiceDot.classList.remove('dot-amber');
      voiceDot.classList.add('dot');
      voiceStatusText.textContent = 'Voice Engine 🟢 Connected';

      voiceInfoStrip.classList.remove('hidden');
      streamServerVal.textContent = serverUrl.replace('ws://', '').replace('wss://', '');
      streamRoomVal.textContent = roomName;
      streamParticipantVal.textContent = currentUserId;

      setAssistantState('listening', 'Voice Engine connected! Speak any transaction now — e.g. "Spent 500 on groceries" or "What are my expenses?"');

      // Proactive greeting — immediately speak and then listen, no gap
      speakAssistantResponse(
        "Hey! I'm your finance assistant. What did you spend money on today? Just say something like — groceries, food, auto, or petrol.",
        detectedLang || 'en-IN',
        () => { startListeningTurn(); }
      );
      // Do NOT call startListeningTurn here — it's called in the callback above

    } catch (error) {
      console.error('Failed to start voice session:', error);
      isCallActive = true;
      talkBtn.classList.add('active-call');
      talkBtnText.textContent = '🎙️ Listening (Voice Mode)...';
      muteBtn.classList.remove('hidden');
      endCallBtn.classList.remove('hidden');
      startListeningTurn();
    }
  }

  async function acquireLocalMicrophoneStream() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      hookAudioVisualizer(stream);
    } catch (e) {
      console.warn('Microphone stream error:', e);
    }
  }

  function hookAudioVisualizer(stream) {
    try {
      if (!stream) return;
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const source = audioContext.createMediaStreamSource(stream);
      analyserNode = audioContext.createAnalyser();
      analyserNode.fftSize = 64;
      source.connect(analyserNode);

      const bufferLength = analyserNode.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      const bars = document.querySelectorAll('.wave-bar');

      function renderWave() {
        if (!isCallActive) return;
        analyserNode.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i];
          if (bars[i % bars.length]) {
            const h = Math.max(6, Math.min(36, (dataArray[i] / 255) * 40));
            bars[i % bars.length].style.height = `${h}px`;
          }
        }
        if (sum / bufferLength > 15) {
          agentAvatar.classList.add('listening');
        } else {
          agentAvatar.classList.remove('listening');
        }
        visualizerAnimFrame = requestAnimationFrame(renderWave);
      }
      renderWave();
    } catch (e) {
      console.warn('Audio visualizer init error:', e);
    }
  }

  function disconnectVoiceSession() {
    if (voiceRoom) {
      try { voiceRoom.disconnect(); } catch (e) {}
      voiceRoom = null;
    }
    if (localAudioTrack) {
      try { localAudioTrack.stop(); } catch (e) {}
      localAudioTrack = null;
    }
    if (speechRecognizer && isRecognizing) {
      try { speechRecognizer.stop(); } catch (e) {}
    }
    if (mediaRecorder && isRecordingAudio) {
      try { mediaRecorder.stop(); } catch (e) {}
    }
    if (mediaRecorderStream) {
      try { mediaRecorderStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      mediaRecorderStream = null;
    }
    if (visualizerAnimFrame) {
      cancelAnimationFrame(visualizerAnimFrame);
    }
    handleVoiceDisconnected();
  }

  function handleVoiceDisconnected() {
    isCallActive = false;
    talkBtn.classList.remove('active-call');
    talkBtnText.textContent = 'Talk to Your Voice Assistant';
    muteBtn.classList.add('hidden');
    endCallBtn.classList.add('hidden');

    voiceBadge.classList.remove('connected');
    voiceDot.classList.remove('dot');
    voiceDot.classList.add('dot-amber');
    voiceStatusText.textContent = 'Voice Engine Idle';
    voiceInfoStrip.classList.add('hidden');

    setAssistantState('idle', 'Click "Talk to Your Voice Assistant" to start talking.');
  }

  function toggleMute() {
    isMuted = !isMuted;
    if (localAudioTrack) {
      if (isMuted) {
        localAudioTrack.mute();
      } else {
        localAudioTrack.unmute();
      }
    }
    if (isMuted) {
      muteText.textContent = 'Unmute Mic';
      muteIcon.textContent = '🔇';
      muteBtn.classList.add('btn-danger');
      setAssistantState('muted', 'Microphone muted.');
    } else {
      muteText.textContent = 'Mute Mic';
      muteIcon.textContent = '🎤';
      muteBtn.classList.remove('btn-danger');
      setAssistantState('listening', 'Microphone active. Listening to your voice...');
      startListeningTurn();
    }
  }

  function setAssistantState(state, message) {
    assistantStateText.textContent = message;
    waveVisualizer.classList.remove('active');
    agentAvatar.classList.remove('speaking', 'listening');

    // Sync inline mic button + status row
    const inlineMicBtnEl = document.getElementById('inline-mic-btn');
    const inlineMicIconEl = document.getElementById('inline-mic-icon');
    const inlineMicTextEl = document.getElementById('inline-mic-text');
    const micDotEl = document.getElementById('mic-status-dot');
    const micLabelEl = document.getElementById('mic-status-label');
    const formV2 = document.querySelector('.chat-input-form-v2');

    if (inlineMicTextEl) {
      inlineMicTextEl.textContent = isRecordingAudio
        ? 'Stop & Send Recording'
        : (state === 'listening' ? 'Listening... (Tap to Stop)' : 'Continue with Voice (Tap to Speak)');
    }

    if (state === 'listening') {
      avatarEmoji.textContent = '👂';
      waveVisualizer.classList.add('active');
      agentAvatar.classList.add('listening');
      // Inline mic
      if (inlineMicBtnEl) { inlineMicBtnEl.classList.add('listening'); inlineMicBtnEl.classList.remove('speaking'); }
      if (inlineMicIconEl) inlineMicIconEl.textContent = '🎤';
      if (micDotEl) { micDotEl.className = 'mic-status-dot listening'; }
      if (micLabelEl) { micLabelEl.textContent = 'Listening... speak now'; micLabelEl.classList.add('active'); }
      if (formV2) { formV2.classList.add('listening'); }
    } else if (state === 'thinking') {
      avatarEmoji.textContent = '🧠';
      waveVisualizer.classList.add('active');
      if (inlineMicBtnEl) { inlineMicBtnEl.classList.remove('listening', 'speaking'); }
      if (inlineMicIconEl) inlineMicIconEl.textContent = '⏳';
      if (micDotEl) micDotEl.className = 'mic-status-dot';
      if (micLabelEl) { micLabelEl.textContent = 'Processing...'; micLabelEl.classList.remove('active'); }
      if (formV2) formV2.classList.remove('listening');
    } else if (state === 'speaking') {
      avatarEmoji.textContent = '🗣️';
      waveVisualizer.classList.add('active');
      agentAvatar.classList.add('speaking');
      if (inlineMicBtnEl) { inlineMicBtnEl.classList.remove('listening'); inlineMicBtnEl.classList.add('speaking'); }
      if (inlineMicIconEl) inlineMicIconEl.textContent = '🔊';
      if (micDotEl) micDotEl.className = 'mic-status-dot speaking';
      if (micLabelEl) { micLabelEl.textContent = 'Speaking...'; micLabelEl.classList.remove('active'); }
      if (formV2) formV2.classList.remove('listening');
    } else if (state === 'connecting') {
      avatarEmoji.textContent = '📡';
      if (inlineMicBtnEl) { inlineMicBtnEl.classList.remove('listening', 'speaking'); }
      if (inlineMicIconEl) inlineMicIconEl.textContent = '📡';
      if (micDotEl) micDotEl.className = 'mic-status-dot';
      if (micLabelEl) { micLabelEl.textContent = 'Connecting...'; micLabelEl.classList.remove('active'); }
      if (formV2) formV2.classList.remove('listening');
    } else {
      // idle / muted / unknown
      avatarEmoji.textContent = state === 'muted' ? '🔇' : '🤖';
      if (inlineMicBtnEl) { inlineMicBtnEl.classList.remove('listening', 'speaking'); }
      if (inlineMicIconEl) inlineMicIconEl.textContent = isCallActive ? '🎙️' : '🎙️';
      if (micDotEl) micDotEl.className = state === 'muted' ? 'mic-status-dot error' : 'mic-status-dot';
      if (micLabelEl) {
        micLabelEl.textContent = isCallActive
          ? (state === 'muted' ? 'Microphone muted' : 'Ready — tap mic to speak')
          : 'Click the mic to start voice input';
        micLabelEl.classList.remove('active');
      }
      if (formV2) formV2.classList.remove('listening');
    }
  }

  // Web Speech Recognition — Auto Multi-Language with MediaRecorder -> Server Gemini STT fallback
  function initSpeechRecognition() {
    if ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window) {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      speechRecognizer = new SpeechRec();
      speechRecognizer.continuous = false;
      speechRecognizer.interimResults = false;
      // Language follows user selection — supports Tamil (ta-IN), Hindi (hi-IN), English (en-IN)
      // auto mode defaults to en-IN which also captures Tanglish/Hinglish
      speechRecognizer.lang = (selectedLanguage && selectedLanguage !== 'auto') ? selectedLanguage : 'en-IN';

      speechRecognizer.onstart = () => {
        isRecognizing = true;
        setAssistantState('listening', 'Listening... speak now.');
      };

      speechRecognizer.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
        if (!transcript) return;
        // Auto-detect language from what was actually spoken
        detectedLang = detectLanguage(transcript);
        console.log('🗣️ Transcript:', transcript, '| Detected Lang:', detectedLang);
        if (utteranceInput) utteranceInput.value = transcript;
        processConversationalTurn(transcript);
      };

      speechRecognizer.onerror = (err) => {
        const code = err?.error || 'unknown';
        console.warn('Speech recognition warning:', code);
        isRecognizing = false;

        // Fatal permission/hardware errors — stop infinite retry loop and tell the user clearly
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setAssistantState('muted', 'Microphone permission denied. Please allow mic access in browser settings.');
          return;
        }
        if (code === 'audio-capture') {
          setAssistantState('muted', 'No microphone detected. Check your audio input device.');
          return;
        }
        // Network error in browser Web Speech API — switch to server-side Gemini STT fallback
        if (code === 'network') {
          useServerSttFallback = true;
          setAssistantState('idle', 'Browser speech service unavailable — tap mic to record and transcribe via Gemini STT.');
          return;
        }
        if (isCallActive && !isMuted && !isProcessingTurn && !window.speechSynthesis?.speaking) {
          setTimeout(startListeningTurn, 600);
        }
      };

      speechRecognizer.onend = () => {
        isRecognizing = false;
        if (isCallActive && !isMuted && !isProcessingTurn && !useServerSttFallback && !window.speechSynthesis?.speaking) {
          setTimeout(startListeningTurn, 400);
        }
      };
    } else {
      useServerSttFallback = true;
      console.warn('Web SpeechRecognition unavailable; using MediaRecorder + Gemini STT fallback.');
    }
  }

  async function startServerSttRecording() {
    if (isRecordingAudio || isProcessingTurn || isMuted) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAssistantState('muted', 'Voice recording is not supported in this browser.');
      return;
    }
    try {
      mediaRecorderStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
        .find(m => MediaRecorder.isTypeSupported?.(m));
      mediaRecorder = preferredMime
        ? new MediaRecorder(mediaRecorderStream, { mimeType: preferredMime })
        : new MediaRecorder(mediaRecorderStream);
      mediaRecorderChunks = [];

      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) mediaRecorderChunks.push(ev.data);
      };

      mediaRecorder.onstop = async () => {
        isRecordingAudio = false;
        const mime = mediaRecorder?.mimeType || preferredMime || 'audio/webm';
        const blob = new Blob(mediaRecorderChunks, { type: mime });
        mediaRecorderChunks = [];
        if (mediaRecorderStream) {
          mediaRecorderStream.getTracks().forEach(t => t.stop());
          mediaRecorderStream = null;
        }
        if (blob.size === 0) {
          setAssistantState('idle', 'No audio recorded. Tap mic to try again.');
          return;
        }
        await uploadAudioToAgent(blob, mime);
      };

      mediaRecorder.start();
      isRecordingAudio = true;
      setAssistantState('listening', 'Recording... tap the mic again when done speaking.');
    } catch (err) {
      console.error('MediaRecorder start failed:', err);
      setAssistantState('muted', 'Microphone permission denied or unavailable.');
    }
  }

  function stopServerSttRecording() {
    if (mediaRecorder && isRecordingAudio && mediaRecorder.state !== 'inactive') {
      try { mediaRecorder.stop(); } catch (_) {}
    }
  }

  async function uploadAudioToAgent(blob, mime) {
    isProcessingTurn = true;
    setAssistantState('thinking', '🎙️ Transcribing with Gemini STT & updating ledger...');
    try {
      const ext = mime.includes('mp4') ? 'm4a' : (mime.includes('ogg') ? 'ogg' : 'webm');
      const formData = new FormData();
      formData.append('audio', blob, `voice.${ext}`);
      formData.append('userId', currentUserId);
      formData.append('language', selectedLanguage);
      formData.append('model', 'B');
      formData.append('autoCommit', 'true');
      formData.append('requestId', `voice_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);

      const response = await fetch('/api/voice/agent/process-audio', {
        method: 'POST',
        body: formData
      });
      const data = await response.json();
      if (!response.ok || data.success === false) {
        throw new Error(data.error || data.message || 'Voice transcription failed');
      }
      if (data.raw_transcript) {
        appendDialogMessage('user', data.raw_transcript);
      }
      handleAgentResponse(data);
    } catch (error) {
      console.error('Server STT error:', error);
      const errMsg = 'Voice transcription error: ' + error.message;
      appendDialogMessage('agent', errMsg);
      setAssistantState('idle', errMsg);
    } finally {
      isProcessingTurn = false;
    }
  }

  function startListeningTurn() {
    if (isMuted || isProcessingTurn) return;
    if (useServerSttFallback || !speechRecognizer) {
      startServerSttRecording();
      return;
    }
    // Dynamically update STT language on each turn to reflect current selection
    if (speechRecognizer.lang !== undefined) {
      speechRecognizer.lang = (selectedLanguage && selectedLanguage !== 'auto') ? selectedLanguage : 'en-IN';
    }
    if (!isRecognizing) {
      try {
        speechRecognizer.start();
      } catch (e) {
        // already active
      }
    }
  }

  // Form Submit Handler (if form is present)
  if (textForm) {
    textForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = utteranceInput ? utteranceInput.value.trim() : '';
      if (text) {
        processConversationalTurn(text);
        if (utteranceInput) utteranceInput.value = '';
      }
    });
  }

  // Inline Mic Button — start/stop voice session
  const inlineMicBtn = document.getElementById('inline-mic-btn');
  const inlineMicIcon = document.getElementById('inline-mic-icon');
  const micStatusDot = document.getElementById('mic-status-dot');
  const micStatusLabel = document.getElementById('mic-status-label');
  const chatInputFormV2 = document.querySelector('.chat-input-form-v2');

  if (inlineMicBtn) {
    inlineMicBtn.addEventListener('click', async () => {
      if (isRecordingAudio) {
        stopServerSttRecording();
      } else if (!isCallActive) {
        // Start voice session
        await startVoiceSession();
      } else if (isRecognizing && speechRecognizer) {
        // Stop current recognition turn gracefully
        try { speechRecognizer.stop(); } catch (e) {}
      } else {
        // Already connected — start a new listening turn
        startListeningTurn();
      }
    });
  }

  // Quick conversational prompt chips in hero bar
  voiceChips.forEach(chip => {
    chip.addEventListener('click', () => {
      const t = chip.dataset.text;
      if (!t) return;
      if (utteranceInput) utteranceInput.value = t;
      processConversationalTurn(t);
    });
  });

  // Hint chips below the input
  document.querySelectorAll('.hint-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const t = chip.dataset.text;
      if (!t) return;
      if (utteranceInput) utteranceInput.value = t;
      processConversationalTurn(t);
    });
  });

  // Clear Feed
  clearFeedBtn.addEventListener('click', () => {
    dialogFeed.innerHTML = '';
    turnCount = 0;
    dialogCountBadge.textContent = '0 Turns';
  });

  // --- Proactive Category Detection (before API call) ---
  const CATEGORY_TRIGGERS = [
    { words: ['grocery','groceries','sabzi','kirana','maligai','kaaikari','blinkit','zepto','d-mart','dmart','vegetables','veggies'], cat: 'Groceries', type: 'expense' },
    { words: ['food','lunch','dinner','breakfast','zomato','swiggy','restaurant','hotel','biryani','pizza','khana','saapadu','tiffin'], cat: 'Food & Dining', type: 'expense' },
    { words: ['auto','cab','uber','ola','rapido','metro','bus','petrol','diesel','fuel','train','ticket','vandi'], cat: 'Transport', type: 'expense' },
    { words: ['electricity','current bill','eb bill','power bill','water bill','wifi','internet','gas','cylinder'], cat: 'Utilities', type: 'expense' },
    { words: ['rent','vaadagai','kiraya','house rent'], cat: 'Rent', type: 'expense' },
    { words: ['movie','cinema','netflix','prime','hotstar','ott','padam','show'], cat: 'Entertainment', type: 'expense' },
    { words: ['doctor','hospital','medicine','marunthu','pharmacy','dawa'], cat: 'Healthcare', type: 'expense' },
    { words: ['shopping','amazon','flipkart','myntra','clothes','thuni','mall'], cat: 'Shopping', type: 'expense' },
    { words: ['salary','sambalam','tankhwah'], cat: 'Salary', type: 'income' },
    { words: ['sip','mutual fund','mf','fd','fixed deposit','gold','stocks','shares','invest'], cat: 'Mutual Fund SIP', type: 'investment' },
  ];

  function detectCategoryFromText(text) {
    const lower = text.toLowerCase();
    for (const trigger of CATEGORY_TRIGGERS) {
      if (trigger.words.some(w => lower.includes(w))) {
        return { category: trigger.cat, type: trigger.type };
      }
    }
    return null;
  }

  function detectAmountFromText(text) {
    const cleaned = String(text || '').replace(/\b20\d{2}[-/]\d{1,2}[-/]\d{1,2}\b/g, ' ');
    const m = cleaned.match(/(\d+(?:[.,]\d+)?)\s*(k|thousand|hazar|lakh|lacs?|latcham|ayiram|aayiram|crore|cr|kodi)?\b/i);
    if (!m) return null;
    const base = parseFloat(m[1].replace(',', ''));
    if (!Number.isFinite(base)) return null;
    const unit = (m[2] || '').toLowerCase();
    if (['k', 'thousand', 'hazar', 'ayiram', 'aayiram'].includes(unit)) return base * 1000;
    if (['lakh', 'lac', 'lacs', 'latcham'].includes(unit)) return base * 100000;
    if (['crore', 'cr', 'kodi'].includes(unit)) return base * 10000000;
    return base;
  }

  // Conversational Turn Processor (NLU + RAG + Firestore CRUD)
  async function processConversationalTurn(userText) {
    if (!userText || userText.trim() === '') return;

    appendDialogMessage('user', userText);
    setAssistantState('thinking', '⚡ Processing your request...');

    // Auto-detect language from user's text (for text-input path too)
    const textLang = detectLanguage(userText);
    // Sticky: if we detected a specific language, keep it for the session
    if (textLang !== 'en-IN' || /[\u0B80-\u0BFF\u0900-\u097F\u0D00-\u0D7F\u0C80-\u0CFF]/.test(userText)) {
      detectedLang = textLang;
    }

    // -- PROACTIVE FLOW: If user only said a category word with no amount --
    const detected = detectCategoryFromText(userText);
    const detectedAmt = detectAmountFromText(userText);

    if (detected && !detectedAmt && !proactiveContext) {
      proactiveContext = detected;
      // Reply in same language as user spoke
      const followUp = buildFollowUpInLang(detected.category, detectedLang);
      appendDialogMessage('agent', followUp, null);
      clarificationBanner.classList.remove('hidden');
      clarificationMsg.textContent = followUp;
      setAssistantState('speaking', followUp);
      // Always provide a callback — even if TTS is off — so listening restarts reliably
      speakAssistantResponse(followUp, detectedLang, () => {
        setAssistantState('listening', `Waiting for amount for ${detected.category}...`);
        if (isCallActive && !isMuted) {
          startListeningTurn();
        }
      });
      return;
    }

    // -- If proactiveContext is set and now user gave amount, merge --
    let finalText = userText;
    if (proactiveContext && detectedAmt) {
      finalText = `Spent ${userText} on ${proactiveContext.category}`;
      proactiveContext = null;
      clarificationBanner.classList.add('hidden');
    } else if (proactiveContext && !detectedAmt) {
      const followUp = buildFollowUpInLang(proactiveContext.category, detectedLang);
      appendDialogMessage('agent', followUp, null);
      speakAssistantResponse(followUp, detectedLang, () => startListeningTurn());
      return;
    } else {
      proactiveContext = null;
      clarificationBanner.classList.add('hidden');
    }

    isProcessingTurn = true;
    try {
      const response = await fetch('/api/voice/agent/conversation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: finalText,
          userId: currentUserId,
          language: selectedLanguage,
          model: 'B',
          autoCommit: true,
          requestId: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
        })
      });

      const data = await response.json();
      if (!response.ok || data.success === false) {
        throw new Error(data.error || data.message || `Request failed (${response.status})`);
      }
      handleAgentResponse(data);
    } catch (error) {
      console.error('Conversation turn error:', error);
      const errMsg = 'Error connecting to agent: ' + error.message;
      appendDialogMessage('agent', errMsg);
      setAssistantState('idle', errMsg);
    } finally {
      isProcessingTurn = false;
    }
  }

  function handleAgentResponse(data) {
    console.log('🤖 Conversational Agent Output:', data);

    jsonOutput.textContent = JSON.stringify(data, null, 2);
    if (data.parsedData?.confidence) {
      confidenceBadge.textContent = `Confidence: ${Math.round(data.parsedData.confidence * 100)}%`;
    }

    if (data.requires_clarification) {
      clarificationBanner.classList.remove('hidden');
      clarificationMsg.textContent = data.follow_up_question || data.spokenResponse || 'Please clarify the transaction details.';
    } else {
      clarificationBanner.classList.add('hidden');
    }

    // Proactively handle clarification_needed from backend too
    if (data.action_performed === 'clarification_needed' && data.parsedData) {
      const cat = data.parsedData.category;
      if (cat && cat !== 'Other') {
        proactiveContext = { category: cat, type: data.parsedData.transaction_type || 'expense' };
      }
    }

    const reply = data.spokenResponse || data.confirmation_spoken || 'Transaction processed successfully.';
    appendDialogMessage('agent', reply, data.action_performed);

    if (Array.isArray(data.transactions)) {
      allTransactions = data.transactions;
      renderLedger(allTransactions);
      updateStats(allTransactions);
    } else {
      loadTransactions();
    }

    if (data.ragResult?.summary) {
      ragContextBox.innerHTML = `<strong>🧠 RAG Financial Summary:</strong><p>${escapeHtml(data.ragResult.summary)}</p>`;
    } else if (data.action_performed === 'create' && data.auto_committed && data.parsedData) {
      ragContextBox.innerHTML = `<strong>🧠 Vector Memory Ingested:</strong><p>Embedded: ${escapeHtml(data.parsedData.transaction_type)} of ₹${data.parsedData.amount} for ${escapeHtml(data.parsedData.category)} (${escapeHtml(data.parsedData.date)}).</p>`;
    }

    const responseLang = data.detected_language || detectedLang || 'en-IN';
    setAssistantState('speaking', reply);
    speakAssistantResponse(reply, responseLang, () => {
      if (isCallActive && !isMuted && !useServerSttFallback) {
        setAssistantState('listening', 'Listening for your next command...');
        startListeningTurn();
      } else {
        setAssistantState('idle', 'Ready for next voice or text input.');
      }
    });
  }

  // Append Message to Conversation Feed
  function appendDialogMessage(sender, text, actionTag = null) {
    turnCount++;
    dialogCountBadge.textContent = `${turnCount} Turns`;

    const msgEl = document.createElement('div');
    msgEl.className = `dialog-msg ${sender}-msg`;

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const avatar = sender === 'user' ? '👤' : '🤖';
    const senderName = sender === 'user' ? 'You' : 'LigthsON Agent';

    let tagHtml = '';
    if (actionTag) {
      tagHtml = `<span class="msg-crud-tag tag-${actionTag}">CRUD: ${actionTag.toUpperCase()}</span>`;
    }

    msgEl.innerHTML = `
      <div class="msg-avatar">${avatar}</div>
      <div class="msg-content">
        <div class="msg-header">
          <strong>${senderName}</strong>
          <span class="msg-time">${now}</span>
        </div>
        <p>${escapeHtml(text)}</p>
        ${tagHtml}
      </div>
    `;

    dialogFeed.appendChild(msgEl);
    dialogFeed.scrollTop = dialogFeed.scrollHeight;
  }

  // -------------------------------------------------------
  // PROACTIVE FOLLOW-UP PHRASES IN DETECTED LANGUAGE
  // -------------------------------------------------------
  function buildFollowUpInLang(category, lang) {
    if (lang === 'ta-IN') {
      // Tamil reply
      const map = {
        'Groceries':     `${category} ku evvalavu rooba kuduthunga?`,
        'Food & Dining': `Saapadu ku evvalavu achu?`,
        'Transport':     `${category} ku evvalavu kaasu achu?`,
        'Utilities':     `${category} bill evvalavu?`,
        'Rent':          `Vaadagai evvalavu?`,
        'Entertainment': `${category} ku evvalavu rooba?`,
        'Healthcare':    `${category} ku evvalavu rooba achu?`,
        'Shopping':      `Evvalavu rooba selavachu?`,
        'Salary':        `Evvalavu sambalam vanthathu?`,
      };
      return map[category] || `${category} ku evvalavu rooba?`;
    }
    if (lang === 'hi-IN') {
      // Hindi reply
      const map = {
        'Groceries':     `${category} ke liye kitne rupaye kharch kiye?`,
        'Food & Dining': `Khane ke liye kitna kharcha hua?`,
        'Transport':     `${category} mein kitna kharch hua?`,
        'Utilities':     `${category} ka bill kitna aaya?`,
        'Rent':          `Kiraya kitna diya?`,
        'Entertainment': `${category} ke liye kitne rupaye?`,
        'Healthcare':    `${category} ka kharcha kitna aaya?`,
        'Shopping':      `Kitne rupaye kharch kiye?`,
        'Salary':        `Kitni salary mili?`,
      };
      return map[category] || `${category} ke liye kitne rupaye?`;
    }
    // English (default) — direct and friendly
    return `How much did you spend for ${category}?`;
  }

  // -------------------------------------------------------
  // TEXT-TO-SPEECH — Dynamic Voice Persona & Auto Language
  // -------------------------------------------------------
  function speakAssistantResponse(text, lang, onEndCallback, personaId = selectedPersona) {
    // Support legacy 2-arg calls: speakAssistantResponse(text, callback)
    if (typeof lang === 'function') { onEndCallback = lang; lang = detectedLang; }
    if (!lang) lang = (selectedLanguage !== 'auto' ? selectedLanguage : detectedLang) || 'en-IN';

    if (!ttsAudioToggle || !ttsAudioToggle.checked) {
      if (onEndCallback) onEndCallback();
      return;
    }
    if (!('speechSynthesis' in window)) {
      if (onEndCallback) onEndCallback();
      return;
    }

    try {
      window.speechSynthesis.cancel();
    } catch (_) {}

    const persona = getPersonaConfig(personaId || selectedPersona);

    let cleanText = text
      .replace(/₹\s*(\d+(?:[.,]\d+)?)/g, lang.startsWith('ta') ? '$1 ரூபாய்' : (lang.startsWith('hi') ? '$1 रुपये' : '₹$1'))
      .replace(/[*#`_~]/g, '')
      .trim();

    // Pick best voice for this language & persona
    const voice = pickVoiceForLang(lang, personaId);
    const allVoices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];

    // If no Tamil/Hindi voice found, fall back to en-IN but keep the text
    // (browser will still attempt to render the script; better than silent fail)
    const effectiveLang = voice ? lang : 'en-IN';
    const effectiveVoice = voice || (allVoices.find(v => v.lang === 'en-IN') || allVoices.find(v => v.lang.startsWith('en')) || null);

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate   = 1.0;
    utterance.pitch  = persona.pitch || 1.0;
    utterance.volume = 1.0;
    utterance.lang   = effectiveLang;
    if (effectiveVoice) utterance.voice = effectiveVoice;

    console.log(`🔊 TTS → persona:${persona.name} | lang:${lang}→${effectiveLang} | voice:${effectiveVoice?.name || 'browser-default'} | text: ${text.slice(0,60)}...`);

    let hasEnded = false;
    let keepAlive = null;
    let safetyTimer = null;
    const finish = () => {
      if (hasEnded) return;
      hasEnded = true;
      if (keepAlive) clearInterval(keepAlive);
      if (safetyTimer) clearTimeout(safetyTimer);
      if (onEndCallback) onEndCallback();
    };

    // Safety guard: if browser blocks autoplay speechSynthesis and never fires onend, resume mic anyway
    safetyTimer = setTimeout(finish, Math.max(4000, Math.min(15000, cleanText.length * 110)));

    keepAlive = setInterval(() => {
      if (!window.speechSynthesis.speaking) { clearInterval(keepAlive); return; }
      window.speechSynthesis.pause();
      window.speechSynthesis.resume();
    }, 6000);

    utterance.onend = finish;
    utterance.onerror = (e) => {
      console.warn('TTS error:', e?.error, '| lang:', effectiveLang, '| voice:', effectiveVoice?.name);
      // Last-resort retry: no voice assignment, let browser auto-pick
      try {
        const retryUtterance = new SpeechSynthesisUtterance(cleanText);
        retryUtterance.rate = 1.0;
        retryUtterance.pitch = persona.pitch || 1.0;
        retryUtterance.lang = lang.startsWith('ta') ? 'ta' : effectiveLang;
        retryUtterance.onend = finish;
        retryUtterance.onerror = finish;
        window.speechSynthesis.speak(retryUtterance);
      } catch (_) { finish(); }
    };

    // 80ms delay to ensure speechSynthesis.cancel() has settled
    setTimeout(() => {
      window.speechSynthesis.speak(utterance);
    }, 80);
  }

  // Load Transactions from Backend
  async function loadTransactions() {
    try {
      const res = await fetch(`/api/voice/transactions?userId=${currentUserId}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.transactions)) {
        allTransactions = data.transactions;
        renderLedger(allTransactions);
        updateStats(allTransactions);
      }
    } catch (e) {
      console.warn('Failed to load transactions:', e);
    }
  }

  // Render Ledger Cards
  function renderLedger(transactions) {
    let filtered = transactions;
    if (currentFilter !== 'all') {
      filtered = transactions.filter(t => t.transaction_type === currentFilter);
    }

    countAll.textContent = transactions.length;
    countExp.textContent = transactions.filter(t => t.transaction_type === 'expense').length;
    countInc.textContent = transactions.filter(t => t.transaction_type === 'income').length;
    countInv.textContent = transactions.filter(t => t.transaction_type === 'investment').length;

    if (filtered.length === 0) {
      transactionsList.innerHTML = `<div class="empty-state" style="padding: 24px; text-align: center; color: var(--text-dim);">No transactions found in this view. Speak a transaction to add one!</div>`;
      return;
    }

    transactionsList.innerHTML = '';
    filtered.forEach((tx) => {
      const card = document.createElement('div');
      card.className = 'tx-card';
      card.id = `tx-${tx.id}`;

      const iconMap = {
        expense: '🛒',
        income: '💰',
        investment: '📈'
      };
      const icon = iconMap[tx.transaction_type] || '💳';
      const amountPrefix = tx.transaction_type === 'income' ? '+' : (tx.transaction_type === 'investment' ? '▲' : '-');

      card.innerHTML = `
        <div class="tx-left">
          <div class="tx-icon icon-${tx.transaction_type}">${icon}</div>
          <div class="tx-info">
            <span class="tx-category">${escapeHtml(tx.category || 'General')}</span>
            <div class="tx-meta">
              <span>📅 ${tx.date || 'Today'}</span>
              <span>•</span>
              <span>🏷️ ${tx.transaction_type.toUpperCase()}</span>
              ${tx.notes ? `<span>• 📝 ${escapeHtml(tx.notes)}</span>` : ''}
            </div>
          </div>
        </div>
        <div class="tx-right">
          <span class="tx-amount amount-${tx.transaction_type}">${amountPrefix}₹${Number(tx.amount || 0).toLocaleString('en-IN')}</span>
          <div class="tx-actions">
            <button class="tx-btn edit-btn" title="Edit" data-id="${tx.id}" data-type="${tx.transaction_type}">✏️</button>
            <button class="tx-btn delete-btn" title="Delete" data-id="${tx.id}" data-type="${tx.transaction_type}">🗑️</button>
          </div>
        </div>
      `;

      card.querySelector('.edit-btn').addEventListener('click', () => openEditModal(tx));
      card.querySelector('.delete-btn').addEventListener('click', () => deleteTransaction(tx.transaction_type, tx.id));

      transactionsList.appendChild(card);
    });
  }

  // Update Summary Counters
  function updateStats(transactions) {
    const expenses = transactions.filter(t => t.transaction_type === 'expense').reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const income = transactions.filter(t => t.transaction_type === 'income').reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const investments = transactions.filter(t => t.transaction_type === 'investment').reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    totalExpensesStat.textContent = `₹${expenses.toLocaleString('en-IN')}`;
    totalIncomeStat.textContent = `₹${income.toLocaleString('en-IN')}`;
    totalInvestmentsStat.textContent = `₹${investments.toLocaleString('en-IN')}`;
  }

  // Filter Tabs
  filterTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      filterTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentFilter = tab.dataset.filter;
      renderLedger(allTransactions);
    });
  });

  // Refresh Ledger
  refreshLedgerBtn.addEventListener('click', () => {
    loadTransactions();
  });

  // Trigger RAG Full Summary
  triggerRagSummaryBtn.addEventListener('click', async () => {
    ragContextBox.innerHTML = `<span style="color: var(--primary-glow);">Generating comprehensive RAG financial report...</span>`;
    try {
      const res = await fetch('/api/voice/rag/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUserId })
      });
      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.error || data.message || `Summary request failed (${res.status})`);
      }
      if (data.summary) {
        ragContextBox.innerHTML = `<strong>📊 Comprehensive Financial Health Report:</strong><p>${escapeHtml(data.summary)}</p>`;
        speakAssistantResponse("Here is your full financial summary: " + data.summary.slice(0, 200));
      } else {
        ragContextBox.innerHTML = `<span style="color: var(--text-dim);">No summary returned yet. Add a few transactions and try again.</span>`;
      }
    } catch (e) {
      ragContextBox.innerHTML = `<span style="color: #f87171;">Failed to generate summary: ${e.message}</span>`;
    }
  });

  // Delete Transaction — instant, no confirmation dialog
  async function deleteTransaction(type, id) {
    try {
      const res = await fetch(`/api/voice/transactions/${type}/${id}?userId=${currentUserId}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        allTransactions = allTransactions.filter(t => t.id !== id);
        renderLedger(allTransactions);
        updateStats(allTransactions);
        appendDialogMessage('agent', `✅ Deleted ${type} transaction from your records.`, 'delete');
        await loadTransactions();
      } else {
        appendDialogMessage('agent', `⚠️ Delete failed: ${data.error || 'Transaction not found'}`, 'delete');
      }
    } catch (e) {
      appendDialogMessage('agent', `❌ Delete error: ${e.message}`, 'delete');
    }
  }

  // Modal Handlers
  const modalCategoryOptions = {
    expense: ['Essential', 'Mandatory', 'Discretionary', 'Groceries', 'Food Dining', 'Transportation', 'Utilities', 'Medical Care', 'Shopping', 'Travel'],
    income: ['Active', 'Passive', 'Salary', 'Freelancing', 'Dividends', 'Rental Income', 'Business Profit', 'Interest'],
    investment: ['Mutual Fund', 'Stocks', 'Fixed Deposit', 'Recurring Deposit', 'Savings', 'Gold', 'Crypto', 'Other']
  };

  function refreshCategoryOptions(type, currentVal = '') {
    const list = [...(modalCategoryOptions[type] || modalCategoryOptions.expense)];
    if (currentVal && !list.some(c => c.toLowerCase() === currentVal.toLowerCase())) {
      list.unshift(currentVal);
    }
    modalCategory.innerHTML = list
      .map(cat => `<option value="${escapeHtml(cat)}" ${cat.toLowerCase() === (currentVal || '').toLowerCase() ? 'selected' : ''}>${escapeHtml(cat)}</option>`)
      .join('');
    if (currentVal) {
      modalCategory.value = currentVal;
    } else if (list.length > 0) {
      modalCategory.value = list[0];
    }
  }

  modalType.addEventListener('change', () => {
    refreshCategoryOptions(modalType.value);
  });

  manualAddBtn.addEventListener('click', () => {
    modalTitle.textContent = 'Add Transaction';
    modalDocId.value = '';
    modalType.value = 'expense';
    refreshCategoryOptions('expense');
    modalAmount.value = '';
    modalDate.value = new Date().toISOString().split('T')[0];
    modalNotes.value = '';
    modal.classList.remove('hidden');
  });

  function openEditModal(tx) {
    modalTitle.textContent = 'Edit Transaction';
    modalDocId.value = tx.id;
    modalType.value = tx.transaction_type;
    refreshCategoryOptions(tx.transaction_type, tx.category || tx.subType);
    modalAmount.value = tx.amount || '';
    modalDate.value = tx.date || new Date().toISOString().split('T')[0];
    modalNotes.value = tx.notes || '';
    modal.classList.remove('hidden');
  }

  modalCloseBtn.addEventListener('click', () => modal.classList.add('hidden'));
  modalCancelBtn.addEventListener('click', () => modal.classList.add('hidden'));

  modalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const docId = modalDocId.value;
    const type = modalType.value;
    const payload = {
      transaction_type: type,
      category: modalCategory.value,
      amount: parseFloat(modalAmount.value),
      date: modalDate.value,
      notes: modalNotes.value,
      userId: currentUserId
    };

    try {
      let res, data;
      if (docId) {
        res = await fetch(`/api/voice/transactions/${type}/${docId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } else {
        res = await fetch(`/api/voice/transactions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }

      data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save transaction');
      }

      if (docId) {
        appendDialogMessage('agent', `Updated ${type} (${payload.category}) to ₹${payload.amount}.`, 'update');
      } else {
        appendDialogMessage('agent', `Created new ${type} for ${payload.category} of ₹${payload.amount}.`, 'create');
      }

      modal.classList.add('hidden');
      await loadTransactions();
    } catch (err) {
      alert('Save failed: ' + err.message);
    }
  });

  function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
});
