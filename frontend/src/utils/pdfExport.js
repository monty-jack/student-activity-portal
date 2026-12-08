import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export function downloadAttendancePdf(rows, fromDate, toDate) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const rangeLabel = fromDate || toDate
    ? `${fromDate || 'Start'} to ${toDate || 'Today'}`
    : 'All Recorded Dates';

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Student Activity Portal — Attendance Report', 40, 44);

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date Range: ${rangeLabel}   |   Total Records: ${rows.length}`, 40, 62);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 40, 76);

  autoTable(doc, {
    startY: 92,
    head: [['#', 'Date', 'Roll No', 'Student Name', 'Status', 'Method', 'Time']],
    body: rows.map((r, idx) => [
      idx + 1,
      r.date,
      r.rollNumber,
      r.studentName,
      r.status,
      r.source,
      r.timestamp ? new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
    ]),
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [241, 245, 249] }
  });

  const fileTag = fromDate && fromDate === toDate ? fromDate : new Date().toISOString().slice(0, 10);
  doc.save(`attendance-report-${fileTag}.pdf`);
}

export function downloadQuizResultPdf(result) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(`Quiz Result Sheet — ${result.quizTitle}`, 40, 44);

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Student: ${result.studentName} (${result.rollNumber})`, 40, 64);
  doc.text(`Submitted: ${new Date(result.submittedAt).toLocaleString()}`, 40, 78);

  // Summary Box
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
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        const val = data.cell.raw;
        if (val === 'Correct') data.cell.styles.textColor = [5, 150, 105];
        else if (val === 'Wrong') data.cell.styles.textColor = [220, 38, 38];
        else data.cell.styles.textColor = [100, 116, 139];
      }
    }
  });

  const safeTitle = String(result.quizTitle || 'quiz').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  doc.save(`${safeTitle}-result-${result.rollNumber}.pdf`);
}
