export interface WorkspaceConnection {
  groupId: number;
  isRequired: boolean;
  showInProduct: boolean;
  showInFilters: boolean;
  isOverride?: boolean;
  isInheritedDisabled?: boolean;
  allowedValueIds: number[] | null;
  displayOrder: number;
}

export interface WorkspaceNode {
  id: number;
  name: string;
  slug: string;
  parentId: number | null;
  description: string;
  imageUrl: string;
  bannerUrl: string;
  iconName: string;
  displayOrder: number;
  canvasX: number | null;
  canvasY: number | null;
  showOnHomepage: boolean;
  showInNavigation: boolean;
  isActive: boolean;
  isPublished: boolean;
  hasDraft: boolean;
  seoTitle: string;
  seoDescription: string;
  productCount: number;
  directProductCount: number;
  subcategoryCount: number;
  directConnections: WorkspaceConnection[];
}

export interface WorkspaceGroup {
  id: number;
  name: string;
  slug: string;
  selectionType: 'single' | 'multi';
  inputType: 'dropdown' | 'checkbox' | 'chips' | 'swatch';
  displayOrder?: number;
  isActive: boolean;
  globalProductCount?: number;
  values: {
    id: number;
    groupId: number;
    value: string;
    slug: string;
    colorHex?: string | null;
    displayOrder: number;
    isActive: boolean;
  }[];
}

export interface EffectiveConnection {
  groupId: number;
  isRequired: boolean;
  showInProduct: boolean;
  showInFilters: boolean;
  allowedValueIds: number[] | null;
  displayOrder: number;
  inheritedFromCategoryId: number | null;
  inheritedFromName: string | null;
  isOverride: boolean;
  isInheritedDisabled: boolean;
}

export type CatalogWorkflowStep = 1 | 2 | 3 | 4;

export function getAncestorsClient(nodeId: number, nodes: WorkspaceNode[]): WorkspaceNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain: WorkspaceNode[] = [];
  const seen = new Set<number>();
  let cur: number | null = nodeId;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const n = byId.get(cur);
    if (!n) break;
    chain.unshift(n);
    cur = n.parentId && byId.has(n.parentId) ? n.parentId : null;
  }
  return chain;
}

export function wouldCycleClient(
  nodeId: number,
  candidateParentId: number | null,
  nodes: WorkspaceNode[]
): boolean {
  if (!candidateParentId) return false;
  if (candidateParentId === nodeId) return true;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const seen = new Set<number>([nodeId]);
  let cur: number | null = candidateParentId;
  while (cur) {
    if (seen.has(cur)) return true;
    seen.add(cur);
    const n = byId.get(cur);
    cur = n?.parentId && byId.has(n.parentId) ? n.parentId : null;
  }
  return false;
}

export function computeEffectiveForNode(
  nodeId: number,
  nodes: WorkspaceNode[]
): EffectiveConnection[] {
  const chain = getAncestorsClient(nodeId, nodes);
  const merged = new Map<number, EffectiveConnection>();
  for (const item of chain) {
    const isSelf = item.id === nodeId;
    for (const c of item.directConnections) {
      const existing = merged.get(c.groupId);
      if (isSelf && c.isInheritedDisabled) {
        if (existing) {
          merged.set(c.groupId, {
            ...existing,
            isOverride: true,
            isInheritedDisabled: true,
            showInProduct: false,
            showInFilters: false,
          });
        }
        continue;
      }
      if (!existing) {
        merged.set(c.groupId, {
          groupId: c.groupId,
          isRequired: c.isRequired,
          showInProduct: c.showInProduct !== false,
          showInFilters: c.showInFilters !== false,
          allowedValueIds: c.allowedValueIds ?? null,
          displayOrder: c.displayOrder,
          inheritedFromCategoryId: isSelf ? null : item.id,
          inheritedFromName: isSelf ? null : item.name,
          isOverride: isSelf && Boolean(c.isOverride),
          isInheritedDisabled: false,
        });
      } else {
        merged.set(c.groupId, {
          groupId: c.groupId,
          isRequired: c.isRequired,
          showInProduct: c.showInProduct !== false,
          showInFilters: c.showInFilters !== false,
          allowedValueIds: c.allowedValueIds ?? null,
          displayOrder: isSelf ? c.displayOrder : existing.displayOrder,
          inheritedFromCategoryId: existing.inheritedFromCategoryId || (isSelf ? null : item.id),
          inheritedFromName: existing.inheritedFromName || (isSelf ? null : item.name),
          isOverride: isSelf ? true : existing.isOverride,
          isInheritedDisabled: Boolean(c.isInheritedDisabled),
        });
      }
    }
  }
  return Array.from(merged.values()).sort((a, b) => a.displayOrder - b.displayOrder);
}

export function buildHierarchicalList(
  nodes: WorkspaceNode[]
): { node: WorkspaceNode; depth: number }[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const result: { node: WorkspaceNode; depth: number }[] = [];
  const visited = new Set<number>();

  const sortSiblings = (a: WorkspaceNode, b: WorkspaceNode) =>
    Number(a.displayOrder || 0) - Number(b.displayOrder || 0) || a.id - b.id;

  const walk = (parentId: number | null, depth: number) => {
    const children = nodes
      .filter((n) => {
        const effParent = n.parentId && byId.has(n.parentId) ? n.parentId : null;
        return effParent === parentId;
      })
      .sort(sortSiblings);
    for (const c of children) {
      if (visited.has(c.id)) continue;
      visited.add(c.id);
      result.push({ node: c, depth });
      walk(c.id, depth + 1);
    }
  };

  walk(null, 0);
  // Safety net: ensure any cyclic or unlinked node is still visible
  for (const n of nodes) {
    if (!visited.has(n.id)) {
      result.push({ node: n, depth: 0 });
    }
  }
  return result;
}

export function autoArrangeLayout(
  list: WorkspaceNode[],
  collapsedIds: Set<number>
): WorkspaceNode[] {
  const byId = new Map(list.map((n) => [n.id, n]));
  const childrenMap = new Map<number | null, WorkspaceNode[]>();
  for (const n of list) {
    const pid = n.parentId && byId.has(n.parentId) ? n.parentId : null;
    const arr = childrenMap.get(pid) || [];
    arr.push(n);
    childrenMap.set(pid, arr);
  }
  for (const arr of childrenMap.values()) {
    arr.sort((a, b) => Number(a.displayOrder || 0) - Number(b.displayOrder || 0) || a.id - b.id);
  }

  const posMap = new Map<number, { x: number; y: number }>();
  let leafY = 48;

  const walk = (node: WorkspaceNode, depth: number): number => {
    const kids = collapsedIds.has(node.id) ? [] : childrenMap.get(node.id) || [];
    const x = 48 + depth * 330;
    if (kids.length === 0) {
      const y = leafY;
      leafY += 196;
      posMap.set(node.id, { x, y });
      return y;
    }
    const ys = kids.map((k) => walk(k, depth + 1));
    const midY = Math.round((ys[0] + ys[ys.length - 1]) / 2);
    posMap.set(node.id, { x, y: midY });
    return midY;
  };

  const roots = childrenMap.get(null) || [];
  for (const r of roots) {
    walk(r, 0);
    leafY += 26;
  }

  return list.map((n) => {
    const pos = posMap.get(n.id);
    return pos ? { ...n, canvasX: pos.x, canvasY: pos.y } : n;
  });
}
