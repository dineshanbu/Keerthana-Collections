import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  Eye,
  GitBranch,
  GripVertical,
  MoreHorizontal,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../../../services/api';
import { SareeImage } from '../../../components/common/BrandElements';
import {
  buildHierarchicalList,
  computeEffectiveForNode,
  wouldCycleClient,
  type WorkspaceNode,
} from './catalogTypes';

interface CatalogTreeStepProps {
  nodes: WorkspaceNode[];
  selectedNodeId: number | null;
  loading: boolean;
  onSelectNode: (nodeId: number) => void;
  onOpenVisualBuilder: () => void;
  onManageAttributes: (nodeId: number) => void;
  onAddProduct: (nodeId: number) => void;
  onPreviewCategory: (node: WorkspaceNode) => void;
  onRefreshWorkspace: () => Promise<void>;
  onWorkspaceBroadcast: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface EditorFormState {
  mode: 'create' | 'edit';
  id?: number;
  name: string;
  slug: string;
  parentId: string;
  description: string;
  imageUrl: string;
  bannerUrl: string;
  displayOrder: string;
  showOnHomepage: boolean;
  showInNavigation: boolean;
  isActive: boolean;
  seoTitle: string;
  seoDescription: string;
}

export const CatalogTreeStep: React.FC<CatalogTreeStepProps> = ({
  nodes,
  selectedNodeId,
  loading,
  onSelectNode,
  onOpenVisualBuilder,
  onManageAttributes,
  onAddProduct,
  onPreviewCategory,
  onRefreshWorkspace,
  onWorkspaceBroadcast,
  showToast,
}) => {
  const [search, setSearch] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Set<number>>(new Set());
  const [dragRowId, setDragRowId] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: number; mode: 'inside' | 'before' } | null>(null);
  const [moreMenuId, setMoreMenuId] = useState<number | null>(null);
  const [savingHierarchy, setSavingHierarchy] = useState(false);

  // Create / Edit Slide-Over Drawer State
  const [drawerForm, setDrawerForm] = useState<EditorFormState | null>(null);
  const [drawerError, setDrawerError] = useState('');
  const [savingDrawer, setSavingDrawer] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);

  const flatHierarchy = useMemo(() => buildHierarchicalList(nodes), [nodes]);

  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Visibility filter respects collapse state unless searching
  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q) {
      return flatHierarchy.filter(
        ({ node }) =>
          node.name.toLowerCase().includes(q) || node.slug.toLowerCase().includes(q)
      );
    }

    const out: { node: WorkspaceNode; depth: number; hasChildren: boolean }[] = [];
    for (const item of flatHierarchy) {
      let ancestorId = item.node.parentId;
      let hidden = false;
      const seen = new Set<number>([item.node.id]);
      while (ancestorId && !seen.has(ancestorId)) {
        seen.add(ancestorId);
        if (collapsedIds.has(ancestorId)) {
          hidden = true;
          break;
        }
        ancestorId = byId.get(ancestorId)?.parentId ?? null;
      }
      if (!hidden) {
        const hasChildren = nodes.some((n) => n.parentId === item.node.id);
        out.push({ ...item, hasChildren });
      }
    }
    return out;
  }, [flatHierarchy, search, collapsedIds, byId, nodes]);

  const toggleCollapse = (id: number) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openCreateDrawer = (parentId: number | null = null) => {
    const parentObj = parentId ? byId.get(parentId) : null;
    setDrawerError('');
    setDrawerForm({
      mode: 'create',
      name: '',
      slug: '',
      parentId: parentId ? String(parentId) : '',
      description: parentObj ? `Curated ${parentObj.name} collection` : '',
      imageUrl: '',
      bannerUrl: '',
      displayOrder: String(nodes.filter((n) => n.parentId === parentId).length),
      showOnHomepage: !parentId,
      showInNavigation: true,
      isActive: true,
      seoTitle: '',
      seoDescription: '',
    });
  };

  const openEditDrawer = (node: WorkspaceNode) => {
    setDrawerError('');
    setDrawerForm({
      mode: 'edit',
      id: node.id,
      name: node.name,
      slug: node.slug,
      parentId: node.parentId ? String(node.parentId) : '',
      description: node.description || '',
      imageUrl: node.imageUrl || '',
      bannerUrl: node.bannerUrl || '',
      displayOrder: String(node.displayOrder ?? 0),
      showOnHomepage: node.showOnHomepage !== false,
      showInNavigation: node.showInNavigation !== false,
      isActive: node.isActive !== false,
      seoTitle: node.seoTitle || '',
      seoDescription: node.seoDescription || '',
    });
  };

  const uploadMediaFile = async (file: File, targetField: 'imageUrl' | 'bannerUrl') => {
    const setBusy = targetField === 'imageUrl' ? setUploadingThumb : setUploadingBanner;
    setBusy(true);
    setDrawerError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { data } = await api.post('/admin/media', fd);
      const url = data?.media?.imageUrl || data?.url;
      if (url) {
        setDrawerForm((prev) => (prev ? { ...prev, [targetField]: url } : prev));
        showToast('Image uploaded successfully.', 'success');
      } else {
        setDrawerError('Upload did not return a valid image URL.');
        showToast('Upload did not return a valid image URL.', 'error');
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Failed to upload image.';
      setDrawerError(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDrawer = async (e: React.FormEvent, saveAsDraftOnly = false) => {
    e.preventDefault();
    setDrawerError('');
    if (!drawerForm || drawerForm.name.trim().length < 2) {
      setDrawerError('Category name must be at least 2 characters.');
      showToast('Category name must be at least 2 characters.', 'error');
      return;
    }

    const parentIdNum = drawerForm.parentId ? Number(drawerForm.parentId) : null;
    if (
      drawerForm.mode === 'edit' &&
      drawerForm.id &&
      wouldCycleClient(drawerForm.id, parentIdNum, nodes)
    ) {
      setDrawerError('A category cannot be placed inside itself or its own subcategory.');
      showToast('A category cannot be placed inside itself or its own subcategory.', 'error');
      return;
    }

    setSavingDrawer(true);
    try {
      const payload = {
        name: drawerForm.name.trim(),
        slug: drawerForm.slug.trim() || undefined,
        parentId: parentIdNum,
        description: drawerForm.description.trim(),
        imageUrl: drawerForm.imageUrl.trim() || null,
        bannerUrl: drawerForm.bannerUrl.trim() || null,
        displayOrder: Number(drawerForm.displayOrder || 0),
        showOnHomepage: drawerForm.showOnHomepage,
        showInNavigation: drawerForm.showInNavigation,
        isActive: drawerForm.isActive,
        seoTitle: drawerForm.seoTitle.trim() || `${drawerForm.name.trim()} | Keerthana Collections`,
        seoDescription: drawerForm.seoDescription.trim() || drawerForm.description.trim(),
      };

      if (drawerForm.mode === 'create') {
        if (saveAsDraftOnly) {
          const { data } = await api.post('/admin/categories/draft', payload);
          if (data?.success && data.category?.id) {
            onSelectNode(data.category.id);
          }
          showToast('Saved new category as draft (preview before publishing).', 'info');
        } else {
          const { data } = await api.post('/admin/categories', payload);
          if (data?.success && data.category?.id) {
            onSelectNode(data.category.id);
          }
          showToast('Category created and live!', 'success');
        }
      } else if (drawerForm.id) {
        const targetNode = byId.get(drawerForm.id);
        if (saveAsDraftOnly) {
          await api.put('/admin/catalog/workspace/draft', {
            nodes: [
              {
                ...targetNode,
                ...payload,
                id: drawerForm.id,
                connections: targetNode?.directConnections || [],
              },
            ],
          });
          showToast('Saved category edits to draft.', 'info');
        } else {
          await api.put(`/admin/categories/${drawerForm.id}`, {
            ...payload,
            isPublished: true,
          });
          showToast('Category updated!', 'success');
        }
      }

      setDrawerForm(null);
      await onRefreshWorkspace();
      onWorkspaceBroadcast();
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Could not save category.';
      setDrawerError(msg);
      showToast(msg, 'error');
    } finally {
      setSavingDrawer(false);
    }
  };

  const handleToggleActive = async (node: WorkspaceNode) => {
    try {
      await api.put(`/admin/categories/${node.id}`, { isActive: !node.isActive });
      showToast(`${node.name} marked ${!node.isActive ? 'Active' : 'Inactive'}.`, 'info');
      await onRefreshWorkspace();
      onWorkspaceBroadcast();
    } catch {
      showToast('Could not update category status.', 'error');
    }
  };

  const handleDuplicate = async (node: WorkspaceNode) => {
    try {
      const { data } = await api.post(`/admin/categories/${node.id}/duplicate`);
      if (data?.success) {
        showToast(`Duplicated "${node.name}" safely.`, 'success');
        await onRefreshWorkspace();
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not duplicate category.', 'error');
    }
  };

  const handleDelete = async (node: WorkspaceNode) => {
    if (
      !window.confirm(
        `Archive or remove "${node.name}"? Products inside it remain safe and can be reassigned anytime.`
      )
    ) {
      return;
    }
    try {
      const { data } = await api.delete(`/admin/categories/${node.id}`);
      showToast(data?.message || 'Category removed safely.', 'info');
      await onRefreshWorkspace();
      onWorkspaceBroadcast();
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Unable to remove category.', 'error');
    }
  };

  const handleRowDrop = async (targetId: number | null, mode: 'inside' | 'before') => {
    if (dragRowId === null || savingHierarchy) return;
    const draggedNode = byId.get(dragRowId);
    setDropTarget(null);
    setDragRowId(null);
    if (!draggedNode || draggedNode.id === targetId) return;

    const targetObj = targetId ? byId.get(targetId) : null;
    const nextParentId =
      mode === 'inside' ? targetId : targetObj?.parentId ?? null;

    if (wouldCycleClient(draggedNode.id, nextParentId, nodes)) {
      showToast('Cannot move a category inside itself or its subcategory.', 'error');
      return;
    }

    // Recompute clean sibling ordering around target
    const siblings = nodes
      .filter((n) => (n.parentId || null) === (nextParentId || null) && n.id !== draggedNode.id)
      .sort((a, b) => Number(a.displayOrder || 0) - Number(b.displayOrder || 0) || a.id - b.id);

    if (mode === 'before' && targetObj) {
      const idx = siblings.findIndex((s) => s.id === targetObj.id);
      siblings.splice(idx >= 0 ? idx : siblings.length, 0, draggedNode);
    } else {
      siblings.push(draggedNode);
    }

    const siblingOrders = siblings.map((s, idx) => ({ id: s.id, displayOrder: idx }));
    setSavingHierarchy(true);
    try {
      await api.patch(`/admin/categories/${draggedNode.id}/hierarchy`, {
        parentId: nextParentId,
        displayOrder: siblingOrders.find((s) => s.id === draggedNode.id)?.displayOrder ?? 0,
        siblingOrders,
      });
      showToast(
        mode === 'inside' && targetObj
          ? `Moved "${draggedNode.name}" inside "${targetObj.name}".`
          : `Reordered "${draggedNode.name}" cleanly.`,
        'success'
      );
      await onRefreshWorkspace();
      onWorkspaceBroadcast();
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not update category order.', 'error');
    } finally {
      setSavingHierarchy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Main Card: Step 1 Categories & Subcategories Tree */}
      <div className="aarini-card p-4 sm:p-5 bg-[#FFFBF6] border-[#E5D1BA] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE6DF] pb-3">
          <div>
            <h3 className="font-serif text-lg sm:text-xl font-bold text-[#7A0E2E]">
              1. Categories &amp; Subcategories
            </h3>
            <p className="text-xs text-[#6B535A]">
              Build your category hierarchy cleanly. Drag rows to reorder or nest under another category.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8C6D75] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                placeholder="Filter tree…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: '2rem' }}
                className="aarini-input py-1.5 w-44 bg-white text-xs"
              />
            </div>

            <button
              type="button"
              onClick={() => setCollapsedIds(new Set())}
              className="aarini-btn-outline px-2.5 py-1.5 bg-white"
            >
              Expand All
            </button>
            <button
              type="button"
              onClick={() => setCollapsedIds(new Set(nodes.map((n) => n.id)))}
              className="aarini-btn-outline px-2.5 py-1.5 bg-white"
            >
              Collapse All
            </button>

            <button
              type="button"
              onClick={onOpenVisualBuilder}
              className="aarini-btn-outline px-3 py-1.5 font-semibold inline-flex items-center gap-1.5 bg-white border-[#D4A353]"
            >
              <GitBranch className="w-3.5 h-3.5 text-[#7A0E2E]" /> Visual Builder (Optional)
            </button>

            <button
              type="button"
              onClick={() => openCreateDrawer(null)}
              className="aarini-btn-primary px-3.5 py-1.5 font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Category
            </button>
          </div>
        </div>

        {/* Hierarchical Tree Table */}
        {loading ? (
          <div className="h-64 rounded-xl aarini-skeleton" />
        ) : visibleRows.length === 0 ? (
          <div className="rounded-xl bg-white border border-[#EFE6DF] p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-[#5B4048]">
              {search ? `No categories matched "${search}".` : 'No categories found yet.'}
            </p>
            <button
              type="button"
              onClick={() => openCreateDrawer(null)}
              className="aarini-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Create First Category
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#EFE6DF] bg-white">
            <table className="w-full text-xs">
              <thead className="bg-[#FDF4EF] text-[#5B4048] border-b border-[#EFE6DF]">
                <tr className="text-left">
                  <th className="py-2.5 px-3 font-bold">Category (Tree View)</th>
                  <th className="py-2.5 px-3 font-bold text-center">Products</th>
                  <th className="py-2.5 px-3 font-bold text-center">Subcategories</th>
                  <th className="py-2.5 px-3 font-bold text-center">Attributes</th>
                  <th className="py-2.5 px-3 font-bold text-center">Status</th>
                  <th className="py-2.5 px-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5ECE7]">
                {visibleRows.map(({ node, depth }) => {
                  const hasKids = nodes.some((n) => n.parentId === node.id);
                  const isCollapsed = collapsedIds.has(node.id);
                  const selected = selectedNodeId === node.id;
                  const effAttrCount = computeEffectiveForNode(node.id, nodes).filter(
                    (a) => !a.isInheritedDisabled
                  ).length;

                  const isDropInside = dropTarget?.id === node.id && dropTarget.mode === 'inside';
                  const isDropBefore = dropTarget?.id === node.id && dropTarget.mode === 'before';

                  return (
                    <tr
                      key={node.id}
                      draggable
                      onDragStart={() => setDragRowId(node.id)}
                      onDragEnd={() => {
                        setDragRowId(null);
                        setDropTarget(null);
                      }}
                      onDragOver={(e) => {
                        if (dragRowId === null || dragRowId === node.id) return;
                        e.preventDefault();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const mode = e.clientY - rect.top < 12 ? 'before' : 'inside';
                        setDropTarget({ id: node.id, mode });
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const mode = dropTarget?.mode || 'inside';
                        void handleRowDrop(node.id, mode);
                      }}
                      onClick={() => onSelectNode(node.id)}
                      className={`transition-colors cursor-pointer ${
                        isDropBefore
                          ? 'border-t-2 border-t-[#7A0E2E]'
                          : isDropInside
                          ? 'bg-[#FAEEE7] ring-2 ring-inset ring-[#7A0E2E]/40'
                          : selected
                          ? 'bg-[#FFF7F3]'
                          : 'hover:bg-[#FFFBF9]'
                      }`}
                    >
                      {/* Category Tree Cell */}
                      <td className="py-2.5 px-3 min-w-[260px]">
                        <div
                          className="flex items-center gap-2"
                          style={{ paddingLeft: `${depth * 24}px` }}
                        >
                          <span
                            title="Drag to reorder or drop onto another category to nest"
                            className="cursor-grab active:cursor-grabbing text-[#B2978D] hover:text-[#7A0E2E] shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>

                          {hasKids ? (
                            <button
                              type="button"
                              aria-label={isCollapsed ? 'Expand subcategories' : 'Collapse subcategories'}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleCollapse(node.id);
                              }}
                              className="w-5 h-5 rounded hover:bg-[#F3E6DF] flex items-center justify-center text-[#7A0E2E] shrink-0"
                            >
                              {isCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : (
                            <span className="w-5 text-center text-[#C4A696] shrink-0">
                              {depth > 0 ? '↳' : ''}
                            </span>
                          )}

                          <div className="w-9 h-9 rounded-lg overflow-hidden border border-[#E5D1BA] bg-[#FDF4EF] shrink-0">
                            <SareeImage src={node.imageUrl} alt={node.name} />
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-serif text-[13.5px] font-bold text-[#2D181E] truncate">
                                {node.name}
                              </span>
                              {(node.hasDraft || !node.isPublished) && (
                                <span className="px-1.5 py-0.5 rounded bg-[#FEF4E6] text-[#9A4D00] text-[9.5px] font-bold">
                                  Draft
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[#8C6D75] truncate">
                              /{node.slug}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Products */}
                      <td className="py-2.5 px-3 text-center font-semibold text-[#2D181E] tabular-nums">
                        {node.productCount}
                      </td>

                      {/* Subcategories */}
                      <td className="py-2.5 px-3 text-center font-semibold text-[#5B4048] tabular-nums">
                        {node.subcategoryCount}
                      </td>

                      {/* Connected Attributes */}
                      <td className="py-2.5 px-3 text-center">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FDF4EF] border border-[#EEDAD0] font-bold text-[#7A0E2E] tabular-nums">
                          {effAttrCount}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-2.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(node)}
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold transition-colors ${
                            node.isActive
                              ? 'bg-[#DDF1E2] text-[#1F6E3D] hover:bg-[#CAE7D2]'
                              : 'bg-[#F5EBEB] text-[#8C4D58] hover:bg-[#ECD9D9]'
                          }`}
                        >
                          {node.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5 relative">
                          <button
                            type="button"
                            onClick={() => openEditDrawer(node)}
                            className="px-2.5 py-1 rounded-lg border border-[#E5D1BA] bg-white hover:bg-[#FDF4EF] text-[#3B232A] font-medium inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3 text-[#7A0E2E]" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => openCreateDrawer(node.id)}
                            className="px-2.5 py-1 rounded-lg border border-[#E5D1BA] bg-white hover:bg-[#FDF4EF] text-[#3B232A] font-medium inline-flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3 text-[#7A0E2E]" /> Add Subcategory
                          </button>
                          <button
                            type="button"
                            onClick={() => onManageAttributes(node.id)}
                            className="px-2.5 py-1 rounded-lg border border-[#E5D1BA] bg-white hover:bg-[#FDF4EF] text-[#3B232A] font-medium inline-flex items-center gap-1"
                          >
                            <Sparkles className="w-3 h-3 text-[#7A0E2E]" /> Manage Attributes
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddProduct(node.id)}
                            className="px-2.5 py-1 rounded-lg border border-[#E5D1BA] bg-white hover:bg-[#FDF4EF] text-[#3B232A] font-medium inline-flex items-center gap-1"
                          >
                            <ShoppingBag className="w-3 h-3 text-[#7A0E2E]" /> Add Product
                          </button>
                          <button
                            type="button"
                            onClick={() => onPreviewCategory(node)}
                            className="px-2.5 py-1 rounded-lg border border-[#E5D1BA] bg-white hover:bg-[#FDF4EF] text-[#3B232A] font-medium inline-flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3 text-[#7A0E2E]" /> Preview
                          </button>
                          <button
                            type="button"
                            aria-label="More category actions"
                            onClick={() =>
                              setMoreMenuId(moreMenuId === node.id ? null : node.id)
                            }
                            className="p-1.5 rounded-lg border border-[#E5D1BA] bg-white hover:bg-[#FDF4EF] text-[#5B4048]"
                          >
                            <MoreHorizontal className="w-3.5 h-3.5" />
                          </button>

                          {moreMenuId === node.id && (
                            <div className="absolute right-0 top-8 z-30 w-44 rounded-xl bg-white border border-[#E5D1BA] shadow-xl p-1 text-left">
                              <button
                                type="button"
                                onClick={() => {
                                  setMoreMenuId(null);
                                  void handleDuplicate(node);
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#FDF4EF] flex items-center gap-2 text-[#3B232A]"
                              >
                                <Copy className="w-3.5 h-3.5 text-[#7A0E2E]" /> Duplicate Category
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setMoreMenuId(null);
                                  void handleToggleActive(node);
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#FDF4EF] flex items-center gap-2 text-[#3B232A]"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#7A0E2E]" />{' '}
                                {node.isActive ? 'Deactivate' : 'Activate'}
                              </button>
                              {node.parentId && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setMoreMenuId(null);
                                    await api.patch(`/admin/categories/${node.id}/hierarchy`, {
                                      parentId: null,
                                    });
                                    showToast(`Moved "${node.name}" to Top-Level Root.`, 'info');
                                    await onRefreshWorkspace();
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#FDF4EF] flex items-center gap-2 text-[#3B232A]"
                                >
                                  <GitBranch className="w-3.5 h-3.5 text-[#7A0E2E]" /> Move to Top Level
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setMoreMenuId(null);
                                  void handleDelete(node);
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#FFF0F0] flex items-center gap-2 text-[#B3263A]"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Delete Category
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Dropzone helper to promote any dragged category cleanly to Root Level */}
        {dragRowId !== null && (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void handleRowDrop(null, 'before');
            }}
            className="rounded-xl border-2 border-dashed border-[#7A0E2E] bg-[#FAEEE7] py-2.5 text-center text-xs font-semibold text-[#7A0E2E]"
          >
            Drop here to make this a Top-Level Main Category
          </div>
        )}
      </div>

      {/* Clean Slide-Over Drawer: Add Category / Add Subcategory / Edit Category */}
      {drawerForm && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end">
          <div className="bg-[#FFF9F6] border-l border-[#E5D1BA] w-full max-w-lg h-full overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-5 text-xs">
            <div className="flex items-center justify-between border-b border-[#EFE6DF] pb-3">
              <div>
                <h3 className="font-serif text-xl font-bold text-[#7A0E2E]">
                  {drawerForm.mode === 'create'
                    ? drawerForm.parentId
                      ? 'Add Subcategory'
                      : 'Add New Category'
                    : `Edit Category — ${drawerForm.name}`}
                </h3>
                <p className="text-[11px] text-[#6B535A]">
                  Configure details, parent nesting, thumbnail &amp; banner images, and SEO.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerForm(null)}
                className="p-1.5 rounded-lg border border-[#E5D1BA] bg-white text-[#5B4048]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveDrawer(e, false)} className="space-y-4">
              {drawerError && (
                <div className="rounded-xl bg-[#FFE4E4] border border-[#F5B7BD] text-[#9E1C28] px-3.5 py-2.5 text-xs font-semibold">
                  {drawerError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Category Name *</label>
                  <input
                    required
                    value={drawerForm.name}
                    onChange={(e) => setDrawerForm({ ...drawerForm, name: e.target.value })}
                    placeholder="e.g. Kanchipuram Silk"
                    className="aarini-input bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">URL Slug</label>
                  <input
                    value={drawerForm.slug}
                    onChange={(e) => setDrawerForm({ ...drawerForm, slug: e.target.value })}
                    placeholder="auto-generated-from-name"
                    className="aarini-input bg-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Parent Category</label>
                  <select
                    value={drawerForm.parentId}
                    onChange={(e) => setDrawerForm({ ...drawerForm, parentId: e.target.value })}
                    className="aarini-input bg-white"
                  >
                    <option value="">None (Top-Level Root)</option>
                    {nodes
                      .filter(
                        (n) =>
                          drawerForm.mode === 'create' ||
                          (n.id !== drawerForm.id &&
                            !wouldCycleClient(drawerForm.id || 0, n.id, nodes))
                      )
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Display Order</label>
                  <input
                    type="number"
                    value={drawerForm.displayOrder}
                    onChange={(e) =>
                      setDrawerForm({ ...drawerForm, displayOrder: e.target.value })
                    }
                    className="aarini-input bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={drawerForm.description}
                  onChange={(e) => setDrawerForm({ ...drawerForm, description: e.target.value })}
                  className="aarini-input bg-white"
                />
              </div>

              {/* Drag-Drop Image & Banner Uploads with Preview, Replace & Remove */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    {
                      field: 'imageUrl',
                      label: 'Category Thumbnail',
                      busy: uploadingThumb,
                      val: drawerForm.imageUrl,
                    },
                    {
                      field: 'bannerUrl',
                      label: 'Storefront Hero Banner',
                      busy: uploadingBanner,
                      val: drawerForm.bannerUrl,
                    },
                  ] as const
                ).map((slot) => (
                  <div
                    key={slot.field}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file) void uploadMediaFile(file, slot.field);
                    }}
                    className="rounded-xl border border-dashed border-[#DFCBBF] bg-white p-3 space-y-2"
                  >
                    <div className="font-semibold text-[#5B4048] flex items-center justify-between">
                      <span>{slot.label}</span>
                      {slot.val && (
                        <button
                          type="button"
                          onClick={() => setDrawerForm({ ...drawerForm, [slot.field]: '' })}
                          className="text-[10.5px] text-[#B3263A] font-semibold hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    {slot.val ? (
                      <div className="aspect-video rounded-lg overflow-hidden border border-[#E5D1BA] bg-[#FDF4EF]">
                        <SareeImage src={slot.val} alt={slot.label} className="w-full h-full object-cover" />
                      </div>
                    ) : (
                      <div className="aspect-video rounded-lg bg-[#FDF4EF] flex flex-col items-center justify-center text-[#8C6D75] text-[10.5px]">
                        <Upload className="w-4 h-4 text-[#7A0E2E] mb-1" />
                        Drag &amp; drop image
                      </div>
                    )}
                    <label className="aarini-btn-outline w-full py-1.5 text-center font-semibold inline-block cursor-pointer">
                      {slot.busy ? 'Uploading…' : slot.val ? 'Replace Image' : 'Choose Image'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void uploadMediaFile(file, slot.field);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <input
                      placeholder="Or paste image URL…"
                      value={slot.val}
                      onChange={(e) =>
                        setDrawerForm({ ...drawerForm, [slot.field]: e.target.value })
                      }
                      className="aarini-input py-1 text-[11px] bg-[#FFFDFB]"
                    />
                  </div>
                ))}
              </div>

              {/* SEO & Visibility */}
              <div className="rounded-xl bg-white border border-[#EFE6DF] p-3.5 space-y-2.5">
                <div className="font-bold text-[#7A0E2E]">SEO &amp; Storefront Visibility</div>
                <input
                  placeholder="SEO Title"
                  value={drawerForm.seoTitle}
                  onChange={(e) => setDrawerForm({ ...drawerForm, seoTitle: e.target.value })}
                  className="aarini-input bg-[#FFFDFB]"
                />
                <textarea
                  rows={2}
                  placeholder="SEO Meta Description"
                  value={drawerForm.seoDescription}
                  onChange={(e) =>
                    setDrawerForm({ ...drawerForm, seoDescription: e.target.value })
                  }
                  className="aarini-input bg-[#FFFDFB]"
                />
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={drawerForm.isActive}
                      onChange={(e) =>
                        setDrawerForm({ ...drawerForm, isActive: e.target.checked })
                      }
                      className="accent-[#7A0E2E]"
                    />
                    <span>Active</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={drawerForm.showInNavigation}
                      onChange={(e) =>
                        setDrawerForm({ ...drawerForm, showInNavigation: e.target.checked })
                      }
                      className="accent-[#7A0E2E]"
                    />
                    <span>In Menu</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={drawerForm.showOnHomepage}
                      onChange={(e) =>
                        setDrawerForm({ ...drawerForm, showOnHomepage: e.target.checked })
                      }
                      className="accent-[#7A0E2E]"
                    />
                    <span>Homepage</span>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#EFE6DF]">
                <button
                  type="button"
                  onClick={() => setDrawerForm(null)}
                  className="aarini-btn-outline px-4 py-2 bg-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingDrawer || uploadingThumb || uploadingBanner}
                  onClick={(e) => void handleSaveDrawer(e, true)}
                  className="aarini-btn-outline px-4 py-2 font-semibold bg-white disabled:opacity-50"
                >
                  Save as Draft
                </button>
                <button
                  type="submit"
                  disabled={savingDrawer || uploadingThumb || uploadingBanner}
                  className="aarini-btn-primary px-5 py-2 font-semibold disabled:opacity-50"
                >
                  {savingDrawer
                    ? 'Saving…'
                    : drawerForm.mode === 'create'
                    ? 'Create & Publish'
                    : 'Save & Publish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
