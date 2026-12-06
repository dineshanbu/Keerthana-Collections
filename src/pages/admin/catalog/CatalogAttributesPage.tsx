import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Link2,
  Plus,
  RefreshCw,
  Sliders,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../../services/api';
import { broadcastCatalogPreviewRefresh } from './RealStorefrontPreview';
import { CatalogAttributeConnectStep } from './CatalogAttributeConnectStep';
import type { WorkspaceNode } from './catalogTypes';

interface AttrValue {
  id: number;
  groupId: number;
  value: string;
  slug: string;
  colorHex?: string | null;
  displayOrder: number;
  isActive: boolean;
  globalProductCount?: number;
}

interface AttrGroup {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  iconName?: string | null;
  selectionType: 'single' | 'multi';
  inputType: 'dropdown' | 'checkbox' | 'chips' | 'swatch';
  displayOrder: number;
  isActive: boolean;
  values: AttrValue[];
}

interface UnmatchedLegacyItem {
  productId: number;
  productName: string;
  sku: string;
  groupId: number;
  groupName: string;
  groupSlug: string;
  legacyText: string;
  productAttrId?: number;
}

interface CatalogAttributesPageProps {
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onUpdated?: () => Promise<void> | void;
}

const INPUT_CONTROL_OPTIONS = [
  { key: 'chips', label: 'Selectable Chips' },
  { key: 'dropdown', label: 'Dropdown Menu' },
  { key: 'checkbox', label: 'Checkboxes' },
  { key: 'swatch', label: 'Colour Swatches' },
] as const;

export const CatalogAttributesPage: React.FC<CatalogAttributesPageProps> = ({ showToast, onUpdated }) => {
  const [subTab, setSubTab] = useState<'library' | 'connect'>('library');
  const [nodes, setNodes] = useState<WorkspaceNode[]>([]);
  const [connectCatId, setConnectCatId] = useState<number | null>(null);
  const [groups, setGroups] = useState<AttrGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  // Create new group form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newSelType, setNewSelType] = useState<'single' | 'multi'>('single');
  const [newInputType, setNewInputType] = useState<'dropdown' | 'checkbox' | 'chips' | 'swatch'>('chips');

  // Edit group state
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editSelType, setEditSelType] = useState<'single' | 'multi'>('single');
  const [editInputType, setEditInputType] = useState<'dropdown' | 'checkbox' | 'chips' | 'swatch'>('chips');
  const [editOrder, setEditOrder] = useState('1');
  const [editActive, setEditActive] = useState(true);
  const [savingGroup, setSavingGroup] = useState(false);

  // Value management
  const [newValText, setNewValText] = useState('');
  const [newValHex, setNewValHex] = useState('#7A0E2E');
  const [addingVal, setAddingVal] = useState(false);
  const [editingValId, setEditingValId] = useState<number | null>(null);
  const [editValText, setEditValText] = useState('');
  const [editValHex, setEditValHex] = useState('');

  // Legacy reconciliation
  const [showReconcile, setShowReconcile] = useState(false);
  const [unmatchedLegacy, setUnmatchedLegacy] = useState<UnmatchedLegacyItem[]>([]);
  const [reconcileTargetMap, setReconcileTargetMap] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [wsRes, recRes] = await Promise.all([api.get('/admin/catalog/workspace'), api.get('/admin/catalog/reconcile')]);
      if (wsRes.data?.success) {
        const list: AttrGroup[] = wsRes.data.groups || [];
        const loadedNodes: WorkspaceNode[] = wsRes.data.nodes || [];
        setGroups(list);
        setNodes(loadedNodes);
        setSelectedGroupId((prev) => (prev && list.some((g) => g.id === prev) ? prev : list[0]?.id || null));
        setConnectCatId((prev) => (prev && loadedNodes.some((n) => n.id === prev) ? prev : loadedNodes[0]?.id || null));
      }
      if (recRes.data?.success) {
        setUnmatchedLegacy(recRes.data.unmatched || []);
      }
    } catch {
      showToast('Unable to load reusable attributes library.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedGroup = groups.find((g) => g.id === selectedGroupId) || null;

  useEffect(() => {
    if (selectedGroup) {
      setEditName(selectedGroup.name);
      setEditDesc(selectedGroup.description || '');
      setEditSelType(selectedGroup.selectionType === 'multi' ? 'multi' : 'single');
      setEditInputType((selectedGroup.inputType as any) || 'chips');
      setEditOrder(String(selectedGroup.displayOrder ?? 1));
      setEditActive(selectedGroup.isActive !== false);
    }
  }, [selectedGroup]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const { data } = await api.post('/admin/attributes/groups', {
        name: newName.trim(),
        description: newDesc.trim(),
        selectionType: newSelType,
        inputType: newInputType,
        displayOrder: groups.length + 1,
        isActive: true,
      });
      if (data?.success) {
        setNewName('');
        setNewDesc('');
        setShowCreateForm(false);
        await loadData();
        setSelectedGroupId(data.group.id);
        broadcastCatalogPreviewRefresh();
        showToast(`Created attribute "${data.group.name}".`, 'success');
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not create attribute.', 'error');
    }
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !editName.trim()) return;
    setSavingGroup(true);
    try {
      await api.put(`/admin/attributes/groups/${selectedGroup.id}`, {
        name: editName.trim(),
        description: editDesc.trim(),
        selectionType: editSelType,
        inputType: editInputType,
        displayOrder: Number(editOrder || 0),
        isActive: editActive,
      });
      await loadData();
      broadcastCatalogPreviewRefresh();
      if (onUpdated) await onUpdated();
      showToast('Attribute settings saved.', 'success');
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not save attribute.', 'error');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleDeleteGroup = async (grp: AttrGroup) => {
    try {
      await api.delete(`/admin/attributes/groups/${grp.id}`);
      await loadData();
      broadcastCatalogPreviewRefresh();
      showToast('Attribute updated/removed.', 'info');
    } catch (err: any) {
      if (err?.response?.status === 409 && err.response.data?.needsConfirm) {
        if (window.confirm(err.response.data.error)) {
          await api.delete(`/admin/attributes/groups/${grp.id}?confirm=true`);
          await loadData();
          broadcastCatalogPreviewRefresh();
          showToast('Attribute deactivated/removed safely.', 'info');
        }
      } else {
        showToast(err?.response?.data?.error || 'Could not delete attribute.', 'error');
      }
    }
  };

  const handleAddValue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !newValText.trim()) return;
    setAddingVal(true);
    try {
      const showColor = selectedGroup.inputType === 'swatch' || selectedGroup.slug.includes('colour');
      const { data } = await api.post('/admin/attributes/values', {
        groupId: selectedGroup.id,
        value: newValText.trim(),
        colorHex: showColor ? newValHex : undefined,
      });
      if (data?.success) {
        setNewValText('');
        await loadData();
        broadcastCatalogPreviewRefresh();
        showToast(
          data.duplicate ? 'Duplicate value avoided — using existing option.' : `Added "${data.value.value}".`,
          data.duplicate ? 'info' : 'success'
        );
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not add attribute value.', 'error');
    } finally {
      setAddingVal(false);
    }
  };

  const handleReorderValue = async (idx: number, dir: -1 | 1) => {
    if (!selectedGroup) return;
    const ids = selectedGroup.values.map((v) => v.id);
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= ids.length) return;
    [ids[idx], ids[swapIdx]] = [ids[swapIdx], ids[idx]];
    await api.put('/admin/attributes/values/reorder', {
      groupId: selectedGroup.id,
      orderedValueIds: ids,
    });
    await loadData();
    broadcastCatalogPreviewRefresh();
  };

  const isSwatchGroup = Boolean(
    selectedGroup && (selectedGroup.inputType === 'swatch' || selectedGroup.slug === 'colour' || selectedGroup.slug === 'color')
  );

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="aarini-card p-5 bg-[#FFFBF6] border-[#E5D1BA] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#7A0E2E] inline-flex items-center gap-2">
            <Sliders className="w-5 h-5 text-[#D4A353]" /> Attributes &amp; Filters Library
          </h2>
          <p className="text-xs text-[#6B535A] mt-0.5">
            Create reusable saree attributes, configure UI controls (swatches, chips, checkboxes, dropdowns), and reconcile legacy text values safely.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E5D1BA] bg-white p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSubTab('library')}
              className={`px-3 py-1 rounded-lg ${subTab === 'library' ? 'bg-[#7A0E2E] text-white' : 'text-[#5B4048]'}`}
            >
              Reusable Library
            </button>
            <button
              type="button"
              onClick={() => setSubTab('connect')}
              className={`px-3 py-1 rounded-lg ${subTab === 'connect' ? 'bg-[#7A0E2E] text-white' : 'text-[#5B4048]'}`}
            >
              Connect to Categories
            </button>
          </div>
          {unmatchedLegacy.length > 0 && (
            <button
              type="button"
              onClick={() => setShowReconcile((s) => !s)}
              className="px-3.5 py-2 rounded-xl bg-[#FEF4E6] border border-[#F5D6AA] text-xs font-semibold text-[#8C4A00] inline-flex items-center gap-1.5"
            >
              <AlertTriangle className="w-3.5 h-3.5" /> Reconcile Legacy Values ({unmatchedLegacy.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            className="aarini-btn-outline px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5 bg-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCreateForm((s) => !s)}
            className="aarini-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> New Attribute
          </button>
        </div>
      </div>

      {/* Legacy Attribute Reconciliation Panel */}
      {showReconcile && unmatchedLegacy.length > 0 && (
        <div className="aarini-card p-5 bg-[#FEF9F2] border-[#F5D6AA] space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-serif text-lg font-bold text-[#8C4A00] inline-flex items-center gap-2">
                <Link2 className="w-4 h-4" /> Unmatched Legacy Product Attribute Values
              </h3>
              <p className="text-[11px] text-[#7A5413]">
                Existing product text strings are preserved intact. Link each to an attribute value or create it cleanly as an official filter option.
              </p>
            </div>
            <button type="button" onClick={() => setShowReconcile(false)} className="text-[#8C4A00]">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {unmatchedLegacy.map((item) => {
              const key = `${item.productId}:${item.groupId}`;
              const grp = groups.find((g) => g.id === item.groupId);
              return (
                <div
                  key={key}
                  className="rounded-xl bg-white border border-[#F2DEC0] p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-[#2D181E]">
                      {item.productName} <span className="font-mono text-[10.5px] text-[#8C6D75]">({item.sku})</span>
                    </div>
                    <div className="text-[11px] text-[#5B4048]">
                      {item.groupName}: <strong className="text-[#7A0E2E]">&ldquo;{item.legacyText}&rdquo;</strong>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={reconcileTargetMap[key] || ''}
                      onChange={(e) => setReconcileTargetMap((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="aarini-input text-xs py-1 w-auto"
                    >
                      <option value="">Map to existing value…</option>
                      {(grp?.values || []).map((v) => (
                        <option key={v.id} value={String(v.id)}>
                          {v.value}
                        </option>
                      ))}
                    </select>
                    {reconcileTargetMap[key] && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.post('/admin/catalog/reconcile', {
                            productId: item.productId,
                            groupId: item.groupId,
                            valueId: Number(reconcileTargetMap[key]),
                          });
                          showToast('Mapped legacy value cleanly.', 'success');
                          await loadData();
                        }}
                        className="aarini-btn-primary px-3 py-1.5 text-[11px] font-semibold"
                      >
                        Link Selected
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await api.post('/admin/catalog/reconcile', {
                          productId: item.productId,
                          groupId: item.groupId,
                          createValueText: item.legacyText,
                        });
                        showToast(`Created "${item.legacyText}" and linked cleanly.`, 'success');
                        await loadData();
                      }}
                      className="aarini-btn-outline px-3 py-1.5 text-[11px] font-semibold bg-white"
                    >
                      + Create &ldquo;{item.legacyText}&rdquo;
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create New Attribute Card */}
      {showCreateForm && (
        <form onSubmit={handleCreateGroup} className="aarini-card p-5 bg-[#FFFBF6] border-[#E5D1BA] space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-lg font-bold text-[#7A0E2E]">Create Reusable Attribute</h3>
            <button type="button" onClick={() => setShowCreateForm(false)} className="text-[#7A0E2E]">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              required
              placeholder="Name (e.g. Pallu Style, Zari Craft)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="aarini-input bg-white"
            />
            <select
              value={newSelType}
              onChange={(e) => setNewSelType(e.target.value as 'single' | 'multi')}
              className="aarini-input bg-white"
            >
              <option value="single">Single-Select</option>
              <option value="multi">Multi-Select</option>
            </select>
            <select
              value={newInputType}
              onChange={(e) => setNewInputType(e.target.value as any)}
              className="aarini-input bg-white"
            >
              {INPUT_CONTROL_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
            <input
              placeholder="Short helper note (optional)"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="aarini-input bg-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreateForm(false)} className="aarini-btn-outline px-4 py-1.5 bg-white">
              Cancel
            </button>
            <button type="submit" className="aarini-btn-primary px-5 py-1.5 font-semibold">
              Create Attribute
            </button>
          </div>
        </form>
      )}

      {/* Category Attribute Connection Sub-Tab */}
      {subTab === 'connect' ? (
        <CatalogAttributeConnectStep
          nodes={nodes}
          groups={groups as any}
          selectedNodeId={connectCatId}
          onSelectNode={setConnectCatId}
          onBackToCategories={() => setSubTab('library')}
          onNextAddProduct={() => setSubTab('library')}
          onRefreshWorkspace={async () => {
            await loadData();
            await onUpdated?.();
          }}
          onWorkspaceBroadcast={broadcastCatalogPreviewRefresh}
          showToast={showToast}
        />
      ) : (
      /* Main Split Workspace: Left Attribute Library List + Right Group Settings & Values */
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-4 aarini-card p-4 bg-[#FFFBF6] border-[#E5D1BA] space-y-2">
          <div className="font-serif text-base font-bold text-[#7A0E2E] pb-2 border-b border-[#EFE6DF]">
            Reusable Attribute Library ({groups.length})
          </div>
          <div className="space-y-1.5 max-h-[560px] overflow-y-auto pr-1">
            {groups.map((grp) => {
              const active = grp.id === selectedGroupId;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => setSelectedGroupId(grp.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-xs transition-all ${
                    active ? 'bg-[#7A0E2E] text-white shadow-xs' : 'bg-white border border-[#EFE6DF] text-[#3B232A] hover:border-[#D4A353]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold flex items-center gap-1.5 truncate">
                      <Tag className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      <span className="truncate">{grp.name}</span>
                    </div>
                    <div className={`text-[10px] mt-0.5 ${active ? 'text-white/80' : 'text-[#8C6D75]'}`}>
                      {grp.selectionType === 'multi' ? 'Multi' : 'Single'} • {grp.inputType} • {grp.values?.length || 0} values
                    </div>
                  </div>
                  {!grp.isActive && (
                    <span className="px-1.5 py-0.5 rounded bg-[#FFE4E4] text-[#9E1C28] text-[9.5px] font-bold">Off</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-5">
          {selectedGroup ? (
            <div className="aarini-card p-5 bg-[#FFFBF6] border-[#E5D1BA] space-y-5 text-xs">
              <form onSubmit={handleSaveGroup} className="space-y-4 border-b border-[#EFE6DF] pb-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif text-lg font-bold text-[#7A0E2E] inline-flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#D4A353]" /> {selectedGroup.name} Settings
                  </h3>
                  <button
                    type="button"
                    onClick={() => void handleDeleteGroup(selectedGroup)}
                    className="aarini-btn-outline px-3 py-1.5 text-[11px] font-semibold text-[#B3263A] bg-white inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete / Deactivate
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Attribute Name</label>
                    <input value={editName} onChange={(e) => setEditName(e.target.value)} className="aarini-input bg-white" />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Selection Behavior</label>
                    <select
                      value={editSelType}
                      onChange={(e) => setEditSelType(e.target.value as 'single' | 'multi')}
                      className="aarini-input bg-white"
                    >
                      <option value="single">Single Select</option>
                      <option value="multi">Multi Select</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Form UI Control</label>
                    <select
                      value={editInputType}
                      onChange={(e) => setEditInputType(e.target.value as any)}
                      className="aarini-input bg-white"
                    >
                      {INPUT_CONTROL_OPTIONS.map((o) => (
                        <option key={o.key} value={o.key}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Display Order</label>
                    <input type="number" value={editOrder} onChange={(e) => setEditOrder(e.target.value)} className="aarini-input bg-white" />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-1.5 font-semibold text-[#3B232A] cursor-pointer">
                      <input type="checkbox" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} className="accent-[#7A0E2E]" />
                      <span>Active Across Storefront</span>
                    </label>
                  </div>
                  <button type="submit" disabled={savingGroup} className="aarini-btn-primary px-4 py-2 font-semibold">
                    {savingGroup ? 'Saving…' : 'Save Attribute Settings'}
                  </button>
                </div>
              </form>

              {/* Attribute Values CRUD */}
              <div className="space-y-3">
                <div className="font-serif text-base font-bold text-[#7A0E2E]">
                  Attribute Values ({selectedGroup.values.length})
                </div>

                <form onSubmit={handleAddValue} className="flex flex-wrap items-center gap-2 bg-[#FDF4EF] border border-[#EEDAD0] rounded-xl p-3">
                  {isSwatchGroup && (
                    <input
                      type="color"
                      value={newValHex}
                      onChange={(e) => setNewValHex(e.target.value)}
                      className="w-9 h-9 rounded border border-[#E5D1BA] cursor-pointer p-0 bg-white"
                    />
                  )}
                  <input
                    required
                    placeholder={`Add new ${selectedGroup.name.toLowerCase()} option`}
                    value={newValText}
                    onChange={(e) => setNewValText(e.target.value)}
                    className="aarini-input bg-white flex-1 min-w-[180px]"
                  />
                  <button type="submit" disabled={addingVal} className="aarini-btn-primary px-4 py-2 font-semibold inline-flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> Add Value
                  </button>
                </form>

                <div className="space-y-1.5">
                  {selectedGroup.values.map((v, idx) => {
                    const isEditing = editingValId === v.id;
                    return (
                      <div
                        key={v.id}
                        className="rounded-xl bg-white border border-[#EFE6DF] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-2 flex-1">
                            {isSwatchGroup && (
                              <input
                                type="color"
                                value={editValHex || '#7A0E2E'}
                                onChange={(e) => setEditValHex(e.target.value)}
                                className="w-8 h-8 rounded border border-[#E5D1BA]"
                              />
                            )}
                            <input
                              value={editValText}
                              onChange={(e) => setEditValText(e.target.value)}
                              className="aarini-input flex-1 py-1.5"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await api.put(`/admin/attributes/values/${v.id}`, {
                                  value: editValText.trim(),
                                  colorHex: editValHex || null,
                                });
                                setEditingValId(null);
                                await loadData();
                                broadcastCatalogPreviewRefresh();
                                showToast('Value updated.', 'success');
                              }}
                              className="aarini-btn-primary px-3 py-1 text-[11px] inline-flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" /> Save
                            </button>
                            <button type="button" onClick={() => setEditingValId(null)} className="aarini-btn-outline px-2 py-1">
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2.5 min-w-0">
                              {(v.colorHex || isSwatchGroup) && (
                                <span
                                  className="w-4 h-4 rounded-full border border-[#DFD2CA] shrink-0"
                                  style={{ backgroundColor: v.colorHex || '#7A0E2E' }}
                                />
                              )}
                              <span className={`font-medium ${v.isActive ? 'text-[#2D181E]' : 'line-through text-[#9A857C]'}`}>
                                {v.value}
                              </span>
                              <span className="text-[10.5px] text-[#8C6D75] tabular-nums">
                                ({v.globalProductCount ?? 0} sarees)
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => void handleReorderValue(idx, -1)}
                                className="p-1 rounded border border-[#EFE6DF] disabled:opacity-35"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === selectedGroup.values.length - 1}
                                onClick={() => void handleReorderValue(idx, 1)}
                                className="p-1 rounded border border-[#EFE6DF] disabled:opacity-35"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.put(`/admin/attributes/values/${v.id}`, { isActive: !v.isActive });
                                  await loadData();
                                  broadcastCatalogPreviewRefresh();
                                }}
                                className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                                  v.isActive ? 'bg-[#DDF1E2] text-[#1F6E3D]' : 'bg-[#F3ECE8] text-[#8C6D75]'
                                }`}
                              >
                                {v.isActive ? 'Active' : 'Off'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingValId(v.id);
                                  setEditValText(v.value);
                                  setEditValHex(v.colorHex || '#7A0E2E');
                                }}
                                className="p-1 rounded border border-[#EFE6DF] text-[#7A0E2E]"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await api.delete(`/admin/attributes/values/${v.id}`);
                                    await loadData();
                                    broadcastCatalogPreviewRefresh();
                                    showToast('Value deleted.', 'info');
                                  } catch (err: any) {
                                    if (err?.response?.status === 409 && window.confirm(err.response.data.error)) {
                                      await api.delete(`/admin/attributes/values/${v.id}?confirm=true`);
                                      await loadData();
                                      broadcastCatalogPreviewRefresh();
                                      showToast('Value deleted.', 'info');
                                    }
                                  }
                                }}
                                className="p-1 rounded border border-[#EFE6DF] text-[#B3263A]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="aarini-card p-6 text-xs text-[#6B535A]">Select or create an attribute group to configure options.</div>
          )}
        </div>
      </div>
      )}
    </div>
  );
};
