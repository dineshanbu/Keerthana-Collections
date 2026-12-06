import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Rocket, RotateCcw } from 'lucide-react';
import { api } from '../../../services/api';
import {
  type CatalogWorkflowStep,
  type WorkspaceGroup,
  type WorkspaceNode,
} from './catalogTypes';
import { CatalogWorkflowBar } from './CatalogWorkflowBar';
import { CatalogTreeStep } from './CatalogTreeStep';
import { CatalogVisualNodeBuilder } from './CatalogVisualNodeBuilder';
import { CatalogAttributeConnectStep } from './CatalogAttributeConnectStep';
import { CatalogProductsPage } from './CatalogProductsPage';
import {
  RealStorefrontPreview,
  broadcastCatalogPreviewRefresh,
  type StorefrontPreviewTarget,
} from './RealStorefrontPreview';

interface CatalogManagerPageProps {
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onRefreshStorefront: () => Promise<void> | void;
  onOpenAddProductForCategory?: (categoryId: number) => void;
}

export const CatalogManagerPage: React.FC<CatalogManagerPageProps> = ({
  showToast,
  onRefreshStorefront,
}) => {
  const [activeStep, setActiveStep] = useState<CatalogWorkflowStep>(1);
  const [visualMode, setVisualMode] = useState(false);

  const [nodes, setNodes] = useState<WorkspaceNode[]>([]);
  const [groups, setGroups] = useState<WorkspaceGroup[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [hasDraft, setHasDraft] = useState(false);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);

  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(null);
  const [productStepNonce, setProductStepNonce] = useState<{ nonce: number; categoryId?: number }>({
    nonce: 1,
  });

  // Preview target state for Step 4
  const [previewTarget, setPreviewTarget] = useState<StorefrontPreviewTarget>('category');
  const [previewProdSlug, setPreviewProdSlug] = useState<string | undefined>(undefined);
  const [previewRev, setPreviewRev] = useState(0);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const [wsRes, prodRes] = await Promise.all([
        api.get('/admin/catalog/workspace'),
        api.get('/admin/products'),
      ]);
      if (wsRes.data?.success) {
        const loadedNodes: WorkspaceNode[] = wsRes.data.nodes || [];
        setNodes(loadedNodes);
        setGroups(wsRes.data.groups || []);
        setHasDraft(Boolean(wsRes.data.hasDraft));
        setSelectedNodeId((prev) =>
          prev && loadedNodes.some((n) => n.id === prev) ? prev : loadedNodes[0]?.id ?? null
        );
      }
      if (prodRes.data?.success) {
        setProducts(prodRes.data.products || []);
      }
    } catch {
      showToast('Unable to load catalog workspace.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || nodes[0] || null,
    [nodes, selectedNodeId]
  );

  const handlePublishAll = async () => {
    setPublishing(true);
    try {
      const { data } = await api.post('/admin/catalog/workspace/publish', {});
      if (data?.success) {
        showToast('All catalog changes published to the live storefront!', 'success');
        await Promise.all([loadWorkspace(), onRefreshStorefront()]);
        setPreviewRev((r) => r + 1);
        broadcastCatalogPreviewRefresh();
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not publish changes.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleDiscardDraft = async () => {
    if (!window.confirm('Discard all unpublished catalog drafts?')) return;
    try {
      await api.post('/admin/catalog/workspace/discard');
      showToast('Unpublished draft changes discarded.', 'info');
      await loadWorkspace();
      setPreviewRev((r) => r + 1);
      broadcastCatalogPreviewRefresh();
    } catch {
      showToast('Could not discard drafts.', 'error');
    }
  };

  const handleLaunchProductForCategory = (catId?: number) => {
    const targetId = catId ?? selectedNode?.id;
    if (targetId) setSelectedNodeId(targetId);
    setProductStepNonce({ nonce: Date.now(), categoryId: targetId });
    setActiveStep(3);
  };

  const handleSelectStep = (step: CatalogWorkflowStep) => {
    if (step === 3) {
      setProductStepNonce({ nonce: Date.now(), categoryId: selectedNode?.id });
    }
    if (step === 4) {
      setPreviewTarget(selectedNode?.parentId ? 'subcategory' : 'category');
      setPreviewRev((r) => r + 1);
    }
    setActiveStep(step);
  };

  return (
    <div className="space-y-4">
      <CatalogWorkflowBar
        activeStep={activeStep}
        onSelectStep={handleSelectStep}
        hasDraft={hasDraft}
        publishing={publishing}
        onPublishAll={handlePublishAll}
        onDiscardDraft={handleDiscardDraft}
        onQuickAddProduct={() => handleLaunchProductForCategory(selectedNode?.id)}
        categoryCount={nodes.length}
        selectedCategoryName={selectedNode?.name}
      />

      {/* STEP 1: Hierarchical Category Tree (Default) OR Optional Visual Node Builder */}
      {activeStep === 1 && !visualMode && (
        <CatalogTreeStep
          nodes={nodes}
          selectedNodeId={selectedNode?.id ?? null}
          loading={loading}
          onSelectNode={setSelectedNodeId}
          onOpenVisualBuilder={() => setVisualMode(true)}
          onManageAttributes={(cid) => {
            setSelectedNodeId(cid);
            setActiveStep(2);
          }}
          onAddProduct={(cid) => handleLaunchProductForCategory(cid)}
          onPreviewCategory={(node) => {
            setSelectedNodeId(node.id);
            setPreviewTarget(node.parentId ? 'subcategory' : 'category');
            setPreviewProdSlug(undefined);
            setPreviewRev((r) => r + 1);
            setActiveStep(4);
          }}
          onRefreshWorkspace={loadWorkspace}
          onWorkspaceBroadcast={() => {
            setPreviewRev((r) => r + 1);
            broadcastCatalogPreviewRefresh();
          }}
          showToast={showToast}
        />
      )}

      {activeStep === 1 && visualMode && (
        <CatalogVisualNodeBuilder
          initialNodes={nodes}
          groups={groups}
          selectedNodeId={selectedNode?.id ?? null}
          onSelectNode={setSelectedNodeId}
          onBackToTree={() => setVisualMode(false)}
          onAddProduct={(cid) => handleLaunchProductForCategory(cid)}
          onRefreshWorkspace={loadWorkspace}
          onWorkspaceBroadcast={() => {
            setPreviewRev((r) => r + 1);
            broadcastCatalogPreviewRefresh();
          }}
          showToast={showToast}
        />
      )}

      {/* STEP 2: Two-Column Attributes & Filters Connection */}
      {activeStep === 2 && (
        <CatalogAttributeConnectStep
          nodes={nodes}
          groups={groups}
          selectedNodeId={selectedNode?.id ?? null}
          onSelectNode={setSelectedNodeId}
          onBackToCategories={() => setActiveStep(1)}
          onNextAddProduct={(cid) => handleLaunchProductForCategory(cid)}
          onRefreshWorkspace={loadWorkspace}
          onWorkspaceBroadcast={() => {
            setPreviewRev((r) => r + 1);
            broadcastCatalogPreviewRefresh();
          }}
          showToast={showToast}
        />
      )}

      {/* STEP 3: Dedicated 4-Step Product Builder Connected to Selected Category */}
      {activeStep === 3 && (
        <CatalogProductsPage
          embeddedBuilderOnly
          initialCreateTrigger={productStepNonce}
          onBackToWorkflow={() => setActiveStep(1)}
          onProductSaved={async (savedSlug) => {
            await loadWorkspace();
            setPreviewProdSlug(savedSlug);
            setPreviewTarget(savedSlug ? 'product' : 'category');
            setPreviewRev((r) => r + 1);
            setActiveStep(4);
          }}
          showToast={showToast}
          onRefreshStorefront={onRefreshStorefront}
        />
      )}

      {/* STEP 4: Optional Dedicated Storefront Preview & Publish */}
      {activeStep === 4 && (
        <div className="space-y-3">
          <div className="aarini-card p-3.5 bg-[#FFFBF6] border-[#E5D1BA] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveStep(1)}
                className="aarini-btn-outline px-3 py-1.5 bg-white font-semibold inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Categories
              </button>
              <span className="text-[#5B4048]">
                Testing live storefront components with{' '}
                <strong className="text-[#7A0E2E]">Draft Overlay Active</strong> before publishing.
              </span>
            </div>

            <div className="flex items-center gap-2">
              {hasDraft && (
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  className="aarini-btn-outline px-3 py-1.5 text-[#B3263A] bg-white inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Discard Draft
                </button>
              )}
              <button
                type="button"
                disabled={publishing}
                onClick={handlePublishAll}
                className="aarini-btn-primary px-4 py-1.5 font-semibold inline-flex items-center gap-1.5"
              >
                <Rocket className="w-3.5 h-3.5" /> {publishing ? 'Publishing…' : 'Publish Live'}
              </button>
            </div>
          </div>

          <RealStorefrontPreview
            open
            embedded
            defaultTarget={previewTarget}
            categorySlug={selectedNode?.parentId ? undefined : selectedNode?.slug}
            subcategorySlug={selectedNode?.parentId ? selectedNode?.slug : undefined}
            productSlug={previewProdSlug}
            categories={nodes}
            products={products}
            revisionKey={previewRev}
          />
        </div>
      )}
    </div>
  );
};
