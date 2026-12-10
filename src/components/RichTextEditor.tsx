import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Eraser,
  Heading2,
  Heading3,
  Indent,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Outdent,
  Pilcrow,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  Unlink,
  X,
} from 'lucide-react';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

export function extractPlainTextFromHtml(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  placeholder = 'Write your article here. Use the toolbar above for headings, bold, lists, quotes, links, and text alignment...',
}) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string>(value);
  const savedRangeRef = useRef<Range | null>(null);

  const [showLinkBox, setShowLinkBox] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [activeFormats, setActiveFormats] = useState<Record<string, boolean>>({});

  // Sync external value changes (e.g., opening a story to edit or resetting the form)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastEmittedRef.current && el.innerHTML !== value) {
      el.innerHTML = value || '';
      lastEmittedRef.current = value;
    }
  }, [value]);

  // Initial mount sync
  useEffect(() => {
    const el = editorRef.current;
    if (el && value && el.innerHTML !== value) {
      el.innerHTML = value;
      lastEmittedRef.current = value;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshActiveStates = () => {
    try {
      setActiveFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strikeThrough: document.queryCommandState('strikeThrough'),
        insertUnorderedList: document.queryCommandState('insertUnorderedList'),
        insertOrderedList: document.queryCommandState('insertOrderedList'),
        justifyLeft: document.queryCommandState('justifyLeft'),
        justifyCenter: document.queryCommandState('justifyCenter'),
        justifyRight: document.queryCommandState('justifyRight'),
        justifyFull: document.queryCommandState('justifyFull'),
      });
    } catch {
      // Ignore browser quirks
    }
  };

  const emitHtml = () => {
    const el = editorRef.current;
    if (!el) return;
    const html = el.innerHTML;
    lastEmittedRef.current = html;
    onChange(html);
    refreshActiveStates();
  };

  const execCommand = (command: string, arg?: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, arg);
    emitHtml();
  };

  const handleOpenLinkBox = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
    setLinkUrl('https://');
    setLinkError(null);
    setShowLinkBox(true);
  };

  const handleApplyLink = () => {
    const clean = linkUrl.trim();
    if (!/^https?:\/\/\S+$/i.test(clean)) {
      setLinkError('Enter a valid URL starting with https:// or http://');
      return;
    }
    const el = editorRef.current;
    if (el) {
      el.focus();
      const sel = window.getSelection();
      if (sel && savedRangeRef.current) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      }
      document.execCommand('createLink', false, clean);
      emitHtml();
    }
    setShowLinkBox(false);
    setLinkUrl('');
    setLinkError(null);
  };

  const plainText = extractPlainTextFromHtml(value);
  const wordCount = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;
  const isEmpty = plainText.length === 0;

  const toolBtnClass = (isActive?: boolean) =>
    `min-h-[32px] min-w-[32px] px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
      isActive
        ? 'bg-[#166534] text-white'
        : 'text-[#3F3F3B] hover:bg-[#ECECE7] hover:text-[#141413]'
    }`;

  return (
    <div className="rounded-xl border border-[#E5E5E0] bg-white overflow-hidden focus-within:border-[#166534] transition-colors">
      {/* Rich Text Formatting Toolbar */}
      <div className="flex flex-wrap items-center gap-1 p-2 border-b border-[#E5E5E0] bg-[#FAF9F7]">
        {/* Block Format Group */}
        <div className="flex items-center gap-0.5 pr-1.5 mr-1 border-r border-[#E5E5E0]">
          <button
            type="button"
            title="Normal Paragraph"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('formatBlock', 'P')}
            className={toolBtnClass(false)}
          >
            <Pilcrow className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[11px]">Normal</span>
          </button>
          <button
            type="button"
            title="Heading 2"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('formatBlock', 'H2')}
            className={toolBtnClass(false)}
          >
            <Heading2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Heading 3"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('formatBlock', 'H3')}
            className={toolBtnClass(false)}
          >
            <Heading3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Blockquote"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('formatBlock', 'BLOCKQUOTE')}
            className={toolBtnClass(false)}
          >
            <Quote className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Inline Styling Group */}
        <div className="flex items-center gap-0.5 pr-1.5 mr-1 border-r border-[#E5E5E0]">
          <button
            type="button"
            title="Bold (Ctrl+B)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('bold')}
            className={toolBtnClass(activeFormats.bold)}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Italic (Ctrl+I)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('italic')}
            className={toolBtnClass(activeFormats.italic)}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Underline (Ctrl+U)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('underline')}
            className={toolBtnClass(activeFormats.underline)}
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Strikethrough"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('strikeThrough')}
            className={toolBtnClass(activeFormats.strikeThrough)}
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Full Blog Alignment Group */}
        <div className="flex items-center gap-0.5 pr-1.5 mr-1 border-r border-[#E5E5E0]">
          <button
            type="button"
            title="Align Left"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('justifyLeft')}
            className={toolBtnClass(activeFormats.justifyLeft)}
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Align Center"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('justifyCenter')}
            className={toolBtnClass(activeFormats.justifyCenter)}
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Align Right"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('justifyRight')}
            className={toolBtnClass(activeFormats.justifyRight)}
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Justify"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('justifyFull')}
            className={toolBtnClass(activeFormats.justifyFull)}
          >
            <AlignJustify className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Lists & Indentation */}
        <div className="flex items-center gap-0.5 pr-1.5 mr-1 border-r border-[#E5E5E0]">
          <button
            type="button"
            title="Bulleted List"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('insertUnorderedList')}
            className={toolBtnClass(activeFormats.insertUnorderedList)}
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Numbered List"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('insertOrderedList')}
            className={toolBtnClass(activeFormats.insertOrderedList)}
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Indent"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('indent')}
            className={toolBtnClass(false)}
          >
            <Indent className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Outdent"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('outdent')}
            className={toolBtnClass(false)}
          >
            <Outdent className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Links, Divider, Undo/Redo, Clear */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="Insert Link"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleOpenLinkBox}
            className={toolBtnClass(showLinkBox)}
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Remove Link"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('unlink')}
            className={toolBtnClass(false)}
          >
            <Unlink className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Horizontal Divider"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('insertHorizontalRule')}
            className={toolBtnClass(false)}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Undo"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('undo')}
            className={toolBtnClass(false)}
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Redo"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('redo')}
            className={toolBtnClass(false)}
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Clear Formatting"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCommand('removeFormat')}
            className={toolBtnClass(false)}
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Link Insertion Bar */}
      {showLinkBox && (
        <div className="px-3 py-2.5 bg-[#FFF7ED] border-b border-[#FED7AA] flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://kasaqr.in/..."
            className="flex-1 min-w-[200px] min-h-[34px] px-3 rounded-lg border border-[#FDBA74] bg-white text-xs text-[#141413] focus:border-[#EA580C] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleApplyLink}
            className="min-h-[34px] px-3 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold cursor-pointer"
          >
            Apply Link
          </button>
          <button
            type="button"
            onClick={() => setShowLinkBox(false)}
            className="p-1.5 rounded-lg text-[#575752] hover:bg-white cursor-pointer"
            aria-label="Close link input"
          >
            <X className="w-4 h-4" />
          </button>
          {linkError && <p className="w-full text-[11px] font-medium text-[#B91C1C]">{linkError}</p>}
        </div>
      )}

      {/* Editable Content Surface */}
      <div className="relative">
        {isEmpty && (
          <div className="pointer-events-none absolute top-4 left-4 right-4 text-sm text-[#8E8E87] leading-relaxed">
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Article Body Editor"
          onInput={emitHtml}
          onKeyUp={refreshActiveStates}
          onMouseUp={refreshActiveStates}
          className="min-h-[280px] max-h-[540px] overflow-y-auto p-4 text-sm sm:text-[15px] text-[#141413] leading-relaxed focus:outline-none [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:mt-5 [&_h2]:mb-2 [&_h3]:font-display [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:mt-4 [&_h3]:mb-1.5 [&_h4]:font-semibold [&_h4]:text-base [&_h4]:mt-3 [&_h4]:mb-1 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3 [&_li]:mb-1 [&_blockquote]:border-l-4 [&_blockquote]:border-[#EA580C] [&_blockquote]:bg-[#FFF7ED]/70 [&_blockquote]:px-4 [&_blockquote]:py-2.5 [&_blockquote]:my-3 [&_blockquote]:italic [&_blockquote]:text-[#575752] [&_a]:text-[#166534] [&_a]:underline [&_hr]:my-4 [&_hr]:border-[#E5E5E0]"
        />
      </div>

      {/* Footer Status */}
      <div className="px-3.5 py-2 border-t border-[#ECECE7] bg-[#FAF9F7] flex items-center justify-between text-[11px] text-[#6B6B65]">
        <span>Full formatting &amp; alignment supported (Left, Center, Right, Justify)</span>
        <span className="font-mono tabular-nums">
          {wordCount} {wordCount === 1 ? 'word' : 'words'}
        </span>
      </div>
    </div>
  );
};
