import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  apiAddComment,
  apiDeleteComment,
  apiDeletePost,
  apiGetPost,
  apiGetPostIds,
  apiRecoverPost,
  apiToggleReaction,
  apiUpdatePost,
} from '../api';
import { useAuth } from '../contexts/AuthContext';
import Avatar from '../components/Avatar';
import RichTextEditor from '../components/RichTextEditor';
import TagPill from '../components/TagPill';
import ConfirmDialog from '../components/ConfirmDialog';
import PassphraseDialog from '../components/PassphraseDialog';
import PostActionsMenu from '../components/PostActionsMenu';
import PostOrganizerDialog from '../components/PostOrganizerDialog';
import {
  CloseIcon,
  MoodIcon,
  ReactionIcon,
  SealedIcon,
  SpaceIcon,
} from '../components/MetaGlyphs';
import ErrorPage from './ErrorPage';
import { sanitizeHTML } from '../utils/sanitize';
import { formatDate, getRelativeTime, parseDateTag } from '../utils/dateHelpers';
import { getMoodOption, MOOD_OPTIONS, REACTION_OPTIONS } from '../utils/preferences';
import { duplicatePostWithTags } from '../utils/postActions';
import { notifyError } from '../utils/toast';
import { getPostShareUrl } from '../utils/appLinks';
import { lockPostBody, unlockPostBody, unlockPostBodyWithCek } from '../utils/postCrypto';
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
  const editDateRef = useRef(null);
  const editVanishRef = useRef(null);

  const [post, setPost] = useState(null);
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editMood, setEditMood] = useState('');
  const [editDateTag, setEditDateTag] = useState('');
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
  const [interactionError, setInteractionError] = useState('');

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
        setEditMood(data.mood || '');
        setEditDateTag(data.date_tag || '');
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

  useEffect(() => {
    if (isOwner && shouldStartEditing && post && !post.is_time_locked) {
      setEditing(true);
    }
  }, [isOwner, shouldStartEditing, post]);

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

  function openPicker(ref) {
    const input = ref?.current;
    if (!input) return;
    try {
      if (typeof input.showPicker === 'function') {
        input.showPicker();
        return;
      }
    } catch {
      // Fallback below
    }
    input.focus();
    input.click();
  }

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
        mood: editMood || null,
        date_tag: editDateTag || null,
        vanish_at: nextVanishAt,
        is_markdown: false,
      };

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
        setEditDateTag(data.date_tag || '');
        setEditMood(data.mood || '');
        setEditVanishMode(data.vanish_at ? 'keep' : 'off');
        setEditVanishCustom(toLocalDateTimeInput(data.vanish_at));
        if (activePassphrase) {
          setDecryptedBody(sanitized);
          setUnlockedPassphrase(activePassphrase);
        } else {
          setDecryptedBody(null);
          setUnlockedPassphrase(null);
        }
        setRecoveredViaAccount(false);
        setNextPassphrase(undefined);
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
      await apiDeletePost(id);
      navigate(post?.space_id ? `/space/${post.space_id}` : '/');
    } catch (err) {
      setShowDelete(false);
      setSaveError(err?.message || 'Could not delete post.');
    }
  }

  async function handleToggleDraft() {
    if (!post) return;
    try {
      const { post: data } = await apiUpdatePost(post.id, { is_draft: !post.is_draft });
      if (data) {
        setPost((prev) => ({ ...prev, ...data }));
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
    setPost((prev) => ({ ...prev, ...updatedPost }));
    setTags(updatedTags);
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
    }
  }

  if (loading) {
    return (
      <div className="read-post-page">
        <p style={{ color: 'var(--text-muted)' }}>Loading...</p>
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
  const vanishBadge = formatVanishBadge(post.vanish_at);
  const moodOption = getMoodOption(post.mood);
  const parsedDateTag = parseDateTag(post.date_tag);
  const displayDateLabel = parsedDateTag
    ? formatDate(new Date(parsedDateTag.year, parsedDateTag.month, parsedDateTag.day))
    : formatDate(post.created_at);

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
          {isOwner && !editing && (
            <button className="btn btn-ghost" style={{ fontSize: 13 }} onClick={() => navigate(`/post/${post.id}?edit=1`, { replace: true })}>
              Edit
            </button>
          )}
          {editing && (
            <>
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
                  setEditMood(post.mood || '');
                  setEditDateTag(post.date_tag || '');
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
              isDraft={post.is_draft}
              isPinned={post.is_pinned}
              onEdit={() => navigate(`/post/${post.id}?edit=1`, { replace: true })}
              onOrganize={() => setShowOrganizer(true)}
              onDuplicate={handleDuplicate}
              onTogglePin={handleTogglePin}
              onToggleDraft={handleToggleDraft}
              onDelete={() => setShowDelete(true)}
            />
          )}
        </div>
      </div>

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

          <div className="read-post-edit-mood-row">
            <span className="read-post-edit-label">Mood</span>
            {MOOD_OPTIONS.map((m) => (
              <button
                key={m.value}
                type="button"
                className={`read-post-mood-btn ${editMood === m.value ? 'active' : ''}`}
                onClick={() => setEditMood((prev) => (prev === m.value ? '' : m.value))}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <MoodIcon mood={m.value} size={13} />
                <span>{m.label}</span>
              </button>
            ))}
          </div>

          <div className="read-post-edit-meta">
            <div className="read-post-edit-field">
              <label className="read-post-edit-label" htmlFor="edit-post-date">Date</label>
              <div className="read-post-picker-control">
                <input
                  ref={editDateRef}
                  id="edit-post-date"
                  type="date"
                  className="read-post-picker-input"
                  value={editDateTag}
                  onChange={(e) => setEditDateTag(e.target.value)}
                />
                {editDateTag && (
                  <button
                    type="button"
                    className="read-post-picker-clear"
                    onClick={() => setEditDateTag('')}
                    aria-label="Clear date"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                )}
                <button
                  type="button"
                  className="read-post-picker-btn"
                  onClick={() => openPicker(editDateRef)}
                  aria-label="Choose date"
                  title="Choose date"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="read-post-edit-field">
              <label className="read-post-edit-label" htmlFor="edit-post-vanish">Vanish mode</label>
              <select
                id="edit-post-vanish"
                value={editVanishMode}
                onChange={(e) => {
                  setEditVanishMode(e.target.value);
                  setSaveError('');
                }}
              >
                {post.vanish_at && (
                  <option value="keep">Keep current ({formatVanishBadge(post.vanish_at)})</option>
                )}
                {VANISH_PRESETS.map((preset) => (
                  <option key={preset.value} value={preset.value}>{preset.label}</option>
                ))}
              </select>
            </div>

            {editVanishMode === 'custom' && (
              <div className="read-post-edit-field">
                <label className="read-post-edit-label" htmlFor="edit-post-vanish-custom">Vanish at</label>
                <div className="read-post-picker-control">
                  <input
                    ref={editVanishRef}
                    id="edit-post-vanish-custom"
                    type="datetime-local"
                    className="read-post-picker-input"
                    value={editVanishCustom}
                    onChange={(e) => {
                      setEditVanishCustom(e.target.value);
                      setSaveError('');
                    }}
                  />
                  <button
                    type="button"
                    className="read-post-picker-btn"
                    onClick={() => openPicker(editVanishRef)}
                    aria-label="Choose vanish time"
                    title="Choose vanish time"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                  </button>
                </div>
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
            {moodOption && (
              <span className="read-post-mood-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <MoodIcon mood={post.mood} size={12} />
                <span>{moodOption.label}</span>
              </span>
            )}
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
            {post.is_draft && (
              <span style={{ fontSize: 11, color: 'var(--text-muted)', background: 'var(--bg-elevated)', padding: '1px 8px', borderRadius: 'var(--radius-pill)' }}>
                Draft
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
                                  onClick={() => handleDeleteComment(comment.id)}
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
          title="Move to Trash"
          message="Move this post to Trash? You can restore it from Trash within 30 days."
          onConfirm={handleDelete}
          onCancel={() => setShowDelete(false)}
          confirmText="Move to Trash"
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
