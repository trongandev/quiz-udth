(function () {
  "use strict";

  const DATA = window.QUIZ_DATA;
  if (!DATA || !Array.isArray(DATA.questions)) {
    alert("Không tìm thấy dữ liệu câu hỏi (data/questions.js). Hãy chạy convert_txt_to_json.py trước.");
    return;
  }

  const STORAGE_KEY = "udth_quiz_state_v2";
  const LABELS = ["A", "B", "C", "D"];
  const NODES_PER_MODULE = 15; // 150 / 10 = 15 nodes
  const PASS_RATIO = 0.8; // 80%

  const MODULE_ACCENTS = {
    "module-01": {
      banner: "bg-emerald-600 text-white shadow-[0_4px_0_#047857]",
      nodeActive: "bg-[#58cc02] text-white shadow-[0_7px_0_#46a302] hover:bg-[#61d806] active:shadow-[0_2px_0_#46a302]",
      stroke: "#58cc02",
      ping: "bg-[#58cc02]/35",
      bubble: "bg-[#58cc02] text-white",
      bubbleArrow: "bg-[#58cc02]",
    },
    "module-02": {
      banner: "bg-sky-600 text-white shadow-[0_4px_0_#0369a1]",
      nodeActive: "bg-sky-500 text-white shadow-[0_7px_0_#0369a1] hover:bg-sky-400 active:shadow-[0_2px_0_#0369a1]",
      stroke: "#0ea5e9",
      ping: "bg-sky-500/35",
      bubble: "bg-sky-500 text-white",
      bubbleArrow: "bg-sky-500",
    },
    "module-03": {
      banner: "bg-blue-600 text-white shadow-[0_4px_0_#1d4ed8]",
      nodeActive: "bg-blue-500 text-white shadow-[0_7px_0_#1d4ed8] hover:bg-blue-400 active:shadow-[0_2px_0_#1d4ed8]",
      stroke: "#3b82f6",
      ping: "bg-blue-500/35",
      bubble: "bg-blue-600 text-white",
      bubbleArrow: "bg-blue-600",
    },
    "module-04": {
      banner: "bg-teal-600 text-white shadow-[0_4px_0_#0f766e]",
      nodeActive: "bg-teal-500 text-white shadow-[0_7px_0_#0f766e] hover:bg-teal-400 active:shadow-[0_2px_0_#0f766e]",
      stroke: "#14b8a6",
      ping: "bg-teal-500/35",
      bubble: "bg-teal-600 text-white",
      bubbleArrow: "bg-teal-600",
    },
    "module-05": {
      banner: "bg-amber-500 text-white shadow-[0_4px_0_#b45309]",
      nodeActive: "bg-amber-500 text-white shadow-[0_7px_0_#b45309] hover:bg-amber-400 active:shadow-[0_2px_0_#b45309]",
      stroke: "#f59e0b",
      ping: "bg-amber-500/35",
      bubble: "bg-amber-500 text-white",
      bubbleArrow: "bg-amber-500",
    },
    "module-06": {
      banner: "bg-cyan-600 text-white shadow-[0_4px_0_#0e7490]",
      nodeActive: "bg-cyan-500 text-white shadow-[0_7px_0_#0e7490] hover:bg-cyan-400 active:shadow-[0_2px_0_#0e7490]",
      stroke: "#06b6d4",
      ping: "bg-cyan-500/35",
      bubble: "bg-cyan-600 text-white",
      bubbleArrow: "bg-cyan-600",
    },
  };

  // Audio feedback (audio/correct.mp3 & audio/wrong.mp3)
  const audioCorrect = new Audio("audio/correct.mp3");
  const audioWrong = new Audio("audio/wrong.mp3");

  function playFeedbackAudio(isCorrect) {
    try {
      const snd = isCorrect ? audioCorrect : audioWrong;
      snd.currentTime = 0;
      snd.play().catch(() => {});
    } catch (_) {}
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
  }

  function generatePlayerId() {
    return "u_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }

  function loadState() {
    try {
      // Migrate from v1 if present
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem("udth_quiz_state_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          playerId: parsed.playerId || generatePlayerId(),
          playerName: parsed.playerName || "",
          mastered: parsed.mastered || {},
          wrong: parsed.wrong || {},
          bookmarks: parsed.bookmarks || {},
          notes: parsed.notes || {},
          streak: parsed.streak || 0,
          bestStreak: parsed.bestStreak || 0,
          totalStudySec: parsed.totalStudySec || 0,
          theme: parsed.theme || "light",
          activeModuleId: parsed.activeModuleId || parsed.lastModuleId || "module-01",
          unlockedModules: Array.isArray(parsed.unlockedModules) && parsed.unlockedModules.length
            ? parsed.unlockedModules
            : ["module-01"],
          completedNodes: parsed.completedNodes || {},
          localLeaderboard: Array.isArray(parsed.localLeaderboard) ? parsed.localLeaderboard : [],
        };
      }
    } catch (_) {}
    const fresh = {
      playerId: generatePlayerId(),
      playerName: "",
      mastered: {},
      wrong: {},
      bookmarks: {},
      notes: {},
      streak: 0,
      bestStreak: 0,
      totalStudySec: 0,
      theme: "light",
      activeModuleId: "module-01",
      unlockedModules: ["module-01"],
      completedNodes: {},
      localLeaderboard: [],
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch (_) {}
    return fresh;
  }

  let appState = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    } catch (_) {}
  }

  // =========================================================
  // FIREBASE FIRESTORE INIT
  // =========================================================
  let firestoreDb = null;
  let isFirebaseReady = false;

  function initFirebase() {
    const cfg = window.FIREBASE_CONFIG;
    if (
      cfg &&
      cfg.apiKey &&
      cfg.apiKey !== "YOUR_API_KEY" &&
      cfg.projectId &&
      cfg.projectId !== "YOUR_PROJECT_ID" &&
      window.firebase
    ) {
      try {
        if (!window.firebase.apps.length) {
          window.firebase.initializeApp(cfg);
        }
        firestoreDb = window.firebase.firestore();
        if (window.location.protocol.startsWith("http") && typeof window.firebase.analytics === "function") {
          window.firebase.analytics();
        }
        isFirebaseReady = true;
      } catch (err) {
        console.warn("Firebase init error:", err);
      }
    }
  }
  initFirebase();

  // Utilities
  function normalizeVN(str) {
    return (str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function formatStudyDuration(sec) {
    const total = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    if (h > 0) return `${h}g ${m}p`;
    if (m > 0) return `${m} phút`;
    return `${total} giây`;
  }

  function isAnswerCorrect(selectedOrigLabels, correctAnswers) {
    if (!selectedOrigLabels || selectedOrigLabels.length !== correctAnswers.length) return false;
    const setA = new Set(selectedOrigLabels);
    return correctAnswers.every((ans) => setA.has(ans));
  }

  function getCompletedLearningNodesCount() {
    let count = 0;
    DATA.modules.forEach((m) => {
      for (let i = 1; i <= NODES_PER_MODULE; i++) {
        if (appState.completedNodes[`${m.id}-n${String(i).padStart(2, "0")}`]) count += 1;
      }
    });
    return count;
  }

  // Study Time Tracker (ticks every 5s when user is in quiz or flashcard)
  setInterval(() => {
    if (document.hidden) return;
    if (currentView === "quiz" || currentView === "flashcard") {
      appState.totalStudySec = (appState.totalStudySec || 0) + 5;
      saveState();
      if (appState.totalStudySec % 30 === 0) {
        scheduleLearnerSync();
      }
    }
  }, 5000);

  // Theme
  function applyTheme() {
    const isDark = appState.theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    const ddLabel = document.getElementById("ddThemeLabel");
    const ddIcon = document.getElementById("ddThemeIcon");
    if (ddLabel) ddLabel.textContent = isDark ? "Giao diện Sáng" : "Giao diện Tối";
    if (ddIcon) ddIcon.setAttribute("data-lucide", isDark ? "sun" : "moon");
    refreshIcons();
  }

  // Avatar & Dropdown Menu
  function closeAvatarDropdown() {
    const dd = document.getElementById("avatarDropdown");
    const btn = document.getElementById("btnAvatarMenu");
    if (dd) dd.classList.add("hidden");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  document.getElementById("btnAvatarMenu").addEventListener("click", (e) => {
    e.stopPropagation();
    const dd = document.getElementById("avatarDropdown");
    const btn = document.getElementById("btnAvatarMenu");
    const willOpen = dd.classList.contains("hidden");
    if (willOpen) {
      document.getElementById("ddPlayerName").textContent = appState.playerName || "Chưa đặt tên";
      document.getElementById("ddPlayerStats").textContent = `${getCompletedLearningNodesCount()}/${
        DATA.modules.length * NODES_PER_MODULE
      } Node · ${formatStudyDuration(appState.totalStudySec)}`;
      document.getElementById("ddWrongCount").textContent = Object.keys(appState.wrong).length;
      document.getElementById("ddBookmarkCount").textContent = Object.keys(appState.bookmarks).length;
      dd.classList.remove("hidden");
      btn.setAttribute("aria-expanded", "true");
    } else {
      closeAvatarDropdown();
    }
  });

  document.addEventListener("click", (e) => {
    const dd = document.getElementById("avatarDropdown");
    const btn = document.getElementById("btnAvatarMenu");
    if (dd && !dd.classList.contains("hidden") && !dd.contains(e.target) && !btn.contains(e.target)) {
      closeAvatarDropdown();
    }
  });

  document.getElementById("ddBtnTheme").addEventListener("click", () => {
    appState.theme = appState.theme === "dark" ? "light" : "dark";
    saveState();
    applyTheme();
    closeAvatarDropdown();
  });

  document.getElementById("ddBtnExam").addEventListener("click", () => {
    closeAvatarDropdown();
    openExamModal();
  });

  document.getElementById("ddBtnSettings").addEventListener("click", () => {
    closeAvatarDropdown();
    openSettingsModal();
  });

  document.getElementById("ddBtnWrong").addEventListener("click", () => {
    closeAvatarDropdown();
    const qs = DATA.questions.filter((q) => appState.wrong[q.id]);
    if (!qs.length) {
      alert("Tuyệt vời! Bạn chưa có câu nào bị sai.");
      return;
    }
    startQuizSession({ mode: "practice", title: "Ôn câu hay sai", questions: qs });
  });

  document.getElementById("ddBtnBookmark").addEventListener("click", () => {
    closeAvatarDropdown();
    const qs = DATA.questions.filter((q) => appState.bookmarks[q.id]);
    if (!qs.length) {
      alert("Bạn chưa đánh dấu câu nào. Hãy nhấn 'Đánh dấu' hoặc phím B khi làm bài.");
      return;
    }
    startQuizSession({ mode: "practice", title: "Câu đã đánh dấu", questions: qs });
  });

  // =========================================================
  // WELCOME NAME GATE (FIRST-TIME)
  // =========================================================
  function updateHeaderPlayer() {
    const name = (appState.playerName || "").trim();
    const initialEl = document.getElementById("avatarInitial");
    const labelEl = document.getElementById("avatarNameLabel");
    if (initialEl) {
      initialEl.textContent = name ? name.charAt(0).toUpperCase() : "?";
    }
    if (labelEl) {
      labelEl.textContent = name || "Tài khoản";
    }
  }

  function checkWelcomeGate() {
    if (!appState.playerName) {
      const m = document.getElementById("welcomeModal");
      m.classList.remove("hidden");
      m.classList.add("flex");
      setTimeout(() => document.getElementById("welcomeNameInput")?.focus(), 50);
    }
  }

  document.getElementById("welcomeForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const val = document.getElementById("welcomeNameInput").value.trim();
    if (!val) return;
    appState.playerName = val.slice(0, 40);
    saveState();
    updateHeaderPlayer();
    const m = document.getElementById("welcomeModal");
    m.classList.add("hidden");
    m.classList.remove("flex");
    await syncLearnerProgressNow();
    renderDashboard(true);
  });

  // View Navigation
  const views = ["dashboard", "quiz", "flashcard", "bank", "leaderboard"];
  let currentView = "dashboard";

  function showQuizModulePicker() {
    document.getElementById("quizModulePicker").classList.remove("hidden");
    document.getElementById("quizWorkspace").classList.add("hidden");
    const bottomNav = document.getElementById("mobileBottomNav");
    if (bottomNav) bottomNav.classList.remove("hidden");

    const resumeBanner = document.getElementById("quizResumeBanner");
    if (session.questions && session.questions.length) {
      resumeBanner.innerHTML = `
        <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div class="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">Đang làm dở</div>
            <div class="text-sm font-extrabold text-slate-900 dark:text-slate-100">${escapeHtml(session.title)} · Câu ${session.index + 1}/${session.questions.length}</div>
          </div>
          <button type="button" id="btnResumeQuizSession" class="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700">
            <i data-lucide="play" class="h-4 w-4"></i>
            <span>Tiếp tục làm bài</span>
          </button>
        </div>
      `;
      resumeBanner.classList.remove("hidden");
      document.getElementById("btnResumeQuizSession").addEventListener("click", () => {
        document.getElementById("quizModulePicker").classList.add("hidden");
        document.getElementById("quizWorkspace").classList.remove("hidden");
        if (bottomNav) bottomNav.classList.add("hidden");
        renderQuizQuestion();
      });
    } else {
      resumeBanner.classList.add("hidden");
    }

    const grid = document.getElementById("quizModuleGrid");
    grid.innerHTML = DATA.modules
      .map((m) => {
        const modQs = DATA.questions.filter((q) => q.moduleId === m.id);
        const modMastered = modQs.filter((q) => appState.mastered[q.id]).length;
        const modPct = Math.round((modMastered / modQs.length) * 100);
        const accent = MODULE_ACCENTS[m.id] || MODULE_ACCENTS["module-01"];
        return `
          <div class="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <div class="flex items-center justify-between gap-2">
                <span class="rounded-lg px-2.5 py-1 text-xs font-extrabold ${accent.banner}">${m.code}</span>
                <span class="text-xs font-bold tabular-nums text-slate-500">${modMastered}/${m.questionCount} câu</span>
              </div>
              <h2 class="mt-3 text-sm font-extrabold leading-snug">${m.title}</h2>
              <div class="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div class="h-full rounded-full bg-blue-600" style="width:${modPct}%"></div>
              </div>
            </div>
            <div class="mt-4 grid grid-cols-2 gap-2">
              <button type="button" data-pick-mod="${m.id}" class="duo-btn duo-blue inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-500">
                <i data-lucide="play" class="h-3.5 w-3.5"></i>
                <span>Luyện (${m.questionCount})</span>
              </button>
              <button type="button" data-mock-mod="${m.id}" class="duo-btn duo-amber inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-white hover:bg-amber-400">
                <i data-lucide="timer" class="h-3.5 w-3.5"></i>
                <span>Thi thử (30)</span>
              </button>
            </div>
          </div>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-pick-mod]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const modId = btn.dataset.pickMod;
        const mod = DATA.modules.find((m) => m.id === modId);
        const qs = DATA.questions.filter((q) => q.moduleId === modId);
        const firstUnmastered = qs.findIndex((q) => !appState.mastered[q.id]);
        startQuizSession({
          mode: "practice",
          title: mod?.code || "Luyện tập",
          questions: qs,
          startIndex: firstUnmastered >= 0 ? firstUnmastered : 0,
        });
      });
    });

    grid.querySelectorAll("[data-mock-mod]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const modId = btn.dataset.mockMod;
        const mod = DATA.modules.find((m) => m.id === modId);
        const pool = DATA.questions.filter((q) => q.moduleId === modId);
        const picked = shuffleArray(pool).slice(0, 30);
        startQuizSession({
          mode: "exam",
          kind: "mockExam",
          scope: modId,
          title: `Thi thử ${mod?.code || ""}`,
          questions: picked,
          shuffleQ: true,
          shuffleOpt: true,
          minutes: 30,
        });
      });
    });

    refreshIcons();
  }

  document.getElementById("btnQuickMock30")?.addEventListener("click", () => {
    const picked = shuffleArray(DATA.questions).slice(0, 30);
    startQuizSession({
      mode: "exam",
      kind: "mockExam",
      scope: "all",
      title: "Thi thử Tổng hợp",
      questions: picked,
      shuffleQ: true,
      shuffleOpt: true,
      minutes: 30,
    });
  });

  function switchView(viewName) {
    currentView = viewName;
    views.forEach((v) => {
      document.getElementById(`view-${v}`).classList.toggle("hidden", v !== viewName);
    });

    const bottomNav = document.getElementById("mobileBottomNav");
    if (bottomNav) {
      bottomNav.classList.toggle("hidden", viewName === "quiz" && !document.getElementById("quizWorkspace").classList.contains("hidden"));
    }

    document.querySelectorAll(".nav-btn").forEach((btn) => {
      const active = btn.dataset.view === viewName;
      btn.className = active
        ? "nav-btn flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-400"
        : "nav-btn flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100";
    });
    document.querySelectorAll(".nav-btn-mobile").forEach((btn) => {
      const active = btn.dataset.view === viewName;
      btn.className = active
        ? "nav-btn-mobile flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-blue-600 dark:text-blue-400"
        : "nav-btn-mobile flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400";
    });

    if (viewName !== "dashboard") {
      document.getElementById("btnJumpActiveNode")?.classList.add("hidden");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (viewName === "dashboard") renderDashboard(true);
    if (viewName === "quiz") showQuizModulePicker();
    if (viewName === "bank") renderBank(true);
    if (viewName === "flashcard") renderFlashcard();
    if (viewName === "leaderboard") renderLeaderboard();
  }

  document.querySelectorAll(".nav-btn, .nav-btn-mobile").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });
  document.getElementById("brandHome").addEventListener("click", () => switchView("dashboard"));
  document.getElementById("btnQuizBackHome").addEventListener("click", () => showQuizModulePicker());
  document.getElementById("btnLessonExit")?.addEventListener("click", () => {
    stopTimer();
    switchView("dashboard");
  });

  // =========================================================
  // DUOLINGO LEARNING PATH (DASHBOARD)
  // =========================================================
  function isModuleUnlocked(modId) {
    return appState.unlockedModules.includes(modId);
  }

  function isModuleCompleted(modId) {
    if (appState.completedNodes[`${modId}-master`]) return true;
    for (let i = 1; i <= NODES_PER_MODULE; i++) {
      if (!appState.completedNodes[`${modId}-n${String(i).padStart(2, "0")}`]) return false;
    }
    return true;
  }

  function getActiveNodeIndex(modId) {
    for (let i = 1; i <= NODES_PER_MODULE; i++) {
      if (!appState.completedNodes[`${modId}-n${String(i).padStart(2, "0")}`]) {
        return i;
      }
    }
    return NODES_PER_MODULE + 1; // Master node
  }

  function getNodeQuestions(modId, nodeIndex) {
    const modQs = DATA.questions.filter((q) => q.moduleId === modId);
    const start = (nodeIndex - 1) * 10;
    return modQs.slice(start, start + 10);
  }

  function unlockNextModule(currentModId) {
    const idx = DATA.modules.findIndex((m) => m.id === currentModId);
    if (idx >= 0 && idx + 1 < DATA.modules.length) {
      const nextMod = DATA.modules[idx + 1].id;
      if (!appState.unlockedModules.includes(nextMod)) {
        appState.unlockedModules.push(nextMod);
      }
      return nextMod;
    }
    return null;
  }

  let activeNodeObserver = null;

  function renderDashboard(shouldScrollToActive = false) {
    const offsets = [0, 34, 54, 34, 0, -34, -54, -34];
    const pathEl = document.getElementById("learningPathContainer");

    let primaryActiveModId = appState.activeModuleId || "module-01";
    if (isModuleCompleted(primaryActiveModId)) {
      const nextIncomplete = DATA.modules.find((m) => isModuleUnlocked(m.id) && !isModuleCompleted(m.id));
      if (nextIncomplete) primaryActiveModId = nextIncomplete.id;
    }

    pathEl.innerHTML = DATA.modules
      .map((mod) => {
        const unlocked = isModuleUnlocked(mod.id);
        const modDone = isModuleCompleted(mod.id);
        let modCompletedNodes = 0;
        for (let i = 1; i <= NODES_PER_MODULE; i++) {
          if (appState.completedNodes[`${mod.id}-n${String(i).padStart(2, "0")}`]) modCompletedNodes += 1;
        }
        const accent = MODULE_ACCENTS[mod.id] || MODULE_ACCENTS["module-01"];
        const activeNodeIdx = unlocked ? getActiveNodeIndex(mod.id) : 0;
        const isPrimaryModule = mod.id === primaryActiveModId;

        let nodesHtml = "";
        for (let i = 1; i <= NODES_PER_MODULE; i++) {
          const nodeKey = `${mod.id}-n${String(i).padStart(2, "0")}`;
          const isDone = !!appState.completedNodes[nodeKey];
          const isNodeUnlocked = unlocked && (isDone || i <= activeNodeIdx);
          const isCurrent = unlocked && !isDone && i === activeNodeIdx;
          const isTargetScroll = isPrimaryModule && isCurrent;
          const offsetPx = offsets[(i - 1) % offsets.length];
          const qStart = (i - 1) * 10 + 1;
          const qEnd = i * 10;

          const nodeQs = getNodeQuestions(mod.id, i);
          const nodeMastered = nodeQs.filter((q) => appState.mastered[q.id]).length;
          const pct100 = isDone ? 100 : Math.max(isCurrent ? 12 : 0, Math.round((nodeMastered / Math.max(1, nodeQs.length)) * 100));

          let circleCls =
            "relative z-10 flex h-[58px] w-[68px] items-center justify-center rounded-[50%] font-extrabold transition-transform duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ";
          let iconHtml = `<i data-lucide="lock" class="h-6 w-6"></i>`;
          let labelBadge = "";
          let pingRing = "";
          let progressRingSvg = "";
          let wrapperSize = "h-[68px] w-[76px]";

          if (isDone) {
            circleCls +=
              "bg-emerald-500 text-white shadow-[0_6px_0_#047857] hover:bg-emerald-400 active:translate-y-[4px] active:shadow-[0_2px_0_#047857]";
            iconHtml = `<i data-lucide="check" class="h-7 w-7 stroke-[3]"></i>`;
          } else if (isCurrent) {
            wrapperSize = "h-[94px] w-[108px]";
            circleCls += `${accent.nodeActive} -translate-y-[2px] active:translate-y-[2px]`;
            iconHtml = `<svg viewBox="0 0 24 24" class="h-7 w-7 fill-white drop-shadow-sm" aria-hidden="true"><path d="M12 2.5l2.9 5.88 6.49.94-4.7 4.58 1.11 6.46L12 17.3l-5.8 3.06 1.11-6.46-4.7-4.58 6.49-.94L12 2.5z"/></svg>`;
            pingRing = `<span class="pointer-events-none absolute h-[62px] w-[72px] rounded-[50%] ${accent.ping} animate-ping motion-reduce:animate-none"></span>`;
            progressRingSvg = `
              <svg class="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 108 94" aria-hidden="true">
                <path d="M 54,7 A 47,40 0 1,1 53.99,7 Z" fill="none" stroke="currentColor" stroke-width="6.5" class="text-slate-200 dark:text-slate-800" />
                <path d="M 54,7 A 47,40 0 1,1 53.99,7 Z" fill="none" stroke="${accent.stroke}" stroke-width="6.5" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${100 - pct100}" />
              </svg>
            `;
            labelBadge = `
              <div class="relative z-20 -mb-1.5 flex flex-col items-center animate-bounce motion-reduce:animate-none" style="animation-duration: 2s;">
                <span class="rounded-xl px-3.5 py-1.5 text-[11px] font-extrabold tracking-wider shadow-md ${accent.bubble}">BẮT ĐẦU</span>
                <span class="h-2.5 w-2.5 -mt-1.5 rotate-45 ${accent.bubbleArrow}"></span>
              </div>
            `;
          } else {
            circleCls +=
              "cursor-not-allowed bg-slate-200 text-slate-400 shadow-[0_6px_0_#cbd5e1] dark:bg-slate-800 dark:text-slate-600 dark:shadow-[0_6px_0_#1e293b]";
          }

          nodesHtml += `
            <div class="flex flex-col items-center" style="transform: translateX(${offsetPx}px)" ${isTargetScroll ? 'data-active-node="true"' : ""}>
              ${labelBadge}
              <div class="relative flex ${wrapperSize} items-center justify-center">
                ${progressRingSvg}
                ${pingRing}
                <button type="button" class="${circleCls}" data-mod-id="${mod.id}" data-node-idx="${i}" ${!isNodeUnlocked ? "disabled" : ""} aria-label="${mod.code} Cụm ${i}: Câu ${qStart} đến ${qEnd}">
                  ${iconHtml}
                </button>
              </div>
              <span class="mt-0.5 text-[11px] font-bold ${isNodeUnlocked ? "text-slate-700 dark:text-slate-200" : "text-slate-400 dark:text-slate-600"}">
                Cụm ${i} · ${qStart}–${qEnd}
              </span>
            </div>
          `;
        }

        const masterDone = !!appState.completedNodes[`${mod.id}-master`];
        const isMasterTarget = isPrimaryModule && activeNodeIdx > NODES_PER_MODULE && !masterDone;
        const masterNodeHtml = `
          <div class="flex flex-col items-center pt-2" ${isMasterTarget ? 'data-active-node="true"' : ""}>
            <button type="button" data-master-mod="${mod.id}" ${!unlocked ? "disabled" : ""} class="flex items-center gap-3 rounded-2xl px-5 py-3.5 font-bold transition-transform duration-100 ${
              !unlocked
                ? "cursor-not-allowed bg-slate-200 text-slate-400 shadow-[0_5px_0_#cbd5e1] dark:bg-slate-800 dark:text-slate-600 dark:shadow-[0_5px_0_#1e293b]"
                : masterDone
                ? "bg-emerald-500 text-white shadow-[0_5px_0_#047857] hover:bg-emerald-400 active:translate-y-[3px] active:shadow-[0_2px_0_#047857]"
                : "bg-amber-400 text-amber-950 shadow-[0_5px_0_#d97706] hover:bg-amber-300 active:translate-y-[3px] active:shadow-[0_2px_0_#d97706]"
            }">
              <i data-lucide="${unlocked ? "trophy" : "lock"}" class="h-6 w-6 shrink-0"></i>
              <div class="text-left">
                <div class="text-sm font-extrabold">Thi tổng ${mod.code} (30 câu)</div>
                <div class="text-xs font-semibold opacity-85">${masterDone ? "Đã vượt qua Module" : "Đạt ≥ 80% để nhảy cóc sang Module sau"}</div>
              </div>
            </button>
          </div>
        `;

        const bannerCls = unlocked
          ? accent.banner
          : "bg-slate-200 text-slate-500 shadow-[0_4px_0_#cbd5e1] dark:bg-slate-800 dark:text-slate-400 dark:shadow-[0_4px_0_#1e293b]";

        return `
          <section class="relative w-full">
            <!-- Sticky Unit Banner inside seamless flow -->
            <div class="sticky top-[62px] sm:top-[70px] z-20 mb-8 rounded-2xl px-5 py-3.5 ${bannerCls}">
              <div class="flex items-center justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider opacity-90">
                    <span>${mod.code}</span>
                    <span>·</span>
                    <span class="tabular-nums">${modCompletedNodes}/${NODES_PER_MODULE} Node</span>
                  </div>
                  <h2 class="mt-0.5 truncate text-base font-extrabold sm:text-lg">${mod.title}</h2>
                </div>
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/15">
                  <i data-lucide="${modDone ? "check-circle-2" : unlocked ? mod.icon || "book" : "lock"}" class="h-5 w-5"></i>
                </span>
              </div>
            </div>

            <!-- Seamless Zigzag 3D Nodes -->
            <div class="flex flex-col items-center space-y-3.5 pb-6">
              ${nodesHtml}
              ${masterNodeHtml}
            </div>
          </section>
        `;
      })
      .join("");

    pathEl.querySelectorAll("[data-node-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mod = DATA.modules.find((m) => m.id === btn.dataset.modId);
        const idx = Number(btn.dataset.nodeIdx);
        if (mod) {
          appState.activeModuleId = mod.id;
          saveState();
          openNodeModal(mod, idx);
        }
      });
    });

    pathEl.querySelectorAll("[data-master-mod]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mod = DATA.modules.find((m) => m.id === btn.dataset.masterMod);
        if (mod) {
          appState.activeModuleId = mod.id;
          saveState();
          openModuleMasterModal(mod);
        }
      });
    });

    refreshIcons();

    const activeTarget = pathEl.querySelector('[data-active-node="true"]');
    const jumpBtn = document.getElementById("btnJumpActiveNode");

    if (activeNodeObserver) {
      activeNodeObserver.disconnect();
      activeNodeObserver = null;
    }

    if (activeTarget && jumpBtn) {
      activeNodeObserver = new IntersectionObserver(
        (entries) => {
          const isVisible = entries[0]?.isIntersecting;
          jumpBtn.classList.toggle("hidden", !!isVisible || currentView !== "dashboard");
        },
        { threshold: 0.1 }
      );
      activeNodeObserver.observe(activeTarget);
    }

    if (shouldScrollToActive && activeTarget) {
      setTimeout(() => {
        activeTarget.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 90);
    }
  }

  document.getElementById("btnJumpActiveNode").addEventListener("click", () => {
    const target = document.querySelector('#learningPathContainer [data-active-node="true"]');
    if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  // Node Action Modal
  function openNodeModal(mod, nodeIdx) {
    const qStart = (nodeIdx - 1) * 10 + 1;
    const qEnd = nodeIdx * 10;
    const nodeKey = `${mod.id}-n${String(nodeIdx).padStart(2, "0")}`;
    const isDone = !!appState.completedNodes[nodeKey];

    document.getElementById("nodeModalBadge").textContent = `${mod.code} · Cụm ${nodeIdx}/${NODES_PER_MODULE}`;
    document.getElementById("nodeModalTitle").textContent = `Câu ${qStart} – ${qEnd}`;
    document.getElementById("nodeModalDesc").textContent = isDone
      ? "Bạn đã hoàn thành cụm câu hỏi này. Bạn có thể ôn lại hoặc làm lại bài kiểm tra 10 câu."
      : "Chọn 'Học 10 câu' để xem đáp án từng câu, hoặc 'Thi qua Node' (cần đúng ≥ 8/10 câu) để mở khóa cụm tiếp theo.";

    document.getElementById("nodeModalActions").innerHTML = `
      <button type="button" id="btnNodeLearn" class="duo-btn duo-slate inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700">
        <i data-lucide="book-open" class="h-4 w-4 text-blue-600"></i>
        <span>Học 10 câu (Xem đáp án ngay)</span>
      </button>
      <button type="button" id="btnNodeTest" class="duo-btn duo-blue inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-500">
        <i data-lucide="zap" class="h-4 w-4"></i>
        <span>Thi qua Node (10 câu · Cần ≥ 80%)</span>
      </button>
    `;

    document.getElementById("btnNodeLearn").addEventListener("click", () => {
      closeNodeModal();
      startNodePractice(mod.id, nodeIdx, false);
    });
    document.getElementById("btnNodeTest").addEventListener("click", () => {
      closeNodeModal();
      startNodeTest(mod.id, nodeIdx);
    });

    const m = document.getElementById("nodeModal");
    m.classList.remove("hidden");
    m.classList.add("flex");
    refreshIcons();
  }

  function openModuleMasterModal(mod) {
    document.getElementById("nodeModalBadge").textContent = `${mod.code} · Thi tổng kết`;
    document.getElementById("nodeModalTitle").textContent = `Thi thử tổng ${mod.code} (30 câu)`;
    document.getElementById("nodeModalDesc").textContent =
      "Bài thi gồm 30 câu ngẫu nhiên trong 150 câu của Module này (20 phút). Đạt từ 8.0/10 (≥ 24/30 câu) sẽ mở khóa toàn bộ Module và sang Module kế tiếp.";

    document.getElementById("nodeModalActions").innerHTML = `
      <button type="button" id="btnStartModuleMaster" class="duo-btn duo-amber inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-amber-400">
        <i data-lucide="trophy" class="h-4 w-4"></i>
        <span>Bắt đầu thi tổng ${mod.code}</span>
      </button>
    `;
    document.getElementById("btnStartModuleMaster").addEventListener("click", () => {
      closeNodeModal();
      startModuleMasterExam(mod.id);
    });

    const m = document.getElementById("nodeModal");
    m.classList.remove("hidden");
    m.classList.add("flex");
    refreshIcons();
  }

  function closeNodeModal() {
    const m = document.getElementById("nodeModal");
    m.classList.add("hidden");
    m.classList.remove("flex");
  }
  document.getElementById("btnCloseNodeModal").addEventListener("click", closeNodeModal);

  function startNodePractice(modId, nodeIdx, skipSwitch = false) {
    const qs = getNodeQuestions(modId, nodeIdx);
    const mod = DATA.modules.find((m) => m.id === modId);
    startQuizSession({
      mode: "practice",
      kind: "nodePractice",
      nodeModId: modId,
      nodeIdx,
      title: `${mod?.code || ""} · Cụm ${nodeIdx}`,
      questions: qs,
      skipSwitch,
    });
  }

  function startNodeTest(modId, nodeIdx) {
    const qs = getNodeQuestions(modId, nodeIdx);
    const mod = DATA.modules.find((m) => m.id === modId);
    startQuizSession({
      mode: "exam",
      kind: "nodeTest",
      nodeModId: modId,
      nodeIdx,
      scope: `${modId}-n${nodeIdx}`,
      title: `Thi Cụm ${nodeIdx} (${mod?.code || ""})`,
      questions: qs,
      shuffleQ: true,
      shuffleOpt: true,
      minutes: 10,
    });
  }

  function startModuleMasterExam(modId) {
    const mod = DATA.modules.find((m) => m.id === modId);
    const pool = DATA.questions.filter((q) => q.moduleId === modId);
    const picked = shuffleArray(pool).slice(0, 30);
    startQuizSession({
      mode: "exam",
      kind: "moduleMaster",
      nodeModId: modId,
      scope: modId,
      title: `Thi tổng ${mod?.code || ""}`,
      questions: picked,
      shuffleQ: true,
      shuffleOpt: true,
      minutes: 20,
    });
  }

  document.getElementById("btnLbStartExam").addEventListener("click", openExamModal);

  // =========================================================
  // SETTINGS MODAL
  // =========================================================
  function openSettingsModal() {
    document.getElementById("settingsPlayerName").value = appState.playerName || "";
    const m = document.getElementById("settingsModal");
    m.classList.remove("hidden");
    m.classList.add("flex");
  }
  function closeSettingsModal() {
    const m = document.getElementById("settingsModal");
    m.classList.add("hidden");
    m.classList.remove("flex");
  }
  document.getElementById("btnCloseSettingsModal").addEventListener("click", closeSettingsModal);
  document.getElementById("settingsPlayerName").addEventListener("input", (e) => {
    const val = e.target.value.trim();
    if (val) {
      appState.playerName = val;
      saveState();
      updateHeaderPlayer();
      scheduleLearnerSync();
    }
  });

  document.getElementById("btnResetProgress").addEventListener("click", () => {
    if (!confirm("Bạn có chắc muốn xóa toàn bộ tiến độ học tập và ghi chú?")) return;
    appState = {
      playerId: appState.playerId,
      playerName: appState.playerName,
      mastered: {},
      wrong: {},
      bookmarks: {},
      notes: {},
      streak: 0,
      bestStreak: 0,
      totalStudySec: 0,
      theme: appState.theme,
      activeModuleId: "module-01",
      unlockedModules: ["module-01"],
      completedNodes: {},
      localLeaderboard: [],
    };
    saveState();
    closeSettingsModal();
    renderDashboard(true);
  });

  document.getElementById("btnExportData").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(appState, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `udth-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById("inputImportData").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        appState = { ...appState, ...imported };
        saveState();
        applyTheme();
        updateHeaderPlayer();
        closeSettingsModal();
        renderDashboard(true);
        alert("Khôi phục tiến độ thành công!");
      } catch {
        alert("File JSON không hợp lệ.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  // Backdrop click & Escape to close modals (except required welcomeModal)
  ["nodeModal", "examModal", "settingsModal"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", (e) => {
      if (e.target.id === id) {
        e.target.classList.add("hidden");
        e.target.classList.remove("flex");
      }
    });
  });

  // =========================================================
  // QUIZ & EXAM ENGINE
  // =========================================================
  let session = {
    mode: "practice",
    kind: "practice", // "nodePractice" | "nodeTest" | "moduleMaster" | "mockExam" | "practice"
    nodeModId: null,
    nodeIdx: null,
    title: "Luyện tập",
    scope: "all",
    baseQuestions: [],
    questions: [],
    index: 0,
    selections: {},
    checked: {},
    flagged: {},
    optionOrder: {},
    shuffleQ: false,
    shuffleOpt: false,
    examSubmitted: false,
    timerId: null,
    totalSeconds: 1800,
    secondsLeft: 0,
    revealHint: false,
  };

  let lessonAutoAdvanceTimer = null;

  function stopTimer() {
    if (session.timerId) {
      clearInterval(session.timerId);
      session.timerId = null;
    }
    if (lessonAutoAdvanceTimer) {
      clearTimeout(lessonAutoAdvanceTimer);
      lessonAutoAdvanceTimer = null;
    }
  }

  function buildOptionOrder(q, shouldShuffle) {
    const opts = shouldShuffle ? shuffleArray(q.options) : q.options.slice();
    return opts.map((opt, idx) => ({
      displayLabel: LABELS[idx],
      origLabel: opt.label,
      text: opt.text,
    }));
  }

  function startQuizSession({
    mode,
    kind = "practice",
    nodeModId = null,
    nodeIdx = null,
    title,
    scope = "all",
    questions,
    startIndex = 0,
    shuffleQ = false,
    shuffleOpt = false,
    minutes = 30,
    skipSwitch = false,
  }) {
    if (session.mode === "exam" && !session.examSubmitted && session.questions.length > 0) {
      if (!confirm("Bạn đang có bài thi chưa nộp. Bạn muốn hủy bài thi này để bắt đầu bài mới?")) {
        return;
      }
    }

    stopTimer();
    if (!questions || !questions.length) {
      alert("Không có câu hỏi nào trong danh sách này.");
      return;
    }

    session = {
      mode,
      kind,
      nodeModId,
      nodeIdx,
      title,
      scope,
      baseQuestions: questions.slice(),
      questions: shuffleQ ? shuffleArray(questions) : questions.slice(),
      index: startIndex,
      selections: {},
      checked: {},
      flagged: {},
      optionOrder: {},
      shuffleQ,
      shuffleOpt,
      examSubmitted: false,
      timerId: null,
      totalSeconds: minutes * 60,
      secondsLeft: minutes * 60,
      revealHint: false,
    };

    session.questions.forEach((q) => {
      session.optionOrder[q.id] = buildOptionOrder(q, shuffleOpt);
    });

    document.getElementById("chkShuffleQ").checked = shuffleQ;
    document.getElementById("chkShuffleOpt").checked = shuffleOpt;
    document.getElementById("examResultBox").classList.add("hidden");
    document.getElementById("lessonResultBox").classList.add("hidden");
    document.getElementById("nodePracticeDoneBox").classList.add("hidden");

    const isLessonMode = kind === "nodePractice" || kind === "nodeTest" || kind === "moduleMaster";
    const isLessonTest = kind === "nodeTest" || kind === "moduleMaster";
    const lessonTopBar = document.getElementById("lessonTopBar");
    const quizMobileBar = document.getElementById("quizMobileBar");
    const quizPaletteAside = document.getElementById("quizPaletteAside");
    const quizGrid = document.getElementById("quizGridContainer");
    const quizCardHeader = document.getElementById("quizCardHeader");
    const questionNoteContainer = document.getElementById("questionNoteContainer");
    const quizShortcutHint = document.getElementById("quizShortcutHint");
    const quizStickyMobileBar = document.getElementById("quizStickyMobileBar");
    const quizSecondaryActions = document.getElementById("quizSecondaryActions");
    const quizCardActions = document.getElementById("quizCardActions");
    const lessonActionRow = document.getElementById("lessonActionRow");

    if (isLessonMode) {
      lessonTopBar.classList.remove("hidden");
      quizMobileBar.classList.add("hidden");
      quizCardHeader.classList.add("hidden");
      questionNoteContainer.classList.add("hidden");
      quizShortcutHint.classList.add("hidden");
      quizStickyMobileBar.classList.add("hidden");
      quizPaletteAside.className = "hidden";
      quizGrid.className = "mx-auto max-w-2xl";

      if (isLessonTest) {
        quizSecondaryActions.classList.add("hidden");
      } else {
        // nodePractice: keep Prev / Check / Next visible on both mobile and desktop
        quizSecondaryActions.className =
          "mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800";
        quizCardActions.className = "flex flex-1 items-center justify-end gap-2";
      }
    } else {
      lessonTopBar.classList.add("hidden");
      lessonActionRow.classList.add("hidden");
      quizMobileBar.classList.remove("hidden");
      quizCardHeader.classList.remove("hidden");
      questionNoteContainer.classList.remove("hidden");
      quizShortcutHint.classList.remove("hidden");
      quizStickyMobileBar.className =
        "fixed bottom-0 inset-x-0 z-40 flex items-center gap-2 border-t border-slate-200 bg-white/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-900/95";
      quizSecondaryActions.className =
        "mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800";
      quizCardActions.className = "hidden lg:flex items-center gap-2";
      quizPaletteAside.className =
        "hidden rounded-2xl border border-slate-200 bg-white p-4 lg:order-2 lg:block lg:sticky lg:top-20 lg:p-5 dark:border-slate-800 dark:bg-slate-900";
      quizGrid.className = "grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_300px] lg:gap-6";
    }

    const timerEl = document.getElementById("examTimer");
    const finishBtns = [document.getElementById("btnFinishExam"), document.getElementById("btnFinishExamMobile")];
    const hintBtn = document.getElementById("btnToggleHint");

    if (mode === "exam") {
      timerEl.classList.remove("hidden", "bg-rose-100", "text-rose-700");
      timerEl.classList.add("bg-blue-100", "text-blue-700");
      timerEl.textContent = formatTime(session.secondsLeft);
      finishBtns.forEach((b) => b.classList.remove("hidden"));
      hintBtn.classList.add("hidden");
      session.timerId = setInterval(() => {
        session.secondsLeft -= 1;
        timerEl.textContent = formatTime(Math.max(0, session.secondsLeft));
        if (session.secondsLeft <= 120) {
          timerEl.classList.remove("bg-blue-100", "text-blue-700");
          timerEl.classList.add("bg-rose-100", "text-rose-700");
        }
        if (session.secondsLeft <= 0) {
          submitExam(true);
        }
      }, 1000);
    } else {
      timerEl.classList.add("hidden");
      finishBtns.forEach((b) => b.classList.add("hidden"));
      hintBtn.classList.remove("hidden");
    }

    if (!skipSwitch) switchView("quiz");
    document.getElementById("quizModulePicker").classList.add("hidden");
    document.getElementById("quizWorkspace").classList.remove("hidden");
    document.getElementById("mobileBottomNav")?.classList.add("hidden");
    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const q = session.questions[session.index];
    if (!q) return;

    const isLessonMode = session.kind === "nodePractice" || session.kind === "nodeTest" || session.kind === "moduleMaster";
    const isExamActive = session.mode === "exam" && !session.examSubmitted;
    const isChecked = !!session.checked[q.id] || session.examSubmitted;
    const selected = session.selections[q.id] || [];
    const opts = session.optionOrder[q.id] || buildOptionOrder(q, false);

    const lessonMultiBadge = document.getElementById("lessonMultiBadge");
    if (isLessonMode) {
      const pct = Math.round(((session.index + 1) / session.questions.length) * 100);
      document.getElementById("lessonProgressBar").style.width = `${pct}%`;
      document.getElementById("lessonProgressText").textContent = `${session.index + 1}/${session.questions.length}`;
    }

    if (q.isMultipleChoice && !isChecked) {
      const count = selected.length;
      const need = q.answers.length;
      const isEnough = count === need;
      if (session.mode === "exam") {
        lessonMultiBadge.innerHTML = `<span class="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200"><i data-lucide="check-square" class="h-3.5 w-3.5"></i>Chọn nhiều đáp án · Đã chọn ${count} ý</span>`;
      } else {
        lessonMultiBadge.innerHTML = isEnough
          ? `<span class="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200"><i data-lucide="check-square" class="h-3.5 w-3.5"></i>Đã chọn đủ ${count}/${need} ý — Bấm Kiểm tra</span>`
          : `<span class="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200"><i data-lucide="check-square" class="h-3.5 w-3.5"></i>Chọn nhiều đáp án · Đã chọn ${count}/${need} ý</span>`;
      }
      lessonMultiBadge.classList.remove("hidden");
    } else {
      lessonMultiBadge.classList.add("hidden");
    }

    const typeBadge = q.isMultipleChoice
      ? `<span class="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"><i data-lucide="list-checks" class="h-3.5 w-3.5"></i>Chọn nhiều (${q.answers.length} ý)</span>`
      : `<span class="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"><i data-lucide="circle-dot" class="h-3.5 w-3.5"></i>Chọn 1 đáp án</span>`;

    document.getElementById("quizBadges").innerHTML = `
      <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">${session.title}</span>
      <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">${q.moduleCode} · Câu ${q.number}</span>
      <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">${session.index + 1}/${session.questions.length}</span>
      ${typeBadge}
    `;

    const bmBtn = document.getElementById("btnBookmark");
    const isBm = !!appState.bookmarks[q.id];
    bmBtn.className = isBm
      ? "inline-flex h-8 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-xs font-semibold text-amber-700 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
      : "inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800";
    bmBtn.innerHTML = `<i data-lucide="bookmark" class="h-3.5 w-3.5"></i><span class="hidden sm:inline">${isBm ? "Đã đánh dấu" : "Đánh dấu"}</span>`;

    const flagBtn = document.getElementById("btnFlag");
    const isFl = !!session.flagged[q.id];
    flagBtn.className = isFl
      ? "inline-flex h-8 items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
      : "inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800";
    flagBtn.innerHTML = `<i data-lucide="flag" class="h-3.5 w-3.5"></i><span class="hidden sm:inline">${isFl ? "Đã gắn cờ" : "Gắn cờ"}</span>`;

    document.getElementById("questionText").textContent = q.question;

    const listEl = document.getElementById("optionsList");
    listEl.innerHTML = opts
      .map((opt) => {
        const isSelected = selected.includes(opt.origLabel);
        const isCorrectOpt = q.answers.includes(opt.origLabel);

        let rowCls =
          "option-item duo-btn duo-slate flex min-h-[48px] w-full items-start gap-3 rounded-2xl border-2 p-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ";
        let keyCls = q.isMultipleChoice
          ? "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-extrabold "
          : "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold ";
        let statusIcon = "";

        if (isChecked || session.revealHint) {
          if (isSelected && isCorrectOpt) {
            rowCls += "border-emerald-500 bg-emerald-50/70 dark:border-emerald-600 dark:bg-emerald-950/30";
            keyCls += "border-emerald-600 bg-emerald-600 text-white";
            statusIcon = `<i data-lucide="check-circle-2" class="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"></i>`;
          } else if (isSelected && !isCorrectOpt) {
            rowCls += "border-rose-500 bg-rose-50/70 dark:border-rose-600 dark:bg-rose-950/30";
            keyCls += "border-rose-600 bg-rose-600 text-white";
            statusIcon = `<i data-lucide="x-circle" class="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400"></i>`;
          } else if (!isSelected && isCorrectOpt) {
            rowCls += "border-emerald-400 border-dashed bg-emerald-50/40 dark:border-emerald-700 dark:bg-emerald-950/20";
            keyCls += "border-emerald-600 bg-emerald-600 text-white";
            statusIcon = `<i data-lucide="check" class="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"></i>`;
          } else {
            rowCls += "border-slate-200 bg-slate-50/50 opacity-75 dark:border-slate-800 dark:bg-slate-800/40";
            keyCls += "border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800";
          }
        } else if (isSelected) {
          rowCls += "border-blue-500 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30";
          keyCls += "border-blue-600 bg-blue-600 text-white";
          if (q.isMultipleChoice) {
            statusIcon = `<span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 border-blue-600 bg-blue-600 text-white"><i data-lucide="check" class="h-3.5 w-3.5 stroke-[3]"></i></span>`;
          }
        } else {
          rowCls += "border-slate-200 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-blue-500/60";
          keyCls += "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300";
          if (q.isMultipleChoice) {
            statusIcon = `<span class="mt-0.5 h-5 w-5 shrink-0 rounded border-2 border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900"></span>`;
          }
        }

        return `
          <button type="button" class="${rowCls}" data-orig="${opt.origLabel}" ${isChecked || session.revealHint ? "disabled" : ""}>
            <span class="${keyCls}">${opt.displayLabel}</span>
            <span class="flex-1 whitespace-pre-line pt-0.5 text-sm leading-relaxed">${escapeHtml(opt.text)}</span>
            ${statusIcon}
          </button>
        `;
      })
      .join("");

    if (!isChecked && !session.revealHint) {
      listEl.querySelectorAll(".option-item").forEach((btn) => {
        btn.addEventListener("click", () => handleSelectOption(btn.dataset.orig));
      });
    }

    const fb = document.getElementById("feedbackBox");
    if (isChecked) {
      const ok = isAnswerCorrect(selected, q.answers);
      const displayCorrect = opts
        .filter((o) => q.answers.includes(o.origLabel))
        .map((o) => o.displayLabel)
        .join(", ");
      fb.className = ok
        ? "mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 p-3.5 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
        : "mt-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3.5 text-sm font-semibold text-rose-800 dark:bg-rose-950/40 dark:text-rose-300";
      fb.innerHTML = `<i data-lucide="${ok ? "check-circle-2" : "x-circle"}" class="h-4 w-4 shrink-0"></i><span>${
        ok ? `Chính xác! Đáp án đúng: ${displayCorrect}` : `Chưa đúng. Đáp án đúng là: ${displayCorrect}`
      }</span>`;
    } else if (session.revealHint) {
      const displayCorrect = opts
        .filter((o) => q.answers.includes(o.origLabel))
        .map((o) => o.displayLabel)
        .join(", ");
      fb.className =
        "mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 p-3.5 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300";
      fb.innerHTML = `<i data-lucide="eye" class="h-4 w-4 shrink-0"></i><span>Đáp án đúng: ${displayCorrect}</span>`;
    } else {
      fb.className = "mt-4 hidden";
      fb.innerHTML = "";
    }

    // Practice Node Completion Callout on last question
    const doneBox = document.getElementById("nodePracticeDoneBox");
    const isLast = session.index === session.questions.length - 1;
    if (session.mode === "practice" && isLast && isChecked) {
      if (session.kind === "nodePractice" && session.nodeModId && session.nodeIdx) {
        doneBox.innerHTML = `
          <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <div class="text-sm font-bold text-blue-900 dark:text-blue-200">Bạn đã học hết 10 câu của Cụm ${session.nodeIdx}!</div>
              <div class="text-xs text-blue-700 dark:text-blue-300">Làm bài Thi qua Node (≥ 8/10 câu) để mở khóa cụm tiếp theo.</div>
            </div>
            <button type="button" id="btnTriggerNodeTestNow" class="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700">
              <i data-lucide="zap" class="h-4 w-4"></i>
              <span>Thi qua Node ngay</span>
            </button>
          </div>
        `;
        doneBox.classList.remove("hidden");
        document.getElementById("btnTriggerNodeTestNow").addEventListener("click", () => {
          startNodeTest(session.nodeModId, session.nodeIdx);
        });
      } else {
        doneBox.innerHTML = `
          <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div class="text-sm font-bold text-blue-900 dark:text-blue-200">Bạn đã hoàn thành danh sách luyện tập này!</div>
            <button type="button" id="btnBackToPathFromDone" class="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700">
              <i data-lucide="map" class="h-4 w-4"></i>
              <span>Về lộ trình</span>
            </button>
          </div>
        `;
        doneBox.classList.remove("hidden");
        document.getElementById("btnBackToPathFromDone").addEventListener("click", () => switchView("dashboard"));
      }
    } else {
      doneBox.classList.add("hidden");
    }

    // Duolingo Lesson single action button (ONLY for multi-choice in Node Test / Module Master)
    const lessonActionRow = document.getElementById("lessonActionRow");
    const btnLessonAction = document.getElementById("btnLessonAction");
    const isLessonTest = session.kind === "nodeTest" || session.kind === "moduleMaster";
    if (isLessonTest && !session.examSubmitted && q.isMultipleChoice) {
      lessonActionRow.classList.remove("hidden");
      if (isChecked) {
        btnLessonAction.innerHTML = `<span>Đang chuyển câu...</span><i data-lucide="clock" class="h-4 w-4"></i>`;
        btnLessonAction.disabled = true;
      } else {
        btnLessonAction.innerHTML = isLast
          ? `<span>Kiểm tra &amp; Hoàn thành</span><i data-lucide="check" class="h-4 w-4"></i>`
          : `<span>Kiểm tra đáp án</span><i data-lucide="check" class="h-4 w-4"></i>`;
        btnLessonAction.disabled = selected.length === 0;
      }
    } else {
      lessonActionRow.classList.add("hidden");
    }

    const showSubmit = !isExamActive && !isChecked && q.isMultipleChoice;
    const btnSub = document.getElementById("btnSubmitAnswer");
    const btnSubMob = document.getElementById("btnSubmitAnswerMobile");
    btnSub.classList.toggle("hidden", !showSubmit);
    btnSubMob.classList.toggle("hidden", !showSubmit);
    btnSub.disabled = selected.length === 0;
    btnSubMob.disabled = selected.length === 0;

    const isFirst = session.index === 0;
    document.getElementById("btnPrev").disabled = isFirst;
    document.getElementById("btnPrevMobile").disabled = isFirst;
    document.getElementById("btnNext").disabled = isLast;
    document.getElementById("btnNextMobile").disabled = isLast;

    document.getElementById("btnToggleHint").innerHTML = `<i data-lucide="${
      session.revealHint ? "eye-off" : "eye"
    }" class="h-4 w-4"></i><span>${session.revealHint ? "Ẩn đáp án" : "Xem đáp án"}</span>`;

    document.getElementById("questionNote").value = appState.notes[q.id] || "";
    renderPalette();
    refreshIcons();
  }

  function gradeLessonTestAndAdvance(q) {
    const sel = session.selections[q.id] || [];
    if (!sel.length || session.checked[q.id]) return;
    session.checked[q.id] = true;
    const ok = isAnswerCorrect(sel, q.answers);
    playFeedbackAudio(ok);
    renderQuizQuestion();

    if (lessonAutoAdvanceTimer) clearTimeout(lessonAutoAdvanceTimer);
    lessonAutoAdvanceTimer = setTimeout(() => {
      if (session.index === session.questions.length - 1) {
        submitExam(true);
      } else {
        goNext();
      }
    }, 2000);
  }

  function handleSelectOption(origLabel) {
    const q = session.questions[session.index];
    if (!q || session.checked[q.id] || session.examSubmitted) return;

    let sel = session.selections[q.id] ? session.selections[q.id].slice() : [];
    if (q.isMultipleChoice) {
      if (sel.includes(origLabel)) sel = sel.filter((x) => x !== origLabel);
      else sel.push(origLabel);
      session.selections[q.id] = sel;
      renderQuizQuestion();
    } else {
      session.selections[q.id] = [origLabel];
      if (session.mode === "practice") {
        gradePracticeQuestion(q);
      } else if (session.kind === "nodeTest" || session.kind === "moduleMaster") {
        gradeLessonTestAndAdvance(q);
      } else {
        renderQuizQuestion();
      }
    }
  }

  function gradePracticeQuestion(q) {
    const sel = session.selections[q.id] || [];
    if (!sel.length) return;
    session.checked[q.id] = true;
    const ok = isAnswerCorrect(sel, q.answers);
    playFeedbackAudio(ok);
    if (ok) {
      appState.mastered[q.id] = true;
      delete appState.wrong[q.id];
      appState.streak += 1;
      if (appState.streak > appState.bestStreak) appState.bestStreak = appState.streak;
      scheduleLearnerSync();
    } else {
      appState.wrong[q.id] = (appState.wrong[q.id] || 0) + 1;
      delete appState.mastered[q.id];
      appState.streak = 0;
    }
    saveState();
    renderQuizQuestion();
  }

  function renderPalette() {
    document.getElementById("paletteTitle").textContent = session.title;
    const answeredCount = Object.keys(session.selections).filter((k) => (session.selections[k] || []).length > 0).length;
    const progText = `${answeredCount}/${session.questions.length}`;
    document.getElementById("paletteProgress").textContent = progText;
    const mobileProg = document.getElementById("mobilePaletteProgress");
    if (mobileProg) mobileProg.textContent = progText;

    const pal = document.getElementById("paletteGrid");
    pal.innerHTML = session.questions
      .map((q, idx) => {
        let cls =
          "pal-btn relative h-10 lg:h-8 rounded-lg border text-xs font-bold tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ";
        if (idx === session.index) cls += "ring-2 ring-blue-600 ring-offset-1 dark:ring-offset-slate-900 ";

        const isChecked = !!session.checked[q.id] || session.examSubmitted;
        const sel = session.selections[q.id] || [];
        if (isChecked) {
          cls += isAnswerCorrect(sel, q.answers)
            ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
            : "border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300";
        } else if (sel.length > 0) {
          cls += "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300";
        } else {
          cls += "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";
        }

        const flagDot = session.flagged[q.id]
          ? `<span class="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-amber-500"></span>`
          : "";
        return `<button type="button" class="${cls}" data-idx="${idx}">${idx + 1}${flagDot}</button>`;
      })
      .join("");

    pal.querySelectorAll(".pal-btn").forEach((b) => {
      b.addEventListener("click", () => {
        session.index = Number(b.dataset.idx);
        session.revealHint = false;
        const aside = document.getElementById("quizPaletteAside");
        if (window.innerWidth < 1024 && aside && !aside.classList.contains("hidden")) {
          aside.classList.add("hidden");
          document.getElementById("mobilePaletteChevron")?.classList.remove("rotate-180");
        }
        renderQuizQuestion();
      });
    });
  }

  document.getElementById("btnToggleMobilePalette")?.addEventListener("click", () => {
    const aside = document.getElementById("quizPaletteAside");
    const chev = document.getElementById("mobilePaletteChevron");
    if (!aside) return;
    aside.classList.toggle("hidden");
    chev?.classList.toggle("rotate-180");
  });

  // =========================================================
  // FIRESTORE SYNC & EXAM SUBMISSION
  // =========================================================
  let learnerSyncTimer = null;

  async function syncLearnerProgressNow() {
    if (!isFirebaseReady || !firestoreDb) return;
    const name = (appState.playerName || "").trim();
    if (!name) return;
    const masteredCount = Object.keys(appState.mastered).length;
    const completedNodesCount = getCompletedLearningNodesCount();
    try {
      await firestoreDb
        .collection("learners")
        .doc(appState.playerId)
        .set(
          {
            playerId: appState.playerId,
            playerName: name.slice(0, 40),
            masteredCount,
            completedNodesCount,
            totalStudySec: appState.totalStudySec || 0,
            bestStreak: appState.bestStreak || 0,
            updatedAt: window.firebase.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
    } catch (err) {
      console.warn("Learner sync failed:", err);
    }
  }

  function scheduleLearnerSync() {
    clearTimeout(learnerSyncTimer);
    learnerSyncTimer = setTimeout(syncLearnerProgressNow, 2500);
  }

  async function submitExamScoreToLeaderboard(entry) {
    const localIdx = appState.localLeaderboard.findIndex(
      (x) => x.playerId === entry.playerId && x.scope === entry.scope
    );
    if (localIdx >= 0) {
      const prev = appState.localLeaderboard[localIdx];
      if (entry.score > prev.score || (entry.score === prev.score && entry.durationSec < prev.durationSec)) {
        appState.localLeaderboard[localIdx] = entry;
      }
    } else {
      appState.localLeaderboard.push(entry);
    }
    appState.localLeaderboard.sort((a, b) => b.score - a.score || a.durationSec - b.durationSec);
    appState.localLeaderboard = appState.localLeaderboard.slice(0, 50);
    saveState();

    if (isFirebaseReady && firestoreDb) {
      try {
        const docId = `${entry.playerId}_${entry.scope}`;
        const docRef = firestoreDb.collection("leaderboard").doc(docId);
        const snap = await docRef.get();
        if (snap.exists) {
          const prev = snap.data();
          const isBetter =
            entry.score > prev.score || (entry.score === prev.score && entry.durationSec < prev.durationSec);
          if (!isBetter) {
            await syncLearnerProgressNow();
            return { savedOnline: true, keptPreviousBest: true };
          }
        }
        await docRef.set({
          ...entry,
          createdAt: window.firebase.firestore.FieldValue.serverTimestamp(),
        });
        await syncLearnerProgressNow();
        return { savedOnline: true };
      } catch (err) {
        console.warn("Firestore save failed:", err);
        return { savedOnline: false, error: err.message };
      }
    }
    return { savedOnline: false };
  }

  async function submitExam(auto = false) {
    if (session.examSubmitted) return;
    if (!auto && !confirm("Bạn muốn nộp bài ngay bây giờ?")) return;
    stopTimer();
    session.examSubmitted = true;

    let correctCount = 0;
    session.questions.forEach((q) => {
      const sel = session.selections[q.id] || [];
      if (isAnswerCorrect(sel, q.answers)) {
        correctCount += 1;
        appState.mastered[q.id] = true;
        delete appState.wrong[q.id];
      } else {
        appState.wrong[q.id] = (appState.wrong[q.id] || 0) + 1;
      }
    });

    const total = session.questions.length;
    const ratio = correctCount / total;
    const passed80 = ratio >= PASS_RATIO;
    const scoreNum = Number((ratio * 10).toFixed(2));
    const durationSec = Math.max(1, session.totalSeconds - Math.max(0, session.secondsLeft));

    // Handle Node Test or Module Master Exam Progression
    let progressionMsg = "";
    let nextModIdUnlocked = null;

    if (session.kind === "nodeTest" && session.nodeModId && session.nodeIdx) {
      if (passed80) {
        appState.completedNodes[`${session.nodeModId}-n${String(session.nodeIdx).padStart(2, "0")}`] = true;
        if (session.nodeIdx >= NODES_PER_MODULE) {
          nextModIdUnlocked = unlockNextModule(session.nodeModId);
        }
        progressionMsg = `🎉 Đã mở khóa ${session.nodeIdx >= NODES_PER_MODULE ? "Module tiếp theo" : `Cụm ${session.nodeIdx + 1}`}!`;
      } else {
        progressionMsg = `Cần đạt ≥ 80% (${Math.ceil(total * PASS_RATIO)}/${total} câu) để qua cụm này.`;
      }
    } else if (session.kind === "moduleMaster" && session.nodeModId) {
      if (passed80) {
        appState.completedNodes[`${session.nodeModId}-master`] = true;
        for (let i = 1; i <= NODES_PER_MODULE; i++) {
          appState.completedNodes[`${session.nodeModId}-n${String(i).padStart(2, "0")}`] = true;
        }
        nextModIdUnlocked = unlockNextModule(session.nodeModId);
        if (nextModIdUnlocked) appState.activeModuleId = nextModIdUnlocked;
        progressionMsg = "🏆 Xuất sắc! Đã mở khóa toàn bộ Module và chuyển sang Module mới!";
      } else {
        progressionMsg = `Cần đạt ≥ 80% (24/30 câu) để vượt qua Module.`;
      }
    }

    saveState();

    // Save to Exam BXH only for Mock Exams or Module Master (>= 20 questions)
    let savedMsg = "";
    if (session.kind === "mockExam" || session.kind === "moduleMaster") {
      const entry = {
        playerId: appState.playerId,
        playerName: appState.playerName || "Thí sinh ẩn danh",
        scope: session.scope,
        scopeTitle: session.title,
        score: scoreNum,
        correctCount,
        totalCount: total,
        durationSec,
        createdAtIso: new Date().toISOString(),
      };
      const saveRes = await submitExamScoreToLeaderboard(entry);
      savedMsg = saveRes.savedOnline ? "✓ Đã cập nhật Bảng xếp hạng Online." : "✓ Đã lưu kết quả trên máy.";
    } else {
      await syncLearnerProgressNow();
    }

    const isLessonMode = session.kind === "nodeTest" || session.kind === "moduleMaster";
    const resBox = document.getElementById(isLessonMode ? "lessonResultBox" : "examResultBox");
    const isPassDisplay = session.kind === "nodeTest" || session.kind === "moduleMaster" ? passed80 : ratio >= 0.5;
    resBox.innerHTML = `
      <div class="flex items-center gap-2 font-bold ${isPassDisplay ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}">
        <i data-lucide="${isPassDisplay ? "award" : "alert-triangle"}" class="h-5 w-5"></i>
        <span>${isPassDisplay ? "ĐẠT YÊU CẦU" : "CHƯA ĐẠT"}</span>
      </div>
      <div class="mt-2 text-sm">
        Đúng: <b>${correctCount}/${total}</b> · Điểm: <b class="tabular-nums">${scoreNum.toFixed(2)}/10</b> · <b>${formatTime(durationSec)}</b>
      </div>
      ${progressionMsg ? `<p class="mt-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">${progressionMsg}</p>` : ""}
      ${savedMsg ? `<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">${savedMsg}</p>` : ""}
      <div class="mt-3 flex flex-col gap-2 sm:flex-row">
        <button type="button" id="btnBackPathAfterExam" class="duo-btn duo-blue inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-500">
          <i data-lucide="map" class="h-4 w-4"></i>
          <span>Về lộ trình</span>
        </button>
        ${
          session.kind === "mockExam" || session.kind === "moduleMaster"
            ? `<button type="button" id="btnViewLbAfterExam" class="duo-btn duo-slate inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                <i data-lucide="trophy" class="h-4 w-4 text-amber-500"></i>
                <span>Xem Bảng xếp hạng</span>
              </button>`
            : ""
        }
      </div>
    `;
    resBox.classList.remove("hidden");

    if (!isLessonMode && window.innerWidth < 1024) {
      document.getElementById("quizPaletteAside").classList.remove("hidden");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    document.getElementById("btnBackPathAfterExam").addEventListener("click", () => switchView("dashboard"));
    document.getElementById("btnViewLbAfterExam")?.addEventListener("click", () => switchView("leaderboard"));
    document.getElementById("btnFinishExam").classList.add("hidden");
    document.getElementById("btnFinishExamMobile").classList.add("hidden");
    renderQuizQuestion();
  }

  function goPrev() {
    if (session.index > 0) {
      session.index -= 1;
      session.revealHint = false;
      renderQuizQuestion();
    }
  }
  function goNext() {
    if (session.index < session.questions.length - 1) {
      session.index += 1;
      session.revealHint = false;
      renderQuizQuestion();
    }
  }
  function submitCurrentMulti() {
    const q = session.questions[session.index];
    if (q) gradePracticeQuestion(q);
  }

  document.getElementById("btnSubmitAnswer").addEventListener("click", submitCurrentMulti);
  document.getElementById("btnSubmitAnswerMobile").addEventListener("click", submitCurrentMulti);
  document.getElementById("btnLessonAction").addEventListener("click", () => {
    const q = session.questions[session.index];
    if (!q) return;
    if (session.mode === "exam") {
      gradeLessonTestAndAdvance(q);
    } else {
      if (!session.checked[q.id]) gradePracticeQuestion(q);
      else goNext();
    }
  });
  document.getElementById("btnPrev").addEventListener("click", goPrev);
  document.getElementById("btnPrevMobile").addEventListener("click", goPrev);
  document.getElementById("btnNext").addEventListener("click", goNext);
  document.getElementById("btnNextMobile").addEventListener("click", goNext);
  document.getElementById("btnFinishExam").addEventListener("click", () => submitExam(false));
  document.getElementById("btnFinishExamMobile").addEventListener("click", () => submitExam(false));

  document.getElementById("btnToggleHint").addEventListener("click", () => {
    session.revealHint = !session.revealHint;
    renderQuizQuestion();
  });

  document.getElementById("btnBookmark").addEventListener("click", () => {
    const q = session.questions[session.index];
    if (!q) return;

    // Update Duolingo Lesson Progress Bar if in Lesson Mode
    const isLessonMode = session.kind === "nodePractice" || session.kind === "nodeTest" || session.kind === "moduleMaster";
    const lessonMultiBadge = document.getElementById("lessonMultiBadge");
    if (isLessonMode) {
      const pct = Math.round(((session.index + 1) / session.questions.length) * 100);
      document.getElementById("lessonProgressBar").style.width = `${pct}%`;
      document.getElementById("lessonProgressText").textContent = `${session.index + 1}/${session.questions.length}`;
      if (q.isMultipleChoice) {
        lessonMultiBadge.innerHTML = `<span class="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"><i data-lucide="list-checks" class="h-3.5 w-3.5"></i>Chọn nhiều đáp án (${q.answers.length} ý)</span>`;
        lessonMultiBadge.classList.remove("hidden");
      } else {
        lessonMultiBadge.classList.add("hidden");
      }
    } else {
      lessonMultiBadge.classList.add("hidden");
    }
    if (appState.bookmarks[q.id]) delete appState.bookmarks[q.id];
    else appState.bookmarks[q.id] = true;
    saveState();
    renderQuizQuestion();
  });

  document.getElementById("btnFlag").addEventListener("click", () => {
    const q = session.questions[session.index];
    if (!q) return;

    // Update Duolingo Lesson Progress Bar if in Lesson Mode
    const isLessonMode = session.kind === "nodePractice" || session.kind === "nodeTest" || session.kind === "moduleMaster";
    const lessonMultiBadge = document.getElementById("lessonMultiBadge");
    if (isLessonMode) {
      const pct = Math.round(((session.index + 1) / session.questions.length) * 100);
      document.getElementById("lessonProgressBar").style.width = `${pct}%`;
      document.getElementById("lessonProgressText").textContent = `${session.index + 1}/${session.questions.length}`;
      if (q.isMultipleChoice) {
        lessonMultiBadge.innerHTML = `<span class="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"><i data-lucide="list-checks" class="h-3.5 w-3.5"></i>Chọn nhiều đáp án (${q.answers.length} ý)</span>`;
        lessonMultiBadge.classList.remove("hidden");
      } else {
        lessonMultiBadge.classList.add("hidden");
      }
    } else {
      lessonMultiBadge.classList.add("hidden");
    }
    session.flagged[q.id] = !session.flagged[q.id];
    renderQuizQuestion();
  });

  document.getElementById("questionNote").addEventListener("input", (e) => {
    const q = session.questions[session.index];
    if (!q) return;

    // Update Duolingo Lesson Progress Bar if in Lesson Mode
    const isLessonMode = session.kind === "nodePractice" || session.kind === "nodeTest" || session.kind === "moduleMaster";
    const lessonMultiBadge = document.getElementById("lessonMultiBadge");
    if (isLessonMode) {
      const pct = Math.round(((session.index + 1) / session.questions.length) * 100);
      document.getElementById("lessonProgressBar").style.width = `${pct}%`;
      document.getElementById("lessonProgressText").textContent = `${session.index + 1}/${session.questions.length}`;
      if (q.isMultipleChoice) {
        lessonMultiBadge.innerHTML = `<span class="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"><i data-lucide="list-checks" class="h-3.5 w-3.5"></i>Chọn nhiều đáp án (${q.answers.length} ý)</span>`;
        lessonMultiBadge.classList.remove("hidden");
      } else {
        lessonMultiBadge.classList.add("hidden");
      }
    } else {
      lessonMultiBadge.classList.add("hidden");
    }
    const val = e.target.value.trim();
    if (val) appState.notes[q.id] = e.target.value;
    else delete appState.notes[q.id];
    saveState();
  });

  document.getElementById("chkShuffleQ").addEventListener("change", (e) => {
    session.shuffleQ = e.target.checked;
    session.questions = session.shuffleQ ? shuffleArray(session.baseQuestions) : session.baseQuestions.slice();
    session.index = 0;
    session.revealHint = false;
    renderQuizQuestion();
  });

  document.getElementById("chkShuffleOpt").addEventListener("change", (e) => {
    session.shuffleOpt = e.target.checked;
    session.questions.forEach((q) => {
      session.optionOrder[q.id] = buildOptionOrder(q, session.shuffleOpt);
    });
    renderQuizQuestion();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAvatarDropdown();
      closeNodeModal();
      closeExamModal();
      closeSettingsModal();
      return;
    }

    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT") return;

    if (currentView === "quiz" && session.questions.length) {
      const q = session.questions[session.index];
      const opts = session.optionOrder[q.id] || [];
      const key = e.key.toUpperCase();

      if (["1", "2", "3", "4"].includes(key)) {
        const idx = Number(key) - 1;
        if (opts[idx]) handleSelectOption(opts[idx].origLabel);
      } else if (["A", "C", "D"].includes(key)) {
        const found = opts.find((o) => o.displayLabel === key);
        if (found) handleSelectOption(found.origLabel);
      } else if (key === "B") {
        document.getElementById("btnBookmark").click();
      } else if (key === "F") {
        document.getElementById("btnFlag").click();
      } else if (e.key === "ArrowRight") {
        goNext();
      } else if (e.key === "ArrowLeft") {
        goPrev();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (session.mode === "practice" && q.isMultipleChoice && !session.checked[q.id]) {
          gradePracticeQuestion(q);
        } else {
          goNext();
        }
      }
    } else if (currentView === "flashcard") {
      if (e.code === "Space") {
        e.preventDefault();
        toggleFlashcardAnswer();
      } else if (e.key === "ArrowRight") {
        swipeFlashcardAction("right");
      } else if (e.key === "ArrowLeft") {
        swipeFlashcardAction("left");
      }
    }
  });

  // =========================================================
  // EXAM MODAL
  // =========================================================
  function openExamModal() {
    const modal = document.getElementById("examModal");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }
  function closeExamModal() {
    const modal = document.getElementById("examModal");
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }
  document.getElementById("btnCloseExamModal").addEventListener("click", closeExamModal);
  document.getElementById("btnCancelExam").addEventListener("click", closeExamModal);

  document.getElementById("btnStartExam").addEventListener("click", () => {
    const scope = document.getElementById("examScope").value;
    const count = Number(document.getElementById("examCount").value);
    const minutes = Math.max(5, Number(document.getElementById("examMinutes").value) || 30);
    const shuffleOpt = document.getElementById("examShuffleOpt").checked;

    const pool = scope === "all" ? DATA.questions : DATA.questions.filter((q) => q.moduleId === scope);
    const picked = shuffleArray(pool).slice(0, Math.min(count, pool.length));
    closeExamModal();
    startQuizSession({
      mode: "exam",
      kind: "mockExam",
      scope,
      title: scope === "all" ? "Thi thử Tổng hợp" : `Thi thử ${DATA.modules.find((m) => m.id === scope)?.code}`,
      questions: picked,
      shuffleQ: true,
      shuffleOpt,
      minutes,
    });
  });

  // =========================================================
  // FLASHCARD MODE (TINDER SWIPE + HAPTIC FEEDBACK)
  // =========================================================
  let flashState = {
    cards: DATA.questions.slice(),
    index: 0,
    revealed: false,
  };

  function loadFlashcards() {
    const mod = document.getElementById("flashModuleSelect").value;
    const wrongOnly = document.getElementById("flashWrongOnly").checked;
    let list = mod === "all" ? DATA.questions.slice() : DATA.questions.filter((q) => q.moduleId === mod);
    if (wrongOnly) list = list.filter((q) => appState.wrong[q.id]);
    flashState.cards = list;
    flashState.index = 0;
    flashState.revealed = false;
    renderFlashcard();
  }

  function resetFlashcardTransform() {
    const box = document.getElementById("flashcardBox");
    const stampL = document.getElementById("flashStampLeft");
    const stampR = document.getElementById("flashStampRight");
    box.style.transition = "";
    box.style.transform = "";
    box.style.opacity = "1";
    box.classList.remove("border-emerald-500", "border-rose-500", "bg-emerald-50/40", "bg-rose-50/40");
    if (stampL) stampL.style.opacity = "0";
    if (stampR) stampR.style.opacity = "0";
  }

  function renderFlashcard() {
    resetFlashcardTransform();
    const q = flashState.cards[flashState.index];
    const ansEl = document.getElementById("flashAnswer");
    const flipLabel = document.getElementById("btnFlashFlipLabel");
    const progFill = document.getElementById("flashProgressFill");
    if (!q) {
      document.getElementById("flashMeta").textContent = "Trống";
      document.getElementById("flashIndex").textContent = "0 / 0";
      if (progFill) progFill.style.width = "0%";
      document.getElementById("flashQuestion").textContent = "Không có thẻ nào phù hợp bộ lọc hiện tại.";
      ansEl.classList.add("hidden");
      return;
    }

    const pct = Math.round(((flashState.index + 1) / flashState.cards.length) * 100);
    if (progFill) progFill.style.width = `${pct}%`;
    document.getElementById("flashMeta").textContent = `${q.moduleCode} · Câu ${q.number}`;
    document.getElementById("flashIndex").textContent = `${flashState.index + 1} / ${flashState.cards.length}`;
    document.getElementById("flashQuestion").textContent = q.question;

    const correctOpts = q.options.filter((o) => q.answers.includes(o.label));
    ansEl.innerHTML =
      `<div class="mb-1.5 font-bold">Đáp án đúng (${q.answers.join(", ")}):</div>` +
      correctOpts.map((o) => `<div class="mt-1">• <b>${o.label})</b> ${escapeHtml(o.text)}</div>`).join("");
    ansEl.classList.toggle("hidden", !flashState.revealed);
    flipLabel.textContent = flashState.revealed ? "Ẩn đáp án" : "Lật đáp án";
  }

  let isFlipping = false;

  function toggleFlashcardAnswer() {
    if (!flashState.cards.length || isFlipping) return;
    const box = document.getElementById("flashcardBox");
    isFlipping = true;
    // Lật mở (CCW): 0 -> -90 rồi +90 -> 0; Lật đóng (CW): 0 -> +90 rồi -90 -> 0
    const firstAngle = flashState.revealed ? 90 : -90;
    const secondAngle = -firstAngle;

    box.style.transition = "transform 0.15s ease-in";
    box.style.transform = `rotateY(${firstAngle}deg) scale(0.97)`;
    setTimeout(() => {
      flashState.revealed = !flashState.revealed;
      renderFlashcard();
      box.style.transition = "none";
      box.style.transform = `rotateY(${secondAngle}deg) scale(0.97)`;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          box.style.transition = "transform 0.18s ease-out";
          box.style.transform = "rotateY(0deg) scale(1)";
          setTimeout(() => {
            box.style.transition = "";
            box.style.transform = "";
            isFlipping = false;
          }, 190);
        });
      });
    }, 150);
  }

  function swipeFlashcardAction(direction) {
    if (!flashState.cards.length) return;
    const q = flashState.cards[flashState.index];
    const box = document.getElementById("flashcardBox");
    const isRight = direction === "right";

    if (q) {
      playFeedbackAudio(isRight);
      if (isRight) {
        appState.mastered[q.id] = true;
        delete appState.wrong[q.id];
        scheduleLearnerSync();
        if (navigator.vibrate) navigator.vibrate(25);
      } else {
        appState.wrong[q.id] = (appState.wrong[q.id] || 0) + 1;
        delete appState.mastered[q.id];
        if (navigator.vibrate) navigator.vibrate([25, 35, 25]);
      }
      saveState();
    }

    box.style.transition = "transform 0.24s ease-out, opacity 0.24s ease-out";
    box.style.transform = `translateX(${isRight ? 380 : -380}px) rotate(${isRight ? 16 : -16}deg)`;
    box.style.opacity = "0";

    setTimeout(() => {
      if (flashState.index < flashState.cards.length - 1) flashState.index += 1;
      else flashState.index = 0;
      flashState.revealed = false;
      renderFlashcard();
    }, 220);
  }

  // Tinder Pointer/Touch Swipe Gesture
  (function initFlashSwipe() {
    const box = document.getElementById("flashcardBox");
    const stampL = document.getElementById("flashStampLeft");
    const stampR = document.getElementById("flashStampRight");
    if (!box) return;

    let startX = 0;
    let startY = 0;
    let dx = 0;
    let dragging = false;
    let vibratedThreshold = false;
    const THRESHOLD = 85;

    box.addEventListener("pointerdown", (e) => {
      if (e.target.closest("#btnFlashFlip")) return;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0;
      dragging = true;
      vibratedThreshold = false;
      box.style.transition = "none";
      box.setPointerCapture(e.pointerId);
    });

    box.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dy) > Math.abs(dx) * 1.4 && Math.abs(dx) < 15) return;

      const rot = dx * 0.045;
      box.style.transform = `translateX(${dx}px) rotate(${rot}deg)`;

      const ratio = Math.min(1, Math.abs(dx) / THRESHOLD);
      if (dx > 12) {
        stampR.style.opacity = String(ratio);
        stampL.style.opacity = "0";
        box.classList.add("border-emerald-500", "bg-emerald-50/40");
        box.classList.remove("border-rose-500", "bg-rose-50/40");
      } else if (dx < -12) {
        stampL.style.opacity = String(ratio);
        stampR.style.opacity = "0";
        box.classList.add("border-rose-500", "bg-rose-50/40");
        box.classList.remove("border-emerald-500", "bg-emerald-50/40");
      } else {
        stampL.style.opacity = "0";
        stampR.style.opacity = "0";
        box.classList.remove("border-emerald-500", "border-rose-500", "bg-emerald-50/40", "bg-rose-50/40");
      }

      if (Math.abs(dx) >= THRESHOLD && !vibratedThreshold) {
        vibratedThreshold = true;
        if (navigator.vibrate) navigator.vibrate(dx < 0 ? [20, 30, 20] : 20);
      } else if (Math.abs(dx) < THRESHOLD) {
        vibratedThreshold = false;
      }
    });

    function onEnd() {
      if (!dragging) return;
      dragging = false;
      if (dx >= THRESHOLD) {
        swipeFlashcardAction("right");
      } else if (dx <= -THRESHOLD) {
        swipeFlashcardAction("left");
      } else if (Math.abs(dx) < 8) {
        resetFlashcardTransform();
        toggleFlashcardAnswer();
      } else {
        box.style.transition = "transform 0.22s ease";
        resetFlashcardTransform();
      }
    }

    box.addEventListener("pointerup", onEnd);
    box.addEventListener("pointercancel", onEnd);
  })();

  document.getElementById("btnFlashFlip").addEventListener("click", (e) => {
    e.stopPropagation();
    toggleFlashcardAnswer();
  });
  document.getElementById("flashModuleSelect").addEventListener("change", loadFlashcards);
  document.getElementById("flashWrongOnly").addEventListener("change", loadFlashcards);
  document.getElementById("btnFlashShuffle").addEventListener("click", () => {
    flashState.cards = shuffleArray(flashState.cards);
    flashState.index = 0;
    flashState.revealed = false;
    renderFlashcard();
  });

  // =========================================================
  // QUESTION BANK (SEARCH & BROWSE)
  // =========================================================
  let bankLimit = 40;

  function renderBank(resetLimit = false) {
    if (resetLimit) bankLimit = 40;
    const kw = normalizeVN(document.getElementById("bankSearch").value.trim());
    const mod = document.getElementById("bankModuleSelect").value;
    const filter = document.getElementById("bankFilterSelect").value;
    const showAns = document.getElementById("bankShowAnswers").checked;

    const filtered = DATA.questions.filter((q) => {
      if (mod !== "all" && q.moduleId !== mod) return false;
      if (filter === "multi" && !q.isMultipleChoice) return false;
      if (filter === "wrong" && !appState.wrong[q.id]) return false;
      if (filter === "bookmarked" && !appState.bookmarks[q.id]) return false;
      if (kw) {
        const haystack = normalizeVN(q.question + " " + q.options.map((o) => o.text).join(" "));
        if (!haystack.includes(kw)) return false;
      }
      return true;
    });

    document.getElementById("bankCountText").textContent = `Tìm thấy ${filtered.length} câu hỏi`;
    const slice = filtered.slice(0, bankLimit);
    const listEl = document.getElementById("bankList");

    if (!slice.length) {
      listEl.innerHTML = `
        <div role="status" class="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <i data-lucide="search-x" class="mx-auto h-10 w-10 text-slate-400"></i>
          <h3 class="mt-3 text-sm font-bold">Không tìm thấy câu hỏi phù hợp</h3>
          <p class="mt-1 text-xs text-slate-500">Thử đổi từ khóa hoặc chọn "Tất cả 6 Module".</p>
        </div>
      `;
      document.getElementById("btnBankLoadMore").classList.add("hidden");
      refreshIcons();
      return;
    }

    listEl.innerHTML = slice
      .map((q) => {
        const isBm = !!appState.bookmarks[q.id];
        const note = appState.notes[q.id]
          ? `<div class="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400"><i data-lucide="sticky-note" class="h-3.5 w-3.5"></i><span>${escapeHtml(appState.notes[q.id])}</span></div>`
          : "";
        return `
          <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5">
                <span class="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">${q.moduleCode} · Câu ${q.number}</span>
                ${
                  showAns
                    ? `<span class="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"><i data-lucide="check" class="h-3 w-3"></i>${q.answers.join("")}</span>`
                    : ""
                }
              </div>
              <button type="button" data-bank-bm="${q.id}" aria-label="Đánh dấu câu hỏi" class="rounded-lg p-1.5 text-xs transition ${isBm ? "text-amber-500 bg-amber-50 dark:bg-amber-950/40" : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"}">
                <i data-lucide="bookmark" class="h-4 w-4"></i>
              </button>
            </div>
            <div class="mt-2.5 whitespace-pre-line text-sm font-bold leading-relaxed sm:text-[15px]">${escapeHtml(q.question)}</div>
            <div class="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-2">
              ${q.options
                .map((o) => {
                  const isAns = showAns && q.answers.includes(o.label);
                  const cls = isAns
                    ? "rounded-xl border-l-4 border-emerald-500 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-200"
                    : "rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300";
                  return `<div class="${cls}"><b>${o.label})</b> ${escapeHtml(o.text)}</div>`;
                })
                .join("")}
            </div>
            ${note}
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-bank-bm]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.bankBm;
        if (appState.bookmarks[id]) delete appState.bookmarks[id];
        else appState.bookmarks[id] = true;
        saveState();
        renderBank(false);
      });
    });

    document.getElementById("btnBankLoadMore").classList.toggle("hidden", filtered.length <= bankLimit);
    refreshIcons();
  }

  document.getElementById("bankSearch").addEventListener("input", () => renderBank(true));
  document.getElementById("bankModuleSelect").addEventListener("change", () => renderBank(true));
  document.getElementById("bankFilterSelect").addEventListener("change", () => renderBank(true));
  document.getElementById("bankShowAnswers").addEventListener("change", () => renderBank(false));
  document.getElementById("btnBankLoadMore").addEventListener("click", () => {
    bankLimit += 50;
    renderBank(false);
  });

  // =========================================================
  // LEADERBOARD (3 TABS: CHĂM CHỈ [TIME] / THI [EXAM] / TIẾN TRÌNH [NODES])
  // =========================================================
  let lbUnsubscribe = null;
  let lbTab = "time"; // "time" | "exam" | "progress"
  let lbLearnersCache = [];
  let lbExamCache = [];

  function renderMyRankBanner(sortedList, mode) {
    const banner = document.getElementById("lbMyRankBanner");
    const myIdx = sortedList.findIndex((x) => x.playerId === appState.playerId);
    if (myIdx < 0) {
      banner.classList.add("hidden");
      return;
    }
    const me = sortedList[myIdx];
    const above = myIdx > 0 ? sortedList[myIdx - 1] : null;
    let gapText = "Bạn đang dẫn đầu bảng xếp hạng!";
    if (above) {
      if (mode === "time") {
        const diffSec = Math.max(1, (above.totalStudySec || 0) - (me.totalStudySec || 0));
        gapText = `Học thêm <b>${formatStudyDuration(diffSec)}</b> để vượt <b>#${myIdx} (${escapeHtml(above.playerName)})</b>`;
      } else if (mode === "progress") {
        const diffNodes = Math.max(1, (above.completedNodesCount || 0) - (me.completedNodesCount || 0));
        gapText = `Còn <b>${diffNodes} Node</b> nữa để vượt <b>#${myIdx} (${escapeHtml(above.playerName)})</b>`;
      } else {
        const diffScore = (above.score - me.score).toFixed(2);
        gapText =
          Number(diffScore) > 0
            ? `Còn <b>+${diffScore} điểm</b> để vượt <b>#${myIdx} (${escapeHtml(above.playerName)})</b>`
            : `Cần nhanh hơn <b>${Math.max(1, me.durationSec - above.durationSec)} giây</b> để vượt <b>#${myIdx}</b>`;
      }
    }
    banner.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <div class="flex items-center gap-2 font-bold text-blue-900 dark:text-blue-200">
          <i data-lucide="award" class="h-4 w-4"></i>
          <span>Hạng của bạn: <b class="tabular-nums">#${myIdx + 1}</b></span>
        </div>
        <div class="text-blue-800 dark:text-blue-300">${gapText}</div>
      </div>
    `;
    banner.classList.remove("hidden");
  }

  function renderPodium(top3, renderValueFn, renderSubFn) {
    const medalStyles = [
      { label: "Hạng 1", cls: "border-amber-300 bg-amber-50/50 dark:border-amber-700/70 dark:bg-amber-950/20", badge: "bg-amber-500 text-white" },
      { label: "Hạng 2", cls: "border-slate-300 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-800/40", badge: "bg-slate-500 text-white" },
      { label: "Hạng 3", cls: "border-orange-300 bg-orange-50/50 dark:border-orange-800/70 dark:bg-orange-950/20", badge: "bg-orange-600 text-white" },
    ];
    document.getElementById("lbPodium").innerHTML = top3
      .map((item, idx) => {
        const m = medalStyles[idx];
        return `
          <div class="rounded-2xl border p-4 ${m.cls}">
            <div class="flex items-center justify-between">
              <span class="rounded-full px-2.5 py-0.5 text-xs font-bold ${m.badge}">${m.label}</span>
              <span class="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">${renderSubFn(item)}</span>
            </div>
            <div class="mt-3 truncate text-base font-extrabold">${escapeHtml(item.playerName)}</div>
            <div class="mt-1 text-right text-lg font-extrabold tabular-nums text-slate-900 dark:text-slate-100">${renderValueFn(item)}</div>
          </div>
        `;
      })
      .join("");
  }

  function drawTimeLeaderboard(entries) {
    const sorted = entries
      .slice()
      .sort((a, b) => (b.totalStudySec || 0) - (a.totalStudySec || 0) || (b.masteredCount || 0) - (a.masteredCount || 0))
      .slice(0, 50);

    renderMyRankBanner(sorted, "time");

    const thead = document.getElementById("lbTableHead");
    const tbody = document.getElementById("lbTableBody");
    thead.innerHTML = `
      <tr>
        <th class="px-4 py-3 w-14">Hạng</th>
        <th class="px-4 py-3">Người học</th>
        <th class="px-4 py-3 text-right">Đã thuộc</th>
        <th class="px-4 py-3 text-right">Thời gian học</th>
      </tr>
    `;

    if (!sorted.length) {
      document.getElementById("lbPodium").innerHTML = "";
      tbody.innerHTML = `<tr><td colspan="4" class="px-4 py-10 text-center text-sm text-slate-500">Chưa có dữ liệu thời gian học.</td></tr>`;
      refreshIcons();
      return;
    }

    renderPodium(
      sorted.slice(0, 3),
      (i) => formatStudyDuration(i.totalStudySec || 0),
      (i) => `${i.masteredCount || 0}/900 câu`
    );

    tbody.innerHTML = sorted
      .map((item, idx) => {
        const isMe = item.playerId === appState.playerId;
        return `
          <tr class="${isMe ? "bg-blue-50/60 dark:bg-blue-950/20" : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"}">
            <td class="px-4 py-3 font-bold tabular-nums text-slate-500">#${idx + 1}</td>
            <td class="px-4 py-3 font-semibold">
              ${escapeHtml(item.playerName)}
              ${isMe ? `<span class="ml-1 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">Bạn</span>` : ""}
            </td>
            <td class="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">${item.masteredCount || 0}/900</td>
            <td class="px-4 py-3 text-right font-extrabold tabular-nums">${formatStudyDuration(item.totalStudySec || 0)}</td>
          </tr>
        `;
      })
      .join("");
    refreshIcons();
  }

  function drawProgressLeaderboard(entries) {
    const totalNodes = DATA.modules.length * NODES_PER_MODULE;
    const sorted = entries
      .slice()
      .sort((a, b) => (b.completedNodesCount || 0) - (a.completedNodesCount || 0) || (b.masteredCount || 0) - (a.masteredCount || 0))
      .slice(0, 50);

    renderMyRankBanner(sorted, "progress");

    const thead = document.getElementById("lbTableHead");
    const tbody = document.getElementById("lbTableBody");
    thead.innerHTML = `
      <tr>
        <th class="px-4 py-3 w-14">Hạng</th>
        <th class="px-4 py-3">Người học</th>
        <th class="px-4 py-3 text-right">Chuỗi đúng</th>
        <th class="px-4 py-3 text-right">Node hoàn thành</th>
      </tr>
    `;

    if (!sorted.length) {
      document.getElementById("lbPodium").innerHTML = "";
      tbody.innerHTML = `<tr><td colspan="4" class="px-4 py-10 text-center text-sm text-slate-500">Chưa có dữ liệu tiến trình.</td></tr>`;
      refreshIcons();
      return;
    }

    renderPodium(
      sorted.slice(0, 3),
      (i) => `${i.completedNodesCount || 0}/${totalNodes} Node`,
      (i) => `Chuỗi ${i.bestStreak || 0}`
    );

    tbody.innerHTML = sorted
      .map((item, idx) => {
        const isMe = item.playerId === appState.playerId;
        const pct = Math.round(((item.completedNodesCount || 0) / totalNodes) * 100);
        return `
          <tr class="${isMe ? "bg-blue-50/60 dark:bg-blue-950/20" : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"}">
            <td class="px-4 py-3 font-bold tabular-nums text-slate-500">#${idx + 1}</td>
            <td class="px-4 py-3">
              <div class="font-semibold">
                ${escapeHtml(item.playerName)}
                ${isMe ? `<span class="ml-1 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">Bạn</span>` : ""}
              </div>
              <div class="mt-1 h-1.5 w-32 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div class="h-full rounded-full bg-blue-600" style="width:${pct}%"></div>
              </div>
            </td>
            <td class="px-4 py-3 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">${item.bestStreak || 0}</td>
            <td class="px-4 py-3 text-right font-extrabold tabular-nums">${item.completedNodesCount || 0}<span class="text-xs font-normal text-slate-400">/${totalNodes}</span></td>
          </tr>
        `;
      })
      .join("");
    refreshIcons();
  }

  function drawExamLeaderboard(entries) {
    const scope = document.getElementById("lbScopeFilter").value;
    const filtered = entries
      .filter((e) => scope === "all" || e.scope === scope)
      .sort((a, b) => b.score - a.score || a.durationSec - b.durationSec)
      .slice(0, 50);

    renderMyRankBanner(filtered, "exam");

    const thead = document.getElementById("lbTableHead");
    const tbody = document.getElementById("lbTableBody");
    thead.innerHTML = `
      <tr>
        <th class="px-4 py-3 w-14">Hạng</th>
        <th class="px-4 py-3">Thí sinh</th>
        <th class="px-4 py-3 hidden sm:table-cell">Đề thi</th>
        <th class="px-4 py-3 text-right">Điểm</th>
        <th class="px-4 py-3 text-right">Thời gian</th>
      </tr>
    `;

    if (!filtered.length) {
      document.getElementById("lbPodium").innerHTML = "";
      tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-10 text-center text-sm text-slate-500">Chưa có kết quả thi thử nào.</td></tr>`;
      refreshIcons();
      return;
    }

    renderPodium(
      filtered.slice(0, 3),
      (i) => `${Number(i.score).toFixed(2)} đ`,
      (i) => `${escapeHtml(i.scopeTitle || "")} · ${formatTime(i.durationSec || 0)}`
    );

    tbody.innerHTML = filtered
      .map((item, idx) => {
        const isMe = item.playerId === appState.playerId;
        return `
          <tr class="${isMe ? "bg-blue-50/60 dark:bg-blue-950/20" : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"}">
            <td class="px-4 py-3 font-bold tabular-nums text-slate-500">#${idx + 1}</td>
            <td class="px-4 py-3">
              <div class="font-semibold">
                ${escapeHtml(item.playerName)}
                ${isMe ? `<span class="ml-1 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">Bạn</span>` : ""}
              </div>
              <div class="text-xs text-slate-400 sm:hidden">${escapeHtml(item.scopeTitle || "")}</div>
            </td>
            <td class="px-4 py-3 hidden text-xs text-slate-500 dark:text-slate-400 sm:table-cell">${escapeHtml(item.scopeTitle || "")}</td>
            <td class="px-4 py-3 text-right font-extrabold tabular-nums">${Number(item.score).toFixed(2)} <span class="text-xs font-normal text-slate-400">(${item.correctCount}/${item.totalCount})</span></td>
            <td class="px-4 py-3 text-right font-medium tabular-nums text-slate-600 dark:text-slate-300">${formatTime(item.durationSec || 0)}</td>
          </tr>
        `;
      })
      .join("");
    refreshIcons();
  }

  function switchLbTab(tab) {
    lbTab = tab;
    const activeCls = "inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-400";
    const idleCls = "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400";
    document.getElementById("btnLbTabTime").className = tab === "time" ? activeCls : idleCls;
    document.getElementById("btnLbTabExam").className = tab === "exam" ? activeCls : idleCls;
    document.getElementById("btnLbTabProgress").className = tab === "progress" ? activeCls : idleCls;
    document.getElementById("lbScopeFilter").classList.toggle("hidden", tab !== "exam");
    document.getElementById("btnLbStartExam").classList.toggle("hidden", tab !== "exam");
    renderLeaderboard();
  }

  document.getElementById("btnLbTabTime").addEventListener("click", () => switchLbTab("time"));
  document.getElementById("btnLbTabExam").addEventListener("click", () => switchLbTab("exam"));
  document.getElementById("btnLbTabProgress").addEventListener("click", () => switchLbTab("progress"));

  function renderLeaderboard() {
    const statusText = document.getElementById("lbStatusText");
    if (lbUnsubscribe) {
      lbUnsubscribe();
      lbUnsubscribe = null;
    }

    if (!isFirebaseReady || !firestoreDb) {
      statusText.textContent = "Đang hiển thị dữ liệu lưu trên máy (Offline).";
      if (lbTab === "exam") {
        lbExamCache = appState.localLeaderboard || [];
        drawExamLeaderboard(lbExamCache);
      } else {
        const localMe = appState.playerName
          ? [
              {
                playerId: appState.playerId,
                playerName: appState.playerName,
                masteredCount: Object.keys(appState.mastered).length,
                completedNodesCount: getCompletedLearningNodesCount(),
                totalStudySec: appState.totalStudySec || 0,
                bestStreak: appState.bestStreak || 0,
              },
            ]
          : [];
        if (lbTab === "time") drawTimeLeaderboard(localMe);
        else drawProgressLeaderboard(localMe);
      }
      return;
    }

    statusText.textContent = "Đồng bộ trực tiếp qua Firebase Firestore (Real-time).";

    if (lbTab === "exam") {
      lbUnsubscribe = firestoreDb
        .collection("leaderboard")
        .orderBy("score", "desc")
        .limit(100)
        .onSnapshot(
          (snap) => {
            lbExamCache = snap.docs.map((doc) => doc.data());
            drawExamLeaderboard(lbExamCache);
          },
          (err) => {
            console.warn("Firestore leaderboard error:", err);
            statusText.textContent = "Không đọc được collection 'leaderboard' (kiểm tra Firestore Rules).";
          }
        );
    } else {
      syncLearnerProgressNow();
      const orderField = lbTab === "time" ? "totalStudySec" : "completedNodesCount";
      lbUnsubscribe = firestoreDb
        .collection("learners")
        .orderBy(orderField, "desc")
        .limit(100)
        .onSnapshot(
          (snap) => {
            lbLearnersCache = snap.docs.map((doc) => doc.data());
            if (lbTab === "time") drawTimeLeaderboard(lbLearnersCache);
            else drawProgressLeaderboard(lbLearnersCache);
          },
          (err) => {
            console.warn("Firestore learners error:", err);
            statusText.textContent = "Không đọc được collection 'learners' (kiểm tra Firestore Rules).";
          }
        );
    }
  }

  document.getElementById("lbScopeFilter").addEventListener("change", () => drawExamLeaderboard(lbExamCache));

  function initSelects() {
    const modOpts =
      `<option value="all">Tất cả 6 Module (900 câu)</option>` +
      DATA.modules.map((m) => `<option value="${m.id}">${m.code}: ${m.title}</option>`).join("");
    document.getElementById("examScope").innerHTML = modOpts;
    document.getElementById("flashModuleSelect").innerHTML = modOpts;
    document.getElementById("bankModuleSelect").innerHTML = modOpts;
    document.getElementById("lbScopeFilter").innerHTML = modOpts;
  }

  // Init
  applyTheme();
  updateHeaderPlayer();
  initSelects();
  switchView("dashboard");
  checkWelcomeGate();
  refreshIcons();
})();
