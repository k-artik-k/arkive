import { useEffect, useRef, useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import { apiGetLinkCandidates, apiUploadMedia } from '../api';
import {
  dequalifyHtmlMediaUrls,
  resolveMediaUrl,
  rewriteHtmlMediaUrls,
} from '../utils/nativeMobile';
import './RichTextEditor.css';

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);
const ALLOWED_AUDIO_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
]);

const AudioNode = Node.create({
  name: 'audio',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: null },
      controls: { default: '' },
    };
  },
  parseHTML() {
    return [{ tag: 'audio[src]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['audio', mergeAttributes({ controls: '' }, HTMLAttributes)];
  },
});

function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function RichTextEditor({
  content,
  onChange,
  placeholder = 'Start writing...',
}) {
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const recordTimerRef = useRef(null);

  // Link popover state
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  // Entry wikilink picker state
  const [entryPickerOpen, setEntryPickerOpen] = useState(false);
  const [entryQuery, setEntryQuery] = useState('');
  const [entryResults, setEntryResults] = useState([]);
  const [searchingEntries, setSearchingEntries] = useState(false);

  const editorRef = useRef(null);

  async function uploadAndInsertMedia(file) {
    const activeEditor = editorRef.current;
    if (!file || !activeEditor) return;

    const mime = (file.type || '').split(';')[0].trim().toLowerCase();
    const isImg = ALLOWED_IMAGE_TYPES.has(mime);
    const isAudio = ALLOWED_AUDIO_TYPES.has(mime);

    if (!isImg && !isAudio) {
      setUploadError('Only PNG, JPEG, WebP, GIF, AVIF images and WebM/MP3/M4A/OGG/WAV audio are supported.');
      return;
    }

    setUploadError('');
    setUploading(true);
    try {
      const { url } = await apiUploadMedia(file);
      const displayUrl = resolveMediaUrl(url);
      if (isImg) {
        activeEditor.chain().focus().setImage({ src: displayUrl }).run();
      } else {
        activeEditor.chain().focus().insertContent({ type: 'audio', attrs: { src: displayUrl } }).run();
      }
    } catch (err) {
      setUploadError(err.message || 'Media upload failed.');
    } finally {
      setUploading(false);
    }
  }

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: {
          openOnClick: false,
          autolink: true,
          HTMLAttributes: { rel: 'noopener noreferrer' },
        },
        underline: {},
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Image.configure({ inline: false, allowBase64: true }),
      AudioNode,
      Placeholder.configure({ placeholder }),
    ],
    content: rewriteHtmlMediaUrls(content || ''),
    onUpdate: ({ editor: currentEditor }) => {
      onChange(dequalifyHtmlMediaUrls(currentEditor.getHTML()));
    },
    editorProps: {
      handlePaste(_view, event) {
        const files = [...(event.clipboardData?.files || [])];
        const mediaFiles = files.filter((f) => {
          const mime = (f.type || '').split(';')[0].trim().toLowerCase();
          return ALLOWED_IMAGE_TYPES.has(mime) || ALLOWED_AUDIO_TYPES.has(mime);
        });
        if (mediaFiles.length === 0) return false;
        event.preventDefault();
        mediaFiles.forEach((f) => uploadAndInsertMedia(f));
        return true;
      },
      handleDrop(_view, event) {
        const files = [...(event.dataTransfer?.files || [])];
        const mediaFiles = files.filter((f) => {
          const mime = (f.type || '').split(';')[0].trim().toLowerCase();
          return ALLOWED_IMAGE_TYPES.has(mime) || ALLOWED_AUDIO_TYPES.has(mime);
        });
        if (mediaFiles.length === 0) return false;
        event.preventDefault();
        mediaFiles.forEach((f) => uploadAndInsertMedia(f));
        return true;
      },
    },
    editable: true,
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    const nextContent = rewriteHtmlMediaUrls(content || '');
    if (nextContent !== editor.getHTML()) {
      editor.commands.setContent(nextContent, false);
    }
  }, [content, editor]);

  // Clean up mic stream on unmount
  useEffect(() => {
    return () => {
      clearInterval(recordTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Load entry link candidates when picker opens or query changes
  useEffect(() => {
    if (!entryPickerOpen) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingEntries(true);
      try {
        const res = await apiGetLinkCandidates(entryQuery);
        if (!cancelled) setEntryResults(res.posts || []);
      } catch {
        if (!cancelled) setEntryResults([]);
      } finally {
        if (!cancelled) setSearchingEntries(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [entryPickerOpen, entryQuery]);

  async function handleFileInputChange(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await uploadAndInsertMedia(file);
  }

  async function startVoiceRecording() {
    setUploadError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setUploadError('Voice recording is not supported in this browser. Upload an audio file instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
      const chosenType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = chosenType ? new MediaRecorder(stream, { mimeType: chosenType }) : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        clearInterval(recordTimerRef.current);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setRecording(false);
        setRecordSeconds(0);

        const rawType = (recorder.mimeType || chosenType || 'audio/webm').split(';')[0];
        const blob = new Blob(chunksRef.current, { type: rawType });
        chunksRef.current = [];
        if (blob.size < 256) return;

        const ext = rawType.includes('mp4') ? 'm4a' : rawType.includes('ogg') ? 'ogg' : 'webm';
        const file = new File([blob], `voice-memo-${Date.now()}.${ext}`, { type: rawType });
        await uploadAndInsertMedia(file);
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setUploadError(
        err?.name === 'NotAllowedError'
          ? 'Microphone access was denied. Enable mic permission in browser settings to record voice memos.'
          : err?.message || 'Could not start voice recording.'
      );
    }
  }

  function stopVoiceRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }

  function openLinkEditor() {
    if (!editor) return;
    setEntryPickerOpen(false);
    const currentHref = editor.getAttributes('link')?.href || '';
    setLinkUrl(currentHref);
    setLinkOpen((prev) => !prev);
  }

  function applyLink(e) {
    e.preventDefault();
    if (!editor) return;
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setLinkOpen(false);
      return;
    }
    const href = /^(https?:\/\/|\/|mailto:)/i.test(trimmed) ? trimmed : `https://${trimmed}`;
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    setLinkOpen(false);
  }

  function insertEntryLink(entry) {
    if (!editor || !entry) return;
    const href = `/post/${entry.id}`;
    editor
      .chain()
      .focus()
      .insertContent(`<a href="${href}">[[${entry.title || 'Untitled'}]]</a> `)
      .run();
    setEntryPickerOpen(false);
    setEntryQuery('');
  }

  if (!editor) return null;

  const plainText = editor.getText().trim();
  const wordCount = plainText ? plainText.split(/\s+/).length : 0;
  const charCount = plainText.length;

  return (
    <div className="rich-editor-wrapper">
      <div className="rich-editor-toolbar">
        <button
          type="button"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          title="Undo"
          aria-label="Undo"
        >
          ↺
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          title="Redo"
          aria-label="Redo"
        >
          ↻
        </button>

        <div className="toolbar-separator" />

        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={editor.isActive('bold') ? 'active' : ''}
          aria-pressed={editor.isActive('bold')}
          title="Bold"
          aria-label="Bold"
        >
          <strong>B</strong>
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={editor.isActive('italic') ? 'active' : ''}
          aria-pressed={editor.isActive('italic')}
          title="Italic"
          aria-label="Italic"
        >
          <em>I</em>
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleStrike().run()}
          className={editor.isActive('strike') ? 'active' : ''}
          aria-pressed={editor.isActive('strike')}
          title="Strikethrough"
          aria-label="Strikethrough"
        >
          <s style={{ fontSize: 13 }}>S</s>
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          className={editor.isActive('underline') ? 'active' : ''}
          aria-pressed={editor.isActive('underline')}
          title="Underline"
          aria-label="Underline"
        >
          <span style={{ textDecoration: 'underline' }}>U</span>
        </button>

        <div className="toolbar-separator" />

        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          className={editor.isActive('heading', { level: 1 }) ? 'active' : ''}
          aria-pressed={editor.isActive('heading', { level: 1 })}
          title="Heading 1"
          aria-label="Heading 1"
          style={{ fontSize: 13, fontWeight: 700 }}
        >
          H1
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          className={editor.isActive('heading', { level: 2 }) ? 'active' : ''}
          aria-pressed={editor.isActive('heading', { level: 2 })}
          title="Heading 2"
          aria-label="Heading 2"
          style={{ fontSize: 12, fontWeight: 700 }}
        >
          H2
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          className={editor.isActive('heading', { level: 3 }) ? 'active' : ''}
          aria-pressed={editor.isActive('heading', { level: 3 })}
          title="Heading 3"
          aria-label="Heading 3"
          style={{ fontSize: 11, fontWeight: 700 }}
        >
          H3
        </button>

        <div className="toolbar-separator" />

        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          className={editor.isActive('bulletList') ? 'active' : ''}
          aria-pressed={editor.isActive('bulletList')}
          title="Bullet list"
          aria-label="Bullet list"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><circle cx="4" cy="6" r="1" fill="currentColor" /><circle cx="4" cy="12" r="1" fill="currentColor" /><circle cx="4" cy="18" r="1" fill="currentColor" /></svg>
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          className={editor.isActive('orderedList') ? 'active' : ''}
          aria-pressed={editor.isActive('orderedList')}
          title="Numbered list"
          aria-label="Numbered list"
          style={{ fontSize: 11, fontWeight: 700 }}
        >
          1.
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleTaskList().run()}
          className={editor.isActive('taskList') ? 'active' : ''}
          aria-pressed={editor.isActive('taskList')}
          title="Interactive checklist"
          aria-label="Interactive checklist"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="3" />
            <path d="m8 12 3 3 5-6" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          className={editor.isActive('blockquote') ? 'active' : ''}
          aria-pressed={editor.isActive('blockquote')}
          title="Blockquote"
          aria-label="Blockquote"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M10 7L8 11H11V17H5V11L7 7H10ZM18 7L16 11H19V17H13V11L15 7H18Z" /></svg>
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          className={editor.isActive('codeBlock') ? 'active' : ''}
          aria-pressed={editor.isActive('codeBlock')}
          title="Code block"
          aria-label="Code block"
          style={{ fontSize: 11, fontFamily: 'monospace', fontWeight: 700 }}
        >
          {'</>'}
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          title="Divider line"
          aria-label="Divider line"
        >
          ―
        </button>

        <div className="toolbar-separator" />

        <button
          type="button"
          onClick={openLinkEditor}
          className={editor.isActive('link') || linkOpen ? 'active' : ''}
          aria-pressed={editor.isActive('link') || linkOpen}
          title="Insert link"
          aria-label="Insert link"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => {
            setLinkOpen(false);
            setEntryPickerOpen((prev) => !prev);
          }}
          className={entryPickerOpen ? 'active' : ''}
          aria-pressed={entryPickerOpen}
          title="Link another diary entry [[Title]]"
          aria-label="Link another diary entry"
          style={{ fontSize: 11, fontWeight: 700 }}
        >
          [[]]
        </button>
        <button
          type="button"
          className="image-upload-btn"
          title={uploading ? 'Uploading...' : 'Upload image or audio'}
          aria-label={uploading ? 'Uploading media' : 'Upload image or audio'}
          disabled={uploading}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></svg>
          <input
            type="file"
            aria-label="Select image or audio file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif,audio/*"
            onChange={handleFileInputChange}
            disabled={uploading}
          />
        </button>

        {!recording ? (
          <button
            type="button"
            onClick={startVoiceRecording}
            disabled={uploading}
            title="Record voice memo"
            aria-label="Record voice memo"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="22" />
            </svg>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopVoiceRecording}
            className="voice-rec-btn"
            title="Stop recording voice memo"
          >
            ● {formatDuration(recordSeconds)} Stop
          </button>
        )}
      </div>

      {linkOpen && (
        <form className="rich-editor-popover" onSubmit={applyLink}>
          <input
            type="text"
            aria-label="Link URL"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.com (leave empty to remove link)"
            autoFocus
          />
          <button type="submit" className="btn-primary" style={{ padding: '4px 10px', fontSize: 12 }}>
            Apply
          </button>
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: '4px 8px', fontSize: 12 }}
            onClick={() => setLinkOpen(false)}
          >
            Cancel
          </button>
        </form>
      )}

      {entryPickerOpen && (
        <div className="rich-editor-entry-picker">
          <div className="rich-editor-popover" style={{ borderBottom: 'none', paddingBottom: 4 }}>
            <input
              type="text"
              aria-label="Search entries to link"
              value={entryQuery}
              onChange={(e) => setEntryQuery(e.target.value)}
              placeholder="Search entries to link..."
              autoFocus
            />
            <button
              type="button"
              className="btn-ghost"
              style={{ padding: '4px 8px', fontSize: 12 }}
              onClick={() => setEntryPickerOpen(false)}
            >
              Close
            </button>
          </div>
          <div className="rich-entry-picker-list">
            {searchingEntries && <div className="rich-entry-picker-empty">Searching...</div>}
            {!searchingEntries && entryResults.length === 0 && (
              <div className="rich-entry-picker-empty">No matching entries found</div>
            )}
            {entryResults.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="rich-entry-picker-item"
                onClick={() => insertEntryLink(entry)}
              >
                <span className="rich-entry-picker-title">{entry.title || 'Untitled'}</span>
                <span className="rich-entry-picker-date">
                  {entry.date_tag || (entry.created_at || '').slice(0, 10)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {uploadError && (
        <div style={{ color: 'var(--danger)', fontSize: 12, padding: '6px 12px', borderBottom: '1px solid var(--border)' }}>
          {uploadError}
        </div>
      )}

      <div className="rich-editor-content">
        <EditorContent editor={editor} />
      </div>

      <div className="rich-editor-footer">
        <span>{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
        <span>·</span>
        <span>{charCount} chars</span>
        {uploading && <span style={{ marginLeft: 'auto', color: 'var(--accent)' }}>Uploading media...</span>}
      </div>
    </div>
  );
}
