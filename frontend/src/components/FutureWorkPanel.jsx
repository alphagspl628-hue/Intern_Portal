import React, { useState } from 'react';
import { useToast } from '../Toast';

const FutureWorkPanel = ({ roleName, items }) => {
  const toast = useToast();
  const [voted, setVoted] = useState({});
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaDesc, setIdeaDesc] = useState('');
  const [customIdeas, setCustomIdeas] = useState([]);

  const toggleVote = (id, title) => {
    setVoted((prev) => {
      const next = !prev[id];
      toast.info(next ? `Upvoted “${title}” for Q3 roadmap.` : `Removed vote for “${title}”.`);
      return { ...prev, [id]: next };
    });
  };

  const addIdea = (e) => {
    e.preventDefault();
    if (!ideaTitle.trim()) return;
    setCustomIdeas((prev) => [
      {
        id: `idea-${Date.now()}`,
        title: ideaTitle.trim(),
        description: ideaDesc.trim() || 'Proposed workflow enhancement from portal team.',
        status: 'Requested',
        quarter: 'Backlog',
        icon: 'lightbulb',
      },
      ...prev,
    ]);
    setIdeaTitle('');
    setIdeaDesc('');
    toast.success('Feature request added to roadmap backlog.');
  };

  const allItems = [...customIdeas, ...items];

  return (
    <div className="future-grid-wrap">
      <section className="panel future-banner">
        <div>
          <span className="leader-badge">
            <span className="material-symbols-outlined">rocket_launch</span>
            {roleName} Roadmap Lab
          </span>
          <h3 style={{ marginTop: '10px', marginBottom: '4px' }}>Upcoming Capabilities &amp; Future Work</h3>
          <p className="muted small">
            Preview upcoming automations, vote on module priority, or propose a new capability for this workspace.
          </p>
        </div>
      </section>

      <div className="future-cards-grid">
        {allItems.map((item) => (
          <section className="panel future-card" key={item.id}>
            <div className="future-card-head">
              <span className="stat-icon material-symbols-outlined">{item.icon || 'auto_awesome'}</span>
              <div style={{ flex: 1 }}>
                <div className="mini-card-head">
                  <strong>{item.title}</strong>
                  <span className="status-pill" style={{ background: item.status === 'Beta Preview' ? '#5847d2' : '#b5852f' }}>
                    {item.status}
                  </span>
                </div>
                <div className="muted small">Target: {item.quarter}</div>
              </div>
            </div>
            <p className="muted small" style={{ margin: '12px 0' }}>{item.description}</p>
            <div className="future-card-foot">
              <button
                type="button"
                className={`btn-mini ${voted[item.id] ? 'approve' : ''}`}
                onClick={() => toggleVote(item.id, item.title)}
              >
                <span className="material-symbols-outlined">thumb_up</span>
                {voted[item.id] ? 'Prioritized' : 'Vote Priority'}
              </button>
            </div>
          </section>
        ))}
      </div>

      <section className="panel">
        <h3>Propose a Future Module</h3>
        <form className="form-row" onSubmit={addIdea}>
          <div className="form-field">
            <label htmlFor="future-title">Module Title</label>
            <input
              id="future-title"
              placeholder="e.g. Biometric Shift Sync"
              value={ideaTitle}
              onChange={(e) => setIdeaTitle(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label htmlFor="future-desc">Use Case / Notes</label>
            <input
              id="future-desc"
              placeholder="Briefly explain what problem this solves..."
              value={ideaDesc}
              onChange={(e) => setIdeaDesc(e.target.value)}
            />
          </div>
          <div>
            <button type="submit" className="btn-primary" disabled={!ideaTitle.trim()}>
              <span className="material-symbols-outlined">add_circle</span>
              Add to Backlog
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};

export default FutureWorkPanel;
