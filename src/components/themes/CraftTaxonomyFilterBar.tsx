import React, { useMemo } from 'react';
import { Layers, Sparkles, Tag, X } from 'lucide-react';
import {
  MAIN_SECTIONS,
  MainSectionId,
  SUB_CRAFTS_REGISTRY,
} from '../../registry/craftsRegistry';
import { StorefrontThemeSpec } from '../../lib/storefrontThemes';

export interface CraftTaxonomyProductLike {
  id: string;
  name?: string;
  craftId?: string;
  craftName?: string;
  category?: string;
  description?: string;
}

export interface CraftTaxonomySelection {
  mainSectionId: MainSectionId | 'all';
  subCraftId: string | 'all';
  itemCategory: string | 'all';
}

interface CraftTaxonomyFilterBarProps {
  products: CraftTaxonomyProductLike[];
  value: CraftTaxonomySelection;
  onChange: (next: CraftTaxonomySelection) => void;
  theme?: StorefrontThemeSpec;
  compact?: boolean;
}

export function resolveProductCraftMatch(
  product: CraftTaxonomyProductLike,
  selection: CraftTaxonomySelection
): boolean {
  const haystack = [
    product.name,
    product.craftName,
    product.craftId,
    product.category,
    product.description,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (selection.mainSectionId !== 'all') {
    const sectionCrafts = SUB_CRAFTS_REGISTRY.filter(
      (c) => c.mainSectionId === selection.mainSectionId
    );
    const matchedSection = sectionCrafts.some((c) => {
      if (product.craftId && product.craftId.toLowerCase() === c.id.toLowerCase()) return true;
      if (haystack.includes(c.nameAr.toLowerCase())) return true;
      return c.sampleCategories.some((cat) => haystack.includes(cat.toLowerCase()));
    });
    if (!matchedSection) return false;
  }

  if (selection.subCraftId !== 'all') {
    const subDef = SUB_CRAFTS_REGISTRY.find((c) => c.id === selection.subCraftId);
    const matchedSub =
      (product.craftId && product.craftId.toLowerCase() === selection.subCraftId.toLowerCase()) ||
      (subDef && haystack.includes(subDef.nameAr.toLowerCase())) ||
      (subDef && subDef.sampleCategories.some((cat) => haystack.includes(cat.toLowerCase())));
    if (!matchedSub) return false;
  }

  if (selection.itemCategory !== 'all') {
    const catLower = selection.itemCategory.toLowerCase();
    const matchedCat =
      (product.category && product.category.toLowerCase() === catLower) ||
      haystack.includes(catLower);
    if (!matchedCat) return false;
  }

  return true;
}

/**
 * شريط التصفية الثلاثي المتدرج المرتبط تلقائياً ببيانات منظومة الشمساوية الحقيقية:
 * 1) القسم الرئيسي (مثل: الحبال والنسيج والخيوط)
 * 2) الورشة / الحرفة الفرعية (مثل: مكرمية، كروشيه، أركت)
 * 3) الصنف / التصنيف الفرعي للقطعة (مثل: كوشن، رانر، جدارية، سجاد...)
 */
export const CraftTaxonomyFilterBar: React.FC<CraftTaxonomyFilterBarProps> = ({
  products,
  value,
  onChange,
  theme,
  compact = false,
}) => {
  // Detect which real sections, sub-crafts, and item categories actually exist in these live products
  const derivedTaxonomy = useMemo(() => {
    const activeSectionIds = new Set<MainSectionId>();
    const activeSubCraftIds = new Set<string>();
    const liveCategoriesBySub = new Map<string, Set<string>>();
    const allLiveCategories = new Set<string>();

    for (const p of products) {
      const cat = (p.category || '').trim();
      if (cat) allLiveCategories.add(cat);

      const hay = [p.name, p.craftName, p.craftId, p.category, p.description]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      let matchedCraft = SUB_CRAFTS_REGISTRY.find(
        (c) => p.craftId && p.craftId.toLowerCase() === c.id.toLowerCase()
      );
      if (!matchedCraft) {
        matchedCraft = SUB_CRAFTS_REGISTRY.find(
          (c) =>
            hay.includes(c.nameAr.toLowerCase()) ||
            c.sampleCategories.some((sc) => hay.includes(sc.toLowerCase()))
        );
      }

      if (matchedCraft) {
        activeSectionIds.add(matchedCraft.mainSectionId);
        activeSubCraftIds.add(matchedCraft.id);
        if (!liveCategoriesBySub.has(matchedCraft.id)) {
          liveCategoriesBySub.set(matchedCraft.id, new Set());
        }
        if (cat) liveCategoriesBySub.get(matchedCraft.id)!.add(cat);
        for (const sc of matchedCraft.sampleCategories) {
          if (hay.includes(sc.toLowerCase())) {
            liveCategoriesBySub.get(matchedCraft.id)!.add(sc);
          }
        }
      }
    }

    const sections = MAIN_SECTIONS.filter((s) => activeSectionIds.has(s.id));
    const subCraftsForSection = SUB_CRAFTS_REGISTRY.filter((c) => {
      if (!activeSubCraftIds.has(c.id)) return false;
      if (value.mainSectionId !== 'all' && c.mainSectionId !== value.mainSectionId) return false;
      return true;
    });

    const itemCategories: string[] = [];
    if (value.subCraftId !== 'all') {
      const fromLive = Array.from(liveCategoriesBySub.get(value.subCraftId) || []);
      fromLive.forEach((c) => {
        if (!itemCategories.includes(c)) itemCategories.push(c);
      });
    } else if (value.mainSectionId !== 'all') {
      subCraftsForSection.forEach((sc) => {
        Array.from(liveCategoriesBySub.get(sc.id) || []).forEach((c) => {
          if (!itemCategories.includes(c)) itemCategories.push(c);
        });
      });
    } else {
      Array.from(allLiveCategories).forEach((c) => {
        if (!itemCategories.includes(c)) itemCategories.push(c);
      });
    }

    return { sections, subCraftsForSection, itemCategories };
  }, [products, value.mainSectionId, value.subCraftId]);

  const hasEnoughVariety =
    derivedTaxonomy.sections.length > 1 ||
    derivedTaxonomy.subCraftsForSection.length > 1 ||
    derivedTaxonomy.itemCategories.length > 1;

  if (!hasEnoughVariety) return null;

  const hasActiveFilter =
    value.mainSectionId !== 'all' ||
    value.subCraftId !== 'all' ||
    value.itemCategory !== 'all';

  const surfaceBg = theme?.surfaceBg || '#FFFFFF';
  const softBg = theme?.softBg || '#F3EFE6';
  const borderColor = theme?.borderColor || '#D4CCBC';
  const inkColor = theme?.inkColor || '#0C1427';
  const mutedColor = theme?.mutedColor || '#64748B';
  const accentBg = theme?.accentBg || '#EA580C';
  const accentInk = theme?.accentInk || '#FFFFFF';

  const pillRadius =
    theme?.categoryLayout === 'circular_medallions'
      ? 'rounded-full'
      : theme?.categoryLayout === 'brutalist_tabs'
        ? 'rounded-none'
        : 'rounded-xl';

  return (
    <div
      dir="rtl"
      className={`border transition-all ${compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'} ${
        theme?.cardRadiusClass || 'rounded-2xl'
      }`}
      style={{
        backgroundColor: surfaceBg,
        borderColor,
        color: inkColor,
      }}
    >
      {/* Level 1: Main Craft Sections (القسم الرئيسي) */}
      {derivedTaxonomy.sections.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="text-[11px] font-black inline-flex items-center gap-1 ml-1 shrink-0"
            style={{ color: mutedColor }}
          >
            <Layers className="w-3.5 h-3.5" style={{ color: accentBg }} />
            <span>الأقسام:</span>
          </span>

          <button
            type="button"
            onClick={() =>
              onChange({ mainSectionId: 'all', subCraftId: 'all', itemCategory: 'all' })
            }
            className={`px-3 py-1.5 text-[11px] font-black border transition cursor-pointer ${pillRadius}`}
            style={{
              backgroundColor: value.mainSectionId === 'all' ? accentBg : softBg,
              color: value.mainSectionId === 'all' ? accentInk : inkColor,
              borderColor: value.mainSectionId === 'all' ? accentBg : borderColor,
            }}
          >
            كل الأقسام
          </button>

          {derivedTaxonomy.sections.map((sec) => {
            const active = value.mainSectionId === sec.id;
            const cleanName = sec.nameAr.replace(/^\d+\.\s*/, '');
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() =>
                  onChange({
                    mainSectionId: active ? 'all' : sec.id,
                    subCraftId: 'all',
                    itemCategory: 'all',
                  })
                }
                className={`px-3 py-1.5 text-[11px] font-black border transition cursor-pointer ${pillRadius}`}
                style={{
                  backgroundColor: active ? accentBg : softBg,
                  color: active ? accentInk : inkColor,
                  borderColor: active ? accentBg : borderColor,
                }}
              >
                {cleanName}
              </button>
            );
          })}

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() =>
                onChange({ mainSectionId: 'all', subCraftId: 'all', itemCategory: 'all' })
              }
              className="mr-auto px-2.5 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 border cursor-pointer opacity-80 hover:opacity-100"
              style={{ borderColor, color: mutedColor }}
            >
              <X className="w-3 h-3" />
              <span>مسح التصفية</span>
            </button>
          )}
        </div>
      )}

      {/* Level 2: Workshops / Sub-Crafts (الورشة / الحرفة: مثل مكرمية، كروشيه، أركت) */}
      {derivedTaxonomy.subCraftsForSection.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5 pt-2 border-t"
          style={{ borderColor }}
        >
          <span
            className="text-[11px] font-black inline-flex items-center gap-1 ml-1 shrink-0"
            style={{ color: mutedColor }}
          >
            <Sparkles className="w-3.5 h-3.5" style={{ color: accentBg }} />
            <span>الورش والحرف:</span>
          </span>

          <button
            type="button"
            onClick={() =>
              onChange({ ...value, subCraftId: 'all', itemCategory: 'all' })
            }
            className={`px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer ${pillRadius}`}
            style={{
              backgroundColor: value.subCraftId === 'all' ? accentBg : 'transparent',
              color: value.subCraftId === 'all' ? accentInk : inkColor,
              borderColor: value.subCraftId === 'all' ? accentBg : borderColor,
            }}
          >
            الكل
          </button>

          {derivedTaxonomy.subCraftsForSection.map((craft) => {
            const active = value.subCraftId === craft.id;
            return (
              <button
                key={craft.id}
                type="button"
                onClick={() =>
                  onChange({
                    mainSectionId: craft.mainSectionId,
                    subCraftId: active ? 'all' : craft.id,
                    itemCategory: 'all',
                  })
                }
                className={`px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer ${pillRadius}`}
                style={{
                  backgroundColor: active ? accentBg : 'transparent',
                  color: active ? accentInk : inkColor,
                  borderColor: active ? accentBg : borderColor,
                }}
              >
                {craft.nameAr}
              </button>
            );
          })}
        </div>
      )}

      {/* Level 3: Item Sub-Categories (التصنيف الفرعي: مثل كوشن، رانر، سجاد، أرجوحة...) */}
      {derivedTaxonomy.itemCategories.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5 pt-2 border-t"
          style={{ borderColor }}
        >
          <span
            className="text-[11px] font-black inline-flex items-center gap-1 ml-1 shrink-0"
            style={{ color: mutedColor }}
          >
            <Tag className="w-3.5 h-3.5" style={{ color: accentBg }} />
            <span>نوع القطعة:</span>
          </span>

          <button
            type="button"
            onClick={() => onChange({ ...value, itemCategory: 'all' })}
            className={`px-2.5 py-1 text-[10px] font-bold border transition cursor-pointer ${pillRadius}`}
            style={{
              backgroundColor: value.itemCategory === 'all' ? accentBg : 'transparent',
              color: value.itemCategory === 'all' ? accentInk : mutedColor,
              borderColor: value.itemCategory === 'all' ? accentBg : borderColor,
            }}
          >
            الكل
          </button>

          {derivedTaxonomy.itemCategories.slice(0, 18).map((cat) => {
            const active = value.itemCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() =>
                  onChange({
                    ...value,
                    itemCategory: active ? 'all' : cat,
                  })
                }
                className={`px-2.5 py-1 text-[10px] font-bold border transition cursor-pointer ${pillRadius}`}
                style={{
                  backgroundColor: active ? accentBg : softBg,
                  color: active ? accentInk : inkColor,
                  borderColor: active ? accentBg : borderColor,
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
