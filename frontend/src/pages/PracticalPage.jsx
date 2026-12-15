import React, { useEffect, useMemo, useState } from 'react';
import { callApi } from '../api';

export default function PracticalPage({ token, role, initialList, onListChange, notify }) {
  const isAdmin = role === 'ADMIN';
  const todayStr = new Date().toISOString().slice(0, 10);

  const [list, setList] = useState(initialList || null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [form, setForm] = useState({
    date: todayStr,
    topic: '',
    difficulty: 'MEDIUM',
    title: '',
    description: '',
    codeSnippet: ''
  });

  useEffect(() => {
    if (initialList) setList(initialList);
  }, [initialList]);

  const load = () => {
    setLoading(true);
    callApi('apiListPracticalQuestions', token)
      .then((res) => {
        setList(res || []);
        if (onListChange) onListChange(res || []);
      })
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!initialList) load();
  }, []);

  const topics = useMemo(() => {
    const set = new Set();
    (list || []).forEach((q) => { if (q.topic) set.add(q.topic); });
    return Array.from(set).sort();
  }, [list]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (list || []).filter((item) => {
      if (topicFilter !== 'ALL' && item.topic !== topicFilter) return false;
      if (!q) return true;
      return (
        String(item.title || '').toLowerCase().includes(q) ||
        String(item.description || '').toLowerCase().includes(q) ||
        String(item.topic || '').toLowerCase().includes(q) ||
        String(item.date || '').toLowerCase().includes(q)
      );
    });
  }, [list, search, topicFilter]);

  const handleCreate = (e) => {
    e.preventDefault();
    setSaving(true);
    callApi('apiCreatePracticalQuestion', token, {
      date: form.date || todayStr,
      topic: form.topic.trim() || 'General',
      difficulty: form.difficulty,
      title: form.title.trim(),
      description: form.description.trim(),
      codeSnippet: form.codeSnippet.trim()
    })
      .then((created) => {
        const next = [created, ...(list || [])];
        setList(next);
        if (onListChange) onListChange(next);
        setForm({ date: todayStr, topic: form.topic, difficulty: 'MEDIUM', title: '', description: '', codeSnippet: '' });
        notify('Practical question added to bank!', 'success');
      })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setSaving(false));
  };

  const handleDelete = (item) => {
    if (!window.confirm(`Delete practical question "${item.title}"?`)) return;
    callApi('apiDeletePracticalQuestion', token, { questionId: item.questionId })
      .then(() => {
        const next = (list || []).filter((x) => x.questionId !== item.questionId);
        setList(next);
        if (onListChange) onListChange(next);
        notify('Practical question deleted.', 'info');
      })
      .catch((err) => notify(err.message, 'error'));
  };

  const copyText = (text) => {
    if (!navigator.clipboard) {
      notify('Copy not supported in this browser.', 'info');
      return;
    }
    navigator.clipboard.writeText(text)
      .then(() => notify('Copied to clipboard!', 'success'))
      .catch(() => notify('Could not copy.', 'error'));
  };

  const diffBadge = (d) => {
    if (d === 'EASY') return 'badge-live';
    if (d === 'HARD') return 'badge-closed';
    return 'badge-paused';
  };

  return (
    <>
      {isAdmin && (
        <div className="clay-card">
          <div className="kpi-label">Admin Class Assignment</div>
          <h3 style={{ margin: '2px 0 12px' }}>Add Practical Question to Bank</h3>
          <form onSubmit={handleCreate}>
            <div className="form-grid">
              <div className="field">
                <label>Class Date</label>
                <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
              <div className="field">
                <label>Topic / Subject</label>
                <input type="text" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="e.g. HTML, CSS, JavaScript, Excel" />
              </div>
              <div className="field">
                <label>Difficulty</label>
                <select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>
                  <option value="EASY">Easy</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label>Question Title</label>
              <input type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Create a Responsive Student Card using Flexbox" required />
            </div>
            <div className="field">
              <label>Practical Question / Instructions</label>
              <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Write clear step-by-step instructions or problem statement for students..." required />
            </div>
            <div className="field">
              <label>Starter Code / Expected Output / Hints (Optional)</label>
              <textarea className="mono" value={form.codeSnippet} onChange={(e) => setForm({ ...form, codeSnippet: e.target.value })} placeholder="Optional code snippet, formula, or sample input/output..." />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Adding...' : 'Publish to Practical Bank'}
            </button>
          </form>
        </div>
      )}

      <div className="neu-card">
        <div className="flex-between" style={{ marginBottom: 14 }}>
          <div>
            <div className="kpi-label">Practice Archive</div>
            <h3 style={{ margin: '2px 0 0' }}>Practical Question Bank ({filtered.length})</h3>
          </div>
          <div className="flex-gap">
            <input
              type="text"
              className="search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, topic, date..."
            />
            <select value={topicFilter} onChange={(e) => setTopicFilter(e.target.value)} style={{ width: 'auto', minWidth: 130 }}>
              <option value="ALL">All Topics</option>
              {topics.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <button type="button" className="btn btn-soft btn-sm" disabled={loading} onClick={load}>
              {loading ? '...' : 'Refresh'}
            </button>
          </div>
        </div>

        {!list ? (
          <p className="muted">Loading practical questions...</p>
        ) : filtered.length === 0 ? (
          <p className="muted">No practical questions found yet.</p>
        ) : (
          filtered.map((q, idx) => (
            <div className="neu-well" key={q.questionId} style={{ marginBottom: 12, padding: 15 }}>
              <div className="flex-between" style={{ marginBottom: 8 }}>
                <div className="flex-gap">
                  <span className="badge badge-admin">#{filtered.length - idx}</span>
                  <span className="badge badge-draft">{q.topic}</span>
                  <span className={`badge ${diffBadge(q.difficulty)}`}>{q.difficulty}</span>
                  {q.date && <span className="muted mono" style={{ fontSize: '0.78rem' }}>{q.date}</span>}
                </div>
                <div className="flex-gap">
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => copyText(`${q.title}\n\n${q.description}${q.codeSnippet ? `\n\n${q.codeSnippet}` : ''}`)}
                  >
                    Copy
                  </button>
                  {isAdmin && (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(q)}>
                      Delete
                    </button>
                  )}
                </div>
              </div>

              <h4 style={{ margin: '4px 0 8px', fontSize: '1.02rem' }}>{q.title}</h4>
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.55, fontSize: '0.92rem' }}>
                {q.description}
              </div>

              {q.codeSnippet && (
                <pre
                  className="mono"
                  style={{
                    marginTop: 10,
                    marginBottom: 0,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--surface-strong)',
                    border: '1px solid var(--border)',
                    overflowX: 'auto',
                    fontSize: '0.84rem',
                    lineHeight: 1.45,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word'
                  }}
                >
                  {q.codeSnippet}
                </pre>
              )}
            </div>
          ))
        )}
      </div>
    </>
  );
}
