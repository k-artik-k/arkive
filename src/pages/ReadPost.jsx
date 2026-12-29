import { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  apiAddComment,
  apiDeleteComment,
  apiDeletePost,
  apiGetPost,
  apiGetPostEditors,
  apiGetPostIds,
  apiRecoverPost,
  apiRespondDeleteRequest,
  apiToggleReaction,
  apiUpdatePost,
  apiUpdatePostEditors,
} from '../api';
import { useAuth } from '../contexts/AuthContext';
import Avatar from '../components/Avatar';
import RichTextEditor from '../components/RichTextEditor';
import TagPill from '../components/TagPill';
import ConfirmDialog from '../components/ConfirmDialog';
import PassphraseDialog from '../components/PassphraseDialog';
import PostActionsMenu from '../components/PostActionsMenu';
import PostOrganizerDialog from '../components/PostOrganizerDialog';
import EntrySuggestions from '../components/EntrySuggestions';
import ThemedDatePicker from '../components/ThemedDatePicker';
import ThemedSelect from '../components/ThemedSelect';
import {
  CloseIcon,
  ReactionIcon,
  SealedIcon,
  SpaceIcon,
} from '../components/MetaGlyphs';
import ErrorPage from './ErrorPage';
import LoadingSkeleton from '../components/LoadingSkeleton';
import { sanitizeHTML } from '../utils/sanitize';
import { formatDate, formatLocalDateTag, getRelativeTime, parseDateTag } from '../utils/dateHelpers';
import { REACTION_OPTIONS } from '../utils/preferences';
import { duplicatePostWithTags } from '../utils/postActions';
import { notifyError, notifyToast } from '../utils/toast';
import { getPostShareUrl } from '../utils/appLinks';
import { removePostFromFeedCache, updatePostInFeedCache } from '../utils/scrollAndCache';
import { lockPostBody, unlockPostBody, unlockPostBodyWithCek } from '../utils/postCrypto';
import { trainFromEntry } from '../utils/suggestions';
import { formatVanishBadge, resolveVanishAt, toLocalDateTimeInput, VANISH_PRESETS } from '../utils/vanishHelpers';
import './ReadPost.css';

export default function ReadPost() {
  const { id } = useParams();
  const { user, profile, recoverWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const shouldStartEditing = searchParams.get('edit') === '1';
  const recoverToken = searchParams.get('recover_token') || '';
  const recoverErrorParam = searchParams.get('recover_error') || '';

  const [post, setPost] = useState(null);
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editDateTag, setEditDateTag] = useState('');
  const [editScheduledAt, setEditScheduledAt] = useState('');
  const [editVanishMode, setEditVanishMode] = useState('keep');
  const [editVanishCustom, setEditVanishCustom] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [showSetPassphrase, setShowSetPassphrase] = useState(false);
  const [showOrganizer, setShowOrganizer] = useState(false);
  const [decryptedBody, setDecryptedBody] = useState(null);
  const [unlockedPassphrase, setUnlockedPassphrase] = useState(null);
  const [recoveredViaAccount, setRecoveredViaAccount] = useState(false);
  // undefined = keep current lock, null = remove lock, string = set/replace passphrase
  const [nextPassphrase, setNextPassphrase] = useState(undefined);
  const [isOwner, setIsOwner] = useState(false);
  const [allPostIds, setAllPostIds] = useState([]);

  // Image lightbox
  const [lightboxSrc, setLightboxSrc] = useState('');

  // Space reactions & replies
  const [reactions, setReactions] = useState([]);
  const [comments, setComments] = useState([]);
  const [commentInput, setCommentInput] = useState('');
  const [commentSaving, setCommentSaving] = useState(false);
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState(null);
  const [interactionError, setInteractionError] = useState('');

  // Shared collaboration: per-post edit access & delete consensus
  const [showEditorsModal, setShowEditorsModal] = useState(false);
  const [editorCandidates, setEditorCandidates] = useState([]);
  const [selectedEditorIds, setSelectedEditorIds] = useState(new Set());
  const [editorsLoading, setEditorsLoading] = useState(false);
  const [editorsSaving, setEditorsSaving] = useState(false);
  const [deleteVoteBusy, setDeleteVoteBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadPost() {
      setLoading(true);
      setPost(null);
      setIsOwner(false);
      setEditing(false);
      setDecryptedBody(null);
      setUnlockedPassphrase(null);
      setRecoveredViaAccount(false);
      setNextPassphrase(undefined);
      setShowPassphrase(false);
      setShowSetPassphrase(false);
      setLightboxSrc('');
      setInteractionError('');
      setSaveError(recoverErrorParam || '');

      try {
        const { post: data } = await apiGetPost(id);
        if (cancelled || !data) return;

        setPost(data);
        setReactions(data.reactions || []);
        setComments(data.comments || []);
        setEditTitle(data.title);
        setEditSubtitle(data.subtitle || '');
        setEditBody(data.body || '');
        setEditDateTag(data.date_tag || '');
        setEditScheduledAt(data.scheduled_at && data.scheduled_at > new Date().toISOString() ? toLocalDateTimeInput(data.scheduled_at) : '');
        setEditVanishMode(data.vanish_at ? 'keep' : 'off');
        setEditVanishCustom(toLocalDateTimeInput(data.vanish_at));
        setTags(data.post_tags?.map((item) => item.tags).filter(Boolean) || []);
        const owner = data.user_id === user?.id;
        setIsOwner(owner);
      } catch {
        if (!cancelled) {
          setPost(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadPost();
    return () => {
      cancelled = true;
    };
  }, [id, user?.id, recoverErrorParam]);

  const canEdit = Boolean(isOwner || post?.can_edit);
  const canManageEditors = Boolean(post?.can_manage_editors);
  const isSpaceOwner = Boolean(post?.space_id && (post?.space_role === 'owner' || post?.spaces?.user_id === user?.id));
  const canInitiateDelete = Boolean(isOwner || (post?.space_id && (canEdit || isSpaceOwner)));

  useEffect(() => {
    if (canEdit && shouldStartEditing && post && !post.is_time_locked && (!post.passphrase_hash || decryptedBody !== null)) {
      setEditing(true);
    }
  }, [canEdit, shouldStartEditing, post, decryptedBody]);

  useEffect(() => {
    if (!lightboxSrc) return undefined;
    function onKey(e) {
      if (e.key === 'Escape') setLightboxSrc('');
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [lightboxSrc]);

  useEffect(() => {
    if (!recoverToken || !post || !isOwner || !post.passphrase_hash) return;
    let cancelled = false;

    async function completeGoogleRecovery() {
      try {
        const { cek } = await apiRecoverPost(post.id, { recover_token: recoverToken });
        const plaintext = await unlockPostBodyWithCek(post.encrypted_body, cek);
        if (cancelled) return;
        setDecryptedBody(plaintext);
        setEditBody(plaintext);
        setRecoveredViaAccount(true);
        setShowPassphrase(false);
        navigate(`/post/${post.id}`, { replace: true });
      } catch (err) {
        if (!cancelled) {
          setSaveError(err?.message || 'Unable to recover post.');
          navigate(`/post/${post.id}`, { replace: true });
        }
      }
    }

    completeGoogleRecovery();
    return () => {
      cancelled = true;
    };
  }, [recoverToken, post, isOwner, navigate]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    apiGetPostIds()
      .then(({ ids = [] }) => {
        if (!cancelled) setAllPostIds(ids);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    function handleKey(e) {
      if (editing || lightboxSrc) return;
      const target = e.target;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;

      const idx = allPostIds.indexOf(id);
      if (idx === -1) return;

      if (e.key === 'ArrowLeft' && idx > 0) {
        navigate(`/post/${allPostIds[idx - 1]}`);
      } else if (e.key === 'ArrowRight' && idx < allPostIds.length - 1) {
        navigate(`/post/${allPostIds[idx + 1]}`);
      }
    }

    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [allPostIds, id, navigate, editing, lightboxSrc]);

  async function handleDecrypt(passphrase) {
    try {
      const decryptedText = await unlockPostBody(post.passphrase_hash, post.encrypted_body, passphrase);
      setDecryptedBody(decryptedText);
      setUnlockedPassphrase(passphrase);
      setRecoveredViaAccount(false);
      setEditBody(decryptedText);
      setShowPassphrase(false);
      return null;
    } catch (err) {
      return err?.message || 'Decryption failed. Check your passphrase.';
    }
  }

  async function handleRecoverWithCredentials(credentials) {
    try {
      const { cek } = await apiRecoverPost(post.id, credentials);
      const plaintext = await unlockPostBodyWithCek(post.encrypted_body, cek);
      setDecryptedBody(plaintext);
      setEditBody(plaintext);
      setRecoveredViaAccount(true);
      setShowPassphrase(false);
      setSaveError('');
      return null;
    } catch (err) {
      return err?.message || 'Recovery failed. Check your credentials.';
    }
  }

  async function handleApplyRecoveredLock(newPassphrase) {
    const currentHtml = decryptedBody !== null ? decryptedBody : post.body || '';
    try {
      if (newPassphrase) {
        const locked = await lockPostBody(currentHtml, newPassphrase, profile?.recovery_public_key);
        const { post: data } = await apiUpdatePost(id, {
          passphrase_hash: locked.passphraseHash,
          encrypted_body: locked.encryptedBody,
          recovery_key_wrap: locked.recoveryKeyWrap,
          body: '',
        });
        if (data) setPost((prev) => ({ ...prev, ...data }));
        setUnlockedPassphrase(newPassphrase);
      } else {
        const { post: data } = await apiUpdatePost(id, {
          passphrase_hash: null,
          encrypted_body: null,
          recovery_key_wrap: null,
          body: currentHtml,
        });
        if (data) setPost((prev) => ({ ...prev, ...data }));
        setUnlockedPassphrase(null);
      }
      setRecoveredViaAccount(false);
      setShowSetPassphrase(false);
      setNextPassphrase(undefined);
      return null;
    } catch (err) {
      return err?.message || 'Could not update lock state.';
    }
  }

  const effectiveLocked =
    nextPassphrase !== undefined ? Boolean(nextPassphrase) : Boolean(post?.passphrase_hash);

  async function handleSave() {
    if (!editTitle.trim()) {
      setSaveError('Title is required.');
      return;
    }

    const todayStr = formatLocalDateTag(new Date());
    if (editDateTag && editDateTag !== post?.date_tag && editDateTag > todayStr) {
      setSaveError('Diary entry date cannot be in the future.');
      return;
    }

    let nextScheduledIso = null;
    if (!post?.is_draft && editScheduledAt) {
      const parsedScheduled = new Date(editScheduledAt);
      if (Number.isNaN(parsedScheduled.getTime()) || parsedScheduled.getTime() <= Date.now()) {
        setSaveError('Scheduled publish date/time must be in the future.');
        return;
      }
      nextScheduledIso = parsedScheduled.toISOString();
    }

    if (editVanishMode === 'custom') {
      if (!editVanishCustom) {
        setSaveError('Select a custom vanish date and time, or set Vanish mode to Off.');
        return;
      }
      if (new Date(editVanishCustom).getTime() <= Date.now()) {
        setSaveError('Vanish time must be in the future.');
        return;
      }
    }

    setSaving(true);
    setSaveError('');
    const sanitized = sanitizeHTML(editBody);
    const nextVanishAt = resolveVanishAt(editVanishMode, editVanishCustom, post?.vanish_at);

    try {
      const payload = {
        title: editTitle.trim(),
        subtitle: editSubtitle.trim(),
        date_tag: editDateTag || null,
        client_today: todayStr,
        vanish_at: isOwner ? nextVanishAt : undefined,
        is_markdown: false,
      };
      if (isOwner) {
        if (post?.is_draft) {
          payload.scheduled_at = null;
        } else if (nextScheduledIso) {
          payload.scheduled_at = nextScheduledIso;
        } else if (post?.scheduled_at && post.scheduled_at > new Date().toISOString()) {
          payload.scheduled_at = null;
        }
      }

      if (isOwner) {
        const activePassphrase =
          nextPassphrase !== undefined
            ? nextPassphrase
            : post.passphrase_hash
              ? unlockedPassphrase
              : null;

        if (activePassphrase) {
          const locked = await lockPostBody(sanitized, activePassphrase, profile?.recovery_public_key);
          payload.passphrase_hash = locked.passphraseHash;
          payload.encrypted_body = locked.encryptedBody;
          payload.recovery_key_wrap = locked.recoveryKeyWrap;
          payload.body = '';
        } else if (!post.passphrase_hash || nextPassphrase === null) {
          payload.passphrase_hash = null;
          payload.encrypted_body = null;
          payload.recovery_key_wrap = null;
          payload.body = sanitized;
        }

        const { post: data } = await apiUpdatePost(id, payload);
        if (data) {
          setPost((prev) => ({ ...prev, ...data }));
          setTags(data.post_tags?.map((item) => item.tags).filter(Boolean) || []);
          updatePostInFeedCache(data);
          setEditDateTag(data.date_tag || '');
          setEditScheduledAt(data.scheduled_at && data.scheduled_at > new Date().toISOString() ? toLocalDateTimeInput(data.scheduled_at) : '');
          setEditVanishMode(data.vanish_at ? 'keep' : 'off');
          setEditVanishCustom(toLocalDateTimeInput(data.vanish_at));
          if (activePassphrase) {
            setDecryptedBody(sanitized);
            setUnlockedPassphrase(activePassphrase);
          } else {
            setDecryptedBody(null);
            setUnlockedPassphrase(null);
            if (!data.is_draft && !data.passphrase_hash && sanitized) {
              trainFromEntry(user?.id, {
                id: data.id || id,
                title: editTitle.trim(),
                subtitle: editSubtitle.trim(),
                body: sanitized,
                passphrase_hash: null,
                is_draft: false,
              });
            }
          }
          setRecoveredViaAccount(false);
          setNextPassphrase(undefined);
        }
      } else {
        payload.body = sanitized;
        const { post: data } = await apiUpdatePost(id, payload);
        if (data) {
          setPost((prev) => ({ ...prev, ...data }));
          updatePostInFeedCache(data);
          setEditDateTag(data.date_tag || '');
        }
      }

      navigate(`/post/${id}`, { replace: true });
      setEditing(false);
    } catch (err) {
      setSaveError(err?.message || 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    try {
      const res = await apiDeletePost(id);
      setShowDelete(false);
      if (res?.pending_approval) {
        setPost((prev) => (prev ? { ...prev, delete_request: res.delete_request || null } : prev));
        notifyToast('Delete request sent. Other members must accept before deletion.', 'info');
        window.dispatchEvent(new Event('arkive:sidebar-refresh'));
        return;
      }
      if (res?.removed_from_space) {
        notifyToast('Removed post from space.', 'success');
      } else {
        notifyToast('Moved post to Trash.', 'success');
      }
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
      removePostFromFeedCache(id);
      navigate(post?.space_id ? `/space/${post.space_id}` : '/');
    } catch (err) {
      setShowDelete(false);
      setSaveError(err?.message || 'Could not delete post.');
    }
  }

  async function handleOpenEditorsModal() {
    if (!post?.id) return;
    setShowEditorsModal(true);
    setEditorsLoading(true);
    try {
      const res = await apiGetPostEditors(post.id);
      setEditorCandidates(res.members || []);
      setSelectedEditorIds(new Set(res.editor_ids || []));
    } catch (err) {
      notifyError(err);
      setShowEditorsModal(false);
    } finally {
      setEditorsLoading(false);
    }
  }

  async function handleSaveEditors() {
    if (!post?.id) return;
    setEditorsSaving(true);
    try {
      const ids = [...selectedEditorIds];
      await apiUpdatePostEditors(post.id, ids);
      const { post: fresh } = await apiGetPost(post.id);
      if (fresh) setPost(fresh);
      setShowEditorsModal(false);
      notifyToast('Edit access updated.', 'success');
    } catch (err) {
      notifyError(err);
    } finally {
      setEditorsSaving(false);
    }
  }

  async function handleRespondDeleteRequest(decision) {
    if (!post?.id) return;
    setDeleteVoteBusy(true);
    try {
      const res = await apiRespondDeleteRequest(post.id, decision);
      if (res?.deleted) {
        removePostFromFeedCache(post.id);
        notifyToast('Shared post moved to Trash after acceptance.', 'success');
        window.dispatchEvent(new Event('arkive:sidebar-refresh'));
        navigate(post.space_id ? `/space/${post.space_id}` : '/');
        return;
      }
      setPost((prev) => (prev ? { ...prev, delete_request: res?.delete_request || null } : prev));
      window.dispatchEvent(new Event('arkive:sidebar-refresh'));
      if (decision === 'reject') {
        notifyToast('Deletion declined. Entry kept.', 'info');
      } else if (decision === 'cancel') {
        notifyToast('Delete request cancelled.', 'info');
      } else {
        notifyToast('Accepted delete request. Waiting for remaining members.', 'info');
      }
    } catch (err) {
      notifyError(err);
    } finally {
      setDeleteVoteBusy(false);
    }
  }

  async function handleToggleDraft() {
    if (!post) return;
    try {
      const { post: data } = await apiUpdatePost(post.id, { is_draft: !post.is_draft });
      if (data) {
        setPost((prev) => ({ ...prev, ...data }));
        updatePostInFeedCache(data);
      }
    } catch (err) {
      notifyError(err);
    }
  }

  async function handleTogglePin() {
    if (!post) return;
    try {
      const { post: data } = await apiUpdatePost(post.id, { is_pinned: !post.is_pinned });
      if (data) {
        setPost((prev) => ({ ...prev, ...data }));
        updatePostInFeedCache(data);
      }
    } catch (err) {
      notifyError(err);
    }
  }

  async function handleDuplicate() {
    if (!post) return;

    const { data, error } = await duplicatePostWithTags(post, tags);
    if (error) {
      notifyError(error);
      return;
    }
    if (data?.id) {
      navigate(`/post/${data.id}?edit=1`);
    }
  }

  function handlePostUpdated(updatedPost, updatedTags) {
    const nextPost = {
      ...updatedPost,
      post_tags: updatedTags.map((tag) => ({ tag_id: tag.id, tags: tag })),
    };
    setPost((prev) => ({ ...prev, ...updatedPost }));
    setTags(updatedTags);
    updatePostInFeedCache(nextPost);
  }

  function handleBodyClick(e) {
    const img = e.target.closest('img');
    if (img && img.src) {
      e.preventDefault();
      setLightboxSrc(img.src);
      return;
    }
    const anchor = e.target.closest('a');
    if (anchor) {
      const href = anchor.getAttribute('href') || '';
      if (href.startsWith('/post/') || href.startsWith('/space/')) {
        e.preventDefault();
        navigate(href);
      }
    }
  }

  async function handleToggleReaction(emoji) {
    setInteractionError('');
    try {
      const res = await apiToggleReaction(post.id, emoji);
      setReactions(res.reactions || []);
    } catch (err) {
      setInteractionError(err.message || 'Could not update reaction.');
    }
  }

  async function handleAddComment(e) {
    e.preventDefault();
    const trimmed = commentInput.trim();
    if (!trimmed) return;
    setCommentSaving(true);
    setInteractionError('');
    try {
      const res = await apiAddComment(post.id, trimmed);
      setComments(res.comments || []);
      setCommentInput('');
    } catch (err) {
      setInteractionError(err.message || 'Could not post comment.');
    } finally {
      setCommentSaving(false);
    }
  }

  async function handleDeleteComment(commentId) {
    setInteractionError('');
    try {
      const res = await apiDeleteComment(post.id, commentId);
      setComments(res.comments || []);
    } catch (err) {
      setInteractionError(err.message || 'Could not delete comment.');
    } finally {
      setConfirmDeleteCommentId(null);
    }
  }

  if (loading) {
    return (
      <div className="read-post-page">
        <LoadingSkeleton variant="post" label="Loading entry" />
      </div>
    );
  }

  if (!post) {
    return (
      <ErrorPage
        embedded
        code="404"
        title="Post unavailable"
        description="This post is private, deleted, or unavailable to your account."
      />
    );
  }

  if (post.is_time_locked) {
    return (
      <div className="read-post-page">
        <div className="read-post-nav">
          <button className="read-post-nav-btn" onClick={() => navigate(-1)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
          </button>
          <div className="read-post-nav-spacer" />
          <PostActionsMenu
            postId={post.id}
            shareUrl={getPostShareUrl(post)}
            canManage={isOwner}
            isDraft={post.is_draft}
            isPinned={post.is_pinned}
            onOrganize={() => setShowOrganizer(true)}
            onTogglePin={handleTogglePin}
            onToggleDraft={handleToggleDraft}
            onDelete={() => setShowDelete(true)}
          />
        </div>
        <div className="read-post-locked">
          <div style={{ marginBottom: 10 }}><SealedIcon size={34} /></div>
          <h2>{post.title}</h2>
          <p style={{ marginTop: 8 }}>
            Time-locked letter sealed until <strong>{new Date(post.unlock_at).toLocaleString()}</strong>
          </p>
          {tags.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap', marginTop: 14 }}>
              {tags.map((tag) => (
                <TagPill
                  key={tag.id}
                  name={tag.name}
                  pillColor={tag.pill_color}
                  textColor={tag.text_color}
                  onClick={() => navigate(`/?tag=${encodeURIComponent(tag.id)}`)}
                />
              ))}
            </div>
          )}
        </div>
        {showDelete && (
          <ConfirmDialog
            title="Move to Trash"
            message="Move this time-locked post to Trash? You can restore it from Trash within 30 days."
            onConfirm={handleDelete}
            onCancel={() => setShowDelete(false)}
            confirmText="Move to Trash"
            danger
          />
        )}
        {showOrganizer && isOwner && (
          <PostOrganizerDialog
            post={post}
            tags={tags}
            onClose={() => setShowOrganizer(false)}
            onSaved={handlePostUpdated}
          />
        )}
      </div>
    );
  }

  if (post.passphrase_hash && decryptedBody === null && !showPassphrase) {
    return (
      <div className="read-post-page">
        <div className="read-post-nav">
          <button className="read-post-nav-btn" onClick={() => navigate(-1)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
          </button>
          <div className="read-post-nav-spacer" />
          <PostActionsMenu
            postId={post.id}
            shareUrl={getPostShareUrl(post)}
            canManage={isOwner}
            isDraft={post.is_draft}
            isPinned={post.is_pinned}
            onEdit={() => navigate(`/post/${post.id}?edit=1`)}
            onOrganize={() => setShowOrganizer(true)}
            onDuplicate={handleDuplicate}
            onTogglePin={handleTogglePin}
            onToggleDraft={handleToggleDraft}
            onDelete={() => setShowDelete(true)}
          />
        </div>
        <div className="read-post-locked">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <h2>{post.title}</h2>
          <p>This post is locked</p>
          {saveError && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 8 }}>{saveError}</p>}
          <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => setShowPassphrase(true)}>
            Unlock
          </button>
        </div>
        {showDelete && (
          <ConfirmDialog
            title="Move to Trash"
            message="Move this post to Trash? You can restore it from Trash within 30 days."
            onConfirm={handleDelete}
            onCancel={() => setShowDelete(false)}
            confirmText="Move to Trash"
            danger
          />
        )}
        {showOrganizer && isOwner && (
          <PostOrganizerDialog
            post={post}
            tags={tags}
            onClose={() => setShowOrganizer(false)}
            onSaved={handlePostUpdated}
          />
        )}
      </div>
    );
  }

  if (showPassphrase) {
    return (
      <div className="read-post-page">
        <PassphraseDialog
          mode="unlock"
          showForgotOption={isOwner}
          canRecover={Boolean(post.has_recovery || post.recovery_key_wrap)}
          hasPassword={Boolean(profile?.has_password)}
          hasRecoveryCode={Boolean(profile?.has_recovery_code)}
          onSubmit={handleDecrypt}
          onRecoverCredentials={handleRecoverWithCredentials}
          onRecoverWithGoogle={() => recoverWithGoogle(`/post/${post.id}`)}
          onCancel={() => setShowPassphrase(false)}
        />
      </div>
    );
  }

  const displayBody = decryptedBody !== null ? decryptedBody : post.body;
  const bodyPlainText = String(displayBody || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const wordCount = bodyPlainText ? bodyPlainText.split(' ').length : 0;
  const readMinutes = Math.max(1, Math.ceil(wordCount / 200));
  const vanishBadge = formatVanishBadge(post.vanish_at);
  const parsedDateTag = parseDateTag(post.date_tag);
  const displayDateLabel = parsedDateTag
    ? formatDate(new Date(parsedDateTag.year, parsedDateTag.month, parsedDateTag.day))
    : formatDate(post.published_at || post.created_at);

  const LEGACY_REACTION_TO_KEY = {
    '\u2764\uFE0F': 'heart',
    '\u2764': 'heart',
    '\uD83D\uDC4F': 'clap',
    '\uD83D\uDE0A': 'smile',
    '\uD83D\uDCA1': 'insight',
    '\uD83D\uDD16': 'bookmark',
    '\uD83C\uDF1F': 'star',
  };
  const reactionMap = new Map();
  for (const r of reactions || []) {
    const canonical = LEGACY_REACTION_TO_KEY[r.emoji] || r.emoji;
    const prev = reactionMap.get(canonical);
    reactionMap.set(canonical, {
      emoji: canonical,
      count: (prev?.count || 0) + Number(r.count || 0),
      mine: Boolean(prev?.mine || r.mine),
    });
  }

  return (
    <div className="read-post-page">
      <div className="read-post-nav">
        <button className="read-post-nav-btn" onClick={() => navigate(-1)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
        </button>
        <div className="read-post-nav-actions">
          {canEdit && !editing && (
            <button className="btn btn-ghost" style={{ fontSize: 13 }} onClick={() => navigate(`/post/${post.id}?edit=1`, { replace: true })}>
              Edit
            </button>
          )}
          {canManageEditors && !editing && (
            <button className="btn btn-ghost" style={{ fontSize: 13 }} onClick={handleOpenEditorsModal}>
              Edit Access{post.editors?.length ? ` (${post.editors.length})` : ''}
            </button>
          )}
          {editing && (
            <>
              {isOwner && (
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ fontSize: 13 }}
                  onClick={() => {
                    if (effectiveLocked) {
                      setNextPassphrase(null);
                    } else {
                      setShowSetPassphrase(true);
                    }
                  }}
                  title={effectiveLocked ? 'Click to remove passphrase lock' : 'Lock post with a passphrase'}
                >
                  {effectiveLocked ? 'Locked' : 'Lock'}
                </button>
              )}
              <button className="btn btn-primary" style={{ fontSize: 13 }} onClick={handleSave} disabled={saving}>
                {saving ? 'Saving...' : 'Save'}
              </button>
              <button
                className="btn btn-ghost"
                style={{ fontSize: 13 }}
                onClick={() => {
                  navigate(`/post/${post.id}`, { replace: true });
                  setEditing(false);
                  setSaveError('');
                  setNextPassphrase(undefined);
                  setEditTitle(post.title);
                  setEditSubtitle(post.subtitle || '');
                  setEditDateTag(post.date_tag || '');
                  setEditScheduledAt(
                    post.scheduled_at && post.scheduled_at > new Date().toISOString()
                      ? toLocalDateTimeInput(post.scheduled_at)
                      : ''
                  );
                  setEditVanishMode(post.vanish_at ? 'keep' : 'off');
                  setEditVanishCustom(toLocalDateTimeInput(post.vanish_at));
                  setEditBody(displayBody);
                }}
              >
                Cancel
              </button>
            </>
          )}
          {!editing && (
            <PostActionsMenu
              postId={post.id}
              shareUrl={getPostShareUrl(post)}
              canManage={isOwner}
              canEdit={canEdit}
              canDelete={canInitiateDelete}
              canManageEditors={canManageEditors}
              isDraft={post.is_draft}
              isPinned={post.is_pinned}
              onEdit={() => navigate(`/post/${post.id}?edit=1`, { replace: true })}
              onManageEditors={handleOpenEditorsModal}
              onOrganize={() => setShowOrganizer(true)}
              onDuplicate={handleDuplicate}
              onTogglePin={handleTogglePin}
              onToggleDraft={handleToggleDraft}
              onDelete={() => setShowDelete(true)}
            />
          )}
        </div>
      </div>

      {post.delete_request && post.delete_request.status === 'pending' && !editing && (
        <div className="read-post-delete-banner" role="region" aria-label="Pending delete approval">
          <div className="read-post-delete-banner-copy">
            <strong>Delete requested by @{post.delete_request.requester?.username || 'member'}</strong>
            <span>
              {post.delete_request.approved_count} of {post.delete_request.required_count} members accepted
              {post.delete_request.pending_users?.length > 0
                ? ` · Waiting for ${post.delete_request.pending_users.map((u) => `@${u.username}`).join(', ')}`
                : ''}
            </span>
          </div>
          <div className="read-post-delete-banner-actions">
            {post.delete_request.can_vote && post.delete_request.my_vote !== 'approve' && (
              <button
                type="button"
                className="btn btn-danger"
                disabled={deleteVoteBusy}
                onClick={() => handleRespondDeleteRequest('approve')}
              >
                Accept Delete
              </button>
            )}
            {post.delete_request.can_vote && (
              <button
                type="button"
                className="btn btn-ghost"
                disabled={deleteVoteBusy}
                onClick={() => handleRespondDeleteRequest('reject')}
              >
                Decline
              </button>
            )}
            {post.delete_request.can_cancel && (
              <button
                type="button"
                className="btn btn-ghost"
                disabled={deleteVoteBusy}
                onClick={() => handleRespondDeleteRequest('cancel')}
              >
                Cancel Request
              </button>
            )}
          </div>
        </div>
      )}

      {recoveredViaAccount && !editing && (
        <div className="read-post-recovery-banner">
          <span>Post recovered. Set a new passphrase or remove the lock.</span>
          <div className="read-post-recovery-actions">
            <button type="button" className="btn btn-primary" onClick={() => setShowSetPassphrase(true)}>
              Set new passphrase
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => handleApplyRecoveredLock(null)}>
              Remove lock
            </button>
          </div>
        </div>
      )}

      {saveError && (
        <p style={{ color: 'var(--danger)', fontSize: 13, maxWidth: 'var(--page-reading-max)', margin: '0 auto 12px' }}>
          {saveError}
        </p>
      )}

      {editing ? (
        <>
          <input className="read-post-title" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} placeholder="Title" />
          <input className="read-post-subtitle" value={editSubtitle} onChange={(e) => setEditSubtitle(e.target.value)} placeholder="Subtitle (optional)" />

          <EntrySuggestions
            body={editBody}
            title={editTitle}
            subtitle={editSubtitle}
            userId={user?.id || ''}
            onSelectTitle={(nextTitle) => {
              if (!editTitle.trim()) {
                setEditTitle(nextTitle);
                setSaveError('');
              }
            }}
            onSelectSubtitle={(nextSubtitle) => {
              if (!editSubtitle.trim()) setEditSubtitle(nextSubtitle);
            }}
          />

          <div className="read-post-edit-meta">
            <div className="read-post-edit-field">
              <label className="read-post-edit-label" htmlFor="edit-post-date">Date</label>
              <ThemedDatePicker
                id="edit-post-date"
                compact
                mode="date"
                value={editDateTag}
                onChange={(val) => {
                  setEditDateTag(val);
                  setSaveError('');
                }}
                placeholder="Optional date"
                disableFuture
                clearable
                ariaLabel="Choose entry date"
              />
            </div>

            {!post.is_draft && isOwner && (
              <div className="read-post-edit-field">
                <label className="read-post-edit-label" htmlFor="edit-post-schedule">Schedule publish</label>
                <ThemedDatePicker
                  id="edit-post-schedule"
                  compact
                  mode="datetime"
                  value={editScheduledAt}
                  onChange={(val) => {
                    setEditScheduledAt(val);
                    setSaveError('');
                  }}
                  placeholder="Publish immediately"
                  disablePast
                  clearable
                  ariaLabel="Schedule future publish date and time"
                />
              </div>
            )}

            {isOwner && (
              <div className="read-post-edit-field">
                <label className="read-post-edit-label" htmlFor="edit-post-vanish">Vanish mode</label>
                <ThemedSelect
                  id="edit-post-vanish"
                  compact
                  value={editVanishMode}
                  onChange={(nextVal) => {
                    setEditVanishMode(nextVal);
                    setSaveError('');
                  }}
                  ariaLabel="Vanish mode"
                  options={[
                    ...(post.vanish_at
                      ? [{ value: 'keep', label: `Keep current (${formatVanishBadge(post.vanish_at)})` }]
                      : []),
                    ...VANISH_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })),
                  ]}
                />
              </div>
            )}

            {isOwner && editVanishMode === 'custom' && (
              <div className="read-post-edit-field">
                <label className="read-post-edit-label" htmlFor="edit-post-vanish-custom">Vanish at</label>
                <ThemedDatePicker
                  id="edit-post-vanish-custom"
                  compact
                  mode="datetime"
                  value={editVanishCustom}
                  onChange={(val) => {
                    setEditVanishCustom(val);
                    setSaveError('');
                  }}
                  placeholder="Choose future vanish time"
                  disablePast
                  clearable
                  ariaLabel="Choose vanish time"
                />
              </div>
            )}
          </div>

          <div className="read-post-edit-body">
            <RichTextEditor
              content={editBody}
              onChange={setEditBody}
            />
          </div>
        </>
      ) : (
        <>
          <h1 className="read-post-title" style={{ cursor: isOwner ? 'text' : 'default' }}>{post.title}</h1>
          {post.subtitle && <div className="read-post-subtitle">{post.subtitle}</div>}
          <div className="read-post-meta">
            {tags.map((tag) => (
              <TagPill
                key={tag.id}
                name={tag.name}
                pillColor={tag.pill_color}
                textColor={tag.text_color}
                onClick={() => navigate(`/?tag=${encodeURIComponent(tag.id)}`)}
              />
            ))}
            {post.spaces && (
              <span className="read-post-space" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <SpaceIcon icon={post.spaces.icon} size={12} />
                <span>{post.spaces.name}</span>
              </span>
            )}
            {!isOwner && post.author && (
              <span className="read-post-author-pill">by @{post.author.username}</span>
            )}
            {post.editor && post.last_edited_by && post.last_edited_by !== post.user_id && (
              <span className="read-post-author-pill">edited by @{post.editor.username}</span>
            )}
            {post.is_pinned && (
              <span className="read-post-pin" title="Pinned" aria-label="Pinned">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 17v5" />
                  <path d="M8 4h8" />
                  <path d="m9 4 1 7-3 3h10l-3-3 1-7" />
                </svg>
              </span>
            )}
            <span className="read-post-date">{displayDateLabel}</span>
            {wordCount > 0 && (
              <span className="read-post-date">{wordCount} {wordCount === 1 ? 'word' : 'words'} · {readMinutes} min read</span>
            )}
            {post.is_draft && (
              <span style={{ display: 'inline-flex', alignItems: 'center', height: 24, fontSize: 11, color: 'var(--text-muted)', background: 'var(--bg-elevated)', padding: '0 10px', borderRadius: 'var(--radius-pill)' }}>
                Draft
              </span>
            )}
            {post.is_scheduled && (
              <span className="read-post-vanish-badge" title={`Scheduled publish: ${new Date(post.scheduled_at).toLocaleString()}`}>
                Scheduled · {new Date(post.scheduled_at).toLocaleString()}
              </span>
            )}
            {vanishBadge && (
              <span className="read-post-vanish-badge" title={`Scheduled vanish: ${formatDate(post.vanish_at)}`}>
                {vanishBadge}
              </span>
            )}
          </div>
          <div
            className="read-post-body"
            onClick={handleBodyClick}
            dangerouslySetInnerHTML={{ __html: sanitizeHTML(displayBody) }}
          />

          {post.backlinks && post.backlinks.length > 0 && (
            <section className="read-post-backlinks">
              <h3 className="read-post-section-heading">Referenced in</h3>
              <div className="read-post-backlinks-list">
                {post.backlinks.map((bl) => (
                  <button
                    key={bl.id}
                    type="button"
                    className="read-post-backlink-item"
                    onClick={() => navigate(`/post/${bl.id}`)}
                  >
                    <span>{bl.title || 'Untitled'}</span>
                    <span className="read-post-backlink-date">
                      {bl.date_tag || (bl.created_at || '').slice(0, 10)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {post.can_interact && !post.is_draft && (
            <section className="read-post-social">
              <div className="read-post-reactions">
                {REACTION_OPTIONS.map((item) => {
                  const info = reactionMap.get(item.key);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className={`read-post-reaction-btn ${info?.mine ? 'active' : ''}`}
                      onClick={() => handleToggleReaction(item.key)}
                      title={item.label}
                      aria-label={item.label}
                      aria-pressed={Boolean(info?.mine)}
                    >
                      <ReactionIcon kind={item.key} size={14} />
                      {info?.count > 0 && <span className="read-post-reaction-count">{info.count}</span>}
                    </button>
                  );
                })}
              </div>

              {interactionError && <p className="read-post-interaction-error">{interactionError}</p>}

              <div className="read-post-comments">
                <h3 className="read-post-section-heading">
                  Replies ({comments.length})
                </h3>

                <form className="read-post-comment-form" onSubmit={handleAddComment}>
                  <input
                    type="text"
                    aria-label="Write a reply"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="Write a reply..."
                    maxLength={1000}
                    disabled={commentSaving}
                  />
                  <button type="submit" className="btn btn-primary" disabled={commentSaving || !commentInput.trim()}>
                    {commentSaving ? 'Sending...' : 'Reply'}
                  </button>
                </form>

                {comments.length > 0 && (
                  <div className="read-post-comment-list">
                    {comments.map((comment) => {
                      const canDel =
                        comment.user_id === user?.id || isOwner || post.space_role === 'owner';
                      return (
                        <div key={comment.id} className="read-post-comment-item">
                          <Avatar
                            avatarUrl={comment.author?.avatar_url}
                            identiconValue={comment.author?.id || comment.user_id}
                            size={28}
                            alt={comment.author?.username || 'User'}
                          />
                          <div className="read-post-comment-body">
                            <div className="read-post-comment-header">
                              <strong>@{comment.author?.username || 'user'}</strong>
                              <span>{getRelativeTime(comment.created_at)}</span>
                              {canDel && (
                                <button
                                  type="button"
                                  className="read-post-comment-del"
                                  onClick={() => setConfirmDeleteCommentId(comment.id)}
                                  title="Delete reply"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                            <p>{comment.body}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}

      {lightboxSrc && (
        <div
          className="read-post-lightbox"
          onClick={() => setLightboxSrc('')}
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
        >
          <button
            type="button"
            className="read-post-lightbox-close"
            onClick={() => setLightboxSrc('')}
            aria-label="Close preview"
          >
            <CloseIcon size={18} />
          </button>
          <img
            src={lightboxSrc}
            alt="Full size preview"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {showSetPassphrase && (
        <PassphraseDialog
          mode="set"
          onSubmit={async (value) => {
            if (recoveredViaAccount && !editing) {
              return handleApplyRecoveredLock(value);
            }
            setNextPassphrase(value);
            setShowSetPassphrase(false);
            return null;
          }}
          onCancel={() => setShowSetPassphrase(false)}
        />
      )}

      {showDelete && (
        <ConfirmDialog
          title={
            isSpaceOwner && !isOwner
              ? 'Remove from Space'
              : post?.space_id && !post?.is_draft && !isSpaceOwner
                ? 'Delete Shared Post'
                : 'Move to Trash'
          }
          message={
            isSpaceOwner && !isOwner
              ? 'Remove this entry from your space immediately? The author keeps it privately.'
              : post?.space_id && !post?.is_draft && !isSpaceOwner
                ? 'If this space has other members, a delete request will be sent and all members must accept before the post is deleted.'
                : 'Move this post to Trash? You can restore it from Trash within 30 days.'
          }
          onConfirm={handleDelete}
          onCancel={() => setShowDelete(false)}
          confirmText={
            isSpaceOwner && !isOwner
              ? 'Remove Post'
              : post?.space_id && !post?.is_draft && !isSpaceOwner
                ? 'Confirm Delete'
                : 'Move to Trash'
          }
          danger
        />
      )}

      {showEditorsModal && (
        <div
          className="modal-overlay"
          onClick={() => !editorsSaving && setShowEditorsModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Manage post edit access"
        >
          <div className="modal-content read-post-editors-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit Access</h3>
            <p className="read-post-editors-copy">
              Space contributors already have edit permission. Grant edit access to additional space members below.
            </p>
            {editorsLoading ? (
              <p className="read-post-editors-empty">Loading members...</p>
            ) : editorCandidates.length === 0 ? (
              <p className="read-post-editors-empty">No other members in this space yet.</p>
            ) : (
              <div className="read-post-editors-list">
                {editorCandidates.map((m) => {
                  const checked = m.inherited || selectedEditorIds.has(m.id);
                  return (
                    <label key={m.id} className="read-post-editor-row">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={m.inherited || editorsSaving}
                        onChange={() => {
                          setSelectedEditorIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(m.id)) next.delete(m.id);
                            else next.add(m.id);
                            return next;
                          });
                        }}
                      />
                      <Avatar
                        avatarUrl={m.avatar_url}
                        identiconValue={m.id || m.username}
                        size={26}
                        alt={m.display_name || m.username}
                      />
                      <div className="read-post-editor-meta">
                        <strong>@{m.username}</strong>
                        <span>{m.inherited ? `${m.space_role} · automatic` : m.space_role}</span>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" disabled={editorsSaving} onClick={() => setShowEditorsModal(false)}>
                Close
              </button>
              <button type="button" className="btn btn-primary" disabled={editorsLoading || editorsSaving} onClick={handleSaveEditors}>
                {editorsSaving ? 'Saving...' : 'Save access'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteCommentId && (
        <ConfirmDialog
          title="Delete reply?"
          message="Remove this reply permanently?"
          onConfirm={() => handleDeleteComment(confirmDeleteCommentId)}
          onCancel={() => setConfirmDeleteCommentId(null)}
          confirmText="Delete reply"
          danger
        />
      )}

      {showOrganizer && isOwner && post && (
        <PostOrganizerDialog
          post={post}
          tags={tags}
          onClose={() => setShowOrganizer(false)}
          onSaved={handlePostUpdated}
        />
      )}
    </div>
  );
}
