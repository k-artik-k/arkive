import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiDeletePost, apiUpdatePost } from '../api';
import { useAuth } from '../contexts/AuthContext';
import TagPill from './TagPill';
import ConfirmDialog from './ConfirmDialog';
import PostActionsMenu from './PostActionsMenu';
import PostOrganizerDialog from './PostOrganizerDialog';
import { SealedIcon, SpaceIcon } from './MetaGlyphs';
import { stripHTML } from '../utils/sanitize';
import { formatDate, getRelativeTime, parseDateTag } from '../utils/dateHelpers';
import { duplicatePostWithTags } from '../utils/postActions';
import { notifyError, notifyToast } from '../utils/toast';
import { getPostShareUrl } from '../utils/appLinks';
import { formatVanishBadge } from '../utils/vanishHelpers';
import './PostCard.css';

const EMPTY_TAGS = [];

export default function PostCard({
  post,
  tags = EMPTY_TAGS,
  onDeleted,
  onUpdated,
  onTagClick,
  selectable = false,
  selected = false,
  onToggleSelect,
  showAuthor = false,
  canEdit: canEditProp = false,
  isSpaceOwner: isSpaceOwnerProp = false,
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [currentPost, setCurrentPost] = useState(post);
  const [currentTags, setCurrentTags] = useState(tags);
  const [showDelete, setShowDelete] = useState(false);
  const [showOrganizer, setShowOrganizer] = useState(false);
  const canManage = user?.id === currentPost.user_id;
  const isSpaceOwner = Boolean(
    isSpaceOwnerProp || (currentPost.space_id && currentPost.spaces?.user_id && user?.id === currentPost.spaces.user_id)
  );

  const canEdit = Boolean(canManage || canEditProp || currentPost.can_edit);
  const canDelete = Boolean(canManage || canEdit || isSpaceOwner);

  useEffect(() => {
    setCurrentPost(post);
  }, [post]);

  useEffect(() => {
    setCurrentTags(Array.isArray(tags) ? tags : EMPTY_TAGS);
  }, [tags]);

  function handlePostUpdated(updatedPost, updatedTags = currentTags) {
    setCurrentPost(updatedPost);
    setCurrentTags(updatedTags);
    onUpdated?.(updatedPost, updatedTags);
  }

  async function handleDelete() {
    try {
      const res = await apiDeletePost(currentPost.id);
      setShowDelete(false);
      if (res?.pending_approval) {
        notifyToast('Delete request sent. Other members must accept before deletion.', 'info');
        window.dispatchEvent(new Event('arkive:sidebar-refresh'));
        onUpdated?.({ ...currentPost, delete_request: res.delete_request || null }, currentTags);
        return;
      }
      if (res?.removed_from_space) {
        notifyToast('Removed post from space.', 'success');
      }
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
      onDeleted?.(currentPost.id);
    } catch (err) {
      setShowDelete(false);
      notifyError(err);
    }
  }

  async function handleToggleDraft() {
    try {
      const { post: data } = await apiUpdatePost(currentPost.id, { is_draft: !currentPost.is_draft });
      if (data) {
        handlePostUpdated(data, currentTags);
      }
    } catch (err) {
      notifyError(err);
    }
  }

  async function handleTogglePin() {
    try {
      const { post: data } = await apiUpdatePost(currentPost.id, { is_pinned: !currentPost.is_pinned });
      if (data) {
        handlePostUpdated(data, currentTags);
      }
    } catch (err) {
      notifyError(err);
    }
  }

  async function handleDuplicate() {
    const { data, error } = await duplicatePostWithTags(currentPost, currentTags);
    if (error) {
      notifyError(error);
      return;
    }
    if (data?.id) {
      navigate(`/post/${data.id}?edit=1`);
    }
  }

  const plainSnippet = !currentPost.is_time_locked && !currentPost.passphrase_hash && currentPost.body
    ? stripHTML(currentPost.body)
    : '';
  const wordCount = plainSnippet ? plainSnippet.trim().split(/\s+/).length : 0;
  const readTimeLabel = wordCount >= 30 ? `${Math.max(1, Math.ceil(wordCount / 200))} min` : '';

  const vanishLabel = formatVanishBadge(currentPost.vanish_at);
  const parsedDate = parseDateTag(currentPost.date_tag);
  const dateLabel = parsedDate
    ? formatDate(new Date(parsedDate.year, parsedDate.month, parsedDate.day))
    : '';

  function handleCardClick() {
    if (selectable) {
      onToggleSelect?.(currentPost.id);
      return;
    }
    navigate(`/post/${currentPost.id}`);
  }

  function handleCardKeyDown(e) {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleCardClick();
    }
  }

  return (
    <>
      <div
        className={`post-card ${selectable ? 'selectable' : ''} ${selected ? 'selected' : ''}`}
        role="button"
        tabIndex={0}
        aria-label={currentPost.title ? `Open entry: ${currentPost.title}` : 'Open entry'}
        onKeyDown={handleCardKeyDown}
        onClick={handleCardClick}
      >
        <div className="post-card-header-row">
          {selectable && (
            <input
              type="checkbox"
              className="post-card-select-cb"
              checked={selected}
              onChange={() => onToggleSelect?.(currentPost.id)}
              onClick={(e) => e.stopPropagation()}
              aria-label={`Select ${currentPost.title || 'entry'}`}
            />
          )}
          <div className="post-card-title-wrap">
            <h3 className="post-card-title">{currentPost.title || 'Untitled'}</h3>
            {currentPost.is_pinned && (
              <span className="post-card-pin" title="Pinned" aria-label="Pinned">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 17v5" />
                  <path d="M8 4h8" />
                  <path d="m9 4 1 7-3 3h10l-3-3 1-7" />
                </svg>
              </span>
            )}
            {currentPost.is_draft && <span className="post-card-draft">Draft</span>}
            {currentPost.is_scheduled && (
              <span className="post-card-timelock" title={`Scheduled for ${new Date(currentPost.scheduled_at).toLocaleString()}`}>
                Scheduled
              </span>
            )}
            {currentPost.is_time_locked && (
              <span className="post-card-timelock" title={`Unlocks on ${formatDate(currentPost.unlock_at)}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <SealedIcon size={11} />
                <span>Sealed</span>
              </span>
            )}
            {currentPost.passphrase_hash && (
              <span className="post-card-lock" title="Locked">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </span>
            )}
          </div>
          {!selectable && (
            <PostActionsMenu
              postId={currentPost.id}
              shareUrl={getPostShareUrl(currentPost)}
              canManage={canManage}
              canEdit={canEdit}
              canDelete={canDelete}
              isDraft={currentPost.is_draft}
              isPinned={currentPost.is_pinned}
              onEdit={() => navigate(`/post/${currentPost.id}?edit=1`)}
              onOrganize={() => setShowOrganizer(true)}
              onDuplicate={handleDuplicate}
              onTogglePin={handleTogglePin}
              onToggleDraft={handleToggleDraft}
              onDelete={() => setShowDelete(true)}
            />
          )}
        </div>
        {!currentPost.is_time_locked && currentPost.subtitle && (
          <div className="post-card-subtitle">{currentPost.subtitle}</div>
        )}
        {currentPost.is_time_locked ? (
          <div className="post-card-body" style={{ fontStyle: 'italic' }}>
            Time-locked letter — unlocks on {formatDate(currentPost.unlock_at)}
          </div>
        ) : currentPost.passphrase_hash ? (
          <div className="post-card-body" style={{ fontStyle: 'italic' }}>This post is locked</div>
        ) : currentPost.body ? (
          <div className="post-card-body">{stripHTML(currentPost.body)}</div>
        ) : null}
        <div className="post-card-footer">
          {currentTags.map((tag) => (
            <TagPill
              key={tag.id}
              name={tag.name}
              pillColor={tag.pill_color}
              textColor={tag.text_color}
              onClick={
                onTagClick
                  ? (e) => {
                      e.stopPropagation();
                      onTagClick(tag);
                    }
                  : undefined
              }
            />
          ))}
          {currentPost.spaces && (
            <span className="post-card-space" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <SpaceIcon icon={currentPost.spaces.icon} size={11} />
              <span>{currentPost.spaces.name}</span>
            </span>
          )}
          {showAuthor && currentPost.author && (
            <span className="post-card-author">
              by @{currentPost.author.username}
            </span>
          )}
          {vanishLabel && (
            <span className="post-card-vanish">{vanishLabel}</span>
          )}
          <span className="post-card-meta">
            {readTimeLabel ? `${readTimeLabel} · ` : ''}
            {dateLabel
              ? `${dateLabel} · ${getRelativeTime(currentPost.published_at || currentPost.created_at)}`
              : getRelativeTime(currentPost.published_at || currentPost.created_at)}
          </span>
        </div>
      </div>
      {showOrganizer && canManage && (
        <PostOrganizerDialog
          post={currentPost}
          tags={currentTags}
          onClose={() => setShowOrganizer(false)}
          onSaved={handlePostUpdated}
        />
      )}
      {showDelete && (
        <ConfirmDialog
          title={
            isSpaceOwner && !canManage
              ? 'Remove from Space'
              : currentPost.space_id && !currentPost.is_draft && !isSpaceOwner
                ? 'Delete Shared Post'
                : 'Move to Trash'
          }
          message={
            isSpaceOwner && !canManage
              ? 'Remove this entry from your space immediately? The author keeps it privately.'
              : currentPost.space_id && !currentPost.is_draft && !isSpaceOwner
                ? 'If this space has other members, a delete request will be sent and all members must accept before the post is deleted.'
                : 'Move this post to Trash? You can restore it from Trash within 30 days.'
          }
          onConfirm={handleDelete}
          onCancel={() => setShowDelete(false)}
          confirmText={
            isSpaceOwner && !canManage
              ? 'Remove Post'
              : currentPost.space_id && !currentPost.is_draft && !isSpaceOwner
                ? 'Confirm Delete'
                : 'Move to Trash'
          }
          danger
        />
      )}
    </>
  );
}
