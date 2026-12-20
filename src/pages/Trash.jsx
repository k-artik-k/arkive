import { useCallback, useEffect, useState } from 'react';
import { apiDeletePost, apiEmptyTrash, apiGetTrashPosts, apiRestorePost } from '../api';
import ConfirmDialog from '../components/ConfirmDialog';
import LoadingSkeleton from '../components/LoadingSkeleton';
import { formatDate, getRelativeTime } from '../utils/dateHelpers';
import { stripHTML } from '../utils/sanitize';
import './Trash.css';

export default function Trash() {
  const [posts, setPosts] = useState([]);
  const [retentionDays, setRetentionDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  const loadTrash = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiGetTrashPosts();
      setPosts(res.posts || []);
      setRetentionDays(res.retentionDays || 30);
    } catch (err) {
      setError(err.message || 'Unable to load Trash.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTrash();
  }, [loadTrash]);

  async function handleRestore(postId) {
    try {
      await apiRestorePost(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (err) {
      setError(err.message || 'Could not restore post.');
    }
  }

  async function handlePermanentDelete(postId) {
    try {
      await apiDeletePost(postId, { permanent: true });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (err) {
      setError(err.message || 'Could not delete post permanently.');
    } finally {
      setConfirmTarget(null);
    }
  }

  async function handleEmptyTrash() {
    try {
      await apiEmptyTrash();
      setPosts([]);
    } catch (err) {
      setError(err.message || 'Could not empty Trash.');
    } finally {
      setConfirmEmpty(false);
    }
  }

  return (
    <div className="trash-page">
      <div className="trash-header">
        <div>
          <h1 className="trash-title">Trash</h1>
          <p className="trash-subtitle">
            Deleted entries stay recoverable for {retentionDays} days before automatic permanent removal.
          </p>
        </div>
        {posts.length > 0 && (
          <button type="button" className="btn btn-danger" onClick={() => setConfirmEmpty(true)}>
            Empty trash ({posts.length})
          </button>
        )}
      </div>

      {error && <p className="trash-error">{error}</p>}

      {loading ? (
        <LoadingSkeleton variant="feed" count={3} label="Loading Trash" />
      ) : posts.length === 0 ? (
        <div className="trash-empty-card">
          <p>Trash is empty.</p>
        </div>
      ) : (
        <div className="trash-list">
          {posts.map((post) => (
            <div key={post.id} className="trash-item">
              <div className="trash-item-info">
                <div className="trash-item-title">{post.title || 'Untitled'}</div>
                {post.subtitle && <div className="trash-item-subtitle">{post.subtitle}</div>}
                {!post.passphrase_hash && !post.is_time_locked && post.body && (
                  <div className="trash-item-snippet">{stripHTML(post.body).slice(0, 140)}</div>
                )}
                <div className="trash-item-meta">
                  Deleted {getRelativeTime(post.deleted_at)} ({formatDate(post.deleted_at)})
                </div>
              </div>
              <div className="trash-item-actions">
                <button type="button" className="btn btn-ghost" onClick={() => handleRestore(post.id)}>
                  Restore
                </button>
                <button type="button" className="btn btn-danger" onClick={() => setConfirmTarget(post)}>
                  Delete forever
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmTarget && (
        <ConfirmDialog
          title="Delete Forever"
          message={`Permanently delete "${confirmTarget.title || 'Untitled'}" and any exclusive images/audio? This cannot be undone.`}
          confirmText="Delete forever"
          danger
          onConfirm={() => handlePermanentDelete(confirmTarget.id)}
          onCancel={() => setConfirmTarget(null)}
        />
      )}

      {confirmEmpty && (
        <ConfirmDialog
          title="Empty Trash"
          message={`Permanently delete all ${posts.length} entries in Trash? This cannot be undone.`}
          confirmText="Empty trash"
          danger
          onConfirm={handleEmptyTrash}
          onCancel={() => setConfirmEmpty(false)}
        />
      )}
    </div>
  );
}
