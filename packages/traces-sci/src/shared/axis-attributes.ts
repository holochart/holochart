/** The cartesian axis' attribute declarations, reused by the other kinds of axes of this package. */
import { xaxisSchema, type Children, type EditType, type SchemaNode } from '@mk7s/holochart-core';

/** A copy of a schema node with `editType` set on it and every descendant. */
export function withEdit<N extends SchemaNode>(node: N, editType: EditType): N {
  if (node.kind === 'attr') return { ...node, editType };
  if (node.kind === 'items') return { ...node, editType, item: withEdit(node.item, editType) };
  const children: Record<string, SchemaNode> = {};
  for (const [k, v] of Object.entries(node.children)) children[k] = withEdit(v, editType);
  return { ...node, editType, children };
}

/** The cartesian axis declarations of `keys`, with `editType`. */
export function pick(keys: readonly string[], editType: EditType): Children {
  const axis = xaxisSchema.children as Children;
  const out: Record<string, SchemaNode> = {};
  for (const k of keys) {
    const node = axis[k];
    if (node) out[k] = withEdit(node, editType);
  }
  return out;
}

/** `node` with an example value, for its generated type. */
export const withExample = <N extends SchemaNode>(node: N, example: unknown): N => ({
  ...node,
  examples: [example],
});
