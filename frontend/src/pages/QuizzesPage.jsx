import React, { useEffect, useRef, useState } from 'react';
import { callApi } from '../api';

async function downloadQuizResultPdf(result) {
  // Dynamic import keeps jsPDF (~500KB) out of initial page load!
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ]);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(`Quiz Result Sheet — ${result.quizTitle}`, 40, 44);
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Student: ${result.studentName} (${result.rollNumber})`, 40, 64);
  doc.text(`Submitted: ${new Date(result.submittedAt).toLocaleString()}`, 40, 78);

  doc.setFillColor(239, 246, 255);
  doc.roundedRect(40, 92, 515, 42, 6, 6, 'F');
  doc.setFontSize(11);
  doc.setTextColor(30, 64, 175);
  doc.text(
    `Score: ${result.score} / ${result.maxScore}     |     Correct: ${result.correctCount}     |     Wrong: ${result.wrongCount}     |     Skipped: ${result.unansweredCount}`,
    54,
    117
  );

  autoTable(doc, {
    startY: 148,
    head: [['Q#', 'Question', 'Your Answer', 'Correct Answer', 'Result', 'Marks']],
    body: result.items.map((item) => [
      `Q${item.number}`,
      item.questionText,
      item.selectedOption,
      item.correctOption,
      item.status,
      `${item.awardedMarks} / ${item.maxMarks}`
    ]),
    styles: { fontSize: 8.5, cellPadding: 5, overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 28 },
      1: { cellWidth: 165 },
      2: { cellWidth: 100 },
      3: { cellWidth: 100 },
      4: { cellWidth: 55 },
      5: { cellWidth: 48 }
    },
    headStyles: { fillColor: [29, 78, 216], textColor: 255, fontStyle: 'bold' },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        const val = data.cell.raw;
        if (val === 'Correct') data.cell.styles.textColor = [4, 120, 87];
        else if (val === 'Wrong') data.cell.styles.textColor = [190, 18, 60];
        else data.cell.styles.textColor = [100, 116, 139];
      }
    }
  });

  const safeTitle = String(result.quizTitle || 'quiz').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  doc.save(`${safeTitle}-result-${result.rollNumber}.pdf`);
}

function AddQuestionForm({ token, quizId, notify, onSaved }) {
  const [text, setText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correct, setCorrect] = useState('A');
  const [saving, setSaving] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    const map = { A: optA.trim(), B: optB.trim(), C: optC.trim(), D: optD.trim() };
    const options = [map.A, map.B, map.C, map.D].filter(Boolean);
    setSaving(true);
    callApi('apiAddQuizQuestions', token, {
      quizId,
      questions: [{ questionText: text.trim(), options, correctOption: map[correct] }]
    })
      .then(() => { notify('Question added!', 'success'); onSaved(); })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setSaving(false));
  };

  return (
    <form onSubmit={submit}>
      <div className="field"><label>Question</label><textarea value={text} onChange={(e) => setText(e.target.value)} required /></div>
      <div className="field"><label>Option A</label><input type="text" value={optA} onChange={(e) => setOptA(e.target.value)} required /></div>
      <div className="field"><label>Option B</label><input type="text" value={optB} onChange={(e) => setOptB(e.target.value)} required /></div>
      <div className="field"><label>Option C</label><input type="text" value={optC} onChange={(e) => setOptC(e.target.value)} /></div>
      <div className="field"><label>Option D</label><input type="text" value={optD} onChange={(e) => setOptD(e.target.value)} /></div>
      <div className="field">
        <label>Correct Option</label>
        <select value={correct} onChange={(e) => setCorrect(e.target.value)}>
          <option value="A">Option A</option>
          <option value="B">Option B</option>
          <option value="C">Option C</option>
          <option value="D">Option D</option>
        </select>
      </div>
      <button type="submit" className="btn btn-primary" disabled={saving} style={{ width: '100%' }}>
        {saving ? 'Saving...' : 'Save Question'}
      </button>
    </form>
  );
}

export default function QuizzesPage({ token, role, initialList, onListChange, notify, openModal }) {
  const isAdmin = role === 'ADMIN';
  const isStudent = role === 'STUDENT';
  const [list, setList] = useState(initialList || null);
  const [draft, setDraft] = useState({ title: '', instructions: '', durationMinutes: 15, marksPerQuestion: 1, negativeMarks: 0, showImmediateFeedback: false, allowRetake: false });
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [loadingPdfId, setLoadingPdfId] = useState('');
  const idempRef = useRef('');

  useEffect(() => {
    if (initialList) setList(initialList);
  }, [initialList]);

  const load = () => {
    callApi('apiListQuizzes', token)
      .then((res) => {
        setList(res);
        if (onListChange) onListChange(res);
      })
      .catch((e) => notify(e.message, 'error'));
  };

  useEffect(() => { if (!initialList) load(); }, []);

  useEffect(() => {
    if (!attempt) return;
    if (secondsLeft <= 0) {
      submitAttempt(true);
      return;
    }
    const id = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [attempt, secondsLeft]);

  const handleCreateDraft = (e) => {
    e.preventDefault();
    callApi('apiCreateQuizDraft', token, draft)
      .then(() => {
        notify('Quiz draft saved!', 'success');
        setDraft({ title: '', instructions: '', durationMinutes: 15, marksPerQuestion: 1, negativeMarks: 0, showImmediateFeedback: false, allowRetake: false });
        load();
      })
      .catch((err) => notify(err.message, 'error'));
  };

  const changeStatus = (quizId, status) => {
    if (!window.confirm(`Change quiz status to ${status}?`)) return;
    callApi('apiUpdateQuizStatus', token, { quizId, status })
      .then(() => { notify(`Quiz updated to ${status}`, 'success'); load(); })
      .catch((err) => notify(err.message, 'error'));
  };

  const handleDeleteQuiz = (q) => {
    if (!window.confirm(`Delete "${q.title}" permanently? This will also delete all its questions and submissions.`)) return;
    callApi('apiDeleteQuiz', token, { quizId: q.quizId })
      .then(() => { notify('Quiz deleted.', 'info'); load(); })
      .catch((err) => notify(err.message, 'error'));
  };

  const viewResults = (q) => {
    callApi('apiGetQuizSubmissions', token, { quizId: q.quizId })
      .then((r) => openModal({
        title: `Results — ${q.title}`,
        content: r.submissions.length === 0 ? <p className="muted">No submissions yet.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Roll No</th><th>Student</th><th>Score</th><th>Submitted</th></tr></thead>
              <tbody>
                {r.submissions.map((s) => (
                  <tr key={s.submissionId}>
                    <td className="mono">{s.rollNumber}</td>
                    <td>{s.studentName}</td>
                    <td><strong>{s.score}/{s.maxScore}</strong></td>
                    <td>{new Date(s.submittedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }))
      .catch((err) => notify(err.message, 'error'));
  };

  const openStudentResultSheet = (quizId, autoPdf = false) => {
    setLoadingPdfId(quizId);
    callApi('apiGetMyQuizResult', token, { quizId })
      .then(async (res) => {
        if (autoPdf) {
          await downloadQuizResultPdf(res);
          notify('Result PDF downloaded!', 'success');
          return;
        }
        openModal({
          title: `Result — ${res.quizTitle}`,
          content: (
            <div>
              <div className="brutal-item" style={{ marginBottom: 12 }}>
                <div className="flex-between">
                  <div>
                    <strong>Score: {res.score} / {res.maxScore}</strong>
                    <div className="muted">Correct: {res.correctCount} • Wrong: {res.wrongCount} • Skipped: {res.unansweredCount}</div>
                  </div>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => downloadQuizResultPdf(res)}>
                    Download PDF
                  </button>
                </div>
              </div>
              {res.items.map((item) => (
                <div className="brutal-item" key={item.number}>
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>Q{item.number}. {item.questionText}</div>
                  <div className="muted">Your Answer: <strong>{item.selectedOption}</strong></div>
                  <div className="muted">Correct Answer: <strong>{item.correctOption}</strong></div>
                  <div style={{ marginTop: 4 }}>
                    <span className={`badge ${item.status === 'Correct' ? 'badge-live' : item.status === 'Wrong' ? 'badge-closed' : 'badge-draft'}`}>
                      {item.status} ({item.awardedMarks}/{item.maxMarks})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )
        });
      })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoadingPdfId(''));
  };

  const startAttempt = (quizId) => {
    callApi('apiGetQuizForAttempt', token, { quizId })
      .then((q) => {
        idempRef.current = `idk_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
        setAnswers({});
        setSecondsLeft(q.durationMinutes * 60);
        setAttempt(q);
      })
      .catch((err) => notify(err.message, 'error'));
  };

  const submitAttempt = (isAuto = false) => {
    if (!attempt || submitting) return;
    if (!isAuto && !window.confirm('Submit your final answers?')) return;
    setSubmitting(true);
    callApi('apiSubmitQuiz', token, {
      quizId: attempt.quizId,
      idempotencyKey: idempRef.current,
      answers
    })
      .then((res) => {
        notify(isAuto ? 'Time up! Quiz auto-submitted.' : res.message, 'success');
        if (res.showImmediateFeedback) {
          const submittedQuizId = attempt.quizId;
          openModal({
            title: 'Quiz Result',
            content: (
              <div>
                <p>Your Score: <strong>{res.score} / {res.maxScore}</strong></p>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => openStudentResultSheet(submittedQuizId, true)}>
                  Download Result PDF
                </button>
              </div>
            )
          });
        }
        setAttempt(null);
        load();
      })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setSubmitting(false));
  };

  if (attempt) {
    const mins = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;
    return (
      <div className="brutal-card">
        <div className="flex-between" style={{ marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0 }}>{attempt.title}</h3>
            <p className="muted" style={{ margin: '4px 0 0' }}>{attempt.instructions}</p>
          </div>
          <span className="badge badge-paused" style={{ fontSize: '0.95rem' }}>
            Time Left: {mins}:{secs < 10 ? `0${secs}` : secs}
          </span>
        </div>
        {attempt.questions.map((q, i) => (
          <div className="brutal-item" key={q.questionId}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>
              Q{i + 1}. {q.questionText} <span className="muted">({q.marks} marks)</span>
            </div>
            {q.options.map((opt) => (
              <label key={opt} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', cursor: 'pointer' }}>
                <input
                  type="radio"
                  name={q.questionId}
                  checked={answers[q.questionId] === opt}
                  onChange={() => setAnswers({ ...answers, [q.questionId]: opt })}
                />
                {opt}
              </label>
            ))}
          </div>
        ))}
        <button type="button" className="btn btn-primary" disabled={submitting} onClick={() => submitAttempt(false)}>
          {submitting ? 'Submitting...' : 'Submit Quiz'}
        </button>
      </div>
    );
  }

  return (
    <>
      {isAdmin && (
        <div className="brutal-card">
          <h3 style={{ marginTop: 0 }}>Create Quiz Draft</h3>
          <form onSubmit={handleCreateDraft}>
            <div className="form-grid">
              <div className="field"><label>Title</label><input type="text" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required placeholder="Week 1 Assessment" /></div>
              <div className="field"><label>Duration (Min)</label><input type="number" min="1" max="240" value={draft.durationMinutes} onChange={(e) => setDraft({ ...draft, durationMinutes: Number(e.target.value) })} /></div>
              <div className="field"><label>Marks / Q</label><input type="number" step="0.5" min="0.5" value={draft.marksPerQuestion} onChange={(e) => setDraft({ ...draft, marksPerQuestion: Number(e.target.value) })} /></div>
              <div className="field"><label>Negative Marks</label><input type="number" step="0.25" min="0" value={draft.negativeMarks} onChange={(e) => setDraft({ ...draft, negativeMarks: Number(e.target.value) })} /></div>
            </div>
            <div className="field"><label>Instructions</label><textarea value={draft.instructions} onChange={(e) => setDraft({ ...draft, instructions: e.target.value })} placeholder="Read carefully." /></div>
            <div className="flex-gap" style={{ marginBottom: 12 }}>
              <label><input type="checkbox" checked={draft.showImmediateFeedback} onChange={(e) => setDraft({ ...draft, showImmediateFeedback: e.target.checked })} /> Immediate score & feedback</label>
              <label><input type="checkbox" checked={draft.allowRetake} onChange={(e) => setDraft({ ...draft, allowRetake: e.target.checked })} /> Allow retakes</label>
            </div>
            <button type="submit" className="btn btn-primary">Save as Draft</button>
          </form>
        </div>
      )}

      <div className="brutal-card">
        <h3 style={{ marginTop: 0 }}>Quizzes</h3>
        {!list ? <p className="muted">Loading quizzes...</p> : list.length === 0 ? <p className="muted">No quizzes available yet.</p> : (
          list.map((q) => {
            const canSeeResult = q.attempted && (q.status === 'CLOSED' || q.showImmediateFeedback);
            return (
              <div className="brutal-item" key={q.quizId}>
                <div className="flex-between">
                  <div>
                    <strong>{q.title}</strong> <span className={`badge badge-${q.status.toLowerCase()}`}>{q.status}</span>
                    <div className="muted">{q.questionCount} questions • {q.durationMinutes} min • {q.marksPerQuestion} marks/Q{isAdmin ? ` • ${q.submissionCount} submissions` : ''}</div>
                  </div>
                  <div className="flex-gap">
                    {isAdmin && (
                      <>
                        <button type="button" className="btn btn-soft btn-sm" onClick={() => openModal({
                          title: `Add MCQ — ${q.title}`,
                          content: <AddQuestionForm token={token} quizId={q.quizId} notify={notify} onSaved={() => { openModal(null); load(); }} />
                        })}>+ Questions</button>
                        {q.status !== 'LIVE' && <button type="button" className="btn btn-success btn-sm" onClick={() => changeStatus(q.quizId, 'LIVE')}>Publish</button>}
                        {q.status === 'LIVE' && <button type="button" className="btn btn-soft btn-sm" onClick={() => changeStatus(q.quizId, 'PAUSED')}>Pause</button>}
                        {q.status !== 'CLOSED' && <button type="button" className="btn btn-soft btn-sm" onClick={() => changeStatus(q.quizId, 'CLOSED')}>Close</button>}
                        <button type="button" className="btn btn-soft btn-sm" onClick={() => viewResults(q)}>Results</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDeleteQuiz(q)}>Delete</button>
                      </>
                    )}
                    {role === 'VIEWER' && <button type="button" className="btn btn-soft btn-sm" onClick={() => viewResults(q)}>Results</button>}
                    {isStudent && q.status === 'LIVE' && (q.canAttempt ?? (!q.attempted || q.allowRetake)) && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => startAttempt(q.quizId)}>
                        {q.attempted ? 'Retake Quiz' : 'Start Quiz'}
                      </button>
                    )}
                    {isStudent && q.attempted && (
                      <>
                        <span className="badge badge-live">
                          Submitted{canSeeResult ? ` (${q.myScore}/${q.myMaxScore})` : ''}
                        </span>
                        {canSeeResult && (
                          <>
                            <button type="button" className="btn btn-soft btn-sm" disabled={loadingPdfId === q.quizId} onClick={() => openStudentResultSheet(q.quizId, false)}>
                              View Answers
                            </button>
                            <button type="button" className="btn btn-primary btn-sm" disabled={loadingPdfId === q.quizId} onClick={() => openStudentResultSheet(q.quizId, true)}>
                              {loadingPdfId === q.quizId ? 'Preparing...' : 'Result PDF'}
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
