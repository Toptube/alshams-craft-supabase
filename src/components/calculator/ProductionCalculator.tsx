import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  CalculationInput,
  CalculationOutput,
  CraftCategory,
  Shape3DType,
  UserProfile,
  ExtraMaterialRow,
  SavedProductRecord,
  RawMaterialItem,
  EmployeeProfile,
  FixedAsset,
  UnifiedPricingMode,
} from '../../types';
import {
  CRAFT_CATEGORIES,
  CORD_TYPES,
  calculateMacrame,
  is3DCategory,
  isLargeItemCategory,
  getGenderArtistTitle,
  getGenderCreatorAdjective,
  FOUNDATIONAL_UNITS,
} from '../../utils/macrameMath';
import { tenantStorage } from '../../db/dexieDB';
import { flushProductSync } from '../../db/productsCloud';
import { markProductDirty, isPending } from '../../db/productSyncQueue';
import { publishProductToMarketplace } from '../../db/marketplaceCloud';
import { isProductCosted } from '../../lib/catalogStatus';
import { supabase } from '../../lib/supabase';
import {
  MAIN_SECTIONS,
  SUB_CRAFTS_REGISTRY,
  MainSectionId,
  executeCraftCalculation,
  calculateFusionCraftCost,
  getMainSectionForCraft,
} from '../../registry/craftsRegistry';
import {
  getThreadThicknessOptions,
  formatThreadThicknessRangeLabel,
} from '../../registry/unifiedMaterialsRegistry';
import {
  getDefaultParamsForWorkshop,
  getWorkshopSpec,
} from '../../utils/craftEquationsEngine';
import { WorkshopDynamicFieldsCard } from './WorkshopDynamicFieldsCard';
import { UnifiedPricingStep4Panel } from './UnifiedPricingStep4Panel';
import { playSuccessSound, playErrorSound } from '../../lib/sounds';
import { useTranslation } from '../../lib/i18n';
import { useExperienceMode } from '../../types/experienceMode';
import {
  getOnboardingWalletAccountKey,
  markOnboardingStepManualDone,
} from '../../services/onboardingJourneyService';
import { compressImageFile } from '../../utils/imageCompressor';
import {
  Calculator,
  Scroll,
  Pencil,
  Plus,
  Trash2,
  Save,
  Share2,
  Sparkles,
  Layers,
  Scale,
  DollarSign,
  Package,
  Truck,
  Building,
  Info,
  CheckCircle,
  AlertTriangle,
  RotateCcw,
  Boxes,
  UserCheck,
  PlusCircle,
  Cloud,
  CloudOff,
  Check,
  AlertCircle,
  HardDrive,
  RefreshCw,
  Search,
  ChevronDown,
  X,
  CheckCircle2,
  FileText,
  Settings,
  Edit2,
  Wrench,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  generateArtisanQuotationPDF,
  extractQuotationDataFromRecord,
} from '../../services/quotationPdfGenerator';
import { CostBreakdownDonutChart } from './CostBreakdownDonutChart';
import { NumberInput } from '../ui/NumberInput';
import {
  isBasicMaterial,
  isExtraMaterial,
  stripParentheses,
  adaptMaterialToCordOption,
} from '../../services/materialCalculatorAdapter';
import {
  getMaterialsFromSupabase,
  getUnitsFromSupabase,
} from '../../db/supabaseService';

interface ProductionCalculatorProps {
  profile: UserProfile;
  initialRecord?: SavedProductRecord | null;
  onOpenWhatsAppShare: (record: SavedProductRecord) => void;
  onOpenNewMaterialModal: () => void;
  onOpenManageCrafts?: () => void;
  onAddCraftToProfile?: (craftId: string) => void;
  onSavedSuccess?: () => void;
  externalNotesToTransfer?: string | null;
  onNotesTransferredHandled?: () => void;
}

export const ProductionCalculator: React.FC<ProductionCalculatorProps> = ({
  profile,
  initialRecord,
  onOpenWhatsAppShare,
  onOpenNewMaterialModal,
  onOpenManageCrafts,
  onAddCraftToProfile,
  onSavedSuccess,
  externalNotesToTransfer,
  onNotesTransferredHandled,
}) => {
  const { t: tr } = useTranslation();
  // Live Raw Materials & Employees from Database
  const [dbMaterials, setDbMaterials] = useState<RawMaterialItem[]>([]);
  const [dbEmployees, setDbEmployees] = useState<EmployeeProfile[]>([]);
  const [lowStockMaterialsList, setLowStockMaterialsList] = useState<Array<{
    id: string;
    name: string;
    currentStock: number;
    minAlertThreshold: number;
    unit: string;
    costPerUnit: number;
    supplierId?: string;
  }>>([]);
  const [isRestockAlertDismissed, setIsRestockAlertDismissed] = useState(false);

  // 1. Specialized Textile Workshops list for quick switching
  const TEXTILE_WORKSHOPS = useMemo(() => [
    { id: 'macrame', nameAr: 'المكرمية والعقد اليدوي', shortName: 'المكرمية', icon: '🪢', defaultCat: 'جدارية' },
    { id: 'crochet', nameAr: 'كروشيه', shortName: 'كروشيه', icon: '🧶', defaultCat: 'باسكت كروشيه' },
    { id: 'zigzag', nameAr: 'حبال الزجزاج وخياطة الماكينة', shortName: 'الزجزاج', icon: '🧵', defaultCat: 'باسكت حلزوني' },
    { id: 'kilim', nameAr: 'الكليم والنسيج اليدوي', shortName: 'الكليم', icon: '🪡', defaultCat: 'كليم نول أرضي' },
    { id: 'punch_needle', nameAr: 'إبرة النقاش (بانش نيدل)', shortName: 'بانش نيدل', icon: '🎨', defaultCat: 'تابلوه حائطي' },
    { id: 'tufting_gun', nameAr: 'مسدس التافت وصناعة السجاد', shortName: 'التافتنج', icon: '🔫', defaultCat: 'سجادة فنية أرضية' },
  ], []);

  // User selected crafts & sequential dropdowns (STRICTLY artist's selected workshops!)
  const userCraftIds = useMemo(() => {
    const raw =
      profile.selectedCrafts && profile.selectedCrafts.length > 0
        ? profile.selectedCrafts
        : ['macrame'];
    return Array.from(new Set(raw.map((id) => (id === 'kilim' ? 'kelim' : id))));
  }, [profile.selectedCrafts]);

  // Temporarily allow an exported/archived record's craft so Saqr export or Archive load is never blocked
  const externalRecordCraftId = useMemo(() => {
    const raw = initialRecord?.craftId || initialRecord?.input?.craftId;
    if (!raw) return null;
    return raw === 'kilim' ? 'kelim' : raw;
  }, [initialRecord]);

  const effectiveCraftIds = useMemo(() => {
    if (externalRecordCraftId && !userCraftIds.includes(externalRecordCraftId)) {
      return [...userCraftIds, externalRecordCraftId];
    }
    return userCraftIds;
  }, [userCraftIds, externalRecordCraftId]);

  // Sub-crafts selected by the artisan
  const userSubCrafts = useMemo(() => {
    const list = SUB_CRAFTS_REGISTRY.filter((sc) => effectiveCraftIds.includes(sc.id));
    return list.length > 0 ? list : SUB_CRAFTS_REGISTRY.filter((sc) => sc.id === 'macrame');
  }, [effectiveCraftIds]);

  // Only show Main Sections that contain at least one of the artist's selected workshops
  const availableMainSections = useMemo(() => {
    const allowedSecIds = new Set(userSubCrafts.map((sc) => sc.mainSectionId));
    const filtered = MAIN_SECTIONS.filter((sec) => allowedSecIds.has(sec.id));
    return filtered.length > 0 ? filtered : MAIN_SECTIONS.slice(0, 1);
  }, [userSubCrafts]);

  const [selectedSectionId, setSelectedSectionId] = useState<string>(() => {
    if (initialRecord?.mainSectionId) return initialRecord.mainSectionId;
    const firstCraft = userSubCrafts[0];
    return firstCraft?.mainSectionId || 'ropes_textiles';
  });

  // Keep selectedSectionId in sync if availableMainSections change
  useEffect(() => {
    if (availableMainSections.length > 0) {
      if (!selectedSectionId || !availableMainSections.some((s) => s.id === selectedSectionId)) {
        setSelectedSectionId(availableMainSections[0].id);
      }
    }
  }, [availableMainSections, selectedSectionId]);

  // Sub-crafts under selected main section — ONLY artist's selected workshops!
  const availableSubCrafts = useMemo(() => {
    if (!selectedSectionId) return [];
    return userSubCrafts.filter((sc) => sc.mainSectionId === selectedSectionId);
  }, [selectedSectionId, userSubCrafts]);

  const [selectedCraftId, setSelectedCraftId] = useState<string>(() => {
    if (initialRecord?.craftId) return initialRecord.craftId === 'kilim' ? 'kelim' : initialRecord.craftId;
    return userSubCrafts[0]?.id || 'macrame';
  });

  // Keep selectedCraftId in sync when availableSubCrafts change
  useEffect(() => {
    if (availableSubCrafts.length > 0) {
      if (!selectedCraftId || !availableSubCrafts.some((c) => c.id === selectedCraftId)) {
        setSelectedCraftId(availableSubCrafts[0].id);
      }
    }
  }, [availableSubCrafts, selectedCraftId]);

  // Specialized State for the 5 New Textile Crafts
  // 1. Crochet
  const [hasSolidBase, setHasSolidBase] = useState<boolean>(
    initialRecord?.input?.hasSolidBase ?? false
  );
  const [crochetDepthCm, setCrochetDepthCm] = useState<number>(
    initialRecord?.input?.crochetDepthCm ?? 0
  );
  const [crochetStitchDistributions, setCrochetStitchDistributions] = useState<
    Array<{ stitchType: 'sc' | 'slst' | 'hdc' | 'dc' | 'tr' | 'puff'; percentage: number }>
  >(
    initialRecord?.input?.crochetStitchDistributions && initialRecord.input.crochetStitchDistributions.length > 0
      ? initialRecord.input.crochetStitchDistributions
      : [{ stitchType: 'sc', percentage: 100 }]
  );
  const [stitchToast, setStitchToast] = useState<string>('');
  const [crochetBaseType, setCrochetBaseType] = useState<'yarn' | 'wooden' | 'leather'>(
    initialRecord?.input?.crochetBaseType || 'wooden'
  );
  const [crochetBaseHolesCount, setCrochetBaseHolesCount] = useState<number>(
    initialRecord?.input?.crochetBaseHolesCount ?? 45
  );
  const [crochetBaseIncreasesRate, setCrochetBaseIncreasesRate] = useState<number>(
    initialRecord?.input?.crochetBaseIncreasesRate ?? 1.5
  );
  const [crochetWoodenBaseCost, setCrochetWoodenBaseCost] = useState<number>(
    initialRecord?.input?.crochetWoodenBaseCost ?? 35
  );

  // 2. Zigzag
  const [zigzagPieceType, setZigzagPieceType] = useState<'flat' | '3d' | 'clutch'>(
    initialRecord?.input?.zigzagPieceType || (initialRecord?.input?.sideHeightCm && initialRecord.input.sideHeightCm > 0 ? '3d' : '3d')
  );
  const [zigzagBaseShape, setZigzagBaseShape] = useState<'circle' | 'oval' | 'rectangle'>(
    initialRecord?.input?.zigzagBaseShape || (initialRecord?.input?.shape3D === 'circle' ? 'circle' : 'circle')
  );
  const [zigzagRopeType, setZigzagRopeType] = useState<'cotton_padded' | 'polyester'>(
    initialRecord?.input?.zigzagRopeType || 'cotton_padded'
  );
  const [zigzagRopeDiameterMm, setZigzagRopeDiameterMm] = useState<number>(
    initialRecord?.input?.zigzagRopeDiameterMm ?? 8
  );
  const [zigzagHandlesCount, setZigzagHandlesCount] = useState<number>(
    initialRecord?.input?.zigzagHandlesCount ?? 2
  );
  const [zigzagHandleLengthCm, setZigzagHandleLengthCm] = useState<number>(
    initialRecord?.input?.zigzagHandleLengthCm ?? 35
  );
  const [zigzagHasLining, setZigzagHasLining] = useState<boolean>(
    initialRecord?.input?.zigzagHasLining ?? false
  );
  const [zigzagHasZipper, setZigzagHasZipper] = useState<boolean>(
    initialRecord?.input?.zigzagHasZipper ?? false
  );
  const [zigzagHasHandles, setZigzagHasHandles] = useState<boolean>(
    initialRecord?.input?.zigzagHasHandles ?? true
  );
  const [zigzagLiningCost, setZigzagLiningCost] = useState<number>(
    initialRecord?.input?.zigzagLiningCost ?? 45
  );
  const [zigzagZipperCost, setZigzagZipperCost] = useState<number>(
    initialRecord?.input?.zigzagZipperCost ?? 20
  );
  const [zigzagAccessoriesCost, setZigzagAccessoriesCost] = useState<number>(
    initialRecord?.input?.zigzagAccessoriesCost ?? 35
  );

  // 3. Kilim
  const [kilimEpiDensity, setKilimEpiDensity] = useState<number>(
    initialRecord?.input?.kilimEpiDensity ?? 4
  );
  const [kilimLoomWasteCm, setKilimLoomWasteCm] = useState<number>(
    initialRecord?.input?.kilimLoomWasteCm ?? 40
  );
  const [kilimShrinkageFactor, setKilimShrinkageFactor] = useState<number>(
    initialRecord?.input?.kilimShrinkageFactor ?? 0.10
  );
  const [kilimWeftWoolKgPerSqM, setKilimWeftWoolKgPerSqM] = useState<number>(
    initialRecord?.input?.kilimWeftWoolKgPerSqM ?? 1.4
  );

  // 4. Punch Needle
  const [punchFabricType, setPunchFabricType] = useState<'cotton_canvas' | 'duck_fabric' | 'linen'>(
    (initialRecord?.input?.punchFabricType as any) || 'cotton_canvas'
  );
  const [punchFabricCost, setPunchFabricCost] = useState<number>(
    initialRecord?.input?.punchFabricCost ?? (initialRecord?.input?.punchMonksClothCost ?? 130)
  );
  const [punchMonksClothMarginCm, setPunchMonksClothMarginCm] = useState<number>(
    initialRecord?.input?.punchMonksClothMarginCm ?? 10
  );
  const [punchLoopHeightMm, setPunchLoopHeightMm] = useState<number>(
    initialRecord?.input?.punchLoopHeightMm ?? 5
  );
  const [punchLatexGramsPerSqM, setPunchLatexGramsPerSqM] = useState<number>(
    initialRecord?.input?.punchLatexGramsPerSqM ?? 250
  );
  const [punchMonksClothCost, setPunchMonksClothCost] = useState<number>(
    initialRecord?.input?.punchMonksClothCost ?? 130
  );

  // 5. Tufting
  const [tuftingPileType, setTuftingPileType] = useState<'cut' | 'loop'>(
    (initialRecord?.input?.tuftingPileType as any) || 'cut'
  );
  const [tuftingPrimaryClothMarginM, setTuftingPrimaryClothMarginM] = useState<number>(
    initialRecord?.input?.tuftingPrimaryClothMarginM ?? 0.20
  );
  const [tuftingLatexGlueKgPerSqM, setTuftingLatexGlueKgPerSqM] = useState<number>(
    initialRecord?.input?.tuftingLatexGlueKgPerSqM ?? 1.1
  );

  // Current craft definition
  const currentCraftDef = useMemo(() => {
    return (
      availableSubCrafts.find((c) => c.id === selectedCraftId) ||
      SUB_CRAFTS_REGISTRY.find((c) => c.id === selectedCraftId)
    );
  }, [availableSubCrafts, selectedCraftId]);

  // Craft customized product categories (persisted in localStorage per craft)
  const [craftCategoriesMap, setCraftCategoriesMap] = useState<Record<string, string[]>>(() => {
    try {
      const stored = localStorage.getItem('alshams_all_craft_categories');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {
      // ignore
    }
    return {};
  });

  const [isAddingNewCategory, setIsAddingNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [isManagingCategories, setIsManagingCategories] = useState(false);
  const [editingCatOld, setEditingCatOld] = useState<string | null>(null);
  const [editingCatNew, setEditingCatNew] = useState('');

  // Available product types under selected craft
  const availableProductTypes = useMemo(() => {
    if (craftCategoriesMap[selectedCraftId] && craftCategoriesMap[selectedCraftId].length > 0) {
      return craftCategoriesMap[selectedCraftId];
    }
    const baseTypes =
      currentCraftDef?.sampleCategories && currentCraftDef.sampleCategories.length > 0
        ? currentCraftDef.sampleCategories
        : selectedCraftId === 'macrame'
        ? CRAFT_CATEGORIES
        : ['مشغولة عامة'];
    return baseTypes;
  }, [currentCraftDef, selectedCraftId, craftCategoriesMap]);

  const updateCraftCategoriesList = (newList: string[]) => {
    const updated = { ...craftCategoriesMap, [selectedCraftId]: newList };
    setCraftCategoriesMap(updated);
    try {
      localStorage.setItem('alshams_all_craft_categories', JSON.stringify(updated));
    } catch (e) {
      // ignore
    }
  };

  const handleAddCategoryItem = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const current = [...availableProductTypes];
    if (!current.includes(trimmed)) {
      current.push(trimmed);
      updateCraftCategoriesList(current);
      setCategory(trimmed as any);
    }
    setNewCategoryName('');
    setIsAddingNewCategory(false);
  };

  const handleDeleteCategoryItem = (catToDelete: string) => {
    const current = availableProductTypes.filter((c) => c !== catToDelete);
    const updated = current.length > 0 ? current : ['مشغولة جديدة'];
    updateCraftCategoriesList(updated);
    if (category === catToDelete) {
      setCategory(updated[0] as any);
    }
  };

  const handleRenameCategoryItem = (oldName: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) {
      setEditingCatOld(null);
      return;
    }
    const current = availableProductTypes.map((c) => (c === oldName ? trimmed : c));
    updateCraftCategoriesList(current);
    if (category === oldName) {
      setCategory(trimmed as any);
    }
    setEditingCatOld(null);
  };

  const handleResetCraftCategories = () => {
    const baseTypes =
      currentCraftDef?.sampleCategories && currentCraftDef.sampleCategories.length > 0
        ? currentCraftDef.sampleCategories
        : selectedCraftId === 'macrame'
        ? CRAFT_CATEGORIES
        : [];
    const updated = { ...craftCategoriesMap };
    delete updated[selectedCraftId];
    setCraftCategoriesMap(updated);
    try {
      localStorage.setItem('alshams_all_craft_categories', JSON.stringify(updated));
    } catch (e) {
      // ignore
    }
    if (baseTypes.length > 0) {
      setCategory(baseTypes[0] as any);
    }
  };

  // Workflow sequence: Category / Product type
  const [category, setCategory] = useState<CraftCategory>(
    (initialRecord?.category as CraftCategory) || 'جدارية'
  );

  // Keep category in sync with availableProductTypes
  useEffect(() => {
    if (availableProductTypes.length > 0) {
      if (!category || !availableProductTypes.includes(category as any)) {
        if (initialRecord?.category && availableProductTypes.includes(initialRecord.category as any)) {
          setCategory(initialRecord.category as any);
        } else {
          setCategory(availableProductTypes[0] as any);
        }
      }
    }
  }, [availableProductTypes]);

  // Dropdown visibility: "تُخفى القائمة تلقائياً إن كان فيها خيار واحد"
  const showSectionDropdown = availableMainSections.length > 1;
  const showCraftDropdown = availableSubCrafts.length > 1;
  const showProductTypeDropdown = availableProductTypes.length > 1;

  // "لا تظهر حقول الإدخال حتى تكتمل الاختيارات"
  const isSelectionComplete = Boolean(selectedSectionId && selectedCraftId && category);

  const {
    mode: experienceMode,
    setMode: setExperienceMode,
    allowSwitch: allowExperienceSwitch,
  } = useExperienceMode('artisan', profile);

  const [productName, setProductName] = useState(
    initialRecord?.productName || ''
  );

  const [productImageUrl, setProductImageUrl] = useState(
    initialRecord?.imageUrl || ''
  );

  // 3D Shape
  const [shape3D, setShape3D] = useState<Shape3DType>(
    initialRecord?.input?.shape3D || 'flat'
  );

  // Dimensions
  const [widthCm, setWidthCm] = useState<number>(
    initialRecord?.input?.widthCm ?? 60
  );
  const [diameterCm, setDiameterCm] = useState<number>(
    initialRecord?.input?.diameterCm ?? 35
  );
  const [baseDiameterCm, setBaseDiameterCm] = useState<number>(
    initialRecord?.input?.baseDiameterCm ?? 40
  );
  const [sideHeightCm, setSideHeightCm] = useState<number>(
    initialRecord?.input?.sideHeightCm ?? 45
  );
  const [totalLengthCm, setTotalLengthCm] = useState<number>(
    initialRecord?.input?.totalLengthCm ?? 90
  );
  const [fringeLengthCm, setFringeLengthCm] = useState<number>(
    initialRecord?.input?.fringeLengthCm ?? 15
  );

  // Cord parameters
  const [cordTypeId, setCordTypeId] = useState<string>(
    initialRecord?.input?.cordTypeId || 'cotton_braided'
  );
  const [cordThicknessMm, setCordThicknessMm] = useState<number>(
    initialRecord?.input?.cordThicknessMm ?? 4
  );
  const [pricePerKg, setPricePerKg] = useState<number>(
    initialRecord?.input?.pricePerKg ?? 180
  );

  // Conditional material costs
  const [curtainRodCost, setCurtainRodCost] = useState<number>(
    initialRecord?.input?.curtainRodCost ?? 50
  );
  const [cushionCoverCost, setCushionCoverCost] = useState<number>(
    initialRecord?.input?.cushionCoverCost ?? 60
  );
  const [fiberCost, setFiberCost] = useState<number>(
    initialRecord?.input?.fiberCost ?? 35
  );
  const [bagAccessoriesCost, setBagAccessoriesCost] = useState<number>(
    initialRecord?.input?.bagAccessoriesCost ?? 45
  );

  // Dynamic extra materials rows
  const [extraMaterials, setExtraMaterials] = useState<ExtraMaterialRow[]>(
    initialRecord?.input?.extraMaterials || [
      {
        id: 'mat_1',
        name: 'خرز خشبي طبيعي معالج',
        unit: 'حبة',
        unitPrice: 2.5,
        quantity: 12,
        totalCost: 30,
      },
    ]
  );

  // Labor, Assigned Employee & Overhead Costs
  const [laborWage, setLaborWage] = useState<number>(
    initialRecord?.input?.laborWage ?? 180
  );
  const [assignedEmployeeId, setAssignedEmployeeId] = useState<string>(
    initialRecord?.input?.assignedEmployeeId || ''
  );

  // Packaging defaults: 20 EGP small items, 150 EGP large items
  const defaultPackaging = isLargeItemCategory(category) ? 150 : 20;
  const [packagingCost, setPackagingCost] = useState<number>(
    initialRecord?.input?.packagingCost ?? defaultPackaging
  );

  const [transitFees, setTransitFees] = useState<number>(
    initialRecord?.input?.transitFees ?? 0
  );
  const [adminExpensesShare, setAdminExpensesShare] = useState<number>(
    initialRecord?.input?.adminExpensesShare ?? 30
  );

  // Tool Depreciation Recovery (احتساب إهلاك الماكينات والعدد في التكلفة)
  const [workshopAssets, setWorkshopAssets] = useState<FixedAsset[]>([]);
  const [toolDepreciationRatePercent, setToolDepreciationRatePercent] = useState<number>(
    initialRecord?.input?.toolDepreciationRatePercent ?? 3
  );
  const [enableToolDepreciation, setEnableToolDepreciation] = useState<boolean>(
    initialRecord?.input?.toolDepreciationRatePercent !== undefined ? (initialRecord.input.toolDepreciationRatePercent > 0) : true
  );

  // Unified Pricing Mode ('margin' | 'markup' | 'insulated') — preserves legacy 'insulated' when loading old records
  const [pricingMode, setPricingMode] = useState<UnifiedPricingMode>(
    initialRecord?.input?.pricingMode || (initialRecord ? 'insulated' : 'margin')
  );

  // Profit margin / markup % (35% default for margin mode, 80% for legacy insulated)
  const [profitMarginPercent, setProfitMarginPercent] = useState<number>(
    initialRecord?.input?.profitMarginPercent ?? (initialRecord ? 80 : 35)
  );
  const [platformCommissionPercent, setPlatformCommissionPercent] = useState<number>(
    initialRecord?.input?.platformCommissionPercent ?? 0
  );
  const [advertisedDiscountPercent, setAdvertisedDiscountPercent] = useState<number>(
    initialRecord?.input?.advertisedDiscountPercent ?? 0
  );
  const [vatPercent, setVatPercent] = useState<number>(
    initialRecord?.input?.vatPercent ?? (profile.defaultVatPercent || 0)
  );

  // Time Breakdown & Difficulty & Custom Design Fee
  const [setupHours, setSetupHours] = useState<number>(initialRecord?.input?.setupHours ?? 0);
  const [productionHours, setProductionHours] = useState<number>(initialRecord?.input?.productionHours ?? 0);
  const [finishingHours, setFinishingHours] = useState<number>(initialRecord?.input?.finishingHours ?? 0);
  const [hourlyRateOverride, setHourlyRateOverride] = useState<number>(initialRecord?.input?.hourlyRateOverride ?? 60);
  const [difficultyMultiplier, setDifficultyMultiplier] = useState<number>(initialRecord?.input?.difficultyMultiplier ?? 1);
  const [customDesignFee, setCustomDesignFee] = useState<number>(initialRecord?.input?.customDesignFee ?? 0);

  // Energy, Mold Amortization & Batch/Defect Costing
  const [machinePowerKw, setMachinePowerKw] = useState<number>(initialRecord?.input?.machinePowerKw ?? 0);
  const [machineRunHours, setMachineRunHours] = useState<number>(initialRecord?.input?.machineRunHours ?? 0);
  const [kwhPrice, setKwhPrice] = useState<number>(initialRecord?.input?.kwhPrice ?? 2.15);
  const [fuelGasCost, setFuelGasCost] = useState<number>(initialRecord?.input?.fuelGasCost ?? 0);
  const [moldTotalCost, setMoldTotalCost] = useState<number>(initialRecord?.input?.moldTotalCost ?? 0);
  const [moldExpectedUses, setMoldExpectedUses] = useState<number>(initialRecord?.input?.moldExpectedUses ?? 20);
  const [batchQuantity, setBatchQuantity] = useState<number>(initialRecord?.input?.batchQuantity ?? 1);
  const [goodPiecesCount, setGoodPiecesCount] = useState<number>(initialRecord?.input?.goodPiecesCount ?? 1);
  const [batchSetupCost, setBatchSetupCost] = useState<number>(initialRecord?.input?.batchSetupCost ?? 0);

  // Specialized Workshop Parameters & Editable Calibration Constants & Fusion
  const [workshopParams, setWorkshopParams] = useState<Record<string, number | string | boolean>>(() =>
    initialRecord?.input?.workshopParams || getDefaultParamsForWorkshop(initialRecord?.craftId || 'macrame')
  );
  const [calibrationOverrides, setCalibrationOverrides] = useState<Record<string, number>>(
    initialRecord?.input?.calibrationOverrides || {}
  );
  const [fusionPrimaryCraftId, setFusionPrimaryCraftId] = useState<string>('macrame');
  const [fusionSecondaryCraftId, setFusionSecondaryCraftId] = useState<string>(
    initialRecord?.input?.fusionSecondaryCraftId || 'resin'
  );
  const [fusionSecondaryParams, setFusionSecondaryParams] = useState<Record<string, number | string | boolean>>(() =>
    initialRecord?.input?.fusionSecondaryParams || getDefaultParamsForWorkshop(initialRecord?.input?.fusionSecondaryCraftId || 'resin')
  );

  // Sync workshopParams defaults whenever selectedCraftId switches
  const isCoreTextileGeometryCraft = useMemo(() => {
    const id = (selectedCraftId || '').toLowerCase();
    const core = ['macrame', 'crochet', 'zigzag', 'kilim', 'kelim', 'punch_needle', 'tufting_gun', 'tufting'];
    if (core.includes(id)) return true;
    if (id === 'craft_fusion') {
      return core.includes((fusionPrimaryCraftId || '').toLowerCase());
    }
    return false;
  }, [selectedCraftId, fusionPrimaryCraftId]);

  useEffect(() => {
    const activeId = selectedCraftId === 'craft_fusion' ? fusionPrimaryCraftId : selectedCraftId;
    const defaults = getDefaultParamsForWorkshop(activeId);
    if (Object.keys(defaults).length > 0) {
      setWorkshopParams((prev) => {
        // Keep existing keys if same workshop or seed fresh defaults
        const hasMatch = Object.keys(defaults).some((k) => k in prev);
        return hasMatch ? { ...defaults, ...prev } : defaults;
      });
    }
  }, [selectedCraftId, fusionPrimaryCraftId]);

  // Pencil manual override toggles
  const [overrideStrandsActive, setOverrideStrandsActive] = useState<boolean>(
    Boolean(initialRecord?.input?.manualOverrideStrands)
  );
  const [manualStrands, setManualStrands] = useState<string>(
    initialRecord?.input?.manualOverrideStrands ? String(initialRecord.input.manualOverrideStrands) : ''
  );

  const [overrideLengthActive, setOverrideLengthActive] = useState<boolean>(
    Boolean(initialRecord?.input?.manualOverrideStrandLength)
  );
  const [manualLength, setManualLength] = useState<string>(
    initialRecord?.input?.manualOverrideStrandLength ? String(initialRecord.input.manualOverrideStrandLength) : ''
  );

  const [overrideWeightActive, setOverrideWeightActive] = useState<boolean>(
    Boolean(initialRecord?.input?.manualOverrideTotalWeightKg)
  );
  const [manualWeightKg, setManualWeightKg] = useState<string>(
    initialRecord?.input?.manualOverrideTotalWeightKg ? String(initialRecord.input.manualOverrideTotalWeightKg) : ''
  );

  // Personal notes box
  const [personalNotes, setPersonalNotes] = useState<string>(
    initialRecord?.input?.personalNotes || ''
  );

  // Editing existing record ID (for mutation rather than duplication)
  const [existingRecordId, setExistingRecordId] = useState<string | null>(
    initialRecord?.id || null
  );

  const [saveStatus, setSaveStatus] = useState<string>('');
  const [syncStatus, setSyncStatus] = useState<'synced' | 'local_only' | 'saving'>(
    initialRecord ? 'synced' : 'local_only'
  );
  const [draftRestoredNotice, setDraftRestoredNotice] = useState<string>('');

  // Auto-restore last unsaved draft from dexieDB on mount if no initialRecord is loaded
  const hasAttemptedRestoreRef = React.useRef(false);
  useEffect(() => {
    if (initialRecord || hasAttemptedRestoreRef.current) return;
    hasAttemptedRestoreRef.current = true;

    let isMounted = true;
    const restoreDraft = async () => {
      try {
        const tenantId = profile.tenantId || profile.workshopId || profile.id || '';
        if (!tenantId) return;

        const draft = await tenantStorage.getOperationDraft(tenantId, 'calculator', `draft_calc_${tenantId}`);
        if (!isMounted || !draft || !draft.data) return;

        const d = draft.data;
        if (d.category) setCategory(d.category);
        if (d.productName) setProductName(d.productName);
        if (d.selectedSectionId) setSelectedSectionId(d.selectedSectionId);
        if (d.selectedCraftId) setSelectedCraftId(d.selectedCraftId);
        if (d.shape3D) setShape3D(d.shape3D);
        if (typeof d.widthCm === 'number') setWidthCm(d.widthCm);
        if (typeof d.diameterCm === 'number') setDiameterCm(d.diameterCm);
        if (typeof d.baseDiameterCm === 'number') setBaseDiameterCm(d.baseDiameterCm);
        if (typeof d.sideHeightCm === 'number') setSideHeightCm(d.sideHeightCm);
        if (typeof d.totalLengthCm === 'number') setTotalLengthCm(d.totalLengthCm);
        if (typeof d.fringeLengthCm === 'number') setFringeLengthCm(d.fringeLengthCm);
        if (d.cordTypeId) setCordTypeId(d.cordTypeId);
        if (typeof d.cordThicknessMm === 'number') setCordThicknessMm(d.cordThicknessMm);
        if (typeof d.pricePerKg === 'number') setPricePerKg(d.pricePerKg);
        if (typeof d.curtainRodCost === 'number') setCurtainRodCost(d.curtainRodCost);
        if (typeof d.cushionCoverCost === 'number') setCushionCoverCost(d.cushionCoverCost);
        if (typeof d.fiberCost === 'number') setFiberCost(d.fiberCost);
        if (typeof d.bagAccessoriesCost === 'number') setBagAccessoriesCost(d.bagAccessoriesCost);
        if (Array.isArray(d.extraMaterials)) setExtraMaterials(d.extraMaterials);
        if (typeof d.laborWage === 'number') setLaborWage(d.laborWage);
        if (d.assignedEmployeeId) setAssignedEmployeeId(d.assignedEmployeeId);
        if (typeof d.packagingCost === 'number') setPackagingCost(d.packagingCost);
        if (typeof d.transitFees === 'number') setTransitFees(d.transitFees);
        if (typeof d.adminExpensesShare === 'number') setAdminExpensesShare(d.adminExpensesShare);
        if (typeof d.toolDepreciationRatePercent === 'number') setToolDepreciationRatePercent(d.toolDepreciationRatePercent);
        if (typeof d.enableToolDepreciation === 'boolean') setEnableToolDepreciation(d.enableToolDepreciation);
        if (typeof d.profitMarginPercent === 'number') setProfitMarginPercent(d.profitMarginPercent);
        if (d.personalNotes) setPersonalNotes(d.personalNotes);
        if (d.productImageUrl) setProductImageUrl(d.productImageUrl);
        if (d.existingRecordId) setExistingRecordId(d.existingRecordId);

        setSyncStatus(draft.syncedToCloud ? 'synced' : 'local_only');
        setDraftRestoredNotice('تم استرجاع مسودة العمل الأخيرة بأمان لحماية بيانات ورشتك.');
        setTimeout(() => {
          if (isMounted) setDraftRestoredNotice('');
        }, 5000);
      } catch (err) {
        console.warn('Could not restore calculator draft:', err);
      }
    };

    restoreDraft();

    return () => {
      isMounted = false;
    };
  }, [profile.tenantId, profile.workshopId, profile.id, initialRecord]);

  // تحديث كافة الحقول فوراً عند تصدير قطعة هندسية من صقر الشمساوية أو استرجاع منتج
  useEffect(() => {
    if (!initialRecord) return;
    const isFalconExport = String(initialRecord.id || '').startsWith('calc_export_');
    const rawCraft = initialRecord.craftId || initialRecord.input?.craftId;
    const recCraft = rawCraft === 'kilim' ? 'kelim' : rawCraft;
    if (recCraft) {
      setSelectedSectionId(initialRecord.mainSectionId || getMainSectionForCraft(recCraft));
      setSelectedCraftId(recCraft);
    } else if (initialRecord.mainSectionId) {
      setSelectedSectionId(initialRecord.mainSectionId);
    }
    if (initialRecord.productName) {
      setProductName(initialRecord.productName);
    }
    if (initialRecord.category) {
      setCategory(initialRecord.category as CraftCategory);
    }
    if (initialRecord.input) {
      const inp = initialRecord.input;
      if (inp.category) setCategory(inp.category);
      if (inp.productName) setProductName(inp.productName);
      if (inp.shape3D) setShape3D(inp.shape3D);
      if (typeof inp.widthCm === 'number') setWidthCm(inp.widthCm);
      if (typeof inp.diameterCm === 'number') setDiameterCm(inp.diameterCm);
      if (typeof inp.baseDiameterCm === 'number') setBaseDiameterCm(inp.baseDiameterCm);
      if (typeof inp.sideHeightCm === 'number') setSideHeightCm(inp.sideHeightCm);
      if (typeof inp.totalLengthCm === 'number') setTotalLengthCm(inp.totalLengthCm);
      if (typeof inp.fringeLengthCm === 'number') setFringeLengthCm(inp.fringeLengthCm);
      if (inp.cordTypeId) setCordTypeId(inp.cordTypeId);
      if (typeof inp.cordThicknessMm === 'number') setCordThicknessMm(inp.cordThicknessMm);
      if (typeof inp.pricePerKg === 'number') setPricePerKg(inp.pricePerKg);
      if (Array.isArray(inp.extraMaterials) && inp.extraMaterials.length > 0) setExtraMaterials(inp.extraMaterials);
      if (typeof inp.laborWage === 'number') setLaborWage(inp.laborWage);
      if (typeof inp.productionHours === 'number') setProductionHours(inp.productionHours);
      if (typeof inp.hourlyRateOverride === 'number') setHourlyRateOverride(inp.hourlyRateOverride);
      if (typeof inp.packagingCost === 'number') setPackagingCost(inp.packagingCost);
      if (typeof inp.transitFees === 'number') setTransitFees(inp.transitFees);
      if (typeof inp.adminExpensesShare === 'number') setAdminExpensesShare(inp.adminExpensesShare);
      if (inp.pricingMode) setPricingMode(inp.pricingMode);
      else setPricingMode('insulated');
      if (typeof inp.profitMarginPercent === 'number') setProfitMarginPercent(inp.profitMarginPercent);
      if (inp.workshopParams) setWorkshopParams(inp.workshopParams);
      if (inp.calibrationOverrides) setCalibrationOverrides(inp.calibrationOverrides);
      if (inp.fusionSecondaryCraftId) setFusionSecondaryCraftId(inp.fusionSecondaryCraftId);
      if (inp.fusionSecondaryParams) setFusionSecondaryParams(inp.fusionSecondaryParams);
      if ((inp as any).notes || inp.personalNotes) setPersonalNotes((inp as any).notes || inp.personalNotes || '');
    }
    if (initialRecord.imageUrl) {
      setProductImageUrl(initialRecord.imageUrl);
    }
    if (initialRecord.storeDescription && !(initialRecord.input as any)?.notes) {
      setPersonalNotes(initialRecord.storeDescription);
    }
    // For fresh Falcon exports, keep existingRecordId null so saving creates a clean new record
    if (isFalconExport) {
      setExistingRecordId(null);
      setDraftRestoredNotice('🦅 تم تصدير وتعبئة كافة بيانات القطعة والصورة والمقاسات وأهم نقاط المحادثة من صقر الشمساوية بنجاح!');
      setTimeout(() => setDraftRestoredNotice(''), 6500);
    } else if (initialRecord.id) {
      setExistingRecordId(initialRecord.id);
      if (!isProductCosted(initialRecord)) {
        setDraftRestoredNotice(
          '🟡 تم استيراد المنتج من الكتالوج/المتجر بكامل بياناته وصوره — أكمل حساب التكلفة واضغط «حفظ» ليُسجل بالأرشيف ويتحول تلقائياً للون الأخضر 🟢!'
        );
      }
    }
  }, [initialRecord]);

  // Debounced auto-save draft to dexieDB whenever fields change
  const draftSaveTimeoutRef = React.useRef<any>(null);
  const isInitialMountRef = React.useRef(true);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }

    setSyncStatus('saving');

    if (draftSaveTimeoutRef.current) {
      clearTimeout(draftSaveTimeoutRef.current);
    }

    draftSaveTimeoutRef.current = setTimeout(async () => {
      try {
        const tenantId = profile.tenantId || profile.workshopId || profile.id || '';
        if (!tenantId) return;

        const draftId = `draft_calc_${tenantId}`;
        await tenantStorage.saveOperationDraft({
          id: draftId,
          tenantId,
          type: 'calculator',
          title: productName.trim() || `مسودة ${category}`,
          data: {
            category,
            productName,
            selectedSectionId,
            selectedCraftId,
            shape3D,
            widthCm,
            diameterCm,
            baseDiameterCm,
            sideHeightCm,
            totalLengthCm,
            fringeLengthCm,
            cordTypeId,
            cordThicknessMm,
            pricePerKg,
            curtainRodCost,
            cushionCoverCost,
            fiberCost,
            bagAccessoriesCost,
            extraMaterials,
            laborWage,
            assignedEmployeeId,
            packagingCost,
            transitFees,
            adminExpensesShare,
            profitMarginPercent,
            manualOverrideStrands: overrideStrandsActive ? Number(manualStrands) : undefined,
            manualOverrideStrandLength: overrideLengthActive ? Number(manualLength) : undefined,
            personalNotes,
            productImageUrl,
            existingRecordId,
          },
          syncedToCloud: false,
          updatedAt: Date.now(),
        });
        setSyncStatus('local_only');
      } catch (err) {
        console.warn('Auto-save draft error:', err);
      }
    }, 800);

    return () => {
      if (draftSaveTimeoutRef.current) {
        clearTimeout(draftSaveTimeoutRef.current);
      }
    };
  }, [
    category,
    productName,
    selectedSectionId,
    selectedCraftId,
    shape3D,
    widthCm,
    diameterCm,
    baseDiameterCm,
    sideHeightCm,
    totalLengthCm,
    fringeLengthCm,
    cordTypeId,
    cordThicknessMm,
    pricePerKg,
    curtainRodCost,
    cushionCoverCost,
    fiberCost,
    bagAccessoriesCost,
    extraMaterials,
    laborWage,
    assignedEmployeeId,
    packagingCost,
    transitFees,
    adminExpensesShare,
    profitMarginPercent,
    overrideStrandsActive,
    manualStrands,
    overrideLengthActive,
    manualLength,
    personalNotes,
    productImageUrl,
    existingRecordId,
  ]);

  // State for searching in materials within calculator
  const [primarySearchQuery, setPrimarySearchQuery] = useState('');
  const [isPrimaryDropdownOpen, setIsPrimaryDropdownOpen] = useState(false);
  const primaryDropdownRef = useRef<HTMLDivElement>(null);

  // State for searching in extra materials within calculator
  const [openExtraDropdownRowId, setOpenExtraDropdownRowId] = useState<string | null>(null);
  const [extraDropdownSearch, setExtraDropdownSearch] = useState<string>('');

  // Close dropdowns on outside click
  useEffect(() => {
    const handleGlobalClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (primaryDropdownRef.current && !primaryDropdownRef.current.contains(target)) {
        setIsPrimaryDropdownOpen(false);
      }
      if (target && !target.closest?.('[data-extra-dropdown]')) {
        setOpenExtraDropdownRowId(null);
      }
    };
    document.addEventListener('mousedown', handleGlobalClick);
    return () => document.removeEventListener('mousedown', handleGlobalClick);
  }, []);

  // Load database raw materials & employees for dynamic feeding
  const loadDatabaseMaterialsAndStaff = async () => {
    try {
      const tenantId = profile.tenantId || profile.workshopId || profile.id || '';
      if (!tenantId) return;

      const [supMatsRes, untsRes, allLocalMats, emps, assets] = await Promise.all([
        getMaterialsFromSupabase(tenantId),
        getUnitsFromSupabase(tenantId),
        tenantStorage.getRawMaterials(tenantId).catch(() => []),
        tenantStorage.getEmployees(tenantId).catch(() => []),
        tenantStorage.ensureDefaultFixedAssets(tenantId).catch(() => []),
      ]);
      const supMats = supMatsRes.data || [];
      setWorkshopAssets(assets || []);

      const unitsMap = new Map<string, any>();
      (untsRes.data || []).forEach((u) => unitsMap.set(u.id, u));

      // Map Supabase materials into RawMaterialItem shape
      const mappedSupabaseMats: RawMaterialItem[] = supMats.map((sm) => {
        const u = unitsMap.get(sm.unit_id);
        const unitName = u?.name || 'كيلو';
        const costPerUnit = Number(sm.purchase_price) || 0;
        const factor = u?.factor && u.factor > 0 ? u.factor : 1000;
        const costPerGram = unitName === 'كيلو' ? costPerUnit / 1000 : costPerUnit / factor;

        return {
          id: sm.id,
          workshopId: tenantId,
          tenantId: tenantId,
          materialName: sm.name,
          category: sm.kind === 'extra' ? 'خامات إضافية' : 'خامات أساسية',
          materialCategory: sm.kind === 'extra' ? 'خامة إضافية' : 'خامة أساسية',
          unit: unitName,
          subUnit: u?.small_unit,
          conversionFactor: factor,
          marketName: sm.market_name || undefined,
          marketUnitRatio: sm.market_unit_factor,
          currentStock: 0,
          costPerUnit,
          costPerGram,
          minAlertThreshold: 5,
          isActive: true,
        };
      });

      // Merge avoiding duplicate names
      const seenNames = new Set<string>();
      const combined: RawMaterialItem[] = [];

      for (const m of mappedSupabaseMats) {
        const norm = m.materialName.trim().toLowerCase();
        if (!seenNames.has(norm)) {
          seenNames.add(norm);
          combined.push(m);
        }
      }

      for (const m of allLocalMats) {
        const norm = m.materialName.trim().toLowerCase();
        if (!seenNames.has(norm)) {
          seenNames.add(norm);
          combined.push(m);
        }
      }

      setDbMaterials(combined);
      setDbEmployees(emps);

      // Check materials stock for smart inventory restock alert
      try {
        const rawStocks = typeof window !== 'undefined' ? localStorage.getItem('alshams_mat_stock_' + tenantId) : null;
        const stockMap: Record<
          string,
          { currentStock: number; minAlertThreshold: number; warehouseTracked?: boolean }
        > = rawStocks ? JSON.parse(rawStocks) : {};

        const lowList: Array<{
          id: string;
          name: string;
          currentStock: number;
          minAlertThreshold: number;
          unit: string;
          costPerUnit: number;
          supplierId?: string;
        }> = [];

        for (const sm of supMats) {
          const entry = stockMap[sm.id];
          if (!entry) continue;
          const isTracked = entry.warehouseTracked === true || (entry.currentStock ?? 0) > 0;
          const cur = entry.currentStock ?? 0;
          const th = entry.minAlertThreshold ?? 0;
          if (isTracked && th > 0 && cur <= th) {
            const u = unitsMap.get(sm.unit_id);
            lowList.push({
              id: sm.id,
              name: sm.name,
              currentStock: cur,
              minAlertThreshold: th,
              unit: u?.name || 'وحدة',
              costPerUnit: Number(sm.purchase_price) || 0,
              supplierId: sm.supplier_id || undefined,
            });
          }
        }
        setLowStockMaterialsList(lowList);
      } catch (err) {
        console.warn('Could not check stock for calculator alert:', err);
      }

      const basicMats = combined.filter(isBasicMaterial);

      // If no initial record, sync cordTypeId and pricePerKg from basic materials
      if (!initialRecord) {
        const matchingYarn = basicMats.find((m) => m.id === cordTypeId || m.materialName === cordTypeId);
        if (matchingYarn) {
          const price =
            matchingYarn.unit === 'جرام'
              ? (matchingYarn.costPerUnit || 0.18) * 1000
              : (matchingYarn.costPerUnit || (matchingYarn.costPerGram ? matchingYarn.costPerGram * 1000 : 180));
          setPricePerKg(Math.round(price));
        } else if (basicMats.length > 0) {
          const firstMat = basicMats[0];
          setCordTypeId(firstMat.id);
          const price =
            firstMat.unit === 'جرام'
              ? (firstMat.costPerUnit || 0.18) * 1000
              : (firstMat.costPerUnit || (firstMat.costPerGram ? firstMat.costPerGram * 1000 : 180));
          setPricePerKg(Math.round(price));
          const cordOpt = adaptMaterialToCordOption(firstMat);
          if (cordOpt.defaultThicknessMm) {
            setCordThicknessMm(cordOpt.defaultThicknessMm);
          }
        }
      }
    } catch (err) {
      console.error('Error loading materials:', err);
    }
  };

  useEffect(() => {
    loadDatabaseMaterialsAndStaff();

    const handleAssetsChanged = async () => {
      const tenantId = profile.tenantId || profile.workshopId || profile.id || '';
      if (!tenantId) return;
      try {
        const assets = await tenantStorage.ensureDefaultFixedAssets(tenantId);
        setWorkshopAssets(assets || []);
      } catch (err) {
        console.error('Failed to reload fixed assets in calculator:', err);
      }
    };
    window.addEventListener('alshams_fixed_assets_changed', handleAssetsChanged);
    return () => window.removeEventListener('alshams_fixed_assets_changed', handleAssetsChanged);
  }, [profile.tenantId, profile.workshopId, profile.id]);

  // Basic materials for cord dropdown & Extra materials for dynamic rows
  const basicMaterials = useMemo(() => {
    return dbMaterials.filter(isBasicMaterial);
  }, [dbMaterials]);

  const filteredPrimaryMaterials = useMemo(() => {
    if (!primarySearchQuery.trim()) return basicMaterials;
    const q = primarySearchQuery.toLowerCase();
    return basicMaterials.filter(
      (m) =>
        m.materialName.toLowerCase().includes(q) ||
        (m.unit && m.unit.toLowerCase().includes(q)) ||
        (m.category && m.category.toLowerCase().includes(q))
    );
  }, [basicMaterials, primarySearchQuery]);

  const extraMaterialsList = useMemo(() => {
    return dbMaterials.filter(isExtraMaterial);
  }, [dbMaterials]);

  const filteredExtraMaterials = useMemo(() => {
    if (!extraDropdownSearch.trim()) return extraMaterialsList;
    const q = extraDropdownSearch.toLowerCase();
    return extraMaterialsList.filter(
      (m) =>
        m.materialName.toLowerCase().includes(q) ||
        (m.unit && m.unit.toLowerCase().includes(q)) ||
        (m.category && m.category.toLowerCase().includes(q))
    );
  }, [extraMaterialsList, extraDropdownSearch]);

  // Transfer notes from Falcon AI if requested
  useEffect(() => {
    if (externalNotesToTransfer) {
      setPersonalNotes((prev) =>
        prev
          ? `${prev}\n---\n[ملاحظات صقر الشمساوية AI]:\n${externalNotesToTransfer}`
          : `[ملاحظات صقر الشمساوية AI]:\n${externalNotesToTransfer}`
      );
      if (onNotesTransferredHandled) {
        onNotesTransferredHandled();
      }
    }
  }, [externalNotesToTransfer, onNotesTransferredHandled]);

  // Sync category changes with packaging default & shapes
  useEffect(() => {
    if (isLargeItemCategory(category)) {
      setPackagingCost((prev) => (prev === 20 ? 150 : prev));
    } else {
      setPackagingCost((prev) => (prev === 150 ? 20 : prev));
    }

    if (is3DCategory(category)) {
      if (shape3D === 'flat') {
        setShape3D('cylinder');
      }
    } else {
      setShape3D('flat');
    }
  }, [category]);

  const selectedPrimaryMaterial = useMemo(
    () => basicMaterials.find((m) => m.id === cordTypeId || m.materialName === cordTypeId) || null,
    [basicMaterials, cordTypeId]
  );

  const availableCordThicknesses = useMemo(() => {
    const label = selectedPrimaryMaterial?.materialName || cordTypeId || '';
    const opts = getThreadThicknessOptions(label);
    return opts.length > 0 ? opts : [2, 3, 4, 5, 6];
  }, [selectedPrimaryMaterial, cordTypeId]);

  useEffect(() => {
    if (!availableCordThicknesses.includes(cordThicknessMm)) {
      const preferred = availableCordThicknesses.includes(4)
        ? 4
        : availableCordThicknesses[0];
      if (typeof preferred === 'number') {
        setCordThicknessMm(preferred);
      }
    }
  }, [availableCordThicknesses, cordThicknessMm]);

  // Handle Cord type selection and default price sync from chosen material
  const handleCordTypeChange = (id: string) => {
    setCordTypeId(id);
    const selectedMat = basicMaterials.find((m) => m.id === id);
    if (selectedMat) {
      const price =
        selectedMat.unit === 'جرام'
          ? (selectedMat.costPerUnit || 0.18) * 1000
          : (selectedMat.costPerUnit || (selectedMat.costPerGram ? selectedMat.costPerGram * 1000 : 180));
      setPricePerKg(Math.round(price));
      const allowed = getThreadThicknessOptions(selectedMat.materialName);
      const cordOpt = adaptMaterialToCordOption(selectedMat);
      if (allowed.includes(cordThicknessMm)) {
        // Keep current thickness if valid for this thread
      } else if (cordOpt.defaultThicknessMm && allowed.includes(cordOpt.defaultThicknessMm)) {
        setCordThicknessMm(cordOpt.defaultThicknessMm);
      } else if (allowed.length > 0) {
        setCordThicknessMm(allowed.includes(4) ? 4 : allowed[0]);
      }
    } else {
      const selected = CORD_TYPES.find((c) => c.id === id);
      if (selected) {
        setPricePerKg(selected.defaultPricePerKg);
        const allowed = getThreadThicknessOptions(selected.name);
        setCordThicknessMm(
          allowed.includes(selected.defaultThicknessMm) ? selected.defaultThicknessMm : allowed[0] || 4
        );
      }
    }
  };

  // Extra materials handlers (pulls from database or adds custom item)
  const handleAddMaterialRow = (fromDbMaterialId?: string) => {
    let name = '';
    let unit = 'قطعة';
    let unitPrice = 0;
    let materialDbId: string | undefined = undefined;

    if (fromDbMaterialId) {
      const dbMat = extraMaterialsList.find((m) => m.id === fromDbMaterialId);
      if (dbMat) {
        materialDbId = dbMat.id;
        name = dbMat.materialName;
        unit = dbMat.unit;
        unitPrice = dbMat.costPerUnit;
      }
    }

    const newRow: ExtraMaterialRow = {
      id: 'row_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8),
      materialDbId,
      name,
      unit,
      unitPrice,
      quantity: 1,
      totalCost: unitPrice,
    };
    setExtraMaterials([...extraMaterials, newRow]);
  };

  const handleUpdateMaterialRowMulti = (
    id: string,
    updates: Partial<ExtraMaterialRow>
  ) => {
    setExtraMaterials(
      extraMaterials.map((row) => {
        if (row.id !== id) return row;
        const updated = { ...row, ...updates };
        updated.totalCost = Math.round(
          (Number(updated.unitPrice) || 0) * (Number(updated.quantity) || 0)
        );
        return updated;
      })
    );
  };

  const handleUpdateMaterialRow = (
    id: string,
    field: keyof ExtraMaterialRow,
    val: any
  ) => {
    setExtraMaterials(
      extraMaterials.map((row) => {
        if (row.id !== id) return row;
        const updated = { ...row, [field]: val };
        if (field === 'unitPrice' || field === 'quantity') {
          updated.totalCost = Math.round(
            (Number(updated.unitPrice) || 0) * (Number(updated.quantity) || 0)
          );
        }
        return updated;
      })
    );
  };

  const handleRemoveMaterialRow = (id: string) => {
    setExtraMaterials(extraMaterials.filter((r) => r.id !== id));
  };

  // Build current calculation input object
  const calculationInput: CalculationInput = useMemo(() => {
    return {
      category,
      productName,
      shape3D,
      widthCm: Number(widthCm) || 0,
      diameterCm: Number(diameterCm) || 0,
      baseDiameterCm: Number(baseDiameterCm) || 0,
      sideHeightCm: Number(sideHeightCm) || 0,
      totalLengthCm: Number(totalLengthCm) || 0,
      fringeLengthCm: Number(fringeLengthCm) || 0,
      cordTypeId,
      cordThicknessMm: Number(cordThicknessMm) || 4,
      pricePerKg: Number(pricePerKg) || 180,
      curtainRodCost: Number(curtainRodCost) || 0,
      cushionCoverCost: Number(cushionCoverCost) || 0,
      fiberCost: Number(fiberCost) || 0,
      bagAccessoriesCost: Number(bagAccessoriesCost) || 0,
      extraMaterials,
      laborWage: Number(laborWage) || 0,
      assignedEmployeeId: assignedEmployeeId || undefined,
      packagingCost: Number(packagingCost) || 0,
      transitFees: Number(transitFees) || 0,
      adminExpensesShare: Number(adminExpensesShare) || 0,
      toolDepreciationRatePercent: enableToolDepreciation ? Number(toolDepreciationRatePercent) || 0 : 0,
      profitMarginPercent: Number(profitMarginPercent) || 0,
      manualOverrideStrands:
        overrideStrandsActive && manualStrands ? Number(manualStrands) : undefined,
      manualOverrideStrandLength:
        overrideLengthActive && manualLength ? Number(manualLength) : undefined,
      manualOverrideTotalWeightKg:
        overrideWeightActive && manualWeightKg ? Number(manualWeightKg) : undefined,
      personalNotes,
      productImageUrl,
      // Specialized Textile Inputs
      craftId: selectedCraftId,
      craftType: selectedCraftId,
      hasSolidBase,
      crochetDepthCm,
      crochetStitchDistributions,
      crochetBaseType: hasSolidBase ? crochetBaseType : 'yarn',
      crochetBaseHolesCount,
      crochetBaseIncreasesRate,
      crochetWoodenBaseCost,
      zigzagPieceType,
      zigzagBaseShape,
      zigzagBaseType: zigzagBaseShape,
      zigzagRopeType,
      zigzagRopeDiameterMm,
      zigzagHandlesCount,
      zigzagHandleLengthCm,
      zigzagHasLining,
      zigzagHasZipper,
      zigzagHasHandles,
      zigzagLiningCost,
      zigzagZipperCost,
      zigzagAccessoriesCost,
      kilimEpiDensity,
      kilimLoomWasteCm,
      kilimShrinkageFactor,
      kilimWeftWoolKgPerSqM,
      punchFabricType,
      punchFabricCost,
      punchMonksClothMarginCm,
      punchLoopHeightMm,
      punchLatexGramsPerSqM,
      punchMonksClothCost: punchFabricCost,
      tuftingPileType,
      tuftingPrimaryClothMarginM,
      tuftingLatexGlueKgPerSqM,
      // Unified Corrected Equations & Financials
      mainSectionId: selectedSectionId,
      pricingMode,
      platformCommissionPercent: Number(platformCommissionPercent) || 0,
      advertisedDiscountPercent: Number(advertisedDiscountPercent) || 0,
      vatPercent: Number(vatPercent) || 0,
      setupHours: Number(setupHours) || 0,
      productionHours: Number(productionHours) || 0,
      finishingHours: Number(finishingHours) || 0,
      hourlyRateOverride: Number(hourlyRateOverride) || 60,
      difficultyMultiplier: Number(difficultyMultiplier) || 1,
      customDesignFee: Number(customDesignFee) || 0,
      machinePowerKw: Number(machinePowerKw) || 0,
      machineRunHours: Number(machineRunHours) || 0,
      kwhPrice: Number(kwhPrice) || 2.15,
      fuelGasCost: Number(fuelGasCost) || 0,
      moldTotalCost: Number(moldTotalCost) || 0,
      moldExpectedUses: Number(moldExpectedUses) || 1,
      batchQuantity: Number(batchQuantity) || 1,
      goodPiecesCount: Number(goodPiecesCount) || 1,
      batchSetupCost: Number(batchSetupCost) || 0,
      workshopParams,
      calibrationOverrides,
      fusionSecondaryCraftId,
      fusionSecondaryParams,
    };
  }, [
    category,
    productName,
    shape3D,
    widthCm,
    diameterCm,
    baseDiameterCm,
    sideHeightCm,
    totalLengthCm,
    fringeLengthCm,
    cordTypeId,
    cordThicknessMm,
    pricePerKg,
    curtainRodCost,
    cushionCoverCost,
    fiberCost,
    bagAccessoriesCost,
    extraMaterials,
    laborWage,
    assignedEmployeeId,
    packagingCost,
    transitFees,
    adminExpensesShare,
    enableToolDepreciation,
    toolDepreciationRatePercent,
    profitMarginPercent,
    overrideStrandsActive,
    manualStrands,
    overrideLengthActive,
    manualLength,
    overrideWeightActive,
    manualWeightKg,
    personalNotes,
    productImageUrl,
    selectedCraftId,
    selectedSectionId,
    hasSolidBase,
    crochetDepthCm,
    crochetStitchDistributions,
    crochetBaseType,
    crochetBaseHolesCount,
    crochetBaseIncreasesRate,
    crochetWoodenBaseCost,
    zigzagPieceType,
    zigzagBaseShape,
    zigzagRopeType,
    zigzagRopeDiameterMm,
    zigzagHandlesCount,
    zigzagHandleLengthCm,
    zigzagHasLining,
    zigzagHasZipper,
    zigzagHasHandles,
    zigzagLiningCost,
    zigzagZipperCost,
    zigzagAccessoriesCost,
    kilimEpiDensity,
    kilimLoomWasteCm,
    kilimShrinkageFactor,
    kilimWeftWoolKgPerSqM,
    punchFabricType,
    punchFabricCost,
    punchMonksClothMarginCm,
    punchLoopHeightMm,
    punchLatexGramsPerSqM,
    punchMonksClothCost,
    tuftingPileType,
    tuftingPrimaryClothMarginM,
    tuftingLatexGlueKgPerSqM,
    pricingMode,
    platformCommissionPercent,
    advertisedDiscountPercent,
    vatPercent,
    setupHours,
    productionHours,
    finishingHours,
    hourlyRateOverride,
    difficultyMultiplier,
    customDesignFee,
    machinePowerKw,
    machineRunHours,
    kwhPrice,
    fuelGasCost,
    moldTotalCost,
    moldExpectedUses,
    batchQuantity,
    goodPiecesCount,
    batchSetupCost,
    workshopParams,
    calibrationOverrides,
    fusionSecondaryCraftId,
    fusionSecondaryParams,
  ]);

  // Execute Specialized Math Engine (including Universal Multi-Craft Fusion)
  const output: CalculationOutput = useMemo(() => {
    if (selectedCraftId === 'craft_fusion') {
      const first = executeCraftCalculation(fusionPrimaryCraftId, {
        ...calculationInput,
        craftId: fusionPrimaryCraftId,
      });
      const second = executeCraftCalculation(fusionSecondaryCraftId, {
        ...calculationInput,
        craftId: fusionSecondaryCraftId,
        workshopParams: fusionSecondaryParams,
        extraMaterials: [],
        curtainRodCost: 0,
        cushionCoverCost: 0,
        fiberCost: 0,
        bagAccessoriesCost: 0,
        packagingCost: 0,
        transitFees: 0,
        adminExpensesShare: 0,
        setupHours: 0,
        productionHours: 0,
        finishingHours: 0,
        laborWage: 0,
        customDesignFee: 0,
        machinePowerKw: 0,
        fuelGasCost: 0,
        moldTotalCost: 0,
      });
      return calculateFusionCraftCost(first, second, {
        packagingCost,
        transitFees,
        adminExpensesShare,
        pricingMode,
        profitMarginPercent,
        platformCommissionPercent,
        advertisedDiscountPercent,
        vatPercent,
        batchQuantity,
        goodPiecesCount,
        batchSetupCost,
        customDesignFee,
      });
    }
    return executeCraftCalculation(selectedCraftId, calculationInput);
  }, [
    selectedCraftId,
    fusionPrimaryCraftId,
    fusionSecondaryCraftId,
    fusionSecondaryParams,
    calculationInput,
    packagingCost,
    transitFees,
    adminExpensesShare,
    pricingMode,
    profitMarginPercent,
    platformCommissionPercent,
    advertisedDiscountPercent,
    vatPercent,
    batchQuantity,
    goodPiecesCount,
    batchSetupCost,
    customDesignFee,
  ]);

  // 1. Cost Price (تكلفة الوحدة أو القطعة السليمة عند تعدد الدفعة)
  const costPrice = useMemo(() => {
    if (output.unifiedBreakdown) {
      return batchQuantity > 1
        ? output.unifiedBreakdown.goodPieceCost
        : output.unifiedBreakdown.totalUnitCost;
    }
    return Math.round(
      (output.totalDirectMaterialsCost || 0) +
      (output.laborWage || 0) +
      (output.packagingCost || 0) +
      (output.transitFees || 0) +
      (output.adminExpensesShare || 0) +
      (output.toolDepreciationCost || 0)
    );
  }, [output, batchQuantity]);

  // 2. Retail Price (السعر القطاعي)
  const retailPrice = output.finalSellingPrice || 0;

  // 3. Wholesale Price (سعر الجملة = السعر القطاعي بعد خصم نسبة من هامش الربح فقط - افتراضي 25%)
  const wholesaleMarginDiscountPercent = profile.defaultWholesaleDiscountPercent ?? 25;
  const wholesalePrice = useMemo(() => {
    const profitMarginDiscount = Math.round(
      (output.insulatedProfitAmount || 0) * (wholesaleMarginDiscountPercent / 100)
    );
    return Math.max(costPrice, retailPrice - profitMarginDiscount);
  }, [output.insulatedProfitAmount, wholesaleMarginDiscountPercent, costPrice, retailPrice]);

  // Dynamic Real-time Profit & Market Benchmark Metrics (مؤشر صافي الربح الحي ومطابقة السوق)
  const netProfitAmount = Math.max(0, retailPrice - costPrice);
  const netProfitRatioPercent = retailPrice > 0 ? (netProfitAmount / retailPrice) * 100 : 0;
  const markupPercent = costPrice > 0 ? (netProfitAmount / costPrice) * 100 : 0;
  const totalArtistIncome = (output.laborWage || 0) + netProfitAmount;

  // Market Benchmark Tier: 🟡 Amber (<20%), 🟢 Green (20% - 42%), 🔵 Blue (>42%)
  const marketBenchmarkTier = useMemo<'amber' | 'green' | 'blue'>(() => {
    if (netProfitRatioPercent < 20) return 'amber';
    if (netProfitRatioPercent <= 42) return 'green';
    return 'blue';
  }, [netProfitRatioPercent]);

  // Needle position along 0% - 60% range (clamped between 4% and 96%)
  const gaugeNeedlePositionPercent = useMemo(() => {
    const clamped = Math.min(Math.max(netProfitRatioPercent, 0), 60);
    return Math.max(4, Math.min(96, (clamped / 60) * 100));
  }, [netProfitRatioPercent]);

  // Handle Pencil Override toggles
  const handleTogglePencil = (field: 'strands' | 'length' | 'weight') => {
    if (field === 'strands') {
      const nextState = !overrideStrandsActive;
      setOverrideStrandsActive(nextState);
      if (nextState) {
        setManualStrands(String(output.baseStrandsCount));
      } else {
        setManualStrands('');
      }
    } else if (field === 'length') {
      const nextState = !overrideLengthActive;
      setOverrideLengthActive(nextState);
      if (nextState) {
        setManualLength(String(output.singleStrandLengthCm));
      } else {
        setManualLength('');
      }
    } else if (field === 'weight') {
      const nextState = !overrideWeightActive;
      setOverrideWeightActive(nextState);
      if (nextState) {
        setManualWeightKg(String(output.totalWeightKg));
      } else {
        setManualWeightKg('');
      }
    }
  };

  // Image Upload handler with automatic compression to keep database lightweight
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 800,
        maxHeight: 800,
        targetMaxKb: 95,
        initialQuality: 0.78,
      });
      setProductImageUrl(compressed);
    } catch {
      try {
        const retryCompressed = await compressImageFile(file, {
          maxWidth: 600,
          maxHeight: 600,
          targetMaxKb: 75,
          initialQuality: 0.65,
        });
        setProductImageUrl(retryCompressed);
      } catch {
        setValidationWarning('تعذر ضغط الصورة المختارة — يرجى اختيار صورة صالحة بصيغة JPG أو PNG أو WebP.');
      }
    }
    e.target.value = '';
  };

  // Save or Mutate Product in Archive (Button relocated to absolute bottom)
  // قفل ضد الضغط المتكرر على "حفظ" (أهم سبب لتكرار المنتجات لما النت يكون ضعيف)
  const savingProductRef = useRef(false);
  const pendingNewIdRef = useRef<string | null>(null);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [isExportingQuotation, setIsExportingQuotation] = useState(false);
  const [validationWarning, setValidationWarning] = useState<string>('');

  const handleExportQuotation = async () => {
    if (costPrice <= 0 || retailPrice <= 0) {
      setValidationWarning('⚠️ تنبيه أمان: لا يمكن تصدير عرض سعر لمنتج تكلفته أو سعره صفر! يرجى إدخال أبعاد المشغولة وتحديد الخامات أولاً.');
      playErrorSound();
      return;
    }
    setValidationWarning('');
    setIsExportingQuotation(true);
    try {
      const selectedSection = MAIN_SECTIONS.find((s) => s.id === selectedSectionId);
      const selectedCraft = SUB_CRAFTS_REGISTRY.find((c) => c.id === selectedCraftId);
      const record: SavedProductRecord = {
        id: existingRecordId || `prod_${Date.now()}`,
        tenantId: profile.tenantId || '',
        workshopId: profile.tenantId || '',
        productName: productName.trim() || `منتج ${category}`,
        productSerialNumber: initialRecord?.productSerialNumber,
        productCode: initialRecord?.productCode,
        mainSectionId: selectedSectionId,
        mainSectionName: selectedSection?.nameAr || selectedSectionId,
        craftId: selectedCraftId,
        craftName: selectedCraft?.nameAr || selectedCraftId,
        productType: category,
        category,
        costPrice,
        retailPrice,
        wholesalePrice,
        wholesaleMarginDiscountPercent,
        input: calculationInput,
        output,
        imageUrl: productImageUrl,
        isActive: true,
        createdAt: initialRecord?.createdAt || Date.now(),
        updatedAt: Date.now(),
      };
      const qData = extractQuotationDataFromRecord(record);
      await generateArtisanQuotationPDF(qData, profile);
    } catch (e) {
      console.error('Failed to export quotation:', e);
    } finally {
      setIsExportingQuotation(false);
    }
  };

  const handleSaveProduct = async () => {
    // 1. فحص الأبعاد الأساسية للورش النصية فقط والتحقق المالي الحي للجميع
    if (isCoreTextileGeometryCraft) {
      if (!is3D && (!widthCm || widthCm <= 0)) {
        setValidationWarning('يرجى كتابة أبعاد المشغولة لحساب وزن الخيط');
        playErrorSound();
        return;
      }
      if (shape3D === 'circle' && (!diameterCm || diameterCm <= 0)) {
        setValidationWarning('يرجى إدخال قطر المشغولة الدائرية لحساب المساحة والخيط');
        playErrorSound();
        return;
      }
      if (shape3D === 'cylinder' && ((!baseDiameterCm || baseDiameterCm <= 0) || (!sideHeightCm || sideHeightCm <= 0))) {
        setValidationWarning('يرجى إدخال قطر القاعدة وارتفاع الجدران للمجسم الاسطواني');
        playErrorSound();
        return;
      }
    }
    // 2. منع حفظ منتج ناتج تكلفته أو سعره صفر لحماية هوامش أرباح الفنان
    if (costPrice <= 0 || retailPrice <= 0) {
      setValidationWarning('⚠️ تنبيه أمان: لا يمكن حفظ أو تصدير منتج تكلفته أو سعره صفر! يرجى إدخال مقاسات ومعطيات الورشة وتحديد خاماتها لضمان حساب أرباحك بدقة.');
      playErrorSound();
      return;
    }

    setValidationWarning('');
    if (savingProductRef.current) return;
    savingProductRef.current = true;
    setIsSavingProduct(true);
    setSaveStatus('جاري الحفظ وتوليد الرقم التسلسلي في قاعدة البيانات...');
    try {
      // معرف ثابت: لو المنتج جديد بنولّده مرة واحدة ونفضل نستخدمه، ومعاه جزء عشوائي عشان جهازين ما يطلعوش نفس الرقم
      const recordId =
        existingRecordId ||
        pendingNewIdRef.current ||
        (pendingNewIdRef.current = `prod_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
      const tenantId = profile.tenantId || profile.workshopId || profile.id || '';

      // رقم منتج متسلسل تلقائي من قاعدة البيانات المحلية
      let serialNum = initialRecord?.productSerialNumber;
      if (!serialNum) {
        serialNum = await tenantStorage.getNextProductSerialNumber(tenantId);
      }
      const productCode = `PRD-${String(serialNum).padStart(4, '0')}`;

      const selectedSection = MAIN_SECTIONS.find((s) => s.id === selectedSectionId);
      const selectedCraft = SUB_CRAFTS_REGISTRY.find((c) => c.id === selectedCraftId);

      const savedRecord: SavedProductRecord = {
        ...initialRecord,
        id: recordId,
        tenantId,
        workshopId: tenantId,
        productName: productName.trim() || `منتج ${category}`,
        productSerialNumber: serialNum,
        productCode,
        mainSectionId: selectedSectionId,
        mainSectionName: selectedSection?.nameAr || selectedSectionId,
        craftId: selectedCraftId,
        craftName: selectedCraft?.nameAr || selectedCraftId,
        productType: category,
        category,
        costPrice,
        retailPrice,
        wholesalePrice,
        wholesaleMarginDiscountPercent,
        input: calculationInput,
        output,
        imageUrl: productImageUrl || initialRecord?.imageUrl || '',
        galleryUrls: initialRecord?.galleryUrls,
        videoUrl: initialRecord?.videoUrl,
        storeDescription: initialRecord?.storeDescription || personalNotes || '',
        availableColors: initialRecord?.availableColors,
        availableSizes: initialRecord?.availableSizes,
        sizeVariants: initialRecord?.sizeVariants,
        productDiscount: initialRecord?.productDiscount,
        isCustomOrderAvailable: initialRecord?.isCustomOrderAvailable,
        sourceCurrency: initialRecord?.sourceCurrency || profile.currency || 'EGP',
        isCatalogVisible: initialRecord?.isCatalogVisible ?? false,
        inStore: initialRecord?.inStore ?? false,
        isPublishedInStore: initialRecord?.isPublishedInStore ?? false,
        inMarket: initialRecord?.inMarket ?? false,
        marketStatus: initialRecord?.marketStatus ?? 'none',
        directCatalogEntry: false,
        isCosted: true,
        storePrice:
          initialRecord && Number(initialRecord.retailPrice) === Number(retailPrice) && Number(initialRecord.storePrice) > 0
            ? initialRecord.storePrice
            : retailPrice,
        currentStock: initialRecord?.currentStock ?? 0,
        isActive: true,
        createdAt: initialRecord?.createdAt || Date.now(),
        updatedAt: Date.now(),
      };

      // Mutates / overwrites existing record via Dexie instead of duplicating
      await tenantStorage.mutateProduct(savedRecord);
      window.dispatchEvent(new CustomEvent('alshams_products_changed'));
      setExistingRecordId(recordId);
      pendingNewIdRef.current = null;
      let storeSynced = true;
      if (savedRecord.inStore || savedRecord.inMarket) {
        const pubRes = await publishProductToMarketplace(savedRecord, profile).catch(() => null);
        storeSynced = Boolean(pubRes?.cloudSynced);
      }
      let catalogSynced = false;
      try {
        const primaryName = basicMaterials.find((m) => m.id === cordTypeId)?.materialName;
        if (tenantId) {
          markProductDirty(tenantId, savedRecord.id, primaryName);
          const attempt = async () => {
            await flushProductSync(tenantId);
            if (isPending(tenantId, savedRecord.id) && navigator.onLine) await flushProductSync(tenantId);
          };
          await Promise.race([attempt().catch(() => {}), new Promise((r) => setTimeout(r, 6000))]);
          catalogSynced = !isPending(tenantId, savedRecord.id);
        }
      } catch {
        catalogSynced = false;
      }
      const cloudSynced = catalogSynced && storeSynced;

      setSyncStatus(cloudSynced ? 'synced' : 'local_only');

      // Update operation draft in dexieDB to reflect cloud sync status
      const draftId = `draft_calc_${tenantId}`;
      await tenantStorage.saveOperationDraft({
        id: draftId,
        tenantId,
        type: 'calculator',
        title: savedRecord.productName,
        data: {
          savedRecordId: recordId,
          ...calculationInput,
          output,
        },
        syncedToCloud: cloudSynced,
        updatedAt: Date.now(),
      });

      setExistingRecordId(recordId);

      // If user overrode values, log to local AI knowledge base for continuous learning
      if (calculationInput.manualOverrideStrands) {
        await tenantStorage.logArtisanOverride({
          id: 'ai_kn_' + Math.random().toString(36).substring(2, 9),
          tenantId,
          category,
          overrideField: 'عدد الفتلات الأساسية',
          initialValue: output.baseStrandsCount,
          overriddenValue: calculationInput.manualOverrideStrands,
          reason: 'تعديل قلم الحرفي في ورشة الإنتاج',
          timestamp: Date.now(),
        });
      }

      playSuccessSound();
      try {
        const onboardingKey = getOnboardingWalletAccountKey(profile);
        markOnboardingStepManualDone(onboardingKey, 'pricing_or_theme');
      } catch {}
      setSaveStatus(
        cloudSynced
          ? `تم حفظ المنتج #${serialNum} (${productCode}) ومزامنته سحابياً مع كل أجهزتك بنجاح!`
          : 'اتحفظ على جهازك، وهنرفعه أول ما المشكلة تتحل'
      );
      setTimeout(() => setSaveStatus(''), 3500);

      if (onSavedSuccess) onSavedSuccess();
    } catch (err: any) {
      playErrorSound();
      setSaveStatus('تعذر الحفظ: ' + (err.message || 'خطأ غير معروف'));
    } finally {
      savingProductRef.current = false;
      setIsSavingProduct(false);
    }
  };

  const is3D = is3DCategory(category);

  return (
    <div className="space-y-6">
      {/* Top Banner — عنوان نظيف + مبدّل وضع الحرفي/المحاسب + حالة المزامنة السحابية */}
      <div className="flex flex-col gap-3 p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent border border-amber-300/40 dark:border-amber-800/40">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
              <Calculator className="w-4 h-4 shrink-0" />
              <span>نظام التسعير وحساب تكلفة الإنتاج</span>
            </div>
            <h2 className="text-lg sm:text-2xl font-black text-stone-900 dark:text-stone-100 mt-1">
              {productName.trim()
                ? `حاسبة تكاليف المنتج: ${productName.trim()}`
                : 'حاسبة تكاليف الإنتاج والتسعير'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* مبدّل وضع الحرفي / وضع المحاسب المباشر */}
            {allowExperienceSwitch && (
              <div
                className="inline-flex items-center p-1 rounded-xl bg-[#EFE9DC] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] shadow-2xs"
                role="group"
                aria-label="تبديل وضع الحاسبة"
              >
                <button
                  type="button"
                  onClick={() => setExperienceMode('craft')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer whitespace-nowrap ${
                    experienceMode === 'craft'
                      ? 'bg-[#EA580C] text-white shadow-xs'
                      : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0C1427] dark:hover:text-white'
                  }`}
                >
                  وضع الحرفي
                </button>
                <button
                  type="button"
                  onClick={() => setExperienceMode('accounting')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer whitespace-nowrap ${
                    experienceMode === 'accounting'
                      ? 'bg-[#0C1427] dark:bg-[#FBBF24] text-white dark:text-[#0C1427] shadow-xs'
                      : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0C1427] dark:hover:text-white'
                  }`}
                >
                  وضع المحاسب
                </button>
              </div>
            )}

            {/* مؤشر المزامنة السحابية الواضح */}
            {syncStatus === 'saving' ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 text-[11px] font-bold">
                <RefreshCw className="w-3 h-3 animate-spin text-stone-500" />
                <span>جاري الحفظ والمزامنة...</span>
              </div>
            ) : syncStatus === 'synced' ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold shadow-2xs">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>مزامنة سحابية تلقائية بين أجهزتك</span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 dark:bg-sky-950/60 border border-sky-300 dark:border-sky-800 text-sky-900 dark:text-sky-200 text-[11px] font-bold shadow-2xs">
                <Cloud className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>يتزامن تلقائياً مع أرشيفك السحابي عند الحفظ</span>
              </div>
            )}

            {existingRecordId && (
              <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-300/50">
                تعديل سجل محفوظ
              </span>
            )}
          </div>
        </div>
      </div>

      {draftRestoredNotice && (
        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{draftRestoredNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setDraftRestoredNotice('')}
            className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer text-xs"
          >
            {tr('close') || 'إغلاق'}
          </button>
        </div>
      )}

      {saveStatus && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle className="w-4 h-4 flex-shrink-0" />
          <span>{saveStatus}</span>
        </div>
      )}

      {/* تنبيه ذكي لنواقص الخامات وطلب التوريد السريع في مقدمة الحاسبة */}
      {!isRestockAlertDismissed && lowStockMaterialsList.length > 0 && (
        <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-red-950 via-[#1C0D0D] to-amber-950 border-2 border-red-500/70 shadow-2xl text-white space-y-3.5 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-red-500/30 pb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-red-600/30 border border-red-400 flex items-center justify-center shrink-0 shadow-xs">
                <AlertTriangle className="w-5 h-5 text-red-300 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs sm:text-sm font-black text-red-200">
                    تنبيه أمان المخزون: ({lowStockMaterialsList.length}) خامات أساسية أوشكت على النفاد في الورشة!
                  </h3>
                  <span className="text-[9px] px-2.5 py-0.5 rounded-full bg-red-600 text-white font-black shadow-xs">
                    مخزون حرج ⚠️
                  </span>
                </div>
                <p className="text-xs text-amber-100/80 mt-0.5 font-medium">
                  رصيد الخامات أدناه تجاوز حد الأمان الأدنى. اطلب توريداً فورياً لسد احتياج أوامر الشغل الحالية قبل البدء في الإنتاج.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsRestockAlertDismissed(true)}
              className="text-xs text-stone-400 hover:text-white transition px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 cursor-pointer self-start sm:self-auto shrink-0"
              title="إخفاء التنبيه مؤقتاً"
            >
              إخفاء التنبيه ✕
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {lowStockMaterialsList.slice(0, 3).map((item) => {
              const recommendedQty = Math.max(1, Math.ceil((item.minAlertThreshold * 2) - item.currentStock));
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-2xl bg-black/55 border border-red-500/40 flex flex-col justify-between gap-2.5 shadow-sm hover:border-amber-400 transition"
                >
                  <div>
                    <span className="text-xs sm:text-sm font-black text-white block truncate">
                      {item.name}
                    </span>
                    <div className="text-[11px] font-mono mt-1 flex items-center gap-1.5 flex-wrap">
                      <span className="text-red-400 font-black">المتبقي: {item.currentStock} {item.unit}</span>
                      <span className="text-stone-400">•</span>
                      <span className="text-amber-300 font-bold">حد الأمان: {item.minAlertThreshold}</span>
                      <span className="text-stone-400">•</span>
                      <span className="text-emerald-300 font-bold">الموصى به: +{recommendedQty}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      window.dispatchEvent(
                        new CustomEvent('alshams_quick_purchase', {
                          detail: {
                            materialId: item.id,
                            materialName: item.name,
                            supplierId: item.supplierId,
                            unitCost: item.costPerUnit,
                            unitName: item.unit,
                            quantity: recommendedQty,
                          },
                        })
                      );
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs transition shadow-md cursor-pointer active:scale-95 flex items-center justify-center gap-1.5"
                    title="فتح نموذج الشراء بالكمية الموصى بها لسد احتياج خطط التشغيل"
                  >
                    <span>طلب توريد فوري 📦🛒</span>
                  </button>
                </div>
              );
            })}
          </div>

          {lowStockMaterialsList.length > 3 && (
            <div className="text-center pt-1 border-t border-red-500/20">
              <span className="text-[11px] text-amber-200/90 font-bold">
                يوجد {lowStockMaterialsList.length - 3} خامات أخرى منخفضة المخزون.. يمكنك مراجعة شاشة الخامات لطلب توريدها دفعة واحدة.
              </span>
            </div>
          )}
        </div>
      )}

      {/* 0. Quick Section & Craft Switcher Bar — Shows ONLY Artist's Selected Workshops! */}
      <div className="p-3.5 sm:p-4 rounded-3xl bg-slate-900 border border-amber-500/30 shadow-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <Scroll className="w-4 h-4 text-amber-400" />
            <h3 className="text-xs sm:text-sm font-black text-amber-300">
              ورشي المختارة في الحاسبة ({userCraftIds.length} ورشة)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
              الورشة النشطة: {TEXTILE_WORKSHOPS.find((w) => w.id === selectedCraftId || (selectedCraftId === 'kelim' && w.id === 'kilim'))?.shortName || currentCraftDef?.nameAr || 'المكرمية'}
            </span>
            {onOpenManageCrafts && (
              <button
                type="button"
                onClick={onOpenManageCrafts}
                className="px-2.5 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 text-[11px] font-black cursor-pointer transition"
              >
                + إدارة وتعديل ورشي
              </button>
            )}
          </div>
        </div>

        {/* Prompt if Falcon exported a craft not yet permanently in artist's selectedCrafts */}
        {externalRecordCraftId && !userCraftIds.includes(externalRecordCraftId) && (
          <div className="px-3 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-amber-200">
              🦅 تم فتح ورشة «{SUB_CRAFTS_REGISTRY.find((c) => c.id === externalRecordCraftId)?.nameAr || externalRecordCraftId}» مؤقتاً لتصدير قطعة صقر.
            </span>
            {onAddCraftToProfile && (
              <button
                type="button"
                onClick={() => onAddCraftToProfile(externalRecordCraftId)}
                className="px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-[11px] font-black cursor-pointer transition"
              >
                + إضافتها لورشي الدائمة
              </button>
            )}
          </div>
        )}

        {/* Artist's Selected Main Sections Pills (only shown when > 1 section) */}
        {availableMainSections.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-thin">
            {availableMainSections.map((sec) => {
              const isActiveSec = selectedSectionId === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    setSelectedSectionId(sec.id);
                    const craftsInSec = userSubCrafts.filter((c) => c.mainSectionId === sec.id);
                    if (craftsInSec.length > 0) {
                      const firstCraft = craftsInSec[0];
                      setSelectedCraftId(firstCraft.id);
                      if (firstCraft.sampleCategories && firstCraft.sampleCategories.length > 0) {
                        setCategory(firstCraft.sampleCategories[0] as any);
                      }
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap border transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
                    isActiveSec
                      ? 'bg-amber-500 text-stone-950 border-amber-300 shadow-sm'
                      : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:border-amber-500/50 hover:text-white'
                  }`}
                >
                  <span>{sec.nameAr}</span>
                  {sec.isNewStar && <span className="text-[9px] text-amber-300">★</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* Artist's Selected Workshops under Active Section */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {availableSubCrafts.map((workshop) => {
            const textileMeta = TEXTILE_WORKSHOPS.find(
              (w) => w.id === workshop.id || (workshop.id === 'kelim' && w.id === 'kilim')
            );
            const isSelected =
              selectedCraftId === workshop.id ||
              (selectedCraftId === 'kelim' && workshop.id === 'kilim');
            return (
              <button
                key={workshop.id}
                type="button"
                onClick={() => {
                  setSelectedSectionId(workshop.mainSectionId);
                  setSelectedCraftId(workshop.id);
                  if (workshop.sampleCategories && workshop.sampleCategories.length > 0) {
                    setCategory(workshop.sampleCategories[0] as any);
                  }
                }}
                className={`p-2.5 rounded-2xl flex flex-col items-center gap-1 transition-all text-xs font-bold border cursor-pointer relative ${
                  isSelected
                    ? 'bg-gradient-to-b from-amber-500 to-amber-600 text-stone-950 border-amber-300 shadow-md scale-[1.02] ring-2 ring-amber-400/50'
                    : 'bg-slate-800/80 hover:bg-slate-800 text-slate-200 border-slate-700/80 hover:border-amber-500/50 hover:text-white'
                }`}
              >
                {workshop.isNewStar && (
                  <span className="absolute top-1 left-1.5 text-[9px] font-black px-1.5 py-0.2 rounded-full bg-emerald-500 text-stone-950">
                    جديد ★
                  </span>
                )}
                <span className="text-lg">{textileMeta?.icon || (workshop.id === 'craft_fusion' ? '🔀' : '🛠️')}</span>
                <span className="text-center font-black line-clamp-2 w-full leading-tight">
                  {textileMeta?.shortName || workshop.nameAr}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. Three Sequential Dropdowns: (أ) القسم الرئيسي (ب) الحرفة الفرعية (ج) نوع المنتج */}
      {(showSectionDropdown || showCraftDropdown || showProductTypeDropdown) && (
        <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-stone-200 dark:border-stone-800">
            <div className="flex items-center gap-2">
              <Boxes className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-xs sm:text-sm font-extrabold text-stone-900 dark:text-stone-100">
                {tr('calc_craft_path')}
              </h3>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-stone-500">
              <span>{tr('calc_craft_path')}:</span>
              <span className="text-amber-600 dark:text-amber-400">
                {currentCraftDef?.nameAr || 'مكرمية'}
              </span>
              <span>•</span>
              <span className="text-stone-700 dark:text-stone-300">{category}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {/* (أ) القسم الرئيسي - يُخفى إن كان خياراً واحداً */}
            {showSectionDropdown && (
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                  1. القسم الرئيسي *
                </label>
                <select
                  value={selectedSectionId}
                  onChange={(e) => {
                    const newSecId = e.target.value;
                    setSelectedSectionId(newSecId);
                    const craftsInSec = userSubCrafts.filter((c) => c.mainSectionId === newSecId);
                    if (craftsInSec.length > 0) {
                      const firstCraft = craftsInSec[0];
                      setSelectedCraftId(firstCraft.id);
                      if (firstCraft.sampleCategories && firstCraft.sampleCategories.length > 0) {
                        setCategory(firstCraft.sampleCategories[0] as any);
                      }
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {availableMainSections.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {sec.nameAr}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* (ب) الحرفة الفرعية - تُخفى إن كان خياراً واحداً */}
            {showCraftDropdown && (
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                  2. الحرفة الفرعية *
                </label>
                <select
                  value={selectedCraftId}
                  onChange={(e) => {
                    const newCraftId = e.target.value;
                    setSelectedCraftId(newCraftId);
                    const craftDef = SUB_CRAFTS_REGISTRY.find((c) => c.id === newCraftId);
                    if (craftDef?.sampleCategories && craftDef.sampleCategories.length > 0) {
                      setCategory(craftDef.sampleCategories[0] as any);
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {availableSubCrafts.map((craft) => (
                    <option key={craft.id} value={craft.id}>
                      {craft.nameAr}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* (ج) نوع المنتج - يُخفى إن كان خياراً واحداً */}
            {showProductTypeDropdown && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300">
                    3. نوع المنتج *
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsAddingNewCategory(!isAddingNewCategory)}
                    className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" />
                    <span>نوع مخصص</span>
                  </button>
                </div>

                {isAddingNewCategory && (
                  <div className="mb-2 p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-center gap-2">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="نوع منتج جديد (مثال: رانر، ستائر، كوشن)"
                      className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-bold outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddCategoryItem(newCategoryName)}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold text-xs"
                    >
                      إضافة
                    </button>
                  </div>
                )}

                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {availableProductTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. لا تظهر حقول الإدخال حتى تكتمل الاختيارات */}
      {!isSelectionComplete ? (
        <div className="p-8 sm:p-12 rounded-3xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Layers className="w-6 h-6" />
          </div>
          <h3 className="text-base font-black text-stone-900 dark:text-stone-100">
            يرجى استكمال تحديد القسم الرئيسي والحرفة ونوع المنتج
          </h3>
          <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
            حدد الاختيارات من القوائم أعلاه لبدء تشغيل حاسبة التكاليف وعرض كافة مدخلات الأبعاد ومواصفات التشغيل.
          </p>
        </div>
      ) : (
        /* 3. الحاسبة الهندسية والمالية الشاملة لكافة الحِرف والمشغولات اليدوية */
        <>
          {/* Grid: 2 Columns on desktop */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Mechanical & Financial Outputs (Sticky Card) */}
            <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-4 order-2 lg:order-1">
          {/* Mechanical Output Card */}
          <div className="p-5 rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                المعادلات الميكانيكية الدقيقة
              </span>
              <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-600" />
                <span>مخرجات القص والتشغيل</span>
              </h3>
            </div>

            {output.craftMetrics && output.craftMetrics.craftId !== 'macrame' ? (
              /* Specialized Craft Metrics Output */
              <div className="space-y-3">
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between">
                  <span className="text-xs font-black text-amber-900 dark:text-amber-200">
                    {output.craftMetrics.craftNameAr}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-stone-950">
                    نسبة الهالك المعتمدة: {output.craftMetrics.wasteFactorPercent}%
                  </span>
                </div>

                {output.craftMetrics.craftId === 'crochet' && (
                  <div className="space-y-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">وزن خيط القاعدة (Base Yarn):</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">{output.craftMetrics.baseWeightGrams || 0} جم</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">وزن خيط الجدران (Walls Yarn):</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">{output.craftMetrics.wallWeightGrams || 0} جم</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">هالك التشغيل المحسوب (5%):</span>
                      <span className="font-mono font-bold text-amber-600 dark:text-amber-400">+{output.craftMetrics.wasteAmount || 0} جم</span>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex justify-between items-center">
                      <span className="font-bold text-stone-800 dark:text-stone-200">إجمالي وزن الخيط المطلوب:</span>
                      <span className="font-mono font-black text-base text-amber-700 dark:text-amber-300">
                        {output.totalWeightKg} كجم ({output.totalWeightGrams} جم)
                      </span>
                    </div>
                  </div>
                )}

                {output.craftMetrics.craftId === 'zigzag' && (
                  <div className="space-y-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">إجمالي المساحة السطحية:</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                        {output.craftMetrics.totalSurfaceAreaCm2 || 0} سم² (قاعدة {output.craftMetrics.baseAreaCm2 || 0} + جدران {output.craftMetrics.wallAreaCm2 || 0})
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">محيط القاعدة الصافي:</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">{output.craftMetrics.perimeterCm || 0} سم</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">حبل القاعدة المنفرد:</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">{output.craftMetrics.baseRopeMeters || 0} متر</span>
                    </div>
                    {Boolean(output.craftMetrics.wallRopeMeters || output.craftMetrics.handlesRopeMeters) && (
                      <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                        <span className="text-stone-600 dark:text-stone-400">حبل الجدران والأيادي:</span>
                        <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                          {((output.craftMetrics.wallRopeMeters || 0) + (output.craftMetrics.handlesRopeMeters || 0)).toFixed(1)} متر
                        </span>
                      </div>
                    )}
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">خيط المكوك والخياطة (3.6x):</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                        {output.craftMetrics.sewingThreadMeters || 0} متر ({output.craftMetrics.sewingThreadBobbins || 0} بكرة)
                      </span>
                    </div>
                    {Boolean((output.craftMetrics.liningCost || 0) + (output.craftMetrics.zipperCost || 0) + (output.craftMetrics.accessoriesCost || 0)) && (
                      <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                        <span className="text-stone-600 dark:text-stone-400">تكلفة البطانة والسوست والإكسسوار:</span>
                        <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                          {((output.craftMetrics.liningCost || 0) + (output.craftMetrics.zipperCost || 0) + (output.craftMetrics.accessoriesCost || 0))} ج
                        </span>
                      </div>
                    )}
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex justify-between items-center">
                      <span className="font-bold text-stone-800 dark:text-stone-200">إجمالي الحبل المطلوب ({output.craftMetrics.ropeType || 'حبل زجزاج'}):</span>
                      <span className="font-mono font-black text-base text-amber-700 dark:text-amber-300">
                        {output.craftMetrics.totalRopeMeters} متر ({output.totalWeightKg} كجم)
                      </span>
                    </div>
                  </div>
                )}

                {output.craftMetrics.craftId === 'kilim' && (
                  <div className="space-y-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">عدد خيوط السداء المشدودة:</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">{output.craftMetrics.warpThreadsCount || 0} فتلة سداء</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">طول السداء بفاقد النول 40سم والانكماش:</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">{output.craftMetrics.totalWarpLengthMeters || 0} متر ({output.craftMetrics.warpWeightKg || 0} كجم)</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">صوف اللحمة (بهالك 15%):</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">{output.craftMetrics.weftWoolWeightKg || 0} كجم صوف</span>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex justify-between items-center">
                      <span className="font-bold text-stone-800 dark:text-stone-200">الوزن الإجمالي للكليم:</span>
                      <span className="font-mono font-black text-base text-amber-700 dark:text-amber-300">
                        {output.totalWeightKg} كجم
                      </span>
                    </div>
                  </div>
                )}

                {output.craftMetrics.craftId === 'punch_needle' && (
                  <div className="space-y-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">قماش كانفاه مخرم / دك قطني (+10سم للطارة):</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                        {output.craftMetrics.fabricAreaSqM || output.craftMetrics.monksClothAreaSqM || 0} م² ({output.craftMetrics.fabricCost || output.craftMetrics.monksClothCost || 0} ج)
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">أمتار صوف البانش نيدل (بهالك 5%):</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                        {output.craftMetrics.punchYarnLengthMeters || 0} متر ({output.totalWeightKg} كجم)
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">غراء اللاتكس السائل لتثبيت الظهر:</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                        {output.craftMetrics.latexGlueKg || 0} كجم ({output.craftMetrics.latexCost || 0} ج)
                      </span>
                    </div>
                  </div>
                )}

                {(output.craftMetrics.craftId === 'tufting_gun' || output.craftMetrics.craftId === 'tufting') && (
                  <div className="space-y-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">قماش التافت الأساسي (+0.20م للفريم):</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                        {output.craftMetrics.primaryClothAreaSqM || 0} م²
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">صوف/أكريليك الوبرة (بهالك نحت 10%):</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                        {output.craftMetrics.tuftingYarnWeightKg || 0} كجم
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                      <span className="text-stone-600 dark:text-stone-400">غراء اللاتكس السجاد (1.1 كجم/م²):</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                        {output.craftMetrics.tuftingLatexKg || 0} كجم ({output.craftMetrics.tuftingLatexCost || 0} ج)
                      </span>
                    </div>
                  </div>
                )}

                {output.craftMetrics.safetyWarning && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-[11px] font-bold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                    <span>{output.craftMetrics.safetyWarning}</span>
                  </div>
                )}

                {!['crochet', 'zigzag', 'kilim', 'punch_needle', 'tufting_gun', 'tufting'].includes(output.craftMetrics.craftId) && (
                  <div className="space-y-2 text-xs">
                    {output.craftMetrics.netQtyLabel && (
                      <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                        <span className="text-stone-600 dark:text-stone-400">الصافي الهندسي (Net):</span>
                        <span className="font-mono font-bold text-stone-900 dark:text-stone-100">{output.craftMetrics.netQtyLabel}</span>
                      </div>
                    )}
                    {output.craftMetrics.grossQtyLabel && (
                      <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 flex justify-between">
                        <span className="text-stone-600 dark:text-stone-400">الإجمالي بالهالك على الصافي (Gross):</span>
                        <span className="font-mono font-bold text-amber-700 dark:text-amber-300">{output.craftMetrics.grossQtyLabel}</span>
                      </div>
                    )}
                    {Array.isArray(output.craftMetrics.detailedLines) && output.craftMetrics.detailedLines.map((line, i) => (
                      <div key={i} className={`p-2.5 rounded-xl border flex justify-between gap-2 ${line.highlight ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700' : 'bg-stone-50 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700'}`}>
                        <span className="text-stone-600 dark:text-stone-400">{line.label}:</span>
                        <span className="font-mono font-bold text-stone-900 dark:text-stone-100 text-left">
                          {line.value}
                        </span>
                      </div>
                    ))}
                    {output.craftMetrics.equationSummaryAr && (
                      <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] font-medium text-amber-900 dark:text-amber-200">
                        {output.craftMetrics.equationSummaryAr}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* Macrame Default Output */
              <>
                {/* 1. Base Strands (With Divider / 2 and Pencil Override) */}
                <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200/80 dark:border-stone-700/60 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTogglePencil('strands')}
                      title="تعديل يدوي (تفعيل القلم)"
                      className={`p-1.5 rounded-lg transition ${
                        overrideStrandsActive
                          ? 'bg-amber-500 text-white shadow-sm'
                          : 'text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <div className="text-right">
                      <p className="text-xs font-bold text-stone-700 dark:text-stone-300">
                        عدد الفتلات الأساسية (مضاعفات 4)
                      </p>
                      <p className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                        يعطي الضعف ({output.workingCordsCount}) خيوطاً شغالة على العصا
                      </p>
                    </div>
                  </div>

                  {overrideStrandsActive ? (
                    <NumberInput
                      value={manualStrands}
                      onChange={(val) => setManualStrands(String(val))}
                      className="w-20 px-2 py-1 text-center rounded-lg border-2 border-amber-500 bg-white dark:bg-stone-900 text-amber-700 dark:text-amber-300 font-bold text-sm outline-none font-mono"
                    />
                  ) : (
                    <div className="text-left font-mono">
                      <span className="text-lg font-black text-stone-900 dark:text-stone-100">
                        {output.baseStrandsCount}
                      </span>
                      <span className="text-xs text-stone-500 mr-1">فتلة</span>
                    </div>
                  )}
                </div>

                {/* 2. Single Strand Cut Length (With Pencil Override) */}
                <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200/80 dark:border-stone-700/60 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTogglePencil('length')}
                      title="تعديل يدوي (تفعيل القلم)"
                      className={`p-1.5 rounded-lg transition ${
                        overrideLengthActive
                          ? 'bg-amber-500 text-white shadow-sm'
                          : 'text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <div className="text-right">
                      <p className="text-xs font-bold text-stone-700 dark:text-stone-300">
                        طول الفتلة الواحدة المقصوصة
                      </p>
                      <p className="text-[10px] text-stone-500 dark:text-stone-400">
                        بناءً على سمك الخيط ({calculationInput.cordThicknessMm} مم)
                      </p>
                    </div>
                  </div>

                  {overrideLengthActive ? (
                    <NumberInput
                      value={manualLength}
                      onChange={(val) => setManualLength(String(val))}
                      className="w-20 px-2 py-1 text-center rounded-lg border-2 border-amber-500 bg-white dark:bg-stone-900 text-amber-700 dark:text-amber-300 font-bold text-sm outline-none font-mono"
                    />
                  ) : (
                    <div className="text-left font-mono">
                      <span className="text-lg font-black text-stone-900 dark:text-stone-100">
                        {output.singleStrandLengthCm}
                      </span>
                      <span className="text-xs text-stone-500 mr-1">سم</span>
                    </div>
                  )}
                </div>

                {/* 3. Total Weight in Kilograms (Strictly display in KG) */}
                <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200/80 dark:border-stone-700/60 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTogglePencil('weight')}
                      title="تعديل يدوي (تفعيل القلم)"
                      className={`p-1.5 rounded-lg transition ${
                        overrideWeightActive
                          ? 'bg-amber-500 text-white shadow-sm'
                          : 'text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <div className="text-right">
                      <p className="text-xs font-bold text-stone-700 dark:text-stone-300">
                        الوزن الإجمالي بالكيلو جرام
                      </p>
                      <p className="text-[10px] text-stone-500 dark:text-stone-400">
                        يعادل {output.totalWeightGrams} جرام خيط
                      </p>
                    </div>
                  </div>

                  {overrideWeightActive ? (
                    <NumberInput
                      step="0.05"
                      value={manualWeightKg}
                      onChange={(val) => setManualWeightKg(String(val))}
                      className="w-24 px-2 py-1 text-center rounded-lg border-2 border-amber-500 bg-white dark:bg-stone-900 text-amber-700 dark:text-amber-300 font-bold text-sm outline-none font-mono"
                    />
                  ) : (
                    <div className="text-left font-mono">
                      <span className="text-xl font-black text-amber-600 dark:text-amber-400">
                        {output.totalWeightKg.toFixed(2)}
                      </span>
                      <span className="text-xs text-stone-600 dark:text-stone-400 mr-1 font-bold">
                        كجم
                      </span>
                    </div>
                  )}
                </div>

                <div className="text-[11px] text-stone-500 dark:text-stone-400 px-1 flex items-center justify-between">
                  <span>إجمالي أمتار الخيط:</span>
                  <span className="font-mono font-bold text-stone-700 dark:text-stone-300">
                    {output.totalYarnLengthMeters} متر
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Interactive Cost Breakdown Donut Chart */}
          <CostBreakdownDonutChart
            directMaterialsCost={output.totalDirectMaterialsCost || 0}
            laborWage={output.laborWage || 0}
            profitAmount={output.insulatedProfitAmount || 0}
            indirectCosts={(output.packagingCost || 0) + (output.transitFees || 0) + (output.adminExpensesShare || 0) + (output.toolDepreciationCost || 0)}
            totalSellingPrice={retailPrice || 0}
            currencySymbol={profile.currencySymbol}
          />

          {/* Selling Price Breakdown Card (Unified Margin / Markup & Legacy Insulated) */}
          <div className="p-5 rounded-3xl bg-gradient-to-br from-amber-600 via-amber-700 to-amber-900 text-white shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/15 pb-3">
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/15 text-amber-100">
                {pricingMode === 'margin'
                  ? 'هامش من البيع (Margin %)'
                  : pricingMode === 'markup'
                  ? 'زيادة على التكلفة (Markup %)'
                  : 'المعزول القديم (خامات فقط)'}
              </span>
              <h3 className="text-sm font-extrabold flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-amber-300" />
                <span>ملخص التسعير والربحية</span>
              </h3>
            </div>

            {/* Direct Materials Cost */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between items-center text-amber-100">
                <span>
                  {isCoreTextileGeometryCraft
                    ? `تكلفة الخامة الرئيسية (${output.totalWeightKg.toFixed(2)} كجم):`
                    : 'تكلفة الخامة الأساسية والوصفة:'}
                </span>
                <span className="font-mono font-bold text-white">
                  {output.yarnCost} {profile.currencySymbol}
                </span>
              </div>

              {output.extraMaterialsTotalCost > 0 && (
                <div className="flex justify-between items-center text-amber-100">
                  <span>الخامات والملحقات الإضافية:</span>
                  <span className="font-mono font-bold text-white">
                    +{output.extraMaterialsTotalCost} {profile.currencySymbol}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center text-amber-200/90 pt-1 border-t border-white/10 font-bold">
                <span>إجمالي الخامات المباشرة:</span>
                <span className="font-mono text-amber-200">
                  {output.totalDirectMaterialsCost} {profile.currencySymbol}
                </span>
              </div>
            </div>

            {/* Profit Highlight */}
            <div className="p-3 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 space-y-1">
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-amber-200">
                  {pricingMode === 'margin'
                    ? `صافي الربح المستهدف (${profitMarginPercent}% من البيع):`
                    : pricingMode === 'markup'
                    ? `صافي الربح المستهدف (${profitMarginPercent}% على التكلفة):`
                    : `صافي الربح المعزول (${profitMarginPercent}% على الخامات فقط):`}
                </span>
                <span className="font-mono font-extrabold text-amber-300 text-sm">
                  +{output.insulatedProfitAmount} {profile.currencySymbol}
                </span>
              </div>
              <p className="text-[10px] text-amber-200/75 leading-relaxed">
                {pricingMode === 'margin'
                  ? `معادلة التسعير: البيع قبل الضريبة = التكلفة ÷ (1 - ${(profitMarginPercent / 100).toFixed(2)} - ${(platformCommissionPercent / 100).toFixed(2)})`
                  : pricingMode === 'markup'
                  ? `معادلة التسعير: البيع قبل الضريبة = التكلفة × (1 + ${(profitMarginPercent / 100).toFixed(2)}) ÷ (1 - ${(platformCommissionPercent / 100).toFixed(2)})`
                  : '* الوضع المعزول القديم: تُضرب النسبة في تكلفة الخامات فقط.'}
              </p>
            </div>

            {/* Other Cost Additions */}
            <div className="space-y-1.5 text-xs text-amber-100/90">
              <div className="flex justify-between items-center">
                <span>أجرة المصنعية واليد العاملة:</span>
                <span className="font-mono font-bold text-white">
                  +{output.laborWage} {profile.currencySymbol}
                </span>
              </div>

              {(output.unifiedBreakdown?.customDesignFee || 0) > 0 && (
                <div className="flex justify-between items-center">
                  <span>رسم التصميم/الباترون الخاص:</span>
                  <span className="font-mono font-bold text-white">
                    +{output.unifiedBreakdown?.customDesignFee} {profile.currencySymbol}
                  </span>
                </div>
              )}

              {(output.unifiedBreakdown?.energyCost || 0) > 0 && (
                <div className="flex justify-between items-center">
                  <span>كهرباء الماكينات / الغاز والفرن:</span>
                  <span className="font-mono font-bold text-amber-200">
                    +{output.unifiedBreakdown?.energyCost} {profile.currencySymbol}
                  </span>
                </div>
              )}

              {(output.unifiedBreakdown?.moldCostPerPiece || 0) > 0 && (
                <div className="flex justify-between items-center">
                  <span>إطفاء واستهلاك القوالب للقطعة:</span>
                  <span className="font-mono font-bold text-amber-200">
                    +{output.unifiedBreakdown?.moldCostPerPiece} {profile.currencySymbol}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center">
                <span>التغليف والحماية:</span>
                <span className="font-mono font-bold text-white">
                  +{output.packagingCost} {profile.currencySymbol}
                </span>
              </div>

              {output.transitFees > 0 && (
                <div className="flex justify-between items-center">
                  <span>مصاريف النقل الداخلي:</span>
                  <span className="font-mono font-bold text-white">
                    +{output.transitFees} {profile.currencySymbol}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center">
                <span>نصيب التكاليف الإدارية للورشة:</span>
                <span className="font-mono font-bold text-white">
                  +{output.adminExpensesShare} {profile.currencySymbol}
                </span>
              </div>

              {(output.toolDepreciationCost || 0) > 0 && (
                <div className="flex justify-between items-center bg-white/10 px-2.5 py-1.5 rounded-xl border border-white/15">
                  <span className="flex items-center gap-1.5">
                    <span className="font-bold text-amber-200">صيانة وإهلاك الآلات ({output.toolDepreciationRatePercent}%):</span>
                  </span>
                  <span className="font-mono font-bold text-amber-300">
                    +{output.toolDepreciationCost} {profile.currencySymbol}
                  </span>
                </div>
              )}

              {(output.unifiedBreakdown?.platformCommissionAmount || 0) > 0 && (
                <div className="flex justify-between items-center text-amber-200">
                  <span>عمولة المنصة/الدفع ({platformCommissionPercent}%):</span>
                  <span className="font-mono font-bold">
                    +{output.unifiedBreakdown?.platformCommissionAmount} {profile.currencySymbol}
                  </span>
                </div>
              )}
            </div>

            {/* Total Cost of Production */}
            <div className="flex justify-between items-center text-xs text-amber-200/90 pt-1 border-t border-white/10 font-bold">
              <span>
                {batchQuantity > 1
                  ? `تكلفة القطعة السليمة (${goodPiecesCount} سليمة من ${batchQuantity}):`
                  : 'إجمالي التكلفة الكلية للوحدة (TC):'}
              </span>
              <span className="font-mono text-white">
                {costPrice} {profile.currencySymbol}
              </span>
            </div>

            {/* Final Grand Selling Price (Retail) */}
            <div className="pt-3 border-t border-white/20 flex items-baseline justify-between">
              <div>
                <span className="text-xs text-amber-200 font-bold">سعر البيع الصافي المقترح (قطاعي):</span>
                <p className="text-[10px] text-amber-300/80">شامل التكاليف + العمولة + الربح</p>
              </div>
              <div className="text-left font-mono">
                <span className="text-3xl font-black text-white tracking-tight">
                  {retailPrice}
                </span>
                <span className="text-sm font-bold text-amber-200 mr-1.5">
                  {profile.currencySymbol}
                </span>
              </div>
            </div>

            {((output.unifiedBreakdown?.listPriceBeforeDiscount || 0) > retailPrice || vatPercent > 0) && (
              <div className="p-2.5 rounded-2xl bg-black/25 border border-white/15 space-y-1 text-xs">
                {(output.unifiedBreakdown?.listPriceBeforeDiscount || 0) > retailPrice && (
                  <div className="flex justify-between items-center text-amber-100">
                    <span>السعر المعلن قبل خصم ({advertisedDiscountPercent}%):</span>
                    <span className="font-mono font-bold">{output.unifiedBreakdown?.listPriceBeforeDiscount} {profile.currencySymbol}</span>
                  </div>
                )}
                {vatPercent > 0 && (
                  <div className="flex justify-between items-center text-emerald-200 font-black">
                    <span>السعر النهائي للعميل شامل الضريبة ({vatPercent}% VAT):</span>
                    <span className="font-mono text-sm">{output.unifiedBreakdown?.finalPriceWithVat} {profile.currencySymbol}</span>
                  </div>
                )}
              </div>
            )}

            {/* Wholesale Price Box */}
            <div className="p-3 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black text-emerald-300">سعر البيع بالجملة:</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 font-bold border border-emerald-400/30">
                    خصم {wholesaleMarginDiscountPercent}% من الربح فقط
                  </span>
                </div>
                <p className="text-[10px] text-amber-200/70 mt-0.5">
                  محمي التكاليف بالكامل بدون أي مساس بأجور اليد العاملة
                </p>
              </div>
              <div className="text-left font-mono">
                <span className="text-2xl font-black text-emerald-300">
                  {wholesalePrice}
                </span>
                <span className="text-xs font-bold text-emerald-200 mr-1">
                  {profile.currencySymbol}
                </span>
              </div>
            </div>

            {/* WhatsApp Quote Trigger */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  const selectedSection = MAIN_SECTIONS.find((s) => s.id === selectedSectionId);
                  const selectedCraft = SUB_CRAFTS_REGISTRY.find((c) => c.id === selectedCraftId);
                  const record: SavedProductRecord = {
                    id: existingRecordId || `prod_${Date.now()}`,
                    tenantId: profile.tenantId,
                    workshopId: profile.tenantId,
                    productName,
                    productSerialNumber: initialRecord?.productSerialNumber,
                    productCode: initialRecord?.productCode,
                    mainSectionId: selectedSectionId,
                    mainSectionName: selectedSection?.nameAr || selectedSectionId,
                    craftId: selectedCraftId,
                    craftName: selectedCraft?.nameAr || selectedCraftId,
                    productType: category,
                    category,
                    costPrice,
                    retailPrice,
                    wholesalePrice,
                    wholesaleMarginDiscountPercent,
                    input: calculationInput,
                    output,
                    imageUrl: productImageUrl,
                    isActive: true,
                    createdAt: initialRecord?.createdAt || Date.now(),
                    updatedAt: Date.now(),
                  };
                  onOpenWhatsAppShare(record);
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950/30 transition cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>إنشاء عرض سعر واتساب فوري للعميل</span>
              </button>
            </div>
          </div>

          {/* Dynamic Profit Gauge & Market Benchmark (مؤشر صافي الربح الحي ومطابقة السوق) */}
          <div className="p-5 rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm shadow-sm ${
                  marketBenchmarkTier === 'green'
                    ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                    : marketBenchmarkTier === 'amber'
                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                    : 'bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                }`}>
                  <Target className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                    <span>مؤشر صافي الربح ومطابقة السوق</span>
                  </h4>
                  <p className="text-[10px] text-stone-500 dark:text-stone-400">
                    تحليل فوري للتسعير مقارنة بمتوسط أسواق المشغولات
                  </p>
                </div>
              </div>

              {/* Status Badge */}
              <span className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full border flex items-center gap-1.5 shadow-sm ${
                marketBenchmarkTier === 'green'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                : marketBenchmarkTier === 'amber'
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                  : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700'
              }`}>
                {marketBenchmarkTier === 'green' && <><span>🟢</span><span>سعر متزن وعادل</span></>}
                {marketBenchmarkTier === 'amber' && <><span>🟡</span><span>هامش ربح ضئيل</span></>}
                {marketBenchmarkTier === 'blue' && <><span>🔵</span><span>تسعير معارض فاخر</span></>}
              </span>
            </div>

            {/* Real Expected Net Profit Numbers Card */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700/60 text-right">
                <span className="text-[10px] text-stone-500 dark:text-stone-400 font-bold block mb-1">
                  صافي الربح الحقيقي المتوقع
                </span>
                <div className="flex items-baseline gap-1">
                  <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                    +{netProfitAmount.toLocaleString()}
                  </span>
                  <span className="text-[10px] font-bold text-stone-500">{profile.currencySymbol}</span>
                </div>
                <span className="text-[10px] text-stone-400 font-mono block mt-0.5">
                  {netProfitRatioPercent.toFixed(1)}% من سعر البيع
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-right">
                <span className="text-[10px] text-amber-700 dark:text-amber-300 font-bold block mb-1">
                  إجمالي دخل الفنان (المصنعية + الربح)
                </span>
                <div className="flex items-baseline gap-1">
                  <span className="text-lg font-black font-mono text-amber-600 dark:text-amber-400">
                    +{totalArtistIncome.toLocaleString()}
                  </span>
                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">{profile.currencySymbol}</span>
                </div>
                <span className="text-[10px] text-amber-700/80 dark:text-amber-400/80 font-mono block mt-0.5">
                  عائد التكلفة {markupPercent.toFixed(1)}%
                </span>
              </div>
            </div>

            {/* Visual Flexible Color Gradient Gauge (شريط التدرج البصري) */}
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between items-center text-[10px] font-bold text-stone-500 dark:text-stone-400 px-1">
                <span className="text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
                  <span>🟡</span> ضئيل (&lt;20%)
                </span>
                <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                  <span>🟢</span> متزن (20%-42%)
                </span>
                <span className="text-blue-600 dark:text-blue-400 flex items-center gap-0.5">
                  <span>🔵</span> فاخر (&gt;42%)
                </span>
              </div>

              {/* Gradient Track with Sliding Needle Indicator */}
              <div className="relative pt-6 pb-1">
                {/* Sliding Marker Needle */}
                <div
                  className="absolute top-0 -translate-x-1/2 flex flex-col items-center transition-all duration-300 pointer-events-none z-10"
                  style={{ left: `${gaugeNeedlePositionPercent}%` }}
                >
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full shadow-md font-mono ${
                    marketBenchmarkTier === 'green'
                      ? 'bg-emerald-600 text-white shadow-emerald-600/40'
                      : marketBenchmarkTier === 'amber'
                      ? 'bg-amber-600 text-white shadow-amber-600/40'
                      : 'bg-blue-600 text-white shadow-blue-600/40'
                  }`}>
                    {netProfitRatioPercent.toFixed(1)}%
                  </span>
                  <div className={`w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent ${
                    marketBenchmarkTier === 'green'
                      ? 'border-t-[5px] border-t-emerald-600'
                      : marketBenchmarkTier === 'amber'
                      ? 'border-t-[5px] border-t-amber-600'
                      : 'border-t-[5px] border-t-blue-600'
                  }`} />
                </div>

                {/* The 3-Zone Gradient Bar */}
                <div className="h-3.5 w-full rounded-full p-0.5 bg-stone-200 dark:bg-stone-800 shadow-inner overflow-hidden flex">
                  {/* Zone 1: Amber (<20% = 33% of 60% range) */}
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-amber-400 rounded-r-full"
                    style={{ width: '33.33%' }}
                    title="نطاق الربح الضئيل (<20%)"
                  />
                  {/* Zone 2: Emerald (20% - 42% = 36.67% of 60% range) */}
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400"
                    style={{ width: '36.67%' }}
                    title="نطاق متوسط السوق المتزن (20% - 42%)"
                  />
                  {/* Zone 3: Blue (>42% = 30% of 60% range) */}
                  <div
                    className="h-full bg-gradient-to-r from-sky-500 to-indigo-600 rounded-l-full"
                    style={{ width: '30%' }}
                    title="نطاق المعارض والقطع الفنية الفاخرة (>42%)"
                  />
                </div>

                {/* Milestone ticks */}
                <div className="relative w-full h-3 text-[9px] font-mono text-stone-400 dark:text-stone-500 mt-0.5">
                  <span className="absolute left-0">0%</span>
                  <span className="absolute left-[33.33%] -translate-x-1/2">20%</span>
                  <span className="absolute left-[70%] -translate-x-1/2">42%</span>
                  <span className="absolute right-0">60%+</span>
                </div>
              </div>

              {/* Contextual Market Advice Message Box */}
              <div className={`p-2.5 rounded-2xl border text-xs leading-relaxed flex items-start gap-2 ${
                marketBenchmarkTier === 'green'
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-200'
                  : marketBenchmarkTier === 'amber'
                  ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/50 text-amber-800 dark:text-amber-200'
                  : 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/50 text-blue-800 dark:text-blue-200'
              }`}>
                <span className="text-base shrink-0 mt-0.5">
                  {marketBenchmarkTier === 'green' ? '🟢' : marketBenchmarkTier === 'amber' ? '🟡' : '🔵'}
                </span>
                <div>
                  <p className="font-bold text-[11px] mb-0.5">
                    {marketBenchmarkTier === 'green' && 'السعر متزن ومطابق لمتوسط السوق الحرفي ويحقق هامش ربح عادل ومستدام.'}
                    {marketBenchmarkTier === 'amber' && 'هامش ربح ضئيل يغطي التكلفة بصعوبة ولا يكافئ مجهود الساعات الحرفية.'}
                    {marketBenchmarkTier === 'blue' && 'تسعير لقطع فنية نادرة وفاخرة بنسب ربح مرتفعة للمعارض.'}
                  </p>
                  <p className="text-[10px] opacity-80 leading-normal">
                    {marketBenchmarkTier === 'green' &&
                      'يحقق التوازن المثالي بين سرعة البيع وتغطية كافة مصاريف الإنتاج وصندوق صيانة الماكينات مع عائد عادل.'}
                    {marketBenchmarkTier === 'amber' &&
                      'يُنصح بزيادة نسبة هامش الربح المعزول (من شريط التحكم بالخطوة 4) أو ترشيد الخامات لضمان استدامة ورشتك.'}
                    {marketBenchmarkTier === 'blue' &&
                      'مناسب للمشغولات اليدوية الحصرية والمصممة للمعارض النخبوية والعملاء المهتمين بالأعمال الفنية المميزة.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Inputs & 3D Geometry Rules */}
        <div className="lg:col-span-7 space-y-6 order-1 lg:order-2">
          {/* Card: 1. Category & Product Identity */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <span className="text-[11px] font-bold text-stone-500">خطوة 1 من 4</span>
              <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                التصنيف وهوية القطعة الفنية
              </h3>
            </div>

            {/* WORKFLOW RULE: Category dropdown MUST appear FIRST strictly BEFORE image upload */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingNewCategory(!isAddingNewCategory)}
                    className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>+ إضافة تصنيف</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsManagingCategories(!isManagingCategories)}
                    className="text-xs font-bold text-stone-500 hover:text-stone-700 dark:hover:text-stone-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>{isManagingCategories ? 'إغلاق إدارة الأصناف' : 'إدارة الأصناف (تعديل/حذف)'}</span>
                  </button>
                </div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300">
                  التصنيف الفني الأساسي (يحدد مسار الحسابات والشكل) *
                </label>
              </div>

              {isAddingNewCategory && (
                <div className="mb-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-center gap-2 animate-in fade-in">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="اكتب اسم الصنف أو التصنيف الجديد (مثال: منظم أدراج، كلاتش حبال، سبت فاكهة)"
                    className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-bold outline-none"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddCategoryItem(newCategoryName);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleAddCategoryItem(newCategoryName)}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold text-xs cursor-pointer hover:bg-amber-700 transition"
                  >
                    حفظ وإضافة
                  </button>
                </div>
              )}

              {/* Category Management Drawer */}
              {isManagingCategories && (
                <div className="mb-3 p-3 rounded-2xl bg-stone-100 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700 space-y-2.5 animate-in fade-in">
                  <div className="flex items-center justify-between text-xs font-bold text-stone-700 dark:text-stone-300">
                    <button
                      type="button"
                      onClick={handleResetCraftCategories}
                      className="text-[11px] text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>استعادة الأصناف القياسية للورشة</span>
                    </button>
                    <span>أصناف وتصنيفات هذه الورشة (قابلة للتعديل والحذف بالكامل):</span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto p-1">
                    {availableProductTypes.map((catItem) => {
                      const isEditing = editingCatOld === catItem;
                      const isSelected = category === catItem;

                      if (isEditing) {
                        return (
                          <div key={catItem} className="flex items-center gap-1 bg-white dark:bg-stone-900 p-1 rounded-xl border border-amber-500 shadow-sm">
                            <input
                              type="text"
                              value={editingCatNew}
                              onChange={(e) => setEditingCatNew(e.target.value)}
                              className="px-2 py-1 text-xs font-bold outline-none rounded bg-transparent w-28"
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleRenameCategoryItem(catItem, editingCatNew);
                                if (e.key === 'Escape') setEditingCatOld(null);
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => handleRenameCategoryItem(catItem, editingCatNew)}
                              className="p-1 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded cursor-pointer"
                              title="حفظ التعديل"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCatOld(null)}
                              className="p-1 text-stone-400 hover:bg-stone-200 rounded cursor-pointer"
                              title="إلغاء"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={catItem}
                          className={`group flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition border ${
                            isSelected
                              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                              : 'bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-amber-400'
                          }`}
                        >
                          <span
                            onClick={() => setCategory(catItem as any)}
                            className="cursor-pointer"
                            title="تحديد هذا الصنف"
                          >
                            {catItem}
                          </span>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingCatOld(catItem);
                              setEditingCatNew(catItem);
                            }}
                            className={`p-0.5 rounded opacity-60 hover:opacity-100 transition cursor-pointer ${
                              isSelected ? 'text-white hover:bg-amber-700' : 'text-stone-500 hover:text-amber-600'
                            }`}
                            title="تعديل اسم الصنف"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>

                          {availableProductTypes.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCategoryItem(catItem)}
                              className={`p-0.5 rounded opacity-60 hover:opacity-100 transition cursor-pointer ${
                                isSelected ? 'text-white hover:bg-amber-700' : 'text-stone-500 hover:text-rose-600'
                              }`}
                              title="حذف هذا الصنف من الورشة"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold focus:ring-2 focus:ring-amber-500 outline-none"
              >
                {availableProductTypes.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Product Name */}
            <div>
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                اسم الموديل / القطعة *
              </label>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="اكتب اسم القطعة الفنية"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-medium focus:ring-2 focus:ring-amber-500 outline-none"
              />
            </div>

            {/* Image Upload Box - Placed strictly AFTER Category */}
            <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/40 border border-dashed border-stone-300 dark:border-stone-700 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {productImageUrl ? (
                  <img
                    src={productImageUrl}
                    alt="صورة القطعة"
                    className="w-14 h-14 rounded-xl object-cover border border-amber-500 shadow-sm"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-amber-100/70 dark:bg-amber-950/40 flex items-center justify-center text-amber-700 dark:text-amber-400">
                    <Sparkles className="w-6 h-6" />
                  </div>
                )}
                <div>
                  <p className="text-xs font-bold text-stone-800 dark:text-stone-200">
                    صورة المنتج الحرفي
                  </p>
                  <p className="text-[10px] text-stone-500 dark:text-stone-400">
                    يمكن إرفاق صورة التصميم للتوثيق والتحليل
                  </p>
                </div>
              </div>
              <label className="cursor-pointer px-3.5 py-2 rounded-xl text-xs font-bold bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 text-stone-800 dark:text-stone-200 transition">
                <span>تحديد صورة</span>
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
            </div>
          </div>

          {/* Card: 2. 3D Geometry Overrides & Dynamic Workshop Equations */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <span className="text-[11px] font-bold text-stone-500">خطوة 2 من 4</span>
              <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                {isCoreTextileGeometryCraft
                  ? 'الأبعاد الهندسية والتشكيل الحرفي'
                  : 'المواصفات والمعادلات المتخصصة للورشة'}
              </h3>
            </div>

            {(Boolean(getWorkshopSpec(selectedCraftId)) || selectedCraftId === 'craft_fusion') && (
              <WorkshopDynamicFieldsCard
                craftId={selectedCraftId}
                params={workshopParams}
                onChangeParams={setWorkshopParams}
                calibrations={calibrationOverrides}
                onChangeCalibrations={setCalibrationOverrides}
                onApplySuggestedHourlyRate={(r) => setHourlyRateOverride(r)}
                fusionPrimaryCraftId={fusionPrimaryCraftId}
                onChangeFusionPrimaryCraftId={(id) => setFusionPrimaryCraftId(id)}
                fusionSecondaryCraftId={fusionSecondaryCraftId}
                onChangeFusionSecondaryCraftId={(id) => {
                  setFusionSecondaryCraftId(id);
                  setFusionSecondaryParams(getDefaultParamsForWorkshop(id));
                }}
                fusionSecondaryParams={fusionSecondaryParams}
                onChangeFusionSecondaryParams={setFusionSecondaryParams}
              />
            )}

            {isCoreTextileGeometryCraft && (
              <>
              {selectedCraftId === 'zigzag' ? (
              <div className="space-y-4">
                {/* 1. طبيعة المشغولة */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-2">
                    طبيعة المشغولة ومسار التشغيل *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setZigzagPieceType('flat');
                        setSideHeightCm(0);
                      }}
                      className={`p-3 rounded-2xl border text-right transition cursor-pointer ${
                        zigzagPieceType === 'flat'
                          ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                          : 'bg-stone-50 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-amber-400'
                      }`}
                    >
                      <p className="text-xs font-black">مشغولة مسطحة (Flat)</p>
                      <p className={`text-[10px] mt-0.5 ${zigzagPieceType === 'flat' ? 'text-amber-100' : 'text-stone-500'}`}>
                        مفرش، كوستر، سجادة، صينية بدون حواف (الجدران = 0)
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setZigzagPieceType('3d');
                        if (!sideHeightCm || sideHeightCm <= 0) setSideHeightCm(12);
                      }}
                      className={`p-3 rounded-2xl border text-right transition cursor-pointer ${
                        zigzagPieceType === '3d'
                          ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                          : 'bg-stone-50 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-amber-400'
                      }`}
                    >
                      <p className="text-xs font-black">مشغولة مجسمة 3D</p>
                      <p className={`text-[10px] mt-0.5 ${zigzagPieceType === '3d' ? 'text-amber-100' : 'text-stone-500'}`}>
                        سلة، منظم، شنطة، بوكس (ارتفاع الأجناب إجباري)
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setZigzagPieceType('clutch');
                        setSideHeightCm(0);
                        setZigzagHasLining(true);
                        setZigzagHasZipper(true);
                        setZigzagHasHandles(true);
                      }}
                      className={`p-3 rounded-2xl border text-right transition cursor-pointer ${
                        zigzagPieceType === 'clutch'
                          ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                          : 'bg-stone-50 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-amber-400'
                      }`}
                    >
                      <p className="text-xs font-black">كلاتش / محفظة مسطحة</p>
                      <p className={`text-[10px] mt-0.5 ${zigzagPieceType === 'clutch' ? 'text-amber-100' : 'text-stone-500'}`}>
                        مسطحة وتدخل البطانة والسوستة والأيدي مباشرة في التكلفة
                      </p>
                    </button>
                  </div>
                </div>

                {/* 2. شكل القاعدة والهندسة */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-2">
                    شكل القاعدة والهندسة الفيزيائية *
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setZigzagBaseShape('circle')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        zigzagBaseShape === 'circle'
                          ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                          : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:border-amber-400'
                      }`}
                    >
                      دائرية ⭕
                    </button>

                    <button
                      type="button"
                      onClick={() => setZigzagBaseShape('oval')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        zigzagBaseShape === 'oval'
                          ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                          : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:border-amber-400'
                      }`}
                    >
                      بيضاوية (رامانوجان) 🥚
                    </button>

                    <button
                      type="button"
                      onClick={() => setZigzagBaseShape('rectangle')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        zigzagBaseShape === 'rectangle'
                          ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                          : 'bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:border-amber-400'
                      }`}
                    >
                      مستطيلة / مربعة 🔲
                    </button>
                  </div>
                </div>

                {/* 3. مدخلات الأبعاد */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {zigzagBaseShape === 'circle' ? (
                    <div>
                      <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                        قطر القاعدة (سم) *
                      </label>
                      <NumberInput
                        value={diameterCm}
                        onChange={(v) => {
                          setDiameterCm(v);
                          setBaseDiameterCm(v);
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none"
                      />
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                          طول القاعدة (سم) *
                        </label>
                        <NumberInput
                          value={totalLengthCm}
                          onChange={setTotalLengthCm}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                          عرض القاعدة (سم) *
                        </label>
                        <NumberInput
                          value={widthCm}
                          onChange={setWidthCm}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none"
                        />
                      </div>
                    </>
                  )}

                  {zigzagPieceType === '3d' ? (
                    <div>
                      <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                        ارتفاع الأجناب/الجدران (سم) *
                      </label>
                      <NumberInput
                        value={sideHeightCm}
                        onChange={setSideHeightCm}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center sm:col-span-1">
                      <div className="w-full p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-[11px] font-medium leading-relaxed">
                        ✓ مشغولة مسطحة: مساحة الجدران = 0 سم²، ويتم حساب الحبل بالكامل لتغطية مساحة القاعدة.
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. كارت الحسابات الفيزيائية اللحظية */}
                {output.craftMetrics?.craftId === 'zigzag' && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs space-y-1.5 text-stone-800 dark:text-stone-200">
                    <div className="flex items-center justify-between font-bold text-amber-900 dark:text-amber-200">
                      <span>مساحة سطح القاعدة ({zigzagBaseShape === 'oval' ? 'بيضاوية' : zigzagBaseShape === 'circle' ? 'دائرية' : 'مستطيلة'}):</span>
                      <span className="font-mono">{output.craftMetrics.baseAreaCm2 || 0} سم²</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-stone-600 dark:text-stone-400">
                      <span>محيط القاعدة {zigzagBaseShape === 'oval' ? '(معادلة رامانوجان الدقيقة)': ''}:</span>
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100">{output.craftMetrics.perimeterCm || 0} سم</span>
                    </div>
                    {zigzagPieceType === '3d' && (
                      <div className="flex items-center justify-between text-[11px] text-stone-600 dark:text-stone-400">
                        <span>مساحة الجدران الرأسية (المحيط × الارتفاع):</span>
                        <span className="font-mono font-bold text-stone-900 dark:text-stone-100">{output.craftMetrics.wallAreaCm2 || 0} سم²</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-1 border-t border-amber-300 dark:border-amber-800 font-black text-amber-950 dark:text-amber-100">
                      <span>إجمالي المساحة السطحية للمشغولة:</span>
                      <span className="font-mono text-sm">{output.craftMetrics.totalSurfaceAreaCm2 || 0} سم²</span>
                    </div>
                  </div>
                )}
              </div>
            ) : is3D ? (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-600 text-white">
                    نظام المجسمات ثلاثية الأبعاد (3D Activated)
                  </span>
                  <label className="text-xs font-bold text-amber-900 dark:text-amber-300">
                    شكل المجسم *
                  </label>
                </div>

                <select
                  value={shape3D}
                  onChange={(e) => setShape3D(e.target.value as Shape3DType)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="cylinder">شغل اسطواني (القاعدة والأجناب)</option>
                  <option value="circle">شغل دائري (المحيط فقط)</option>
                  <option value="square">مربع (أربعة جوانب متساوية)</option>
                  <option value="rectangle">مستطيل (محيط الصندوق)</option>
                </select>

                {/* Specific 3D Inputs: Cylinder (Hide flat entries, request Base Diameter & Side Height) */}
                {shape3D === 'cylinder' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                          قطر القاعدة (سم) *
                        </label>
                        <NumberInput
                          value={baseDiameterCm}
                          onChange={setBaseDiameterCm}
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-bold font-mono outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                          ارتفاع الأجناب (سم) *
                        </label>
                        <NumberInput
                          value={sideHeightCm}
                          onChange={setSideHeightCm}
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-bold font-mono outline-none"
                        />
                      </div>
                    </div>

                    {/* Mathematical Plane Calculations */}
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs font-medium space-y-1.5 text-stone-800 dark:text-stone-200">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-800 dark:text-amber-300">مساحة دائرة القاعدة (Base Circle Area):</span>
                        <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                          {((baseDiameterCm / 2) ** 2 * 3.14).toFixed(1)} سم²
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                        <span>معادلة الحساب:</span>
                        <span className="font-mono">({(baseDiameterCm / 2).toFixed(1)}² × 3.14)</span>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-amber-500/20">
                        <span className="font-bold text-amber-800 dark:text-amber-300">محيط الأجناب الرأسي (Sides Vertical Perimeter):</span>
                        <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                          {(baseDiameterCm * 3.14).toFixed(1)} سم
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                        <span>معادلة الحساب:</span>
                        <span className="font-mono">({baseDiameterCm} × 3.14)</span>
                      </div>
                      <p className="text-[10px] text-amber-700 dark:text-amber-400 pt-1">
                        * تم حجب المدخلات المسطحة تلقائياً لتوافق هندسة المجسم الاسطواني، وتتدرج أطوال وعدد الفتلات لتغطية السطحين (القاعدة والأجناب) بتناغم وانسيابية كاملة.
                      </p>
                    </div>
                  </div>
                )}

                {shape3D === 'circle' && (
                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                      القطر (سم) *
                    </label>
                    <NumberInput
                      value={diameterCm}
                      onChange={setDiameterCm}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-bold font-mono outline-none"
                    />
                    <p className="text-[10px] text-stone-500 dark:text-stone-400 mt-1">
                      المحيط المحسوب: {diameterCm} * 3.14 = {(diameterCm * 3.14).toFixed(1)} سم
                    </p>
                  </div>
                )}
              </div>
            ) : (
              /* Flat Width Input - hidden if 3D category */
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                  عرض الشغل المسطح (سم) *
                </label>
                <NumberInput
                  value={widthCm}
                  onChange={setWidthCm}
                  placeholder="مثال: 60"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none focus:ring-2 focus:ring-amber-500"
                />
                {(!widthCm || widthCm <= 0) && (
                  <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>يرجى كتابة أبعاد المشغولة لحساب وزن الخيط</span>
                  </p>
                )}
              </div>
            )}

            {/* Length Constraints: Hidden if cylinder or zigzag, because cylinder uses Side Height and zigzag has its own dimensions */}
            {shape3D !== 'cylinder' && selectedCraftId !== 'zigzag' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    طول الشغل الكلي (سم) *
                  </label>
                  <NumberInput
                    value={totalLengthCm}
                    onChange={setTotalLengthCm}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    طول الشراشيب (سم) *
                  </label>
                  <NumberInput
                    value={fringeLengthCm}
                    onChange={setFringeLengthCm}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>
            ) : selectedCraftId !== 'zigzag' ? (
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                  طول الشراشيب السفلية إن وجدت (سم) (اختياري)
                </label>
                <NumberInput
                  value={fringeLengthCm}
                  onChange={setFringeLengthCm}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            ) : null}
              </>
            )}
          </div>

          {/* Card: 2.1 Specialized Craft Parameters for the 5 New Textile Workshops */}
          {selectedCraftId === 'crochet' && (
            <div className="p-5 sm:p-6 rounded-3xl bg-amber-500/10 dark:bg-amber-950/20 border border-amber-500/30 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-amber-500/20 pb-3">
                <h3 className="text-sm font-black text-amber-950 dark:text-amber-200 flex items-center gap-2">
                  <span>🧶</span>
                  <span>مواصفات المشغولة</span>
                </h3>
                {stitchToast && (
                  <div className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-600 text-white shadow-sm animate-fade-in flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{stitchToast}</span>
                  </div>
                )}
              </div>

              {/* 3D Depth Input */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    عمق / عرض الجانب (سم)
                  </label>
                  <NumberInput
                    value={crochetDepthCm}
                    onChange={setCrochetDepthCm}
                    placeholder="مثال: 10 للشنط والعلب المجسمة، 0 للمسطح"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <p className="text-[10px] text-stone-500 dark:text-stone-400 mt-1">
                    يُستخدم لحساب استهلاك أجناب المشغولات ثلاثية الأبعاد (شنط، بوكسات).
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    ارتفاع جدار المشغولة (سم)
                  </label>
                  <NumberInput
                    value={sideHeightCm}
                    onChange={setSideHeightCm}
                    placeholder="ارتفاع جوانب الشنطة أو البوكس"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <p className="text-[10px] text-stone-500 dark:text-stone-400 mt-1">
                    ارتفاع الأجناب الرأسية للمشغولة.
                  </p>
                </div>
              </div>

              {/* Solid Base Checkbox */}
              <div className="p-3.5 rounded-2xl bg-white dark:bg-stone-800/80 border border-amber-500/20">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasSolidBase}
                    onChange={(e) => setHasSolidBase(e.target.checked)}
                    className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-stone-300 dark:border-stone-600 cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-bold text-stone-900 dark:text-stone-100 block">
                      المشغولة تحتوي على قاعدة صلبة (خشب / جلد)
                    </span>
                    <span className="text-[10px] text-stone-500 dark:text-stone-400 block">
                      في حال عدم التحديد، يتم احتساب كامل المشغولة وقاعدتها كنسيج خيط متصل
                    </span>
                  </div>
                </label>

                {hasSolidBase && (
                  <div className="mt-4 pt-3 border-t border-amber-500/20 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                        نوع القاعدة الصلبة *
                      </label>
                      <select
                        value={crochetBaseType === 'yarn' ? 'wooden' : crochetBaseType}
                        onChange={(e) => setCrochetBaseType(e.target.value as any)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                      >
                        <option value="wooden">قاعدة خشبية مثقوبة ليزر</option>
                        <option value="leather">قاعدة جلد طبيعي مثقوبة</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                        تكلفة القاعدة الصلبة ({profile.currencySymbol}) *
                      </label>
                      <NumberInput
                        value={crochetWoodenBaseCost}
                        onChange={setCrochetWoodenBaseCost}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                        عدد ثقوب القاعدة
                      </label>
                      <NumberInput
                        value={crochetBaseHolesCount}
                        onChange={setCrochetBaseHolesCount}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                        معدل تزايد السطر الأول
                      </label>
                      <select
                        value={crochetBaseIncreasesRate}
                        onChange={(e) => setCrochetBaseIncreasesRate(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none"
                      >
                        <option value={1}>غرزة واحدة (1x)</option>
                        <option value={1.5}>غرزة ونصف بالتناوب (1x/2x)</option>
                        <option value={2}>غرزتين في كل ثقب (2x)</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* Dynamic Multi-Stitch Selector with % Logic */}
              <div className="p-3.5 rounded-2xl bg-white dark:bg-stone-800/80 border border-amber-500/20 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-bold text-stone-900 dark:text-stone-100">
                      توزيع أنواع الغرز في المشغولة (نسبة مئوية %)
                    </label>
                    <span className="text-[10px] text-stone-500 dark:text-stone-400">
                      تطبيق معامل سحب الخيط لكل غرزة لحساب الوزن بدقة هندسية
                    </span>
                  </div>
                  {(() => {
                    const total = crochetStitchDistributions.reduce((s, r) => s + (Number(r.percentage) || 0), 0);
                    return (
                      <span
                        className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full ${
                          total === 100
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : total > 100
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        المجموع: {total}%
                      </span>
                    );
                  })()}
                </div>

                <div className="space-y-2.5">
                  {crochetStitchDistributions.map((stitchItem, idx) => {
                    return (
                      <div key={idx} className="flex items-center gap-2">
                        <select
                          value={stitchItem.stitchType}
                          onChange={(e) => {
                            const next = [...crochetStitchDistributions];
                            next[idx] = { ...next[idx], stitchType: e.target.value as any };
                            setCrochetStitchDistributions(next);
                          }}
                          className="flex-1 px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                        >
                          <option value="sc">غرزة حشو (معامل 1.0)</option>
                          <option value="slst">غرزة منزلقة (معامل 0.6)</option>
                          <option value="hdc">نصف عمود (معامل 1.25)</option>
                          <option value="dc">عمود بلفة (معامل 1.5)</option>
                          <option value="tr">عمود بلفتين (معامل 1.85)</option>
                          <option value="puff">غرز منتفخة / باف / بوبل / ياسمين (معامل 2.5)</option>
                        </select>

                        <div className="w-28 relative">
                          <input
                            type="number"
                            min="1"
                            max="100"
                            value={stitchItem.percentage}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              const next = [...crochetStitchDistributions];
                              next[idx] = { ...next[idx], percentage: val };
                              setCrochetStitchDistributions(next);
                              const total = next.reduce((s, r) => s + (Number(r.percentage) || 0), 0);
                              if (total === 100) {
                                setStitchToast('تم اكتمال 100% من توزيع غرز المشغولة بنجاح ✨');
                                setTimeout(() => setStitchToast(''), 2500);
                              }
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-xs font-mono font-bold text-center outline-none focus:ring-2 focus:ring-amber-500"
                          />
                          <span className="absolute left-2.5 top-2 text-xs text-stone-400 font-bold pointer-events-none">
                            %
                          </span>
                        </div>

                        {crochetStitchDistributions.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = crochetStitchDistributions.filter((_, i) => i !== idx);
                              setCrochetStitchDistributions(next);
                            }}
                            className="p-2 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                            title="حذف الغرزة"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {(() => {
                  const total = crochetStitchDistributions.reduce((s, r) => s + (Number(r.percentage) || 0), 0);
                  if (total < 100) {
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          const currentTotal = crochetStitchDistributions.reduce((s, r) => s + (Number(r.percentage) || 0), 0);
                          const remaining = Math.max(0, 100 - currentTotal);
                          if (remaining <= 0) return;
                          const used = crochetStitchDistributions.map((d) => d.stitchType);
                          const candidates: Array<'sc' | 'slst' | 'hdc' | 'dc' | 'tr' | 'puff'> = ['dc', 'hdc', 'tr', 'puff', 'slst', 'sc'];
                          const nextStitch = candidates.find((c) => !used.includes(c)) || 'dc';
                          const next = [...crochetStitchDistributions, { stitchType: nextStitch, percentage: remaining }];
                          setCrochetStitchDistributions(next);
                          const newTotal = next.reduce((s, r) => s + (Number(r.percentage) || 0), 0);
                          if (newTotal === 100) {
                            setStitchToast('تم اكتمال 100% من توزيع غرز المشغولة بنجاح ✨');
                            setTimeout(() => setStitchToast(''), 2500);
                          }
                        }}
                        className="w-full py-2 px-3 rounded-xl border border-dashed border-amber-500/50 hover:bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>إضافة غرزة أخرى (المتبقي: {100 - total}%)</span>
                      </button>
                    );
                  }
                  return null;
                })()}
              </div>
            </div>
          )}

          {selectedCraftId === 'zigzag' && (
            <div className="p-5 sm:p-6 rounded-3xl bg-amber-500/10 dark:bg-amber-950/20 border border-amber-500/30 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-amber-500/20 pb-3">
                <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                  {zigzagPieceType === 'clutch' ? 'كلاتش حبال ومحفظة' : zigzagPieceType === 'flat' ? 'مشغولة مسطحة' : 'مشغولة مجسمة 3D'}
                </span>
                <h3 className="text-sm font-black text-amber-950 dark:text-amber-200 flex items-center gap-2">
                  <span>🧵</span>
                  <span>مواصفات حبال الزجزاج والخامات التكميلية</span>
                </h3>
              </div>

              {/* 1. نوع الحبل والقطر */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    نوع حبل الزجزاج الدارج *
                  </label>
                  <select
                    value={zigzagRopeType}
                    onChange={(e) => {
                      const val = e.target.value as 'cotton_padded' | 'polyester';
                      setZigzagRopeType(val);
                      if (val === 'cotton_padded' && pricePerKg === 140) setPricePerKg(165);
                      if (val === 'polyester' && pricePerKg === 165) setPricePerKg(140);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="cotton_padded">حبل قطن زجزاج محشي (الدارج والأكثر متانة)</option>
                    <option value="polyester">حبل زجزاج بوليستر (خفيف وناعم)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    قطر حبل الزجزاج (مم) *
                  </label>
                  <select
                    value={zigzagRopeDiameterMm}
                    onChange={(e) => setZigzagRopeDiameterMm(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value={5}>5 مم (حبل رفيع مرن جداً)</option>
                    <option value={6}>6 مم (حبل رفيع للمفارش والكلاتشات)</option>
                    <option value={8}>8 مم (المعيار القياسي للباسكت والصواني)</option>
                    <option value={10}>10 مم (حبل سميك متين للمنظمات)</option>
                    <option value={12}>12 مم (شغل جامبو كبير وسلال غسيل)</option>
                  </select>
                </div>
              </div>

              {/* 2. أيادي الحبال */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    عدد أيادي الحبال
                  </label>
                  <select
                    value={zigzagHandlesCount}
                    onChange={(e) => setZigzagHandlesCount(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value={0}>بدون أيدي حبال</option>
                    <option value={1}>يد واحدة (علاقة أو يد كلاتش)</option>
                    <option value={2}>يدين جانبيتين (باسكت ومنظم)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    طول اليد الواحدة (سم)
                  </label>
                  <NumberInput
                    value={zigzagHandleLengthCm}
                    onChange={setZigzagHandleLengthCm}
                    disabled={zigzagHandlesCount === 0}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              {/* 3. الخامات التكميلية (بطانة، سوست، إكسسوارات) */}
              <div className="pt-2 border-t border-amber-500/20 space-y-3">
                <p className="text-xs font-bold text-amber-950 dark:text-amber-200">
                  الخامات التكميلية والإكسسوارات المباشرة:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Lining */}
                  <div className={`p-3 rounded-2xl border transition ${zigzagHasLining ? 'bg-white dark:bg-stone-900 border-amber-500/50 shadow-xs' : 'bg-stone-50/50 dark:bg-stone-800/40 border-stone-200 dark:border-stone-700'}`}>
                    <label className="flex items-center gap-2 cursor-pointer mb-2">
                      <input
                        type="checkbox"
                        checked={zigzagHasLining}
                        onChange={(e) => setZigzagHasLining(e.target.checked)}
                        className="rounded text-amber-600 focus:ring-amber-500"
                      />
                      <span className="text-xs font-bold text-stone-800 dark:text-stone-200">قماش بطانة ستان/سالسا/دك</span>
                    </label>
                    {zigzagHasLining && (
                      <div>
                        <span className="text-[10px] text-stone-500 block mb-1">تكلفة قماش البطانة ({profile.currencySymbol})</span>
                        <NumberInput
                          value={zigzagLiningCost}
                          onChange={setZigzagLiningCost}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-mono font-bold outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Zipper */}
                  <div className={`p-3 rounded-2xl border transition ${zigzagHasZipper ? 'bg-white dark:bg-stone-900 border-amber-500/50 shadow-xs' : 'bg-stone-50/50 dark:bg-stone-800/40 border-stone-200 dark:border-stone-700'}`}>
                    <label className="flex items-center gap-2 cursor-pointer mb-2">
                      <input
                        type="checkbox"
                        checked={zigzagHasZipper}
                        onChange={(e) => setZigzagHasZipper(e.target.checked)}
                        className="rounded text-amber-600 focus:ring-amber-500"
                      />
                      <span className="text-xs font-bold text-stone-800 dark:text-stone-200">سوستة وجرار عضم</span>
                    </label>
                    {zigzagHasZipper && (
                      <div>
                        <span className="text-[10px] text-stone-500 block mb-1">تكلفة السوستة والجرار ({profile.currencySymbol})</span>
                        <NumberInput
                          value={zigzagZipperCost}
                          onChange={setZigzagZipperCost}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-mono font-bold outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Handles / Hardware */}
                  <div className={`p-3 rounded-2xl border transition ${zigzagHasHandles ? 'bg-white dark:bg-stone-900 border-amber-500/50 shadow-xs' : 'bg-stone-50/50 dark:bg-stone-800/40 border-stone-200 dark:border-stone-700'}`}>
                    <label className="flex items-center gap-2 cursor-pointer mb-2">
                      <input
                        type="checkbox"
                        checked={zigzagHasHandles}
                        onChange={(e) => setZigzagHasHandles(e.target.checked)}
                        className="rounded text-amber-600 focus:ring-amber-500"
                      />
                      <span className="text-xs font-bold text-stone-800 dark:text-stone-200">أيدي جلد وحلقات ميتاليك</span>
                    </label>
                    {zigzagHasHandles && (
                      <div>
                        <span className="text-[10px] text-stone-500 block mb-1">تكلفة الجلد والحلقات ({profile.currencySymbol})</span>
                        <NumberInput
                          value={zigzagAccessoriesCost}
                          onChange={setZigzagAccessoriesCost}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-mono font-bold outline-none"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                * يتم آلياً حساب استهلاك خيط المكوك والخياطة بمعدل 3.6 أمتار خيط لكل متر حبل زجزاج.
              </p>
            </div>
          )}

          {(selectedCraftId === 'kilim' || selectedCraftId === 'kelim') && (
            <div className="p-5 sm:p-6 rounded-3xl bg-amber-500/10 dark:bg-amber-950/20 border border-amber-500/30 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-amber-500/20 pb-3">
                <h3 className="text-sm font-black text-amber-950 dark:text-amber-200 flex items-center gap-2">
                  <span>🪡</span>
                  <span>مواصفات المشغولة</span>
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    كثافة السداء (خيط لكل سم) *
                  </label>
                  <select
                    value={kilimEpiDensity}
                    onChange={(e) => setKilimEpiDensity(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none"
                  >
                    <option value={3}>3 خيوط/سم (كليم ريفي خشن)</option>
                    <option value={4}>4 خيوط/سم (كليم قياسي متوازن)</option>
                    <option value={5}>5 خيوط/سم (نسيج ناعم دقيق)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    فاقد ربط النول (سم)
                  </label>
                  <NumberInput
                    value={kilimLoomWasteCm}
                    onChange={setKilimLoomWasteCm}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    صوف اللحمة (كجم / م²)
                  </label>
                  <NumberInput
                    step="0.1"
                    value={kilimWeftWoolKgPerSqM}
                    onChange={setKilimWeftWoolKgPerSqM}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {selectedCraftId === 'punch_needle' && (
            <div className="p-5 sm:p-6 rounded-3xl bg-amber-500/10 dark:bg-amber-950/20 border border-amber-500/30 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-amber-500/20 pb-3">
                <h3 className="text-sm font-black text-amber-950 dark:text-amber-200 flex items-center gap-2">
                  <span>🎨</span>
                  <span>مواصفات قماش وتطريز البانش نيدل</span>
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    نوع قماش التطريز المصري *
                  </label>
                  <select
                    value={punchFabricType}
                    onChange={(e) => {
                      const val = e.target.value as 'cotton_canvas' | 'duck_fabric' | 'linen';
                      setPunchFabricType(val);
                      const p = val === 'duck_fabric' ? 110 : val === 'linen' ? 160 : 130;
                      setPunchFabricCost(p);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="cotton_canvas">قماش كانفاه مخرم عالي الجودة (130 ج.م/م²)</option>
                    <option value="duck_fabric">قماش دك قطن مصري متين (110 ج.م/م²)</option>
                    <option value="linen">قماش كتان مخصص للتطريز (160 ج.م/م²)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    سعر متر قماش التطريز ({profile.currencySymbol}/م²)
                  </label>
                  <NumberInput
                    value={punchFabricCost}
                    onChange={setPunchFabricCost}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    هامش شد الطارة (سم) *
                  </label>
                  <NumberInput
                    value={punchMonksClothMarginCm}
                    onChange={setPunchMonksClothMarginCm}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    ارتفاع غرزة الصوف (مم)
                  </label>
                  <select
                    value={punchLoopHeightMm}
                    onChange={(e) => setPunchLoopHeightMm(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none"
                  >
                    <option value={3}>3 مم (غرزة مسطحة ناعمة)</option>
                    <option value={5}>5 مم (غرزة قياسية)</option>
                    <option value={8}>8 مم (غرزة بارزة)</option>
                    <option value={12}>12 مم (غرزة طويلة منفوشة)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {(selectedCraftId === 'tufting_gun' || selectedCraftId === 'tufting') && (
            <div className="p-5 sm:p-6 rounded-3xl bg-amber-500/10 dark:bg-amber-950/20 border border-amber-500/30 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-amber-500/20 pb-3">
                <h3 className="text-sm font-black text-amber-950 dark:text-amber-200 flex items-center gap-2">
                  <span>🔫</span>
                  <span>مواصفات المشغولة</span>
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    نوع الوبرة (Pile Type) *
                  </label>
                  <select
                    value={tuftingPileType}
                    onChange={(e) => setTuftingPileType(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold outline-none"
                  >
                    <option value="cut">وبرة مقصوصة (Cut Pile - 2.1 كجم/م²)</option>
                    <option value="loop">وبرة ملفوفة (Loop Pile - 1.8 كجم/م²)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    هامش قماش التافت للفريم (متر)
                  </label>
                  <NumberInput
                    step="0.05"
                    value={tuftingPrimaryClothMarginM}
                    onChange={setTuftingPrimaryClothMarginM}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    استهلاك غراء اللاتكس (كجم/م²)
                  </label>
                  <NumberInput
                    step="0.1"
                    value={tuftingLatexGlueKgPerSqM}
                    onChange={setTuftingLatexGlueKgPerSqM}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Card: 3. Cord Specification & Live Raw Materials Feeding */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <span className="text-[11px] font-bold text-stone-500">خطوة 3 من 4</span>
              <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                مواصفات الخيط وتكاليف الخامات
              </h3>
            </div>

            {/* Primary Material Selection with Search */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300">
                    الخامة الأساسية (الخيوط والحبال وكافة الخامات الرئيسية) *
                  </label>
                  <button
                    type="button"
                    onClick={onOpenNewMaterialModal}
                    className="text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <PlusCircle className="w-3 h-3" />
                    <span>إضافة خامة رئيسية جديدة</span>
                  </button>
                </div>

                <div className="relative" ref={primaryDropdownRef}>
                  {/* Trigger Button displaying current selection */}
                  <div
                    onClick={() => {
                      setIsPrimaryDropdownOpen((prev) => !prev);
                      if (!isPrimaryDropdownOpen) setPrimarySearchQuery('');
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs font-bold flex items-center justify-between cursor-pointer hover:border-amber-500 transition shadow-xs"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <ChevronDown
                        className={`w-4 h-4 text-stone-400 transition-transform ${
                          isPrimaryDropdownOpen ? 'rotate-180 text-amber-600' : ''
                        }`}
                      />
                      <span className="truncate">
                        {basicMaterials.find((m) => m.id === cordTypeId || m.materialName === cordTypeId)?.materialName ||
                          'اختر الخامة الأساسية...'}
                      </span>
                    </div>
                    {(() => {
                      const sel = basicMaterials.find((m) => m.id === cordTypeId || m.materialName === cordTypeId);
                      return sel ? (
                        <span className="text-[10px] text-amber-700 dark:text-amber-400 font-mono font-bold shrink-0">
                          {sel.costPerUnit} {profile.currencySymbol} / {sel.unit}
                        </span>
                      ) : null;
                    })()}
                  </div>

                  {/* Dropdown Popover with Search Box Inside */}
                  {isPrimaryDropdownOpen && (
                    <div className="absolute z-50 mt-1.5 w-full rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 shadow-2xl p-2 space-y-2 animate-in fade-in duration-150">
                      {/* Search box inside the dropdown list */}
                      <div className="relative">
                        <Search className="w-4 h-4 text-stone-400 absolute right-3 top-2.5 pointer-events-none" />
                        <input
                          type="text"
                          value={primarySearchQuery}
                          onChange={(e) => setPrimarySearchQuery(e.target.value)}
                          placeholder="ابحث في الخامات الأساسية بالاسم أو التصنيف..."
                          className="w-full pr-9 pl-8 py-2 text-xs rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 font-bold outline-none focus:border-amber-500"
                          autoFocus
                        />
                        {primarySearchQuery && (
                          <button
                            type="button"
                            onClick={() => setPrimarySearchQuery('')}
                            className="absolute left-2.5 top-2.5 text-stone-400 hover:text-stone-600 p-0.5"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Dynamic List */}
                      <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5">
                        {filteredPrimaryMaterials.length === 0 ? (
                          <div className="p-3 text-center text-xs text-stone-400">
                            لا توجد خامات أساسية مطابقة لبحثك
                          </div>
                        ) : (
                          filteredPrimaryMaterials.map((mat, idx) => {
                            const isSelected = mat.id === cordTypeId || mat.materialName === cordTypeId;
                            return (
                              <button
                                key={mat.id}
                                type="button"
                                onClick={() => {
                                  handleCordTypeChange(mat.id);
                                  setPrimarySearchQuery('');
                                  setIsPrimaryDropdownOpen(false);
                                }}
                                className={`w-full text-right px-3 py-2 rounded-xl text-xs flex items-center justify-between transition cursor-pointer ${
                                  isSelected
                                    ? 'bg-amber-600 text-white font-bold shadow-xs'
                                    : 'hover:bg-amber-50 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200'
                                }`}
                              >
                                <div className="flex items-center gap-2 truncate">
                                  <span className="text-[10px] text-stone-400 font-mono">#{idx + 1}</span>
                                  <span className="font-bold truncate">{stripParentheses(mat.materialName)}</span>
                                </div>
                                <span
                                  className={`text-[10px] font-mono shrink-0 mr-2 ${
                                    isSelected ? 'text-amber-100' : 'text-stone-400'
                                  }`}
                                >
                                  {mat.costPerUnit} {profile.currencySymbol} / {mat.unit}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                  سعر الكيلو الافتراضي ({profile.currencySymbol}) *
                </label>
                <NumberInput
                  value={pricePerKg}
                  onChange={setPricePerKg}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-sm font-bold font-mono outline-none focus:ring-2 focus:ring-amber-500"
                />
                <span className="text-[10px] text-stone-400 block mt-1">
                  * يؤخذ من الخامة المختارة ويمكن تعديله لهذا المنتج فقط
                </span>
              </div>
            </div>

            {/* Thickness (Dynamically adapted to the selected thread type — changes consumption/draw, not per-kg price) */}
            {isCoreTextileGeometryCraft && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300">
                    سمك الخيط (ملليمتر) *
                  </label>
                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                    سماكات هذه الخامة: {formatThreadThicknessRangeLabel(availableCordThicknesses)} (يؤثر على سحب الخيط فقط)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {availableCordThicknesses.map((th) => {
                    const active = cordThicknessMm === th;
                    return (
                      <button
                        key={th}
                        type="button"
                        onClick={() => setCordThicknessMm(th)}
                        className={`flex-1 min-w-[68px] py-2 px-2 rounded-xl text-xs font-black font-mono transition active:scale-95 cursor-pointer inline-flex items-center justify-center gap-1 ${
                          active
                            ? 'bg-amber-600 text-white shadow-sm ring-2 ring-amber-400/60'
                            : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-amber-50 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700'
                        }`}
                      >
                        {active && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                        <span>{th} مم</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Conditional Material Costing by Category */}
            {(category === 'ستائر' || category === 'سجاد') && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                <label className="block text-xs font-bold text-amber-900 dark:text-amber-200 mb-1">
                  تكلفة ماسورة خشب أو إكسسوارات الستارة / السجادة ({profile.currencySymbol})
                </label>
                <NumberInput
                  value={curtainRodCost}
                  onChange={setCurtainRodCost}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono text-sm font-bold outline-none"
                />
              </div>
            )}

            {category === 'كوشن' && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-amber-900 dark:text-amber-200 mb-1">
                    تكلفة كوفر القماش ({profile.currencySymbol})
                  </label>
                  <NumberInput
                    value={cushionCoverCost}
                    onChange={setCushionCoverCost}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono text-sm font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-amber-900 dark:text-amber-200 mb-1">
                    تكلفة الفايبر ({profile.currencySymbol})
                  </label>
                  <NumberInput
                    value={fiberCost}
                    onChange={setFiberCost}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono text-sm font-bold outline-none"
                  />
                </div>
              </div>
            )}

            {category === 'شنطة أو كلاتش' && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                <label className="block text-xs font-bold text-amber-900 dark:text-amber-200 mb-1">
                  تكلفة الإكسسوارات (حلقات، سوستة، بطانة، حزام، قفل) ({profile.currencySymbol})
                </label>
                <NumberInput
                  value={bagAccessoriesCost}
                  onChange={setBagAccessoriesCost}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono text-sm font-bold outline-none"
                />
              </div>
            )}

            {/* Dynamic Material Rows (+ خامات إضافية) with adjacent shortcut button "إضافة خامة جديدة" */}
            <div className="pt-2 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddMaterialRow()}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-300/40 flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ خامات إضافية</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenNewMaterialModal}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300/40 flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>إضافة خامة جديدة بالمخزن</span>
                  </button>
                </div>

                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                  خامات إضافية مستهلكة بالقطعة (تختار من خامات المخزن أو بند حر)
                </label>
              </div>

              {extraMaterials.map((row) => (
                <div
                  key={row.id}
                  className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700/80 flex flex-wrap items-center gap-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => handleRemoveMaterialRow(row.id)}
                    className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                    title="حذف هذا الصف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  {/* Dynamic Searchable Dropdown for Extra Materials */}
                  <div className="relative w-full sm:w-52 shrink-0" data-extra-dropdown="true">
                    <button
                      type="button"
                      onClick={() => {
                        if (openExtraDropdownRowId === row.id) {
                          setOpenExtraDropdownRowId(null);
                        } else {
                          setOpenExtraDropdownRowId(row.id);
                          setExtraDropdownSearch('');
                        }
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-xs font-bold flex items-center justify-between cursor-pointer hover:border-amber-500 transition shadow-xs text-right"
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-stone-400 shrink-0 transition-transform ${
                            openExtraDropdownRowId === row.id ? 'rotate-180 text-amber-600' : ''
                          }`}
                        />
                        <span className="truncate">
                          {row.materialDbId
                            ? extraMaterialsList.find((m) => m.id === row.materialDbId)?.materialName || row.name || 'خامة مختارة'
                            : '✏️ بند حر (إدخال يدوي)'}
                        </span>
                      </div>
                      {row.materialDbId && (
                        <span className="text-[10px] text-amber-700 dark:text-amber-400 font-mono font-bold shrink-0">
                          {extraMaterialsList.find((m) => m.id === row.materialDbId)?.costPerUnit || row.unitPrice} {profile.currencySymbol}
                        </span>
                      )}
                    </button>

                    {/* Popover with search box inside */}
                    {openExtraDropdownRowId === row.id && (
                      <div className="absolute z-50 mt-1 right-0 w-64 sm:w-72 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 shadow-2xl p-2 space-y-2 animate-in fade-in duration-150">
                        {/* Search input inside dropdown */}
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-stone-400 absolute right-2.5 top-2 pointer-events-none" />
                          <input
                            type="text"
                            value={extraDropdownSearch}
                            onChange={(e) => setExtraDropdownSearch(e.target.value)}
                            placeholder="ابحث في الخامات الإضافية..."
                            className="w-full pr-8 pl-7 py-1.5 text-xs rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 font-bold outline-none focus:border-amber-500"
                            autoFocus
                          />
                          {extraDropdownSearch && (
                            <button
                              type="button"
                              onClick={() => setExtraDropdownSearch('')}
                              className="absolute left-2 top-2 text-stone-400 hover:text-stone-600 p-0.5"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* List items */}
                        <div className="max-h-52 overflow-y-auto space-y-1 pr-0.5">
                          {/* Manual Custom Option */}
                          <button
                            type="button"
                            onClick={() => {
                              handleUpdateMaterialRowMulti(row.id, {
                                materialDbId: '',
                              });
                              setOpenExtraDropdownRowId(null);
                            }}
                            className={`w-full text-right px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between transition cursor-pointer ${
                              !row.materialDbId
                                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 font-bold'
                                : 'hover:bg-amber-50 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200'
                            }`}
                          >
                            <span className="font-bold">✏️ بند حر (إدخال يدوي)</span>
                            <span className="text-[10px] text-stone-400">مخصص</span>
                          </button>

                          {filteredExtraMaterials.length === 0 ? (
                            <div className="p-2 text-center text-xs text-stone-400">
                              لا توجد خامات إضافية مطابقة للبحث
                            </div>
                          ) : (
                            filteredExtraMaterials.map((m) => {
                              const isSelected = row.materialDbId === m.id;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => {
                                    handleUpdateMaterialRowMulti(row.id, {
                                      materialDbId: m.id,
                                      name: m.materialName,
                                      unit: m.unit || 'قطعة',
                                      unitPrice: m.costPerUnit || 0,
                                      quantity: row.quantity || 1,
                                    });
                                    setOpenExtraDropdownRowId(null);
                                  }}
                                  className={`w-full text-right px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between transition cursor-pointer ${
                                    isSelected
                                      ? 'bg-amber-600 text-white font-bold shadow-xs'
                                      : 'hover:bg-amber-50 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200'
                                  }`}
                                >
                                  <span className="truncate font-medium">{stripParentheses(m.materialName)}</span>
                                  <span
                                    className={`text-[10px] font-mono shrink-0 mr-2 ${
                                      isSelected ? 'text-amber-100' : 'text-stone-400'
                                    }`}
                                  >
                                    {m.costPerUnit} {profile.currencySymbol} / {m.unit || 'قطعة'}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    value={row.name}
                    onChange={(e) => handleUpdateMaterialRow(row.id, 'name', e.target.value)}
                    placeholder="اسم الخامة (مثال: خرز، جلد، شاسيه...)"
                    className="flex-1 min-w-[120px] px-2.5 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium outline-none"
                  />

                  <div className="flex items-center gap-1">
                    <NumberInput
                      value={row.quantity}
                      onChange={(val) => handleUpdateMaterialRow(row.id, 'quantity', val)}
                      placeholder="الكمية"
                      className="w-16 px-2 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-bold font-mono outline-none text-center"
                    />
                    <select
                      value={row.unit}
                      onChange={(e) => handleUpdateMaterialRow(row.id, 'unit', e.target.value)}
                      className="text-xs font-bold px-1.5 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 outline-none"
                    >
                      {FOUNDATIONAL_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-stone-500">سعر:</span>
                    <NumberInput
                      value={row.unitPrice}
                      onChange={(val) => handleUpdateMaterialRow(row.id, 'unitPrice', val)}
                      placeholder="السعر"
                      className="w-16 px-2 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-bold font-mono outline-none text-center"
                    />
                  </div>

                  <span className="text-xs font-bold text-amber-700 dark:text-amber-400 font-mono ml-auto">
                    = {row.totalCost} {profile.currencySymbol}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Card: 4. Labor, HR Assignment, Overheads & Margin Slider */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <span className="text-[11px] font-bold text-stone-500">خطوة 4 من 4</span>
              <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                أجرة اليد، إسناد الفنان، والتكاليف
              </h3>
            </div>

            <UnifiedPricingStep4Panel
              currencySymbol={profile.currencySymbol}
              pricingMode={pricingMode}
              onChangePricingMode={setPricingMode}
              profitMarginPercent={profitMarginPercent}
              onChangeProfitMarginPercent={setProfitMarginPercent}
              platformCommissionPercent={platformCommissionPercent}
              onChangePlatformCommissionPercent={setPlatformCommissionPercent}
              advertisedDiscountPercent={advertisedDiscountPercent}
              onChangeAdvertisedDiscountPercent={setAdvertisedDiscountPercent}
              vatPercent={vatPercent}
              onChangeVatPercent={setVatPercent}
              setupHours={setupHours}
              onChangeSetupHours={setSetupHours}
              productionHours={productionHours}
              onChangeProductionHours={setProductionHours}
              finishingHours={finishingHours}
              onChangeFinishingHours={setFinishingHours}
              hourlyRateOverride={hourlyRateOverride}
              onChangeHourlyRateOverride={setHourlyRateOverride}
              difficultyMultiplier={difficultyMultiplier}
              onChangeDifficultyMultiplier={setDifficultyMultiplier}
              customDesignFee={customDesignFee}
              onChangeCustomDesignFee={setCustomDesignFee}
              machinePowerKw={machinePowerKw}
              onChangeMachinePowerKw={setMachinePowerKw}
              machineRunHours={machineRunHours}
              onChangeMachineRunHours={setMachineRunHours}
              kwhPrice={kwhPrice}
              onChangeKwhPrice={setKwhPrice}
              fuelGasCost={fuelGasCost}
              onChangeFuelGasCost={setFuelGasCost}
              moldTotalCost={moldTotalCost}
              onChangeMoldTotalCost={setMoldTotalCost}
              moldExpectedUses={moldExpectedUses}
              onChangeMoldExpectedUses={setMoldExpectedUses}
              batchQuantity={batchQuantity}
              onChangeBatchQuantity={setBatchQuantity}
              goodPiecesCount={goodPiecesCount}
              onChangeGoodPiecesCount={setGoodPiecesCount}
              batchSetupCost={batchSetupCost}
              onChangeBatchSetupCost={setBatchSetupCost}
            />

            {/* Tool Depreciation Recovery Card (احتساب إهلاك الماكينات والعدد في التكلفة) */}
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/20 shadow-sm">
                    <Wrench className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                      <span>احتساب إهلاك الماكينات والعدد في التكلفة</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 font-bold border border-amber-300 dark:border-amber-700">
                        سجل الأصول
                      </span>
                    </h4>
                    <p className="text-[10px] text-stone-500 dark:text-stone-400">
                      إضافة نسبة مرنة (2% - 4%) لتغذية صندوق صيانة وتجديد معدات الورشة دون مساس بدخل الفنان
                    </p>
                  </div>
                </div>

                {/* Enable/Disable Toggle */}
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableToolDepreciation}
                    onChange={(e) => setEnableToolDepreciation(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-stone-300 peer-focus:outline-none rounded-full peer dark:bg-stone-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>

              {enableToolDepreciation && (
                <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-stone-700">
                  {/* Preset Buttons & Current Percentage */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-bold text-stone-700 dark:text-stone-300">
                      نسبة إهلاك المعدات المضافة:
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[
                        { pct: 2, label: '2% خفيف' },
                        { pct: 3, label: '3% موصى به ⭐' },
                        { pct: 4, label: '4% معدات ثقيلة' },
                      ].map((item) => (
                        <button
                          key={item.pct}
                          type="button"
                          onClick={() => setToolDepreciationRatePercent(item.pct)}
                          className={`text-xs px-2.5 py-1 rounded-xl font-bold transition cursor-pointer ${
                            toolDepreciationRatePercent === item.pct
                              ? 'bg-amber-600 text-white shadow-sm'
                              : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700 hover:border-amber-400'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Range Slider for Fine Adjustment */}
                  <div className="space-y-1">
                    <div className="flex justify-between items-center text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                      <span>{toolDepreciationRatePercent}% من تكلفة التشغيل المباشرة</span>
                      <span className="text-stone-700 dark:text-stone-300 text-xs font-bold font-mono">
                        نصيب القطعة: +{output.toolDepreciationCost || 0} {profile.currencySymbol}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="6"
                      step="0.5"
                      value={toolDepreciationRatePercent}
                      onChange={(e) => setToolDepreciationRatePercent(Number(e.target.value))}
                      className="w-full accent-amber-600 cursor-pointer"
                    />
                    <div className="flex justify-between text-[9px] text-stone-400 font-mono">
                      <span>1% (رمزي)</span>
                      <span>2% (أدوات يدوية)</span>
                      <span>3% (متوسط المعدات)</span>
                      <span>4% (ماكينات وتافتنج)</span>
                      <span>6% (أقصى تشغيل)</span>
                    </div>
                  </div>

                  {/* Linked Workshop Machinery Chips from FixedAssetsView */}
                  <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                        <Settings className="w-3.5 h-3.5 text-amber-600" />
                        <span>المعدات المسجلة بورشتك ({workshopAssets.length} أصول نشطة):</span>
                      </span>
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                        صندوق الصيانة محمي 🛡️
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {workshopAssets.slice(0, 5).map((ast) => (
                        <span
                          key={ast.id}
                          className="text-[10px] px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700 flex items-center gap-1.5"
                        >
                          <span>⚙️</span>
                          <span className="font-medium">{ast.assetName || ast.name}</span>
                          <span className="font-mono text-stone-400">({ast.purchaseCost?.toLocaleString()} ج)</span>
                        </span>
                      ))}
                    </div>
                    <p className="text-[10px] text-stone-500 dark:text-stone-400 leading-relaxed pt-1 border-t border-stone-100 dark:border-stone-800">
                      💡 <strong>المعادلة الهندسية:</strong> ({toolDepreciationRatePercent}% × تكلفة التشغيل المباشرة {output.totalDirectMaterialsCost + output.laborWage} ج = {output.toolDepreciationCost || 0} {profile.currencySymbol}) تُضاف تلقائياً لسعر البيع لضمان تجديد وصيانة الآلات دون أي اقتطاع من أجرة يد الفنان.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Labor Wage & Employee Assignment */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  أجرة المصنعية لليد ({profile.currencySymbol}) *
                </label>
                <NumberInput
                  value={laborWage}
                  onChange={setLaborWage}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-bold font-mono outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  إسناد القطعة لفنان / موظف بالورشة
                </label>
                <select
                  value={assignedEmployeeId}
                  onChange={(e) => setAssignedEmployeeId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-bold outline-none"
                >
                  <option value="">-- اختياري (بدون إسناد) --</option>
                  {dbEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.tier} - {emp.specialty})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  تكلفة التغليف ({profile.currencySymbol}) *
                </label>
                <NumberInput
                  value={packagingCost}
                  onChange={setPackagingCost}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-bold font-mono outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  مصاريف النقل الداخلي ({profile.currencySymbol})
                </label>
                <NumberInput
                  value={transitFees}
                  onChange={setTransitFees}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-bold font-mono outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  نصيب القطعة من التكاليف الإدارية الموحدة ({profile.currencySymbol})
                </label>
                <NumberInput
                  value={adminExpensesShare}
                  onChange={setAdminExpensesShare}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-bold font-mono outline-none"
                />
              </div>
            </div>

            {/* Wide Notes Box: "ملاحظات شخصية" */}
            <div className="pt-2">
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                ملاحظات شخصية (أسرار الصنعة، تفاصيل التنفيذ، توصيات صقر الشمساوية AI)
              </label>
              <textarea
                rows={4}
                value={personalNotes}
                onChange={(e) => setPersonalNotes(e.target.value)}
                placeholder="سجل هنا أي تفاصيل خاصة بدرجة شد الخيط، لون الصبغة، متطلبات العميل، أو ملاحظات نقلها الذكاء الاصطناعي..."
                className="w-full p-3.5 rounded-2xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-900 dark:text-stone-100 text-xs leading-relaxed outline-none focus:ring-2 focus:ring-amber-500 placeholder:text-stone-400"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Validation & Safety Warning Banner */}
      {validationWarning && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-xs font-bold flex items-center justify-between gap-3 animate-fade-in shadow-md">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{validationWarning}</span>
          </div>
          <button
            type="button"
            onClick={() => setValidationWarning('')}
            className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 text-xs font-bold px-2 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 cursor-pointer"
          >
            إغلاق ✕
          </button>
        </div>
      )}

      {/* CORE FUNCTIONAL ACTIONS DIRECTLY AT THE BOTTOM VIEW */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xl flex flex-col md:flex-row items-center justify-between gap-4 mt-8">
        <div>
          <h4 className="text-sm font-black text-stone-900 dark:text-stone-100">
            تأكيد واعتماد بطاقة تسعير المنتج
          </h4>
          <p className="text-xs text-stone-500">
            حفظ الحسابات في الأرشيف أو تحديث السجل المفتوح أو تصدير عرض سعر رسمي PDF أو عبر واتساب
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          {existingRecordId ? (
            <button
              type="button"
              disabled={isSavingProduct}
              onClick={handleSaveProduct}
              className="flex-1 md:flex-none px-6 py-3 rounded-2xl font-black text-xs text-white bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-600/20 active:scale-[0.99] transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
            >
              {isSavingProduct ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{isSavingProduct ? 'جاري الحفظ...' : tr('calc_save_changes_btn')}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isSavingProduct}
              onClick={handleSaveProduct}
              className="flex-1 md:flex-none px-6 py-3 rounded-2xl font-black text-xs text-white bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 shadow-lg shadow-amber-600/20 active:scale-[0.99] transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75"
            >
              {isSavingProduct ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{isSavingProduct ? 'جاري الحفظ...' : 'حفظ في الأرشيف (كارت الصنف) ✓'}</span>
            </button>
          )}

          {/* زر تصدير عرض سعر رسمي PDF */}
          <button
            type="button"
            disabled={isExportingQuotation}
            onClick={handleExportQuotation}
            className="flex-1 md:flex-none px-5 py-3 rounded-2xl font-black text-xs text-amber-900 dark:text-amber-100 bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 transition flex items-center justify-center gap-2 cursor-pointer border border-amber-300 dark:border-amber-800 shadow-sm disabled:opacity-50"
          >
            {isExportingQuotation ? (
              <RefreshCw className="w-4 h-4 animate-spin text-amber-700" />
            ) : (
              <FileText className="w-4 h-4 text-amber-700" />
            )}
            <span>تصدير عرض سعر رسمي 📄✨</span>
          </button>

          {/* أيقونة الحالة بجوار زر الحفظ مباشرة تعتمد على DexieDB ومزامنة Supabase */}
          <div
            className={`px-3.5 py-2.5 rounded-2xl border flex items-center gap-2 text-xs font-black transition-all ${
              syncStatus === 'synced'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700 shadow-sm'
                : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700 shadow-sm'
            }`}
            title={
              syncStatus === 'synced'
                ? tr('calc_synced_cloud')
                : tr('calc_local_only')
            }
          >
            {syncStatus === 'synced' ? (
              <>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                </span>
                <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 -mr-1 flex-shrink-0" />
                <span className="text-[11px] font-bold">{tr('calc_synced_cloud')}</span>
              </>
            ) : (
              <>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500" />
                </span>
                <HardDrive className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 -mr-1 flex-shrink-0" />
                <span className="text-[11px] font-bold">{tr('calc_local_only')}</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const selectedSection = MAIN_SECTIONS.find((s) => s.id === selectedSectionId);
              const selectedCraft = SUB_CRAFTS_REGISTRY.find((c) => c.id === selectedCraftId);
              const record: SavedProductRecord = {
                id: existingRecordId || `prod_${Date.now()}`,
                tenantId: profile.tenantId,
                workshopId: profile.tenantId,
                productName: productName || `منتج ${category}`,
                productSerialNumber: initialRecord?.productSerialNumber,
                productCode: initialRecord?.productCode,
                mainSectionId: selectedSectionId,
                mainSectionName: selectedSection?.nameAr || selectedSectionId,
                craftId: selectedCraftId,
                craftName: selectedCraft?.nameAr || selectedCraftId,
                productType: category,
                category,
                costPrice,
                retailPrice,
                wholesalePrice,
                wholesaleMarginDiscountPercent,
                input: calculationInput,
                output,
                imageUrl: productImageUrl,
                isActive: true,
                createdAt: initialRecord?.createdAt || Date.now(),
                updatedAt: Date.now(),
              };
              onOpenWhatsAppShare(record);
            }}
            className="flex-1 md:flex-none px-6 py-3 rounded-2xl font-black text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950/60 transition flex items-center justify-center gap-2 cursor-pointer border border-emerald-300 dark:border-emerald-800"
          >
            <Share2 className="w-4 h-4 text-emerald-600" />
            <span>{tr('calc_share_quote_whatsapp')}</span>
          </button>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
