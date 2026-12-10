import React, { useEffect, useState } from 'react';
import { callApi } from '../api';

function csvEscape(v) {
  let s = String(v === null || v === undefined ? '' : v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

function downloadCsvFile(filename, headers, bodyRows) {
  const lines = [headers.map(csvEscape).join(',')].concat(
    bodyRows.map((row) => row.map(csvEscape).join(','))
  );
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage({ token, role, settings, quizzes = [], notify, onSettingsSaved }) {
  const isAdmin = role === 'ADMIN';
  const todayStr = new Date().toISOString().slice(0, 10);

  // Attendance Report state
  const [fromDate, setFromDate] = useState(todayStr);
  const [toDate, setToDate] = useState(todayStr);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [rows, setRows] = useState([]);
  const [attSummary, setAttSummary] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Quiz Report state
  const [quizList, setQuizList] = useState(quizzes);
  const [selectedQuizId, setSelectedQuizId] = useState(quizzes[0]?.quizId || '');
  const [quizReport, setQuizReport] = useState(null);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [exportingQuizPdf, setExportingQuizPdf] = useState(false);

  // Settings state
  const [opts, setOpts] = useState({
    viewerCanSeeStudentNames: settings?.viewerCanSeeStudentNames !== 'false',
    viewerCanSeeWhatsapp: settings?.viewerCanSeeWhatsapp === 'true',
    allowManualQrFallback: settings?.allowManualQrFallback !== 'false'
  });

  useEffect(() => {
    if (quizzes && quizzes.length > 0) {
      setQuizList(quizzes);
      if (!selectedQuizId) setSelectedQuizId(quizzes[0].quizId);
    } else {
      callApi('apiListQuizzes', token)
        .then((list) => {
          setQuizList(list || []);
          if (list && list.length > 0 && !selectedQuizId) setSelectedQuizId(list[0].quizId);
        })
        .catch(() => {});
    }
  }, [quizzes]);

  const filteredRows = statusFilter === 'ALL'
    ? rows
    : rows.filter((r) => r.status === statusFilter);

  const loadReport = (f = fromDate, t = toDate) => {
    setLoading(true);
    callApi('apiGetAttendanceReport', token, { fromDate: f, toDate: t })
      .then((r) => {
        setRows(r.rows || []);
        setAttSummary(r.summary || null);
        setLoaded(true);
      })
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setLoading(false));
  };

  const exportAttendanceCsv = () => {
    if (filteredRows.length === 0) { notify('Load a report first.', 'info'); return; }
    downloadCsvFile(
      `attendance-report-${fromDate || 'all'}.csv`,
      ['S.No', 'Date', 'Roll Number', 'Student Name', 'Status', 'Method', 'Time'],
      filteredRows.map((r, i) => [
        i + 1,
        r.date,
        r.rollNumber,
        r.studentName,
        r.status,
        r.source,
        r.timestamp ? new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'
      ])
    );
  };

  const exportAttendancePdf = async () => {
    if (filteredRows.length === 0) { notify('Load a report first.', 'info'); return; }
    setExporting(true);
    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable')
      ]);
      const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const rangeLabel = fromDate && fromDate === toDate
        ? fromDate
        : (fromDate || toDate ? `${fromDate || 'Start'} to ${toDate || 'Today'}` : 'All Recorded Dates');

      const presentCount = filteredRows.filter((r) => r.status === 'PRESENT').length;
      const absentCount = filteredRows.filter((r) => r.status === 'ABSENT').length;

      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42);
      doc.text('Student Activity Portal — Attendance Register', 40, 44);

      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text(`Date: ${rangeLabel}   |   Sorted by: Roll No (Serial)   |   Generated: ${new Date().toLocaleString()}`, 40, 62);

      // Summary banner
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(40, 74, 515, 32, 6, 6, 'F');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `Total Entries: ${filteredRows.length}      |      Present: ${presentCount}      |      Absent: ${absentCount}`,
        54,
        94
      );

      autoTable(doc, {
        startY: 118,
        head: [['S.No', 'Date', 'Roll No', 'Student Name', 'Status', 'Method', 'Time']],
        body: filteredRows.map((r, idx) => [
          idx + 1,
          r.date,
          r.rollNumber,
          r.studentName,
          r.status,
          r.source || '—',
          r.timestamp ? new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'
        ]),
        styles: { fontSize: 9, cellPadding: 5 },
        headStyles: { fillColor: [29, 78, 216], textColor: 255, fontStyle: 'bold' },
        didParseCell: (data) => {
          if (data.section === 'body') {
            const statusVal = data.row.raw[4];
            if (statusVal === 'ABSENT') {
              data.cell.styles.fillColor = [255, 241, 242];
              if (data.column.index === 4) {
                data.cell.styles.textColor = [190, 18, 60];
                data.cell.styles.fontStyle = 'bold';
              }
            } else if (data.column.index === 4 && statusVal === 'PRESENT') {
              data.cell.styles.textColor = [4, 120, 87];
              data.cell.styles.fontStyle = 'bold';
            }
          }
        }
      });

      const fileTag = fromDate && fromDate === toDate ? fromDate : new Date().toISOString().slice(0, 10);
      doc.save(`attendance-register-${fileTag}.pdf`);
    } finally {
      setExporting(false);
    }
  };

  // Quiz Report handlers
  const loadQuizReport = (qId = selectedQuizId) => {
    if (!qId) { notify('Please select a quiz first.', 'info'); return; }
    setLoadingQuiz(true);
    callApi('apiGetQuizReport', token, { quizId: qId })
      .then((res) => setQuizReport(res))
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setLoadingQuiz(false));
  };

  const exportQuizCsv = () => {
    if (!quizReport || quizReport.rows.length === 0) { notify('Load a quiz report first.', 'info'); return; }
    const safeTitle = String(quizReport.quiz.title || 'quiz').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    downloadCsvFile(
      `quiz-report-${safeTitle}.csv`,
      ['S.No', 'Roll Number', 'Student Name', 'Status', 'Score', 'Max Score', 'Percentage', 'Submitted At'],
      quizReport.rows.map((r, i) => [
        i + 1,
        r.rollNumber,
        r.studentName,
        r.status,
        r.score === null ? '—' : r.score,
        r.maxScore,
        r.percentage === null ? '—' : `${r.percentage}%`,
        r.submittedAt ? new Date(r.submittedAt).toLocaleString() : '—'
      ])
    );
  };

  const exportQuizPdf = async () => {
    if (!quizReport || quizReport.rows.length === 0) { notify('Load a quiz report first.', 'info'); return; }
    setExportingQuizPdf(true);
    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable')
      ]);
      const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const { quiz, summary } = quizReport;

      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42);
      doc.text(`Quiz Performance Report — ${quiz.title}`, 40, 44);

      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text(`Status: ${quiz.status}   |   Questions: ${quiz.questionCount}   |   Max Marks: ${quiz.maxScore}   |   Generated: ${new Date().toLocaleString()}`, 40, 62);

      doc.setFillColor(239, 246, 255);
      doc.roundedRect(40, 74, 515, 34, 6, 6, 'F');
      doc.setFontSize(10);
      doc.setTextColor(30, 64, 175);
      doc.text(
        `Students: ${summary.totalStudents}   |   Attempted: ${summary.attemptedCount}   |   Not Attempted: ${summary.notAttemptedCount}   |   Avg: ${summary.avgScore}/${summary.maxScore}   |   Highest: ${summary.highestScore}`,
        50,
        95
      );

      autoTable(doc, {
        startY: 120,
        head: [['S.No', 'Roll No', 'Student Name', 'Status', 'Score', 'Percent', 'Submitted']],
        body: quizReport.rows.map((r, idx) => [
          idx + 1,
          r.rollNumber,
          r.studentName,
          r.status,
          r.score === null ? '—' : `${r.score} / ${r.maxScore}`,
          r.percentage === null ? '—' : `${r.percentage}%`,
          r.submittedAt ? new Date(r.submittedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '—'
        ]),
        styles: { fontSize: 9, cellPadding: 5 },
        headStyles: { fillColor: [29, 78, 216], textColor: 255, fontStyle: 'bold' },
        didParseCell: (data) => {
          if (data.section === 'body') {
            const st = data.row.raw[3];
            if (st === 'NOT ATTEMPTED') {
              data.cell.styles.fillColor = [255, 241, 242];
              if (data.column.index === 3) {
                data.cell.styles.textColor = [190, 18, 60];
                data.cell.styles.fontStyle = 'bold';
              }
            } else if (data.column.index === 3 && st === 'SUBMITTED') {
              data.cell.styles.textColor = [4, 120, 87];
              data.cell.styles.fontStyle = 'bold';
            }
          }
        }
      });

      const safeTitle = String(quiz.title || 'quiz').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
      doc.save(`quiz-report-${safeTitle}.pdf`);
    } finally {
      setExportingQuizPdf(false);
    }
  };

  const saveSettings = () => {
    callApi('apiUpdateSettings', token, opts)
      .then(() => { notify('Settings saved.', 'success'); onSettingsSaved(); })
      .catch((e) => notify(e.message, 'error'));
  };

  return (
    <>
      {/* 1. ATTENDANCE REPORT CARD */}
      <div className="max-card">
        <div className="flex-between" style={{ marginBottom: 12 }}>
          <div>
            <div className="kpi-label">Roll-No Serial Register</div>
            <h3 style={{ margin: '2px 0 0' }}>Attendance Report — Present & Absent (PDF & CSV)</h3>
          </div>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => { setFromDate(''); setToDate(''); loadReport('', ''); }}>
            Show All Dates
          </button>
        </div>
        <div className="form-grid">
          <div className="field"><label>From Date</label><input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></div>
          <div className="field"><label>To Date</label><input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} /></div>
          <div className="field">
            <label>Filter</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All (Present + Absent)</option>
              <option value="PRESENT">Present Only</option>
              <option value="ABSENT">Absent Only</option>
            </select>
          </div>
          <div className="flex-gap" style={{ alignItems: 'flex-end', marginBottom: 11 }}>
            <button type="button" className="btn btn-primary" disabled={loading} onClick={() => loadReport()}>{loading ? 'Loading...' : 'Load Report'}</button>
            <button type="button" className="btn btn-success" disabled={exporting} onClick={exportAttendancePdf}>{exporting ? 'Building PDF...' : 'Download PDF'}</button>
            <button type="button" className="btn btn-soft" onClick={exportAttendanceCsv}>CSV</button>
          </div>
        </div>

        {attSummary && loaded && (
          <div className="flex-gap" style={{ marginBottom: 12 }}>
            <span className="badge badge-draft">Total Students: {attSummary.totalStudents}</span>
            <span className="badge badge-live">Present: {attSummary.presentCount}</span>
            <span className="badge badge-closed">Absent: {attSummary.absentCount}</span>
          </div>
        )}

        {!loaded ? <p className="muted">Select a date (default: Today) and click Load Report for the complete Roll-No serial Present/Absent register.</p> : filteredRows.length === 0 ? <p className="muted">No records in selected filter.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>S.No</th><th>Date</th><th>Roll No</th><th>Student</th><th>Status</th><th>Method</th><th>Time</th></tr></thead>
              <tbody>
                {filteredRows.map((x, i) => (
                  <tr key={`${x.date}-${x.rollNumber}-${i}`}>
                    <td>{i + 1}</td>
                    <td>{x.date}</td>
                    <td className="mono"><strong>{x.rollNumber}</strong></td>
                    <td>{x.studentName}</td>
                    <td>
                      <span className={`badge ${x.status === 'PRESENT' ? 'badge-live' : 'badge-closed'}`}>{x.status}</span>
                    </td>
                    <td>{x.source}</td>
                    <td>{x.timestamp ? new Date(x.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2. QUIZ REPORT CARD */}
      <div className="max-card">
        <div className="flex-between" style={{ marginBottom: 12 }}>
          <div>
            <div className="kpi-label">Assessment Analytics</div>
            <h3 style={{ margin: '2px 0 0' }}>Quiz Report (PDF & CSV)</h3>
          </div>
        </div>
        <div className="form-grid">
          <div className="field">
            <label>Select Quiz</label>
            <select value={selectedQuizId} onChange={(e) => setSelectedQuizId(e.target.value)}>
              {quizList.length === 0 && <option value="">No quizzes found</option>}
              {quizList.map((q) => (
                <option key={q.quizId} value={q.quizId}>{q.title} ({q.status})</option>
              ))}
            </select>
          </div>
          <div className="flex-gap" style={{ alignItems: 'flex-end', marginBottom: 11 }}>
            <button type="button" className="btn btn-primary" disabled={loadingQuiz || !selectedQuizId} onClick={() => loadQuizReport()}>
              {loadingQuiz ? 'Loading...' : 'Load Quiz Report'}
            </button>
            <button type="button" className="btn btn-success" disabled={exportingQuizPdf || !quizReport} onClick={exportQuizPdf}>
              {exportingQuizPdf ? 'Building PDF...' : 'Download Quiz PDF'}
            </button>
            <button type="button" className="btn btn-soft" disabled={!quizReport} onClick={exportQuizCsv}>
              Quiz CSV
            </button>
          </div>
        </div>

        {quizReport && (
          <>
            <div className="flex-gap" style={{ marginBottom: 12 }}>
              <span className="badge badge-draft">Students: {quizReport.summary.totalStudents}</span>
              <span className="badge badge-live">Attempted: {quizReport.summary.attemptedCount}</span>
              <span className="badge badge-closed">Not Attempted: {quizReport.summary.notAttemptedCount}</span>
              <span className="badge badge-viewer">Avg: {quizReport.summary.avgScore} / {quizReport.summary.maxScore}</span>
              <span className="badge badge-admin">Highest: {quizReport.summary.highestScore}</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>S.No</th><th>Roll No</th><th>Student</th><th>Status</th><th>Score</th><th>Percent</th><th>Submitted</th></tr></thead>
                <tbody>
                  {quizReport.rows.map((r, i) => (
                    <tr key={`${r.rollNumber}-${i}`}>
                      <td>{i + 1}</td>
                      <td className="mono"><strong>{r.rollNumber}</strong></td>
                      <td>{r.studentName}</td>
                      <td>
                        <span className={`badge ${r.status === 'SUBMITTED' ? 'badge-live' : 'badge-closed'}`}>{r.status}</span>
                      </td>
                      <td><strong>{r.score === null ? '—' : `${r.score} / ${r.maxScore}`}</strong></td>
                      <td>{r.percentage === null ? '—' : `${r.percentage}%`}</td>
                      <td>{r.submittedAt ? new Date(r.submittedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* 3. ADMIN SETTINGS CARD */}
      {isAdmin && (
        <div className="max-card max-card-amber">
          <div className="kpi-label">Governance</div>
          <h3 style={{ margin: '2px 0 12px' }}>Privacy & Portal Settings</h3>
          <div className="field"><label><input type="checkbox" checked={opts.viewerCanSeeStudentNames} onChange={(e) => setOpts({ ...opts, viewerCanSeeStudentNames: e.target.checked })} /> Allow Viewers to see student full names</label></div>
          <div className="field"><label><input type="checkbox" checked={opts.viewerCanSeeWhatsapp} onChange={(e) => setOpts({ ...opts, viewerCanSeeWhatsapp: e.target.checked })} /> Allow Viewers to see student WhatsApp numbers</label></div>
          <div className="field"><label><input type="checkbox" checked={opts.allowManualQrFallback} onChange={(e) => setOpts({ ...opts, allowManualQrFallback: e.target.checked })} /> Allow 4-digit manual attendance entry</label></div>
          <button type="button" className="btn btn-primary" onClick={saveSettings}>Save Settings</button>
        </div>
      )}
    </>
  );
}
