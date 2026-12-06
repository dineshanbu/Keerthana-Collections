import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  GitBranch,
  GripVertical,
  Maximize2,
  Plus,
  Redo2,
  Rocket,
  Save,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from '../../../services/api';
import { SareeImage } from '../../../components/common/BrandElements';
import {
  autoArrangeLayout,
  computeEffectiveForNode,
  wouldCycleClient,
  type WorkspaceConnection,
  type WorkspaceGroup,
  type WorkspaceNode,
} from './catalogTypes';

interface CatalogVisualNodeBuilderProps {
  initialNodes: WorkspaceNode[];
  groups: WorkspaceGroup[];
  selectedNodeId: number | null;
  onSelectNode: (id: number) => void;
  onBackToTree: () => void;
  onAddProduct: (catId: number) => void;
  onRefreshWorkspace: () => Promise<void>;
  onWorkspaceBroadcast: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const NODE_W = 264;

export const CatalogVisualNodeBuilder: React.FC<CatalogVisualNodeBuilderProps> = ({
  initialNodes,
  groups,
  selectedNodeId,
  onSelectNode,
  onBackToTree,
  onAddProduct,
  onRefreshWorkspace,
  onWorkspaceBroadcast,
  showToast,
}) => {
  const [nodes, setNodes] = useState<WorkspaceNode[]>(() => {
    const needsArrange = initialNodes.some((n) => n.canvasX === null || n.canvasY === null);
    return needsArrange ? autoArrangeLayout(initialNodes, new Set()) : initialNodes;
  });
  const [undoStack, setUndoStack] = useState<WorkspaceNode[][]>([]);
  const [redoStack, setRedoStack] = useState<WorkspaceNode[][]>([]);
  const [collapsedIds, setCollapsedIds] = useState<Set<number>>(new Set());
  const [zoom, setZoom] = useState(0.95);
  const [pan, setPan] = useState({ x: 24, y: 24 });
  const [attrSearch, setAttrSearch] = useState('');
  const [dragAttrGroupId, setDragAttrGroupId] = useState<number | null>(null);
  const [dragConnectParentId, setDragConnectParentId] = useState<number | null>(null);
  const [hoverDropNodeId, setHoverDropNodeId] = useState<number | null>(null);
  const [showInspector, setShowInspector] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const panDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const nodeDragRef = useRef<{
    nodeId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    const needsArrange = initialNodes.some((n) => n.canvasX === null || n.canvasY === null);
    setNodes(needsArrange ? autoArrangeLayout(initialNodes, collapsedIds) : initialNodes);
  }, [initialNodes]);

  const commitNodes = useCallback(
    (updater: (prev: WorkspaceNode[]) => WorkspaceNode[]) => {
      setNodes((prev) => {
        const next = updater(prev);
        setUndoStack((u) => [...u.slice(-24), prev]);
        setRedoStack([]);
        return next;
      });
    },
    []
  );

  const handleUndo = () => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const last = u[u.length - 1];
      setRedoStack((r) => [...r, nodes]);
      setNodes(last);
      return u.slice(0, -1);
    });
  };

  const handleRedo = () => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const last = r[r.length - 1];
      setUndoStack((u) => [...u, nodes]);
      setNodes(last);
      return r.slice(0, -1);
    });
  };

  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const selectedNode = useMemo(
    () => (selectedNodeId ? nodeMap.get(selectedNodeId) || null : nodes[0] || null),
    [selectedNodeId, nodeMap, nodes]
  );

  // Visible nodes respecting branch collapse
  const visibleNodes = useMemo(() => {
    const out: WorkspaceNode[] = [];
    for (const n of nodes) {
      let curPid = n.parentId;
      let hidden = false;
      const seen = new Set<number>([n.id]);
      while (curPid && !seen.has(curPid)) {
        seen.add(curPid);
        if (collapsedIds.has(curPid)) {
          hidden = true;
          break;
        }
        curPid = nodeMap.get(curPid)?.parentId ?? null;
      }
      if (!hidden) out.push(n);
    }
    return out;
  }, [nodes, collapsedIds, nodeMap]);

  const handleFitView = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp || visibleNodes.length === 0) return;
    const minX = Math.min(...visibleNodes.map((n) => n.canvasX ?? 48));
    const minY = Math.min(...visibleNodes.map((n) => n.canvasY ?? 48));
    const maxX = Math.max(...visibleNodes.map((n) => (n.canvasX ?? 48) + NODE_W));
    const maxY = Math.max(...visibleNodes.map((n) => (n.canvasY ?? 48) + 165));
    const w = Math.max(1, maxX - minX + 90);
    const h = Math.max(1, maxY - minY + 90);
    const nextZoom = Math.max(0.45, Math.min(1.05, Math.min(vp.clientWidth / w, vp.clientHeight / h)));
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({
      x: Math.round((vp.clientWidth - w * nextZoom) / 2 - minX * nextZoom + 24),
      y: Math.round((vp.clientHeight - h * nextZoom) / 2 - minY * nextZoom + 24),
    });
  }, [visibleNodes]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (panDragRef.current) {
        const { startX, startY, origX, origY } = panDragRef.current;
        setPan({ x: origX + (e.clientX - startX), y: origY + (e.clientY - startY) });
      } else if (nodeDragRef.current) {
        const { nodeId, startX, startY, origX, origY } = nodeDragRef.current;
        const dx = Math.round((e.clientX - startX) / zoom);
        const dy = Math.round((e.clientY - startY) / zoom);
        setNodes((prev) =>
          prev.map((n) =>
            n.id === nodeId ? { ...n, canvasX: Math.max(12, origX + dx), canvasY: Math.max(12, origY + dy) } : n
          )
        );
      }
    };
    const onUp = () => {
      panDragRef.current = null;
      nodeDragRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [zoom]);

  const handleConnectAttr = (nodeId: number, groupId: number) => {
    commitNodes((prev) =>
      prev.map((n) => {
        if (n.id !== nodeId) return n;
        if (n.directConnections.some((c) => c.groupId === groupId && !c.isInheritedDisabled)) {
          return n;
        }
        const filtered = n.directConnections.filter((c) => c.groupId !== groupId);
        const nextConn: WorkspaceConnection = {
          groupId,
          isRequired: false,
          showInProduct: true,
          showInFilters: true,
          allowedValueIds: null,
          displayOrder: filtered.length + 1,
        };
        return { ...n, hasDraft: true, directConnections: [...filtered, nextConn] };
      })
    );
    showToast('Connected attribute on canvas!', 'success');
  };

  const handleDisconnectAttr = (nodeId: number, groupId: number) => {
    commitNodes((prev) =>
      prev.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              hasDraft: true,
              directConnections: n.directConnections.filter((c) => c.groupId !== groupId),
            }
          : n
      )
    );
  };

  const handleReparent = (childId: number, newParentId: number | null) => {
    if (wouldCycleClient(childId, newParentId, nodes)) {
      showToast('Circular hierarchy prevented: cannot nest inside a descendant.', 'error');
      return;
    }
    commitNodes((prev) => {
      const updated = prev.map((n) =>
        n.id === childId ? { ...n, parentId: newParentId, hasDraft: true } : n
      );
      return autoArrangeLayout(updated, collapsedIds);
    });
    showToast('Updated hierarchy connection on canvas.', 'success');
  };

  const handleSaveCanvasDraft = async () => {
    setSaving(true);
    try {
      await api.put('/admin/catalog/workspace/draft', {
        nodes: nodes.map((n) => ({ ...n, connections: n.directConnections })),
      });
      showToast('Canvas layout & connections saved to draft.', 'success');
      await onRefreshWorkspace();
      onWorkspaceBroadcast();
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not save canvas draft.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishCanvas = async () => {
    setPublishing(true);
    try {
      await api.post('/admin/catalog/workspace/publish', {
        nodes: nodes.map((n) => ({ ...n, connections: n.directConnections })),
      });
      showToast('Canvas published to live storefront!', 'success');
      await onRefreshWorkspace();
      onWorkspaceBroadcast();
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not publish canvas.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const filteredGroups = groups.filter(
    (g) => !attrSearch.trim() || g.name.toLowerCase().includes(attrSearch.trim().toLowerCase())
  );

  // SVG Edges between parent -> child categories
  const hierarchyEdges = useMemo(() => {
    const visIds = new Set(visibleNodes.map((n) => n.id));
    return visibleNodes
      .filter((n) => n.parentId && visIds.has(n.parentId))
      .map((child) => {
        const parent = nodeMap.get(child.parentId!)!;
        const x1 = (parent.canvasX ?? 48) + NODE_W;
        const y1 = (parent.canvasY ?? 48) + 64;
        const x2 = child.canvasX ?? 48;
        const y2 = (child.canvasY ?? 48) + 64;
        const dx = Math.max(40, Math.abs(x2 - x1) * 0.5);
        return {
          key: `${parent.id}-${child.id}`,
          d: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
          active: selectedNode?.id === child.id || selectedNode?.id === parent.id,
        };
      });
  }, [visibleNodes, nodeMap, selectedNode]);

  return (
    <div className="space-y-3">
      {/* Top Bar */}
      <div className="aarini-card p-3.5 bg-[#FFFBF6] border-[#E5D1BA] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBackToTree}
            className="aarini-btn-outline px-3 py-1.5 font-semibold inline-flex items-center gap-1.5 bg-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Tree View
          </button>
          <span className="font-serif text-base font-bold text-[#7A0E2E] inline-flex items-center gap-1.5">
            <GitBranch className="w-4 h-4 text-[#D4A353]" /> Visual Hierarchy &amp; Attribute Canvas
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              commitNodes((prev) => autoArrangeLayout(prev, collapsedIds));
              handleFitView();
            }}
            className="aarini-btn-outline px-2.5 py-1.5 bg-white font-medium"
          >
            Auto-Arrange
          </button>
          <button
            type="button"
            onClick={handleFitView}
            className="aarini-btn-outline px-2.5 py-1.5 bg-white inline-flex items-center gap-1"
          >
            <Maximize2 className="w-3 h-3" /> Fit View
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
            className="aarini-btn-outline p-1.5 bg-white"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="px-2 font-mono text-[11px] font-semibold text-[#5B4048]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
            className="aarini-btn-outline p-1.5 bg-white"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className="aarini-btn-outline p-1.5 bg-white disabled:opacity-40"
            title="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            className="aarini-btn-outline p-1.5 bg-white disabled:opacity-40"
            title="Redo"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveCanvasDraft}
            className="aarini-btn-outline px-3 py-1.5 font-semibold bg-white inline-flex items-center gap-1"
          >
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={handlePublishCanvas}
            className="aarini-btn-primary px-3.5 py-1.5 font-semibold inline-flex items-center gap-1"
          >
            <Rocket className="w-3.5 h-3.5" /> Publish
          </button>
        </div>
      </div>

      {/* Main Canvas Layout: Attribute Nodes Palette | Interactive Canvas | Node Property Panel */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch min-h-[560px]">
        {/* Left Attribute Nodes Palette */}
        <div className="w-full lg:w-60 shrink-0 aarini-card p-3 bg-[#FFFBF6] border-[#E5D1BA] flex flex-col gap-2.5 max-h-[600px]">
          <div className="font-serif text-sm font-bold text-[#7A0E2E] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#D4A353]" /> Attribute Nodes
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8C6D75] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              placeholder="Search attributes…"
              value={attrSearch}
              onChange={(e) => setAttrSearch(e.target.value)}
              style={{ paddingLeft: '2rem' }}
              className="aarini-input text-xs py-1.5 bg-white"
            />
          </div>
          <p className="text-[10.5px] text-[#75645E]">
            Drag onto any category node to connect:
          </p>
          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
            {filteredGroups.map((g) => (
              <div
                key={g.id}
                draggable
                onDragStart={() => setDragAttrGroupId(g.id)}
                onDragEnd={() => {
                  setDragAttrGroupId(null);
                  setHoverDropNodeId(null);
                }}
                className="rounded-xl bg-white border border-[#E5D1BA] p-2 cursor-grab active:cursor-grabbing hover:border-[#7A0E2E] flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <GripVertical className="w-3.5 h-3.5 text-[#9A857C] shrink-0" />
                  <span className="font-semibold text-[#2D181E] truncate">{g.name}</span>
                </div>
                {selectedNode && (
                  <button
                    type="button"
                    onClick={() => handleConnectAttr(selectedNode.id, g.id)}
                    className="text-[10px] font-bold text-[#7A0E2E] hover:underline shrink-0"
                  >
                    + Add
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Center Node Canvas */}
        <div
          ref={viewportRef}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget || (e.target as HTMLElement).dataset?.canvasBg === 'true') {
              panDragRef.current = { startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
            }
          }}
          style={{
            backgroundImage: 'radial-gradient(#E3D0C4 1.2px, transparent 1.2px)',
            backgroundSize: '20px 20px',
          }}
          className="flex-1 min-h-[540px] rounded-2xl border border-[#E5D1BA] bg-[#FFFDFB] relative overflow-hidden cursor-grab active:cursor-grabbing select-none"
        >
          <div
            data-canvas-bg="true"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
              width: '2400px',
              height: '1600px',
            }}
            className="relative"
          >
            {/* SVG Hierarchy Connectors */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none">
              {hierarchyEdges.map((edge) => (
                <path
                  key={edge.key}
                  d={edge.d}
                  fill="none"
                  stroke={edge.active ? '#7A0E2E' : '#C99B6B'}
                  strokeWidth={edge.active ? 2.5 : 2}
                  strokeDasharray={edge.active ? undefined : '5 3'}
                />
              ))}
            </svg>

            {/* Category & Connected Attribute Nodes */}
            {visibleNodes.map((node) => {
              const x = node.canvasX ?? 48;
              const y = node.canvasY ?? 48;
              const selected = selectedNode?.id === node.id;
              const childrenCount = nodes.filter((n) => n.parentId === node.id).length;
              const effAttrs = computeEffectiveForNode(node.id, nodes).filter(
                (a) => !a.isInheritedDisabled
              );

              return (
                <div
                  key={node.id}
                  style={{ left: `${x}px`, top: `${y}px`, width: `${NODE_W}px` }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectNode(node.id);
                    setShowInspector(true);
                  }}
                  onDragOver={(e) => {
                    if (dragAttrGroupId !== null || dragConnectParentId !== null) {
                      e.preventDefault();
                      setHoverDropNodeId(node.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (hoverDropNodeId === node.id) setHoverDropNodeId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setHoverDropNodeId(null);
                    if (dragAttrGroupId !== null) {
                      handleConnectAttr(node.id, dragAttrGroupId);
                      setDragAttrGroupId(null);
                    } else if (dragConnectParentId !== null && dragConnectParentId !== node.id) {
                      handleReparent(node.id, dragConnectParentId);
                      setDragConnectParentId(null);
                    }
                  }}
                  className={`absolute rounded-2xl bg-white border-2 p-3 transition-shadow cursor-pointer ${
                    hoverDropNodeId === node.id
                      ? 'border-[#7A0E2E] ring-4 ring-[#7A0E2E]/20 shadow-xl'
                      : selected
                      ? 'border-[#7A0E2E] shadow-[0_8px_22px_rgba(122,14,46,0.18)]'
                      : 'border-[#E5D1BA] shadow-[0_4px_12px_rgba(90,45,25,0.08)]'
                  }`}
                >
                  {/* Node Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          nodeDragRef.current = {
                            nodeId: node.id,
                            startX: e.clientX,
                            startY: e.clientY,
                            origX: x,
                            origY: y,
                          };
                        }}
                        title="Drag to move node"
                        className="cursor-grab active:cursor-grabbing text-[#9A857C] hover:text-[#7A0E2E]"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                      <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#E5D1BA] bg-[#FDF4EF] shrink-0">
                        <SareeImage src={node.imageUrl} alt={node.name} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-serif text-sm font-bold text-[#2D181E] truncate">
                          {node.name}
                        </div>
                        <div className="text-[10px] text-[#75645E]">
                          {node.parentId ? 'Subcategory' : 'Root Category'} • {node.productCount} products
                        </div>
                      </div>
                    </div>

                    {childrenCount > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCollapsedIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(node.id)) next.delete(node.id);
                            else next.add(node.id);
                            return next;
                          });
                        }}
                        className="p-1 rounded hover:bg-[#FDF4EF] text-[#7A0E2E]"
                        title={collapsedIds.has(node.id) ? 'Expand' : 'Collapse'}
                      >
                        {collapsedIds.has(node.id) ? (
                          <ChevronRight className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  {/* Connected Attribute Chips (Visual Attribute Sub-Nodes) */}
                  <div className="mt-2.5 flex flex-wrap gap-1 border-t border-[#F4ECE7] pt-2">
                    {effAttrs.length === 0 ? (
                      <span className="text-[10px] italic text-[#9A857C]">
                        Drop attribute nodes here
                      </span>
                    ) : (
                      effAttrs.slice(0, 5).map((a) => {
                        const grp = groupMap.get(a.groupId);
                        if (!grp) return null;
                        return (
                          <span
                            key={a.groupId}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold ${
                              a.inheritedFromName
                                ? 'bg-[#FEF4E6] text-[#9A4D00] border border-[#F5D6AA]'
                                : 'bg-[#FAEEE7] text-[#7A0E2E] border border-[#E5C9BE]'
                            }`}
                          >
                            <Tag className="w-2.5 h-2.5" />
                            {grp.name}
                          </span>
                        );
                      })
                    )}
                    {effAttrs.length > 5 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#FDF4EF] text-[9.5px] font-bold text-[#7A0E2E]">
                        +{effAttrs.length - 5}
                      </span>
                    )}
                  </div>

                  {/* Output Parent Handle (Drag to another node to set parent!) */}
                  <div
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation();
                      setDragConnectParentId(node.id);
                    }}
                    onDragEnd={() => {
                      setDragConnectParentId(null);
                      setHoverDropNodeId(null);
                    }}
                    title="Drag onto a subcategory node to connect Parent -> Child"
                    className="mt-2 pt-1.5 border-t border-[#F4ECE7] flex items-center justify-between text-[10px] text-[#75645E]"
                  >
                    <span className="inline-flex items-center gap-1 cursor-grab">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#7A0E2E]" /> Drag to nest child
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddProduct(node.id);
                      }}
                      className="font-bold text-[#7A0E2E] hover:underline"
                    >
                      + Product
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Node-Specific Editing Panel */}
        {showInspector && selectedNode && (
          <div className="w-full lg:w-72 shrink-0 aarini-card p-3.5 bg-[#FFFBF6] border-[#E5D1BA] space-y-3 text-xs max-h-[600px] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#EFE6DF] pb-2">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider font-bold text-[#8C6D75]">
                  Selected Node
                </div>
                <div className="font-serif text-base font-bold text-[#7A0E2E] truncate">
                  {selectedNode.name}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInspector(false)}
                className="p-1 rounded border border-[#E5D1BA] bg-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div>
              <label className="block font-semibold text-[#5B4048] mb-1">Parent Category</label>
              <select
                value={selectedNode.parentId || ''}
                onChange={(e) =>
                  handleReparent(selectedNode.id, e.target.value ? Number(e.target.value) : null)
                }
                className="aarini-input bg-white"
              >
                <option value="">None (Root Category)</option>
                {nodes
                  .filter(
                    (n) =>
                      n.id !== selectedNode.id &&
                      !wouldCycleClient(selectedNode.id, n.id, nodes)
                  )
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="font-bold text-[#5B4048]">Direct Connected Attributes</div>
              {selectedNode.directConnections.filter((c) => !c.isInheritedDisabled).length === 0 ? (
                <p className="text-[11px] text-[#8C6D75]">
                  Drag attributes from left panel onto this node or click + Add.
                </p>
              ) : (
                selectedNode.directConnections
                  .filter((c) => !c.isInheritedDisabled)
                  .map((c) => {
                    const g = groupMap.get(c.groupId);
                    if (!g) return null;
                    return (
                      <div
                        key={c.groupId}
                        className="flex items-center justify-between rounded-lg bg-white border border-[#EFE6DF] px-2.5 py-1.5"
                      >
                        <span className="font-semibold text-[#2D181E]">{g.name}</span>
                        <button
                          type="button"
                          onClick={() => handleDisconnectAttr(selectedNode.id, c.groupId)}
                          className="text-[10.5px] font-semibold text-[#B3263A] hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    );
                  })
              )}
            </div>

            <div className="pt-2 border-t border-[#EFE6DF] space-y-2">
              <button
                type="button"
                onClick={() => onAddProduct(selectedNode.id)}
                className="aarini-btn-primary w-full py-2 font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <ShoppingBag className="w-3.5 h-3.5" /> Add Product Here
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
