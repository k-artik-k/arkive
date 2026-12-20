import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiDeletePost, apiGetDueVanishPosts, apiUpdatePost } from '../api';
import { useAuth } from '../contexts/AuthContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { formatDate } from '../utils/dateHelpers';
import { notifyToast } from '../utils/toast';
import './VanishReviewDialog.css';

export default function VanishReviewDialog() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const modalRef = useRef(null);
  const titleId = useId();
  const [duePosts, setDuePosts] = useState([]);
  const [snoozedIds, setSnoozedIds] = useState(() => new Set());
  const [workingId, setWorkingId] = useState('');
  const [error, setError] = useState('');

  const checkDuePosts = useCallback(async () => {
    if (!user?.id) {
      setDuePosts([]);
      return;
    }
    try {
      const { posts = [] } = await apiGetDueVanishPosts();
      setDuePosts(posts);
    } catch {
      // Ignore polling failure
    }
  }, [user?.id]);

  useEffect(() => {
    checkDuePosts();
    const timer = window.setInterval(checkDuePosts, 60000);
    window.addEventListener('arkive:vanish-check', checkDuePosts);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('arkive:vanish-check', checkDuePosts);
    };
  }, [checkDuePosts]);

  const visiblePosts = duePosts.filter((post) => !snoozedIds.has(post.id));

  function handleAskLater() {
    setSnoozedIds((prev) => {
      const next = new Set(prev);
      for (const post of visiblePosts) {
        next.add(post.id);
      }
      return next;
    });
  }

  useFocusTrap(modalRef, { active: visiblePosts.length > 0, onEscape: handleAskLater });

  if (visiblePosts.length === 0) return null;

  async function handleConfirmDelete(postId) {
    setWorkingId(postId);
    setError('');
    try {
      await apiDeletePost(postId);
      setDuePosts((prev) => prev.filter((item) => item.id !== postId));
      window.dispatchEvent(new Event('arkive:posts-refresh'));
      notifyToast('Entry moved to Trash (recoverable for 30 days).', 'success');
    } catch (err) {
      setError(err?.message || 'Could not move post to Trash.');
    } finally {
      setWorkingId('');
    }
  }

  async function handleKeep(postId) {
    setWorkingId(postId);
    setError('');
    try {
      await apiUpdatePost(postId, { vanish_at: null });
      setDuePosts((prev) => prev.filter((item) => item.id !== postId));
      window.dispatchEvent(new Event('arkive:posts-refresh'));
    } catch (err) {
      setError(err?.message || 'Could not update post.');
    } finally {
      setWorkingId('');
    }
  }

  async function handleExtend(postId) {
    setWorkingId(postId);
    setError('');
    try {
      const nextVanishAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      await apiUpdatePost(postId, { vanish_at: nextVanishAt });
      setDuePosts((prev) => prev.filter((item) => item.id !== postId));
      window.dispatchEvent(new Event('arkive:posts-refresh'));
    } catch (err) {
      setError(err?.message || 'Could not extend timer.');
    } finally {
      setWorkingId('');
    }
  }

  async function handleDeleteAll() {
    setWorkingId('all');
    setError('');
    try {
      for (const post of visiblePosts) {
        await apiDeletePost(post.id);
      }
      const deletedIds = new Set(visiblePosts.map((p) => p.id));
      setDuePosts((prev) => prev.filter((item) => !deletedIds.has(item.id)));
      window.dispatchEvent(new Event('arkive:posts-refresh'));
      notifyToast(
        `${visiblePosts.length} vanished ${visiblePosts.length === 1 ? 'entry' : 'entries'} moved to Trash (recoverable for 30 days).`,
        'success'
      );
    } catch (err) {
      setError(err?.message || 'Could not move all expired posts to Trash.');
    } finally {
      setWorkingId('');
    }
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div ref={modalRef} tabIndex={-1} className="modal-content vanish-dialog" onClick={(event) => event.stopPropagation()}>
        <h3 id={titleId}>Vanish timer reached</h3>
        <p className="vanish-dialog-copy">
          {visiblePosts.length === 1
            ? 'This post has reached its vanish time. Move it to Trash now, or extend/keep it? Moved entries remain recoverable from Trash for 30 days.'
            : `${visiblePosts.length} posts have reached their vanish time. Move them to Trash now, or keep/extend each entry? Moved entries remain recoverable from Trash for 30 days.`}
        </p>

        <div className="vanish-dialog-list">
          {visiblePosts.map((post) => {
            const isBusy = workingId === post.id || workingId === 'all';
            return (
              <div key={post.id} className="vanish-dialog-item">
                <div className="vanish-dialog-item-info">
                  <button
                    type="button"
                    className="vanish-dialog-item-title"
                    onClick={() => {
                      handleAskLater();
                      navigate(`/post/${post.id}`);
                    }}
                  >
                    {post.title || 'Untitled'}
                  </button>
                  <div className="vanish-dialog-item-meta">
                    Scheduled for {formatDate(post.vanish_at)}
                    {post.subtitle ? ` · ${post.subtitle}` : ''}
                  </div>
                </div>
                <div className="vanish-dialog-item-actions">
                  <button
                    type="button"
                    className="btn btn-ghost vanish-dialog-btn"
                    onClick={() => handleKeep(post.id)}
                    disabled={isBusy}
                  >
                    Keep
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost vanish-dialog-btn"
                    onClick={() => handleExtend(post.id)}
                    disabled={isBusy}
                  >
                    +24h
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger vanish-dialog-btn"
                    onClick={() => handleConfirmDelete(post.id)}
                    disabled={isBusy}
                  >
                    {workingId === post.id ? 'Moving...' : 'Move to Trash'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {error && <p className="vanish-dialog-error">{error}</p>}

        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleAskLater}
            disabled={Boolean(workingId)}
          >
            Ask later
          </button>
          {visiblePosts.length > 1 && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleDeleteAll}
              disabled={Boolean(workingId)}
            >
              {workingId === 'all' ? 'Moving...' : 'Move all to Trash'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
