import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiDeletePost, apiGetDueVanishPosts, apiUpdatePost } from '../api';
import { useAuth } from '../contexts/AuthContext';
import { formatDate } from '../utils/dateHelpers';
import './VanishReviewDialog.css';

export default function VanishReviewDialog() {
  const { user } = useAuth();
  const navigate = useNavigate();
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
  if (visiblePosts.length === 0) return null;

  async function handleConfirmDelete(postId) {
    setWorkingId(postId);
    setError('');
    try {
      await apiDeletePost(postId);
      setDuePosts((prev) => prev.filter((item) => item.id !== postId));
      window.dispatchEvent(new Event('arkive:posts-refresh'));
    } catch (err) {
      setError(err?.message || 'Could not delete post.');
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
    } catch (err) {
      setError(err?.message || 'Could not delete all expired posts.');
    } finally {
      setWorkingId('');
    }
  }

  function handleAskLater() {
    setSnoozedIds((prev) => {
      const next = new Set(prev);
      for (const post of visiblePosts) {
        next.add(post.id);
      }
      return next;
    });
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Vanish confirmation">
      <div className="modal-content vanish-dialog" onClick={(event) => event.stopPropagation()}>
        <h3>Confirm vanish deletion</h3>
        <p className="vanish-dialog-copy">
          {visiblePosts.length === 1
            ? 'This post has reached its vanish time. Confirm whether to delete it permanently or keep it.'
            : `${visiblePosts.length} posts have reached their vanish time. Confirm before deleting them permanently.`}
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
                    {workingId === post.id ? 'Deleting...' : 'Delete'}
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
              {workingId === 'all' ? 'Deleting...' : 'Delete all'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
