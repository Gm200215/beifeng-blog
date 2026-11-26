const importedDocument = /data-lark-record-data|lark-record-clipboard|\bace-line\b|\bimage-uploaded\b/i;
const foreignBlock = '.ace-line, .image-uploaded, [class*="old-record-id-"]';
const preservedStyles = ['color', 'background-color', 'font-weight', 'font-style', 'font-size', 'text-decoration', 'text-align'] as const;

function isSafeLink(value: string, image: boolean): boolean {
  if (!value.trim() || /[\r\n\t\\]/.test(value)) return false;
  try {
    const url = new URL(value, document.baseURI);
    return url.protocol === 'https:' || url.protocol === 'http:' || (!image && url.protocol === 'mailto:');
  } catch {
    return false;
  }
}

export function normalizeImportedEditorHtml(html: string): string | null {
  if (!importedDocument.test(html)) return null;

  const template = document.createElement('template');
  template.innerHTML = html;
  const root = template.content;
  root.querySelectorAll('script,style,link,meta,base,iframe,object,embed,svg,math,template').forEach(node => node.remove());

  for (const marker of root.querySelectorAll('.lark-record-clipboard, [data-lark-record-data]')) {
    if (marker.tagName !== 'SPAN') continue;
    const parent = marker.parentElement;
    marker.replaceWith(...marker.childNodes);
    if (parent?.tagName === 'P' && !parent.children.length && !parent.textContent?.trim()) parent.remove();
  }

  const unwrapDocument = (container: DocumentFragment): void => {
    for (const block of Array.from(container.children)) {
      if (block.tagName === 'DIV' && !block.matches('.ace-line, .image-uploaded, [class*="feishu-"], [data-block]') &&
          block.querySelector(foreignBlock)) {
        const contents = document.createDocumentFragment();
        contents.append(...block.childNodes);
        unwrapDocument(contents);
        block.replaceWith(contents);
      }
    }
  };
  unwrapDocument(root);

  for (const line of root.querySelectorAll('div.ace-line')) {
    if (line.querySelector('div, p, h1, h2, h3, ul, ol, table, pre, blockquote')) continue;
    const paragraph = document.createElement('p');
    paragraph.setAttribute('style', line.getAttribute('style') ?? '');
    paragraph.append(...line.childNodes);
    if (!paragraph.hasChildNodes()) paragraph.append(document.createElement('br'));
    line.replaceWith(paragraph);
  }

  for (const block of root.querySelectorAll('.image-uploaded')) {
    const image = block.querySelector('img');
    if (!image) continue;
    const figure = document.createElement('figure');
    figure.className = 'feishu-image';
    figure.dataset.block = 'image';
    figure.dataset.align = 'center';
    figure.style.width = '100%';
    figure.append(image);
    const caption = block.querySelector('figcaption');
    if (caption) figure.append(caption);
    block.replaceWith(figure);
  }

  for (const element of root.querySelectorAll<HTMLElement>('*')) {
    const formatting = preservedStyles.map(property => [property, element.style?.getPropertyValue(property)] as const);
    const width = element.classList.contains('feishu-image') ? element.style.width : '';
    for (const attr of Array.from(element.attributes)) {
      const name = attr.name.toLowerCase();
      if (name === 'style' || name === 'contenteditable' || name === 'draggable' ||
          name.startsWith('on') || name.startsWith('data-lark-') || name.startsWith('data-ace-') ||
          name === 'id' || name === 'srcset' || name === 'srcdoc' || name === 'formaction' ||
          ((name === 'href' || name === 'src') && !isSafeLink(attr.value, name === 'src'))) {
        element.removeAttribute(attr.name);
      }
    }
    for (const cls of Array.from(element.classList)) {
      if (cls === 'ace-line' || cls === 'gallery' || cls === 'image-uploaded' || cls.startsWith('old-record-id-')) {
        element.classList.remove(cls);
      }
    }
    if (!element.classList.length) element.removeAttribute('class');
    for (const [property, value] of formatting) if (value) element.style?.setProperty(property, value);
    if (width) element.style.width = width;
  }
  return template.innerHTML.trim();
}
