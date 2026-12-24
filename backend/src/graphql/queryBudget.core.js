// Called after GraphQL validation (fragment cycles are already rejected).
// Limit expanded selections and root resolver calls, including aliases/fragments.
export function isWithinQueryBudget(operation, document, { maxRootFields = 12, maxSelections = 500 } = {}) {
  const fragments = new Map(document.definitions
    .filter(node => node.kind === "FragmentDefinition")
    .map(node => [node.name.value, node]));
  let roots = 0, selections = 0;
  const stack = [{ selectionSet: operation.selectionSet, depth: 0 }];

  while (stack.length) {
    const { selectionSet, depth } = stack.pop();
    for (const node of selectionSet?.selections || []) {
      if (++selections > maxSelections) return false;
      if (node.kind === "Field") {
        if (depth === 0 && ++roots > maxRootFields) return false;
        if (node.selectionSet) stack.push({ selectionSet: node.selectionSet, depth: depth + 1 });
      } else if (node.kind === "InlineFragment") {
        stack.push({ selectionSet: node.selectionSet, depth });
      } else if (node.kind === "FragmentSpread") {
        const fragment = fragments.get(node.name.value);
        if (fragment) stack.push({ selectionSet: fragment.selectionSet, depth });
      }
    }
  }
  return true;
}
