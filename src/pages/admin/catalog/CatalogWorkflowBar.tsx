import React, { useState } from 'react';
import {
  ArrowRight,
  Eye,
  FolderTree,
  HelpCircle,
  Plus,
  Rocket,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import type { CatalogWorkflowStep } from './catalogTypes';

interface CatalogWorkflowBarProps {
  activeStep: CatalogWorkflowStep;
  onSelectStep: (step: CatalogWorkflowStep) => void;
  hasDraft: boolean;
  publishing: boolean;
  onPublishAll: () => void;
  onDiscardDraft: () => void;
  onQuickAddProduct: () => void;
  categoryCount: number;
  selectedCategoryName?: string;
}

const WORKFLOW_STEPS: {
  step: CatalogWorkflowStep;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
}[] = [
  {
    step: 1,
    title: '1. Create Categories',
    subtitle: 'Set up category hierarchy',
    icon: <FolderTree className="w-4 h-4" />,
  },
  {
    step: 2,
    title: '2. Connect Attributes',
    subtitle: 'Link attributes & filters',
    icon: <Sparkles className="w-4 h-4" />,
  },
  {
    step: 3,
    title: '3. Add Product',
    subtitle: 'Create products with attributes',
    icon: <ShoppingBag className="w-4 h-4" />,
  },
  {
    step: 4,
    title: '4. Preview & Publish',
    subtitle: 'Check storefront & go live',
    icon: <Eye className="w-4 h-4" />,
  },
];

export const CatalogWorkflowBar: React.FC<CatalogWorkflowBarProps> = ({
  activeStep,
  onSelectStep,
  hasDraft,
  publishing,
  onPublishAll,
  onDiscardDraft,
  onQuickAddProduct,
  categoryCount,
  selectedCategoryName,
}) => {
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);

  return (
    <div className="space-y-3">
      {/* Header Banner */}
      <div className="aarini-card p-4 sm:p-5 bg-[#FFFBF6] border-[#E5D1BA] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#7A0E2E]">
              Catalog Manager
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#FDF4EF] border border-[#EEDAD0] text-[#7A0E2E]">
              {categoryCount} Categories
            </span>
            {hasDraft ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#FEF4E6] text-[#9A4D00] border border-[#F5D6AA]">
                Draft Changes Pending
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#DDF1E2] text-[#1F6E3D]">
                Live on Storefront
              </span>
            )}
          </div>
          <p className="text-xs text-[#6B535A] mt-0.5">
            Simple category-first workflow for categories, attributes, products, and storefront preview
            {selectedCategoryName ? ` • Selected: ${selectedCategoryName}` : ''}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setHowItWorksOpen(true)}
            className="aarini-btn-outline px-3 py-2 font-semibold inline-flex items-center gap-1.5 bg-white"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#7A0E2E]" /> How It Works
          </button>

          {hasDraft && (
            <>
              <button
                type="button"
                onClick={onDiscardDraft}
                className="aarini-btn-outline px-3 py-2 font-semibold inline-flex items-center gap-1 text-[#B3263A] bg-white"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Discard Draft
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={onPublishAll}
                className="aarini-btn-primary px-3.5 py-2 font-semibold inline-flex items-center gap-1.5"
              >
                <Rocket className="w-3.5 h-3.5" /> {publishing ? 'Publishing…' : 'Publish Changes'}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onQuickAddProduct}
            className="aarini-btn-primary px-4 py-2 font-semibold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" /> Add Saree
          </button>
        </div>
      </div>

      {/* 4-Step Interactive Workflow Stepper */}
      <div className="aarini-card p-2.5 bg-[#FFFBF6] border-[#E5D1BA]">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 items-center">
          {WORKFLOW_STEPS.map((st, idx) => {
            const active = activeStep === st.step;
            const visited = activeStep > st.step;
            return (
              <div key={st.step} className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectStep(st.step)}
                  className={`flex-1 flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-[#7A0E2E] text-white border-[#7A0E2E] shadow-sm'
                      : visited
                      ? 'bg-[#FAEEE7] text-[#7A0E2E] border-[#E5C9BE] hover:bg-[#F5E2D9]'
                      : 'bg-white text-[#3B232A] border-[#EFE6DF] hover:border-[#D4A353]'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-white/15 text-[#F6E1B7]'
                        : visited
                        ? 'bg-white text-[#7A0E2E]'
                        : 'bg-[#FDF4EF] text-[#7A0E2E]'
                    }`}
                  >
                    {st.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{st.title}</div>
                    <div
                      className={`text-[10.5px] truncate ${
                        active ? 'text-[#F8E7E3]/90' : 'text-[#75645E]'
                      }`}
                    >
                      {st.subtitle}
                    </div>
                  </div>
                </button>
                {idx < WORKFLOW_STEPS.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-[#C4A696] hidden xl:block shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* How It Works Modal */}
      {howItWorksOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFF9F6] border border-[#E5D1BA] rounded-2xl max-w-xl w-full p-5 space-y-4 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-[#EFE6DF] pb-3">
              <div>
                <h3 className="font-serif text-xl font-bold text-[#7A0E2E]">
                  How Catalog Management Works
                </h3>
                <p className="text-[11px] text-[#6B535A]">
                  A simple 4-step workflow keeping categories, filters, and sarees cleanly synchronized.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHowItWorksOpen(false)}
                className="p-1.5 rounded-lg border border-[#E5D1BA] bg-white text-[#5B4048]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  num: '1',
                  title: 'Create Categories & Subcategories',
                  desc: 'Organize Sarees -> Silk Sarees -> Kanchipuram / Banarasi in the Tree View, or open the optional Visual Builder to rearrange visually.',
                },
                {
                  num: '2',
                  title: 'Connect Attributes & Filters',
                  desc: 'Drag reusable attributes (Fabric, Colour, Occasion, Zari Type) to a category. Child subcategories automatically inherit parent attributes unless overridden.',
                },
                {
                  num: '3',
                  title: 'Add Products with Smart Attributes',
                  desc: 'Selecting a category loads only its connected attributes & allowed values across the 4-step product builder with drag-drop images and live preview.',
                },
                {
                  num: '4',
                  title: 'Preview & Publish Safely',
                  desc: 'Inspect desktop, tablet, and mobile storefront views with draft changes active before publishing to the live boutique.',
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="flex items-start gap-3 p-3 rounded-xl bg-white border border-[#EFE6DF]"
                >
                  <span className="w-6 h-6 rounded-full bg-[#7A0E2E] text-white font-bold flex items-center justify-center shrink-0">
                    {step.num}
                  </span>
                  <div>
                    <div className="font-bold text-[#2D181E]">{step.title}</div>
                    <div className="text-[11px] text-[#6B535A] mt-0.5">{step.desc}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setHowItWorksOpen(false)}
                className="aarini-btn-primary px-5 py-2 font-semibold"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
