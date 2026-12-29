(function () {
  "use strict";

  const DATA = window.QUIZ_DATA;
  if (!DATA || !Array.isArray(DATA.questions)) {
    alert("Không tìm thấy dữ liệu câu hỏi (data/questions.js). Hãy chạy convert_txt_to_json.py trước.");
    return;
  }

  const STORAGE_KEY = "udth_quiz_state_v1";
  const LABELS = ["A", "B", "C", "D"];

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          mastered: parsed.mastered || {},
          wrong: parsed.wrong || {},
          bookmarks: parsed.bookmarks || {},
          notes: parsed.notes || {},
          streak: parsed.streak || 0,
          bestStreak: parsed.bestStreak || 0,
          theme: parsed.theme || "light",
          lastModuleId: parsed.lastModuleId || "module-01",
        };
      }
    } catch (_) {}
    return {
      mastered: {},
      wrong: {},
      bookmarks: {},
      notes: {},
      streak: 0,
      bestStreak: 0,
      theme: "light",
      lastModuleId: "module-01",
    };
  }

  let appState = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    } catch (_) {}
  }

  function normalizeVN(str) {
    return (str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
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

  function isAnswerCorrect(selectedOrigLabels, correctAnswers) {
    if (!selectedOrigLabels || selectedOrigLabels.length !== correctAnswers.length) return false;
    const setA = new Set(selectedOrigLabels);
    return correctAnswers.every((ans) => setA.has(ans));
  }

  // Theme
  function applyTheme() {
    const isDark = appState.theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    const btn = document.getElementById("btnTheme");
    btn.innerHTML = `<i data-lucide="${isDark ? "sun" : "moon"}" class="h-4 w-4"></i>`;
    refreshIcons();
  }

  document.getElementById("btnTheme").addEventListener("click", () => {
    appState.theme = appState.theme === "dark" ? "light" : "dark";
    saveState();
    applyTheme();
  });

  // View Navigation
  const views = ["dashboard", "quiz", "flashcard", "bank"];
  let currentView = "dashboard";

  function switchView(viewName) {
    currentView = viewName;
    views.forEach((v) => {
      document.getElementById(`view-${v}`).classList.toggle("hidden", v !== viewName);
    });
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
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (viewName === "dashboard") renderDashboard();
    if (viewName === "bank") renderBank(true);
    if (viewName === "flashcard") renderFlashcard();
  }

  document.querySelectorAll(".nav-btn, .nav-btn-mobile").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });
  document.getElementById("brandHome").addEventListener("click", () => switchView("dashboard"));

  // =========================================================
  // DASHBOARD
  // =========================================================
  function renderDashboard() {
    const total = DATA.questions.length;
    const masteredCount = Object.keys(appState.mastered).length;
    const wrongCount = Object.keys(appState.wrong).length;
    const bookmarkCount = Object.keys(appState.bookmarks).length;
    const multiCount = DATA.questions.filter((q) => q.isMultipleChoice).length;
    const pct = total ? Math.round((masteredCount / total) * 100) : 0;

    document.getElementById("wrongCountBadge").textContent = wrongCount;
    document.getElementById("bookmarkCountBadge").textContent = bookmarkCount;
    document.getElementById("multiCountBadge").textContent = multiCount;

    document.getElementById("statsRow").innerHTML = `
      <div class="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div class="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span>Tiến độ thuộc bài</span>
          <i data-lucide="award" class="h-4 w-4 text-blue-600"></i>
        </div>
        <div class="mt-2 text-2xl font-extrabold tabular-nums">${masteredCount} <span class="text-sm font-medium text-slate-400">/ ${total}</span></div>
        <div class="mt-1 text-xs text-slate-500 dark:text-slate-400">${pct}% hoàn thành ngân hàng</div>
      </div>

      <div class="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div class="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span>Câu hay sai cần ôn</span>
          <i data-lucide="alert-circle" class="h-4 w-4 text-rose-600"></i>
        </div>
        <div class="mt-2 text-2xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400">${wrongCount}</div>
        <div class="mt-1 text-xs text-slate-500 dark:text-slate-400">Tự động lưu khi chọn sai</div>
      </div>

      <div class="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div class="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span>Câu đã đánh dấu</span>
          <i data-lucide="bookmark" class="h-4 w-4 text-amber-600"></i>
        </div>
        <div class="mt-2 text-2xl font-extrabold tabular-nums text-amber-600 dark:text-amber-400">${bookmarkCount}</div>
        <div class="mt-1 text-xs text-slate-500 dark:text-slate-400">Nhấn phím B để lưu câu khó</div>
      </div>

      <div class="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div class="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span>Chuỗi trả lời đúng</span>
          <i data-lucide="flame" class="h-4 w-4 text-emerald-600"></i>
        </div>
        <div class="mt-2 text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">${appState.streak}</div>
        <div class="mt-1 text-xs text-slate-500 dark:text-slate-400">Kỷ lục: ${appState.bestStreak} câu liên tiếp</div>
      </div>
    `;

    const grid = document.getElementById("modulesGrid");
    grid.innerHTML = DATA.modules
      .map((m) => {
        const modQs = DATA.questions.filter((q) => q.moduleId === m.id);
        const modMastered = modQs.filter((q) => appState.mastered[q.id]).length;
        const modWrong = modQs.filter((q) => appState.wrong[q.id]).length;
        const modPct = modQs.length ? Math.round((modMastered / modQs.length) * 100) : 0;
        const iconName = m.icon || "book-open";
        return `
          <div class="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/60">
            <div>
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                    <i data-lucide="${iconName}" class="h-5 w-5"></i>
                  </span>
                  <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">${m.code}</span>
                </div>
                <span class="text-xs font-bold tabular-nums text-blue-600 dark:text-blue-400">${modPct}%</span>
              </div>
              <h3 class="mt-3 text-sm font-bold leading-snug">${m.title}</h3>
              <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
                ${m.questionCount} câu (${m.multipleChoiceCount} nhiều đáp án) · Đã thuộc ${modMastered} · Sai ${modWrong}
              </p>
              <div class="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div class="h-full rounded-full bg-blue-600 transition-all duration-300" style="width:${modPct}%"></div>
              </div>
            </div>

            <div class="mt-4 flex flex-wrap gap-2">
              <button type="button" data-start-mod="${m.id}" class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700">
                <i data-lucide="play" class="h-3.5 w-3.5"></i>
                <span>Luyện tập</span>
              </button>
              <button type="button" data-flash-mod="${m.id}" class="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                <i data-lucide="layers" class="h-3.5 w-3.5"></i>
                <span>Thẻ</span>
              </button>
              <button type="button" data-exam-mod="${m.id}" class="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                <i data-lucide="timer" class="h-3.5 w-3.5"></i>
                <span>Thi</span>
              </button>
            </div>
          </div>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-start-mod]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const modId = btn.dataset.startMod;
        appState.lastModuleId = modId;
        saveState();
        startQuizSession({
          mode: "practice",
          title: DATA.modules.find((m) => m.id === modId)?.code || "Luyện tập",
          questions: DATA.questions.filter((q) => q.moduleId === modId),
        });
      });
    });

    grid.querySelectorAll("[data-flash-mod]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("flashModuleSelect").value = btn.dataset.flashMod;
        loadFlashcards();
        switchView("flashcard");
      });
    });

    grid.querySelectorAll("[data-exam-mod]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("examScope").value = btn.dataset.examMod;
        openExamModal();
      });
    });

    refreshIcons();
  }

  document.getElementById("btnQuickPractice").addEventListener("click", () => {
    const modId = appState.lastModuleId || "module-01";
    const qs = DATA.questions.filter((q) => q.moduleId === modId);
    const firstUnmastered = qs.findIndex((q) => !appState.mastered[q.id]);
    startQuizSession({
      mode: "practice",
      title: DATA.modules.find((m) => m.id === modId)?.code || "Luyện tập",
      questions: qs,
      startIndex: firstUnmastered >= 0 ? firstUnmastered : 0,
    });
  });

  document.getElementById("cardWrongReview").addEventListener("click", () => {
    const qs = DATA.questions.filter((q) => appState.wrong[q.id]);
    if (!qs.length) {
      alert("Tuyệt vời! Bạn chưa có câu nào bị sai.");
      return;
    }
    startQuizSession({ mode: "practice", title: "Ôn câu hay sai", questions: qs });
  });

  document.getElementById("cardBookmarked").addEventListener("click", () => {
    const qs = DATA.questions.filter((q) => appState.bookmarks[q.id]);
    if (!qs.length) {
      alert("Bạn chưa đánh dấu câu nào. Hãy nhấn nút 'Đánh dấu' hoặc phím B khi làm bài.");
      return;
    }
    startQuizSession({ mode: "practice", title: "Câu đã đánh dấu", questions: qs });
  });

  document.getElementById("cardMultiOnly").addEventListener("click", () => {
    const qs = DATA.questions.filter((q) => q.isMultipleChoice);
    startQuizSession({ mode: "practice", title: "Câu nhiều đáp án", questions: qs });
  });

  document.getElementById("cardMockExam").addEventListener("click", openExamModal);
  document.getElementById("btnExamModal").addEventListener("click", openExamModal);

  document.getElementById("btnResetProgress").addEventListener("click", () => {
    if (!confirm("Bạn có chắc muốn xóa toàn bộ tiến độ học tập và ghi chú?")) return;
    appState = {
      mastered: {},
      wrong: {},
      bookmarks: {},
      notes: {},
      streak: 0,
      bestStreak: 0,
      theme: appState.theme,
      lastModuleId: "module-01",
    };
    saveState();
    renderDashboard();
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
        renderDashboard();
        alert("Khôi phục tiến độ thành công!");
      } catch {
        alert("File JSON không hợp lệ.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  // =========================================================
  // QUIZ & EXAM ENGINE
  // =========================================================
  let session = {
    mode: "practice",
    title: "Luyện tập",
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
    secondsLeft: 0,
    revealHint: false,
  };

  function stopTimer() {
    if (session.timerId) {
      clearInterval(session.timerId);
      session.timerId = null;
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

  function startQuizSession({ mode, title, questions, startIndex = 0, shuffleQ = false, shuffleOpt = false, minutes = 30 }) {
    stopTimer();
    if (!questions || !questions.length) {
      alert("Không có câu hỏi nào trong danh sách này.");
      return;
    }

    session = {
      mode,
      title,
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
      secondsLeft: minutes * 60,
      revealHint: false,
    };

    session.questions.forEach((q) => {
      session.optionOrder[q.id] = buildOptionOrder(q, shuffleOpt);
    });

    document.getElementById("chkShuffleQ").checked = shuffleQ;
    document.getElementById("chkShuffleOpt").checked = shuffleOpt;
    document.getElementById("examResultBox").classList.add("hidden");

    const timerEl = document.getElementById("examTimer");
    const finishBtn = document.getElementById("btnFinishExam");
    const hintBtn = document.getElementById("btnToggleHint");

    if (mode === "exam") {
      timerEl.classList.remove("hidden", "bg-rose-100", "text-rose-700");
      timerEl.classList.add("bg-blue-100", "text-blue-700");
      timerEl.textContent = formatTime(session.secondsLeft);
      finishBtn.classList.remove("hidden");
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
      finishBtn.classList.add("hidden");
      hintBtn.classList.remove("hidden");
    }

    switchView("quiz");
    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const q = session.questions[session.index];
    if (!q) return;

    const isExamActive = session.mode === "exam" && !session.examSubmitted;
    const isChecked = !!session.checked[q.id] || session.examSubmitted;
    const selected = session.selections[q.id] || [];
    const opts = session.optionOrder[q.id] || buildOptionOrder(q, false);

    const typeBadge = q.isMultipleChoice
      ? `<span class="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"><i data-lucide="list-checks" class="h-3.5 w-3.5"></i>Chọn nhiều (${q.answers.length} ý)</span>`
      : `<span class="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"><i data-lucide="circle-dot" class="h-3.5 w-3.5"></i>Chọn 1 đáp án</span>`;

    document.getElementById("quizBadges").innerHTML = `
      <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">${session.title}</span>
      <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">${q.moduleCode} · Câu ${q.number}</span>
      <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">${session.index + 1} / ${session.questions.length}</span>
      ${typeBadge}
    `;

    const bmBtn = document.getElementById("btnBookmark");
    const isBm = !!appState.bookmarks[q.id];
    bmBtn.className = isBm
      ? "inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
      : "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800";
    bmBtn.innerHTML = `<i data-lucide="bookmark" class="h-3.5 w-3.5"></i><span>${isBm ? "Đã đánh dấu" : "Đánh dấu"}</span>`;

    const flagBtn = document.getElementById("btnFlag");
    const isFl = !!session.flagged[q.id];
    flagBtn.className = isFl
      ? "inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
      : "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800";
    flagBtn.innerHTML = `<i data-lucide="flag" class="h-3.5 w-3.5"></i><span>${isFl ? "Đã gắn cờ" : "Gắn cờ"}</span>`;

    document.getElementById("questionText").textContent = q.question;

    const listEl = document.getElementById("optionsList");
    listEl.innerHTML = opts
      .map((opt) => {
        const isSelected = selected.includes(opt.origLabel);
        const isCorrectOpt = q.answers.includes(opt.origLabel);

        let rowCls =
          "option-item flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ";
        let keyCls = "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-extrabold ";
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
        } else {
          rowCls += "border-slate-200 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-blue-500/60";
          keyCls += "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300";
        }

        return `
          <button type="button" class="${rowCls}" data-orig="${opt.origLabel}" ${isChecked || session.revealHint ? "disabled" : ""}>
            <span class="${keyCls}">${opt.displayLabel}</span>
            <span class="flex-1 whitespace-pre-line pt-0.5 text-sm leading-relaxed">${opt.text}</span>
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

    const submitBtn = document.getElementById("btnSubmitAnswer");
    if (!isExamActive && !isChecked && q.isMultipleChoice) {
      submitBtn.classList.remove("hidden");
    } else {
      submitBtn.classList.add("hidden");
    }

    document.getElementById("btnPrev").disabled = session.index === 0;
    document.getElementById("btnNext").disabled = session.index === session.questions.length - 1;
    document.getElementById("btnToggleHint").innerHTML = `<i data-lucide="${
      session.revealHint ? "eye-off" : "eye"
    }" class="h-4 w-4"></i><span>${session.revealHint ? "Ẩn đáp án" : "Xem đáp án"}</span>`;

    document.getElementById("questionNote").value = appState.notes[q.id] || "";
    renderPalette();
    refreshIcons();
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
    if (ok) {
      appState.mastered[q.id] = true;
      delete appState.wrong[q.id];
      appState.streak += 1;
      if (appState.streak > appState.bestStreak) appState.bestStreak = appState.streak;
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
        // Auto-collapse mobile palette after jumping to a question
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

  function submitExam(auto = false) {
    if (session.examSubmitted) return;
    if (!auto && !confirm("Bạn muốn nộp bài thi ngay bây giờ?")) return;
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
    saveState();

    const total = session.questions.length;
    const score10 = ((correctCount / total) * 10).toFixed(2);
    const passed = correctCount / total >= 0.5;
    const resBox = document.getElementById("examResultBox");
    resBox.innerHTML = `
      <div class="flex items-center gap-2 font-bold ${passed ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}">
        <i data-lucide="${passed ? "award" : "alert-triangle"}" class="h-5 w-5"></i>
        <span>${passed ? "ĐẠT YÊU CẦU" : "CẦN ÔN THÊM"}</span>
      </div>
      <div class="mt-2 text-sm">
        Đúng: <b>${correctCount}/${total}</b> câu · Điểm: <b class="tabular-nums">${score10}/10</b>
      </div>
      <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Nhấn vào các ô màu đỏ phía trên để xem lại câu làm sai.
      </p>
    `;
    resBox.classList.remove("hidden");
    document.getElementById("btnFinishExam").classList.add("hidden");
    renderQuizQuestion();
  }

  document.getElementById("btnSubmitAnswer").addEventListener("click", () => {
    const q = session.questions[session.index];
    if (q) gradePracticeQuestion(q);
  });

  document.getElementById("btnPrev").addEventListener("click", () => {
    if (session.index > 0) {
      session.index -= 1;
      session.revealHint = false;
      renderQuizQuestion();
    }
  });

  document.getElementById("btnNext").addEventListener("click", () => {
    if (session.index < session.questions.length - 1) {
      session.index += 1;
      session.revealHint = false;
      renderQuizQuestion();
    }
  });

  document.getElementById("btnToggleHint").addEventListener("click", () => {
    session.revealHint = !session.revealHint;
    renderQuizQuestion();
  });

  document.getElementById("btnBookmark").addEventListener("click", () => {
    const q = session.questions[session.index];
    if (!q) return;
    if (appState.bookmarks[q.id]) delete appState.bookmarks[q.id];
    else appState.bookmarks[q.id] = true;
    saveState();
    renderQuizQuestion();
  });

  document.getElementById("btnFlag").addEventListener("click", () => {
    const q = session.questions[session.index];
    if (!q) return;
    session.flagged[q.id] = !session.flagged[q.id];
    renderQuizQuestion();
  });

  document.getElementById("btnFinishExam").addEventListener("click", () => submitExam(false));

  document.getElementById("questionNote").addEventListener("input", (e) => {
    const q = session.questions[session.index];
    if (!q) return;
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
        document.getElementById("btnNext").click();
      } else if (e.key === "ArrowLeft") {
        document.getElementById("btnPrev").click();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (session.mode === "practice" && q.isMultipleChoice && !session.checked[q.id]) {
          gradePracticeQuestion(q);
        } else {
          document.getElementById("btnNext").click();
        }
      }
    } else if (currentView === "flashcard") {
      if (e.code === "Space") {
        e.preventDefault();
        toggleFlashcardAnswer();
      } else if (e.key === "ArrowRight") {
        document.getElementById("btnFlashNext").click();
      } else if (e.key === "ArrowLeft") {
        document.getElementById("btnFlashPrev").click();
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
      title: scope === "all" ? "Thi thử Tổng hợp" : `Thi thử ${DATA.modules.find((m) => m.id === scope)?.code}`,
      questions: picked,
      shuffleQ: true,
      shuffleOpt,
      minutes,
    });
  });

  // =========================================================
  // FLASHCARD MODE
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

  function renderFlashcard() {
    const q = flashState.cards[flashState.index];
    const ansEl = document.getElementById("flashAnswer");
    if (!q) {
      document.getElementById("flashMeta").textContent = "Trống";
      document.getElementById("flashIndex").textContent = "0 / 0";
      document.getElementById("flashQuestion").textContent = "Không có thẻ nào phù hợp bộ lọc hiện tại.";
      ansEl.classList.add("hidden");
      return;
    }

    document.getElementById("flashMeta").textContent = `${q.moduleCode} · Câu ${q.number}`;
    document.getElementById("flashIndex").textContent = `${flashState.index + 1} / ${flashState.cards.length}`;
    document.getElementById("flashQuestion").textContent = q.question;

    const correctOpts = q.options.filter((o) => q.answers.includes(o.label));
    ansEl.innerHTML =
      `<div class="mb-1.5 font-bold">Đáp án đúng (${q.answers.join(", ")}):</div>` +
      correctOpts.map((o) => `<div class="mt-1">• <b>${o.label})</b> ${o.text}</div>`).join("");
    ansEl.classList.toggle("hidden", !flashState.revealed);
  }

  function toggleFlashcardAnswer() {
    if (!flashState.cards.length) return;
    flashState.revealed = !flashState.revealed;
    renderFlashcard();
  }

  document.getElementById("flashcardBox").addEventListener("click", toggleFlashcardAnswer);
  document.getElementById("flashModuleSelect").addEventListener("change", loadFlashcards);
  document.getElementById("flashWrongOnly").addEventListener("change", loadFlashcards);
  document.getElementById("btnFlashShuffle").addEventListener("click", () => {
    flashState.cards = shuffleArray(flashState.cards);
    flashState.index = 0;
    flashState.revealed = false;
    renderFlashcard();
  });
  document.getElementById("btnFlashPrev").addEventListener("click", () => {
    if (flashState.index > 0) {
      flashState.index -= 1;
      flashState.revealed = false;
      renderFlashcard();
    }
  });
  document.getElementById("btnFlashNext").addEventListener("click", () => {
    if (flashState.index < flashState.cards.length - 1) {
      flashState.index += 1;
      flashState.revealed = false;
      renderFlashcard();
    }
  });
  document.getElementById("btnFlashEasy").addEventListener("click", () => {
    const q = flashState.cards[flashState.index];
    if (q) {
      appState.mastered[q.id] = true;
      delete appState.wrong[q.id];
      saveState();
    }
    if (flashState.index < flashState.cards.length - 1) flashState.index += 1;
    flashState.revealed = false;
    renderFlashcard();
  });
  document.getElementById("btnFlashHard").addEventListener("click", () => {
    const q = flashState.cards[flashState.index];
    if (q) {
      appState.wrong[q.id] = (appState.wrong[q.id] || 0) + 1;
      delete appState.mastered[q.id];
      saveState();
    }
    if (flashState.index < flashState.cards.length - 1) flashState.index += 1;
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
        const note = appState.notes[q.id]
          ? `<div class="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400"><i data-lucide="sticky-note" class="h-3.5 w-3.5"></i><span>${appState.notes[q.id]}</span></div>`
          : "";
        return `
          <div class="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">${q.moduleCode} · Câu ${q.number}</span>
              ${
                showAns
                  ? `<span class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"><i data-lucide="check" class="h-3 w-3"></i>Đáp án: ${q.answers.join("")}</span>`
                  : ""
              }
            </div>
            <div class="mt-2 whitespace-pre-line text-sm font-bold leading-relaxed">${q.question}</div>
            <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              ${q.options
                .map((o) => {
                  const isAns = showAns && q.answers.includes(o.label);
                  const cls = isAns
                    ? "rounded-lg border border-emerald-400 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : "rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300";
                  return `<div class="${cls}"><b>${o.label})</b> ${o.text}</div>`;
                })
                .join("")}
            </div>
            ${note}
          </div>
        `;
      })
      .join("");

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

  function initSelects() {
    const modOpts =
      `<option value="all">Tất cả 6 Module (900 câu)</option>` +
      DATA.modules.map((m) => `<option value="${m.id}">${m.code}: ${m.title}</option>`).join("");
    document.getElementById("examScope").innerHTML = modOpts;
    document.getElementById("flashModuleSelect").innerHTML = modOpts;
    document.getElementById("bankModuleSelect").innerHTML = modOpts;
  }

  // Init
  applyTheme();
  initSelects();
  switchView("dashboard");
  refreshIcons();
})();
