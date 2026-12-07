/**
 * Quiz.gs — Live Quiz management, server-authoritative timing, hidden answer keys,
 * server-side grading, and idempotent duplicate-safe submissions.
 * Paste this into a file named: Quiz.gs
 */

function createQuizDraft_(ctx, payload) {
  if (ctx.role !== ROLES.ADMIN) throw new Error('FORBIDDEN');

  var title = cleanText_(payload && payload.title, 150);
  if (!title) throw new Error('Quiz title is required.');

  var instructions = cleanText_(payload && payload.instructions, 1000);
  var durationMinutes = Math.min(240, Math.max(1, parseInt((payload && payload.durationMinutes) || 15, 10)));
  var marksPerQuestion = Math.max(0.25, Number((payload && payload.marksPerQuestion) || 1));
  var negativeMarks = Math.max(0, Number((payload && payload.negativeMarks) || 0));
  var showImmediateFeedback = payload && payload.showImmediateFeedback ? 'true' : 'false';
  var allowRetake = payload && payload.allowRetake ? 'true' : 'false';
  var startTime = cleanText_(payload && payload.startTime, 40);
  var endTime = cleanText_(payload && payload.endTime, 40);

  return withScriptLock_(function () {
    var quizId = generateId_('quz');
    var now = nowIso_();

    appendRecord_('Quizzes', {
      quizId: quizId,
      title: title,
      instructions: instructions,
      status: 'DRAFT',
      startTime: startTime,
      endTime: endTime,
      durationMinutes: durationMinutes,
      marksPerQuestion: marksPerQuestion,
      negativeMarks: negativeMarks,
      showImmediateFeedback: showImmediateFeedback,
      allowRetake: allowRetake,
      createdBy: ctx.userId,
      createdAt: now,
      updatedAt: now
    });

    if (payload.questions && Array.isArray(payload.questions) && payload.questions.length > 0) {
      addQuestionsInternal_(quizId, payload.questions, marksPerQuestion);
    }

    writeAuditLog_(ctx.userId, ctx.role, 'QUIZ_CREATED', 'Quiz', quizId, { title: title });
    return { quizId: quizId, title: title, status: 'DRAFT' };
  });
}

function addQuestionsInternal_(quizId, questions, defaultMarks) {
  var existing = readAllRecords_('Questions').filter(function (q) { return String(q.quizId) === quizId; });
  var order = existing.length;
  var batch = [];

  questions.forEach(function (q) {
    var text = cleanText_(q.questionText, 800);
    var opts = Array.isArray(q.options) ? q.options.map(function (o) { return cleanText_(o, 300); }).filter(Boolean) : [];
    var correct = cleanText_(q.correctOption, 300);
    if (!text || opts.length < 2) {
      throw new Error('Each question needs text and at least 2 options.');
    }
    if (opts.indexOf(correct) === -1) {
      throw new Error('Correct option must match one of the provided options for: ' + text.substring(0, 40));
    }
    order += 1;
    batch.push({
      questionId: generateId_('qst'),
      quizId: quizId,
      questionText: text,
      optionsJson: JSON.stringify(opts),
      correctOption: correct,
      marks: Number(q.marks || defaultMarks || 1),
      sortOrder: order
    });
  });

  appendRecordsBatch_('Questions', batch);
  return batch.length;
}

function addQuizQuestions_(ctx, payload) {
  if (ctx.role !== ROLES.ADMIN) throw new Error('FORBIDDEN');
  var quizId = cleanText_(payload && payload.quizId, 60);
  if (!quizId || !payload.questions || !Array.isArray(payload.questions)) {
    throw new Error('quizId and questions array are required.');
  }

  return withScriptLock_(function () {
    var quiz = readAllRecords_('Quizzes').filter(function (q) { return String(q.quizId) === quizId; })[0];
    if (!quiz) throw new Error('Quiz not found.');
    var added = addQuestionsInternal_(quizId, payload.questions, Number(quiz.marksPerQuestion || 1));
    writeAuditLog_(ctx.userId, ctx.role, 'QUIZ_QUESTIONS_ADDED', 'Quiz', quizId, { added: added });
    return { quizId: quizId, added: added };
  });
}

function updateQuizStatus_(ctx, payload) {
  if (ctx.role !== ROLES.ADMIN) throw new Error('FORBIDDEN');
  var quizId = cleanText_(payload && payload.quizId, 60);
  var newStatus = cleanText_(payload && payload.status, 20).toUpperCase();
  var allowed = ['DRAFT', 'LIVE', 'PAUSED', 'CLOSED', 'CANCELLED'];
  if (allowed.indexOf(newStatus) === -1) throw new Error('Invalid quiz status.');

  return withScriptLock_(function () {
    var quiz = readAllRecords_('Quizzes').filter(function (q) { return String(q.quizId) === quizId; })[0];
    if (!quiz) throw new Error('Quiz not found.');

    if (newStatus === 'LIVE') {
      var qCount = readAllRecords_('Questions').filter(function (q) { return String(q.quizId) === quizId; }).length;
      if (qCount === 0) throw new Error('Add at least one question before publishing the quiz.');
    }

    var updates = { status: newStatus, updatedAt: nowIso_() };
    if (newStatus === 'LIVE' && !quiz.startTime) {
      updates.startTime = nowIso_();
    }
    if (newStatus === 'CLOSED') {
      updates.endTime = nowIso_();
    }

    updateRecordById_('Quizzes', 'quizId', quizId, updates);
    writeAuditLog_(ctx.userId, ctx.role, 'QUIZ_STATUS_CHANGED', 'Quiz', quizId, { status: newStatus });

    if (newStatus === 'LIVE') {
      createNotification_(ROLES.STUDENT, '', 'QUIZ_LIVE', 'New live quiz available: ' + unsanitizeCell_(quiz.title));
    } else if (newStatus === 'CLOSED') {
      createNotification_(ROLES.STUDENT, '', 'QUIZ_CLOSED', 'Quiz closed: ' + unsanitizeCell_(quiz.title) + '. Results are now available.');
    }

    return { quizId: quizId, status: newStatus };
  });
}

function listQuizzes_(ctx) {
  var quizzes = readAllRecords_('Quizzes');
  var questions = readAllRecords_('Questions');
  var submissions = readAllRecords_('QuizSubmissions');
  var nowMs = Date.now();

  var qCountMap = {};
  questions.forEach(function (q) {
    var id = String(q.quizId);
    qCountMap[id] = (qCountMap[id] || 0) + 1;
  });

  var subCountMap = {};
  var mySubMap = {};
  submissions.forEach(function (s) {
    var id = String(s.quizId);
    subCountMap[id] = (subCountMap[id] || 0) + 1;
    if (String(s.studentId) === ctx.userId) {
      mySubMap[id] = s;
    }
  });

  return quizzes
    .filter(function (q) {
      if (ctx.role === ROLES.STUDENT) {
        var st = String(q.status);
        if (st !== 'LIVE' && st !== 'CLOSED') return false;
        if (st === 'LIVE' && q.startTime && new Date(q.startTime).getTime() > nowMs) return false;
        return true;
      }
      return true;
    })
    .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); })
    .map(function (q) {
      var id = String(q.quizId);
      var mySub = mySubMap[id];
      return {
        quizId: id,
        title: unsanitizeCell_(q.title),
        instructions: unsanitizeCell_(q.instructions),
        status: String(q.status),
        startTime: String(q.startTime || ''),
        endTime: String(q.endTime || ''),
        durationMinutes: Number(q.durationMinutes || 15),
        marksPerQuestion: Number(q.marksPerQuestion || 1),
        negativeMarks: Number(q.negativeMarks || 0),
        showImmediateFeedback: String(q.showImmediateFeedback) === 'true',
        allowRetake: String(q.allowRetake) === 'true',
        questionCount: qCountMap[id] || 0,
        submissionCount: subCountMap[id] || 0,
        attempted: !!mySub,
        myScore: mySub ? Number(mySub.score) : null,
        myMaxScore: mySub ? Number(mySub.maxScore) : null
      };
    });
}

/**
 * Returns quiz questions for a student (WITHOUT correctOption!) or for Admin (WITH correctOption).
 */
function getQuizForAttempt_(ctx, payload) {
  var quizId = cleanText_(payload && payload.quizId, 60);
  var quiz = readAllRecords_('Quizzes').filter(function (q) { return String(q.quizId) === quizId; })[0];
  if (!quiz) throw new Error('Quiz not found.');

  var status = String(quiz.status);
  if (ctx.role === ROLES.STUDENT) {
    if (status !== 'LIVE') throw new Error('This quiz is not currently live.');
    if (quiz.startTime && new Date(quiz.startTime).getTime() > Date.now()) {
      throw new Error('This quiz has not started yet.');
    }
    if (quiz.endTime && new Date(quiz.endTime).getTime() < Date.now()) {
      throw new Error('This quiz has ended.');
    }
    var already = readAllRecords_('QuizSubmissions').some(function (s) {
      return String(s.quizId) === quizId && String(s.studentId) === ctx.userId;
    });
    if (already && String(quiz.allowRetake) !== 'true') {
      throw new Error('You have already submitted this quiz.');
    }
  }

  var questions = readAllRecords_('Questions')
    .filter(function (q) { return String(q.quizId) === quizId; })
    .sort(function (a, b) { return Number(a.sortOrder) - Number(b.sortOrder); })
    .map(function (q) {
      var item = {
        questionId: String(q.questionId),
        questionText: unsanitizeCell_(q.questionText),
        options: JSON.parse(String(q.optionsJson || '[]')),
        marks: Number(q.marks || 1),
        sortOrder: Number(q.sortOrder || 0)
      };
      // Answer key is strictly restricted to ADMIN
      if (ctx.role === ROLES.ADMIN) {
        item.correctOption = unsanitizeCell_(q.correctOption);
      }
      return item;
    });

  return {
    quizId: String(quiz.quizId),
    title: unsanitizeCell_(quiz.title),
    instructions: unsanitizeCell_(quiz.instructions),
    status: status,
    durationMinutes: Number(quiz.durationMinutes || 15),
    marksPerQuestion: Number(quiz.marksPerQuestion || 1),
    negativeMarks: Number(quiz.negativeMarks || 0),
    serverTime: nowIso_(),
    endTime: String(quiz.endTime || ''),
    questions: questions
  };
}

/**
 * Server-side graded quiz submission with idempotency protection.
 */
function submitQuiz_(ctx, payload) {
  if (ctx.role !== ROLES.STUDENT) throw new Error('Only students can submit quizzes.');
  enforceRateLimit_('quiz_sub_' + ctx.userId, 10, 120);

  var quizId = cleanText_(payload && payload.quizId, 60);
  var idempotencyKey = cleanText_(payload && payload.idempotencyKey, 80) || generateId_('idk');
  var answersMap = (payload && payload.answers && typeof payload.answers === 'object') ? payload.answers : {};

  return withScriptLock_(function () {
    var quiz = readAllRecords_('Quizzes').filter(function (q) { return String(q.quizId) === quizId; })[0];
    if (!quiz) throw new Error('Quiz not found.');
    if (String(quiz.status) !== 'LIVE') throw new Error('Quiz is no longer accepting submissions.');
    if (quiz.endTime && new Date(quiz.endTime).getTime() + 15000 < Date.now()) {
      throw new Error('Submission window has closed.');
    }

    var allSubs = readAllRecords_('QuizSubmissions');
    var sameKey = allSubs.filter(function (s) {
      return String(s.idempotencyKey) === idempotencyKey && String(s.studentId) === ctx.userId;
    })[0];
    if (sameKey) {
      return {
        submissionId: String(sameKey.submissionId),
        duplicate: true,
        score: String(quiz.showImmediateFeedback) === 'true' ? Number(sameKey.score) : null,
        maxScore: Number(sameKey.maxScore),
        message: 'Submission already received.'
      };
    }

    var prior = allSubs.some(function (s) {
      return String(s.quizId) === quizId && String(s.studentId) === ctx.userId;
    });
    if (prior && String(quiz.allowRetake) !== 'true') {
      throw new Error('You have already submitted this quiz.');
    }

    var questions = readAllRecords_('Questions').filter(function (q) { return String(q.quizId) === quizId; });
    var neg = Number(quiz.negativeMarks || 0);
    var totalScore = 0;
    var maxScore = 0;
    var submissionId = generateId_('sub');
    var answerRows = [];
    var feedback = [];

    questions.forEach(function (q) {
      var qId = String(q.questionId);
      var opts = JSON.parse(String(q.optionsJson || '[]'));
      var correctOpt = unsanitizeCell_(q.correctOption);
      var qMarks = Number(q.marks || quiz.marksPerQuestion || 1);
      maxScore += qMarks;

      var selected = answersMap[qId] !== undefined ? cleanText_(answersMap[qId], 300) : '';
      if (selected && opts.indexOf(selected) === -1) {
        throw new Error('Invalid option submitted for question ' + qId);
      }

      var isCorrect = selected !== '' && selected === correctOpt;
      var awarded = 0;
      if (isCorrect) {
        awarded = qMarks;
      } else if (selected !== '' && neg > 0) {
        awarded = -neg;
      }
      totalScore += awarded;

      answerRows.push({
        answerId: generateId_('ans'),
        submissionId: submissionId,
        questionId: qId,
        selectedOption: selected,
        isCorrect: isCorrect ? 'true' : 'false',
        awardedMarks: awarded
      });

      if (String(quiz.showImmediateFeedback) === 'true') {
        feedback.push({
          questionId: qId,
          selectedOption: selected,
          correctOption: correctOpt,
          isCorrect: isCorrect,
          awardedMarks: awarded
        });
      }
    });

    appendRecord_('QuizSubmissions', {
      submissionId: submissionId,
      quizId: quizId,
      studentId: ctx.userId,
      rollNumber: ctx.rollNumber,
      studentName: ctx.fullName,
      submittedAt: nowIso_(),
      status: 'SUBMITTED',
      score: totalScore,
      maxScore: maxScore,
      idempotencyKey: idempotencyKey
    });

    appendRecordsBatch_('QuizAnswers', answerRows);

    var showNow = String(quiz.showImmediateFeedback) === 'true';
    return {
      submissionId: submissionId,
      duplicate: false,
      showImmediateFeedback: showNow,
      score: showNow ? totalScore : null,
      maxScore: maxScore,
      feedback: showNow ? feedback : [],
      message: showNow ? 'Quiz submitted and graded!' : 'Quiz submitted! Results will be visible once the Admin closes the quiz.'
    };
  });
}

function getQuizSubmissions_(ctx, payload) {
  if (ctx.role !== ROLES.ADMIN && ctx.role !== ROLES.VIEWER) {
    throw new Error('FORBIDDEN');
  }
  var quizId = cleanText_(payload && payload.quizId, 60);
  var subs = readAllRecords_('QuizSubmissions')
    .filter(function (s) { return !quizId || String(s.quizId) === quizId; })
    .sort(function (a, b) { return String(b.submittedAt).localeCompare(String(a.submittedAt)); })
    .map(function (s) {
      return {
        submissionId: String(s.submissionId),
        quizId: String(s.quizId),
        studentId: String(s.studentId),
        rollNumber: unsanitizeCell_(s.rollNumber),
        studentName: unsanitizeCell_(s.studentName),
        submittedAt: String(s.submittedAt),
        score: Number(s.score || 0),
        maxScore: Number(s.maxScore || 0)
      };
    });
  return { submissions: subs };
}
