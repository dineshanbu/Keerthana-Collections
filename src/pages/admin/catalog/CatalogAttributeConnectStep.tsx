import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Edit3,
  GripVertical,
  Plus,
  Rocket,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../../services/api';
import { SareeImage } from '../../../components/common/BrandElements';
import {
  computeEffectiveForNode,
  getAncestorsClient,
  type WorkspaceConnection,
  type WorkspaceGroup,
  type WorkspaceNode,
} from './catalogTypes';

interface CatalogAttributeConnectStepProps {
  nodes: WorkspaceNode[];
  groups: WorkspaceGroup[];
  selectedNodeId: number | null;
  onSelectNode: (nodeId: number) => void;
  onBackToCategories: () => void;
  onNextAddProduct: (nodeId: number) => void;
  onRefreshWorkspace: () => Promise<void>;
  onWorkspaceBroadcast: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const CatalogAttributeConnectStep: React.FC<CatalogAttributeConnectStepProps> = ({
  nodes,
  groups,
  selectedNodeId,
  onSelectNode,
  onBackToCategories,
  onNextAddProduct,
  onRefreshWorkspace,
  onWorkspaceBroadcast,
  showToast,
}) => {
  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || nodes[0] || null,
    [nodes, selectedNodeId]
  );

  // Local editable connections state synced cleanly when selected node changes
  const [localConns, setLocalConns] = useState<WorkspaceConnection[]>(
    () => selectedNode?.directConnections || []
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragAvailGroupId, setDragAvailGroupId] = useState<number | null>(null);
  const [dragConnIdx, setDragConnIdx] = useState<number | null>(null);
  const [dropZoneActive, setDropZoneActive] = useState(false);

  // Quick "+ Add New Attribute" panel inside Available Attributes
  const [newAttrOpen, setNewAttrOpen] = useState(false);
  const [newAttrName, setNewAttrName] = useState('');
  const [newAttrSel, setNewAttrSel] = useState<'single' | 'multi'>('single');
  const [newAttrInput, setNewAttrInput] = useState<'dropdown' | 'chips' | 'checkbox' | 'swatch'>('chips');
  const [newAttrValuesText, setNewAttrValuesText] = useState('');

  // Inline Value Editor inside a connected attribute row
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
  const [inlineValueText, setInlineValueText] = useState('');
  const [inlineValueHex, setInlineValueHex] = useState('#7A0E2E');
  const [renamingValId, setRenamingValId] = useState<number | null>(null);
  const [renamingValText, setRenamingValText] = useState('');

  React.useEffect(() => {
    setLocalConns(selectedNode?.directConnections || []);
    setDirty(false);
    setEditingGroupId(null);
  }, [selectedNode?.id, selectedNode?.directConnections]);

  const groupById = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);

  // Compute inherited attributes from parent chain (using live edited localConns for self!)
  const simulatedNodes = useMemo(
    () =>
      nodes.map((n) =>
        selectedNode && n.id === selectedNode.id
          ? { ...n, directConnections: localConns }
          : n
      ),
    [nodes, selectedNode, localConns]
  );

  const ancestorChain = useMemo(
    () => (selectedNode ? getAncestorsClient(selectedNode.id, simulatedNodes) : []),
    [selectedNode, simulatedNodes]
  );

  const effectiveAttrs = useMemo(
    () => (selectedNode ? computeEffectiveForNode(selectedNode.id, simulatedNodes) : []),
    [selectedNode, simulatedNodes]
  );

  const directConnectedGroupIds = useMemo(
    () =>
      new Set(
        localConns.filter((c) => !c.isInheritedDisabled).map((c) => c.groupId)
      ),
    [localConns]
  );

  const inheritedList = useMemo(
    () =>
      effectiveAttrs.filter(
        (a) =>
          a.inheritedFromName &&
          !localConns.some((lc) => lc.groupId === a.groupId && !lc.isInheritedDisabled)
      ),
    [effectiveAttrs, localConns]
  );

  const availableGroups = useMemo(
    () =>
      groups.filter(
        (g) => g.isActive !== false && !directConnectedGroupIds.has(g.id)
      ),
    [groups, directConnectedGroupIds]
  );

  const activeDirectConns = useMemo(
    () => localConns.filter((c) => !c.isInheritedDisabled),
    [localConns]
  );

  const connectGroup = (groupId: number) => {
    if (!selectedNode) return;
    setLocalConns((prev) => {
      if (prev.some((c) => c.groupId === groupId && !c.isInheritedDisabled)) {
        return prev;
      }
      const next = prev.filter((c) => c.groupId !== groupId);
      next.push({
        groupId,
        isRequired: false,
        showInProduct: true,
        showInFilters: true,
        allowedValueIds: null,
        displayOrder: next.length + 1,
      });
      return next;
    });
    setDirty(true);
  };

  const disconnectGroup = (groupId: number) => {
    setLocalConns((prev) => prev.filter((c) => c.groupId !== groupId));
    setDirty(true);
    showToast(
      'Attribute disconnected from this category. Global definition and existing product values remain safe.',
      'info'
    );
  };

  const updateConnField = (
    groupId: number,
    patch: Partial<WorkspaceConnection>
  ) => {
    setLocalConns((prev) =>
      prev.map((c) => (c.groupId === groupId ? { ...c, ...patch } : c))
    );
    setDirty(true);
  };

  const toggleAllowedValue = (groupId: number, valId: number) => {
    const grp = groupById.get(groupId);
    if (!grp) return;
    setLocalConns((prev) =>
      prev.map((c) => {
        if (c.groupId !== groupId) return c;
        const currentIds =
          c.allowedValueIds === null
            ? grp.values.map((v) => v.id)
            : c.allowedValueIds;
        const exists = currentIds.includes(valId);
        const nextIds = exists
          ? currentIds.filter((id) => id !== valId)
          : [...currentIds, valId];
        return {
          ...c,
          allowedValueIds:
            nextIds.length === grp.values.length ? null : nextIds,
        };
      })
    );
    setDirty(true);
  };

  const handleToggleGroupMultiSelect = async (group: WorkspaceGroup, isMulti: boolean) => {
    try {
      await api.put(`/admin/attributes/groups/${group.id}`, {
        selectionType: isMulti ? 'multi' : 'single',
      });
      await onRefreshWorkspace();
      onWorkspaceBroadcast();
      showToast(
        `${group.name} set to ${isMulti ? 'Multi-Select' : 'Single-Select'}.`,
        'info'
      );
    } catch {
      showToast('Could not update attribute selection type.', 'error');
    }
  };

  const handleReorderDirect = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    const active = [...activeDirectConns];
    const hidden = localConns.filter((c) => c.isInheritedDisabled);
    const [moved] = active.splice(fromIndex, 1);
    active.splice(toIndex, 0, moved);
    setLocalConns([
      ...active.map((c, idx) => ({ ...c, displayOrder: idx + 1 })),
      ...hidden,
    ]);
    setDirty(true);
  };

  const handleSaveConnections = async (publishNow = true) => {
    if (!selectedNode) return;
    setSaving(true);
    try {
      if (publishNow) {
        await api.put(`/admin/categories/${selectedNode.id}/attributes`, {
          connections: localConns,
        });
        showToast(
          `Saved & published ${activeDirectConns.length} attribute connection(s) for ${selectedNode.name}.`,
          'success'
        );
      } else {
        await api.put('/admin/catalog/workspace/draft', {
          nodes: [
            {
              ...selectedNode,
              connections: localConns,
            },
          ],
        });
        showToast(`Saved draft attributes for ${selectedNode.name}.`, 'info');
      }
      setDirty(false);
      await onRefreshWorkspace();
      onWorkspaceBroadcast();
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not save attribute connections.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateQuickAttribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newAttrName.trim().length < 2) {
      showToast('Enter an attribute name.', 'error');
      return;
    }
    try {
      const { data } = await api.post('/admin/attributes/groups', {
        name: newAttrName.trim(),
        selectionType: newAttrSel,
        inputType: newAttrInput,
      });
      const createdGrp = data?.group;
      if (createdGrp) {
        const vals = newAttrValuesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        for (const v of vals) {
          await api.post('/admin/attributes/values', {
            groupId: createdGrp.id,
            value: v,
          });
        }
        await onRefreshWorkspace();
        connectGroup(createdGrp.id);
        setNewAttrName('');
        setNewAttrValuesText('');
        setNewAttrOpen(false);
        showToast(`Created "${createdGrp.name}" and added to category!`, 'success');
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not create attribute.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="aarini-card p-4 sm:p-5 bg-[#FFFBF6] border-[#E5D1BA] space-y-4">
        {/* Header Bar matching Box 2 of Blueprint */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE6DF] pb-3">
          <div>
            <h3 className="font-serif text-lg sm:text-xl font-bold text-[#7A0E2E]">
              2. Attributes &amp; Filters Connection
            </h3>
            <p className="text-xs text-[#6B535A]">
              Drag reusable attributes from Available Attributes into Connected Attributes and configure values &amp; filters.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={onBackToCategories}
              className="aarini-btn-outline px-3 py-1.5 bg-white inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Categories
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveConnections(false)}
              className="aarini-btn-outline px-3.5 py-1.5 font-semibold bg-white inline-flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" /> Save Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveConnections(true)}
              className="aarini-btn-primary px-4 py-1.5 font-semibold inline-flex items-center gap-1.5"
            >
              <Rocket className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save & Publish'}
            </button>
            {selectedNode && (
              <button
                type="button"
                onClick={async () => {
                  if (dirty) await handleSaveConnections(true);
                  onNextAddProduct(selectedNode.id);
                }}
                className="aarini-btn-soft px-3.5 py-1.5 font-semibold inline-flex items-center gap-1"
              >
                Next: Add Product <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Category Picker + Inheritance Notice */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white border border-[#EFE6DF] p-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-[#5B4048]">Selected Category:</span>
            {selectedNode && (
              <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#E5D1BA] shrink-0 bg-[#FDF4EF]">
                <SareeImage src={selectedNode.imageUrl} alt={selectedNode.name} />
              </div>
            )}
            <select
              value={selectedNode?.id || ''}
              onChange={(e) => onSelectNode(Number(e.target.value))}
              className="aarini-input w-auto min-w-[230px] py-1.5 bg-[#FFFDFB] font-semibold text-[#2D181E]"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.parentId ? '↳ ' : ''}{n.name} ({n.productCount} products)
                </option>
              ))}
            </select>
            {ancestorChain.length > 1 && (
              <span className="text-[11px] text-[#75645E]">
                Path: {ancestorChain.map((c) => c.name).join(' → ')}
              </span>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FEF8EC] border border-[#F2DFB4] text-[#7A5413] text-[11px] font-semibold">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#D4A353]" />
            Child categories inherit parent attributes automatically.
          </div>
        </div>

        {/* TWO-COLUMN CONNECTOR: Available Attributes | Connected Attributes */}
        {selectedNode ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start text-xs">
            {/* LEFT 4 COLS: Available Attributes */}
            <div className="lg:col-span-4 aarini-card p-3.5 bg-white border-[#EFE6DF] space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-serif text-sm font-bold text-[#7A0E2E]">
                  Available Attributes
                </h4>
                <span className="text-[10.5px] text-[#75645E]">
                  Drag or click +
                </span>
              </div>

              <div className="space-y-2">
                {availableGroups.length === 0 ? (
                  <p className="text-[11px] text-[#8C6D75] py-3 text-center">
                    All reusable attributes are already connected!
                  </p>
                ) : (
                  availableGroups.map((g) => (
                    <div
                      key={g.id}
                      draggable
                      onDragStart={() => setDragAvailGroupId(g.id)}
                      onDragEnd={() => {
                        setDragAvailGroupId(null);
                        setDropZoneActive(false);
                      }}
                      className="rounded-xl border border-[#E5D1BA] bg-[#FFFDFB] hover:border-[#7A0E2E] p-2.5 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <GripVertical className="w-3.5 h-3.5 text-[#9A857C] shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#2D181E] truncate">
                            {g.name}
                          </div>
                          <div className="text-[10px] text-[#8C6D75]">
                            {g.values.length} values • {g.inputType}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => connectGroup(g.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#FAEEE7] text-[#7A0E2E] font-bold hover:bg-[#F3DFD6] shrink-0"
                      >
                        + Connect
                      </button>
                    </div>
                  ))
                )}
              </div>

              {newAttrOpen ? (
                <form
                  onSubmit={handleCreateQuickAttribute}
                  className="rounded-xl bg-[#FDF4EF] border border-[#EEDAD0] p-3 space-y-2"
                >
                  <div className="font-bold text-[#7A0E2E]">New Reusable Attribute</div>
                  <input
                    required
                    placeholder="Name (e.g. Pallu Style)"
                    value={newAttrName}
                    onChange={(e) => setNewAttrName(e.target.value)}
                    className="aarini-input bg-white py-1.5"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={newAttrSel}
                      onChange={(e) => setNewAttrSel(e.target.value as any)}
                      className="aarini-input bg-white py-1"
                    >
                      <option value="single">Single Select</option>
                      <option value="multi">Multi Select</option>
                    </select>
                    <select
                      value={newAttrInput}
                      onChange={(e) => setNewAttrInput(e.target.value as any)}
                      className="aarini-input bg-white py-1"
                    >
                      <option value="chips">Chips</option>
                      <option value="dropdown">Dropdown</option>
                      <option value="checkbox">Checkbox</option>
                      <option value="swatch">Colour Swatch</option>
                    </select>
                  </div>
                  <input
                    placeholder="Initial values (comma separated)"
                    value={newAttrValuesText}
                    onChange={(e) => setNewAttrValuesText(e.target.value)}
                    className="aarini-input bg-white py-1.5"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setNewAttrOpen(false)}
                      className="aarini-btn-outline flex-1 py-1 bg-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="aarini-btn-primary flex-1 py-1 font-semibold"
                    >
                      Create &amp; Connect
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setNewAttrOpen(true)}
                  className="w-full py-2 rounded-xl border border-dashed border-[#D4A353] bg-[#FFFBF6] text-[#7A0E2E] font-bold hover:bg-[#FDF4EF] inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add New Attribute
                </button>
              )}
            </div>

            {/* RIGHT 8 COLS: Connected Attributes Dropzone + Reorderable Configuration Rows */}
            <div
              onDragOver={(e) => {
                if (dragAvailGroupId !== null) {
                  e.preventDefault();
                  setDropZoneActive(true);
                }
              }}
              onDragLeave={() => setDropZoneActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDropZoneActive(false);
                if (dragAvailGroupId !== null) {
                  connectGroup(dragAvailGroupId);
                  setDragAvailGroupId(null);
                }
              }}
              className={`lg:col-span-8 aarini-card p-3.5 bg-white space-y-3 transition-colors ${
                dropZoneActive
                  ? 'border-[#7A0E2E] ring-4 ring-[#7A0E2E]/15'
                  : 'border-[#EFE6DF]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-serif text-sm font-bold text-[#7A0E2E]">
                  Connected Attributes ({activeDirectConns.length + inheritedList.filter((i) => !i.isInheritedDisabled).length})
                </h4>
                <span className="text-[11px] text-[#75645E]">
                  Drag rows by handle to reorder storefront filters.
                </span>
              </div>

              {/* Inherited Parent Attributes */}
              {inheritedList.length > 0 && (
                <div className="space-y-2 pb-2 border-b border-[#F4ECE7]">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#9A4D00]">
                    Inherited from Parent Categories
                  </div>
                  {inheritedList.map((inh) => {
                    const g = groupById.get(inh.groupId);
                    if (!g) return null;
                    return (
                      <div
                        key={`inh-${inh.groupId}`}
                        className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
                          inh.isInheritedDisabled
                            ? 'bg-[#F8F6F4] border-[#E5DDD7] opacity-65'
                            : 'bg-[#FEF9EF] border-[#F2DFB4]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Sparkles className="w-3.5 h-3.5 text-[#D4A353] shrink-0" />
                          <span className="font-bold text-[#2D181E]">{g.name}</span>
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#EEDAD0] text-[10px] font-semibold text-[#9A4D00]">
                            Inherited from {inh.inheritedFromName}
                          </span>
                          {inh.isInheritedDisabled && (
                            <span className="text-[10px] font-bold text-[#B3263A]">
                              (Hidden on this child)
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => connectGroup(g.id)}
                            className="px-2.5 py-1 rounded-lg bg-white border border-[#E5D1BA] text-[#7A0E2E] font-semibold hover:bg-[#FDF4EF]"
                          >
                            Customize / Override
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLocalConns((prev) => {
                                const rest = prev.filter((c) => c.groupId !== g.id);
                                if (inh.isInheritedDisabled) {
                                  return rest;
                                }
                                return [
                                  ...rest,
                                  {
                                    groupId: g.id,
                                    isRequired: false,
                                    showInProduct: false,
                                    showInFilters: false,
                                    isOverride: true,
                                    isInheritedDisabled: true,
                                    allowedValueIds: null,
                                    displayOrder: rest.length + 1,
                                  },
                                ];
                              });
                              setDirty(true);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white border border-[#E5D1BA] text-[#5B4048] font-semibold"
                          >
                            {inh.isInheritedDisabled ? 'Restore' : 'Hide'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Direct Connected Rows */}
              {activeDirectConns.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-[#DFCBBF] bg-[#FFFBF6] p-8 text-center text-[#75645E]">
                  Drag attributes from <strong>Available Attributes</strong> on the left or click <strong>+ Connect</strong>.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activeDirectConns.map((conn, idx) => {
                    const g = groupById.get(conn.groupId);
                    if (!g) return null;
                    const isColor = g.inputType === 'swatch' || g.slug === 'colour';
                    const isEditing = editingGroupId === g.id;
                    const allowedSet = conn.allowedValueIds
                      ? new Set(conn.allowedValueIds)
                      : null;

                    return (
                      <div
                        key={conn.groupId}
                        draggable
                        onDragStart={() => setDragConnIdx(idx)}
                        onDragOver={(e) => {
                          if (dragConnIdx !== null) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragConnIdx !== null) {
                            handleReorderDirect(dragConnIdx, idx);
                            setDragConnIdx(null);
                          }
                        }}
                        className="rounded-xl border border-[#E5D1BA] bg-[#FFFDFB] p-3 space-y-2.5"
                      >
                        {/* Row Top: Grip + Name + Value Chips + Req / Show / Filter / Multi + Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-[140px]">
                            <GripVertical className="w-4 h-4 text-[#9A857C] cursor-grab shrink-0" />
                            <span className="font-serif text-sm font-bold text-[#2D181E]">
                              {g.name}
                            </span>
                          </div>

                          {/* Preview Chips / Swatches */}
                          <div className="flex flex-wrap items-center gap-1 flex-1 min-w-[180px]">
                            {g.values.slice(0, 6).map((v) => {
                              const enabledForCat = !allowedSet || allowedSet.has(v.id);
                              return (
                                <button
                                  key={v.id}
                                  type="button"
                                  title="Click to toggle availability in this category"
                                  onClick={() => toggleAllowedValue(g.id, v.id)}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] transition-opacity ${
                                    enabledForCat
                                      ? 'bg-white border-[#E5D1BA] text-[#2D181E] font-medium'
                                      : 'bg-[#F6F1EE] border-dashed border-[#D8CAC2] text-[#9A857C] opacity-55 line-through'
                                  }`}
                                >
                                  {isColor && (
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-black/15"
                                      style={{ backgroundColor: v.colorHex || '#7A0E2E' }}
                                    />
                                  )}
                                  <span>{v.value}</span>
                                </button>
                              );
                            })}
                            {g.values.length > 6 && (
                              <span className="text-[10px] font-bold text-[#7A0E2E]">
                                +{g.values.length - 6} more
                              </span>
                            )}
                          </div>

                          {/* Req / Show / Filter / Multi Checkboxes + Edit + Disconnect */}
                          <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold text-[#4B3138]">
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={conn.isRequired}
                                onChange={(e) =>
                                  updateConnField(g.id, { isRequired: e.target.checked })
                                }
                                className="accent-[#7A0E2E]"
                              />
                              <span>Req.</span>
                            </label>
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={conn.showInProduct}
                                onChange={(e) =>
                                  updateConnField(g.id, { showInProduct: e.target.checked })
                                }
                                className="accent-[#7A0E2E]"
                              />
                              <span>Show</span>
                            </label>
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={conn.showInFilters}
                                onChange={(e) =>
                                  updateConnField(g.id, { showInFilters: e.target.checked })
                                }
                                className="accent-[#7A0E2E]"
                              />
                              <span>Filter</span>
                            </label>
                            <label
                              title="Allow selecting multiple values per product"
                              className="inline-flex items-center gap-1 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={g.selectionType === 'multi'}
                                onChange={(e) =>
                                  void handleToggleGroupMultiSelect(g, e.target.checked)
                                }
                                className="accent-[#7A0E2E]"
                              />
                              <span>Multi</span>
                            </label>

                            <button
                              type="button"
                              onClick={() => setEditingGroupId(isEditing ? null : g.id)}
                              title="Add, edit, or delete attribute values"
                              className="p-1.5 rounded-lg border border-[#E5D1BA] bg-white hover:bg-[#FDF4EF] text-[#7A0E2E]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => disconnectGroup(g.id)}
                              title="Disconnect from category"
                              className="p-1.5 rounded-lg border border-[#F2D0D0] bg-white hover:bg-[#FFF0F0] text-[#B3263A]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Expandable Inline Value Editor (Add / Rename / Delete Global Values) */}
                        {isEditing && (
                          <div className="rounded-xl bg-[#FDF4EF] border border-[#EEDAD0] p-3 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-[#7A0E2E]">
                                Manage {g.name} Values &amp; Category Scope
                              </span>
                              <button
                                type="button"
                                onClick={() => updateConnField(g.id, { allowedValueIds: null })}
                                className="text-[11px] font-semibold text-[#7A0E2E] hover:underline"
                              >
                                Allow All Values
                              </button>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {g.values.map((v) => {
                                const enabled = !allowedSet || allowedSet.has(v.id);
                                return (
                                  <div
                                    key={v.id}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] ${
                                      enabled
                                        ? 'bg-white border-[#D4A353] text-[#2D181E]'
                                        : 'bg-[#EFE9E5] border-[#D8CAC2] text-[#8C6D75]'
                                    }`}
                                  >
                                    {renamingValId === v.id ? (
                                      <>
                                        <input
                                          value={renamingValText}
                                          onChange={(e) => setRenamingValText(e.target.value)}
                                          className="w-24 border border-[#E5D1BA] rounded px-1 py-0.5 text-[11px]"
                                        />
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            await api.put(`/admin/attributes/values/${v.id}`, {
                                              value: renamingValText.trim(),
                                            });
                                            setRenamingValId(null);
                                            await onRefreshWorkspace();
                                          }}
                                          className="text-[#1F6E3D]"
                                        >
                                          <Check className="w-3 h-3" />
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => toggleAllowedValue(g.id, v.id)}
                                          className="inline-flex items-center gap-1"
                                        >
                                          {isColor && (
                                            <span
                                              className="w-2.5 h-2.5 rounded-full border border-black/15"
                                              style={{ backgroundColor: v.colorHex || '#7A0E2E' }}
                                            />
                                          )}
                                          <span>{v.value}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setRenamingValId(v.id);
                                            setRenamingValText(v.value);
                                          }}
                                          className="text-[#8C6D75] hover:text-[#7A0E2E]"
                                          title="Rename value"
                                        >
                                          <Edit3 className="w-2.5 h-2.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            try {
                                              await api.delete(`/admin/attributes/values/${v.id}`);
                                              await onRefreshWorkspace();
                                            } catch (err: any) {
                                              if (err?.response?.status === 409 && window.confirm(err.response.data.error)) {
                                                await api.delete(`/admin/attributes/values/${v.id}?confirm=true`);
                                                await onRefreshWorkspace();
                                              }
                                            }
                                          }}
                                          className="text-[#B3263A]"
                                          title="Delete value"
                                        >
                                          <X className="w-2.5 h-2.5" />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            {/* Quick Add Value */}
                            <div className="flex gap-2">
                              {isColor && (
                                <input
                                  type="color"
                                  value={inlineValueHex}
                                  onChange={(e) => setInlineValueHex(e.target.value)}
                                  className="w-8 h-8 rounded border border-[#E5D1BA]"
                                />
                              )}
                              <input
                                placeholder={`Add new ${g.name.toLowerCase()} value…`}
                                value={inlineValueText}
                                onChange={(e) => setInlineValueText(e.target.value)}
                                className="aarini-input bg-white flex-1 py-1.5"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!inlineValueText.trim()) return;
                                  const { data } = await api.post('/admin/attributes/values', {
                                    groupId: g.id,
                                    value: inlineValueText.trim(),
                                    colorHex: isColor ? inlineValueHex : undefined,
                                  });
                                  if (data?.success && data.value) {
                                    setInlineValueText('');
                                    await onRefreshWorkspace();
                                    showToast(`Added "${data.value.value}" cleanly.`, 'success');
                                  }
                                }}
                                className="aarini-btn-primary px-3 py-1.5 font-semibold"
                              >
                                + Add Value
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-[#6B535A]">
            Create a category in Step 1 first to connect attributes.
          </div>
        )}
      </div>
    </div>
  );
};
