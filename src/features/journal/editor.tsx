import { Extension, mergeAttributes, Node, type Editor } from '@tiptap/core';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { Plugin } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { NodeViewWrapper, ReactNodeViewRenderer, useEditor, useEditorState, type NodeViewProps } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Bold, ChevronDown, Heading, ImagePlus, Italic, List, ListChecks, ListOrdered, Minus, Quote, Redo2, Trash2, Underline, Undo2, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isPrompt } from './prompts';
import { useRow } from '../../data/store';
import { cn } from '../../ui/cn';
import { Menu, Tip } from '../../ui/overlay';
import { keepPhoto, PhotoButton, useMediaUrl } from '../../ui/photo';

const RULE = 34;

/** A photo in the text. Only its id is written into the page; the picture itself stays in the diary's own storage. */
function PhotoView({ node, updateAttributes, deleteNode, selected, editor }: NodeViewProps) {
  const id = node.attrs.media as string;
  const url = useMediaUrl(id);
  const size = useRow('journal_media', id);
  const img = useRef<HTMLImageElement>(null);
  const [tall, setTall] = useState<number>();
  useEffect(() => {
    const el = img.current;
    if (!el) return;
    // the frame grows to a whole number of lines, so the writing below stays on its rules
    const fit = new ResizeObserver(() => setTall(Math.ceil((el.offsetHeight + 12) / RULE) * RULE));
    fit.observe(el);
    return () => fit.disconnect();
  }, [url]);
  return (
    <NodeViewWrapper as="figure" className="group/photo relative" contentEditable={false} data-drag-handle>
      <div className="grid place-items-center" style={{ height: tall }}>
        {url ? (
          <img ref={img} src={url} alt={node.attrs.alt} width={size?.width} height={size?.height} className={cn('h-auto max-h-[560px] w-auto max-w-full rounded-[10px] shadow-[0_14px_30px_-20px_var(--shade)]', selected && 'outline-2 outline-offset-3 outline-accent')} />
        ) : (
          <span className="grid h-40 w-full place-items-center rounded-[10px] text-[0.9rem] opacity-60">{url === null ? 'This photo is no longer in the diary' : ''}</span>
        )}
      </div>
      {editor.isEditable && (
        <>
          <input
            value={node.attrs.alt}
            maxLength={300}
            aria-label="Caption"
            placeholder="Add a caption"
            onChange={(e) => updateAttributes({ alt: e.target.value })}
            className={cn('block h-[34px] w-full bg-transparent text-center text-[0.94rem] italic placeholder:text-current placeholder:opacity-55 focus:outline-none', !node.attrs.alt && 'opacity-0 transition-opacity group-hover/photo:opacity-100 focus:opacity-100 max-lg:opacity-100')}
          />
          <button type="button" aria-label="Remove this photo" onClick={() => deleteNode()} className="absolute top-3 right-3 grid size-9 place-items-center rounded-control bg-black/45 text-white opacity-0 backdrop-blur-sm transition group-hover/photo:opacity-100 focus-visible:opacity-100 max-lg:opacity-100">
            <Trash2 size={16} strokeWidth={1.8} />
          </button>
        </>
      )}
    </NodeViewWrapper>
  );
}
const PhotoNode = Node.create({
  name: 'photo',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({
    media: { default: null, parseHTML: (el) => el.getAttribute('data-media'), renderHTML: (a) => ({ 'data-media': a.media as string }) },
    alt: { default: '', parseHTML: (el) => el.getAttribute('alt') ?? '', renderHTML: (a) => ({ alt: a.alt as string }) },
  }),
  parseHTML: () => [{ tag: 'img[data-media]' }],
  renderHTML: ({ HTMLAttributes }) => ['img', mergeAttributes(HTMLAttributes)],
  renderText: ({ node }) => (node.attrs.alt as string) || '',
  addNodeView: () => ReactNodeViewRenderer(PhotoView),
});

/** Any line of a checklist is a checklist line, also in pages that were pasted or brought back without the mark. */
const CheckItem = TaskItem.extend({
  parseHTML: () => [{ tag: 'li[data-type="taskItem"], ul[data-type="taskList"] > li', priority: 51, contentElement: (el: HTMLElement) => el.querySelector('div') ?? el }],
});

/** Quiet words in empty places: how to begin, and where an answer goes. */
const Hints = Extension.create<{ first: string }>({
  name: 'hints',
  addOptions: () => ({ first: '' }),
  addProseMirrorPlugins() {
    const { first } = this.options;
    return [
      new Plugin({
        props: {
          decorations({ doc }) {
            const marks: Decoration[] = [];
            const alone = doc.childCount === 1;
            doc.forEach((node, at, i) => {
              if (!node.isTextblock || node.content.size) return;
              const before = i > 0 ? doc.child(i - 1) : null;
              const after = i + 1 < doc.childCount ? doc.child(i + 1) : null;
              const open = before && isPrompt(before.textContent) && (!after || isPrompt(after.textContent));
              const words = node.type.name === 'heading' ? 'Heading' : alone ? first : open ? 'Write here, or leave it' : '';
              if (words) marks.push(Decoration.node(at, at + node.nodeSize, { class: 'is-empty', 'data-placeholder': words }));
            });
            return DecorationSet.create(doc, marks);
          },
        },
      }),
    ];
  },
});

export const addPhoto = (editor: Editor, id: string, at?: number) => {
  const node = [{ type: 'photo', attrs: { media: id, alt: '' } }, { type: 'paragraph' }];
  if (at === undefined) editor.chain().focus().insertContent(node).run();
  else editor.chain().focus().insertContentAt(at, node).run();
};
async function takePhotos(editor: Editor, files: File[], at?: number) {
  for (const f of files) {
    const photo = await keepPhoto(f);
    if (photo && !editor.isDestroyed) addPhoto(editor, photo.id, at);
  }
}
const pictures = (list: FileList | undefined | null) => [...(list ?? [])].filter((f) => f.type.startsWith('image/'));

/** Only what a page needs. Pasted text arrives stripped of everything else. */
export function usePage({ html, onChange, hint }: { html: string; onChange: (page: { html: string; text: string }) => void; hint: string }): Editor | null {
  const change = useRef(onChange);
  change.current = onChange;
  const self = useRef<Editor | null>(null);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, code: false, codeBlock: false, link: { openOnClick: false, autolink: true, defaultProtocol: 'https', protocols: ['http', 'https', 'mailto'], HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } } }),
      TaskList,
      CheckItem.configure({ nested: true }),
      PhotoNode,
      Hints.configure({ first: hint }),
    ],
    content: html,
    editorProps: {
      attributes: { class: 'prose', 'aria-label': 'Your page', role: 'textbox', 'aria-multiline': 'true', spellcheck: 'true' },
      handlePaste: (_view, e) => {
        const files = pictures(e.clipboardData?.files);
        if (!files.length || !self.current) return false;
        void takePhotos(self.current, files);
        return true;
      },
      handleDrop: (view, e, _slice, moved) => {
        const files = pictures((e as DragEvent).dataTransfer?.files);
        if (moved || !files.length || !self.current) return false;
        e.preventDefault();
        void takePhotos(self.current, files, view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => change.current({ html: e.isEmpty ? '' : e.getHTML(), text: e.getText({ blockSeparator: '\n\n' }) }),
  });
  self.current = editor;
  return editor;
}

function Tool({ icon: Icon, label, on, onClick, disabled }: { icon: LucideIcon; label: string; on?: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <Tip label={label}>
      <button type="button" aria-label={label} aria-pressed={on} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick} className={cn('grid size-9 shrink-0 place-items-center rounded-[10px] transition disabled:opacity-35', on ? 'bg-accent/16 text-accent' : 'text-ink-2 hover:bg-well hover:text-ink')}>
        <Icon size={17} strokeWidth={1.8} />
      </button>
    </Tip>
  );
}
const Gap = () => <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden />;

export function Tools({ editor }: { editor: Editor }) {
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      bullets: e.isActive('bulletList'),
      numbers: e.isActive('orderedList'),
      checks: e.isActive('taskList'),
      quote: e.isActive('blockquote'),
      heading: ([1, 2, 3] as const).find((level) => e.isActive('heading', { level })) ?? 0,
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  });
  const run = () => editor.chain().focus();
  const LEVELS = [
    { level: 0, label: 'Text' },
    { level: 1, label: 'Large heading' },
    { level: 2, label: 'Heading' },
    { level: 3, label: 'Small heading' },
  ] as const;
  return (
    <div role="toolbar" aria-label="Formatting" className="no-bar flex min-w-0 items-center overflow-x-auto">
      <Menu
        align="start"
        trigger={
          <button type="button" aria-label="Text style" onMouseDown={(e) => e.preventDefault()} className={cn('flex h-9 shrink-0 items-center gap-1 rounded-[10px] px-2 transition hover:bg-well data-[state=open]:bg-well', on.heading ? 'text-accent' : 'text-ink-2')}>
            <Heading size={17} strokeWidth={1.8} aria-hidden />
            <ChevronDown size={13} aria-hidden />
          </button>
        }
        items={LEVELS.map((l) => ({ label: l.label, checked: on.heading === l.level, onSelect: () => void (l.level ? run().setHeading({ level: l.level }).run() : run().setParagraph().run()) }))}
      />
      <Tool icon={Bold} label="Bold (Ctrl B)" on={on.bold} onClick={() => run().toggleBold().run()} />
      <Tool icon={Italic} label="Italic (Ctrl I)" on={on.italic} onClick={() => run().toggleItalic().run()} />
      <Tool icon={Underline} label="Underline (Ctrl U)" on={on.underline} onClick={() => run().toggleUnderline().run()} />
      <Gap />
      <Tool icon={List} label="Bullet points" on={on.bullets} onClick={() => run().toggleBulletList().run()} />
      <Tool icon={ListOrdered} label="Numbered list" on={on.numbers} onClick={() => run().toggleOrderedList().run()} />
      <Tool icon={ListChecks} label="Checklist" on={on.checks} onClick={() => run().toggleTaskList().run()} />
      <Gap />
      <Tool icon={Quote} label="Quotation" on={on.quote} onClick={() => run().toggleBlockquote().run()} />
      <Tip label="Photo">
        <span className="shrink-0">
          <PhotoButton multiple onPhoto={(p) => addPhoto(editor, p.id)} className="grid size-9 place-items-center rounded-[10px] text-ink-2 transition hover:bg-well hover:text-ink disabled:opacity-40">
            <ImagePlus size={17} strokeWidth={1.8} aria-hidden />
            <span className="sr-only">Add a photo</span>
          </PhotoButton>
        </span>
      </Tip>
      <Tool icon={Minus} label="Pause in the text" onClick={() => run().setHorizontalRule().run()} />
      <Gap />
      <Tool icon={Undo2} label="Undo (Ctrl Z)" disabled={!on.undo} onClick={() => run().undo().run()} />
      <Tool icon={Redo2} label="Redo (Ctrl Y)" disabled={!on.redo} onClick={() => run().redo().run()} />
    </div>
  );
}

/** Takes out questions that were left unanswered, once a page is finished. */
export function dropUnanswered(editor: Editor) {
  const { doc } = editor.state;
  const cuts: { from: number; to: number }[] = [];
  const blocks: { from: number; to: number; prompt: boolean; blank: boolean }[] = [];
  doc.forEach((node, offset) => blocks.push({ from: offset, to: offset + node.nodeSize, prompt: node.type.name === 'heading' && isPrompt(node.textContent), blank: node.type.name === 'paragraph' && !node.textContent.trim() }));
  for (let i = 0; i < blocks.length; i++) {
    if (!blocks[i]!.prompt) continue;
    let j = i + 1;
    while (blocks[j]?.blank) j++;
    if (j === blocks.length || blocks[j]!.prompt) cuts.push({ from: blocks[i]!.from, to: blocks[j - 1]!.to });
  }
  if (!cuts.length) return;
  const tr = editor.state.tr;
  for (const c of cuts.reverse()) tr.delete(c.from, c.to);
  editor.view.dispatch(tr);
}
