import { toJsxRuntime, type Options } from 'hast-util-to-jsx-runtime';
import * as jsxRuntime from 'react/jsx-runtime';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

const processor = unified().use(remarkParse).use(remarkRehype);

export function renderMarkdown(source: string, components: Options['components']) {
  const tree = processor.runSync(processor.parse(source));
  return toJsxRuntime(tree, { ...jsxRuntime, components });
}
