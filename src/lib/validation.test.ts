import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateExternalUrl,
  validateVideoExternalUrl,
  generateSlug,
  validateSlug,
} from './validation';
import {
  canPublicView,
  detectMediaMagicHeader,
  sortByDisplayOrder,
  filterAndPaginate,
  parseStructuredMarkdown,
  sanitizeMarkdownHref,
  isRichHtmlContent,
  sanitizeRichHtml,
  contentToWysiwygHtml,
  parseLiveMarkdownBlockShortcut,
  convertInlineMarkdownTokens,
  getBlockGutterIndicator,
  resolveCtrlASelectionStage,
  resolveInterBlockGapIndex,
  createEditorHistory,
  pushEditorHistory,
  undoEditorHistory,
  redoEditorHistory,
  unwrapListItemInnerHtml,
  clampMediaWidthPct,
  getMediaAlignmentMargins,
  cleanEditorHtmlForHistory,
  resolveMediaResizeWidthPct,
  resolveCenteredToolbarLeft,
  resolveMediaDropZone,
  resolveRowDropPlacement,
  resolveFriendIconUrl,
  getFriendMonogram,
  DEFAULT_SITE_APPEARANCE,
  normalizeAppearanceSettings,
  resolvePanelSurfaceAlpha,
  resolveScrollWalkerPose,
  resolveTrackProgressFromPointer,
  resolveActiveChapterLabel,
  isSameRowColumnNoOpDrop,
  resolveHorizontalGapLineY,
  resolveColumnSplitIndicator,
  chunkMediaRowSizes,
  resolveSelectionBubblePosition,
} from './contentUtils';
import {
  buildBreadcrumbs,
  getParentPath,
  sortExplorerItems,
} from './explorerUtils';
import {
  normalizeCodeLanguage,
  normalizePastedCodeText,
  normalizeCodeLineCount,
  buildLineNumbersText,
  tokenizeCodeLines,
  splitRichHtmlByCodeBlocks,
} from './codeUtils';

test('validateExternalUrl accepts valid https and http links and rejects unsafe schemes or credentials', () => {
  assert.equal(validateExternalUrl('https://example.com/').valid, true);
  assert.equal(validateExternalUrl('http://localhost:3000/test').valid, true);

  assert.equal(validateExternalUrl('javascript:alert(1)').valid, false);
  assert.equal(validateExternalUrl('data:text/html,<script>').valid, false);
  assert.equal(validateExternalUrl('https://user:pass@example.com/').valid, false);
  assert.equal(validateExternalUrl('not-a-url').valid, false);
  assert.equal(validateExternalUrl('').valid, false);
});

test('validateVideoExternalUrl enforces bilibili.com or b23.tv when platform is bilibili', () => {
  assert.equal(
    validateVideoExternalUrl('https://www.bilibili.com/video/BV1xx411c7mD', 'bilibili').valid,
    true
  );
  assert.equal(
    validateVideoExternalUrl('https://b23.tv/abc123', 'bilibili').valid,
    true
  );
  assert.equal(
    validateVideoExternalUrl('https://example.com/video', 'bilibili').valid,
    false
  );
  assert.equal(
    validateVideoExternalUrl('https://example.com/video', 'other').valid,
    true
  );
});

test('slug utilities generate and validate clean slugs', () => {
  assert.equal(generateSlug('24帧 开源项目说明'), '24帧-开源项目说明');
  assert.equal(generateSlug('Hello World!'), 'hello-world');
  assert.equal(validateSlug('24zhen-overview'), true);
  assert.equal(validateSlug('bad slug with space'), false);
  assert.equal(validateSlug('bad/slash'), false);
});

test('canPublicView hides drafts and trash from anonymous public queries', () => {
  assert.equal(canPublicView('published', false), true);
  assert.equal(canPublicView('draft', false), false);
  assert.equal(canPublicView('pending', false), false);
  assert.equal(canPublicView('trash', false), false);
  assert.equal(canPublicView('draft', true), true);
  assert.equal(canPublicView('trash', true), false);
});

test('sortByDisplayOrder sorts ascending by displayOrder then newest date', () => {
  const sorted = sortByDisplayOrder([
    { id: '2', displayOrder: 2, publishedAt: '2026-11-10T00:00:00Z', updatedAt: '2026-11-10T00:00:00Z' },
    { id: '1', displayOrder: 1, publishedAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' },
    { id: '3', displayOrder: 1, publishedAt: '2026-11-12T00:00:00Z', updatedAt: '2026-11-12T00:00:00Z' },
  ]);
  assert.deepEqual(
    sorted.map((x) => x.id),
    ['3', '1', '2']
  );
});

test('filterAndPaginate filters by category, tag, and query and computes pages cleanly', () => {
  const items = [
    { title: '24帧架构介绍', summary: '视频工程工具', category: '工程实践', tags: ['开源', '24帧'] },
    { title: 'WordPress 内容模型设计', summary: '自定义类型', category: '建站记录', tags: ['WordPress'] },
    { title: 'B站视频工作流', summary: '封面与剪辑', category: '影像制作', tags: ['24帧', '剪辑'] },
  ];

  const byCat = filterAndPaginate(items, { category: '工程实践', page: 1, pageSize: 2 });
  assert.equal(byCat.total, 1);
  assert.equal(byCat.items[0].title, '24帧架构介绍');

  const byTag = filterAndPaginate(items, { tag: '24帧', page: 1, pageSize: 1 });
  assert.equal(byTag.total, 2);
  assert.equal(byTag.totalPages, 2);
  assert.equal(byTag.items.length, 1);

  const byQuery = filterAndPaginate(items, { query: '工作流' });
  assert.equal(byQuery.total, 1);
  assert.equal(byQuery.items[0].title, 'B站视频工作流');

  const byFuzzySubseq = filterAndPaginate(items, { query: '24构' });
  assert.equal(byFuzzySubseq.total, 1);
  assert.equal(byFuzzySubseq.items[0].title, '24帧架构介绍');

  const byMultiToken = filterAndPaginate(items, { query: '24帧 剪辑' });
  assert.equal(byMultiToken.total, 1);
  assert.equal(byMultiToken.items[0].title, 'B站视频工作流');
});

test('parseStructuredMarkdown parses headings, lists, ordered lists, tasks, callouts, tables, columns, buttons, videos, images, dividers, quotes, code, and paragraphs', () => {
  const blocks = parseStructuredMarkdown(
    '# 大标题\n\n## 一级小节\n\n第一段文字，包含 [24帧官网](https://example.com/) 超链接。\n\n![封面说明](/covers/project-24zhen.svg)\n\n[video:演示视频](/uploads/demo.mp4)\n\n---\n\n- 条目一\n- 条目二\n\n1. 第一步\n2. 第二步\n\n- [x] 已完成任务\n- [ ] 待办任务\n\n:::callout\n💡 高亮提示内容\n:::\n\n| 列1 | 列2 |\n| --- | --- |\n| A | B |\n\n:::columns\n左栏\n|||\n右栏\n:::\n\n[button:访问官网](https://example.com/)\n\n> 引用说明\n\n```ts\nconst a = 1;\n```'
  );
  assert.equal(blocks[0].type, 'h1');
  assert.equal(blocks[1].type, 'h2');
  assert.equal(blocks[2].type, 'p');
  assert.equal(blocks[3].type, 'img');
  assert.equal(blocks[3].src, '/covers/project-24zhen.svg');
  assert.equal(blocks[3].alt, '封面说明');
  assert.equal(blocks[4].type, 'video');
  assert.equal(blocks[4].src, '/uploads/demo.mp4');
  assert.equal(blocks[5].type, 'hr');
  assert.equal(blocks[6].type, 'ul');
  assert.deepEqual(blocks[6].items, ['条目一', '条目二']);
  assert.equal(blocks[7].type, 'ol');
  assert.deepEqual(blocks[7].items, ['第一步', '第二步']);
  assert.equal(blocks[8].type, 'task');
  assert.equal(blocks[8].tasks?.length, 2);
  assert.equal(blocks[8].tasks?.[0].checked, true);
  assert.equal(blocks[9].type, 'callout');
  assert.equal(blocks[10].type, 'table');
  assert.deepEqual(blocks[10].headers, ['列1', '列2']);
  assert.equal(blocks[11].type, 'columns');
  assert.equal(blocks[11].leftCol, '左栏');
  assert.equal(blocks[11].rightCol, '右栏');
  assert.equal(blocks[12].type, 'button');
  assert.equal(blocks[12].label, '访问官网');
  assert.equal(blocks[13].type, 'quote');
  assert.equal(blocks[14].type, 'code');
});

test('WYSIWYG rich HTML converter and sanitizer preserve safe blocks and strip scripts', () => {
  const html = contentToWysiwygHtml('## 二级标题\n\n:::callout\n💡 重点提示\n:::\n\n```ts\nconst x = 1;\n```');
  assert.equal(html.includes('<h2>二级标题</h2>'), true);
  assert.equal(html.includes('class="feishu-callout"'), true);
  assert.equal(html.includes('class="feishu-codeblock"'), true);

  assert.equal(isRichHtmlContent('<!--WYSIWYG--><p>Hello</p>'), true);
  assert.equal(isRichHtmlContent('## Markdown Title'), false);

  const cleaned = sanitizeRichHtml('<!--WYSIWYG--><p onclick="alert(1)">Safe</p><hr/><script>evil()</script>');
  assert.equal(cleaned.includes('<script'), false);
  assert.equal(cleaned.includes('onclick'), false);
  assert.equal(cleaned.includes('<hr'), false);
  assert.equal(cleaned.includes('<p>Safe</p>'), true);
});

test('parseLiveMarkdownBlockShortcut and convertInlineMarkdownTokens auto-convert Markdown prefixes and inline tokens', () => {
  const h1 = parseLiveMarkdownBlockShortcut('# 一级标题');
  assert.equal(h1?.kind, 'block');
  if (h1?.kind === 'block') {
    assert.equal(h1.tag, 'H1');
    assert.equal(h1.restHtml, '一级标题');
  }

  const h2 = parseLiveMarkdownBlockShortcut('## 二级标题');
  assert.equal(h2?.kind, 'block');
  if (h2?.kind === 'block') {
    assert.equal(h2.tag, 'H2');
    assert.equal(h2.restHtml, '二级标题');
  }

  const h3 = parseLiveMarkdownBlockShortcut('### 三级标题');
  assert.equal(h3?.kind, 'block');
  if (h3?.kind === 'block') {
    assert.equal(h3.tag, 'H3');
    assert.equal(h3.restHtml, '三级标题');
  }

  const quote = parseLiveMarkdownBlockShortcut('> 引用内容');
  assert.equal(quote?.kind, 'block');
  if (quote?.kind === 'block') {
    assert.equal(quote.tag, 'BLOCKQUOTE');
    assert.equal(quote.restHtml, '引用内容');
  }

  const ul = parseLiveMarkdownBlockShortcut('- 列表项');
  assert.equal(ul?.kind, 'list');
  if (ul?.kind === 'list') {
    assert.equal(ul.listTag, 'UL');
    assert.equal(ul.restHtml, '列表项');
  }

  const ol = parseLiveMarkdownBlockShortcut('1. 第一步');
  assert.equal(ol?.kind, 'list');
  if (ol?.kind === 'list') {
    assert.equal(ol.listTag, 'OL');
    assert.equal(ol.restHtml, '第一步');
  }

  const code = parseLiveMarkdownBlockShortcut('``` ');
  assert.equal(code?.kind, 'code');
  if (code?.kind === 'code') {
    assert.equal(code.lang, 'Plain Text');
  }

  const yamlCode = parseLiveMarkdownBlockShortcut('```yml ');
  assert.equal(yamlCode?.kind, 'code');
  if (yamlCode?.kind === 'code') {
    assert.equal(yamlCode.lang, 'YAML');
  }

  const tsCode = parseLiveMarkdownBlockShortcut('```ts ');
  assert.equal(tsCode?.kind, 'code');
  if (tsCode?.kind === 'code') {
    assert.equal(tsCode.lang, 'TypeScript');
  }

  const callout = parseLiveMarkdownBlockShortcut('::: ');
  assert.equal(callout?.kind, 'callout');

  const inline = convertInlineMarkdownTokens('这是 **重点** 与 `code` 以及 [官网](https://example.com/)');
  assert.equal(inline.changed, true);
  assert.equal(inline.html.includes('<strong>重点</strong>'), true);
  assert.equal(inline.html.includes('<code>code</code>'), true);
  assert.equal(inline.html.includes('href="https://example.com/"'), true);

  assert.deepEqual(getBlockGutterIndicator('P', true), { mode: 'plus', badge: '+' });
  assert.deepEqual(getBlockGutterIndicator('P', false), { mode: 'handle', badge: 'T' });
  assert.deepEqual(getBlockGutterIndicator('H1', false), { mode: 'handle', badge: 'H1' });
  assert.deepEqual(getBlockGutterIndicator('H2', false), { mode: 'handle', badge: 'H2' });
  assert.deepEqual(getBlockGutterIndicator('PRE', false, 'feishu-codeblock'), {
    mode: 'handle',
    badge: '{}',
  });

  assert.equal(
    resolveCtrlASelectionStage({
      isInsideBlock: true,
      currentSelectedLen: 0,
      blockTextLen: 42,
    }),
    'block'
  );
  assert.equal(
    resolveCtrlASelectionStage({
      isInsideBlock: true,
      currentSelectedLen: 42,
      blockTextLen: 42,
    }),
    'document'
  );

  const rects = [
    { top: 100, bottom: 140 },
    { top: 164, bottom: 204 },
  ];
  assert.deepEqual(resolveInterBlockGapIndex(rects, 152), {
    insertIndex: 1,
    lineY: 152,
  });
  assert.equal(resolveInterBlockGapIndex(rects, 120), null);
  assert.deepEqual(resolveInterBlockGapIndex(rects, 220), {
    insertIndex: 2,
    lineY: 210,
  });
});

test('sanitizeMarkdownHref allows internal routes and http/https/mailto while blocking unsafe schemes', () => {
  assert.equal(sanitizeMarkdownHref('/articles/anime-workflow'), '/articles/anime-workflow');
  assert.equal(sanitizeMarkdownHref('#section-1'), '#section-1');
  assert.equal(sanitizeMarkdownHref('https://example.com/'), 'https://example.com/');
  assert.equal(sanitizeMarkdownHref('mailto:contact@example.com'), 'mailto:contact@example.com');
  assert.equal(sanitizeMarkdownHref('javascript:alert(1)'), '');
  assert.equal(sanitizeMarkdownHref('data:text/html,<script>'), '');
});

test('explorerUtils builds breadcrumbs, computes parent paths, and sorts details columns', () => {
  const crumbs = buildBreadcrumbs('/articles/gribo-workflow', '', 'Gribo 工作流', 'zh');
  assert.deepEqual(crumbs, [
    { label: '北风工作台', path: '/' },
    { label: '文章与飞书', path: '/articles' },
    { label: 'Gribo 工作流', path: '/articles/gribo-workflow' },
  ]);

  const enCrumbs = buildBreadcrumbs('/projects/24zhen', '', '24zhen', 'en');
  assert.deepEqual(enCrumbs, [
    { label: 'Beifeng Drive', path: '/' },
    { label: 'Projects', path: '/projects' },
    { label: '24zhen', path: '/projects/24zhen' },
  ]);

  assert.equal(getParentPath('/'), null);
  assert.equal(getParentPath('/articles'), '/');
  assert.equal(getParentPath('/articles/gribo-workflow'), '/articles');
  assert.equal(getParentPath('/projects/24zhen'), '/projects');

  const rows = [
    { title: 'B 项目', category: '工具', displayOrder: 2, updatedAt: '2026-11-01T00:00:00Z' },
    { title: 'A 项目', category: '开发', displayOrder: 1, updatedAt: '2026-11-10T00:00:00Z' },
  ];
  assert.deepEqual(
    sortExplorerItems(rows, 'name', 'asc').map((r) => r.title),
    ['A 项目', 'B 项目']
  );
  assert.deepEqual(
    sortExplorerItems(rows, 'date', 'desc').map((r) => r.title),
    ['A 项目', 'B 项目']
  );
});

test('editor undo/redo history stack records, deduplicates, truncates future on edit, and caps length', () => {
  let h = createEditorHistory('<p>初始</p>');
  assert.equal(h.entries.length, 1);
  assert.equal(h.index, 0);

  // Duplicate HTML is ignored
  h = pushEditorHistory(h, { html: '<p>初始</p>', blockIndex: 0, caretOffset: 2 });
  assert.equal(h.entries.length, 1);

  h = pushEditorHistory(h, { html: '<p>第二步</p>', blockIndex: 0, caretOffset: 3 });
  h = pushEditorHistory(h, { html: '<ol><li>第三步</li></ol>', blockIndex: 0, caretOffset: 3 });
  assert.equal(h.entries.length, 3);
  assert.equal(h.index, 2);

  const u1 = undoEditorHistory(h);
  assert.equal(u1.snapshot?.html, '<p>第二步</p>');
  h = u1.state;
  assert.equal(h.index, 1);

  const r1 = redoEditorHistory(h);
  assert.equal(r1.snapshot?.html, '<ol><li>第三步</li></ol>');

  // Pushing new branch after undo drops old redo tail
  h = pushEditorHistory(h, { html: '<p>新分支</p>', blockIndex: 0, caretOffset: 3 });
  assert.equal(h.entries.length, 3);
  assert.equal(h.entries[2].html, '<p>新分支</p>');
  assert.equal(redoEditorHistory(h).snapshot, null);

  // Capping maxEntries preserves most recent frames
  h = pushEditorHistory(h, { html: '<p>第四</p>', blockIndex: 0, caretOffset: 2 }, 3);
  assert.equal(h.entries.length, 3);
  assert.equal(h.entries[0].html, '<p>第二步</p>');
});

test('unwrapListItemInnerHtml unwraps accidental paragraph wrappers while preserving inline formatting', () => {
  assert.equal(
    unwrapListItemInnerHtml('<p><strong>重点</strong>内容</p>'),
    '<strong>重点</strong>内容'
  );
  assert.equal(
    unwrapListItemInnerHtml('<div>普通文字</div>'),
    '普通文字'
  );
  assert.equal(
    unwrapListItemInnerHtml('<span style="color: red;">彩色</span>正文'),
    '<span style="color: red;">彩色</span>正文'
  );
  assert.equal(unwrapListItemInnerHtml('<p></p>'), '<br/>');
});

test('media layout helpers, gutter media indicators, and transient editor attribute sanitization work cleanly', () => {
  assert.equal(clampMediaWidthPct(10), 25);
  assert.equal(clampMediaWidthPct(64.4), 64);
  assert.equal(clampMediaWidthPct(140), 100);
  assert.equal(clampMediaWidthPct(Number.NaN), 100);

  assert.deepEqual(getMediaAlignmentMargins('left'), {
    marginLeft: '0px',
    marginRight: 'auto',
    textAlign: 'left',
  });
  assert.deepEqual(getMediaAlignmentMargins('center'), {
    marginLeft: 'auto',
    marginRight: 'auto',
    textAlign: 'center',
  });
  assert.deepEqual(getMediaAlignmentMargins('right'), {
    marginLeft: 'auto',
    marginRight: '0px',
    textAlign: 'right',
  });

  assert.deepEqual(getBlockGutterIndicator('FIGURE', false, 'feishu-image'), {
    mode: 'handle',
    badge: 'IMG',
  });
  assert.deepEqual(getBlockGutterIndicator('DIV', false, 'feishu-video'), {
    mode: 'handle',
    badge: 'VID',
  });
  assert.deepEqual(getBlockGutterIndicator('DIV', false, 'feishu-media-row'), {
    mode: 'handle',
    badge: 'ROW',
  });

  assert.equal(contentToWysiwygHtml(''), '<p><br/></p>');

  const sanitized = sanitizeRichHtml(
    '<!--WYSIWYG--><div class="feishu-media-row" contenteditable="false" draggable="true" data-media-selected="true"><figure class="feishu-image" contenteditable="false"><img src="/a.png" /></figure></div>'
  );
  assert.equal(sanitized.includes('contenteditable'), false);
  assert.equal(sanitized.includes('draggable'), false);
  assert.equal(sanitized.includes('data-media-selected'), false);
  assert.equal(sanitized.includes('feishu-media-row'), true);

  const rawLive =
    '<figure class="feishu-image" data-block="image" contenteditable="false" draggable="true" data-media-selected="true" style="width: 60%;"><img src="/a.png" /></figure>';
  const cleanedHist = cleanEditorHtmlForHistory(rawLive);
  assert.equal(cleanedHist.includes('data-media-selected'), false);
  assert.equal(cleanedHist.includes('draggable'), false);
  assert.equal(cleanedHist.includes('width: 60%'), true);

  // Bidirectional symmetric/edge resize calculations
  assert.equal(
    resolveMediaResizeWidthPct({
      edge: 'right',
      align: 'center',
      startWidthPx: 400,
      deltaX: 50,
      containerWidth: 1000,
    }),
    50
  );
  assert.equal(
    resolveMediaResizeWidthPct({
      edge: 'left',
      align: 'center',
      startWidthPx: 400,
      deltaX: -50,
      containerWidth: 1000,
    }),
    50
  );
  assert.equal(
    resolveMediaResizeWidthPct({
      edge: 'left',
      align: 'right',
      startWidthPx: 400,
      deltaX: -100,
      containerWidth: 1000,
    }),
    50
  );
  assert.equal(
    resolveMediaResizeWidthPct({
      edge: 'right',
      align: 'left',
      startWidthPx: 400,
      deltaX: 100,
      containerWidth: 1000,
    }),
    50
  );

  // Drag drop zone detection (left/right side-by-side vs top/bottom reorder)
  const box = { left: 100, top: 200, width: 400, height: 200 };
  assert.equal(resolveMediaDropZone(box, 140, 300, true), 'left');
  assert.equal(resolveMediaDropZone(box, 460, 300, true), 'right');
  assert.equal(resolveMediaDropZone(box, 300, 240, true), 'before');
  assert.equal(resolveMediaDropZone(box, 300, 360, true), 'after');
  assert.equal(resolveMediaDropZone(box, 140, 240, false), 'before');
});

test('friend link 1:1 icon helpers normalize legacy covers and generate crisp monograms', () => {
  assert.equal(resolveFriendIconUrl(''), '');
  assert.equal(resolveFriendIconUrl('   '), '');
  assert.equal(resolveFriendIconUrl('/covers/project-24zhen.svg'), '');
  assert.equal(resolveFriendIconUrl(' /uploads/icon-square.png '), '/uploads/icon-square.png');
  assert.equal(resolveFriendIconUrl('https://example.com/favicon.png'), 'https://example.com/favicon.png');

  assert.equal(getFriendMonogram('24 帧官网'), '24');
  assert.equal(getFriendMonogram('  abc  '), 'AB');
  assert.equal(getFriendMonogram('北风博客'), '北风');
  assert.equal(getFriendMonogram(''), '友');
});

test('Feishu media 4-corner resize, centered toolbar clamping, and multi-column row drop placement behave accurately', () => {
  // 4-corner handle resizing
  assert.equal(
    resolveMediaResizeWidthPct({
      edge: 'top-right',
      align: 'center',
      startWidthPx: 400,
      deltaX: 50,
      containerWidth: 1000,
    }),
    50
  );
  assert.equal(
    resolveMediaResizeWidthPct({
      edge: 'top-left',
      align: 'center',
      startWidthPx: 400,
      deltaX: -50,
      containerWidth: 1000,
    }),
    50
  );
  assert.equal(
    resolveMediaResizeWidthPct({
      edge: 'bottom-left',
      align: 'left',
      startWidthPx: 400,
      deltaX: 100,
      containerWidth: 1000,
    }),
    50
  );
  assert.equal(
    resolveMediaResizeWidthPct({
      edge: 'bottom-right',
      align: 'right',
      startWidthPx: 400,
      deltaX: -100,
      containerWidth: 1000,
    }),
    50
  );

  // Centered toolbar positioning & edge clamping
  assert.equal(resolveCenteredToolbarLeft(400, 800, 48, 128), 400);
  assert.equal(resolveCenteredToolbarLeft(80, 800, 48, 128), 176); // clamped to gutter + halfBarWidth
  assert.equal(resolveCenteredToolbarLeft(760, 800, 48, 128), 672); // clamped to areaWidth - halfBarWidth

  // Multi-column row placement (outer top/bottom, column insert left/right, vertical stack inside col)
  const rowRect = { left: 100, right: 700, top: 200, bottom: 500 };
  const cols = [
    {
      left: 100,
      right: 390,
      top: 200,
      bottom: 500,
      items: [{ top: 200, bottom: 380 }],
    },
    {
      left: 410,
      right: 700,
      top: 200,
      bottom: 500,
      items: [{ top: 200, bottom: 500 }],
    },
  ];
  assert.deepEqual(
    resolveRowDropPlacement({ rowRect, cols, clientX: 300, clientY: 205, canInsertColumn: true }),
    { kind: 'row-outer', zone: 'before' }
  );
  assert.deepEqual(
    resolveRowDropPlacement({ rowRect, cols, clientX: 300, clientY: 495, canInsertColumn: true }),
    { kind: 'row-outer', zone: 'after' }
  );
  assert.deepEqual(
    resolveRowDropPlacement({ rowRect, cols, clientX: 680, clientY: 320, canInsertColumn: true }),
    { kind: 'col-insert', colIndex: 1, side: 'right' }
  );
  assert.deepEqual(
    resolveRowDropPlacement({ rowRect, cols, clientX: 250, clientY: 250, canInsertColumn: true }),
    { kind: 'col-stack', colIndex: 0, itemIndex: 0, zone: 'before' }
  );
  assert.deepEqual(
    resolveRowDropPlacement({ rowRect, cols, clientX: 250, clientY: 360, canInsertColumn: true }),
    { kind: 'col-stack', colIndex: 0, itemIndex: 0, zone: 'after' }
  );
});

test('appearance settings normalization, panel transparency semantics, and anime scroll walker pose math', () => {
  const normalized = normalizeAppearanceSettings({
    backgroundUrl: ' /uploads/bg-sky.png ',
    backgroundOpacity: 140,
    panelOpacity: -10,
    panelBlurPx: 99,
  });
  assert.equal(normalized.backgroundUrl, '/uploads/bg-sky.png');
  assert.equal(normalized.backgroundOpacity, 100);
  assert.equal(normalized.panelOpacity, 0);
  assert.equal(normalized.panelBlurPx, 24);
  assert.equal(normalized.motionEnhanced, true);
  assert.equal(normalized.clickParticlesEnabled, true);

  const disabledParticles = normalizeAppearanceSettings({
    clickParticlesEnabled: false,
  });
  assert.equal(disabledParticles.clickParticlesEnabled, false);

  const unsafeUrl = normalizeAppearanceSettings({
    backgroundUrl: 'javascript:alert(1)',
  });
  assert.equal(unsafeUrl.backgroundUrl, '');
  assert.equal(unsafeUrl.backgroundOpacity, DEFAULT_SITE_APPEARANCE.backgroundOpacity);
  assert.equal(unsafeUrl.panelOpacity, DEFAULT_SITE_APPEARANCE.panelOpacity);
  assert.equal(unsafeUrl.panelBlurPx, DEFAULT_SITE_APPEARANCE.panelBlurPx);
  assert.equal(DEFAULT_SITE_APPEARANCE.backgroundOpacity, 80);
  assert.equal(DEFAULT_SITE_APPEARANCE.panelOpacity, 50);
  assert.equal(DEFAULT_SITE_APPEARANCE.panelBlurPx, 3);
  assert.equal(unsafeUrl.clickParticlesEnabled, true);

  // Panel surface alpha: 0% transparency -> 1 (solid), 50% -> 0.5, 100% -> 0 (no panel fill)
  assert.equal(resolvePanelSurfaceAlpha(0, true), 1);
  assert.equal(resolvePanelSurfaceAlpha(50, true), 0.5);
  assert.equal(resolvePanelSurfaceAlpha(100, true), 0);
  assert.equal(resolvePanelSurfaceAlpha(80, false), 1);

  // Scroll walker pose math
  const walkingPose = resolveScrollWalkerPose({
    progress: 0.42,
    isScrolling: true,
    travelDistancePx: 18,
  });
  assert.equal(walkingPose.pct, 42);
  assert.equal(walkingPose.state, 'walking');
  assert.equal(walkingPose.leanDeg, 5);
  assert.notEqual(walkingPose.legSwingDeg, 0);

  const idlePose = resolveScrollWalkerPose({
    progress: 0.42,
    isScrolling: false,
    travelDistancePx: 18,
  });
  assert.equal(idlePose.state, 'idle');
  assert.equal(idlePose.legSwingDeg, 0);

  const arrivedPose = resolveScrollWalkerPose({
    progress: 1,
    isScrolling: false,
    travelDistancePx: 1000,
  });
  assert.equal(arrivedPose.pct, 100);
  assert.equal(arrivedPose.state, 'arrived');
  assert.equal(arrivedPose.expression, 'excited');
  assert.equal(arrivedPose.badgeSymbol, '★');

  // Interactive states: hover, drag, poke, resting, backward walking
  const hoverPose = resolveScrollWalkerPose({
    progress: 0.3,
    interaction: 'hover',
  });
  assert.equal(hoverPose.state, 'hovering');
  assert.equal(hoverPose.expression, 'happy');
  assert.equal(hoverPose.badgeSymbol, '♡');

  const dragPose = resolveScrollWalkerPose({
    progress: 0.55,
    direction: -1,
    interaction: 'drag',
    travelDistancePx: 120,
    dragVelocity: -14,
  });
  assert.equal(dragPose.state, 'dragging');
  assert.equal(dragPose.facing, -1);
  assert.equal(dragPose.expression, 'surprised');
  assert.ok(dragPose.bobY < 0);
  assert.equal(dragPose.badgeSymbol, '✦');

  const pokePose = resolveScrollWalkerPose({
    progress: 0.2,
    interaction: 'poke',
  });
  assert.equal(pokePose.state, 'poked');
  assert.equal(pokePose.badgeSymbol, '♡');
  assert.ok(pokePose.bobY < -3);

  const restingPose = resolveScrollWalkerPose({
    progress: 0.2,
    idleVariant: 'note',
  });
  assert.equal(restingPose.state, 'resting');
  assert.equal(restingPose.badgeSymbol, '♪');

  // Pointer scrubbing along track
  assert.equal(
    resolveTrackProgressFromPointer({
      clientX: 22,
      trackLeft: 0,
      trackWidth: 1048,
      padLeftPx: 22,
      padRightPx: 26,
    }),
    0
  );
  assert.equal(
    resolveTrackProgressFromPointer({
      clientX: 522,
      trackLeft: 0,
      trackWidth: 1048,
      padLeftPx: 22,
      padRightPx: 26,
    }),
    0.5
  );
  assert.equal(
    resolveTrackProgressFromPointer({
      clientX: 1200,
      trackLeft: 0,
      trackWidth: 1048,
      padLeftPx: 22,
      padRightPx: 26,
    }),
    1
  );

  // Chapter marker lookup
  const chapters = [
    { progress: 0.05, label: '前言' },
    { progress: 0.35, label: '一、从剧本拆解到多宫格分镜' },
    { progress: 0.72, label: '二、与飞书文档联动沉淀' },
  ];
  assert.equal(resolveActiveChapterLabel(chapters, 0.01), '');
  assert.equal(resolveActiveChapterLabel(chapters, 0.1), '前言');
  assert.equal(resolveActiveChapterLabel(chapters, 0.5), '一、从剧本拆解到多宫格分镜');
  assert.equal(resolveActiveChapterLabel(chapters, 0.8), '二、与飞书文档联动沉淀');
});

test('detectMediaMagicHeader verifies binary signatures including AVIF, WebP, BMP, MP4, WebM, and safe SVG', () => {
  assert.deepEqual(
    detectMediaMagicHeader(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    { ext: '.png', mime: 'image/png' }
  );
  assert.deepEqual(
    detectMediaMagicHeader(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46])),
    { ext: '.jpg', mime: 'image/jpeg' }
  );
  assert.deepEqual(
    detectMediaMagicHeader(new Uint8Array([0x42, 0x4d, 0x10, 0x00, 0x00, 0x00, 0x00, 0x00])),
    { ext: '.bmp', mime: 'image/bmp' }
  );
  assert.deepEqual(
    detectMediaMagicHeader(new TextEncoder().encode('RIFF\x00\x00\x00\x00WEBP')),
    { ext: '.webp', mime: 'image/webp' }
  );
  assert.deepEqual(
    detectMediaMagicHeader(new TextEncoder().encode('\x00\x00\x00\x1cftypavif')),
    { ext: '.avif', mime: 'image/avif' }
  );
  assert.deepEqual(
    detectMediaMagicHeader(new TextEncoder().encode('\x00\x00\x00\x18ftypisom')),
    { ext: '.mp4', mime: 'video/mp4' }
  );
  assert.deepEqual(
    detectMediaMagicHeader(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'image/svg+xml'),
    { ext: '.svg', mime: 'image/svg+xml' }
  );
  assert.equal(
    detectMediaMagicHeader(new TextEncoder().encode('<svg><script>alert(1)</script></svg>'), 'image/svg+xml'),
    null
  );
  assert.equal(detectMediaMagicHeader(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])), null);
});

test('Feishu media drag indicators align crisply, suppress no-op same-column splits, and chunk batch uploads cleanly', () => {
  // No-op detection for 1-item columns dropped onto own column or immediate neighbor seam
  assert.equal(
    isSameRowColumnNoOpDrop({ sourceColIndex: 1, sourceColItemCount: 1, targetColIndex: 1, side: 'left' }),
    true
  );
  assert.equal(
    isSameRowColumnNoOpDrop({ sourceColIndex: 1, sourceColItemCount: 1, targetColIndex: 0, side: 'right' }),
    true
  );
  assert.equal(
    isSameRowColumnNoOpDrop({ sourceColIndex: 1, sourceColItemCount: 1, targetColIndex: 2, side: 'left' }),
    true
  );
  // Moving across another column or moving out of a 2-item stacked column is a real move
  assert.equal(
    isSameRowColumnNoOpDrop({ sourceColIndex: 1, sourceColItemCount: 1, targetColIndex: 0, side: 'left' }),
    false
  );
  assert.equal(
    isSameRowColumnNoOpDrop({ sourceColIndex: 1, sourceColItemCount: 2, targetColIndex: 1, side: 'right' }),
    false
  );

  // Gap midpoint Y positioning
  assert.equal(
    resolveHorizontalGapLineY({ blockTop: 120, blockBottom: 180, prevBlockBottom: 100, zone: 'before' }),
    110
  );
  assert.equal(
    resolveHorizontalGapLineY({ blockTop: 120, blockBottom: 180, nextBlockTop: 204, zone: 'after' }),
    192
  );
  assert.equal(
    resolveHorizontalGapLineY({ blockTop: 40, blockBottom: 100, zone: 'before', edgeOffset: 6 }),
    34
  );

  // Vertical column split indicator aligns directly to editor bounds and column seam midpoints
  const splitMid = resolveColumnSplitIndicator({
    areaRect: { left: 100, top: 200 },
    editorRect: { left: 148, width: 720 },
    rowRect: { top: 320, bottom: 520, height: 200 },
    cols: [
      { left: 148, right: 498 },
      { left: 510, right: 868 },
    ],
    targetColIndex: 0,
    side: 'right',
  });
  assert.deepEqual(splitMid, {
    kind: 'vertical',
    top: 120,
    left: 404, // (498 + 510) / 2 - 100 = 504 - 100
    height: 200,
  });

  const splitLeftEdge = resolveColumnSplitIndicator({
    areaRect: { left: 100, top: 200 },
    editorRect: { left: 148, width: 720 },
    rowRect: { top: 320, bottom: 520, height: 200 },
    cols: [
      { left: 148, right: 498 },
      { left: 510, right: 868 },
    ],
    targetColIndex: 0,
    side: 'left',
  });
  assert.deepEqual(splitLeftEdge, {
    kind: 'vertical',
    top: 120,
    left: 48, // clamped cleanly to docLeft (148 - 100) rather than drifting +48px right
    height: 200,
  });

  // Batch upload chunking into neat 2-4 column rows without awkward orphan 1-item tail
  assert.deepEqual(chunkMediaRowSizes(1), [1]);
  assert.deepEqual(chunkMediaRowSizes(2), [2]);
  assert.deepEqual(chunkMediaRowSizes(4), [4]);
  assert.deepEqual(chunkMediaRowSizes(5), [3, 2]);
  assert.deepEqual(chunkMediaRowSizes(8), [4, 4]);
});

test('resolveSelectionBubblePosition handles full-paragraph ranges, zero bounding rects, and top-edge flip-below', () => {
  assert.deepEqual(
    resolveSelectionBubblePosition({
      rangeRect: { top: 380, bottom: 404, width: 680, height: 24 },
      areaTop: 200,
    }),
    { top: 132, flipBelow: false }
  );

  // First paragraph inside docArea (relTop < 48) but comfortably below sticky top bar -> floats cleanly above
  assert.deepEqual(
    resolveSelectionBubblePosition({
      rangeRect: { top: 385, bottom: 409, width: 680, height: 24 },
      areaTop: 377,
    }),
    { top: -40, flipBelow: false }
  );

  // Near top of viewport sticky header -> flips cleanly below selection
  assert.deepEqual(
    resolveSelectionBubblePosition({
      rangeRect: { top: 130, bottom: 154, width: 680, height: 24 },
      areaTop: 100,
    }),
    { top: 62, flipBelow: true }
  );

  // Zero rangeRect falls back to clientRects union
  assert.deepEqual(
    resolveSelectionBubblePosition({
      rangeRect: { top: 0, bottom: 0, width: 0, height: 0 },
      clientRects: [
        { top: 300, bottom: 320, width: 420, height: 20 },
        { top: 325, bottom: 345, width: 210, height: 20 },
      ],
      areaTop: 200,
    }),
    { top: 52, flipBelow: false }
  );

  // Zero rangeRect and empty clientRects falls back to blockRect
  assert.deepEqual(
    resolveSelectionBubblePosition({
      rangeRect: { top: 0, bottom: 0, width: 0, height: 0 },
      clientRects: [],
      blockRect: { top: 280, bottom: 310, width: 880, height: 30 },
      areaTop: 200,
    }),
    { top: 32, flipBelow: false }
  );
});

test('codeUtils normalizes languages, cleans pasted code, builds line numbers, tokenizes syntax, and splits rich HTML', () => {
  assert.equal(normalizeCodeLanguage('yml'), 'YAML');
  assert.equal(normalizeCodeLanguage('ts'), 'TypeScript');
  assert.equal(normalizeCodeLanguage('tsx'), 'TypeScript');
  assert.equal(normalizeCodeLanguage('sh'), 'Bash');
  assert.equal(normalizeCodeLanguage('py'), 'Python');
  assert.equal(normalizeCodeLanguage(''), 'Plain Text');
  assert.equal(normalizeCodeLanguage(undefined), 'Plain Text');

  assert.equal(
    normalizePastedCodeText('line1\r\n\u200Bline2\u00A0end\rline3'),
    'line1\nline2 end\nline3'
  );
  assert.deepEqual(normalizeCodeLineCount('a\nb\n'), ['a', 'b']);
  assert.equal(buildLineNumbersText('a\nb\nc\n'), '1\n2\n3');

  // YAML tokenization: comments, keys, numbers/booleans, and multiline string scalars
  const yamlTokens = tokenizeCodeLines(
    '# config\ncount: 25\nenabled: true\nprompt: |\n  男人哭着回头。\n',
    'yml'
  );
  assert.equal(yamlTokens.length, 5);
  assert.equal(yamlTokens[0][0].type, 'comment');
  assert.equal(yamlTokens[1].find((t) => t.text === 'count')?.type, 'key');
  assert.equal(yamlTokens[1].find((t) => t.text === '25')?.type, 'number');
  assert.equal(yamlTokens[2].find((t) => t.text === 'true')?.type, 'number');
  assert.equal(yamlTokens[3].find((t) => t.text === '|')?.type, 'operator');
  assert.equal(yamlTokens[4][0].type, 'string');

  // TypeScript tokenization: keywords, numbers, strings
  const tsTokens = tokenizeCodeLines('const total = 42;\nconst label = "ok";', 'ts');
  assert.equal(tsTokens[0].find((t) => t.text === 'const')?.type, 'keyword');
  assert.equal(tsTokens[0].find((t) => t.text === '42')?.type, 'number');
  assert.equal(tsTokens[1].find((t) => t.text === '"ok"')?.type, 'string');

  // JSON tokenization: keys and values
  const jsonTokens = tokenizeCodeLines('{"name": "beifeng", "count": 3}', 'json');
  assert.equal(jsonTokens[0].find((t) => t.text === '"name"')?.type, 'key');
  assert.equal(jsonTokens[0].find((t) => t.text === '"beifeng"')?.type, 'string');
  assert.equal(jsonTokens[0].find((t) => t.text === '3')?.type, 'number');

  // Fenced markdown -> WYSIWYG normalizes yml -> YAML and sets data-wrap="true"
  const wysiwygYaml = contentToWysiwygHtml('```yml\ntitle: test\n```');
  assert.equal(wysiwygYaml.includes('data-lang="YAML"'), true);
  assert.equal(wysiwygYaml.includes('data-wrap="true"'), true);

  // Split rich HTML into html and interactive code segments
  const segments = splitRichHtmlByCodeBlocks(
    '<p>Intro</p><pre class="feishu-codeblock" data-lang="yml" data-wrap="false" data-collapsed="true" data-height="240"><code>title: &quot;demo&quot;<br/>line: 2</code></pre><p>Outro</p>'
  );
  assert.equal(segments.length, 3);
  assert.deepEqual(segments[0], { kind: 'html', html: '<p>Intro</p>' });
  assert.deepEqual(segments[1], {
    kind: 'code',
    code: 'title: "demo"\nline: 2',
    lang: 'YAML',
    wrap: false,
    collapsed: true,
    heightPx: 240,
  });
  assert.deepEqual(segments[2], { kind: 'html', html: '<p>Outro</p>' });
});

